import { spawn } from 'node:child_process';
import { once } from 'node:events';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = nodePath.dirname(fileURLToPath(import.meta.url));
const serverPath = nodePath.resolve(__dirname, '../mock-server/server.mjs');
const mobileRoot = nodePath.resolve(__dirname, '..');

let serverProcess;
let apiBaseUrl;
let passedChecks = 0;

class SmokeError extends Error {
  constructor(message, details) {
    super(message);
    this.details = details;
  }
}

function check(condition, message, details) {
  if (!condition) throw new SmokeError(message, details);
}

function checkStatus(response, expected, label) {
  check(
    response.status === expected,
    `${label}: expected HTTP ${expected}, received ${response.status}`,
    response.payload ?? response.text,
  );
}

function checkErrorCode(response, expected, label) {
  const expectedStatus = {
    UNAUTHORIZED: 401,
    ACCOUNT_PENDING: 403,
    ACCOUNT_FROZEN: 403,
    BAD_REQUEST: 400,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    IDEMPOTENCY_CONFLICT: 409,
  }[expected];
  check(
    expectedStatus === undefined || response.status === expectedStatus,
    `${label}: expected HTTP ${expectedStatus} for ${expected}, received ${response.status}`,
    response.payload ?? response.text,
  );
  check(
    response.payload?.error?.code === expected,
    `${label}: expected error code ${expected}, received ${response.payload?.error?.code ?? 'none'}`,
    response.payload,
  );
}

function checkSuccess(response, label) {
  checkStatus(response, 200, label);
  check(response.payload?.success === true, `${label}: response envelope success must be true`, response.payload);
  check(Object.hasOwn(response.payload ?? {}, 'data'), `${label}: response envelope must contain data`, response.payload);
}

function pass(label) {
  passedChecks += 1;
  console.log(`PASS  ${label}`);
}

async function api(route, options = {}) {
  const { token, method = 'GET', body, idempotencyKey } = options;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const response = await fetch(`${apiBaseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }
  return { status: response.status, payload, text };
}

async function login(phone, password = '123456') {
  const response = await api('/auth/login', { method: 'POST', body: { phone, password } });
  checkSuccess(response, `login ${phone}`);
  check(typeof response.payload.data?.token === 'string', `login ${phone}: token is missing`, response.payload);
  return { token: response.payload.data.token, user: response.payload.data.user };
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function startServer() {
  serverProcess = spawn(process.execPath, [serverPath], {
    cwd: mobileRoot,
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const port = await new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new SmokeError(`mock server did not start within 10 seconds\n${stdout}\n${stderr}`));
    }, 10_000);

    serverProcess.stdout.setEncoding('utf8');
    serverProcess.stderr.setEncoding('utf8');
    serverProcess.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = stdout.match(/Mobile mock API listening on http:\/\/[^:]+:(\d+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timeout);
        resolve(Number(match[1]));
      }
    });
    serverProcess.stderr.on('data', (chunk) => { stderr += chunk; });
    serverProcess.once('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    serverProcess.once('exit', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(new SmokeError(`mock server exited before startup (code=${code}, signal=${signal})\n${stdout}\n${stderr}`));
    });
  });

  apiBaseUrl = `http://127.0.0.1:${port}/api/v1`;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const health = await api('/health');
      if (health.status === 200) return;
    } catch {
      // The listener is ready a moment before the first health request succeeds.
    }
    await delay(25);
  }
  throw new SmokeError('mock server health check did not succeed');
}

async function stopServer() {
  if (!serverProcess || serverProcess.exitCode !== null) return;
  const exited = once(serverProcess, 'exit');
  serverProcess.kill();
  await Promise.race([exited, delay(2_000)]);
  if (serverProcess.exitCode === null) {
    serverProcess.kill('SIGKILL');
    await Promise.race([once(serverProcess, 'exit'), delay(1_000)]);
  }
}

function assertNoMarketPrivateFields(shipment, label) {
  for (const field of ['deliveryAddress', 'vehicle', 'ownerId', 'driverName', 'driverPhone', 'plateNumber', 'vehicleNumber']) {
    check(!Object.hasOwn(shipment, field), `${label}: market shipment must omit ${field}`, shipment);
  }
}

async function runSmokeTests() {
  const invalidLogin = await api('/auth/login', {
    method: 'POST',
    body: { phone: '0991111111', password: 'wrong-password' },
  });
  checkErrorCode(invalidLogin, 'UNAUTHORIZED', 'invalid login');
  const pendingLogin = await api('/auth/login', {
    method: 'POST',
    body: { phone: '0995555555', password: '123456' },
  });
  checkErrorCode(pendingLogin, 'ACCOUNT_PENDING', 'pending login');

  const trader = await login('0991111111');
  const crusher = await login('0992222222');
  const farmer = await login('0993333333');
  const collector = await login('0994444444');
  const rejected = await login('0997777777');
  check(trader.user.role === 'TRADER', 'trader login role is incorrect', trader.user);
  check(crusher.user.role === 'CRUSHER', 'crusher login role is incorrect', crusher.user);
  check(farmer.user.role === 'FARMER', 'farmer login role is incorrect', farmer.user);
  check(collector.user.role === 'MILK_COLLECTOR', 'collector login role is incorrect', collector.user);
  check(rejected.user.status === 'REJECTED', 'rejected login status is incorrect', rejected.user);
  const me = await api('/auth/me', { token: trader.token });
  checkSuccess(me, 'auth/me');
  check(me.payload.data.id === trader.user.id, 'auth/me must use the authenticated user', me.payload);
  pass('auth: login states, bearer token, and /auth/me');

  const anonymousMaterials = await api('/materials');
  checkErrorCode(anonymousMaterials, 'UNAUTHORIZED', 'anonymous materials');
  const anonymousPrices = await api('/prices');
  checkErrorCode(anonymousPrices, 'UNAUTHORIZED', 'anonymous prices');
  const anonymousCommissionRates = await api('/commissions/rates');
  checkErrorCode(anonymousCommissionRates, 'UNAUTHORIZED', 'anonymous commission rates');
  pass('registered reference data: anonymous access is rejected');

  const shipmentBody = {
    materialId: 'mat-barley',
    gradeId: 'grade-first',
    expectedWeightKg: 25000,
    plateNumber: '998877',
    driverName: 'سائق الاختبار',
    driverPhone: '0955555555',
    vehicleNumber: 'دمشق 9988',
    photoIds: [],
    deliveryZone: 'ريف دمشق - دوما',
    deliveryAddress: 'عنوان سري لا يظهر في السوق',
    ownerId: 'u-farmer',
  };
  const shipmentsBefore = await api('/shipments', { token: trader.token });
  checkSuccess(shipmentsBefore, 'trader shipments before creation');
  check(
    shipmentsBefore.payload.data.every((shipment) => shipment.ownerId === trader.user.id),
    'trader shipments must only contain shipments owned by the authenticated trader',
    shipmentsBefore.payload,
  );

  const missingKey = await api('/shipments', { method: 'POST', token: trader.token, body: shipmentBody });
  checkErrorCode(missingKey, 'BAD_REQUEST', 'shipment creation without Idempotency-Key');
  const shipmentKey = `smoke-shipment-${Date.now()}`;
  const createdShipment = await api('/shipments', {
    method: 'POST',
    token: trader.token,
    body: shipmentBody,
    idempotencyKey: shipmentKey,
  });
  checkSuccess(createdShipment, 'shipment creation');
  check(createdShipment.payload.data.ownerId === trader.user.id, 'shipment owner must come from the token', createdShipment.payload);
  const shipmentsAfter = await api('/shipments', { token: trader.token });
  checkSuccess(shipmentsAfter, 'trader shipments after creation');
  check(
    shipmentsAfter.payload.data.length === shipmentsBefore.payload.data.length + 1,
    'shipment creation must add exactly one shipment',
    { before: shipmentsBefore.payload.data.length, after: shipmentsAfter.payload.data.length },
  );
  const replayedShipment = await api('/shipments', {
    method: 'POST',
    token: trader.token,
    body: shipmentBody,
    idempotencyKey: shipmentKey,
  });
  checkSuccess(replayedShipment, 'shipment idempotent replay');
  check(replayedShipment.text === createdShipment.text, 'shipment replay must return the original response bytes', {
    original: createdShipment.text,
    replay: replayedShipment.text,
  });
  const shipmentsAfterReplay = await api('/shipments', { token: trader.token });
  check(
    shipmentsAfterReplay.payload.data.length === shipmentsAfter.payload.data.length,
    'shipment replay must not create a duplicate',
    { after: shipmentsAfter.payload.data.length, afterReplay: shipmentsAfterReplay.payload.data.length },
  );
  const conflictingShipment = await api('/shipments', {
    method: 'POST',
    token: trader.token,
    body: { ...shipmentBody, expectedWeightKg: 26000 },
    idempotencyKey: shipmentKey,
  });
  checkErrorCode(conflictingShipment, 'IDEMPOTENCY_CONFLICT', 'shipment key reused with a different body');
  const conflictingPath = await api(`/shipments/${createdShipment.payload.data.id}/verify`, {
    method: 'POST',
    token: trader.token,
    body: {},
    idempotencyKey: shipmentKey,
  });
  checkErrorCode(conflictingPath, 'IDEMPOTENCY_CONFLICT', 'shipment key reused with a different path');
  pass('shipments: owner scoping, required key, exact replay, no duplicate, conflict');

  const crusherShipments = await api('/shipments', { token: crusher.token });
  checkSuccess(crusherShipments, 'crusher shipments');
  check(
    crusherShipments.payload.data.length === 1 && crusherShipments.payload.data[0].id === 'shp-1004',
    'crusher shipments must contain only the shipment from an involved deal',
    crusherShipments.payload,
  );
  const collectorShipments = await api('/shipments', { token: collector.token });
  checkErrorCode(collectorShipments, 'FORBIDDEN', 'collector shipment collection');
  pass('shipment collection: party scoping and 403 for unauthorized access');

  const contractNotification = await api('/notifications/ntf-1/read', { method: 'PATCH', token: trader.token });
  checkSuccess(contractNotification, 'notification contract read path');
  check(contractNotification.payload.data.isRead === true, 'notification must be marked as read', contractNotification.payload);
  const conflictingMethod = await api('/notifications/ntf-3/read', {
    method: 'PATCH',
    token: trader.token,
    idempotencyKey: shipmentKey,
  });
  checkErrorCode(conflictingMethod, 'IDEMPOTENCY_CONFLICT', 'idempotency key reused with a different method');
  const legacyNotification = await api('/notifications/ntf-2', { method: 'PATCH', token: trader.token });
  checkSuccess(legacyNotification, 'notification legacy compatibility path');
  check(legacyNotification.payload.data.isRead === true, 'legacy notification path must mark as read', legacyNotification.payload);
  const traderNotifications = await api('/notifications', { token: trader.token });
  checkSuccess(traderNotifications, 'trader notifications');
  check(
    traderNotifications.payload.data.every((notification) => ['ntf-1', 'ntf-2', 'ntf-3'].includes(notification.id)),
    'trader notifications must only contain notifications addressed to the trader',
    traderNotifications.payload,
  );
  const farmerNotifications = await api('/notifications', { token: farmer.token });
  checkSuccess(farmerNotifications, 'farmer notifications');
  check(
    farmerNotifications.payload.data.every((notification) => ['ntf-1', 'ntf-4'].includes(notification.id)),
    'farmer notifications must only contain notifications addressed to the farmer',
    farmerNotifications.payload,
  );
  const foreignNotification = await api('/notifications/ntf-4/read', { method: 'PATCH', token: trader.token });
  checkErrorCode(foreignNotification, 'NOT_FOUND', 'notification addressed to another user');
  pass('notifications: contract path, legacy compatibility, and per-user isolation');

  const farmerDeliveries = await api('/delivery', { token: farmer.token });
  checkErrorCode(farmerDeliveries, 'FORBIDDEN', 'farmer delivery collection');
  const farmerDeliveryDetail = await api('/delivery/deal-2001', { token: farmer.token });
  checkErrorCode(farmerDeliveryDetail, 'FORBIDDEN', 'farmer delivery detail');
  const deliveries = await api('/delivery?dealId=deal-2001', { token: crusher.token });
  checkSuccess(deliveries, 'delivery collection');
  check(deliveries.payload.data.length === 1, 'delivery collection must include deal-2001', deliveries.payload);
  const preview = await api('/delivery/deal-2001/preview?receivedWeightKg=29900', { token: crusher.token });
  checkSuccess(preview, 'delivery preview');
  check(preview.payload.data.withinTolerance === true, 'delivery preview tolerance result is incorrect', preview.payload);
  const receiveKey = `smoke-receive-${Date.now()}`;
  const received = await api('/delivery/deal-2001/receive', {
    method: 'POST',
    token: crusher.token,
    body: { receivedWeightKg: 29900, notes: 'فحص الدخان' },
    idempotencyKey: receiveKey,
  });
  checkSuccess(received, 'delivery receive');
  check(received.payload.data.status === 'DELIVERED', 'delivery receive status is incorrect', received.payload);
  const replayedReceive = await api('/delivery/deal-2001/receive', {
    method: 'POST',
    token: crusher.token,
    body: { receivedWeightKg: 29900, notes: 'فحص الدخان' },
    idempotencyKey: receiveKey,
  });
  check(replayedReceive.text === received.text, 'delivery receive replay must return the original response', {
    original: received.text,
    replay: replayedReceive.text,
  });
  const confirmKey = `smoke-confirm-${Date.now()}`;
  const confirmed = await api('/delivery/deal-2001/confirm', {
    method: 'POST',
    token: crusher.token,
    body: {},
    idempotencyKey: confirmKey,
  });
  checkSuccess(confirmed, 'delivery confirm');
  check(confirmed.payload.data.status === 'CLOSED', 'delivery confirm status is incorrect', confirmed.payload);
  const replayedConfirm = await api('/delivery/deal-2001/confirm', {
    method: 'POST',
    token: crusher.token,
    body: {},
    idempotencyKey: confirmKey,
  });
  check(replayedConfirm.text === confirmed.text, 'delivery confirm replay must return the original response', {
    original: confirmed.text,
    replay: replayedConfirm.text,
  });
  pass('delivery: preview, receive, confirm, and idempotent replay');

  const farmerDisputes = await api('/disputes', { token: farmer.token });
  checkErrorCode(farmerDisputes, 'FORBIDDEN', 'farmer dispute collection');
  const farmerDisputeDetail = await api('/disputes/dsp-3001', { token: farmer.token });
  checkErrorCode(farmerDisputeDetail, 'FORBIDDEN', 'farmer dispute detail');
  const disputesBefore = await api('/disputes', { token: crusher.token });
  checkSuccess(disputesBefore, 'disputes before creation');
  const disputeKey = `smoke-dispute-${Date.now()}`;
  const disputeBody = {
    dealId: 'deal-2001',
    description: 'نزاع اختباري',
    evidenceIds: ['media-smoke-1'],
  };
  const dispute = await api('/disputes', {
    method: 'POST',
    token: crusher.token,
    body: disputeBody,
    idempotencyKey: disputeKey,
  });
  checkSuccess(dispute, 'dispute creation');
  const replayedDispute = await api('/disputes', {
    method: 'POST',
    token: crusher.token,
    body: disputeBody,
    idempotencyKey: disputeKey,
  });
  check(replayedDispute.text === dispute.text, 'dispute replay must return the original response', {
    original: dispute.text,
    replay: replayedDispute.text,
  });
  const disputesAfter = await api('/disputes', { token: crusher.token });
  check(
    disputesAfter.payload.data.length === disputesBefore.payload.data.length + 1,
    'dispute replay must not create a duplicate dispute',
    { before: disputesBefore.payload.data.length, after: disputesAfter.payload.data.length },
  );
  pass('disputes: creation and idempotent replay without duplication');

  const collectorGuarantees = await api('/guarantees', { token: collector.token });
  checkSuccess(collectorGuarantees, 'collector guarantees');
  check(
    collectorGuarantees.payload.data.every((guarantee) => guarantee.collectorId === collector.user.id),
    'collector guarantees must be scoped to the authenticated collector',
    collectorGuarantees.payload,
  );
  const traderGuarantees = await api('/guarantees', { token: trader.token });
  checkErrorCode(traderGuarantees, 'FORBIDDEN', 'trader guarantee collection');
  const signKey = `smoke-sign-${Date.now()}`;
  const signed = await api('/guarantees/gua-5002/sign', {
    method: 'POST',
    token: collector.token,
    body: { password: '123456' },
    idempotencyKey: signKey,
  });
  checkSuccess(signed, 'guarantee signing');
  check(signed.payload.data.status === 'ACTIVE', 'signed guarantee must be active', signed.payload);
  const replayedSign = await api('/guarantees/gua-5002/sign', {
    method: 'POST',
    token: collector.token,
    body: { password: '123456' },
    idempotencyKey: signKey,
  });
  check(replayedSign.text === signed.text, 'guarantee sign replay must return the original response', {
    original: signed.text,
    replay: replayedSign.text,
  });
  const guaranteeBeforeCollect = await api('/guarantees/gua-5001', { token: collector.token });
  checkSuccess(guaranteeBeforeCollect, 'guarantee before collection');
  const collectKey = `smoke-collect-${Date.now()}`;
  const collectBody = { farmerId: 'u-farmer', amountCents: 1000, proofId: 'media-smoke-proof' };
  const collected = await api('/guarantees/gua-5001/collect', {
    method: 'POST',
    token: collector.token,
    body: collectBody,
    idempotencyKey: collectKey,
  });
  checkSuccess(collected, 'guarantee debt collection');
  const replayedCollect = await api('/guarantees/gua-5001/collect', {
    method: 'POST',
    token: collector.token,
    body: collectBody,
    idempotencyKey: collectKey,
  });
  check(replayedCollect.text === collected.text, 'guarantee collect replay must return the original response', {
    original: collected.text,
    replay: replayedCollect.text,
  });
  const guaranteeAfterCollect = await api('/guarantees/gua-5001', { token: collector.token });
  check(
    guaranteeAfterCollect.payload.data.remainingCents === guaranteeBeforeCollect.payload.data.remainingCents - 1000,
    'guarantee collection replay must decrement the balance exactly once',
    {
      before: guaranteeBeforeCollect.payload.data.remainingCents,
      after: guaranteeAfterCollect.payload.data.remainingCents,
    },
  );
  pass('guarantees: role scoping, collector ownership, signing, collection, and idempotency');

  const collectorFarmers = await api('/farmers', { token: collector.token });
  checkSuccess(collectorFarmers, 'collector farmers');
  check(collectorFarmers.payload.data.length > 0, 'collector farmers list must not be empty', collectorFarmers.payload);
  const traderFarmers = await api('/farmers', { token: trader.token });
  checkErrorCode(traderFarmers, 'FORBIDDEN', 'trader farmer collection');
  const farmerAccount = await api('/farmers/u-farmer/account', { token: farmer.token });
  checkSuccess(farmerAccount, 'farmer own account');
  check(farmerAccount.payload.data.balanceCents < 0, 'farmer negative balance must be preserved', farmerAccount.payload);
  check(farmerAccount.payload.data.balanceNegative === true, 'farmer negative balance flag must be true', farmerAccount.payload);
  const farmerConsignments = await api('/consignments', { token: farmer.token });
  checkSuccess(farmerConsignments, 'farmer consignments');
  check(
    farmerConsignments.payload.data.every((consignment) => consignment.farmerId === farmer.user.id),
    'farmer consignments must only contain the authenticated farmer records',
    farmerConsignments.payload,
  );
  const traderConsignments = await api('/consignments', { token: trader.token });
  checkErrorCode(traderConsignments, 'FORBIDDEN', 'trader consignment collection');
  const consignmentKey = `smoke-consignment-${Date.now()}`;
  const consignmentBody = {
    materialId: 'mat-corn',
    gradeId: 'corn-second',
    weightKg: 12000,
    dropPointId: 'drop-doma',
    farmerId: 'u-crusher',
  };
  const consignment = await api('/consignments', {
    method: 'POST',
    token: farmer.token,
    body: consignmentBody,
    idempotencyKey: consignmentKey,
  });
  checkSuccess(consignment, 'consignment creation');
  check(consignment.payload.data.farmerId === farmer.user.id, 'consignment farmer must come from the token', consignment.payload);
  const replayedConsignment = await api('/consignments', {
    method: 'POST',
    token: farmer.token,
    body: consignmentBody,
    idempotencyKey: consignmentKey,
  });
  check(replayedConsignment.text === consignment.text, 'consignment replay must return the original response', {
    original: consignment.text,
    replay: replayedConsignment.text,
  });
  const consignmentsAfter = await api('/consignments', { token: farmer.token });
  check(
    consignmentsAfter.payload.data.length === farmerConsignments.payload.data.length + 1,
    'consignment replay must not create a duplicate',
    { before: farmerConsignments.payload.data.length, after: consignmentsAfter.payload.data.length },
  );
  const feedKey = `smoke-feed-${Date.now()}`;
  const feedRequest = await api('/farmers/feed-requests', {
    method: 'POST',
    token: farmer.token,
    body: { materialId: 'mat-bran', gradeId: 'bran-first', weightKg: 500 },
    idempotencyKey: feedKey,
  });
  checkSuccess(feedRequest, 'farmer feed request');
  check(feedRequest.payload.data.farmerId === farmer.user.id, 'feed request farmer must come from the token', feedRequest.payload);
  const replayedFeedRequest = await api('/farmers/feed-requests', {
    method: 'POST',
    token: farmer.token,
    body: { materialId: 'mat-bran', gradeId: 'bran-first', weightKg: 500 },
    idempotencyKey: feedKey,
  });
  check(replayedFeedRequest.text === feedRequest.text, 'feed request replay must return the original response', {
    original: feedRequest.text,
    replay: replayedFeedRequest.text,
  });
  pass('farmer/consignment: role scoping, account visibility, authenticated ownership, idempotency');

  const market = await api('/market', { token: trader.token });
  checkSuccess(market, 'market collection');
  check(market.payload.data.length > 0, 'market collection must contain the listed shipment', market.payload);
  check(
    market.payload.data.every((shipment) => shipment.status === 'LISTED'),
    'market collection must contain listed shipments only',
    market.payload,
  );
  for (const shipment of market.payload.data) assertNoMarketPrivateFields(shipment, 'market collection');
  const marketText = market.text;
  for (const secret of ['مخازن دوما الصناعية', 'خليل', '0933000000', '123456', 'دمشق 1234']) {
    check(!marketText.includes(secret), `market collection leaked private value: ${secret}`, market.payload);
  }
  const marketDetail = await api('/market/shp-1001', { token: trader.token });
  checkSuccess(marketDetail, 'market detail');
  assertNoMarketPrivateFields(marketDetail.payload.data, 'market detail');
  const unlistedMarketDetail = await api('/market/shp-1002', { token: trader.token });
  checkErrorCode(unlistedMarketDetail, 'NOT_FOUND', 'unlisted market detail');
  const collectorMarket = await api('/market', { token: collector.token });
  checkErrorCode(collectorMarket, 'FORBIDDEN', 'collector market access');
  pass('market privacy: listed-only results and no address/vehicle/driver identity fields');

  const farmerDeals = await api('/deals', { token: farmer.token });
  checkErrorCode(farmerDeals, 'FORBIDDEN', 'farmer deal collection');
  const crusherDeals = await api('/deals', { token: crusher.token });
  checkSuccess(crusherDeals, 'crusher deals');
  check(
    crusherDeals.payload.data.every((deal) => deal.traderId === crusher.user.id || deal.buyerId === crusher.user.id),
    'crusher deals must only contain deals involving the authenticated party',
    crusherDeals.payload,
  );
  const traderDeals = await api('/deals', { token: trader.token });
  checkSuccess(traderDeals, 'trader deals');
  check(
    traderDeals.payload.data.every((deal) => deal.traderId === trader.user.id || deal.buyerId === trader.user.id),
    'trader deals must only contain deals involving the authenticated party',
    traderDeals.payload,
  );
  const dealCountBefore = await api('/deals', { token: crusher.token });
  const bookingKey = `smoke-book-${Date.now()}`;
  const bookingBody = { shipmentId: 'shp-1001', paymentTerms: 'CASH' };
  const booking = await api('/deals/book', {
    method: 'POST',
    token: crusher.token,
    body: bookingBody,
    idempotencyKey: bookingKey,
  });
  checkSuccess(booking, 'deal booking');
  const replayedBooking = await api('/deals/book', {
    method: 'POST',
    token: crusher.token,
    body: bookingBody,
    idempotencyKey: bookingKey,
  });
  check(replayedBooking.text === booking.text, 'deal booking replay must return the original response', {
    original: booking.text,
    replay: replayedBooking.text,
  });
  const dealCountAfter = await api('/deals', { token: crusher.token });
  check(
    dealCountAfter.payload.data.length === dealCountBefore.payload.data.length + 1,
    'deal booking replay must not create a duplicate',
    { before: dealCountBefore.payload.data.length, after: dealCountAfter.payload.data.length },
  );
  const conflictingBooking = await api('/deals/book', {
    method: 'POST',
    token: crusher.token,
    body: { ...bookingBody, paymentTerms: 'CREDIT' },
    idempotencyKey: bookingKey,
  });
  checkErrorCode(conflictingBooking, 'IDEMPOTENCY_CONFLICT', 'deal key reused with a different body');
  pass('deal scoping/privacy: involved-party collections, 403, booking replay, and conflict');
}

let failure;
try {
  await startServer();
  await runSmokeTests();
  console.log(`SMOKE PASS  ${passedChecks} groups passed`);
} catch (error) {
  failure = error;
  console.error(`SMOKE FAIL  ${error?.message ?? error}`);
  if (error?.details !== undefined) console.error(error.details);
  if (error?.stack) console.error(error.stack);
  process.exitCode = 1;
} finally {
  await stopServer();
}
