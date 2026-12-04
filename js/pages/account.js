/* Личный кабинет клиента: профиль, абонементы, записи, прогресс, уведомления */
(function () {
  'use strict';
  var PF = window.PF;
  var user = null;

  function me() { return PF.store.get('users', user.id) || user; }

  function daysLeft(endDate) {
    var diff = PF.parseYmd(endDate) - PF.parseYmd(PF.services.today());
    return Math.round(diff / 86400000);
  }

  function renderStats(sub, progress, visits) {
    var first = progress.length ? progress[0].weight : null;
    var last = progress.length ? progress[progress.length - 1].weight : null;
    var delta = first !== null && last !== null ? (last - first) : null;
    var cards = [
      { label: 'Абонемент', value: sub ? sub.planName : 'Нет активного', small: sub ? 'до ' + PF.fmt.date(sub.endDate) : 'Выберите тариф' },
      { label: 'Осталось дней', value: sub ? String(Math.max(daysLeft(sub.endDate) + 1, 0)) : '—', small: 'до окончания абонемента' },
      { label: 'Посещений', value: String(visits), small: 'за всё время' },
      { label: 'Изменение веса', value: delta === null ? '—' : (delta > 0 ? '+' : '') + delta.toFixed(1) + ' кг', small: last !== null ? 'текущий вес ' + last.toFixed(1) + ' кг' : 'добавьте первый замер' }
    ];
    document.getElementById('acc-stats').innerHTML = cards.map(function (c, i) {
      return '<div class="card stat-card" data-reveal style="--delay:' + i * 80 + 'ms"><span>' + PF.esc(c.label) + '</span><strong class="num">' + PF.esc(c.value) + '</strong><p class="muted" style="margin:6px 0 0;font-size:.88rem">' + PF.esc(c.small) + '</p></div>';
    }).join('');
    PF.ui.done(document.getElementById('acc-stats'));
    PF.ui.observeReveal(document.getElementById('acc-stats'));
  }

  function renderSubscription(sub) {
    var box = document.getElementById('sub-box');
    var history = PF.services.userPurchases(user.id).slice(0, 5);
    var active = sub
      ? '<div class="row" style="margin-bottom:10px"><span class="tag tag-ok">Активен</span><span class="muted">до ' + PF.fmt.date(sub.endDate) + '</span></div>' +
        '<h3 style="margin:6px 0 4px">' + PF.esc(sub.planName) + '</h3>' +
        '<p class="muted" style="margin:0">' + (sub.visitsLeft == null ? 'Безлимитные посещения' : 'Осталось посещений: ' + sub.visitsLeft) + '</p>'
      : '<p class="muted">Активного абонемента нет. Записаться на занятия можно после оформления.</p>';
    var hist = history.length
      ? '<ul class="timeline" style="margin-top:14px">' + history.map(function (p) {
          return '<li><span>' + PF.esc(p.planName) + '<br><span class="muted">' + PF.fmt.dateTime(p.createdAt) + '</span></span><strong class="num">' + PF.esc(PF.fmt.money(p.price)) + '</strong></li>';
        }).join('') + '</ul>'
      : '';
    box.innerHTML = active + (hist ? '<p class="sec-title" style="margin:18px 0 0;font-size:.95rem">История покупок</p>' + hist : '');
  }

  function renderProgress(progress) {
    var box = document.getElementById('progress-box');
    if (!progress.length) {
      box.innerHTML = '<p class="muted">Замеров пока нет. Добавьте первый — и здесь появится динамика веса.</p>';
      return;
    }
    var last = progress.slice(-8);
    var weights = last.map(function (p) { return p.weight; });
    var min = Math.min.apply(null, weights) - 2, max = Math.max.apply(null, weights) + 1;
    var range = Math.max(max - min, 1);
    box.innerHTML = '<div class="spark" role="img" aria-label="График веса по замерам">' + last.map(function (p) {
      var h = ((p.weight - min) / range) * 100;
      return '<div style="height:' + Math.max(h, 8).toFixed(0) + '%"><span>' + p.weight.toFixed(1) + '</span></div>';
    }).join('') + '</div>' +
    '<div class="spark-labels">' + last.map(function (p) {
      return '<span>' + PF.fmt.date(p.date).slice(0, 6) + '</span>';
    }).join('') + '</div>';
  }

  function renderBookings() {
    var box = document.getElementById('bookings-box');
    var sessions = PF.store.list('sessions');
    var mine = PF.store.list('bookings').filter(function (b) { return b.userId === user.id; });
    var today = PF.services.today();
    var upcoming = mine.filter(function (b) { return b.status === 'booked' && b.date >= today; })
      .sort(function (a, b) { return a.date.localeCompare(b.date); });
    var past = mine.filter(function (b) { return !(b.status === 'booked' && b.date >= today); })
      .sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 8);

    function row(b, withCancel) {
      var s = sessions.find(function (x) { return x.id === b.sessionId; });
      var statusTag = b.status === 'done' ? '<span class="tag tag-ok">Посещено</span>'
        : b.status === 'cancelled' ? '<span class="tag tag-danger">Отменено</span>'
        : '<span class="tag">Записан</span>';
      return '<li><span><strong>' + PF.esc(s ? s.title : 'Занятие') + '</strong><br><span class="muted">' +
        PF.fmt.date(b.date) + (s ? ' · ' + PF.esc(s.time) : '') + '</span></span>' +
        '<span class="row">' + statusTag +
        (withCancel ? '<button class="btn btn-ghost btn-sm" type="button" data-cancel="' + PF.esc(b.id) + '">Отменить</button>' : '') +
        '</span></li>';
    }
    box.innerHTML =
      '<p class="sec-title" style="font-size:.95rem;margin-bottom:6px">Предстоящие</p>' +
      (upcoming.length ? '<ul class="timeline">' + upcoming.map(function (b) { return row(b, true); }).join('') + '</ul>'
        : '<p class="muted">Нет предстоящих записей.</p>') +
      '<p class="sec-title" style="font-size:.95rem;margin:20px 0 6px">История</p>' +
      (past.length ? '<ul class="timeline">' + past.map(function (b) { return row(b, false); }).join('') + '</ul>'
        : '<p class="muted">История пока пуста.</p>');
  }

  function renderNotifications() {
    var list = PF.services.userNotifications(user.id).slice(0, 10);
    document.getElementById('notif-box').innerHTML = list.length
      ? '<ul class="timeline">' + list.map(function (n) {
          return '<li><span' + (n.read ? '' : ' style="color:#fff"') + '>' + PF.esc(n.text) + '<br><span class="muted">' + PF.fmt.dateTime(n.createdAt) + '</span></span></li>';
        }).join('') + '</ul>'
      : '<p class="muted">Уведомлений пока нет.</p>';
  }

  function renderProfile() {
    var u = me();
    var f = document.getElementById('profile-form');
    f.elements.name.value = u.name;
    document.getElementById('p-email').value = u.email;
    f.elements.phone.value = u.phone || '';
  }

  function render() {
    user = PF.auth.current();
    if (!user) return;
    var u = me();
    document.getElementById('greet').textContent = 'Привет, ' + u.name.split(' ')[0] + '!';
    document.getElementById('sub').textContent = 'Здесь всё о вашем абонементе, тренировках и прогрессе.';
    var sub = PF.services.activeSubscription(u.id);
    var visits = PF.store.list('bookings').filter(function (b) { return b.userId === u.id && b.status === 'done'; }).length;
    var progress = (u.progress || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    renderStats(sub, progress, visits);
    renderSubscription(sub);
    renderProgress(progress);
    renderBookings();
    renderNotifications();
    renderProfile();
  }

  document.addEventListener('DOMContentLoaded', function () {
    user = PF.auth.requireAuth();
    if (!user) return;
    document.getElementById('acc-stats').setAttribute('aria-busy', 'true');
    PF.ui.skeleton(document.getElementById('acc-stats'), 4);
    setTimeout(function () {
      document.getElementById('w-date').value = PF.services.today();
      document.getElementById('w-date').max = PF.services.today();
      render();
    }, 300);

    /* Профиль */
    var profile = document.getElementById('profile-form');
    profile.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(profile);
      var ok = PF.ui.validate(profile, {
        name: { required: 'Введите имя', min: 2, max: 60 },
        phone: { required: 'Введите телефон', test: function (v) { return PF.validators.phone.test(v); }, testMsg: 'Формат: +996 555 123 456' }
      });
      if (!ok) return;
      PF.store.save('users', { id: user.id, name: profile.elements.name.value.trim(), phone: PF.normalizePhone(profile.elements.phone.value) });
      PF.notifyAuthChange();
      PF.ui.toast('Профиль сохранён.', 'success');
      render();
    });

    /* Пароль */
    var pw = document.getElementById('password-form');
    pw.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(pw);
      var ok = PF.ui.validate(pw, {
        current: { required: 'Введите текущий пароль' },
        next: { required: 'Введите новый пароль', pattern: PF.validators.password, patternMsg: 'Минимум 8 символов, буквы и цифры' },
        repeat: { required: 'Повторите пароль', test: function (v, f) { return v === f.elements.next.value; }, testMsg: 'Пароли не совпадают' }
      });
      if (!ok) return;
      try {
        PF.auth.changePassword(user.id, pw.elements.current.value, pw.elements.next.value);
        pw.reset();
        PF.ui.toast('Пароль обновлён.', 'success');
      } catch (err) {
        PF.ui.toast(err.message, 'error');
      }
    });

    /* Замеры веса */
    var wf = document.getElementById('weight-form');
    wf.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(wf);
      var ok = PF.ui.validate(wf, {
        date: { required: 'Укажите дату', max: 10 },
        weight: { required: 'Укажите вес', test: function (v) { return Number(v) >= 30 && Number(v) <= 300; }, testMsg: 'Вес: от 30 до 300 кг' }
      });
      if (!ok) return;
      var u = me();
      var entry = { id: PF.uid('w'), date: wf.elements.date.value, weight: Number(wf.elements.weight.value) };
      var progress = (u.progress || []).concat(entry);
      PF.store.save('users', { id: u.id, progress: progress });
      wf.elements.weight.value = '';
      PF.ui.toast('Замер сохранён.', 'success');
      render();
    });

    /* Отмена записи */
    document.getElementById('bookings-box').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cancel]');
      if (!btn) return;
      var id = btn.getAttribute('data-cancel');
      PF.ui.confirm('Отменить запись на занятие?', { okText: 'Отменить запись', danger: true }).then(function (ok) {
        if (!ok) return;
        try {
          PF.services.cancelBooking(user, id);
          PF.ui.toast('Запись отменена.', 'info');
          render();
        } catch (err) {
          PF.ui.toast(err.message, 'error');
        }
      });
    });
  });
})();
