import { api, getUserId, photoUrl, prettyPhone } from './api.js';
import { S } from './state.js';
import { loadCatalog, paint, refreshMe, logout } from './app.js';
import { shell, esc, money, dt, reqStatus, techStatus, offerStatus, badge, toast, confirmBox, emptyState, errBox, ICON, $, $$ } from './ui.js';

function statusBanner() {
  if (!S.tech) {
    return '<div class="banner warn">ملفك كفني لسه ما اتعملش. كمّله عشان توصلك الطلبات.' +
      '<a class="btn small" href="#/t/profile">كمّل ملفي</a></div>';
  }
  const st = techStatus(S.tech.status);
  if (S.tech.status === 'pending') {
    return '<div class="banner warn">' + badge(st[0], st[1]) + ' حسابك مستني اعتماد الإدارة. أول ما يتعتمد هتوصلك الطلبات في مناطقك ومهنك.</div>';
  }
  if (S.tech.status === 'suspended' || S.tech.status === 'rejected') {
    return '<div class="banner bad">' + badge(st[0], st[1]) + ' حسابك ' + (S.tech.status === 'suspended' ? 'موقوف' : 'مرفوض') + '. كلم الإدارة.</div>';
  }
  const bal = Number(S.tech.balance || 0);
  const set = S.settings || {};
  const debt = Number(set.debt_limit || 500);
  const min = Number(set.min_technician_balance || 100);
  if (bal <= -debt) {
    return '<div class="banner bad">رصيدك وصل -' + debt + ' ج.م. لازم تشحن عشان الطلبات ترجعلك.<a class="btn small" href="#/t/wallet">المحفظة</a></div>';
  }
  if (bal < min) {
    const days = Number(set.grace_period_days || 30);
    const approved = S.tech.approved_at ? new Date(S.tech.approved_at) : null;
    const graceEnd = approved ? new Date(approved.getTime() + days * 86400000) : null;
    if (graceEnd && graceEnd > new Date()) {
      return '<div class="banner warn">رصيدك ' + money(bal) + ' (أقل من الحد الأدنى ' + money(min) + ')، لكن معاك فترة سماح لحد ' +
        graceEnd.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }) + ' تقدر تشتغل فيها. اشحن قبل ما تخلص.</div>';
    }
    return '<div class="banner warn">رصيدك ' + money(bal) + '، أقل من الحد الأدنى (' + money(min) + '). اشحن عشان تقدر تبعت عروض.</div>';
  }
  return '';
}

export async function feed() {
  await loadCatalog();
  await refreshMe();
  const rows = await api('technician_request_feed?select=*&status=eq.approved&order=created_at.desc&limit=50');
  const cards = rows.map((r) => {
    const mine = r.my_price != null;
    return '<a class="card tap" href="#/t/req/' + r.id + '">' +
      '<div class="row between"><h3 class="cardtitle">' + esc(r.title) + '</h3>' +
        (mine ? badge('قدمت عرض', 'info') : badge('متاح', 'ok')) + '</div>' +
      '<p class="meta">' + esc(r.trade_name) + ' · ' + esc(r.area_name) + '</p>' +
      '<p class="meta dim">' + dt(r.created_at) + (r.image_count ? ' · ' + r.image_count + ' صورة' : '') +
        (mine ? ' · عرضك: ' + money(r.my_price) : '') + '</p>' +
    '</a>';
  }).join('');

  paint(shell({
    role: 'technician', active: '#/t/feed', title: 'الطلبات المتاحة',
    content: statusBanner() +
      (rows.length ? cards : emptyState('مفيش طلبات دلوقتي',
        S.tech && S.tech.status === 'approved'
          ? 'أول ما يوصل طلب في مهنتك ومنطقتك هيظهر هنا.'
          : 'كمّل ملفك واستنى الاعتماد عشان توصلك الطلبات.')) +
      '<p class="hint center pad">بتشوف الطلبات اللي في مهنك ومناطقك بس، والعنوان بيظهر بعد ما العميل يختار عرضك.</p>',
  }));
}

export async function requestDetail(id) {
  await loadCatalog();
  const rows = await api('technician_request_feed?select=*&id=eq.' + id);
  if (!rows.length) {
    paint(shell({ role: 'technician', active: '#/t/feed', title: 'طلب', back: '#/t/feed', content: errBox({ message: 'الطلب مش متاح لك' }) }));
    return;
  }
  const r = rows[0];
  const mine = (await api('offers?select=*&request_id=eq.' + id + '&technician_id=eq.' + getUserId()))[0] || null;
  const st = reqStatus(r.status);
  const imgs = await api('request_images?select=*&request_id=eq.' + id + '&order=position').catch(() => []);

  const offerBlock = mine
    ? '<div class="card">' +
        '<div class="row between"><h3 class="secttl">عرضك</h3>' + badge(offerStatus(mine.status)[0], offerStatus(mine.status)[1]) + '</div>' +
        '<p class="price">' + money(mine.price) + '</p>' +
        (mine.duration_days ? '<p class="meta">المدة: ' + mine.duration_days + ' يوم</p>' : '') +
        (mine.note ? '<p class="note">' + esc(mine.note) + '</p>' : '') +
        (mine.status === 'pending'
          ? '<div class="row gap"><button class="btn ghost" id="editoffer">تعديل العرض</button>' +
            '<button class="btn ghost danger" id="withdraw">سحب العرض</button></div>'
          : '') +
      '</div>'
    : '<form class="card" id="offerform">' +
        '<h3 class="secttl">ابعت عرضك</h3>' +
        '<label class="lbl">سعرك (ج.م)</label>' +
        '<input name="price" type="number" min="1" step="1" inputmode="numeric" placeholder="500">' +
        '<label class="lbl">المدة (أيام) - اختياري</label>' +
        '<input name="duration_days" type="number" min="1" step="1" inputmode="numeric" placeholder="1">' +
        '<label class="lbl">ملاحظة للعميل - اختياري</label>' +
        '<textarea name="note" rows="2" placeholder="مثال: السعر شامل الخامات"></textarea>' +
        '<button class="btn full" type="submit" id="sendoffer">ابعت العرض</button>' +
        '<p class="hint">لو العميل اختار عرضك، بتتحسب عمولة التطبيق من رصيدك، وبيظهرلك عنوانه وتليفونه.</p>' +
      '</form>';

  paint(shell({
    role: 'technician', active: '#/t/feed', title: 'تفاصيل الطلب', back: '#/t/feed',
    content:
      '<div class="card">' +
        '<div class="row between"><h2 class="cardtitle">' + esc(r.title) + '</h2>' + badge(st[0], st[1]) + '</div>' +
        '<p class="meta">' + esc(r.trade_name) + ' · ' + esc(r.area_name) + ' · ' + esc(r.zone_name) + '</p>' +
        '<p class="body">' + esc(r.description) + '</p>' +
        '<p class="meta dim">' + dt(r.created_at) + '</p>' +
        (imgs.length ? '<div class="thumbs">' + imgs.map((im) => '<img class="thumb-img" data-path="' + esc(im.storage_path) + '" alt="">').join('') + '</div>' : '') +
        (r.address_text
          ? '<div class="addr"><strong>العنوان:</strong> ' + esc(r.address_text) + (r.address_notes ? '<br>' + esc(r.address_notes) : '') + '</div>'
          : '<p class="hint">العنوان بيظهر بعد ما العميل يختار عرضك.</p>') +
      '</div>' +
      offerBlock,
  }));

  $$('img[data-path]').forEach(async (img) => {
    const u = await photoUrl(img.dataset.path);
    if (u) img.src = u;
  });

  const form = $('#offerform');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const price = Number(fd.get('price'));
      if (!price || price <= 0) { toast('اكتب سعر صح', 'bad'); return; }
      const btn = $('#sendoffer');
      btn.disabled = true; btn.textContent = 'بيبعت...';
      try {
        await api('offers', {
          method: 'POST',
          body: {
            request_id: id,
            price,
            duration_days: fd.get('duration_days') ? Number(fd.get('duration_days')) : null,
            note: String(fd.get('note') || '').trim() || null,
          },
        });
        toast('عرضك اتبعت', 'ok');
        requestDetail(id);
      } catch (err) {
        toast(err.message || 'تعذر إرسال العرض', 'bad');
        btn.disabled = false; btn.textContent = 'ابعت العرض';
      }
    };
  }
  const editBtn = $('#editoffer');
  if (editBtn) {
    editBtn.onclick = async () => {
      const p = await promptBox('تعديل السعر', 'السعر الجديد (ج.م)', { value: mine.price, required: true });
      if (p === null) return;
      const price = Number(p);
      if (!price || price <= 0) { toast('سعر غير صحيح', 'bad'); return; }
      try { await api('offers?id=eq.' + mine.id, { method: 'PATCH', body: { price } }); toast('اتعدل', 'ok'); requestDetail(id); }
      catch (e) { toast(e.message, 'bad'); }
    };
  }
  const wBtn = $('#withdraw');
  if (wBtn) {
    wBtn.onclick = async () => {
      const ok = await confirmBox('سحب العرض', 'هيتشال عرضك من الطلب ده. متأكد؟', 'اسحب');
      if (!ok) return;
      try { await api('offers?id=eq.' + mine.id, { method: 'PATCH', body: { status: 'withdrawn' } }); toast('اتسحب', 'ok'); requestDetail(id); }
      catch (e) { toast(e.message, 'bad'); }
    };
  }
}

export async function profile() {
  await loadCatalog();
  await refreshMe();
  if (!S.tech) {
    paint(shell({
      role: 'technician', active: '#/t/profile', title: 'ملفي',
      content: '<div class="card center pad">' +
        '<h2>لسه ملفك كفني ما اتعملش</h2>' +
        '<p class="muted">هنعمل ملفك، تختار مهنك ومناطقك، وبعدها الإدارة بتعتمدك.</p>' +
        '<button class="btn full" id="create">اعمل ملفي</button>' +
      '</div>',
    }));
    $('#create').onclick = async (e) => {
      e.target.disabled = true;
      try {
        await api('technicians', { method: 'POST', body: { profile_id: getUserId() } });
        await refreshMe();
        profile();
      } catch (err) { toast(err.message, 'bad'); e.target.disabled = false; }
    };
    return;
  }

  const [myTrades, myAreas] = await Promise.all([
    api('technician_trades?select=trade_id&technician_id=eq.' + getUserId()),
    api('technician_areas?select=area_id&technician_id=eq.' + getUserId()),
  ]);
  const tradeSet = new Set(myTrades.map((x) => x.trade_id));
  const areaSet = new Set(myAreas.map((x) => x.area_id));
  const st = techStatus(S.tech.status);

  const tradesHtml = S.trades.filter((t) => t.is_active).map((t) =>
    '<button type="button" class="chip' + (tradeSet.has(t.id) ? ' on' : '') + '" data-trade="' + t.id + '">' + esc(t.name_ar) + '</button>').join('');

  const areasHtml = S.zones.filter((z) => z.is_active).map((z) => {
    const list = S.areas.filter((a) => a.zone_id === z.id && a.is_active);
    return '<div class="zonegroup"><h4>' + esc(z.name_ar) + '</h4><div class="chips">' +
      list.map((a) => '<button type="button" class="chip' + (areaSet.has(a.id) ? ' on' : '') + '" data-area="' + a.id + '">' + esc(a.name_ar) + '</button>').join('') +
      '</div></div>';
  }).join('');

  paint(shell({
    role: 'technician', active: '#/t/profile', title: 'ملفي',
    content:
      statusBanner() +
      '<div class="card">' +
        '<div class="row between"><h3 class="cardtitle">' + esc(S.profile.full_name || '') + '</h3>' + badge(st[0], st[1]) + '</div>' +
        '<p class="meta" dir="ltr">' + esc(prettyPhone(S.profile.phone)) + '</p>' +
      '</div>' +
      '<form class="card stack" id="profileform">' +
        '<label class="lbl">نبذة عنك</label>' +
        '<textarea name="bio" rows="2" placeholder="مثال: سباك خبرة 10 سنين، شغل في التجمع">' + esc(S.tech.bio || '') + '</textarea>' +
        '<label class="lbl">سنين الخبرة</label>' +
        '<input name="years_experience" type="number" min="0" max="60" inputmode="numeric" value="' + (S.tech.years_experience != null ? S.tech.years_experience : '') + '">' +
        '<label class="lbl">رقم واتساب (لو مختلف)</label>' +
        '<input name="whatsapp_phone" type="tel" dir="ltr" placeholder="01xxxxxxxxx" value="' + esc(S.tech.whatsapp_phone || '') + '">' +
        '<label class="switch"><input type="checkbox" name="is_available" ' + (S.tech.is_available ? 'checked' : '') + '> متاح لاستقبال طلبات</label>' +
      '</form>' +
      '<div class="card"><h3 class="secttl">مهنك</h3><div class="chips" id="trades">' + tradesHtml + '</div></div>' +
      '<div class="card"><h3 class="secttl">مناطقك</h3>' + areasHtml + '</div>' +
      '<button class="btn full" id="save">حفظ</button>' +
      '<button class="btn ghost full" id="out">خروج</button>',
  }));

  $$('#trades .chip').forEach((b) => b.onclick = () => b.classList.toggle('on'));
  $$('.zonegroup .chip').forEach((b) => b.onclick = () => b.classList.toggle('on'));
  $('#out').onclick = () => logout();

  $('#save').onclick = async () => {
    const btn = $('#save');
    btn.disabled = true; btn.textContent = 'بيحفظ...';
    try {
      const f = $('#profileform');
      const fd = new FormData(f);
      await api('technicians?profile_id=eq.' + getUserId(), {
        method: 'PATCH',
        body: {
          bio: String(fd.get('bio') || '').trim() || null,
          years_experience: fd.get('years_experience') !== '' ? Number(fd.get('years_experience')) : null,
          whatsapp_phone: String(fd.get('whatsapp_phone') || '').trim() || null,
          is_available: !!fd.get('is_available'),
        },
      });
      const trades = $$('#trades .chip.on').map((b) => ({ technician_id: getUserId(), trade_id: b.dataset.trade }));
      const areas = $$('.zonegroup .chip.on').map((b) => ({ technician_id: getUserId(), area_id: b.dataset.area }));
      await api('technician_trades?technician_id=eq.' + getUserId(), { method: 'DELETE' });
      if (trades.length) await api('technician_trades', { method: 'POST', body: trades });
      await api('technician_areas?technician_id=eq.' + getUserId(), { method: 'DELETE' });
      if (areas.length) await api('technician_areas', { method: 'POST', body: areas });
      toast('اتحفظ', 'ok');
      await refreshMe();
      profile();
    } catch (e) {
      toast(e.message || 'تعذر الحفظ', 'bad');
      btn.disabled = false; btn.textContent = 'حفظ';
    }
  };
}

export async function wallet() {
  await refreshMe();
  if (!S.tech) { paint(shell({ role: 'technician', active: '#/t/wallet', title: 'المحفظة', content: errBox({ message: 'ملفك كفني لسه ما اتعملش' }) })); return; }
  const txns = await api('technician_transactions?select=*&technician_id=eq.' + getUserId() + '&order=created_at.desc&limit=60');
  const set = S.settings || {};
  const bal = Number(S.tech.balance || 0);
  const debt = Number(set.debt_limit || 500);
  const TYPES = { topup: 'شحن رصيد', commission: 'عمولة', refund: 'استرداد', adjustment: 'تسوية' };
  const list = txns.map((t) =>
    '<div class="txn">' +
      '<div class="row between"><strong>' + esc(TYPES[t.type] || t.type) + '</strong>' +
        '<span class="' + (t.amount > 0 ? 'pos' : 'neg') + '">' + (t.amount > 0 ? '+' : '') + money(t.amount) + '</span></div>' +
      '<p class="meta dim">' + dt(t.created_at) + (t.balance_after != null ? ' · الرصيد بعدها ' + money(t.balance_after) : '') + '</p>' +
      (t.note && t.type !== 'commission' ? '<p class="meta">' + esc(t.note) + '</p>' : '') +
    '</div>').join('');

  paint(shell({
    role: 'technician', active: '#/t/wallet', title: 'المحفظة',
    content:
      '<div class="balance ' + (bal < 0 ? 'neg-bal' : '') + '">' +
        '<p class="meta">رصيدك</p>' +
        '<h1>' + money(bal) + '</h1>' +
        '<p class="meta">الحد الأدنى ' + money(set.min_technician_balance || 100) + ' · أقصى مديونية -' + money(debt) + '</p>' +
      '</div>' +
      '<div class="card">' +
        '<p class="hint">الشحن بيتم بالكاش أو فودافون كاش / إنستاباي مع الإدارة، وبعدها بيتحط في رصيدك هنا.</p>' +
      '</div>' +
      '<h3 class="secttl">حركة الرصيد</h3>' +
      (txns.length ? '<div class="card list">' + list + '</div>' : '<p class="muted center pad">مفيش حركات لسه.</p>'),
  }));
}
