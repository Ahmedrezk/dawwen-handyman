import { api, apiCount, getUserId, prettyPhone } from './api.js';
import { S, isGM, hasRole } from './state.js';
import { loadCatalog, loadSettings, paint, logout } from './app.js';
import { shell, esc, money, dt, reqStatus, techStatus, badge, toast, confirmBox, promptBox, emptyState, errBox, $, $$ } from './ui.js';

const ADMIN_LABEL = { general_manager: 'مدير عام', finance: 'شحن ومتابعة', requests: 'متابعة طلبات' };

export async function home() {
  await loadSettings();
  const [pr, pt, ta] = await Promise.all([
    apiCount('requests?select=id&status=eq.pending_approval'),
    apiCount('technicians?select=profile_id&status=eq.pending'),
    apiCount('technicians?select=profile_id&status=eq.approved'),
  ]);
  paint(shell({
    role: 'admin', active: '#/a/home', title: 'لوحة الإدارة',
    content:
      '<div class="card">' +
        '<p class="meta">أهلاً ' + esc(S.profile.full_name || '') + ' · ' + esc(ADMIN_LABEL[S.profile.admin_role] || '') + '</p>' +
      '</div>' +
      '<div class="tiles">' +
        '<a class="tile" href="#/a/requests"><span class="num">' + pr + '</span><span>طلب مستني الموافقة</span></a>' +
        '<a class="tile" href="#/a/techs"><span class="num">' + pt + '</span><span>فني مستني الاعتماد</span></a>' +
        '<a class="tile" href="#/a/techs"><span class="num">' + ta + '</span><span>فني معتمد</span></a>' +
      '</div>' +
      '<div class="card">' +
        '<h3 class="secttl">إعدادات شغالة</h3>' +
        '<p class="meta">العمولة ' + esc(String(S.settings.commission_percent)) + '% · الحد الأدنى ' + money(S.settings.min_technician_balance) +
        ' · أقصى مديونية ' + money(S.settings.debt_limit) + ' · سماح الفني الجديد ' + esc(String(S.settings.grace_period_days)) + ' يوم</p>' +
        (S.settings.require_request_approval ? '<p class="meta">الطلبات بتتراجع قبل النشر: أيوه</p>' : '<p class="meta">الطلبات بتنشر أوتوماتيك</p>') +
      '</div>',
  }));
}

const TABS = [
  ['pending_approval', 'مستنية الموافقة'],
  ['approved', 'منشورة'],
  ['all', 'كلها'],
];
let reqTab = 'pending_approval';

export async function requests() {
  const q = 'requests?select=*,customer:profiles!requests_customer_id_fkey(full_name,phone),trade:trades(name_ar),area:areas!requests_area_id_fkey(name_ar),zone:zones(name_ar),offers!offers_request_id_fkey(count)&order=created_at.desc&limit=60' +
    (reqTab === 'all' ? '' : '&status=eq.' + reqTab);
  const rows = await api(q);
  const tabs = '<div class="seg small">' + TABS.map((t) =>
    '<button data-tab="' + t[0] + '" class="' + (reqTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>';

  const cards = rows.map((r) => {
    const st = reqStatus(r.status);
    const n = r.offers && r.offers[0] ? r.offers[0].count : 0;
    return '<div class="card">' +
      '<div class="row between"><h3 class="cardtitle">' + esc(r.title) + '</h3>' + badge(st[0], st[1]) + '</div>' +
      '<p class="meta">' + esc(r.trade.name_ar) + ' · ' + esc(r.zone.name_ar) + ' / ' + esc(r.area.name_ar) + '</p>' +
      '<p class="body sm">' + esc(r.description) + '</p>' +
      '<p class="meta dim">' + esc((r.customer && r.customer.full_name) || '') + ' · ' + esc(prettyPhone(r.customer && r.customer.phone)) + ' · ' + dt(r.created_at) + ' · ' + n + ' عرض</p>' +
      (r.admin_note ? '<p class="meta">ملاحظة: ' + esc(r.admin_note) + '</p>' : '') +
      (r.status === 'pending_approval'
        ? '<div class="row gap"><button class="btn small" data-approve="' + r.id + '">وافق وانشر</button>' +
          '<button class="btn small ghost danger" data-reject="' + r.id + '">ارفض</button></div>'
        : '') +
      (r.status === 'approved' ? '<div class="row gap"><button class="btn small ghost" data-close="' + r.id + '">اقفل الطلب</button></div>' : '') +
    '</div>';
  }).join('');

  paint(shell({
    role: 'admin', active: '#/a/requests', title: 'الطلبات',
    content: tabs + (rows.length ? cards : emptyState('مفيش طلبات هنا', 'الطلبات الجديدة بتظهر هنا للمراجعة.')),
  }));

  $$('[data-tab]').forEach((b) => b.onclick = () => { reqTab = b.dataset.tab; requests(); });
  $$('[data-approve]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await api('requests?id=eq.' + b.dataset.approve, { method: 'PATCH', body: { status: 'approved' } }); toast('اتنشر', 'ok'); requests(); }
    catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  });
  $$('[data-reject]').forEach((b) => b.onclick = async () => {
    const note = await promptBox('رفض الطلب', 'سبب الرفض (بيظهر للعميل)', { textarea: true, okLabel: 'ارفض' });
    if (note === null) return;
    try { await api('requests?id=eq.' + b.dataset.reject, { method: 'PATCH', body: { status: 'rejected', admin_note: note || null } }); toast('اترفض', 'ok'); requests(); }
    catch (e) { toast(e.message, 'bad'); }
  });
  $$('[data-close]').forEach((b) => b.onclick = async () => {
    const ok = await confirmBox('قفل الطلب', 'هيتقفل الطلب ومش هيظهر تاني للفنيين.', 'اقفل');
    if (!ok) return;
    try { await api('requests?id=eq.' + b.dataset.close, { method: 'PATCH', body: { status: 'cancelled' } }); toast('اتقفل', 'ok'); requests(); }
    catch (e) { toast(e.message, 'bad'); }
  });
}

let techTab = 'pending';

export async function techs() {
  const q = 'technicians?select=*,profile:profiles!technicians_profile_id_fkey(full_name,phone)&order=created_at.desc&limit=80' +
    (techTab === 'all' ? '' : '&status=eq.' + techTab);
  const rows = await api(q);
  const trades = await api('technician_trades?select=technician_id,trade:trades(name_ar)');
  const areas = await api('technician_areas?select=technician_id,area:areas(name_ar)');
  const byTech = (list) => {
    const m = {};
    list.forEach((x) => { (m[x.technician_id] = m[x.technician_id] || []).push((x.trade || x.area || {}).name_ar); });
    return m;
  };
  const tmap = byTech(trades), amap = byTech(areas);
  const tabs = '<div class="seg small">' +
    '<button data-tab="pending" class="' + (techTab === 'pending' ? 'on' : '') + '">مستنيين</button>' +
    '<button data-tab="approved" class="' + (techTab === 'approved' ? 'on' : '') + '">معتمدين</button>' +
    '<button data-tab="all" class="' + (techTab === 'all' ? 'on' : '') + '">الكل</button></div>';

  const cards = rows.map((t) => {
    const st = techStatus(t.status);
    return '<div class="card">' +
      '<div class="row between"><h3 class="cardtitle">' + esc((t.profile && t.profile.full_name) || 'فني') + '</h3>' + badge(st[0], st[1]) + '</div>' +
      '<p class="meta" dir="ltr">' + esc(prettyPhone(t.profile && t.profile.phone)) + '</p>' +
      '<p class="meta">مهن: ' + esc((tmap[t.profile_id] || []).join('، ') || '—') + '</p>' +
      '<p class="meta">مناطق: ' + esc((amap[t.profile_id] || []).join('، ') || '—') + '</p>' +
      '<p class="meta dim">الرصيد ' + money(t.balance) + ' · ' + dt(t.created_at) + '</p>' +
      (isGM()
        ? '<div class="row gap">' +
            (t.status !== 'approved' ? '<button class="btn small" data-approve="' + t.profile_id + '">اعتمد</button>' : '') +
            (t.status === 'approved' ? '<button class="btn small ghost danger" data-suspend="' + t.profile_id + '">وقف</button>' : '') +
          '</div>'
        : '<p class="hint">اعتماد الفنيين من صلاحية المدير العام.</p>') +
    '</div>';
  }).join('');

  paint(shell({
    role: 'admin', active: '#/a/techs', title: 'الفنيين',
    content: tabs + (rows.length ? cards : emptyState('مفيش فنيين هنا', 'الفنيين اللي بيسجلوا بيظهرون هنا للاعتماد.')),
  }));

  $$('[data-tab]').forEach((b) => b.onclick = () => { techTab = b.dataset.tab; techs(); });
  $$('[data-approve]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await api('technicians?profile_id=eq.' + b.dataset.approve, { method: 'PATCH', body: { status: 'approved' } }); toast('اتعتمد', 'ok'); techs(); }
    catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  });
  $$('[data-suspend]').forEach((b) => b.onclick = async () => {
    const ok = await confirmBox('وقف الفني', 'هيوقف استقبال الطلبات لحد ما تعتمده تاني.', 'وقف');
    if (!ok) return;
    try { await api('technicians?profile_id=eq.' + b.dataset.suspend, { method: 'PATCH', body: { status: 'suspended' } }); toast('اتوقف', 'ok'); techs(); }
    catch (e) { toast(e.message, 'bad'); }
  });
}

let walletQuery = '';

export async function wallet() {
  await loadSettings();
  let rows = await api('technicians?select=*,profile:profiles!technicians_profile_id_fkey(full_name,phone)&order=created_at.desc&limit=100');
  if (walletQuery) {
    const q = walletQuery.replace(/\s/g, '');
    const qd = q.replace(/\D/g, '');
    rows = rows.filter((t) => {
      const name = (t.profile && t.profile.full_name) || '';
      const phone = prettyPhone(t.profile && t.profile.phone);
      return name.includes(q) || (qd && phone.replace(/\D/g, '').includes(qd));
    });
  }
  const cards = rows.map((t) =>
    '<div class="card">' +
      '<div class="row between"><h3 class="cardtitle">' + esc((t.profile && t.profile.full_name) || 'فني') + '</h3>' +
        '<strong class="' + (Number(t.balance) < 0 ? 'neg' : '') + '">' + money(t.balance) + '</strong></div>' +
      '<p class="meta" dir="ltr">' + esc(prettyPhone(t.profile && t.profile.phone)) + '</p>' +
      '<div class="row gap">' +
        '<button class="btn small" data-topup="' + t.profile_id + '" data-name="' + esc((t.profile && t.profile.full_name) || '') + '">شحن</button>' +
        '<button class="btn small ghost" data-history="' + t.profile_id + '">كشف الحركة</button>' +
      '</div>' +
    '</div>').join('');

  paint(shell({
    role: 'admin', active: '#/a/wallet', title: 'شحن الرصيد',
    content:
      '<div class="card"><label class="lbl">دوّر على فني بالرقم أو الاسم</label>' +
        '<input id="q" type="text" placeholder="01xxxxxxxxx أو اسم الفني" value="' + esc(walletQuery) + '">' +
      '</div>' +
      (hasRole('finance') ? '' : '<div class="banner warn">الشحن من صلاحية "شحن ومتابعة" أو المدير العام.</div>') +
      (rows.length ? cards : emptyState('مفيش نتايج', 'جرّب رقم تاني.')),
  }));

  const q = $('#q');
  q.onkeydown = (e) => { if (e.key === 'Enter') { walletQuery = q.value.trim(); wallet(); } };

  $$('[data-topup]').forEach((b) => b.onclick = async () => {
    const amount = await promptBox('شحن رصيد — ' + b.dataset.name, 'المبلغ (ج.م)', { placeholder: '200', required: true });
    if (amount === null) return;
    const v = Number(amount);
    if (!v || v <= 0) { toast('مبلغ غير صحيح', 'bad'); return; }
    const note = await promptBox('ملاحظة الشحن', 'طريقة الدفع أو ملاحظة (اختياري)', { placeholder: 'فودافون كاش' });
    try {
      await api('technician_transactions', {
        method: 'POST',
        body: { technician_id: b.dataset.topup, type: 'topup', amount: v, note: note || null, created_by: getUserId() },
      });
      toast('اتشحن', 'ok');
      wallet();
    } catch (e) { toast(e.message, 'bad'); }
  });

  $$('[data-history]').forEach((b) => b.onclick = () => history(b.dataset.history));
}

async function history(techId) {
  const rows = await api('technician_transactions?select=*&technician_id=eq.' + techId + '&order=created_at.desc&limit=40');
  const TYPES = { topup: 'شحن', commission: 'عمولة', refund: 'استرداد', adjustment: 'تسوية' };
  const body = rows.length ? rows.map((t) =>
    '<div class="txn"><div class="row between"><strong>' + esc(TYPES[t.type] || t.type) + '</strong>' +
    '<span class="' + (t.amount > 0 ? 'pos' : 'neg') + '">' + (t.amount > 0 ? '+' : '') + money(t.amount) + '</span></div>' +
    '<p class="meta dim">' + dt(t.created_at) + '</p>' + (t.note ? '<p class="meta">' + esc(t.note) + '</p>' : '') + '</div>').join('')
    : '<p class="muted">مفيش حركات.</p>';
  const card = document.createElement('div');
  card.className = 'modal-wrap';
  card.innerHTML = '<div class="modal"><h3>كشف حركة الرصيد</h3><div class="modal-body">' + body + '</div>' +
    '<div class="modal-actions"><button class="btn" data-x="ok">تمام</button></div></div>';
  document.body.appendChild(card);
  card.addEventListener('click', (e) => {
    if (e.target === card || (e.target.dataset && e.target.dataset.x === 'ok')) card.remove();
  });
}

export async function manage() {
  await loadCatalog(true);
  await loadSettings();
  const admins = await api('profiles?select=id,full_name,phone,admin_role,role&role=eq.admin&order=created_at');
  const zoneBlocks = S.zones.map((z) => {
    const areas = S.areas.filter((a) => a.zone_id === z.id);
    return '<div class="card">' +
      '<div class="row between"><h3 class="cardtitle">' + esc(z.name_ar) + '</h3>' +
        '<button class="btn tiny ghost" data-ztoggle="' + z.id + '" data-on="' + (z.is_active ? '1' : '0') + '">' + (z.is_active ? 'إيقاف' : 'تفعيل') + '</button></div>' +
      '<div class="list">' + areas.map((a) =>
        '<div class="row between line"><span>' + esc(a.name_ar) + '</span>' +
        '<button class="btn tiny ghost" data-atoggle="' + a.id + '" data-on="' + (a.is_active ? '1' : '0') + '">' + (a.is_active ? 'إيقاف' : 'تفعيل') + '</button></div>').join('') + '</div>' +
      '<button class="btn tiny" data-addarea="' + z.id + '">+ منطقة فرعية</button>' +
    '</div>';
  }).join('');

  const tradeRows = S.trades.map((t) =>
    '<div class="row between line"><span>' + esc(t.name_ar) + '</span>' +
    '<button class="btn tiny ghost" data-ttoggle="' + t.id + '" data-on="' + (t.is_active ? '1' : '0') + '">' + (t.is_active ? 'إيقاف' : 'تفعيل') + '</button></div>').join('');

  paint(shell({
    role: 'admin', active: '#/a/manage', title: 'الإدارة',
    content:
      '<div class="card">' +
        '<h3 class="secttl">فريق الإدارة</h3>' +
        admins.map((a) => '<div class="row between line"><span>' + esc(a.full_name || a.phone || '') + ' — ' + esc(ADMIN_LABEL[a.admin_role] || '') + '</span></div>').join('') +
        (isGM() ? '<button class="btn tiny" id="addadmin">+ أدمن جديد</button>' : '<p class="hint">إضافة الأدمن من صلاحية المدير العام.</p>') +
      '</div>' +
      '<div class="card">' +
        '<h3 class="secttl">إعدادات التطبيق</h3>' +
        '<div class="grid2">' +
          '<label class="lbl">العمولة %<input id="s_comm" type="number" step="0.5" value="' + esc(String(S.settings.commission_percent)) + '"></label>' +
          '<label class="lbl">الحد الأدنى للرصيد<input id="s_min" type="number" step="10" value="' + esc(String(S.settings.min_technician_balance)) + '"></label>' +
          '<label class="lbl">أقصى مديونية<input id="s_debt" type="number" step="50" value="' + esc(String(S.settings.debt_limit)) + '"></label>' +
          '<label class="lbl">سماح الفني الجديد (يوم)<input id="s_grace" type="number" step="1" value="' + esc(String(S.settings.grace_period_days)) + '"></label>' +
        '</div>' +
        '<label class="switch"><input type="checkbox" id="s_appr" ' + (S.settings.require_request_approval ? 'checked' : '') + '> الطلبات تتراجع قبل النشر</label>' +
        (isGM() ? '<button class="btn full" id="savesettings">حفظ الإعدادات</button>' : '<p class="hint">تعديل الإعدادات من صلاحية المدير العام.</p>') +
      '</div>' +
      '<h3 class="secttl">المناطق</h3>' + zoneBlocks +
      '<button class="btn ghost full" id="addzone">+ منطقة جديدة</button>' +
      '<h3 class="secttl">المهن</h3>' +
      '<div class="card"><div class="list">' + tradeRows + '</div>' +
        '<button class="btn tiny" id="addtrade">+ مهنة جديدة</button></div>' +
      '<button class="btn ghost full" id="out">خروج</button>',
  }));

  $('#out').onclick = () => logout();

  $('#addadmin').onclick = async () => {
    const phone = await promptBox('أدمن جديد', 'رقم موبايل الأدمن (لازم يكون عامل حساب في التطبيق)', { placeholder: '01xxxxxxxxx', required: true });
    if (phone === null) return;
    try {
      const p = await api('profiles?select=id,full_name&phone=eq.' + encodeURIComponent(prettyPhone(phone) === phone ? phone : prettyPhone(phone)));
      let rows = p;
      if (!rows.length) rows = await api('profiles?select=id,full_name&phone=eq.' + encodeURIComponent(phone));
      if (!rows.length) { toast('مفيش حساب بالرقم ده. لازم يعمل حساب الأول.', 'bad'); return; }
      const role = await promptBox('صلاحية الأدمن', 'اكتب: general_manager أو finance أو requests', { value: 'requests', required: true });
      if (role === null) return;
      if (!['general_manager', 'finance', 'requests'].includes(role)) { toast('صلاحية غير معروفة', 'bad'); return; }
      await api('profiles?id=eq.' + rows[0].id, { method: 'PATCH', body: { role: 'admin', admin_role: role } });
      toast('اتضاف', 'ok');
      manage();
    } catch (e) { toast(e.message, 'bad'); }
  };

  $('#savesettings').onclick = async () => {
    try {
      await api('app_settings?id=eq.1', {
        method: 'PATCH',
        body: {
          commission_percent: Number($('#s_comm').value),
          min_technician_balance: Number($('#s_min').value),
          debt_limit: Number($('#s_debt').value),
          grace_period_days: Number($('#s_grace').value),
          require_request_approval: $('#s_appr').checked,
          updated_by: getUserId(),
        },
      });
      S.settings = null;
      await loadSettings();
      toast('اتحفظ', 'ok');
      manage();
    } catch (e) { toast(e.message, 'bad'); }
  };

  $$('[data-ztoggle]').forEach((b) => b.onclick = async () => {
    try { await api('zones?id=eq.' + b.dataset.ztoggle, { method: 'PATCH', body: { is_active: b.dataset.on !== '1' } }); manage(); }
    catch (e) { toast(e.message, 'bad'); }
  });
  $$('[data-atoggle]').forEach((b) => b.onclick = async () => {
    try { await api('areas?id=eq.' + b.dataset.atoggle, { method: 'PATCH', body: { is_active: b.dataset.on !== '1' } }); manage(); }
    catch (e) { toast(e.message, 'bad'); }
  });
  $$('[data-ttoggle]').forEach((b) => b.onclick = async () => {
    try { await api('trades?id=eq.' + b.dataset.ttoggle, { method: 'PATCH', body: { is_active: b.dataset.on !== '1' } }); manage(); }
    catch (e) { toast(e.message, 'bad'); }
  });
  $$('[data-addarea]').forEach((b) => b.onclick = async () => {
    const name = await promptBox('منطقة فرعية جديدة', 'الاسم', { placeholder: 'التجمع السادس', required: true });
    if (name === null) return;
    try {
      await api('areas', { method: 'POST', body: { zone_id: b.dataset.addarea, slug: 'area-' + Date.now(), name_ar: name, sort_order: 99 } });
      toast('اتضافت', 'ok'); manage();
    } catch (e) { toast(e.message, 'bad'); }
  });
  $('#addzone').onclick = async () => {
    const name = await promptBox('منطقة جديدة', 'اسم المنطقة', { placeholder: 'المعادي', required: true });
    if (name === null) return;
    try {
      await api('zones', { method: 'POST', body: { slug: 'zone-' + Date.now(), name_ar: name, sort_order: 99 } });
      toast('اتضافت', 'ok'); manage();
    } catch (e) { toast(e.message, 'bad'); }
  };
  $('#addtrade').onclick = async () => {
    const name = await promptBox('مهنة جديدة', 'اسم المهنة', { placeholder: 'حدادة', required: true });
    if (name === null) return;
    try {
      await api('trades', { method: 'POST', body: { slug: 'trade-' + Date.now(), name_ar: name, sort_order: 99 } });
      toast('اتضافت', 'ok'); manage();
    } catch (e) { toast(e.message, 'bad'); }
  };
}
