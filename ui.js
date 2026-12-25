// =====================================================================
//  عناصر الواجهة المشتركة
// =====================================================================
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function money(n) {
  const v = Number(n || 0);
  const s = v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return s + ' ج.م';
}

export function dt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const date = d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? 'النهاردة ' + time : date + ' - ' + time;
}

const REQ_STATUS = {
  pending_approval: ['مستني المراجعة', 'warn'],
  approved: ['متاح للعروض', 'ok'],
  assigned: ['اتفق على فني', 'info'],
  completed: ['خلص', 'ok'],
  cancelled: ['ملغي', 'muted'],
  rejected: ['مرفوض', 'bad'],
  expired: ['منتهي', 'muted'],
};
const TECH_STATUS = {
  pending: ['مستني الاعتماد', 'warn'],
  approved: ['معتمد', 'ok'],
  suspended: ['موقوف', 'bad'],
  rejected: ['مرفوض', 'bad'],
};
const OFFER_STATUS = {
  pending: ['مستني رد العميل', 'warn'],
  accepted: ['مقبول', 'ok'],
  rejected: ['مش مقبول', 'muted'],
  withdrawn: ['مسحوب', 'muted'],
};

export function reqStatus(s) { return REQ_STATUS[s] || [s, 'muted']; }
export function techStatus(s) { return TECH_STATUS[s] || [s, 'muted']; }
export function offerStatus(s) { return OFFER_STATUS[s] || [s, 'muted']; }

export function badge(label, kind) {
  return '<span class="badge ' + (kind || 'muted') + '">' + esc(label) + '</span>';
}

// ---------------- التوست ----------------
let toastTimer = null;
export function toast(msg, kind) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.className = 'toast show ' + (kind || '');
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
}

// ---------------- المودال ----------------
export function modal({ title, body, okLabel = 'تأكيد', cancelLabel = 'إلغاء', danger = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML =
      '<div class="modal">' +
        '<h3>' + esc(title) + '</h3>' +
        '<div class="modal-body">' + (body || '') + '</div>' +
        '<div class="modal-actions">' +
          '<button class="btn ghost" data-x="cancel">' + esc(cancelLabel) + '</button>' +
          '<button class="btn ' + (danger ? 'danger' : '') + '" data-x="ok">' + esc(okLabel) + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    const close = (val) => { wrap.remove(); resolve(val); };
    wrap.addEventListener('click', (e) => {
      const x = e.target.getAttribute && e.target.getAttribute('data-x');
      if (x === 'ok') {
        const input = wrap.querySelector('textarea,input');
        close(input ? input.value.trim() : true);
      } else if (x === 'cancel') close(null);
      else if (e.target === wrap) close(null);
    });
  });
}

export function confirmBox(title, text, okLabel) {
  return modal({ title, body: '<p>' + esc(text || '') + '</p>', okLabel: okLabel || 'تأكيد' })
    .then((v) => v === true);
}

export function promptBox(title, label, { placeholder = '', okLabel = 'حفظ', value = '', textarea = false, required = false } = {}) {
  const field = textarea
    ? '<textarea rows="3" placeholder="' + esc(placeholder) + '">' + esc(value) + '</textarea>'
    : '<input type="text" placeholder="' + esc(placeholder) + '" value="' + esc(value) + '">';
  const body = '<label class="lbl">' + esc(label) + '</label>' + field +
    (required ? '<p class="hint">مطلوب</p>' : '');
  return modal({ title, body, okLabel }).then((v) => {
    if (v === null) return null;
    if (required && !v) { toast('اكتب حاجة الأول', 'bad'); return null; }
    return v;
  });
}

// ---------------- الأيقونات ----------------
export const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.6 12 3.5l8.5 7.1"/><path d="M5.8 9.6V20.5h12.4V9.6"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4.2" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="17.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><path d="M16 5.5a3 3 0 0 1 0 5.8M17 15.2c2.1.5 3.5 2.2 3.5 4.8"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 3.2v2.2M12 18.6v2.2M4.6 12H2.4M21.6 12h-2.2M6.8 6.8 5.2 5.2M18.8 18.8l-1.6-1.6M17.2 6.8l1.6-1.6M5.2 18.8l1.6-1.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.3 3-5.6 7-5.6s7 2.3 7 5.6"/></svg>',
};

// ---------------- الهيكل ----------------
export function mark() {
  return '<span class="mark" aria-hidden="true"><span class="dot"></span></span>';
}

const NAVS = {
  customer: [
    { href: '#/c/home', label: 'طلباتي', icon: 'list' },
    { href: '#/c/new', label: 'طلب جديد', icon: 'plus' },
    { href: '#/c/account', label: 'حسابي', icon: 'user' },
  ],
  technician: [
    { href: '#/t/feed', label: 'الطلبات', icon: 'list' },
    { href: '#/t/wallet', label: 'المحفظة', icon: 'wallet' },
    { href: '#/t/profile', label: 'ملفي', icon: 'user' },
  ],
  admin: [
    { href: '#/a/home', label: 'الرئيسية', icon: 'home' },
    { href: '#/a/requests', label: 'الطلبات', icon: 'list' },
    { href: '#/a/techs', label: 'الفنيين', icon: 'users' },
    { href: '#/a/wallet', label: 'الشحن', icon: 'wallet' },
    { href: '#/a/manage', label: 'الإدارة', icon: 'gear' },
  ],
};

export function shell({ role, active, title, back, content }) {
  const nav = NAVS[role] || [];
  const tabs = nav.map((n) =>
    '<a class="tab' + (n.href === active ? ' on' : '') + '" href="' + n.href + '">' +
      '<span class="ico">' + ICON[n.icon] + '</span><span>' + n.label + '</span></a>').join('');
  return '' +
    '<header class="topbar">' +
      '<div class="brand">' + mark() + '<span class="wm">دوّن</span></div>' +
      (title ? '<h1 class="ttl">' + esc(title) + '</h1>' : '') +
      (back ? '<a class="backbtn" href="' + back + '" aria-label="رجوع">' + ICON.back + '</a>' : '') +
    '</header>' +
    '<main class="page">' + content + '</main>' +
    (tabs ? '<nav class="tabbar">' + tabs + '</nav>' : '');
}

export function loading() {
  return '<div class="loading"><span class="spin"></span></div>';
}

export function emptyState(title, text, cta) {
  return '<div class="empty"><div class="empty-ico">' + ICON.list + '</div>' +
    '<h3>' + esc(title) + '</h3><p>' + esc(text || '') + '</p>' + (cta || '') + '</div>';
}

export function errBox(e) {
  return '<div class="err">' + esc(e && e.message ? e.message : 'حصلت مشكلة، جرّب تاني.') + '</div>';
}
