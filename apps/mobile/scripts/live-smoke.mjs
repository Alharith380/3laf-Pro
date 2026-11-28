/**
 * Live mobile smoke suite — checks the real NestJS backend (no mock server).
 * Run with the backend listening on :3000:
 *   npm run test:live
 *
 * Default target is http://localhost:3000/api/v1 (override with LIVE_API_BASE).
 * The suite verifies the mobile app's exact request/response shapes: bearer
 * token auth, investor profile/deals/profits, role isolation, partial PATCH
 * /auth/me, recheck-password, farmer self-account, JSON media upload, and
 * investor registration validation. Logins are few and rate-limit aware.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.LIVE_API_BASE || 'http://localhost:3000/api/v1';
const PASSWORD = 'Admin#1234';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

async function req(method, requestPath, { token, body, headers = {}, origin } = {}) {
  const base = origin ? origin.replace(/\/$/, '') : BASE;
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(base + requestPath, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    return { status: 0, code: 'NETWORK', message: error.message, data: undefined };
  }
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* empty or non-JSON body */ }
  return {
    status: response.status,
    data: json?.data,
    meta: json?.meta,
    code: json?.error?.code,
    message: json?.error?.message,
    success: json?.success,
  };
}

async function login(phone) {
  let last;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    last = await req('POST', '/auth/login', { body: { phone, password: PASSWORD } });
    if (last.status !== 429) return last;
    if (attempt === 0) {
      process.stdout.write('\n[rate-limit] login 429 — waiting 61s before retry...\n');
      await sleep(61000);
    }
  }
  return last;
}

const PHONES = {
  INVESTOR: '+966500000015',
  FARMER: '+966500000013',
};
const S = {};

// ---------------------------------------------------------------------------
section('١ - إعدادات المبايل والاتصال بالباك الحقيقي');
// ---------------------------------------------------------------------------

await step('الباك الحقيقي متاح على localhost:3000', async () => {
  const r = await req('GET', '/health');
  return [r.status === 200 && r.data?.status === 'ok', brief(r)];
});

let envOrigin = '';
await step('ملف .env يشير إلى المنفذ 3000 وليس الـ mock 3001', async () => {
  const envText = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  const match = envText.match(/^EXPO_PUBLIC_API_ORIGIN=(.+)$/m);
  envOrigin = match?.[1]?.trim() ?? '';
  return [
    /^http:\/\/.+:3000$/.test(envOrigin) && !envOrigin.includes('3001') &&
      !/EXPO_PUBLIC_API_URL=.*3001/.test(envText),
    `EXPO_PUBLIC_API_ORIGIN=${envOrigin || '(missing)'}`,
  ];
});

await step('عنوان الشبكة المحلية المضبوط في المبايل يصل إلى الباك', async () => {
  if (!envOrigin) return [false, 'no configured origin'];
  const r = await req('GET', '/api/v1/health', { origin: envOrigin });
  return [r.status === 200 && r.data?.status === 'ok', `${envOrigin} → ${brief(r)}`];
});

// ---------------------------------------------------------------------------
section('٢ - المصادقة كما يستخدمها المبايل');
// ---------------------------------------------------------------------------

await step('تسجيل دخول المستثمر التجريبي', async () => {
  const r = await login(PHONES.INVESTOR);
  if (r.status === 201 && r.data?.token) S.INVESTOR = r.data;
  return [r.status === 201 && r.data?.user?.role === 'INVESTOR' && !!r.data?.token, brief(r)];
});

await step('التوكن المحفوظ يمرر رأس Authorization (كما يفعل http-client)', async () => {
  const r = await req('GET', '/auth/me', { token: S.INVESTOR?.token });
  return [r.status === 200 && r.data?.role === 'INVESTOR' && r.data?.id === S.INVESTOR.user.id, brief(r)];
});

await step('PATCH /auth/me يعيد الحقول المحدّثة فقط (دمج لا استبدال)', async () => {
  const r = await req('PATCH', '/auth/me', {
    token: S.INVESTOR?.token,
    body: { fullName: S.INVESTOR.user.fullName },
  });
  const keys = Object.keys(r.data ?? {});
  const partial = keys.length > 0 && keys.every((k) => ['id', 'fullName', 'companyName'].includes(k));
  return [r.status === 200 && partial, `${brief(r)} keys=${keys.join(',')}`];
});

await step('إعادة التحقق من كلمة المرور يعيد {verified, verifiedAt}', async () => {
  const r = await req('POST', '/auth/recheck-password', {
    token: S.INVESTOR?.token,
    body: { password: PASSWORD },
  });
  return [[200, 201].includes(r.status) && r.data?.verified === true && !!r.data?.verifiedAt, brief(r)];
});

// ---------------------------------------------------------------------------
section('٣ - شاشات المستثمر الثلاث');
// ---------------------------------------------------------------------------

await step('GET /investors/me — ملف المستثمر ورأس المال', async () => {
  const r = await req('GET', '/investors/me', { token: S.INVESTOR?.token });
  const d = r.data ?? {};
  return [
    r.status === 200 && d.capitalStatus === 'POSTED' && typeof d.capitalAmountCents === 'number' &&
      typeof d.totalPoolCents === 'number' && typeof d.investedDealsCount === 'number' &&
      typeof d.paidProfitCents === 'number' && typeof d.pendingProfitCents === 'number',
    `${brief(r)} capital=${d.capitalStatus} pool=${d.totalPoolCents} deals=${d.investedDealsCount}`,
  ];
});

await step('GET /investors/me/deals — حصص الصفقات الممولة', async () => {
  const r = await req('GET', '/investors/me/deals', { token: S.INVESTOR?.token });
  const first = (r.data ?? [])[0] ?? {};
  return [
    r.status === 200 && isList(r) &&
      (r.data.length === 0 || (typeof first.shareBps === 'number' && typeof first.profitCents === 'number' && typeof first.monthKey === 'string')),
    `${brief(r)} rows=${r.data?.length}`,
  ];
});

await step('GET /investors/me/profits — الأرباح الشهرية', async () => {
  const r = await req('GET', '/investors/me/profits', { token: S.INVESTOR?.token });
  const first = (r.data ?? [])[0] ?? {};
  return [
    r.status === 200 && isList(r) &&
      (r.data.length === 0 || (typeof first.monthKey === 'string' && typeof first.amountCents === 'number' && typeof first.runStatus === 'string')),
    `${brief(r)} rows=${r.data?.length}`,
  ];
});

await step('عزل بيانات المستثمر عن بقية الأدوار', async () => {
  const me = await req('GET', '/investors/me', { token: S.INVESTOR?.token });
  const materials = await req('GET', '/materials?status=ACTIVE', { token: S.INVESTOR?.token });
  return [me.status === 200 && materials.status === 403, `me:${brief(me)} materials:${brief(materials)}`];
});

await step('تسجيل مستثمر جديد: رفض أقل من 50$ وقبول الحد الأدنى', async () => {
  const base = {
    fullName: 'Mobile Live Smoke', phone: NEW_PHONE, password: PASSWORD, role: 'INVESTOR',
    nationalId: '1098765432', iban: 'SA0380000000608010167519', address: 'الرياض',
  };
  const low = await req('POST', '/auth/register', { body: { ...base, requestedAmountCents: 4999 } });
  const valid = await req('POST', '/auth/register', { body: { ...base, requestedAmountCents: 5000 } });
  return [
    low.status === 422 && low.code === 'VALIDATION_ERROR' &&
      [200, 201].includes(valid.status) && valid.data?.status === 'PENDING',
    `low:${brief(low)} valid:${brief(valid)} status=${valid.data?.status}`,
  ];
});

// ---------------------------------------------------------------------------
section('٤ - نقاط التكامل الأخرى التي يستخدمها المبايل');
// ---------------------------------------------------------------------------

await step('تسجيل دخول المزارع وحساب الذات /farmers/me/account', async () => {
  const farmerLogin = await login(PHONES.FARMER);
  if (farmerLogin.status === 201 && farmerLogin.data?.token) S.FARMER = farmerLogin.data;
  const mine = await req('GET', '/farmers/me/account', { token: S.FARMER?.token });
  const wrong = await req('GET', `/farmers/${S.FARMER?.user?.id}/account`, { token: S.FARMER?.token });
  return [
    farmerLogin.status === 201 && mine.status === 200 && !!mine.data?.farmerId && wrong.status === 404,
    `login:${brief(farmerLogin)} me:${brief(mine)} farmerId=${mine.data?.farmerId} wrong:${brief(wrong)}`,
  ];
});

await step('رفع مرفق بصيغة JSON التي يرسلها المبايل', async () => {
  const upload = await req('POST', '/media', {
    // Media is a field-role capability; INVESTOR is correctly denied by the backend.
    token: S.FARMER?.token,
    body: { fileName: `mobile-live-${RUN}.txt`, contentBase64: Buffer.from(`mobile-${RUN}`).toString('base64') },
  });
  const get = upload.data?.id
    ? await req('GET', `/media/${upload.data.id}`, { token: S.FARMER?.token })
    : { status: 0 };
  return [
    [200, 201].includes(upload.status) && !!upload.data?.id && get.status === 200,
    `upload:${brief(upload)} get:${brief(get)}`,
  ];
});

await step('قائمة الإشعارات غير المقروءة', async () => {
  const r = await req('GET', '/notifications?unread=true', { token: S.INVESTOR?.token });
  return [r.status === 200 && isList(r), `${brief(r)} rows=${r.data?.length}`];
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
process.exit(passed === total ? 0 : 1);
