import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'), 'utf8'));
const state = structuredClone(seed);
const tokens = new Map();
const idempotencyRecords = new Map();
const PORT = Number(process.env.PORT ?? 3001);
const API_PREFIX = '/api/v1';
const ADMIN_ROLES = new Set(['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER']);
const SENSITIVE_POST_PATTERNS = [
  /^\/auth\/resubmit$/,
  /^\/shipments$/,
  /^\/shipments\/[^/]+\/(verify|relist-request|withdraw)$/,
  /^\/deals\/book$/,
  /^\/delivery\/[^/]+\/(receive|confirm)$/,
  /^\/disputes$/,
  /^\/disputes\/[^/]+\/evidence$/,
  /^\/consignments$/,
  /^\/guarantees\/[^/]+\/(sign|collect)$/,
  /^\/farmers\/feed-requests$/,
];

class HttpError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function writeJson(res, status, serialized) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-Id, Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  });
  res.end(serialized);
}

function send(res, status, payload) {
  const serialized = JSON.stringify(payload);
  if (res.idempotencyRecord) {
    res.idempotencyRecord.status = status;
    res.idempotencyRecord.body = serialized;
    res.idempotencyRecord.completed = true;
    res.idempotencyRecord.resolve?.();
  }
  writeJson(res, status, serialized);
}

function ok(res, data, meta) {
  send(res, 200, { success: true, data, ...(meta ? { meta } : {}) });
}

function fail(res, error) {
  const status = error instanceof HttpError ? error.status : 500;
  const code = error instanceof HttpError ? error.code : 'INTERNAL_ERROR';
  const message = error instanceof HttpError ? error.message : 'Mock server error';
  const details = error instanceof HttpError ? error.details : [];
  if (!(error instanceof HttpError)) console.error(error);
  send(res, status, { success: false, error: { code, message, details } });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw || req.headers['content-type']?.includes('multipart/form-data')) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

function publicUser(user) {
  if (!user) return null;
  const { password, ...safe } = user;
  return safe;
}

function currentUser(req) {
  const authorization = req.headers.authorization ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const userId = tokens.get(token);
  return userId ? state.users.find((user) => user.id === userId) : null;
}

function requireUser(req) {
  const user = currentUser(req);
  if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Missing or invalid bearer token');
  return user;
}

function isAdmin(user) {
  return ADMIN_ROLES.has(user.role);
}

function forbidden(message = 'هذا الإجراء غير متاح لدورك') {
  return new HttpError(403, 'FORBIDDEN', message);
}

function contractPath(url) {
  let pathname = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) || '/' : url.pathname;
  const parts = pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  return `/${parts.join('/')}`;
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

function requestFingerprint(method, url, body) {
  const query = [...url.searchParams.entries()]
    .sort(([leftKey, leftValue], [rightKey, rightValue]) => leftKey.localeCompare(rightKey) || leftValue.localeCompare(rightValue))
    .map(([key, value]) => [key, value]);
  return canonicalJson({ method: method.toUpperCase(), path: contractPath(url), query, body });
}

function requiresIdempotencyKey(method, path) {
  return method.toUpperCase() === 'POST' && SENSITIVE_POST_PATTERNS.some((pattern) => pattern.test(path));
}

function prepareIdempotency(req, url, body, res) {
  const method = req.method ?? 'GET';
  const path = contractPath(url);
  const requiresKey = requiresIdempotencyKey(method, path);
  const rawKey = req.headers['idempotency-key'];
  const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;

  // Non-sensitive requests remain compatible unless they explicitly opt into idempotency.
  if (!requiresKey && (!key || !key.trim())) return null;

  // Let protected routes return their normal 401 response when no principal is authenticated.
  const user = currentUser(req);
  if (requiresKey && !user) return null;

  if (!key || !key.trim()) {
    throw new HttpError(400, 'BAD_REQUEST', 'ترويسة Idempotency-Key مطلوبة لهذه العملية');
  }

  const fingerprint = requestFingerprint(method, url, body);
  const principalId = user?.id ?? 'public';
  const storageKey = `${principalId}\u0000${key.trim()}`;
  const existing = idempotencyRecords.get(storageKey);
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'استُخدم مفتاح idempotency لطلب مختلف');
    }
    return existing.completed ? { replay: existing } : { pending: existing };
  }

  const record = {
    fingerprint,
    status: null,
    body: null,
    completed: false,
    resolve: null,
  };
  record.completion = new Promise((resolve) => { record.resolve = resolve; });
  idempotencyRecords.set(storageKey, record);
  res.idempotencyRecord = record;
  return null;
}

function dealInvolves(deal, user) {
  return deal.traderId === user.id || deal.buyerId === user.id;
}

function dealForUser(dealId, user) {
  const deal = state.deals.find((entry) => entry.id === dealId);
  if (!deal) throw new HttpError(404, 'NOT_FOUND', 'الصفقة غير موجودة');
  if (!isAdmin(user) && !dealInvolves(deal, user)) throw forbidden('لا تملك صلاحية الوصول إلى هذه الصفقة');
  return deal;
}

function userNotifications(user) {
  return state.notifications.filter((notification) => (notification.recipientIds ?? []).includes(user.id));
}

function userNotification(user, notificationId) {
  const notification = findOr404(state.notifications, notificationId, 'الإشعار');
  if (!(notification.recipientIds ?? []).includes(user.id)) {
    throw new HttpError(404, 'NOT_FOUND', 'الإشعار غير موجود');
  }
  return notification;
}

function shipmentIsRelevantTo(user, shipment) {
  if (isAdmin(user)) return true;
  if (shipment.ownerId === user.id) return true;
  return state.deals.some((deal) => deal.shipmentId === shipment.id && dealInvolves(deal, user));
}

function collectorFarmerIds(user) {
  const ids = new Set();
  for (const guarantee of state.guarantees) {
    if (guarantee.collectorId !== user.id) continue;
    for (const farmerId of guarantee.farmerIds ?? []) ids.add(farmerId);
  }
  for (const farmer of state.farmers) {
    if (farmer.collectorId === user.id || farmer.account?.collectorId === user.id) ids.add(farmer.id);
  }
  return ids;
}

function farmerMatchesCollector(farmer, user) {
  return collectorFarmerIds(user).has(farmer.id) || collectorFarmerIds(user).has(farmer.account?.farmerId);
}

function publicMarketShipment(shipment) {
  return {
    id: shipment.id,
    status: shipment.status,
    material: shipment.material,
    materialId: shipment.materialId,
    gradeId: shipment.gradeId,
    expectedWeightKg: shipment.expectedWeightKg,
    priceCents: shipment.priceCents,
    traderLabel: shipment.traderLabel,
    deliveryZone: shipment.deliveryZone,
    expiresAt: shipment.expiresAt,
  };
}

function id(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function findOr404(collection, itemId, label = 'العنصر') {
  const item = collection.find((entry) => entry.id === itemId || entry.dealId === itemId);
  if (!item) throw new HttpError(404, 'NOT_FOUND', `${label} غير موجود`);
  return item;
}

function farmerById(farmerId) {
  return state.farmers.find((farmer) => farmer.id === farmerId || farmer.account?.farmerId === farmerId);
}

function deliveryPreview(delivery, receivedWeightKg) {
  const expectedWeightKg = delivery.expectedWeightKg;
  const differenceKg = receivedWeightKg - expectedWeightKg;
  const toleranceKg = Math.round(expectedWeightKg * (delivery.toleranceBps ?? 50) / 10000);
  const withinTolerance = Math.abs(differenceKg) <= toleranceKg;
  return {
    dealId: delivery.dealId,
    expectedWeightKg,
    loadedWeightKg: delivery.loadedWeightKg,
    receivedWeightKg,
    differenceKg,
    toleranceKg,
    withinTolerance,
    wouldOpenDispute: !withinTolerance,
    estimatedHoldCents: withinTolerance ? 0 : Math.min(Math.abs(differenceKg) * 300, 50000),
    accountingWeightKg: receivedWeightKg,
  };
}

async function route(req, res, url, body) {
  const method = req.method ?? 'GET';
  const path = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length) || '/' : url.pathname;
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const query = url.searchParams;

  if (method === 'OPTIONS') return send(res, 204, {});
  if (path === '/health' && method === 'GET') return ok(res, { status: 'ok', mode: 'mobile-mock' });

  if (path === '/auth/register' && method === 'POST') {
    const user = {
      id: id('user'),
      fullName: body.fullName ?? 'مستخدم جديد',
      phone: body.phone ?? '',
      password: body.password ?? '123456',
      companyName: body.companyName ?? '',
      role: body.role ?? 'TRADER',
      status: 'PENDING',
    };
    if (state.users.some((entry) => entry.phone === user.phone)) throw new HttpError(409, 'DUPLICATE_PHONE', 'رقم الهاتف مسجّل مسبقاً');
    state.users.push(user);
    return ok(res, { userId: user.id, status: 'PENDING', message: 'طلبك بانتظار موافقة مدير المكتب' });
  }

  if (path === '/auth/login' && method === 'POST') {
    const user = state.users.find((entry) => entry.phone === body.phone);
    if (!user || user.password !== body.password) throw new HttpError(401, 'UNAUTHORIZED', 'رقم الهاتف أو كلمة المرور غير صحيحة');
    if (user.status === 'PENDING') throw new HttpError(403, 'ACCOUNT_PENDING', 'طلبك بانتظار موافقة مدير المكتب');
    if (user.status === 'FROZEN') throw new HttpError(403, 'ACCOUNT_FROZEN', 'حسابك مجمَّد، يرجى التواصل مع الإدارة');
    const token = `mock-token-${user.id}-${Date.now()}`;
    tokens.set(token, user.id);
    return ok(res, { user: publicUser(user), token });
  }

  if (path === '/auth/me' && method === 'GET') return ok(res, publicUser(requireUser(req)));
  if (path === '/auth/me' && method === 'PATCH') {
    const user = requireUser(req);
    for (const field of ['fullName', 'companyName', 'phone']) {
      if (body[field] !== undefined) user[field] = body[field];
    }
    return ok(res, publicUser(user));
  }
  if (path === '/auth/change-password' && method === 'POST') {
    const user = requireUser(req);
    if (body.currentPassword && body.currentPassword !== user.password) throw new HttpError(422, 'VALIDATION_ERROR', 'كلمة المرور الحالية غير صحيحة');
    user.password = body.newPassword ?? body.password ?? user.password;
    return ok(res, { message: 'تم تغيير كلمة المرور' });
  }
  if (path === '/auth/recheck-password' && method === 'POST') {
    const user = requireUser(req);
    if (body.password !== user.password) throw new HttpError(422, 'PASSWORD_RECHECK_REQUIRED', 'يلزم إدخال كلمة المرور مجدداً');
    return ok(res, { userId: user.id, verified: true });
  }
  if (path === '/auth/resubmit' && method === 'POST') {
    const user = requireUser(req);
    if (user.status !== 'REJECTED') throw new HttpError(422, 'INVALID_TRANSITION', 'هذه الحالة غير مسموحة في هذا التوقيت');
    for (const field of ['fullName', 'phone', 'companyName']) {
      if (body[field] !== undefined) user[field] = body[field];
    }
    user.status = 'PENDING';
    return ok(res, { status: 'PENDING', rejectionReason: user.rejectionReason, message: 'أُعيد إرسال طلبك إلى مدير المكتب' });
  }

  if (path === '/materials' && method === 'GET') {
    requireUser(req);
    const status = query.get('status');
    return ok(res, state.materials.filter((item) => !status || item.status === status));
  }
  if (path === '/prices' && method === 'GET') {
    requireUser(req);
    let prices = state.prices;
    if (query.get('materialId')) prices = prices.filter((item) => item.materialId === query.get('materialId'));
    if (query.get('gradeId')) prices = prices.filter((item) => item.gradeId === query.get('gradeId'));
    return ok(res, prices);
  }
  if (path === '/commissions/rates' && method === 'GET') {
    requireUser(req);
    return ok(res, { brokerageBps: 200, consignmentBps: 700, collectorBps: 100, validFrom: '2026-11-22T00:00:00.000Z' });
  }

  if (path === '/media' && method === 'POST') {
    requireUser(req);
    return ok(res, { id: id('media'), url: `mock://media/${Date.now()}` });
  }

  if (parts[0] === 'shipments') {
    if (method === 'GET' && parts.length === 1) {
      const user = requireUser(req);
      let shipments;
      if (isAdmin(user)) {
        shipments = state.shipments;
      } else if (user.role === 'TRADER') {
        shipments = state.shipments.filter((item) => item.ownerId === user.id);
      } else {
        const relevantDealIds = new Set(state.deals.filter((deal) => dealInvolves(deal, user)).map((deal) => deal.shipmentId));
        if (relevantDealIds.size === 0) throw forbidden('لا تملك صلاحية الوصول إلى مجموعة الشحنات');
        shipments = state.shipments.filter((item) => item.ownerId === user.id || relevantDealIds.has(item.id));
      }
      if (query.get('status')) shipments = shipments.filter((item) => item.status === query.get('status'));
      return ok(res, shipments);
    }
    if (method === 'POST' && parts.length === 1) {
      const user = requireUser(req);
      if (user.role !== 'TRADER') throw forbidden();
      const material = state.materials.find((item) => item.id === body.materialId);
      const grade = material?.grades?.find((item) => item.id === body.gradeId);
      if (!material || !grade) throw new HttpError(422, 'VALIDATION_ERROR', 'المادة أو الدرجة غير صحيحة');
      const shipment = {
        id: id('shp'),
        ownerId: user.id,
        status: 'REGISTERED',
        material: { id: material.id, name: material.name, grade: grade.name },
        materialId: material.id,
        gradeId: grade.id,
        expectedWeightKg: Number(body.expectedWeightKg),
        priceCents: state.prices.find((price) => price.materialId === material.id)?.priceCents,
        traderLabel: 'تاجر معتمد #A13',
        deliveryZone: body.deliveryZone,
        deliveryAddress: body.deliveryAddress,
        vehicle: { plateNumber: body.plateNumber, vehicleNumber: body.vehicleNumber, driverName: body.driverName, driverPhone: body.driverPhone },
        verification: { status: 'PENDING', checkedAt: null, message: 'جارٍ التحقق من السيارة' },
        photoIds: body.photoIds ?? [],
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
      };
      state.shipments.unshift(shipment);
      return ok(res, shipment);
    }
    if (parts.length >= 2 && method === 'GET') {
      const user = requireUser(req);
      const shipment = findOr404(state.shipments, parts[1], 'الشحنة');
      if (!shipmentIsRelevantTo(user, shipment)) throw forbidden('لا تملك صلاحية الوصول إلى هذه الشحنة');
      return ok(res, shipment);
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'verify') {
      const user = requireUser(req);
      if (user.role !== 'TRADER') throw forbidden();
      const shipment = findOr404(state.shipments, parts[1], 'الشحنة');
      if (shipment.ownerId !== user.id) throw forbidden('لا تملك صلاحية تعديل هذه الشحنة');
      shipment.verification = { status: 'VERIFIED', checkedAt: new Date().toISOString(), message: 'مطابق' };
      shipment.status = 'APPROVED';
      return ok(res, shipment);
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'relist-request') {
      const user = requireUser(req);
      if (user.role !== 'TRADER') throw forbidden();
      const shipment = findOr404(state.shipments, parts[1], 'الشحنة');
      if (shipment.ownerId !== user.id) throw forbidden('لا تملك صلاحية تعديل هذه الشحنة');
      if (shipment.status !== 'EXPIRED') throw new HttpError(422, 'INVALID_TRANSITION', 'هذه الحالة غير مسموحة في هذا التوقيت');
      shipment.status = 'RELIST_REQUESTED';
      return ok(res, shipment);
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'withdraw') {
      const user = requireUser(req);
      if (user.role !== 'TRADER') throw forbidden();
      const shipment = findOr404(state.shipments, parts[1], 'الشحنة');
      if (shipment.ownerId !== user.id) throw forbidden('لا تملك صلاحية تعديل هذه الشحنة');
      if (shipment.status === 'BOOKED') throw new HttpError(422, 'INVALID_TRANSITION', 'لا يمكن سحب شحنة محجوزة');
      shipment.status = 'CANCELLED';
      return ok(res, shipment);
    }
  }

  if (parts[0] === 'market') {
    const user = requireUser(req);
    if (!['TRADER', 'CRUSHER', 'FARMER'].includes(user.role)) throw forbidden();
    if (method === 'GET' && parts.length === 1) {
      let shipments = state.shipments.filter((item) => item.status === 'LISTED');
      if (query.get('materialId')) shipments = shipments.filter((item) => item.materialId === query.get('materialId'));
      if (query.get('gradeId')) shipments = shipments.filter((item) => item.gradeId === query.get('gradeId'));
      if (query.get('minWeightKg')) shipments = shipments.filter((item) => item.expectedWeightKg >= Number(query.get('minWeightKg')));
      if (query.get('maxWeightKg')) shipments = shipments.filter((item) => item.expectedWeightKg <= Number(query.get('maxWeightKg')));
      return ok(res, shipments.map(publicMarketShipment));
    }
    if (method === 'GET' && parts.length === 2) {
      const shipment = findOr404(state.shipments, parts[1], 'الشحنة');
      if (shipment.status !== 'LISTED') throw new HttpError(404, 'NOT_FOUND', 'الشحنة غير معروضة في السوق');
      return ok(res, publicMarketShipment(shipment));
    }
  }

  if (parts[0] === 'deals') {
    const user = requireUser(req);
    if (path === '/deals/book' && method === 'POST') {
      if (!['CRUSHER', 'FARMER'].includes(user.role)) throw forbidden();
      const shipment = findOr404(state.shipments, body.shipmentId, 'الشحنة');
      if (shipment.status !== 'LISTED') throw new HttpError(409, shipment.status === 'BOOKED' ? 'SHIPMENT_ALREADY_BOOKED' : 'SHIPMENT_NOT_LISTED', shipment.status === 'BOOKED' ? 'الشحنة محجوزة لطرف آخر' : 'الشحنة ليست معروضة للحجز');
      const deal = {
        id: id('deal'), shipmentId: shipment.id, traderId: shipment.ownerId, buyerId: user.id,
        status: 'PENDING_APPROVAL', lockedPriceCents: shipment.priceCents, lockedWeightKg: shipment.expectedWeightKg,
        buyerLabel: 'طرف معتمد #B7', traderLabel: shipment.traderLabel, material: shipment.material,
        createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      };
      state.deals.unshift(deal);
      shipment.status = 'BOOKED';
      return ok(res, deal);
    }
    if (method === 'GET' && parts.length === 1) {
      const deals = isAdmin(user) ? state.deals : state.deals.filter((deal) => dealInvolves(deal, user));
      if (!isAdmin(user) && deals.length === 0) throw forbidden('لا تملك صلاحية الوصول إلى مجموعة الصفقات');
      return ok(res, deals);
    }
    if (method === 'GET' && parts.length === 2) {
      const deal = findOr404(state.deals, parts[1], 'الصفقة');
      if (!isAdmin(user) && !dealInvolves(deal, user)) throw forbidden('لا تملك صلاحية الوصول إلى هذه الصفقة');
      return ok(res, deal);
    }
  }

  if (parts[0] === 'delivery') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      if (query.get('dealId')) dealForUser(query.get('dealId'), user);
      let deliveries = state.deliveries;
      if (!isAdmin(user)) {
        const involvedDealIds = new Set(state.deals.filter((deal) => dealInvolves(deal, user)).map((deal) => deal.id));
        deliveries = deliveries.filter((item) => involvedDealIds.has(item.dealId));
      }
      if (query.get('dealId')) deliveries = deliveries.filter((item) => item.dealId === query.get('dealId'));
      if (query.get('status')) deliveries = deliveries.filter((item) => item.status === query.get('status'));
      if (!isAdmin(user) && deliveries.length === 0) throw forbidden('لا تملك صلاحية الوصول إلى مجموعة عمليات التسليم');
      return ok(res, deliveries);
    }
    if (method === 'GET' && parts.length === 3 && parts[2] === 'preview') {
      const deal = dealForUser(parts[1], user);
      if (user.role !== 'CRUSHER' || deal.buyerId !== user.id) throw forbidden('معاينة الاستلام متاحة للمجرشة الطرفية فقط');
      const delivery = findOr404(state.deliveries, parts[1], 'عملية التسليم');
      const receivedWeightKg = Number(query.get('receivedWeightKg'));
      if (!receivedWeightKg) throw new HttpError(422, 'VALIDATION_ERROR', 'أدخل وزن الاستلام');
      return ok(res, deliveryPreview(delivery, receivedWeightKg));
    }
    if (method === 'GET' && parts.length === 2) {
      dealForUser(parts[1], user);
      return ok(res, findOr404(state.deliveries, parts[1], 'عملية التسليم'));
    }
    if (method === 'POST' && parts.length === 3 && parts[2] === 'receive') {
      const deal = dealForUser(parts[1], user);
      if (user.role !== 'CRUSHER' || deal.buyerId !== user.id) throw forbidden('تسجيل الاستلام متاح للمجرشة الطرفية فقط');
      const delivery = findOr404(state.deliveries, parts[1], 'عملية التسليم');
      const preview = deliveryPreview(delivery, Number(body.receivedWeightKg));
      delivery.receivedWeightKg = preview.receivedWeightKg;
      delivery.differenceKg = preview.differenceKg;
      delivery.withinTolerance = preview.withinTolerance;
      delivery.accountingWeightKg = preview.accountingWeightKg;
      if (!preview.withinTolerance) {
        delivery.status = 'IN_DISPUTE';
        state.disputes.unshift({
          id: id('dsp'), dealId: delivery.dealId, status: 'OPEN', description: body.notes ?? 'فتح نزاع تلقائي بسبب فرق الوزن.',
          evidenceIds: [], amountHeldCents: preview.estimatedHoldCents, decision: null, decisionNote: null,
          windowClosesAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), windowReopenedAt: null, createdAt: new Date().toISOString(),
        });
        throw new HttpError(422, 'WEIGHT_MISMATCH', 'فارق الوزن فوق التفاوت المسموح، فُتح نزاع تلقائياً');
      }
      delivery.status = 'DELIVERED';
      delivery.autoConfirmAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      return ok(res, delivery);
    }
    if (method === 'POST' && parts.length === 3 && parts[2] === 'confirm') {
      const deal = dealForUser(parts[1], user);
      if (user.role !== 'CRUSHER' || deal.buyerId !== user.id) throw forbidden('تأكيد الاستلام متاح للمجرشة الطرفية فقط');
      const delivery = findOr404(state.deliveries, parts[1], 'عملية التسليم');
      if (delivery.status === 'IN_DISPUTE') throw new HttpError(422, 'INVALID_TRANSITION', 'لا يمكن التأكيد أثناء النزاع');
      delivery.status = 'CLOSED';
      deal.status = 'CLOSED';
      return ok(res, delivery);
    }
  }

  if (parts[0] === 'disputes') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      let disputes = state.disputes;
      if (!isAdmin(user)) {
        const involvedDealIds = new Set(state.deals.filter((deal) => dealInvolves(deal, user)).map((deal) => deal.id));
        disputes = disputes.filter((item) => involvedDealIds.has(item.dealId));
      }
      if (!isAdmin(user) && disputes.length === 0) throw forbidden('لا تملك صلاحية الوصول إلى مجموعة النزاعات');
      return ok(res, disputes);
    }
    if (method === 'POST' && parts.length === 1) {
      if (user.role !== 'CRUSHER') throw forbidden('فتح النزاع متاح للمجرشة فقط');
      const deal = dealForUser(body.dealId, user);
      if (deal.buyerId !== user.id) throw forbidden('يمكن فتح نزاع للصفقات التي تكون فيها المجرشة مشترية فقط');
      const dispute = {
        id: id('dsp'), dealId: deal.id, status: 'OPEN', description: body.description ?? '',
        evidenceIds: body.evidenceIds ?? [], amountHeldCents: 0, decision: null, decisionNote: null,
        windowClosesAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), windowReopenedAt: null, createdAt: new Date().toISOString(),
      };
      state.disputes.unshift(dispute);
      const delivery = state.deliveries.find((item) => item.dealId === dispute.dealId);
      if (delivery) delivery.status = 'IN_DISPUTE';
      return ok(res, dispute);
    }
    if (method === 'GET' && parts.length === 2) {
      const dispute = findOr404(state.disputes, parts[1], 'النزاع');
      dealForUser(dispute.dealId, user);
      return ok(res, dispute);
    }
    if (method === 'POST' && parts.length === 3 && parts[2] === 'evidence') {
      const dispute = findOr404(state.disputes, parts[1], 'النزاع');
      const deal = state.deals.find((entry) => entry.id === dispute.dealId);
      if (!deal || !dealInvolves(deal, user)) throw forbidden('إضافة الأدلة متاحة لطرفا النزاع فقط');
      dispute.evidenceIds = [...(dispute.evidenceIds ?? []), ...(body.evidenceIds ?? [])];
      return ok(res, dispute);
    }
  }

  if (parts[0] === 'farmers') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      let farmers = state.farmers;
      if (isAdmin(user)) {
        farmers = [...farmers];
      } else if (user.role === 'MILK_COLLECTOR') {
        farmers = farmers.filter((farmer) => farmerMatchesCollector(farmer, user));
      } else {
        throw forbidden('هذه القائمة متاحة للإدارة والحالب فقط');
      }
      return ok(res, farmers.map(({ account, ...farmer }) => ({ ...farmer, account })));
    }
    if (method === 'GET' && parts.length === 3 && parts[2] === 'account') {
      const farmer = farmerById(parts[1]);
      if (!farmer?.account) throw new HttpError(404, 'NOT_FOUND', 'حساب الفلاح غير موجود');
      const ownAccount = farmer.id === user.id || farmer.account.farmerId === user.id;
      if (!isAdmin(user) && !ownAccount && !(user.role === 'MILK_COLLECTOR' && farmerMatchesCollector(farmer, user))) {
        throw forbidden('لا تملك صلاحية الوصول إلى حساب هذا الفلاح');
      }
      return ok(res, farmer.account);
    }
    if (path === '/farmers/feed-requests' && method === 'POST') {
      if (user.role !== 'FARMER') throw forbidden();
      const material = state.materials.find((item) => item.id === body.materialId);
      const request = {
        id: id('feed'), farmerId: user.id, status: 'PENDING', material: material ? { name: material.name } : undefined,
        grade: body.gradeId, weightKg: Number(body.weightKg), createdAt: new Date().toISOString(),
      };
      state.feedRequests.unshift(request);
      return ok(res, request);
    }
  }

  if (parts[0] === 'consignments') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      if (isAdmin(user)) return ok(res, state.consignments);
      if (user.role !== 'FARMER') throw forbidden('هذه القائمة متاحة للإدارة والفلاح فقط');
      return ok(res, state.consignments.filter((item) => item.farmerId === user.id));
    }
    if (method === 'POST' && parts.length === 1) {
      if (user.role !== 'FARMER') throw forbidden();
      const material = state.materials.find((item) => item.id === body.materialId);
      const consignment = {
        id: id('con'), farmerId: user.id, status: 'RECEIVED', material: material ? { id: material.id, name: material.name } : undefined,
        grade: body.gradeId, weightKg: Number(body.weightKg), dropPointId: body.dropPointId, priceCents: null, createdAt: new Date().toISOString(),
      };
      state.consignments.unshift(consignment);
      return ok(res, consignment);
    }
  }

  if (parts[0] === 'guarantees') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      if (isAdmin(user)) return ok(res, state.guarantees);
      if (user.role !== 'MILK_COLLECTOR') throw forbidden('هذه القائمة متاحة للإدارة والحالب فقط');
      return ok(res, state.guarantees.filter((item) => item.collectorId === user.id));
    }
    if (method === 'GET' && parts.length === 2) {
      const guarantee = findOr404(state.guarantees, parts[1], 'الكفالة');
      const involved = guarantee.collectorId === user.id || (guarantee.farmerIds ?? []).includes(user.id);
      if (!isAdmin(user) && !involved) throw forbidden('لا تملك صلاحية الوصول إلى هذه الكفالة');
      return ok(res, guarantee);
    }
    if (method === 'POST' && parts.length === 3 && parts[2] === 'sign') {
      if (user.role !== 'MILK_COLLECTOR') throw forbidden();
      if (body.password !== user.password) throw new HttpError(422, 'PASSWORD_RECHECK_REQUIRED', 'يلزم إدخال كلمة المرور مجدداً');
      const guarantee = findOr404(state.guarantees, parts[1], 'الكفالة');
      if (guarantee.collectorId !== user.id) throw forbidden('لا تملك صلاحية توقيع هذه الكفالة');
      guarantee.status = 'ACTIVE';
      return ok(res, guarantee);
    }
    if (method === 'POST' && parts.length === 3 && parts[2] === 'collect') {
      if (user.role !== 'MILK_COLLECTOR') throw forbidden();
      const guarantee = findOr404(state.guarantees, parts[1], 'الكفالة');
      if (guarantee.collectorId !== user.id) throw forbidden('لا تملك صلاحية التحصيل من هذه الكفالة');
      if (guarantee.status !== 'ACTIVE') throw new HttpError(422, 'NO_ACTIVE_GUARANTEE', 'لا توجد كفالة نافذة لهذا الفلاح');
      const farmer = farmerById(body.farmerId);
      if (!farmer?.account) throw new HttpError(404, 'NOT_FOUND', 'حساب الفلاح غير موجود');
      const linkedFarmerIds = [farmer.id, farmer.account.farmerId];
      if (!linkedFarmerIds.some((farmerId) => (guarantee.farmerIds ?? []).includes(farmerId))) {
        throw new HttpError(422, 'NO_ACTIVE_GUARANTEE', 'لا توجد كفالة نافذة لهذا الفلاح');
      }
      const amountCents = Number(body.amountCents);
      if (amountCents > guarantee.remainingCents) throw new HttpError(422, 'GUARANTEE_CAP_EXCEEDED', 'الطلب يتجاوز الفرق المتبقي من سقف الكفالة');
      guarantee.remainingCents -= amountCents;
      farmer.account.debtCents = Math.max(0, farmer.account.debtCents - amountCents);
      farmer.account.balanceCents += amountCents;
      farmer.account.balanceNegative = farmer.account.balanceCents < 0;
      return ok(res, { id: id('collect'), status: 'CONFIRMED', collectedCents: amountCents, commissionCents: Math.round(amountCents * 0.01), message: 'تم تسجيل التحصيل بنجاح' });
    }
  }

  if (parts[0] === 'notifications') {
    const user = requireUser(req);
    if (method === 'GET' && parts.length === 1) {
      let notifications = userNotifications(user);
      if (query.get('unread') === 'true') notifications = notifications.filter((item) => !item.isRead);
      return ok(res, notifications);
    }
    if (method === 'PATCH' && path === '/notifications/read-all') {
      userNotifications(user).forEach((item) => { item.isRead = true; });
      return ok(res, { message: 'تم تحديد الكل كمقروء' });
    }
    if (method === 'PATCH' && ((parts.length === 3 && parts[2] === 'read') || parts.length === 2)) {
      const notification = userNotification(user, parts[1]);
      notification.isRead = true;
      return ok(res, notification);
    }
  }

  throw new HttpError(404, 'NOT_FOUND', `Mock endpoint not found: ${method} ${path}`);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const body = await readBody(req);
    const idempotency = prepareIdempotency(req, url, body, res);
    if (idempotency?.replay) {
      writeJson(res, idempotency.replay.status, idempotency.replay.body);
      return;
    }
    if (idempotency?.pending) {
      await idempotency.pending.completion;
      writeJson(res, idempotency.pending.status, idempotency.pending.body);
      return;
    }
    await route(req, res, url, body);
  } catch (error) {
    fail(res, error);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const address = server.address();
  const listeningPort = typeof address === 'object' && address ? address.port : PORT;
  console.log(`Mobile mock API listening on http://0.0.0.0:${listeningPort}${API_PREFIX}`);
  console.log('Demo password: 123456');
  console.log('Trader:     0991111111');
  console.log('Crusher:    0992222222');
  console.log('Farmer:     0993333333');
  console.log('Collector:  0994444444');
  console.log('Rejected:   0997777777');
});
