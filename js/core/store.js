/* ==========================================================================
   PowerFit — хранилище данных (демо-слой на localStorage).
   Все обращения к данным идут через PF.store (синхронно) и PF.api
   (асинхронно, с имитацией сети). Чтобы подключить backend, достаточно
   заменить тела методов PF.api на fetch('/api/...').
   ========================================================================== */
(function () {
  'use strict';

  var PF = (window.PF = window.PF || {});
  var NS = 'pf_v1_';

  PF.DAYS = [
    { key: 'mon', label: 'Пн', full: 'Понедельник', js: 1 },
    { key: 'tue', label: 'Вт', full: 'Вторник', js: 2 },
    { key: 'wed', label: 'Ср', full: 'Среда', js: 3 },
    { key: 'thu', label: 'Чт', full: 'Четверг', js: 4 },
    { key: 'fri', label: 'Пт', full: 'Пятница', js: 5 },
    { key: 'sat', label: 'Сб', full: 'Суббота', js: 6 },
    { key: 'sun', label: 'Вс', full: 'Воскресенье', js: 0 }
  ];
  PF.TYPES = { gym: 'Тренажёрный зал', group: 'Групповая', personal: 'Персональная' };
  PF.NEWS_CATS = { programs: 'Программы', promo: 'Акции', marathon: 'Марафоны' };
  PF.REQUEST_STATUS = { 'new': 'Новая', in_progress: 'В работе', closed: 'Закрыта' };
  PF.BOOKING_STATUS = { booked: 'Записан', done: 'Посещено', cancelled: 'Отменено' };

  var DEFAULT_SETTINGS = {
    brand: 'PowerFit',
    phone: '+996 555 123 456',
    whatsapp: '996555123456',
    email: 'hello@powerfit.kg',
    address: 'г. Бишкек, пр. Чуй, 123',
    hours: 'Пн–Пт 06:00–23:00 · Сб–Вс 08:00–22:00',
    lat: 42.8746,
    lng: 74.5698
  };

  PF.uid = function (prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };
  PF.ymd = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  PF.parseYmd = function (s) {
    var p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  };
  PF.addDays = function (d, n) {
    var r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  };
  PF.dayKeyOf = function (d) {
    var js = d.getDay();
    return PF.DAYS.find(function (x) { return x.js === js; }).key;
  };

  /* Демо-хеш пароля (синхронный). На реальном backend — bcrypt/argon2 на сервере. */
  function cyrb53(str, seed) {
    var h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
    for (var i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  PF.hash = function (password, salt) {
    return 'h1$' + cyrb53(salt + '|' + password, 7) + cyrb53(password + '|' + salt, 99);
  };
  PF.randomSalt = function () {
    return Math.random().toString(36).slice(2, 12);
  };

  var store = {
    read: function (key, fallback) {
      try {
        var raw = localStorage.getItem(NS + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    write: function (key, value) {
      try {
        localStorage.setItem(NS + key, JSON.stringify(value));
        return true;
      } catch (e) {
        if (PF.ui) PF.ui.toast('Недостаточно места в хранилище браузера. Загрузите изображение меньшего размера.', 'error');
        return false;
      }
    },
    list: function (entity) {
      return store.read(entity, []);
    },
    get: function (entity, id) {
      return store.list(entity).find(function (x) { return x.id === id; }) || null;
    },
    save: function (entity, item) {
      var arr = store.list(entity), now = new Date().toISOString(), saved;
      var idx = item.id ? arr.findIndex(function (x) { return x.id === item.id; }) : -1;
      if (idx >= 0) {
        saved = Object.assign({}, arr[idx], item, { updatedAt: now });
        arr[idx] = saved;
      } else {
        saved = Object.assign({ id: PF.uid(entity.slice(0, 3)), createdAt: now }, item);
        arr.push(saved);
      }
      return store.write(entity, arr) ? saved : null;
    },
    remove: function (entity, id) {
      return store.write(entity, store.list(entity).filter(function (x) { return x.id !== id; }));
    },
    getSettings: function () {
      return Object.assign({}, DEFAULT_SETTINGS, store.read('settings', {}));
    },
    saveSettings: function (patch) {
      return store.write('settings', Object.assign(store.getSettings(), patch));
    },
    getSessionId: function () {
      return store.read('session', null);
    },
    setSessionId: function (id) {
      if (id) store.write('session', id);
      else {
        try { localStorage.removeItem(NS + 'session'); } catch (e) { /* noop */ }
      }
    },
    reset: function () {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(NS) === 0) localStorage.removeItem(k);
      });
    }
  };
  PF.store = store;

  /* ---------- Демо-данные (засеиваются один раз) ---------- */
  function seed() {
    if (store.read('seeded', false)) return;
    var now = new Date();
    var iso = now.toISOString();
    var ago = function (n) { return PF.addDays(now, -n); };
    var pass = function (p) { var salt = PF.randomSalt(); return { salt: salt, passwordHash: PF.hash(p, salt) }; };

    var users = [
      Object.assign({ id: 'u_admin', name: 'Администратор', email: 'admin@powerfit.kg', phone: '+996 555 000 001', role: 'ADMIN', blocked: false, createdAt: iso, progress: [] }, pass('Admin2026!')),
      Object.assign({ id: 'u_demo', name: 'Демо Клиент', email: 'demo@powerfit.kg', phone: '+996 555 000 002', role: 'USER', blocked: false, createdAt: ago(40).toISOString(),
        progress: [{ id: 'p1', date: PF.ymd(ago(30)), weight: 84.5 }, { id: 'p2', date: PF.ymd(ago(14)), weight: 82.1 }, { id: 'p3', date: PF.ymd(ago(2)), weight: 81.0 }] }, pass('Demo2026!')),
      Object.assign({ id: 'u_c2', name: 'Айгерим Мамытова', email: 'aigerim@example.com', phone: '+996 700 111 222', role: 'USER', blocked: false, createdAt: ago(70).toISOString(), progress: [] }, pass('Client2026!')),
      Object.assign({ id: 'u_c3', name: 'Нурлан Осмонов', email: 'nurlan@example.com', phone: '+996 550 333 444', role: 'USER', blocked: true, createdAt: ago(15).toISOString(), progress: [] }, pass('Client2026!'))
    ];

    var trainers = [
      { id: 't1', name: 'Бакыт Асанов', specialty: 'Силовые и HIIT', experience: 9, bio: 'Мастер спорта по пауэрлифтингу. Строит программы под цель клиента и следит за техникой каждого повторения.', certs: ['NASM Personal Trainer', 'Сертификат по функциональному тренингу'], image: '', active: true },
      { id: 't2', name: 'Гульнара Жусупова', specialty: 'Персональный тренинг, коррекция фигуры', experience: 6, bio: 'Специализируется на снижении веса и восстановлении после травм под контролем программы.', certs: ['ACE Certified Trainer'], image: '', active: true },
      { id: 't3', name: 'Тимур Касымов', specialty: 'Бокс-фитнес, кондиция', experience: 5, bio: 'Бывший боксёр. Групповые тренировки с высокой энергетикой и понятной прогрессией.', certs: ['Тренер по боксу I категории'], image: '', active: true },
      { id: 't4', name: 'Айнура Бекова', specialty: 'Йога, мобильность, растяжка', experience: 8, bio: 'Сертифицированный инструктор йоги. Помогает улучшить осанку и подвижность.', certs: ['RYT-200', 'Мобильность и реабилитация'], image: '', active: true }
    ];

    var plans = [
      { id: 'pl1', name: 'Разовый визит', durationDays: 1, visits: 1, price: 300, features: ['Доступ в тренажёрный зал', 'Групповые занятия на выбор'], popular: false, active: true },
      { id: 'pl2', name: 'Месяц', durationDays: 30, visits: null, price: 3500, features: ['Безлимитные посещения', 'Групповые тренировки', 'Раздевалки и душ'], popular: false, active: true },
      { id: 'pl3', name: 'Квартал', durationDays: 90, visits: null, price: 9000, features: ['Безлимитные посещения', 'Групповые тренировки', '2 вводных занятия с тренером', 'Замер композиции тела'], popular: true, active: true },
      { id: 'pl4', name: 'Год', durationDays: 365, visits: null, price: 30000, features: ['Всё из абонемента «Квартал»', 'Персональный план питания', 'Приоритетная запись'], popular: false, active: true }
    ];

    var sessions = [
      { id: 's1', title: 'Утреннее кардио', type: 'group', trainerId: 't1', day: 'mon', time: '07:00', durationMin: 45, capacity: 15, active: true },
      { id: 's2', title: 'Силовой круг', type: 'group', trainerId: 't2', day: 'mon', time: '18:30', durationMin: 60, capacity: 12, active: true },
      { id: 's3', title: 'Персональная тренировка', type: 'personal', trainerId: 't3', day: 'tue', time: '10:00', durationMin: 60, capacity: 1, active: true },
      { id: 's4', title: 'HIIT', type: 'group', trainerId: 't1', day: 'wed', time: '19:00', durationMin: 40, capacity: 14, active: true },
      { id: 's5', title: 'Функциональный тренинг', type: 'group', trainerId: 't4', day: 'thu', time: '07:00', durationMin: 50, capacity: 12, active: true },
      { id: 's6', title: 'Бокс-фитнес', type: 'group', trainerId: 't3', day: 'tue', time: '19:30', durationMin: 60, capacity: 12, active: true },
      { id: 's7', title: 'Свободный зал', type: 'gym', trainerId: 't2', day: 'fri', time: '20:00', durationMin: 120, capacity: 40, active: true },
      { id: 's8', title: 'Йога и растяжка', type: 'group', trainerId: 't4', day: 'sat', time: '11:00', durationMin: 60, capacity: 14, active: true },
      { id: 's9', title: 'Персональная: техника и осанка', type: 'personal', trainerId: 't1', day: 'sun', time: '09:00', durationMin: 60, capacity: 1, active: true }
    ];

    /* Бронирования демо-клиента: несколько посещённых в прошлом и одна будущая запись */
    var bookings = [];
    var pastCount = 0, futureDone = false;
    for (var d = 1; d <= 14 && pastCount < 4; d++) {
      var past = ago(d), pk = PF.dayKeyOf(past), ps = sessions.find(function (s) { return s.day === pk && s.type !== 'personal'; });
      if (ps) {
        bookings.push({ id: 'b_p' + d, userId: 'u_demo', sessionId: ps.id, date: PF.ymd(past), status: 'done', createdAt: past.toISOString() });
        pastCount++;
      }
    }
    for (var f = 1; f <= 7 && !futureDone; f++) {
      var fut = PF.addDays(now, f), fk = PF.dayKeyOf(fut), fs = sessions.find(function (s) { return s.day === fk && s.type !== 'personal'; });
      if (fs) {
        bookings.push({ id: 'b_f1', userId: 'u_demo', sessionId: fs.id, date: PF.ymd(fut), status: 'booked', createdAt: iso });
        futureDone = true;
      }
    }

    /* Абонементы: активный у демо-клиента и несколько покупок за последнюю неделю для графика продаж */
    var purchases = [
      { id: 'pu_demo', userId: 'u_demo', planId: 'pl2', planName: 'Месяц', price: 3500, startDate: PF.ymd(ago(20)), endDate: PF.ymd(ago(-10)), status: 'active', createdAt: ago(20).toISOString() },
      { id: 'pu_c2', userId: 'u_c2', planId: 'pl3', planName: 'Квартал', price: 9000, startDate: PF.ymd(ago(5)), endDate: PF.ymd(ago(-85)), status: 'active', createdAt: ago(5).toISOString() }
    ];
    var recent = [[0, 'pl2', 3500], [1, 'pl1', 300], [1, 'pl2', 3500], [2, 'pl4', 30000], [3, 'pl2', 3500], [4, 'pl3', 9000], [6, 'pl1', 300]];
    recent.forEach(function (r, i) {
      var plan = plans.find(function (p) { return p.id === r[1]; });
      purchases.push({ id: 'pu_r' + i, userId: 'u_c2', planId: plan.id, planName: plan.name, price: r[2], startDate: PF.ymd(ago(r[0])), endDate: PF.ymd(ago(r[0] - plan.durationDays)), status: 'active', createdAt: ago(r[0]).toISOString() });
    });

    var news = [
      { id: 'n1', title: 'Старт нового сезона: программа «Сила 2.0»', category: 'programs', date: PF.ymd(ago(2)), excerpt: 'Восьминедельная программа силового роста с замерами прогресса каждые две недели.', body: 'Программа «Сила 2.0» рассчитана на 8 недель. Каждый участник получает индивидуальные веса, еженедельную проверку техники и итоговый отчёт о прогрессе. Запись открыта для абонементов «Квартал» и «Год».', image: '', published: true },
      { id: 'n2', title: 'Сезонная акция: −20% на абонемент «Квартал»', category: 'promo', date: PF.ymd(ago(6)), excerpt: 'Специальная цена для новых клиентов до конца месяца.', body: 'Оформите абонемент «Квартал» в течение месяца и получите скидку 20%. Скидка действует для новых клиентов клуба. Подробности уточняйте на ресепшен.', image: '', published: true },
      { id: 'n3', title: 'Марафон «30 дней к результату»', category: 'marathon', date: PF.ymd(ago(10)), excerpt: 'Ежедневные задания, общий чат и итоги в конце месяца.', body: 'Марафон длится 30 дней. Каждый день — короткая тренировка и задание по питанию. Участники, выполнившие 25 тренировок, получают сертификат и подарок от клуба.', image: '', published: true },
      { id: 'n4', title: 'Новая зона функционального тренинга', category: 'programs', date: PF.ymd(ago(18)), excerpt: 'Открыли отдельную зону с kettlebell, TRX и платформами для прыжков.', body: 'Зона функционального тренинга открыта в левом крыле клуба. Здесь проходят групповые занятия «Функциональный тренинг» и персональные сессии.', image: '', published: true }
    ];

    var achievements = [
      { id: 'a1', kind: 'case', title: 'Минус 14 кг за 4 месяца', description: 'Комплексный план: силовые 3 раза в неделю, интервальные сессии и корректировка питания.', clientName: 'Алмаз К.', result: '−14 кг · −6 см в талии', trainerId: 't2', year: 2026, beforeImage: '', afterImage: '', image: '' },
      { id: 'a2', kind: 'case', title: 'Жим лёжа +35 кг за год', description: 'Работа над техникой, периодизация нагрузки и контроль восстановления.', clientName: 'Тимур С.', result: 'Жим 60 → 95 кг', trainerId: 't1', year: 2025, beforeImage: '', afterImage: '', image: '' },
      { id: 'a3', kind: 'case', title: 'Осанка и спина за 8 недель', description: 'Мобильность, укрепление корпуса и ежедневная гигиена позвоночника.', clientName: 'Мээрим А.', result: 'Боли в спине — исчезли', trainerId: 't4', year: 2026, beforeImage: '', afterImage: '', image: '' },
      { id: 'a4', kind: 'cert', title: 'NASM Certified Personal Trainer', description: 'Международный сертификат персонального тренера.', clientName: '', result: '', trainerId: 't1', year: 2024, beforeImage: '', afterImage: '', image: '' },
      { id: 'a5', kind: 'cert', title: 'ACE Certified Health Coach', description: 'Сертификат по коррекции образа жизни и мотивации клиентов.', clientName: '', result: '', trainerId: 't2', year: 2025, beforeImage: '', afterImage: '', image: '' }
    ];

    var requests = [
      { id: 'r1', name: 'Далер', phone: '+996 555 765 432', message: 'Интересует квартальный абонемент и вводная тренировка.', status: 'new' },
      { id: 'r2', name: 'Зарина', phone: '+996 700 555 010', message: 'Можно ли заниматься в группе без опыта?', status: 'in_progress' }
    ];

    var notifications = [
      { id: 'nt1', userId: 'u_demo', text: 'Добро пожаловать в PowerFit! Ваш абонемент «Месяц» активен.', read: false, createdAt: iso }
    ];

    store.write('users', users);
    store.write('trainers', trainers);
    store.write('plans', plans);
    store.write('sessions', sessions);
    store.write('bookings', bookings);
    store.write('purchases', purchases);
    store.write('news', news);
    store.write('achievements', achievements);
    store.write('requests', requests);
    store.write('notifications', notifications);
    store.write('settings', DEFAULT_SETTINGS);
    store.write('seeded', true);
  }

  seed();

  /* ---------- Асинхронный API (имитация сети для skeleton-загрузки) ---------- */
  PF.api = {
    latency: 350,
    _wait: function (fn) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try { resolve(fn()); } catch (e) { reject(e); }
        }, PF.api.latency);
      });
    },
    list: function (entity) {
      return PF.api._wait(function () { return store.list(entity); });
    },
    settings: function () {
      return PF.api._wait(function () { return store.getSettings(); });
    }
  };
})();
