import { api, getUserId, uploadPhoto, photoUrl, changePassword, prettyPhone } from './api.js';
import { S } from './state.js';
import { loadCatalog, paint, logout } from './app.js';
import { shell, esc, money, dt, reqStatus, badge, toast, confirmBox, loading, emptyState, errBox, ICON, $, $$ } from './ui.js';

export async function home() {
  const uid = getUserId();
  const rows = await api('requests?select=id,title,status,created_at,trade:trades(name_ar),area:areas!requests_area_id_fkey(name_ar),offers!offers_request_id_fkey(count)&customer_id=eq.' + uid + '&order=created_at.desc');
  const cards = rows.map((r) => {
    const st = reqStatus(r.status);
    const n = r.offers && r.offers[0] ? r.offers[0].count : 0;
    return '<a class="card tap" href="#/c/req/' + r.id + '">' +
      '<div class="row between"><h3 class="cardtitle">' + esc(r.title) + '</h3>' + badge(st[0], st[1]) + '</div>' +
      '<p class="meta">' + esc((r.trade && r.trade.name_ar) || '') + ' · ' + esc((r.area && r.area.name_ar) || '') + '</p>' +
      '<p class="meta dim">' + dt(r.created_at) + (n ? ' · ' + n + ' عرض' : '') + '</p>' +
    '</a>';
  }).join('');

  paint(shell({
    role: 'customer', active: '#/c/home', title: 'طلباتي',
    content:
      '<div class="hero">' +
        '<p class="hello">أهلاً ' + esc((S.profile.full_name || '').split(' ')[0] || 'بيك') + '</p>' +
        '<h2>محتاج صنايعي؟</h2>' +
        '<p class="muted">اكتب مشكلتك، حدد منطقتك، واستقبل عروض من الفنيين.</p>' +
        '<a class="btn full" href="#/c/new">' + ICON.plus + ' طلب جديد</a>' +
      '</div>' +
      (rows.length ? '<h3 class="secttl">طلباتك</h3>' + cards
        : emptyState('مفيش طلبات لسه', 'أول ما تعمل طلب، هيتابع هنا لحد ما تختار الفني.', '<a class="btn ghost" href="#/c/new">اعمل طلب</a>')),
  }));
}

export async function newRequest() {
  await loadCatalog();
  const zones = S.zones.filter((z) => z.is_active);
  paint(shell({
    role: 'customer', active: '#/c/new', title: 'طلب جديد', back: '#/c/home',
    content:
      '<form id="reqform" class="stack">' +
        '<div class="card">' +
          '<label class="lbl">المنطقة</label>' +
          '<select name="zone_id" id="zone">' + zones.map((z) => '<option value="' + z.id + '">' + esc(z.name_ar) + '</option>').join('') + '</select>' +
          '<label class="lbl">المنطقة الفرعية</label>' +
          '<select name="area_id" id="area"></select>' +
          '<label class="lbl">المهنة</label>' +
          '<div class="chips" id="trades"></div>' +
          '<p class="hint" id="tradenote"></p>' +
        '</div>' +
        '<div class="card">' +
          '<label class="lbl">عنوان مختصر للمشكلة</label>' +
          '<input name="title" type="text" placeholder="مثال: حنفية في الحمام بتنقط" maxlength="80">' +
          '<label class="lbl">تفاصيل المشكلة</label>' +
          '<textarea name="description" rows="4" placeholder="اكتب كل حاجة تساعد الفني يفهم الشغل قبل ما يجي"></textarea>' +
          '<label class="lbl">العنوان بالتفصيل</label>' +
          '<input name="address_text" type="text" placeholder="الحي، الشارع، رقم العمارة، الدور">' +
          '<p class="hint">العنوان ورقم تليفونك بيظهروا للفني بعد ما تختار عرضه بس.</p>' +
        '</div>' +
        '<div class="card">' +
          '<label class="lbl">صور (اختياري، لحد 4 صور)</label>' +
          '<input type="file" id="photos" accept="image/*" multiple class="hidden-file">' +
          '<label class="filebtn" for="photos" id="filebtn">اختار صور من الموبايل</label>' +
          '<div class="thumbs" id="preview"></div>' +
        '</div>' +
        '<button class="btn full" type="submit" id="sendbtn">ابعت الطلب للمراجعة</button>' +
        '<p class="hint center">طلبك بيتراجع من الإدارة قبل ما ينشر للفنيين.</p>' +
      '</form>',
  }));

  const zoneSel = $('#zone'), areaSel = $('#area'), tradeWrap = $('#trades');
  let pickedTrade = null;
  let availability = {};

  async function fillAreas() {
    const areas = S.areas.filter((a) => a.zone_id === zoneSel.value && a.is_active);
    areaSel.innerHTML = areas.map((a) => '<option value="' + a.id + '">' + esc(a.name_ar) + '</option>').join('');
    await fillTrades();
  }
  async function fillTrades() {
    const areaId = areaSel.value;
    const rows = await api('area_trade_availability?select=trade_id,technician_count,is_available&area_id=eq.' + areaId);
    availability = {};
    rows.forEach((r) => { availability[r.trade_id] = r.technician_count; });
    const trades = S.trades.filter((t) => t.is_active);
    tradeWrap.innerHTML = trades.map((t) => {
      const n = availability[t.id] || 0;
      return '<button type="button" class="chip' + (pickedTrade === t.id ? ' on' : '') + (n ? '' : ' locked') + '" data-trade="' + t.id + '">' +
        esc(t.name_ar) + (n ? '' : ' <span class="lock">قريبًا</span>') + '</button>';
    }).join('');
    if (pickedTrade && !availability[pickedTrade]) pickedTrade = null;
    $('#tradenote').textContent = Object.keys(availability).some((k) => availability[k] > 0)
      ? 'المهن اللي عليها "قريبًا" لسه مفيش فيها فنيين معتمدين في المنطقة دي.'
      : 'لسه مفيش فنيين معتمدين في المنطقة دي. هنفتحها أول ما ينضموا.';
    tradeWrap.querySelectorAll('.chip').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.trade;
        if (!availability[id]) { toast('لسه مفيش فنيين في المهنة دي في المنطقة', 'bad'); return; }
        pickedTrade = id;
        fillTrades();
      };
    });
  }
  zoneSel.onchange = fillAreas;
  areaSel.onchange = fillTrades;
  await fillAreas();

  const photosInput = $('#photos');
  photosInput.onchange = () => {
    const files = Array.from(photosInput.files || []).slice(0, 4);
    $('#preview').innerHTML = files.map((f) => '<span class="thumb">' + esc(f.name.slice(0, 12)) + '</span>').join('');
    const fb = $('#filebtn');
    if (fb) fb.textContent = files.length ? files.length + ' صور مختارة' : 'اختار صور من الموبايل';
  };

  $('#reqform').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const desc = String(fd.get('description') || '').trim();
    if (!pickedTrade) { toast('اختار المهنة', 'bad'); return; }
    if (title.length < 5) { toast('اكتب عنوان واضح للمشكلة', 'bad'); return; }
    if (desc.length < 10) { toast('اكتب تفاصيل أكتر', 'bad'); return; }
    const btn = $('#sendbtn');
    btn.disabled = true; btn.textContent = 'بيبعت...';
    try {
      const body = {
        customer_id: getUserId(),
        zone_id: zoneSel.value,
        area_id: areaSel.value,
        trade_id: pickedTrade,
        title, description: desc,
        address_text: String(fd.get('address_text') || '').trim() || null,
      };
      const created = await api('requests', { method: 'POST', body, prefer: 'return=representation' });
      const req = created[0];
      const files = Array.from(photosInput.files || []).slice(0, 4);
      let i = 0;
      for (const f of files) {
        const path = await uploadPhoto(f, req.id, i);
        i++;
        await api('request_images', { method: 'POST', body: { request_id: req.id, storage_path: path, position: i } });
      }
      paint(shell({
        role: 'customer', active: '#/c/home', title: 'تم',
        content: '<div class="done">' +
          '<div class="doneico">✓</div>' +
          '<h2>طلبك وصل</h2>' +
          '<p>طلبك مستني مراجعة الإدارة، وبعد ما يتنشر هيوصلك عروض من الفنيين في منطقتك.</p>' +
          '<a class="btn full" href="#/c/home">تمام</a>' +
        '</div>',
      }));
    } catch (err) {
      toast(err.message || 'تعذر إرسال الطلب', 'bad');
      btn.disabled = false; btn.textContent = 'ابعت الطلب للمراجعة';
    }
  };
}

export async function requestDetail(id) {
  const rows = await api('requests?select=*,trade:trades(name_ar),area:areas!requests_area_id_fkey(name_ar),zone:zones(name_ar)&id=eq.' + id);
  if (!rows.length) { paint(shell({ role: 'customer', active: '#/c/home', title: 'طلب', back: '#/c/home', content: errBox({ message: 'الطلب مش موجود' }) })); return; }
  const r = rows[0];
  const [imgs, offers] = await Promise.all([
    api('request_images?select=*&request_id=eq.' + id + '&order=position'),
    api('offers?select=*&request_id=eq.' + id + '&order=price.asc'),
  ]);
  const st = reqStatus(r.status);

  let assigned = null;
  if (r.selected_offer_id) {
    const o = offers.find((x) => x.id === r.selected_offer_id);
    if (o) {
      const p = await api('profiles?select=id,full_name,phone&id=eq.' + o.technician_id);
      assigned = { offer: o, tech: p[0] || null };
    }
  }

  const canAccept = r.status === 'approved';
  const offerCards = offers.map((o) => {
    const ol = o.status === 'accepted' ? ['مقبول', 'ok'] : o.status === 'pending' ? ['مستني ردك', 'warn'] : o.status === 'rejected' ? ['اترفض', 'muted'] : ['مسحوب', 'muted'];
    return '<div class="card offer">' +
      '<div class="row between"><strong class="price">' + money(o.price) + '</strong>' + badge(ol[0], ol[1]) + '</div>' +
      '<p class="meta">' + (o.duration_days ? 'المدة: ' + o.duration_days + ' يوم' : 'المدة: مش محددة') + '</p>' +
      (o.note ? '<p class="note">' + esc(o.note) + '</p>' : '') +
      (canAccept && o.status === 'pending'
        ? '<button class="btn full accept" data-offer="' + o.id + '">اختار العرض ده</button>'
        : '') +
    '</div>';
  }).join('');

  paint(shell({
    role: 'customer', active: '#/c/home', title: 'تفاصيل الطلب', back: '#/c/home',
    content:
      '<div class="card">' +
        '<div class="row between"><h2 class="cardtitle">' + esc(r.title) + '</h2>' + badge(st[0], st[1]) + '</div>' +
        '<p class="meta">' + esc(r.trade.name_ar) + ' · ' + esc(r.area.name_ar) + '</p>' +
        '<p class="body">' + esc(r.description) + '</p>' +
        (r.address_text ? '<p class="meta dim">العنوان: ' + esc(r.address_text) + '</p>' : '') +
        '<p class="meta dim">' + dt(r.created_at) + '</p>' +
        (imgs.length ? '<div class="thumbs">' + imgs.map((im) => '<img class="thumb-img" data-path="' + esc(im.storage_path) + '" alt="">').join('') + '</div>' : '') +
        (r.status === 'pending_approval' ? '<p class="hint">طلبك مستني مراجعة الإدارة.</p>' : '') +
        (r.status === 'rejected' ? '<p class="err">الطلب اترفض' + (r.admin_note ? ': ' + esc(r.admin_note) : '') + '</p>' : '') +
      '</div>' +
      (assigned
        ? '<div class="card assigned">' +
            '<h3 class="secttl">الفني اللي هيعمل الشغل</h3>' +
            '<p class="row between"><strong>' + esc((assigned.tech && assigned.tech.full_name) || 'فني') + '</strong>' + badge('مقبول', 'ok') + '</p>' +
            '<p class="meta">السعر المتفق عليه: ' + money(assigned.offer.price) + '</p>' +
            (assigned.tech && assigned.tech.phone ? '<a class="btn ghost full" href="tel:' + esc(prettyPhone(assigned.tech.phone)) + '" dir="ltr">' + esc(prettyPhone(assigned.tech.phone)) + '</a>' : '') +
          '</div>'
        : '<h3 class="secttl">العروض (' + offers.filter((o) => o.status === 'pending').length + ')</h3>' +
          (offers.length ? offerCards : '<p class="muted center pad">لسه مفيش عروض. أول ما فني يبعت عرض هيظهر هنا.</p>')),
  }));

  $$('img[data-path]').forEach(async (img) => {
    const u = await photoUrl(img.dataset.path);
    if (u) img.src = u;
  });

  $$('button[data-offer]').forEach((b) => {
    b.onclick = async () => {
      const ok = await confirmBox('تأكيد اختيار العرض', 'لو اخترت العرض ده، بيتقفل الطلب على الفني ده، وهيتخصم من رصيده عمولة التطبيق. متأكد؟', 'أيوه اختار');
      if (!ok) return;
      b.disabled = true;
      try {
        await api('offers?id=eq.' + b.dataset.offer, { method: 'PATCH', body: { status: 'accepted' } });
        toast('تم اختيار الفني', 'ok');
        requestDetail(id);
      } catch (e) {
        toast(e.message || 'تعذر اختيار العرض', 'bad');
        b.disabled = false;
      }
    };
  });
}

export async function account() {
  paint(shell({
    role: 'customer', active: '#/c/account', title: 'حسابي',
    content:
      '<div class="card">' +
        '<h3 class="cardtitle">' + esc(S.profile.full_name || 'بدون اسم') + '</h3>' +
        '<p class="meta" dir="ltr">' + esc(prettyPhone(S.profile.phone)) + '</p>' +
      '</div>' +
      '<div class="card">' +
        '<label class="lbl">تغيير الباسورد</label>' +
        '<input id="newpass" type="password" placeholder="الباسورد الجديد" dir="ltr">' +
        '<button class="btn ghost full" id="chpass">حفظ الباسورد</button>' +
      '</div>' +
      '<button class="btn ghost full" id="out">خروج</button>',
  }));
  $('#chpass').onclick = async () => {
    const v = $('#newpass').value;
    if (v.length < 8) { toast('الباسورد 8 حروف على الأقل', 'bad'); return; }
    try { await changePassword(v); toast('اتغير', 'ok'); $('#newpass').value = ''; }
    catch (e) { toast(e.message, 'bad'); }
  };
  $('#out').onclick = () => logout();
}
