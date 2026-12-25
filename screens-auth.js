import { signIn, signUp, normPhone } from './api.js';
import { esc, mark, toast } from './ui.js';

let role = 'customer';
let mode = 'login';

export function authScreen() {
  const app = document.getElementById('app');
  app.innerHTML = '' +
  '<div class="authwrap">' +
    '<div class="authhero">' +
      '<div class="brandbig">' + mark() + '<span class="wm">دوّن</span></div>' +
      '<h1>الصنايعية</h1>' +
      '<p>اطلب صنايعي في منطقتك، والفني هو اللي بيحدد سعره.</p>' +
    '</div>' +
    '<div class="card authcard">' +
      '<div class="seg">' +
        '<button data-role="customer" class="' + (role === 'customer' ? 'on' : '') + '">عميل</button>' +
        '<button data-role="technician" class="' + (role === 'technician' ? 'on' : '') + '">فني</button>' +
      '</div>' +
      '<form id="authform" autocomplete="on">' +
        (mode === 'signup'
          ? '<label class="lbl">الاسم</label><input name="full_name" type="text" placeholder="اسمك" autocomplete="name">'
          : '') +
        '<label class="lbl">رقم الموبايل</label>' +
        '<input name="phone" type="tel" inputmode="tel" placeholder="01xxxxxxxxx" autocomplete="username" dir="ltr">' +
        '<label class="lbl">الباسورد</label>' +
        '<input name="password" type="password" placeholder="8 حروف على الأقل" autocomplete="' + (mode === 'signup' ? 'new-password' : 'current-password') + '" dir="ltr">' +
        '<button class="btn full" type="submit" id="authbtn">' +
          (mode === 'signup' ? 'اعمل حساب' : 'دخول') +
        '</button>' +
      '</form>' +
      '<div class="authswitch">' +
        (mode === 'signup'
          ? 'عندك حساب؟ <button type="button" data-mode="login">سجّل دخول</button>'
          : 'أول مرة؟ <button type="button" data-mode="signup">اعمل حساب جديد</button>') +
      '</div>' +
      '<p class="authnote">بندخل برقم الموبايل والباسورد. كود التحقق على واتساب هييجي في تحديث بعدين.</p>' +
    '</div>' +
    '<p class="authfoot">دوّن — تطبيق الصنايعية</p>' +
  '</div>';

  app.querySelectorAll('.seg button').forEach((b) => {
    b.onclick = () => { role = b.dataset.role; authScreen(); };
  });
  app.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => { mode = b.dataset.mode; authScreen(); };
  });

  const form = app.querySelector('#authform');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = app.querySelector('#authbtn');
    const fd = new FormData(form);
    const phone = String(fd.get('phone') || '').trim();
    const password = String(fd.get('password') || '');
    const fullName = String(fd.get('full_name') || '').trim();

    if (normPhone(phone).replace(/\D/g, '').length < 11) { toast('اكتب رقم موبايل صح', 'bad'); return; }
    if (password.length < 8) { toast('الباسورد 8 حروف على الأقل', 'bad'); return; }
    if (mode === 'signup' && !fullName) { toast('اكتب اسمك', 'bad'); return; }

    btn.disabled = true;
    btn.textContent = 'لحظة...';
    try {
      if (mode === 'signup') {
        await signUp({ phone, password, role, fullName });
      } else {
        await signIn({ phone, password });
      }
      location.hash = '#/boot';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      toast(err.message || 'حصلت مشكلة', 'bad');
      btn.disabled = false;
      btn.textContent = mode === 'signup' ? 'اعمل حساب' : 'دخول';
    }
  };
}
