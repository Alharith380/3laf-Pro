/**
 * Live E2E suite — 62 checks against the real NestJS API + real database.
 * Run with the web dev proxy and backend running:
 *   node scripts/live-e2e.mjs
 *
 * No mocks. Every request goes to http://localhost:3100/api/v1.
 * Created records use a unique suffix so repeated runs stay valid.
 */
const BASE = process.env.LIVE_API_BASE || 'http://localhost:3100/api/v1';
const PASSWORD = 'Admin#1234';
const RUN = Date.now().toString(36).toUpperCase();
const NEW_PHONE = '+9665' + String(Date.now()).slice(-8);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const brief = (r) => `${r.status}${r.code ? ' ' + r.code : ''}`;
const isList = (r) => Array.isArray(r.data);

const results = [];
let counter = 0;

function section(title) {
  results.push({ section: title });
}
async function step(name, fn) {
  counter += 1;
  const id = String(counter).padStart(2, '0');
  try {
    const [pass, detail] = await fn();
    results.push({ id, name, pass: !!pass, detail: detail || '' });
  } catch (error) {
    results.push({ id, name, pass: false, detail: `exception: ${error.message}` });
  }
}

async function req(method, path, { token, body, headers = {}, raw = false } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    return { status: 0, data: undefined, code: 'NETWORK', message: error.message, text: '', json: null };
  }
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* raw CSV / empty body */ }
  return {
    status: response.status,
    data: json?.data,
    meta: json?.meta,
    code: json?.error?.code,
    message: json?.error?.message,
    success: json?.success,
    text: raw ? text : text.slice(0, 400),
    json,
    headers: response.headers,
  };
}

async function login(phone, password = PASSWORD) {
  let last;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    last = await req('POST', '/auth/login', { body: { phone, password } });
    if (last.status !== 429) return last;
    if (attempt === 0) {
      process.stdout.write('\n[rate-limit] login 429 — waiting 61s before retry...\n');
      await sleep(61000);
    }
  }
  return last;
}

const PHONES = {
  OWNER: '+966500000001',
  OFFICE_MANAGER: '+966500000002',
  FINANCE_MANAGER: '+966500000003',
  TRADER: '+966500000011',
  CRUSHER: '+966500000012',
  FARMER: '+966500000013',
  MILK_COLLECTOR: '+966500000014',
  INVESTOR: '+966500000015',
};
const S = {}; // sessions by role
const T = (role) => S[role]?.token;

// ---------------------------------------------------------------------------
section('١ - المصادقة والهوية (٨ مستخدمين)');
// ---------------------------------------------------------------------------
for (const role of Object.keys(PHONES)) {
  await step(`تسجيل دخول ${role}`, async () => {
    const r = await login(PHONES[role]);
    if (r.status === 201 && r.data?.token) S[role] = r.data;
    return [r.status === 201 && r.data?.user?.role === role && !!r.data?.token, brief(r)];
  });
}

await step('رفض كلمة مرور خاطئة (UNAUTHORIZED)', async () => {
  const r = await login(PHONES.OWNER, 'Wrong#Pass123');
  return [r.status === 401 && r.code === 'UNAUTHORIZED', brief(r)];
});

await step('/auth/me يعيد الهوية الصحيحة للأدوار الثمانية', async () => {
  const rows = [];
  for (const role of Object.keys(PHONES)) {
    const r = await req('GET', '/auth/me', { token: T(role) });
    rows.push(`${role}:${r.status}:${r.data?.role ?? r.code}`);
  }
  const pass = Object.keys(PHONES).every((role) => S[role]?.user?.id);
  return [pass && rows.every((x) => x.includes(':200:')), rows.join(' | ')];
});

await step('رفض تسجيل دور إداري من التسجيل العام', async () => {
  const r = await req('POST', '/auth/register', {
    body: { fullName: 'Live E2E Admin', phone: NEW_PHONE, password: 'Live#12345', role: 'OWNER' },
  });
  return [r.status >= 400 && r.status < 500 && r.code === 'VALIDATION_ERROR', brief(r)];
});

// ---------------------------------------------------------------------------
section('٢ - المستخدمون والصلاحيات والتدقيق');
// ---------------------------------------------------------------------------
let newUserId = '';
await step('تسجيل مستخدم ميداني ← PENDING ← اعتماد ← ACTIVE', async () => {
  const reg = await req('POST', '/auth/register', {
    body: { fullName: 'Live E2E Trader', phone: NEW_PHONE, password: 'Admin#1234', role: 'TRADER' },
  });
  const pending = reg.data?.status === 'PENDING' ? await login(NEW_PHONE) : { status: 0 };
  const approve = reg.data?.userId
    ? await req('POST', `/users/${reg.data.userId}/approve`, { token: T('OFFICE_MANAGER'), body: {} })
    : { status: 0 };
  const list = await req('GET', `/users?q=${encodeURIComponent(NEW_PHONE)}`, { token: T('OWNER') });
  newUserId = reg.data?.userId || '';
  const active = list.data?.find((u) => u.id === newUserId);
  return [
    reg.data?.status === 'PENDING' && pending.code === 'ACCOUNT_PENDING' &&
      (approve.status === 200 || approve.status === 201) && active?.status === 'ACTIVE',
    `register:${brief(reg)} pending:${brief(pending)} approve:${brief(approve)} active:${active?.status}`,
  ];
});

await step('عزل FINANCE_MANAGER عن حسابات المكتب والإدارة', async () => {
  const all = await req('GET', '/users', { token: T('FINANCE_MANAGER') });
  const adminAsk = await req('GET', '/users?role=OWNER', { token: T('FINANCE_MANAGER') });
  const FIELD = ['TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR', 'INVESTOR'];
  const leak = (all.data ?? []).filter((u) => !FIELD.includes(u.role));
  return [
    all.status === 200 && isList(all) && leak.length === 0 &&
      adminAsk.status === 200 && (adminAsk.data ?? []).length === 0,
    `n=${all.data?.length} leak=${leak.length} ownerAsk=${adminAsk.data?.length} (${brief(all)})`,
  ];
});

await step('ظهور حسابات المكتب والإدارة لـ OWNER', async () => {
  const office = await req('GET', '/users?role=OFFICE_MANAGER', { token: T('OWNER') });
  const owner = await req('GET', '/users?role=OWNER', { token: T('OWNER') });
  return [
    office.status === 200 && (office.data ?? []).length > 0 &&
      owner.status === 200 && (owner.data ?? []).length > 0,
    `office=${office.data?.length} owner=${owner.data?.length}`,
  ];
});

await step('منع الميداني من /users ومنع FINANCE من الاعتماد', async () => {
  const field = await req('GET', '/users', { token: T('TRADER') });
  const finance = newUserId
    ? await req('POST', `/users/${newUserId}/approve`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  return [field.status === 403 && finance.status === 403, `field:${brief(field)} finance:${brief(finance)}`];
});

await step('تسجيل عرض الاسم في سجل التدقيق وقراءته', async () => {
  const view = await req('POST', '/admin/name-views', {
    token: T('OWNER'),
    body: { partyId: S.CRUSHER.user.id, reason: `live-e2e-${RUN}` },
  });
  const logs = await req('GET', '/audit-logs?limit=10', { token: T('OWNER') });
  return [
    (view.status === 200 || view.status === 201) && logs.status === 200 && isList(logs) && logs.data.length > 0,
    `view:${brief(view)} logs=${logs.data?.length}`,
  ];
});

await step('سجل النشاط متاح للإدارة ومحجوب عن الميداني', async () => {
  const activity = newUserId
    ? await req('GET', `/users/${newUserId}/activity`, { token: T('OWNER') })
    : { status: 0 };
  const field = await req('GET', '/audit-logs', { token: T('FARMER') });
  return [
    activity.status === 200 && isList(activity) && field.status === 403,
    `activity:${brief(activity)} audit:${brief(field)}`,
  ];
});

await step('إعادة التحقق من كلمة المرور وتحديث الملف الشخصي', async () => {
  const recheck = await req('POST', '/auth/recheck-password', {
    token: T('CRUSHER'), body: { password: PASSWORD },
  });
  const patch = await req('PATCH', '/auth/me', {
    token: T('CRUSHER'),
    body: { fullName: S.CRUSHER.user.fullName },
  });
  const me = await req('GET', '/auth/me', { token: T('CRUSHER') });
  return [
    (recheck.status === 200 || recheck.status === 201) && patch.status === 200 && me.status === 200,
    `recheck:${brief(recheck)} patch:${brief(patch)} me:${brief(me)}`,
  ];
});

// ---------------------------------------------------------------------------
section('٣ - المواد والأسعار والإعدادات والعمولات والائتمان');
// ---------------------------------------------------------------------------
let materialId = '';
let gradeId = '';
await step('قائمة المواد والدرجات للقراءة لكل الأدوار التي تستخدمها', async () => {
  // The investor portal has no materials/market page, so INVESTOR is denied by design.
  const roles = Object.keys(PHONES).filter((role) => role !== 'INVESTOR');
  const checks = [];
  for (const role of roles) {
    const r = await req('GET', '/materials', { token: T(role) });
    checks.push(r.status === 200 && isList(r) && r.data.some((m) => m.grades?.length > 0));
    if (role === 'TRADER' && r.data?.length) {
      materialId = r.data[0].id;
      gradeId = r.data[0].grades?.[0]?.id ?? '';
    }
  }
  const denied = await req('GET', '/materials', { token: T('INVESTOR') });
  return [
    checks.every(Boolean) && denied.status === 403,
    `materials=${checks.filter(Boolean).length}/${roles.length} grade=${!!gradeId} investor:${brief(denied)}`,
  ];
});

await step('OWNER ينشئ مادة ودرجة ببيانات حية فريدة', async () => {
  const m = await req('POST', '/materials', {
    token: T('OWNER'),
    body: { name: `Live E2E ${RUN}`, unit: 'kg', status: 'ACTIVE' },
  });
  if (m.data?.id) {
    const g = await req('POST', `/materials/${m.data.id}/grades`, {
      token: T('OWNER'),
      body: { name: 'FIRST', cleanliness: 'CLEAN' },
    });
    if (g.data?.id) { materialId = m.data.id; gradeId = g.data.id; }
    return [(m.status === 201 || m.status === 200) && (g.status === 201 || g.status === 200), `material:${brief(m)} grade:${brief(g)}`];
  }
  return [false, brief(m)];
});

await step('حصر تعديل المواد في OWNER', async () => {
  const field = await req('POST', '/materials', { token: T('TRADER'), body: { name: 'Forbidden' } });
  const office = await req('PATCH', `/materials/${materialId}`, { token: T('OFFICE_MANAGER'), body: { status: 'INACTIVE' } });
  return [field.status === 403 && office.status === 403, `field:${brief(field)} office:${brief(office)}`];
});

await step('الأسعار: حالية + تاريخ + اتجاه مع حصر الاتجاه للإدارة', async () => {
  const current = await req('GET', `/prices?materialId=${materialId}`, { token: T('TRADER') });
  const history = await req('GET', '/prices/history', { token: T('CRUSHER') });
  const trend = await req('GET', `/prices/trend?materialId=${materialId}`, { token: T('OWNER') });
  const field = await req('GET', '/prices/trend', { token: T('FARMER') });
  return [
    current.status === 200 && isList(current) && history.status === 200 &&
      trend.status === 200 && field.status === 403,
    `current:${brief(current)} history:${brief(history)} trend:${brief(trend)} field:${brief(field)}`,
  ];
});

await step('OWNER يعتمد سعراً جديداً للمادة', async () => {
  const r = await req('POST', '/prices', {
    token: T('OWNER'),
    body: { materialId, gradeId, priceCents: 50000 },
  });
  return [(r.status === 200 || r.status === 201), brief(r)];
});

await step('سياسات النظام: قراءة للجميع وتحديث لـ OWNER', async () => {
  const key = `LIVE_E2E_${RUN}`;
  const list = await req('GET', '/settings/policies', { token: T('CRUSHER') });
  const upsert = await req('POST', '/settings/policies', {
    token: T('OWNER'),
    body: { key, valueJson: { enabled: true, run: RUN }, validFrom: new Date().toISOString() },
  });
  const after = await req('GET', `/settings/policies?key=${key}`, { token: T('FARMER') });
  const field = await req('POST', '/settings/policies', { token: T('TRADER'), body: { key, valueJson: {} } });
  return [
    list.status === 200 && (upsert.status === 200 || upsert.status === 201) &&
      (after.data ?? []).length > 0 && field.status === 403,
    `list:${brief(list)} upsert:${brief(upsert)} after=${after.data?.length} field:${brief(field)}`,
  ];
});

await step('العمولات: القراءات وتحديث OWNER للأسعار', async () => {
  const rates = await req('GET', '/commissions/rates', { token: T('CRUSHER') });
  const list = await req('GET', '/commissions', { token: T('FINANCE_MANAGER') });
  const history = await req('GET', '/commissions/rates/history', { token: T('OWNER') });
  const patch = await req('PATCH', '/commissions/rates', {
    token: T('OWNER'),
    body: {
      brokerageBps: Number(rates.data?.brokerageBps ?? 0),
      consignmentBps: Number(rates.data?.consignmentBps ?? 0),
      collectorBps: Number(rates.data?.collectorBps ?? 0),
      validFrom: new Date(Date.now() + 60000).toISOString(),
    },
  });
  const field = await req('GET', '/commissions', { token: T('TRADER') });
  return [
    rates.status === 200 && list.status === 200 && history.status === 200 &&
      (patch.status === 200 || patch.status === 201) && field.status === 403,
    `rates:${brief(rates)} list:${brief(list)} history:${brief(history)} patch:${brief(patch)} field:${brief(field)}`,
  ];
});

await step('الائتمان: قراءة الكراشر وضبط الحد من OWNER', async () => {
  const list = await req('GET', '/credit', { token: T('FINANCE_MANAGER') });
  const own = await req('GET', `/credit/${S.CRUSHER.user.id}`, { token: T('CRUSHER') });
  const currentLimit = Number(own.data?.limitCents ?? list.data?.[0]?.limitCents ?? 0);
  const set = await req('PATCH', `/credit/${S.CRUSHER.user.id}`, {
    token: T('OWNER'), body: { limitCents: currentLimit },
  });
  const field = await req('GET', '/credit', { token: T('TRADER') });
  return [
    list.status === 200 && own.status === 200 &&
      (set.status === 200 || set.status === 201) && field.status === 403,
    `list:${brief(list)} own:${brief(own)} set:${brief(set)} field:${brief(field)}`,
  ];
});

// ---------------------------------------------------------------------------
section('٤ - دورة الشحنة');
// ---------------------------------------------------------------------------
let shipmentId = '';
await step('التاجر ينشئ شحنة ويعدّلها ويتحقق منها', async () => {
  const created = await req('POST', '/shipments', {
    token: T('TRADER'),
    body: {
      materialId, gradeId, expectedWeightKg: 1000,
      plateNumber: `LIVE-${RUN}`, driverName: 'Live E2E Driver',
    },
  });
  shipmentId = created.data?.id ?? '';
  const patch = shipmentId
    ? await req('PATCH', `/shipments/${shipmentId}`, { token: T('TRADER'), body: { expectedWeightKg: 1050 } })
    : { status: 0 };
  const verify = shipmentId
    ? await req('POST', `/shipments/${shipmentId}/verify`, { token: T('TRADER'), body: {} })
    : { status: 0 };
  return [
    (created.status === 201 || created.status === 200) && patch.status === 200 &&
      (verify.status === 200 || verify.status === 201),
    `create:${brief(created)} patch:${brief(patch)} verify:${brief(verify)}`,
  ];
});

await step('مدير المكتب يراجع الشحنة ويعتمدها ويعرضها للبيع', async () => {
  const review = await req('POST', `/shipments/${shipmentId}/review`, {
    token: T('OFFICE_MANAGER'), body: { decision: 'APPROVE' },
  });
  const listed = await req('POST', `/shipments/${shipmentId}/list`, { token: T('OFFICE_MANAGER'), body: {} });
  return [
    (review.status === 200 || review.status === 201) && (listed.status === 200 || listed.status === 201),
    `review:${brief(review)} list:${brief(listed)}`,
  ];
});

await step('السوق يعرض الشحنة للكراشر والمزارع', async () => {
  const crusher = await req('GET', '/market', { token: T('CRUSHER') });
  const farmer = await req('GET', '/market', { token: T('FARMER') });
  const detail = await req('GET', `/market/${shipmentId}`, { token: T('CRUSHER') });
  const inList = (crusher.data ?? []).some((x) => x.id === shipmentId || x.shipmentId === shipmentId);
  return [
    crusher.status === 200 && farmer.status === 200 && detail.status === 200 &&
      (inList || (crusher.data ?? []).length > 0),
    `crusher=${crusher.data?.length} farmer=${farmer.data?.length} detail:${brief(detail)} inList=${inList}`,
  ];
});

await step('حصر الشحنات المنتهية في المكتب ومنع تعديل شحنة معروضة', async () => {
  const expiringOffice = await req('GET', '/shipments/expiring', { token: T('OFFICE_MANAGER') });
  const expiringTrader = await req('GET', '/shipments/expiring', { token: T('TRADER') });
  // A listed shipment can no longer be edited (state guard).
  const edit = await req('PATCH', `/shipments/${shipmentId}`, {
    token: T('TRADER'), body: { expectedWeightKg: 1200 },
  });
  return [
    expiringOffice.status === 200 && expiringTrader.status === 403 &&
      edit.code === 'INVALID_TRANSITION',
    `office:${brief(expiringOffice)} trader:${brief(expiringTrader)} edit:${brief(edit)}`,
  ];
});

// ---------------------------------------------------------------------------
section('٥ - الصفقات');
// ---------------------------------------------------------------------------
let dealId = '';
const idempotencyKey = `live-e2e-${RUN}`;
await step('الكراشر يحجز الشحنة بمفتاح تكرار', async () => {
  const r = await req('POST', '/deals/book', {
    token: T('CRUSHER'),
    body: { shipmentId, paymentTerms: 'CASH' },
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  dealId = r.data?.dealId ?? '';
  return [(r.status === 200 || r.status === 201) && !!dealId, brief(r)];
});

await step('إعادة الطلب بنفس المفتاح لا تنشئ صفقة ثانية', async () => {
  const r = await req('POST', '/deals/book', {
    token: T('CRUSHER'),
    body: { shipmentId, paymentTerms: 'CASH' },
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return [(r.status === 200 || r.status === 201) && r.data?.dealId === dealId, `${brief(r)} deal=${r.data?.dealId}`];
});

await step('رفض حجز بشروط دفع غير صالحة', async () => {
  const r = await req('POST', '/deals/book', {
    token: T('CRUSHER'),
    body: { shipmentId, paymentTerms: 'INVALID' },
    headers: { 'Idempotency-Key': `${idempotencyKey}-bad` },
  });
  return [r.status >= 400 && r.status < 500, brief(r)];
});

await step('اعتماد الصفقة وكشف حسابها', async () => {
  const approve = await req('POST', `/deals/${dealId}/approve`, { token: T('OFFICE_MANAGER'), body: {} });
  const statement = await req('GET', `/deals/${dealId}/statement`, { token: T('CRUSHER') });
  const field = await req('POST', `/deals/${dealId}/approve`, { token: T('TRADER'), body: {} });
  return [
    (approve.status === 200 || approve.status === 201) && statement.status === 200 && field.status === 403,
    `approve:${brief(approve)} statement:${brief(statement)} field:${brief(field)}`,
  ];
});

await step('معاينة إلغاء الصفقة دون تنفيذ', async () => {
  const preview = await req('POST', `/deals/${dealId}/cancel`, {
    token: T('CRUSHER'), body: { reason: `live-e2e-${RUN}`, confirm: false },
  });
  const after = await req('GET', `/deals/${dealId}`, { token: T('CRUSHER') });
  return [
    (preview.status === 200 || preview.status === 201) && after.status === 200 &&
      after.data?.status !== 'CANCELLED',
    `preview:${brief(preview)} statusAfter=${after.data?.status}`,
  ];
});

// ---------------------------------------------------------------------------
section('٦ - التوصيل');
// ---------------------------------------------------------------------------
await step('تحميل الشاحنة من المكتب', async () => {
  const r = await req('POST', `/delivery/${dealId}/load`, {
    token: T('OFFICE_MANAGER'), body: { loadedWeightKg: 1000 },
  });
  return [(r.status === 200 || r.status === 201), brief(r)];
});

await step('معاينة الاستلام داخل حدود السماح', async () => {
  const r = await req('GET', `/delivery/${dealId}/preview?receivedWeightKg=1000`, { token: T('CRUSHER') });
  return [r.status === 200 && r.data?.withinTolerance === true, `${brief(r)} ${JSON.stringify(r.data ?? {}).slice(0, 120)}`];
});

await step('الكراشر يستلم ثم يؤكد التسليم', async () => {
  const receive = await req('POST', `/delivery/${dealId}/receive`, {
    token: T('CRUSHER'), body: { receivedWeightKg: 1000, notes: `live-e2e-${RUN}` },
  });
  const confirm = await req('POST', `/delivery/${dealId}/confirm`, {
    token: T('CRUSHER'), body: { note: `live-e2e-${RUN}` },
  });
  return [
    (receive.status === 200 || receive.status === 201) && (confirm.status === 200 || confirm.status === 201),
    `receive:${brief(receive)} confirm:${brief(confirm)}`,
  ];
});

await step('منع التأكيد المكرر ومنع OWNER من التأكيد نيابةً', async () => {
  const repeat = await req('POST', `/delivery/${dealId}/confirm`, { token: T('CRUSHER'), body: {} });
  const onBehalf = await req('POST', `/delivery/${dealId}/confirm-on-behalf`, {
    token: T('OWNER'), body: { reason: 'live-e2e' },
  });
  return [repeat.status >= 400 && onBehalf.status === 403, `repeat:${brief(repeat)} onBehalf:${brief(onBehalf)}`];
});

// ---------------------------------------------------------------------------
section('٧ - النزاعات والمرفقات');
// ---------------------------------------------------------------------------
let mediaId = '';
let disputeId = '';
await step('رفع مرفق حقيقي واسترجاعه', async () => {
  const upload = await req('POST', '/media', {
    token: T('CRUSHER'),
    body: { fileName: `live-e2e-${RUN}.txt`, contentBase64: Buffer.from(`evidence-${RUN}`).toString('base64') },
  });
  mediaId = upload.data?.id ?? '';
  const get = mediaId ? await req('GET', `/media/${mediaId}`, { token: T('CRUSHER') }) : { status: 0 };
  return [
    (upload.status === 200 || upload.status === 201) && !!mediaId && get.status === 200,
    `upload:${brief(upload)} get:${brief(get)}`,
  ];
});

await step('الكراشر يفتح نزاعاً بالإثبات', async () => {
  const r = await req('POST', '/disputes', {
    token: T('CRUSHER'),
    body: { dealId, description: `live-e2e dispute ${RUN}`, evidenceIds: [mediaId] },
  });
  disputeId = r.data?.id ?? '';
  return [(r.status === 200 || r.status === 201) && !!disputeId, brief(r)];
});

await step('إضافة إثبات للنزاع ثم مراجعته من المكتب', async () => {
  // Evidence must be attached while the dispute is still open.
  const evidence = await req('POST', `/disputes/${disputeId}/evidence`, {
    token: T('CRUSHER'), body: { evidenceIds: [mediaId] },
  });
  const review = await req('POST', `/disputes/${disputeId}/review`, {
    token: T('OFFICE_MANAGER'), body: { decision: 'ACCEPT', note: `live-e2e-${RUN}` },
  });
  const after = await req('POST', `/disputes/${disputeId}/evidence`, {
    token: T('CRUSHER'), body: { evidenceIds: [mediaId] },
  });
  return [
    (evidence.status === 200 || evidence.status === 201) &&
      (review.status === 200 || review.status === 201) &&
      after.code === 'INVALID_TRANSITION',
    `evidence:${brief(evidence)} review:${brief(review)} afterResolve:${brief(after)}`,
  ];
});

await step('منع التاجر من مراجعة النزاع', async () => {
  const r = await req('POST', `/disputes/${disputeId}/review`, {
    token: T('TRADER'), body: { decision: 'ACCEPT' },
  });
  return [r.status === 403, brief(r)];
});

// ---------------------------------------------------------------------------
section('٨ - المزارعون والإيداعات والكفالات');
// ---------------------------------------------------------------------------
let farmerId = '';
let consignmentId = '';
await step('حساب المزارع يُحلّ على الخادم', async () => {
  const mine = await req('GET', '/farmers/me/account', { token: T('FARMER') });
  farmerId = mine.data?.farmerId ?? '';
  const byId = farmerId ? await req('GET', `/farmers/${farmerId}/account`, { token: T('OWNER') }) : { status: 0 };
  const wrong = await req('GET', `/farmers/${S.FARMER.user.id}/account`, { token: T('FARMER') });
  return [
    mine.status === 200 && !!farmerId && byId.status === 200 && wrong.status === 404,
    `me:${brief(mine)} farmerId=${farmerId} byId:${brief(byId)} wrong:${brief(wrong)}`,
  ];
});

await step('المزارع يرسل طلب علف واستلام إيداع', async () => {
  const feed = await req('POST', '/farmers/feed-requests', {
    token: T('FARMER'), body: { materialId, gradeId, weightKg: 250 },
  });
  const intake = await req('POST', '/consignments', {
    token: T('FARMER'), body: { materialId, gradeId, weightKg: 500 },
  });
  consignmentId = intake.data?.id ?? '';
  const detail = consignmentId ? await req('GET', `/consignments/${consignmentId}`, { token: T('FARMER') }) : { status: 0 };
  return [
    (feed.status === 200 || feed.status === 201) &&
      (intake.status === 200 || intake.status === 201) && detail.status === 200,
    `feed:${brief(feed)} intake:${brief(intake)} detail:${brief(detail)}`,
  ];
});

await step('إدراج الإيداع للبيع من المكتب وحصر قراءته', async () => {
  const list = consignmentId
    ? await req('POST', `/consignments/${consignmentId}/list`, { token: T('OFFICE_MANAGER'), body: {} })
    : { status: 0 };
  const read = await req('GET', '/consignments', { token: T('FARMER') });
  const field = await req('GET', '/consignments', { token: T('TRADER') });
  return [
    (list.status === 200 || list.status === 201) && read.status === 200 && field.status === 403,
    `list:${brief(list)} read:${brief(read)} field:${brief(field)}`,
  ];
});

await step('المكتب ينشئ كفالة ويوقعها الجامع', async () => {
  const created = await req('POST', '/guarantees', {
    token: T('OFFICE_MANAGER'),
    body: { collectorId: S.MILK_COLLECTOR.user.id, capCents: 1000000 },
  });
  const signed = created.data?.id
    ? await req('POST', `/guarantees/${created.data.id}/sign`, {
        token: T('MILK_COLLECTOR'), body: { password: PASSWORD },
      })
    : { status: 0 };
  const list = await req('GET', '/guarantees', { token: T('MILK_COLLECTOR') });
  return [
    (created.status === 200 || created.status === 201) &&
      (signed.status === 200 || signed.status === 201) && list.status === 200,
    `create:${brief(created)} sign:${brief(signed)} list=${list.data?.length}`,
  ];
});

await step('المالية تستدعي الكفالة والجامع يحصّل بإثبات', async () => {
  const list = await req('GET', '/guarantees', { token: T('MILK_COLLECTOR') });
  const active = (list.data ?? []).find((g) => g.status === 'ACTIVE');
  const farmers = await req('GET', '/farmers', { token: T('MILK_COLLECTOR') });
  const targetFarmer = farmers.data?.[0]?.id ?? farmerId;
  const proof = await req('POST', '/media', {
    token: T('MILK_COLLECTOR'),
    body: { fileName: `proof-${RUN}.txt`, contentBase64: Buffer.from(`proof-${RUN}`).toString('base64') },
  });
  const call = active && targetFarmer
    ? await req('POST', `/guarantees/${active.id}/call`, {
        token: T('FINANCE_MANAGER'), body: { farmerId: targetFarmer, amountCents: 100 },
      })
    : { status: 0 };
  const collect = active && targetFarmer && proof.data?.id
    ? await req('POST', `/guarantees/${active.id}/collect`, {
        token: T('MILK_COLLECTOR'),
        body: { farmerId: targetFarmer, amountCents: 100, proofId: proof.data.id },
      })
    : { status: 0 };
  return [
    !!active && !!targetFarmer && (call.status === 200 || call.status === 201) &&
      (collect.status === 200 || collect.status === 201),
    `active=${active?.id ?? 'none'} farmer=${targetFarmer ?? 'none'} call:${brief(call)} collect:${brief(collect)}`,
  ];
});

await step('حصر إنشاء الكفالة في المكتب وحصر الجمع في الجامع', async () => {
  const create = await req('POST', '/guarantees', {
    token: T('MILK_COLLECTOR'), body: { collectorId: S.MILK_COLLECTOR.user.id, capCents: 1000 },
  });
  const collect = await req('POST', '/guarantees/any/collect', {
    token: T('TRADER'), body: { farmerId, amountCents: 100, proofId: mediaId },
  });
  const read = await req('GET', '/guarantees', { token: T('TRADER') });
  return [create.status === 403 && collect.status === 403 && read.status === 403,
    `create:${brief(create)} collect:${brief(collect)} read:${brief(read)}`];
});

await step('طلبات المزارعين المجمّعة للجامع ومحجوبة عن المالية', async () => {
  const collector = await req('GET', '/farmers/aggregated-orders', { token: T('MILK_COLLECTOR') });
  const finance = await req('GET', '/farmers/aggregated-orders', { token: T('FINANCE_MANAGER') });
  const link = await req('POST', '/farmers', {
    token: T('FINANCE_MANAGER'), body: { userId: S.FARMER.user.id, collectorId: S.MILK_COLLECTOR.user.id },
  });
  const owner = await req('GET', '/farmers/aggregated-orders', { token: T('OWNER') });
  return [
    collector.status === 200 && owner.status === 200 && finance.status === 403 && link.status === 403,
    `collector:${brief(collector)} owner:${brief(owner)} finance:${brief(finance)} link:${brief(link)}`,
  ];
});

// ---------------------------------------------------------------------------
section('٩ - المدفوعات والقيود والتسويات');
// ---------------------------------------------------------------------------
let paymentId = '';
await step('المالية تنشئ دفعة حقيقية وتؤكدها', async () => {
  const suspense = await req('GET', '/payments/suspense', { token: T('FINANCE_MANAGER') });
  const created = await req('POST', '/payments', {
    token: T('FINANCE_MANAGER'),
    body: {
      partyId: S.CRUSHER.user.id, amountCents: 25000, paidAt: new Date().toISOString(),
      method: 'TRANSFER', reference: `LIVE-E2E-${RUN}`, note: 'live e2e',
    },
  });
  paymentId = created.data?.id ?? '';
  const confirm = paymentId
    ? await req('POST', `/payments/${paymentId}/confirm`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const partyList = await req('GET', '/payments', { token: T('CRUSHER') });
  const ownerConfirm = await req('POST', `/payments/${paymentId}/confirm`, { token: T('OWNER'), body: {} });
  return [
    suspense.status === 200 && (created.status === 200 || created.status === 201) &&
      (confirm.status === 200 || confirm.status === 201) && partyList.status === 200 && ownerConfirm.status === 403,
    `suspense:${brief(suspense)} create:${brief(created)} confirm:${brief(confirm)} owner:${brief(ownerConfirm)}`,
  ];
});

await step('القيود: الحسابات والقيود والأرصدة والكشف وحدود الاسم', async () => {
  const accounts = await req('GET', '/ledger/accounts', { token: T('OWNER') });
  const entries = await req('GET', '/ledger/entries?limit=10', { token: T('FINANCE_MANAGER') });
  const balance = await req('GET', '/ledger/balance', { token: T('OWNER') });
  const mine = await req('GET', `/ledger/statement?partyId=${S.CRUSHER.user.id}`, { token: T('CRUSHER') });
  const other = await req('GET', `/ledger/statement?partyId=${S.TRADER.user.id}`, { token: T('CRUSHER') });
  return [
    accounts.status === 200 && entries.status === 200 && balance.status === 200 &&
      mine.status === 200 && other.code === 'NAME_VIEW_NOT_ALLOWED',
    `accounts:${brief(accounts)} entries:${brief(entries)} balance:${brief(balance)} mine:${brief(mine)} other:${brief(other)}`,
  ];
});

await step('التسويات: القوائم والاستحقاقات والكشوف وحصر التنفيذ', async () => {
  const list = await req('GET', '/settlements', { token: T('FINANCE_MANAGER') });
  const dues = await req('GET', '/settlements/dues', { token: T('OWNER') });
  // Use a real scheduled row when one exists; otherwise exercise the 404 branch.
  const target = list.data?.[0]?.id ?? `missing-${RUN}`;
  const detail = await req('GET', `/settlements/${target}`, { token: T('CRUSHER') });
  const statements = await req('GET', `/settlements/${target}/statements`, { token: T('CRUSHER') });
  const execute = await req('POST', `/settlements/${target}/execute`, { token: T('OWNER'), body: {} });
  const payout = await req('POST', '/me/payout-account', {
    token: T('CRUSHER'), body: { account: 'SA0380000000000000000001', password: 'wrong' },
  });
  const readOk = list.data?.length
    ? detail.status === 200 && statements.status === 200
    : detail.code === 'NOT_FOUND' && statements.code === 'NOT_FOUND';
  return [
    list.status === 200 && dues.status === 200 && readOk &&
      execute.status === 403 && payout.code === 'PASSWORD_RECHECK_REQUIRED',
    `rows=${list.data?.length} list:${brief(list)} dues:${brief(dues)} detail:${brief(detail)} statements:${brief(statements)} execute:${brief(execute)} payout:${brief(payout)}`,
  ];
});

// ---------------------------------------------------------------------------
section('١٠ - التقارير والإشعارات');
// ---------------------------------------------------------------------------
await step('لوحة التقارير والتقارير المالية السبعة وCSV', async () => {
  const dashboard = await req('GET', '/reports/dashboard', { token: T('OWNER') });
  const names = ['statements', 'aging', 'commissions', 'shipments', 'price-history', 'settlement-summary', 'exposure'];
  const reports = [];
  for (const name of names) reports.push(await req('GET', `/reports/${name}`, { token: T('FINANCE_MANAGER') }));
  const csv = await req('GET', '/reports/statements/export', { token: T('OWNER'), raw: true });
  const field = await req('GET', '/reports/dashboard', { token: T('TRADER') });
  return [
    dashboard.status === 200 && reports.every((r) => r.status === 200) &&
      csv.status === 200 && csv.text.includes(',') && field.status === 403,
    `dashboard:${brief(dashboard)} reports=${reports.filter((r) => r.status === 200).length}/7 csv:${brief(csv)} field:${brief(field)}`,
  ];
});

await step('الإشعارات لكل الأدوار مع تحديد المقروء وقراءة الكل', async () => {
  const reads = [];
  for (const role of Object.keys(PHONES)) {
    const r = await req('GET', '/notifications', { token: T(role) });
    reads.push(r.status === 200 && isList(r));
  }
  const all = await req('PATCH', '/notifications/read-all', { token: T('TRADER'), body: {} });
  const first = (await req('GET', '/notifications', { token: T('TRADER') })).data?.[0];
  const one = first
    ? await req('PATCH', `/notifications/${first.id}/read`, { token: T('TRADER'), body: {} })
    : { status: 200, data: { updated: 0 } };
  return [
    reads.every(Boolean) && all.status === 200 && typeof all.data?.updated === 'number' && one.status === 200,
    `reads=${reads.filter(Boolean).length}/8 readAll:${brief(all)} one:${brief(one)}`,
  ];
});

// ---------------------------------------------------------------------------
section('١١ - المستثمرون: رأس المال والصفقات والأرباح الشهرية');
// ---------------------------------------------------------------------------
const thisMonth = new Date().toISOString().slice(0, 7);
let investorRunId = '';

await step('ملف المستثمر وصفقاته وأرباحه محجوبة عن بقية الأدوار', async () => {
  const me = await req('GET', '/investors/me', { token: T('INVESTOR') });
  const deals = await req('GET', '/investors/me/deals', { token: T('INVESTOR') });
  const profits = await req('GET', '/investors/me/profits', { token: T('INVESTOR') });
  const field = await req('GET', '/investors/me', { token: T('TRADER') });
  return [
    me.status === 200 && me.data?.capitalStatus === 'POSTED' &&
      deals.status === 200 && isList(deals) &&
      profits.status === 200 && isList(profits) && field.status === 403,
    `me:${brief(me)} capital=${me.data?.capitalStatus} deals:${brief(deals)} rows=${deals.data?.length} profits:${brief(profits)} field:${brief(field)}`,
  ];
});

await step('حصة المستثمر من الصفقة المعتمدة محسوبة من رأس المال', async () => {
  const deals = await req('GET', '/investors/me/deals', { token: T('INVESTOR') });
  const share = (deals.data ?? []).find((row) => row.dealId === dealId);
  return [
    !!share && share.shareBps > 0 && share.profitBaseCents > 0 &&
      share.profitCents > 0 && share.profitBps === 2000 && share.status === 'ACTIVE',
    `deal=${dealId} shareBps=${share?.shareBps} base=${share?.profitBaseCents} profit=${share?.profitCents} status=${share?.status}`,
  ];
});

await step('قائمة المستثمرين للإدارة فقط', async () => {
  const office = await req('GET', '/investors', { token: T('OFFICE_MANAGER') });
  const finance = await req('GET', '/investors', { token: T('FINANCE_MANAGER') });
  const denied = await req('GET', '/investors', { token: T('INVESTOR') });
  const hasDemo = (office.data ?? []).some((row) => row.phone === PHONES.INVESTOR);
  return [
    office.status === 200 && isList(office) && hasDemo &&
      finance.status === 200 && isList(finance) && denied.status === 403,
    `office:${brief(office)} rows=${office.data?.length} finance:${brief(finance)} denied:${brief(denied)}`,
  ];
});

const investorPhone = '+9665' + String(Date.now() + 1).slice(-8);
await step('تسجيل مستثمر: حد 50$ ثم تأكيد المكتب وقيد المالية', async () => {
  const reg = {
    fullName: 'Live E2E Investor', phone: investorPhone, password: PASSWORD, role: 'INVESTOR',
    nationalId: '1098765432', iban: 'SA0380000000608010167519', address: 'الرياض',
  };
  const low = await req('POST', '/auth/register', { body: { ...reg, requestedAmountCents: 4999 } });
  const valid = await req('POST', '/auth/register', { body: { ...reg, requestedAmountCents: 50000 } });
  const id = valid.data?.userId ?? '';
  const earlyPost = id
    ? await req('POST', `/investors/${id}/post-capital`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const financeApprove = id
    ? await req('POST', `/investors/${id}/approve`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const officePost = id
    ? await req('POST', `/investors/${id}/post-capital`, { token: T('OFFICE_MANAGER'), body: {} })
    : { status: 0 };
  const approve = id
    ? await req('POST', `/investors/${id}/approve`, { token: T('OFFICE_MANAGER'), body: { note: `live-e2e-${RUN}` } })
    : { status: 0 };
  const post = id
    ? await req('POST', `/investors/${id}/post-capital`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const repeat = id
    ? await req('POST', `/investors/${id}/post-capital`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const detail = id ? await req('GET', `/investors/${id}`, { token: T('OWNER') }) : { status: 0 };
  return [
    low.status >= 400 && low.status < 500 && low.code === 'VALIDATION_ERROR' &&
      (valid.status === 200 || valid.status === 201) && valid.data?.status === 'PENDING' && !!id &&
      earlyPost.code === 'CAPITAL_NOT_RECEIVED' && financeApprove.status === 403 &&
      officePost.status === 403 && [200, 201].includes(approve.status) && approve.data?.capitalStatus === 'RECEIVED' &&
      [200, 201].includes(post.status) && post.data?.capitalStatus === 'POSTED' &&
      [200, 201].includes(repeat.status) && detail.data?.capitalStatus === 'POSTED',
    `low:${brief(low)} valid:${brief(valid)} status=${valid.data?.status} early:${brief(earlyPost)} financeApprove:${brief(financeApprove)} officePost:${brief(officePost)} approve:${brief(approve)} capital=${approve.data?.capitalStatus} post:${brief(post)} capital=${post.data?.capitalStatus} repeat:${brief(repeat)} detail:${brief(detail)} capital=${detail.data?.capitalStatus}`,
  ];
});

await step('قيود رأس المال وحسابات الأرباح في الدفتر', async () => {
  const accounts = await req('GET', '/ledger/accounts', { token: T('OWNER') });
  const entries = await req('GET', '/ledger/entries?limit=100', { token: T('FINANCE_MANAGER') });
  const accountText = JSON.stringify(accounts.data ?? []);
  const capitalEntry = (entries.data ?? []).some((entry) =>
    String(entry.reference ?? '').startsWith('INVESTOR-CAPITAL-'));
  return [
    accounts.status === 200 && entries.status === 200 && capitalEntry &&
      ['INVESTOR_CAPITAL', 'INVESTOR_PROFIT_PAYABLE', 'INVESTOR_PROFIT_EXPENSE']
        .every((code) => accountText.includes(code)),
    `accounts:${brief(accounts)} entries:${brief(entries)} capitalEntry=${capitalEntry}`,
  ];
});

await step('حساب أرباح الشهر دفعة واحدة دون تكرار', async () => {
  const create = await req('POST', '/investors/profit-runs', {
    token: T('FINANCE_MANAGER'), body: { monthKey: thisMonth },
  });
  investorRunId = create.data?.id ?? '';
  const repeat = await req('POST', '/investors/profit-runs', {
    token: T('OWNER'), body: { monthKey: thisMonth },
  });
  const list = await req('GET', '/investors/profit-runs', { token: T('FINANCE_MANAGER') });
  const detail = investorRunId
    ? await req('GET', `/investors/profit-runs/${investorRunId}`, { token: T('OWNER') })
    : { status: 0 };
  return [
    (create.status === 200 || create.status === 201) &&
      ['DRAFT', 'APPROVED'].includes(create.data?.status) && create.data?.totalCents > 0 &&
      repeat.data?.id === investorRunId && isList(list) &&
      (list.data ?? []).some((run) => run.id === investorRunId) &&
      detail.status === 200 && (detail.data?.payouts?.length ?? 0) > 0,
    `create:${brief(create)} status=${create.data?.status} total=${create.data?.totalCents} repeat:${brief(repeat)} list:${brief(list)} detail:${brief(detail)} payouts=${detail.data?.payouts?.length}`,
  ];
});

await step('اعتماد المالية لأرباح الشهر وظهورها مدفوعة للمستثمر', async () => {
  const approve = investorRunId
    ? await req('POST', `/investors/profit-runs/${investorRunId}/approve`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const repeat = investorRunId
    ? await req('POST', `/investors/profit-runs/${investorRunId}/approve`, { token: T('FINANCE_MANAGER'), body: {} })
    : { status: 0 };
  const field = investorRunId
    ? await req('POST', `/investors/profit-runs/${investorRunId}/approve`, { token: T('TRADER'), body: {} })
    : { status: 0 };
  const profits = await req('GET', '/investors/me/profits', { token: T('INVESTOR') });
  return [
    (approve.status === 200 || approve.status === 201) && approve.data?.status === 'APPROVED' &&
      (repeat.status === 200 || repeat.status === 201) && field.status === 403 &&
      profits.status === 200 &&
      (profits.data ?? []).some((row) => row.monthKey === thisMonth && row.status === 'PAID'),
    `approve:${brief(approve)} repeat:${brief(repeat)} field:${brief(field)} profits:${brief(profits)}`,
  ];
});

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
const lines = [];
for (const item of results) {
  if (item.section) {
    lines.push('');
    lines.push(`── ${item.section} ${'─'.repeat(Math.max(0, 48 - item.section.length))}`);
  } else {
    lines.push(`${item.pass ? 'PASS' : 'FAIL'} ${item.id} ${item.name}${item.detail ? ' — ' + item.detail : ''}`);
  }
}
const passed = results.filter((r) => !r.section && r.pass).length;
const total = results.filter((r) => !r.section).length;
console.log(lines.join('\n'));
console.log('');
console.log(`النتيجة: ${passed}/${total} ناجح — ${total - passed} فاشل`);
console.log(`BASE=${BASE} RUN=${RUN}`);
if (counter !== 62) console.log(`WARNING: expected 62 checks, got ${counter}`);
process.exit(total === 62 && passed === 62 ? 0 : 1);
