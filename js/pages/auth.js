/* Единая страница входа и регистрации */
(function () {
  'use strict';
  var PF = window.PF;

  var DEMO = {
    demo: { email: 'demo@powerfit.kg', password: 'Demo2026!' },
    admin: { email: 'admin@powerfit.kg', password: 'Admin2026!' }
  };

  /* Редирект только на внутренние страницы сайта (защита от open redirect) */
  function safeNext() {
    var raw = new URLSearchParams(location.search).get('next') || '';
    return /^[a-z0-9_-]+\.html(\?[\w=&%.-]*)?(#[\w-]*)?$/i.test(raw) ? raw : '';
  }

  function go(user) {
    var next = safeNext();
    var target = user.role === 'ADMIN' ? 'admin.html' : (next || 'account.html');
    setTimeout(function () { location.replace(target); }, 500);
  }

  function selectTab(name) {
    var isLogin = name === 'login';
    var tabL = document.getElementById('tab-login'), tabR = document.getElementById('tab-register');
    tabL.setAttribute('aria-selected', String(isLogin));
    tabR.setAttribute('aria-selected', String(!isLogin));
    tabL.tabIndex = isLogin ? 0 : -1;
    tabR.tabIndex = isLogin ? -1 : 0;
    document.getElementById('panel-login').hidden = !isLogin;
    document.getElementById('panel-register').hidden = isLogin;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var current = PF.auth.current();
    if (current) {
      PF.ui.toast('Вы уже вошли как ' + current.name + '.', 'info');
      go(current);
      return;
    }

    var loginForm = document.getElementById('panel-login');
    var regForm = document.getElementById('panel-register');

    document.getElementById('tab-login').addEventListener('click', function () { selectTab('login'); });
    document.getElementById('tab-register').addEventListener('click', function () { selectTab('register'); });
    document.querySelector('.tabs').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var toRegister = document.getElementById('tab-login').getAttribute('aria-selected') === 'true';
        selectTab(toRegister ? 'register' : 'login');
        (toRegister ? document.getElementById('tab-register') : document.getElementById('tab-login')).focus();
      }
    });

    document.getElementById('demo-box').addEventListener('click', function (e) {
      var b = e.target.closest('[data-demo]');
      if (!b) return;
      var d = DEMO[b.dataset.demo];
      selectTab('login');
      loginForm.email.value = d.email;
      loginForm.password.value = d.password;
      PF.ui.clearErrors(loginForm);
    });

    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(loginForm);
      var ok = PF.ui.validate(loginForm, {
        email: { required: 'Введите e-mail', pattern: PF.validators.email, patternMsg: 'Проверьте формат e-mail' },
        password: { required: 'Введите пароль' }
      });
      if (!ok) return;
      var btn = loginForm.querySelector('button[type="submit"]');
      PF.ui.busy(btn, true, 'Входим…');
      setTimeout(function () {
        try {
          var user = PF.auth.login(loginForm.email.value, loginForm.password.value);
          PF.ui.toast(user.role === 'ADMIN' ? 'Добро пожаловать в Admin Dashboard.' : 'Добро пожаловать, ' + user.name + '!', 'success');
          go(user);
        } catch (err) {
          PF.ui.busy(btn, false);
          PF.ui.toast(err.message, 'error');
        }
      }, 300);
    });

    regForm.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(regForm);
      var ok = PF.ui.validate(regForm, {
        name: { required: 'Введите имя', min: 2, max: 60, minMsg: 'Имя должно быть не короче 2 символов' },
        email: { required: 'Введите e-mail', pattern: PF.validators.email, patternMsg: 'Проверьте формат e-mail' },
        phone: { required: 'Введите телефон', test: function (v) { return PF.validators.phone.test(v); }, testMsg: 'Формат: +996 555 123 456' },
        password: { required: 'Придумайте пароль', pattern: PF.validators.password, patternMsg: 'Минимум 8 символов, буквы и цифры' },
        password2: { required: 'Повторите пароль', test: function (v, f) { return v === f.password.value; }, testMsg: 'Пароли не совпадают' },
        consent: { required: 'Нужно согласие на обработку данных' }
      });
      if (!ok) return;
      var btn = regForm.querySelector('button[type="submit"]');
      PF.ui.busy(btn, true, 'Создаём аккаунт…');
      setTimeout(function () {
        try {
          var user = PF.auth.register({
            name: regForm.elements.name.value,
            email: regForm.email.value,
            phone: regForm.phone.value,
            password: regForm.password.value
          });
          PF.ui.toast('Аккаунт создан. Добро пожаловать в PowerFit!', 'success');
          go(user);
        } catch (err) {
          PF.ui.busy(btn, false);
          PF.ui.toast(err.message, 'error');
        }
      }, 300);
    });

    if (new URLSearchParams(location.search).get('next')) {
      PF.ui.toast('Войдите, чтобы продолжить.', 'info');
    }
  });
})();
