/* ==========================================================================
   PowerFit — общий каркас страниц: шапка, подвал, меню, колокольчик
   уведомлений, состояние входа. Вставляется в #site-header / #site-footer.
   ========================================================================== */
(function () {
  'use strict';

  var PF = (window.PF = window.PF || {});

  var NAV = [
    { href: 'index.html', label: 'Главная' },
    { href: 'workouts.html', label: 'Тренировки' },
    { href: 'schedule.html', label: 'Расписание' },
    { href: 'news.html', label: 'Новости' },
    { href: 'achievements.html', label: 'Достижения' },
    { href: 'calculators.html', label: 'Калькуляторы' },
    { href: 'contacts.html', label: 'Контакты' }
  ];

  var layout = {
    init: function () {
      var header = document.getElementById('site-header');
      var footer = document.getElementById('site-footer');
      if (header) layout.renderHeader(header);
      if (footer) layout.renderFooter(footer);
      if (!document.getElementById('toasts')) {
        var t = document.createElement('div');
        t.id = 'toasts';
        t.className = 'toasts';
        t.setAttribute('role', 'status');
        t.setAttribute('aria-live', 'polite');
        document.body.appendChild(t);
      }
      document.addEventListener('pf:auth', function () { layout.renderAuthArea(); });
      PF.ui.initMotion();
      layout.onScroll();
      window.addEventListener('scroll', layout.onScroll, { passive: true });
    },

    renderHeader: function (host) {
      var current = (location.pathname.split('/').pop() || 'index.html');
      var links = NAV.map(function (n) {
        var active = n.href === current ? ' aria-current="page"' : '';
        return '<li><a href="' + n.href + '"' + active + '>' + n.label + '</a></li>';
      }).join('');
      var brand = PF.store.getSettings().brand || 'PowerFit';
      host.innerHTML =
        '<a class="skip-link" href="#main">Перейти к содержанию</a>' +
        '<header class="site-header" id="site-top">' +
        '  <div class="container nav-wrap">' +
        '    <a class="brand" href="index.html" aria-label="' + PF.esc(brand) + ' — на главную">' +
        '      <span class="brand-mark" aria-hidden="true">PF</span>' +
        '      <span class="brand-name">POWER<span>FIT</span></span>' +
        '    </a>' +
        '    <button class="burger" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Открыть меню">' +
        '      <span></span><span></span><span></span>' +
        '    </button>' +
        '    <nav id="primary-nav" class="primary-nav" aria-label="Основная навигация">' +
        '      <ul class="nav-links">' + links + '</ul>' +
        '      <div class="nav-actions" id="nav-actions"></div>' +
        '    </nav>' +
        '  </div>' +
        '</header>' +
        '<div class="notif-panel" id="notif-panel" hidden></div>';

      var header = host.querySelector('.site-header');
      var burger = host.querySelector('.burger');
      burger.addEventListener('click', function () {
        var open = header.classList.toggle('is-open');
        burger.setAttribute('aria-expanded', String(open));
        burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
        document.body.classList.toggle('no-scroll', open);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && header.classList.contains('is-open')) burger.click();
      });
      host.addEventListener('click', function (e) {
        var bell = e.target.closest('#bell-btn');
        var logout = e.target.closest('[data-logout]');
        if (bell) layout.toggleNotifications();
        if (logout) {
          PF.auth.logout();
          PF.ui.toast('Вы вышли из аккаунта.', 'info');
          setTimeout(function () { location.href = 'index.html'; }, 400);
        }
        if (!e.target.closest('.notif-wrap') && !e.target.closest('#notif-panel')) {
          var panel = document.getElementById('notif-panel');
          if (panel) panel.hidden = true;
        }
      });
      layout.renderAuthArea();
    },

    renderAuthArea: function () {
      var box = document.getElementById('nav-actions');
      if (!box) return;
      var user = PF.auth.current();
      if (!user) {
        box.innerHTML = '<a class="btn btn-primary btn-sm" href="auth.html">Войти</a>';
        return;
      }
      var unread = PF.services.userNotifications(user.id).filter(function (n) { return !n.read; }).length;
      box.innerHTML =
        '<div class="notif-wrap">' +
        '  <button class="icon-btn bell" id="bell-btn" type="button" aria-label="Уведомления, непрочитанных: ' + unread + '" aria-expanded="false">' +
        '    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>' +
        (unread ? '<span class="badge-dot">' + unread + '</span>' : '') +
        '  </button>' +
        '</div>' +
        (PF.auth.isAdmin()
          ? '<a class="nav-user" href="admin.html">Админ-панель</a>'
          : '<a class="nav-user" href="account.html">Кабинет</a>') +
        '<button class="btn btn-ghost btn-sm" type="button" data-logout>Выйти</button>';
    },

    toggleNotifications: function () {
      var panel = document.getElementById('notif-panel');
      var user = PF.auth.current();
      var btn = document.getElementById('bell-btn');
      if (!panel || !user) return;
      var willOpen = panel.hidden;
      if (!willOpen) { panel.hidden = true; if (btn) btn.setAttribute('aria-expanded', 'false'); return; }
      var items = PF.services.userNotifications(user.id).slice(0, 8);
      panel.innerHTML = '<h3>Уведомления</h3>' + (items.length
        ? '<ul>' + items.map(function (n) {
            return '<li class="' + (n.read ? '' : 'is-unread') + '"><p>' + PF.esc(n.text) + '</p><time>' + PF.fmt.dateTime(n.createdAt) + '</time></li>';
          }).join('') + '</ul>'
        : '<p class="muted">Пока уведомлений нет.</p>');
      panel.hidden = false;
      if (btn) btn.setAttribute('aria-expanded', 'true');
      PF.services.markAllRead(user.id);
      setTimeout(layout.renderAuthArea, 0);
    },

    renderFooter: function (host) {
      var s = PF.store.getSettings();
      var year = new Date().getFullYear();
      host.innerHTML =
        '<footer class="site-footer">' +
        '  <div class="container footer-grid">' +
        '    <div>' +
        '      <a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">PF</span><span class="brand-name">POWER<span>FIT</span></span></a>' +
        '      <p class="muted">Премиальный фитнес-клуб в Бишкеке. Сила, дисциплина, результат.</p>' +
        '    </div>' +
        '    <div>' +
        '      <h3>Клуб</h3>' +
        '      <ul class="plain"><li><a href="workouts.html">Тренировки</a></li><li><a href="schedule.html">Расписание</a></li><li><a href="achievements.html">Достижения</a></li></ul>' +
        '    </div>' +
        '    <div>' +
        '      <h3>Контакты</h3>' +
        '      <ul class="plain">' +
        '        <li>' + PF.esc(s.address) + '</li>' +
        '        <li><a href="tel:' + PF.esc(s.phone.replace(/\s/g, '')) + '">' + PF.esc(s.phone) + '</a></li>' +
        '        <li><a href="https://wa.me/' + PF.esc(s.whatsapp.replace(/\D/g, '')) + '" rel="noopener">WhatsApp</a></li>' +
        '        <li>' + PF.esc(s.hours) + '</li>' +
        '      </ul>' +
        '    </div>' +
        '  </div>' +
        '  <div class="container footer-bottom"><span>© ' + year + ' ' + PF.esc(s.brand) + '. Все права защищены.</span><span><a href="auth.html">Вход для клиентов</a></span></div>' +
        '</footer>';
    },

    onScroll: function () {
      var h = document.getElementById('site-top');
      if (h) h.classList.toggle('is-scrolled', window.scrollY > 24);
    }
  };

  PF.layout = layout;
  document.addEventListener('DOMContentLoaded', layout.init);
})();
