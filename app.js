import { getSession, getUserId, api, signOut } from './api.js';
import { S } from './state.js';
import { toast, loading } from './ui.js';
import { authScreen } from './screens-auth.js';
import * as cust from './screens-customer.js';
import * as tech from './screens-tech.js';
import * as admin from './screens-admin.js';

const app = document.getElementById('app');
export function paint(html) { app.innerHTML = html; window.scrollTo(0, 0); }

// ---------------- تحميل البيانات الأساسية ----------------
export async function loadProfile() {
  const uid = getUserId();
  let rows = await api('profiles?select=id,role,admin_role,full_name,phone,email,is_active&id=eq.' + uid);
  if (!rows || !rows.length) {
    // الاحتياط: لو الـtrigger ما اشتغلش
    const meta = (getSession() && getSession().user && getSession().user.user_metadata) || {};
    await api('profiles', {
      method: 'POST',
      body: { id: uid, role: meta.role === 'technician' ? 'technician' : 'customer', full_name: meta.full_name || null, phone: meta.phone || null },
      prefer: 'return=representation',
    });
    rows = await api('profiles?select=id,role,admin_role,full_name,phone,email,is_active&id=eq.' + uid);
  }
  S.profile = rows[0];
  if (S.profile.role === 'technician') {
    const t = await api('technicians?select=*&profile_id=eq.' + uid);
    S.tech = t && t.length ? t[0] : null;
  }
  return S.profile;
}

export async function loadSettings() {
  if (S.settings) return S.settings;
  const rows = await api('app_settings?select=*&id=eq.1');
  S.settings = rows && rows[0] ? rows[0] : { commission_percent: 20, min_technician_balance: 100, debt_limit: 500, grace_period_days: 30, require_request_approval: true };
  return S.settings;
}

export async function loadCatalog(force) {
  if (S.zones.length && !force) return;
  const [zones, areas, trades] = await Promise.all([
    api('zones?select=*&order=sort_order'),
    api('areas?select=*&order=sort_order'),
    api('trades?select=*&order=sort_order'),
  ]);
  S.zones = zones || []; S.areas = areas || []; S.trades = trades || [];
}

export function homeFor() {
  if (!S.profile) return '#/auth';
  if (S.profile.role === 'admin') return '#/a/home';
  if (S.profile.role === 'technician') return '#/t/feed';
  return '#/c/home';
}

export async function refreshMe() {
  await loadProfile();
  if (S.profile.role === 'technician') {
    const t = await api('technicians?select=*&profile_id=eq.' + getUserId());
    S.tech = t && t.length ? t[0] : null;
  }
}

// ---------------- الراوتر ----------------
const routes = [
  [/^#\/auth$/, () => authScreen()],
  [/^#\/c\/home$/, () => cust.home(), 'customer'],
  [/^#\/c\/new$/, () => cust.newRequest(), 'customer'],
  [/^#\/c\/req\/([\w-]+)$/, (m) => cust.requestDetail(m[1]), 'customer'],
  [/^#\/c\/account$/, () => cust.account(), 'customer'],
  [/^#\/t\/feed$/, () => tech.feed(), 'technician'],
  [/^#\/t\/req\/([\w-]+)$/, (m) => tech.requestDetail(m[1]), 'technician'],
  [/^#\/t\/profile$/, () => tech.profile(), 'technician'],
  [/^#\/t\/wallet$/, () => tech.wallet(), 'technician'],
  [/^#\/a\/home$/, () => admin.home(), 'admin'],
  [/^#\/a\/requests$/, () => admin.requests(), 'admin'],
  [/^#\/a\/techs$/, () => admin.techs(), 'admin'],
  [/^#\/a\/wallet$/, () => admin.wallet(), 'admin'],
  [/^#\/a\/manage$/, () => admin.manage(), 'admin'],
];

let routing = false;
async function route() {
  if (routing) return;
  routing = true;
  try {
    const hash = location.hash || '#/auth';
    if (hash === '#/boot' || hash === '') {
      if (!getSession()) { location.replace('#/auth'); routing = false; return route(); }
      await boot();
      routing = false; return;
    }
    if (!getSession()) {
      if (hash !== '#/auth') { location.replace('#/auth'); }
      authScreen();
      routing = false; return;
    }
    if (!S.profile) await loadProfile();
    const wanted = homeFor();
    const entry = routes.find((r) => r[0].test(hash));
    if (!entry) { location.replace(wanted); routing = false; return; }
    const need = entry[2];
    if (need && S.profile.role !== need) { location.replace(wanted); routing = false; return; }
    paint(loading());
    await entry[1](hash.match(entry[0]));
  } catch (e) {
    if (e && e.status === 401) { location.replace('#/auth'); }
    else {
      paint('<div class="page"><div class="err">' + (e && e.message ? e.message : 'حصلت مشكلة') + '</div>' +
        '<button class="btn ghost full" onclick="location.reload()">إعادة المحاولة</button></div>');
    }
  } finally {
    routing = false;
  }
}

async function boot() {
  paint(loading());
  try {
    await loadProfile();
    await loadSettings().catch(() => {});
    location.replace(homeFor());
  } catch (e) {
    if (e && e.status === 401) { location.replace('#/auth'); return; }
    throw e;
  }
}

export function logout() {
  signOut().then(() => { S.profile = null; S.tech = null; location.replace('#/auth'); });
}

// تسجيل الـservice worker (تثبيت التطبيق على الموبايل + فتح أسرع)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', () => {
  if (!getSession()) { location.hash = '#/auth'; route(); return; }
  route();
});
if (document.readyState !== 'loading') {
  if (!getSession()) { if (location.hash !== '#/auth') location.hash = '#/auth'; route(); }
  else route();
}
