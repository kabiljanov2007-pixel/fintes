/* ==========================================================================
   PowerFit — аутентификация, роли и защита страниц.
   Роли: USER, ADMIN. ADMIN нельзя назначить при регистрации.
   ========================================================================== */
(function () {
  'use strict';

  var PF = (window.PF = window.PF || {});
  var store = PF.store;

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  PF.validators = {
    email: EMAIL_RE,
    phone: /^\+996\s?\d{3}\s?\d{3}\s?\d{3}$/,
    password: /^(?=.*[A-Za-zА-Яа-я])(?=.*\d).{8,}$/
  };

  /* +996555123456 / +996 555 123 456 -> "+996 555 123 456" */
  PF.normalizePhone = function (value) {
    var d = String(value).replace(/\D/g, '');
    if (d.length !== 12) return String(value).trim();
    return '+' + d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6, 9) + ' ' + d.slice(9, 12);
  };

  function stripSecrets(u) {
    if (!u) return null;
    var copy = Object.assign({}, u);
    delete copy.passwordHash;
    delete copy.salt;
    return copy;
  }

  function notifyChange() {
    document.dispatchEvent(new CustomEvent('pf:auth'));
  }

  PF.auth = {
    /* Текущий пользователь (без служебных полей) или null */
    current: function () {
      var id = store.getSessionId();
      if (!id) return null;
      var u = store.get('users', id);
      if (!u || u.blocked) {
        store.setSessionId(null);
        return null;
      }
      return stripSecrets(u);
    },
    isAdmin: function () {
      var u = PF.auth.current();
      return !!u && u.role === 'ADMIN';
    },

    /* Регистрация. Роль всегда USER; попытка передать ADMIN отклоняется. */
    register: function (data) {
      if (data.role && data.role !== 'USER') {
        throw new Error('Роль ADMIN нельзя назначить при регистрации.');
      }
      var email = String(data.email || '').trim().toLowerCase();
      if (store.list('users').some(function (u) { return u.email === email; })) {
        throw new Error('Пользователь с таким e-mail уже зарегистрирован.');
      }
      var salt = PF.randomSalt();
      var user = store.save('users', {
        name: String(data.name || '').trim(),
        email: email,
        phone: PF.normalizePhone(data.phone),
        role: 'USER',
        blocked: false,
        salt: salt,
        passwordHash: PF.hash(data.password, salt),
        progress: []
      });
      if (!user) throw new Error('Не удалось сохранить данные. Попробуйте ещё раз.');
      store.setSessionId(user.id);
      notifyChange();
      return stripSecrets(user);
    },

    login: function (email, password) {
      var mail = String(email || '').trim().toLowerCase();
      var u = store.list('users').find(function (x) { return x.email === mail; });
      /* Одинаковое сообщение для неверного e-mail и пароля — не раскрываем, что аккаунт существует */
      if (!u || PF.hash(password, u.salt) !== u.passwordHash) {
        throw new Error('Неверный e-mail или пароль.');
      }
      if (u.blocked) throw new Error('Аккаунт заблокирован. Свяжитесь с администрацией клуба.');
      store.setSessionId(u.id);
      notifyChange();
      return stripSecrets(u);
    },

    logout: function () {
      store.setSessionId(null);
      notifyChange();
    },

    changePassword: function (userId, current, next) {
      var u = store.get('users', userId);
      if (!u || PF.hash(current, u.salt) !== u.passwordHash) throw new Error('Текущий пароль указан неверно.');
      var salt = PF.randomSalt();
      store.save('users', { id: userId, salt: salt, passwordHash: PF.hash(next, salt) });
    },

    /* Redirect для гостя на страницу входа; возвращает пользователя или null */
    requireAuth: function () {
      var u = PF.auth.current();
      if (!u) {
        PF.auth.redirectToLogin();
        return null;
      }
      return u;
    },
    requireAdmin: function () {
      var u = PF.auth.current();
      if (!u) {
        PF.auth.redirectToLogin('admin.html');
        return null;
      }
      if (u.role !== 'ADMIN') {
        if (PF.ui) PF.ui.toast('Раздел доступен только администраторам.', 'error');
        setTimeout(function () { location.replace('account.html'); }, 600);
        return null;
      }
      return u;
    },
    redirectToLogin: function (next) {
      var target = next || (location.pathname.split('/').pop() || 'index.html') + location.search;
      location.replace('auth.html?next=' + encodeURIComponent(target));
    },
    /* Куда вести после входа: администратора — в Admin Dashboard, клиента — в кабинет */
    homeFor: function (user) {
      return user && user.role === 'ADMIN' ? 'admin.html' : 'account.html';
    }
  };

  PF.notifyAuthChange = notifyChange;
})();
