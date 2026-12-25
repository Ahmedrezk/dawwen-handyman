// =====================================================================
//  Dawwen Handyman - طبقة الاتصال بـ Supabase
//  المفتاح المستخدم هنا هو المفتاح العام (publishable) فقط.
//  كل الحماية على مستوى البيانات بتتم بـ Row Level Security في قاعدة
//  البيانات، مش بالمفتاح ده.
// =====================================================================
export const CFG = {
  url: 'https://ndqniifgpdzhtadzmwkg.supabase.co',
  key: 'sb_publishable_Efb_jjqiIHYSckoYCGy8eg_BPPBPJFl',
  // الإيميل الداخلي المشتق من رقم الموبايل. المستخدم عمره ما بيشوفه.
  mail: 'example.com',
};

const SKEY = 'dw_session_v1';
let session = null;
try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }

export function getSession() { return session; }
export function getUserId() { return session && session.user ? session.user.id : null; }

function saveSession(j) {
  session = {
    access_token: j.access_token,
    refresh_token: j.refresh_token || (session && session.refresh_token) || null,
    expires_at: Date.now() + ((j.expires_in || 3600) * 1000) - 60000,
    user: j.user || (session && session.user) || null,
  };
  localStorage.setItem(SKEY, JSON.stringify(session));
}
export function clearSession() { session = null; localStorage.removeItem(SKEY); }

// ---------------- أرقام الموبايل ----------------
export function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('0020')) d = d.slice(2);
  if (d.startsWith('20')) { /* already international */ }
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  else if (d.length === 10 && d.startsWith('1')) d = '20' + d;
  return '+' + d;
}
export function phoneToEmail(raw) {
  return normPhone(raw).replace('+', '') + '@' + CFG.mail;
}
export function prettyPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('20') && d.length === 12) return '0' + d.slice(2);
  return p || '';
}

export class ApiError extends Error {
  constructor(msg, status, body) { super(msg); this.status = status; this.body = body; }
}

// ---------------- رسائل الخطأ بالعربي ----------------
const MSG = [
  ['technician account is not approved yet', 'حسابك كفني لسه مستني موافقة الإدارة.'],
  ['this request is not in one of your trades', 'الطلب ده مش من مهنك.'],
  ['this request is not in one of your areas', 'الطلب ده مش في مناطقك.'],
  ['this request is not open for offers', 'الطلب ده مش متاح للعروض دلوقتي.'],
  ['you cannot send an offer on your own request', 'مش ممكن تبعت عرض على طلبك انت.'],
  ['this request already has an accepted offer', 'الطلب ده اتقبل فيه عرض خلاص.'],
  ['your balance reached the debt limit', 'رصيدك وصل حد المديونية. اشحن عشان الطلبات ترجعلك.'],
  ['your balance is below the minimum', 'رصيدك أقل من الحد الأدنى. اشحن الأول.'],
  ['request status is changed by the system or an admin only', 'حالة الطلب بتتغير من الإدارة أو من النظام بس.'],
  ['selected_offer_id is set by accepting an offer', 'اختيار الفني بيتم من زرار قبول العرض.'],
  ['role, admin_role and is_active are changed by an admin only', 'الأدوار بيتغيرها المدير العام بس.'],
  ['only the general manager can change roles', 'تغيير الأدوار للمدير العام بس.'],
  ['only the general manager can create an admin', 'إضافة أدمن للمدير العام بس.'],
  ['this request can no longer be edited', 'الطلب ده مبقاش ينفع يتعدل.'],
  ['duplicate key value violates unique constraint "offers_request_technician_key"', 'انت بعت عرض على الطلب ده قبل كده.'],
  ['duplicate key value violates unique constraint "profiles_phone_key"', 'الرقم ده متسجل قبل كده.'],
  ['duplicate key value violates unique constraint "technician_trades_pkey"', 'المهنة مضافة عندك بالفعل.'],
  ['duplicate key value violates unique constraint "technician_areas_pkey"', 'المنطقة مضافة عندك بالفعل.'],
  ['permission denied', 'مش مسموح لك تعمل العملية دي.'],
  ['row-level security', 'مش مسموح لك تعمل العملية دي.'],
  ['JWT expired', 'الجلسة انتهت، سجّل دخول تاني.'],
];
export function explain(body) {
  const raw = typeof body === 'string' ? body : (body && (body.message || body.msg || body.error_description || body.hint)) || '';
  const s = String(raw);
  for (const [needle, ar] of MSG) if (s.toLowerCase().includes(needle.toLowerCase())) return ar;
  return s || 'حصلت مشكلة، جرّب تاني.';
}

// ---------------- الجلسة ----------------
async function refreshSession() {
  if (!session || !session.refresh_token) return false;
  const r = await fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!r.ok) { clearSession(); return false; }
  saveSession(await r.json());
  return true;
}
async function ensureFresh() {
  if (session && session.expires_at && Date.now() > session.expires_at) await refreshSession();
}

// ---------------- REST ----------------
export async function api(path, opts = {}) {
  const { method = 'GET', body, prefer, headers = {} } = opts;
  await ensureFresh();
  const fire = () => {
    const h = { apikey: CFG.key, ...headers };
    if (session) h.Authorization = 'Bearer ' + session.access_token;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (prefer) h.Prefer = prefer;
    return fetch(CFG.url + '/rest/v1/' + path, {
      method, headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };
  let res = await fire();
  if (res.status === 401 && session && session.refresh_token) {
    if (await refreshSession()) res = await fire();
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
  if (!res.ok) throw new ApiError(explain(data), res.status, data);
  return data;
}

export async function apiCount(path) {
  await ensureFresh();
  const h = { apikey: CFG.key, Prefer: 'count=exact', Range: '0-0' };
  if (session) h.Authorization = 'Bearer ' + session.access_token;
  const res = await fetch(CFG.url + '/rest/v1/' + path, { headers: h });
  if (res.status === 401 && session && session.refresh_token) { await refreshSession(); return apiCount(path); }
  const cr = res.headers.get('content-range') || '';
  const n = parseInt(cr.split('/')[1] || '0', 10);
  return isNaN(n) ? 0 : n;
}

// ---------------- الحساب ----------------
export async function signUp({ phone, password, role, fullName }) {
  const r = await fetch(CFG.url + '/auth/v1/signup', {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: phoneToEmail(phone),
      password,
      data: { role: role === 'technician' ? 'technician' : 'customer', full_name: fullName || null, phone: normPhone(phone) },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = j.error_code || j.code || '';
    if (code === 'user_already_exists' || code === 'email_exists') throw new ApiError('الرقم ده متسجل قبل كده. جرّب تسجيل الدخول.', r.status, j);
    if (code === 'over_email_send_rate_limit') throw new ApiError('السيرفر رفض التسجيل مؤقتًا (حد إرسال الإيميلات). استنى شوية وجرّب تاني.', r.status, j);
    if (code === 'weak_password') throw new ApiError('الباسورد ضعيف. خليه 8 حروف على الأقل.', r.status, j);
    throw new ApiError(explain(j) || 'تعذر إنشاء الحساب.', r.status, j);
  }
  if (!j.access_token) throw new ApiError('الحساب اتعمل، بس محتاج تأكيد الإيميل قبل الدخول. الإعداد ده لازم يتقفل من لوحة Supabase (Confirm email).', 400, j);
  saveSession(j);
  return j;
}

export async function signIn({ phone, password }) {
  const r = await fetch(CFG.url + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: phoneToEmail(phone), password }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = j.error_code || '';
    if (code === 'invalid_credentials') throw new ApiError('الرقم أو الباسورد غلط.', r.status, j);
    if (code === 'email_not_confirmed') throw new ApiError('الحساب محتاج تأكيد الإيميل. الإعداد ده لازم يتقفل من لوحة Supabase.', r.status, j);
    throw new ApiError(explain(j) || 'تعذر تسجيل الدخول.', r.status, j);
  }
  saveSession(j);
  return j;
}

export async function signOut() {
  try {
    if (session) {
      await fetch(CFG.url + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + session.access_token },
      });
    }
  } catch (e) { /* ignore */ }
  clearSession();
}

export async function changePassword(password) {
  const r = await fetch(CFG.url + '/auth/v1/user', {
    method: 'PUT',
    headers: { apikey: CFG.key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.msg || j.message || 'تعذر تغيير الباسورد.', r.status, j);
  return true;
}

// ---------------- الصور ----------------
export async function uploadPhoto(file, requestId, idx) {
  const uid = getUserId();
  const ext = ((file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = uid + '/' + requestId + '/' + Date.now() + '-' + idx + '.' + ext;
  const r = await fetch(CFG.url + '/storage/v1/object/request-images/' + path, {
    method: 'POST',
    headers: {
      apikey: CFG.key,
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': file.type || 'image/jpeg',
      'x-upsert': 'true',
    },
    body: file,
  });
  if (!r.ok) throw new ApiError('تعذر رفع الصورة.', r.status, await r.text());
  return path;
}

const urlCache = new Map();
export async function photoUrl(path) {
  if (urlCache.has(path)) return urlCache.get(path);
  const r = await fetch(CFG.url + '/storage/v1/object/sign/request-images/' + path, {
    method: 'POST',
    headers: { apikey: CFG.key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 86400 }),
  });
  if (!r.ok) return null;
  const j = await r.json().catch(() => ({}));
  const url = j.signedURL ? CFG.url + '/storage/v1' + j.signedURL : null;
  if (url) urlCache.set(path, url);
  return url;
}
