/* ==========================================================================
   PowerFit — бизнес-логика: абонементы, бронирование, уведомления, статистика.
   UI не знает деталей хранения — только вызывает эти методы.
   ========================================================================== */
(function () {
  'use strict';

  var PF = (window.PF = window.PF || {});
  var store = PF.store;

  function todayStr() { return PF.ymd(new Date()); }

  PF.services = {
    today: todayStr,

    notify: function (userId, text) {
      store.save('notifications', { userId: userId, text: text, read: false });
    },

    userNotifications: function (userId) {
      return store.list('notifications')
        .filter(function (n) { return n.userId === userId; })
        .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    },

    markAllRead: function (userId) {
      store.list('notifications').forEach(function (n) {
        if (n.userId === userId && !n.read) store.save('notifications', { id: n.id, read: true });
      });
    },

    /* Активный абонемент: статус active и срок не истёк */
    activeSubscription: function (userId) {
      var today = todayStr();
      return store.list('purchases')
        .filter(function (p) { return p.userId === userId && p.status === 'active' && p.endDate >= today; })
        .sort(function (a, b) { return b.endDate.localeCompare(a.endDate); })[0] || null;
    },

    userPurchases: function (userId) {
      return store.list('purchases')
        .filter(function (p) { return p.userId === userId; })
        .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    },

    buyPlan: function (user, planId) {
      var plan = store.get('plans', planId);
      if (!plan || !plan.active) throw new Error('Этот абонемент сейчас недоступен.');
      if (!user) throw new Error('Войдите в аккаунт, чтобы оформить абонемент.');
      var start = PF.parseYmd(todayStr());
      var end = PF.addDays(start, plan.durationDays);
      var purchase = store.save('purchases', {
        userId: user.id,
        planId: plan.id,
        planName: plan.name,
        price: plan.price,
        visitsLeft: plan.visits,
        startDate: PF.ymd(start),
        endDate: PF.ymd(PF.addDays(end, -1)),
        status: 'active'
      });
      if (!purchase) throw new Error('Не удалось оформить абонемент.');
      PF.services.notify(user.id, 'Абонемент «' + plan.name + '» активирован до ' + PF.fmt.date(purchase.endDate) + '.');
      return purchase;
    },

    /* Количество занятых мест на конкретную дату */
    seatsTaken: function (sessionId, date) {
      return store.list('bookings').filter(function (b) {
        return b.sessionId === sessionId && b.date === date && b.status !== 'cancelled';
      }).length;
    },

    bookSession: function (user, sessionId, date) {
      if (!user) throw new Error('Войдите в аккаунт, чтобы записаться на тренировку.');
      var s = store.get('sessions', sessionId);
      if (!s || !s.active) throw new Error('Занятие не найдено или отключено.');
      var today = todayStr();
      if (date < today) throw new Error('Нельзя записаться на прошедшую дату.');
      if (date === today && s.time <= new Date().toTimeString().slice(0, 5)) {
        throw new Error('Это занятие уже началось или скоро начнётся.');
      }
      var dup = store.list('bookings').some(function (b) {
        return b.userId === user.id && b.sessionId === sessionId && b.date === date && b.status !== 'cancelled';
      });
      if (dup) throw new Error('Вы уже записаны на это занятие.');
      if (PF.services.seatsTaken(sessionId, date) >= s.capacity) throw new Error('Мест на это занятие больше нет.');
      var valid = store.list('purchases').filter(function (p) {
        return p.userId === user.id && p.status === 'active' && p.startDate <= date && p.endDate >= date;
      });
      if (!valid.length) {
        throw new Error(PF.services.activeSubscription(user.id)
          ? 'Абонемент не действует на эту дату. Продлите его в разделе «Абонементы».'
          : 'Для записи нужен активный абонемент. Выберите его в разделе «Абонементы».');
      }
      /* Безлимитный абонемент приоритетнее; иначе списываем посещение с того, что закончится раньше */
      var sub = valid.find(function (p) { return p.visitsLeft == null; }) ||
        valid.filter(function (p) { return p.visitsLeft > 0; })
          .sort(function (a, b) { return a.endDate.localeCompare(b.endDate); })[0];
      if (!sub) throw new Error('Посещения по абонементу закончились. Оформите новый абонемент.');
      var b = store.save('bookings', { userId: user.id, sessionId: sessionId, date: date, status: 'booked', purchaseId: sub.id });
      if (!b) throw new Error('Не удалось сохранить запись.');
      if (sub.visitsLeft != null) store.save('purchases', { id: sub.id, visitsLeft: sub.visitsLeft - 1 });
      PF.services.notify(user.id, 'Вы записаны: «' + s.title + '», ' + PF.fmt.date(date) + ' в ' + s.time + '.');
      return b;
    },

    cancelBooking: function (user, bookingId) {
      var b = store.get('bookings', bookingId);
      if (!b || b.userId !== user.id) throw new Error('Запись не найдена.');
      if (b.status !== 'booked') throw new Error('Эту запись нельзя отменить.');
      if (b.date < todayStr()) throw new Error('Прошедшие занятия отменить нельзя.');
      store.save('bookings', { id: bookingId, status: 'cancelled' });
      /* Возвращаем посещение на абонемент, с которого оно было списано */
      var p = b.purchaseId && store.get('purchases', b.purchaseId);
      if (p && p.visitsLeft != null) store.save('purchases', { id: p.id, visitsLeft: p.visitsLeft + 1 });
      PF.services.notify(user.id, 'Запись отменена.' + (p && p.visitsLeft != null ? ' Посещение возвращено на абонемент.' : ''));
      return true;
    },

    /* Статистика для Admin Dashboard */
    stats: function () {
      var today = todayStr();
      var users = store.list('users').filter(function (u) { return u.role !== 'ADMIN'; });
      var purchases = store.list('purchases');
      var bookings = store.list('bookings');
      var monthPrefix = today.slice(0, 7);
      var lastDays = [];
      for (var i = 6; i >= 0; i--) {
        var d = PF.addDays(new Date(), -i);
        var key = PF.ymd(d);
        var sum = purchases
          .filter(function (p) { return PF.ymd(new Date(p.createdAt)) === key; })
          .reduce(function (acc, p) { return acc + Number(p.price || 0); }, 0);
        lastDays.push({ key: key, label: d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }), sum: sum });
      }
      return {
        clients: users.length,
        blocked: users.filter(function (u) { return u.blocked; }).length,
        activeSubs: users.filter(function (u) { return PF.services.activeSubscription(u.id); }).length,
        salesTotal: purchases.reduce(function (a, p) { return a + Number(p.price || 0); }, 0),
        salesMonth: purchases.filter(function (p) { return PF.ymd(new Date(p.createdAt)).slice(0, 7) === monthPrefix; })
          .reduce(function (a, p) { return a + Number(p.price || 0); }, 0),
        visits: bookings.filter(function (b) { return b.status === 'done'; }).length,
        newRequests: store.list('requests').filter(function (r) { return r.status === 'new'; }).length,
        lastDays: lastDays,
        recentPurchases: purchases.slice().sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 6)
      };
    }
  };

  /* Форматирование */
  PF.fmt = {
    money: function (n) {
      return Number(n || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' KGS';
    },
    date: function (value) {
      var d = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? PF.parseYmd(value) : new Date(value);
      return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'long', year: 'numeric' });
    },
    dateTime: function (value) {
      return new Date(value).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
  };
})();
