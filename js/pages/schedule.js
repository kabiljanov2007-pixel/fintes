/* Расписание: фильтрация по дню, тренеру и типу; запись и отмена записи */
(function () {
  'use strict';
  var PF = window.PF;
  var state = { date: PF.ymd(new Date()), trainer: 'all', type: 'all', q: '', sessions: [], trainers: [] };
  var el = {};

  function dayChips() {
    var chips = '';
    for (var i = 0; i < 7; i++) {
      var d = PF.addDays(new Date(), i);
      var key = PF.ymd(d);
      var dayInfo = PF.DAYS.find(function (x) { return x.js === d.getDay(); });
      var label = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : dayInfo.label;
      var dd = String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0');
      chips += '<button type="button" class="chip" data-date="' + key + '" aria-pressed="' + (key === state.date) + '">' +
        PF.esc(label) + '<small>' + dd + '</small></button>';
    }
    el.chips.innerHTML = chips;
  }

  function myBooking(user, sessionId) {
    if (!user) return null;
    return PF.store.list('bookings').find(function (b) {
      return b.userId === user.id && b.sessionId === sessionId && b.date === state.date && b.status === 'booked';
    }) || null;
  }

  function render() {
    var user = PF.auth.current();
    var dayKey = PF.dayKeyOf(PF.parseYmd(state.date));
    var q = state.q.trim().toLowerCase();
    var list = state.sessions.filter(function (s) {
      if (!s.active || s.day !== dayKey) return false;
      if (state.trainer !== 'all' && s.trainerId !== state.trainer) return false;
      if (state.type !== 'all' && s.type !== state.type) return false;
      if (q && s.title.toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return a.time.localeCompare(b.time); });

    el.count.textContent = 'Занятий найдено: ' + list.length + ' · ' + PF.DAYS.find(function (x) { return x.key === dayKey; }).full +
      ', ' + PF.fmt.date(state.date);

    if (!list.length) {
      el.list.innerHTML = PF.ui.empty('На выбранный день занятий по фильтрам нет. Попробуйте другой день или сбросьте фильтры.');
      return;
    }

    el.list.innerHTML = list.map(function (s, i) {
      var trainer = state.trainers.find(function (t) { return t.id === s.trainerId; });
      var taken = PF.services.seatsTaken(s.id, state.date);
      var free = Math.max(s.capacity - taken, 0);
      var seatsClass = free === 0 ? 'is-full' : free <= 3 ? 'is-low' : '';
      var seatsText = free === 0 ? 'Мест нет' : 'Свободно мест: ' + free + ' из ' + s.capacity;
      var mine = myBooking(user, s.id);
      var action;
      if (mine) action = '<button class="btn btn-ghost btn-sm" type="button" data-cancel="' + PF.esc(mine.id) + '">Отменить запись</button>';
      else if (free === 0) action = '<button class="btn btn-ghost btn-sm" type="button" disabled>Нет мест</button>';
      else action = '<button class="btn btn-primary btn-sm" type="button" data-book="' + PF.esc(s.id) + '">Записаться</button>';
      return '<article class="card session" data-reveal style="--delay:' + Math.min(i * 60, 300) + 'ms">' +
        '<div class="session-time num">' + PF.esc(s.time) + '<small>' + s.durationMin + ' мин</small></div>' +
        '<div>' +
          '<h3>' + PF.esc(s.title) + '</h3>' +
          '<div class="session-meta">' +
            '<span class="tag ' + (s.type === 'personal' ? 'tag-warn' : s.type === 'gym' ? 'tag-muted' : '') + '">' + PF.esc(PF.TYPES[s.type]) + '</span>' +
            '<span>' + PF.esc(trainer ? trainer.name : 'Тренер уточняется') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="session-side">' +
          '<p class="seats ' + seatsClass + '">' + seatsText + '</p>' +
          action +
        '</div>' +
      '</article>';
    }).join('');
    PF.ui.observeReveal(el.list);
  }

  function book(sessionId) {
    var user = PF.auth.current();
    if (!user) {
      PF.ui.toast('Войдите в аккаунт, чтобы записаться на занятие.', 'info');
      setTimeout(function () { location.href = 'auth.html?next=' + encodeURIComponent('schedule.html'); }, 700);
      return;
    }
    var s = state.sessions.find(function (x) { return x.id === sessionId; });
    if (!s) return;
    PF.ui.confirm('Записаться на «' + s.title + '», ' + PF.fmt.date(state.date) + ' в ' + s.time + '?', { okText: 'Записаться' })
      .then(function (ok) {
        if (!ok) return;
        try {
          PF.services.bookSession(user, sessionId, state.date);
          PF.ui.toast('Вы записаны. Напоминание — в уведомлениях аккаунта.', 'success');
          render();
        } catch (e) {
          PF.ui.toast(e.message, 'error');
        }
      });
  }

  function cancel(bookingId) {
    var user = PF.auth.current();
    PF.ui.confirm('Отменить запись на занятие?', { okText: 'Отменить запись', danger: true }).then(function (ok) {
      if (!ok || !user) return;
      try {
        PF.services.cancelBooking(user, bookingId);
        PF.ui.toast('Запись отменена.', 'info');
        render();
      } catch (e) {
        PF.ui.toast(e.message, 'error');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    el = {
      chips: document.getElementById('day-chips'),
      trainer: document.getElementById('f-trainer'),
      type: document.getElementById('f-type'),
      search: document.getElementById('f-search'),
      list: document.getElementById('sched-list'),
      count: document.getElementById('sched-count')
    };
    PF.ui.skeleton(el.list, 4);
    dayChips();

    Promise.all([PF.api.list('sessions'), PF.api.list('trainers')]).then(function (res) {
      state.sessions = res[0];
      state.trainers = res[1];
      el.trainer.insertAdjacentHTML('beforeend', state.trainers.map(function (t) {
        return '<option value="' + PF.esc(t.id) + '">' + PF.esc(t.name) + '</option>';
      }).join(''));
      PF.ui.done(el.list);
      render();
    });

    el.chips.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-date]');
      if (!chip) return;
      state.date = chip.dataset.date;
      dayChips();
      render();
    });
    el.trainer.addEventListener('change', function () { state.trainer = el.trainer.value; render(); });
    el.type.addEventListener('change', function () { state.type = el.type.value; render(); });
    el.search.addEventListener('input', function () { state.q = el.search.value; render(); });
    el.list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-book]');
      var c = e.target.closest('[data-cancel]');
      if (b) book(b.getAttribute('data-book'));
      if (c) cancel(c.getAttribute('data-cancel'));
    });
    document.addEventListener('pf:auth', render);
  });
})();
