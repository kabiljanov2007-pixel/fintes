/* Admin Dashboard: статистика, CRUD (клиенты, тренеры, абонементы, расписание, новости,
   достижения), бронирования, заявки, настройки клуба.
   Доступ — только для роли ADMIN (проверка в PF.auth.requireAdmin). */
(function () {
  'use strict';
  var PF = window.PF;
  var esc = PF.esc;
  var ME = null;
  var MAX_IMAGE_BYTES = 300 * 1024;
  var current = 'dashboard';
  var filters = { users: '', bookings: 'all', requests: 'all' };
  var settingsBound = false;

  var TITLES = {
    dashboard: ['Дашборд', 'Ключевые показатели клуба'],
    users: ['Клиенты', 'Аккаунты, роли и блокировка пользователей'],
    trainers: ['Тренеры', 'Команда клуба: профили, фото и сертификаты'],
    plans: ['Абонементы и цены', 'Тарифы в KGS. Новая цена действует для покупок после сохранения'],
    schedule: ['Расписание', 'Регулярные занятия по дням недели'],
    bookings: ['Бронирования', 'Записи клиентов и отметки посещений'],
    requests: ['Заявки', 'Обращения с сайта: свяжитесь с клиентом и смените статус'],
    news: ['Новости', 'Программы, акции и марафоны'],
    achievements: ['Достижения', 'Кейсы «до/после» и сертификаты тренеров'],
    settings: ['Настройки клуба', 'Контакты и часы работы, которые видят посетители сайта']
  };

  function dayOptions() { return PF.DAYS.map(function (d) { return { value: d.key, label: d.full }; }); }
  function trainerOptions() {
    return [{ value: '', label: '— не выбран —' }].concat(PF.store.list('trainers').map(function (t) { return { value: t.id, label: t.name }; }));
  }
  function initials(name) {
    return String(name || 'PF').split(' ').map(function (s) { return s.charAt(0); }).join('').slice(0, 2).toUpperCase();
  }
  function thumb(src, name) {
    return src
      ? '<img class="thumb" src="' + esc(src) + '" alt="">'
      : '<span class="thumb" style="display:inline-grid;place-items:center;font:800 .8rem/1 var(--font-display);color:#000;background:var(--orange)" aria-hidden="true">' + esc(initials(name)) + '</span>';
  }
  function trainerName(id) {
    var t = PF.store.get('trainers', id);
    return t ? t.name : '—';
  }
  function onOff(on, yes, no) {
    return '<span class="tag ' + (on ? 'tag-ok' : 'tag-danger') + '">' + esc(on ? yes : no) + '</span>';
  }
  function byNewest(key) {
    return function (a, b) { return String(b[key] || '').localeCompare(String(a[key] || '')); };
  }

  /* ---------- Конфигурация сущностей ---------- */
  var CFG = {
    users: {
      entity: 'users', singular: 'клиента', empty: 'Клиентов пока нет.',
      label: function (u) { return u.name; },
      list: function () { return PF.store.list('users').sort(byNewest('createdAt')); },
      search: function (u) { return [u.name, u.email, u.phone].join(' '); },
      fields: function (item) {
        return [
          { name: 'name', label: 'Имя и фамилия', type: 'text', required: true, min: 2, max: 60 },
          { name: 'email', label: 'E-mail', type: 'email', required: true },
          { name: 'phone', label: 'Телефон', type: 'tel', hint: 'Формат: +996 555 123 456' },
          { name: 'password', label: 'Пароль', type: 'password', required: item ? false : 'Задайте пароль для нового аккаунта',
            hint: item ? 'Оставьте пустым, чтобы не менять' : 'Минимум 8 символов, буквы и цифры' },
          { name: 'role', label: 'Роль', type: 'select', default: 'USER', options: [{ value: 'USER', label: 'Клиент (USER)' }, { value: 'ADMIN', label: 'Администратор (ADMIN)' }] },
          { name: 'blocked', label: 'Заблокирован (вход запрещён)', type: 'checkbox' }
        ];
      },
      columns: [
        { label: 'Клиент', render: function (u) { return '<strong>' + esc(u.name) + '</strong>'; } },
        { label: 'Контакты', render: function (u) { return esc(u.email) + '<br><span class="muted">' + esc(u.phone || '—') + '</span>'; } },
        { label: 'Роль', render: function (u) { return '<span class="tag ' + (u.role === 'ADMIN' ? '' : 'tag-muted') + '">' + esc(u.role) + '</span>'; } },
        { label: 'Абонемент', render: function (u) {
          var s = PF.services.activeSubscription(u.id);
          return s ? esc(s.planName) + '<br><span class="muted">до ' + PF.fmt.date(s.endDate) + '</span>' : '<span class="muted">нет</span>';
        } },
        { label: 'Статус', render: function (u) { return u.blocked ? '<span class="tag tag-danger">Заблокирован</span>' : '<span class="tag tag-ok">Активен</span>'; } }
      ],
      rowActions: function (u) {
        var self = u.id === ME.id;
        return '<button class="btn btn-ghost btn-sm" type="button" data-act="block" data-id="' + esc(u.id) + '"' + (self ? ' disabled title="Нельзя заблокировать себя"' : '') + '>' +
          (u.blocked ? 'Разблокировать' : 'Блокировать') + '</button>';
      },
      canDelete: function (u) { return u.id !== ME.id; },
      beforeSave: function (v, item) {
        v.email = String(v.email).toLowerCase();
        var dup = PF.store.list('users').some(function (u) { return u.email === v.email && (!item || u.id !== item.id); });
        if (dup) return 'Пользователь с таким e-mail уже есть.';
        if (v.phone) v.phone = PF.normalizePhone(v.phone);
        if (v.password) {
          v.salt = PF.randomSalt();
          v.passwordHash = PF.hash(v.password, v.salt);
        }
        delete v.password;
        if (item && item.id === ME.id) {
          if (v.blocked) return 'Нельзя заблокировать собственный аккаунт.';
          if (v.role !== 'ADMIN') return 'Нельзя снять роль ADMIN с собственного аккаунта.';
        }
        return null;
      },
      beforeDelete: function (u) {
        ['bookings', 'notifications', 'purchases'].forEach(function (ent) {
          PF.store.write(ent, PF.store.list(ent).filter(function (x) { return x.userId !== u.id; }));
        });
      }
    },

    trainers: {
      entity: 'trainers', singular: 'тренера', empty: 'Тренеров пока нет. Добавьте первого.',
      label: function (t) { return t.name; },
      list: function () { return PF.store.list('trainers'); },
      search: function (t) { return t.name + ' ' + t.specialty; },
      fields: [
        { name: 'name', label: 'ФИО', type: 'text', required: true, min: 2, max: 80 },
        { name: 'specialty', label: 'Специализация', type: 'text', required: true, max: 120 },
        { name: 'experience', label: 'Опыт, лет', type: 'number', required: true, min: 0, max: 60 },
        { name: 'bio', label: 'О тренере', type: 'textarea', max: 400 },
        { name: 'certs', label: 'Сертификаты', type: 'lines', hint: 'Каждый сертификат — с новой строки' },
        { name: 'image', label: 'Фото', type: 'image' },
        { name: 'active', label: 'Показывать на сайте', type: 'checkbox', defaultOn: true }
      ],
      columns: [
        { label: 'Тренер', render: function (t) { return '<div class="row" style="flex-wrap:nowrap">' + thumb(t.image, t.name) + '<strong>' + esc(t.name) + '</strong></div>'; } },
        { label: 'Специализация', render: function (t) { return esc(t.specialty); } },
        { label: 'Опыт', render: function (t) { return Number(t.experience) + ' лет'; } },
        { label: 'Статус', render: function (t) { return onOff(t.active, 'На сайте', 'Скрыт'); } }
      ]
    },

    plans: {
      entity: 'plans', singular: 'абонемент', empty: 'Абонементов нет.',
      label: function (p) { return p.name; },
      list: function () { return PF.store.list('plans'); },
      search: function (p) { return p.name; },
      fields: [
        { name: 'name', label: 'Название', type: 'text', required: true, max: 60 },
        { name: 'durationDays', label: 'Срок, дней', type: 'number', required: true, min: 1, max: 730 },
        { name: 'visits', label: 'Количество посещений', type: 'number', min: 1, max: 1000, hint: 'Оставьте пустым для безлимита' },
        { name: 'price', label: 'Цена, KGS', type: 'number', required: true, min: 0, max: 10000000 },
        { name: 'features', label: 'Что входит', type: 'lines', hint: 'Каждый пункт — с новой строки' },
        { name: 'popular', label: 'Отметить как «Хит»', type: 'checkbox' },
        { name: 'active', label: 'Доступен для покупки', type: 'checkbox', defaultOn: true }
      ],
      columns: [
        { label: 'Название', render: function (p) { return '<strong>' + esc(p.name) + '</strong>' + (p.popular ? ' <span class="tag">Хит</span>' : ''); } },
        { label: 'Срок', render: function (p) { return p.durationDays + ' дн.'; } },
        { label: 'Посещения', render: function (p) { return p.visits ? p.visits : 'Безлимит'; } },
        { label: 'Цена', render: function (p) { return '<span class="num">' + esc(PF.fmt.money(p.price)) + '</span>'; } },
        { label: 'Статус', render: function (p) { return onOff(p.active, 'Продаётся', 'Скрыт'); } }
      ]
    },

    schedule: {
      entity: 'sessions', singular: 'занятие', empty: 'Занятий в расписании нет.',
      label: function (s) { return s.title; },
      list: function () {
        var order = PF.DAYS.map(function (d) { return d.key; });
        return PF.store.list('sessions').sort(function (a, b) {
          return (order.indexOf(a.day) - order.indexOf(b.day)) || a.time.localeCompare(b.time);
        });
      },
      search: function (s) { return s.title + ' ' + trainerName(s.trainerId); },
      fields: [
        { name: 'title', label: 'Название занятия', type: 'text', required: true, max: 100 },
        { name: 'type', label: 'Тип', type: 'select', default: 'group', options: Object.keys(PF.TYPES).map(function (k) { return { value: k, label: PF.TYPES[k] }; }) },
        { name: 'trainerId', label: 'Тренер', type: 'select', options: trainerOptions },
        { name: 'day', label: 'День недели', type: 'select', default: 'mon', options: dayOptions },
        { name: 'time', label: 'Время начала', type: 'time', required: true },
        { name: 'durationMin', label: 'Длительность, мин', type: 'number', required: true, min: 10, max: 240 },
        { name: 'capacity', label: 'Вместимость, мест', type: 'number', required: true, min: 1, max: 200 },
        { name: 'active', label: 'Показывать в расписании', type: 'checkbox', defaultOn: true }
      ],
      columns: [
        { label: 'День и время', render: function (s) {
          var d = PF.DAYS.find(function (x) { return x.key === s.day; });
          return '<strong>' + esc(d ? d.full : s.day) + '</strong><br><span class="num muted">' + esc(s.time) + '</span>';
        } },
        { label: 'Занятие', render: function (s) { return esc(s.title) + '<br><span class="tag tag-muted">' + esc(PF.TYPES[s.type] || s.type) + '</span>'; } },
        { label: 'Тренер', render: function (s) { return esc(trainerName(s.trainerId)); } },
        { label: 'Места', render: function (s) { return s.capacity + ' · ' + s.durationMin + ' мин'; } },
        { label: 'Статус', render: function (s) { return onOff(s.active, 'Активно', 'Скрыто'); } }
      ]
    },

    news: {
      entity: 'news', singular: 'новость', empty: 'Новостей нет.',
      label: function (n) { return n.title; },
      list: function () { return PF.store.list('news').sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); },
      search: function (n) { return n.title + ' ' + n.excerpt; },
      fields: [
        { name: 'title', label: 'Заголовок', type: 'text', required: true, max: 140 },
        { name: 'category', label: 'Категория', type: 'select', default: 'programs', options: Object.keys(PF.NEWS_CATS).map(function (k) { return { value: k, label: PF.NEWS_CATS[k] }; }) },
        { name: 'date', label: 'Дата публикации', type: 'date', required: true, default: PF.ymd() },
        { name: 'excerpt', label: 'Короткое описание', type: 'textarea', required: true, max: 240 },
        { name: 'body', label: 'Полный текст', type: 'textarea', max: 3000 },
        { name: 'image', label: 'Фото', type: 'image' },
        { name: 'published', label: 'Опубликовано', type: 'checkbox', defaultOn: true }
      ],
      columns: [
        { label: 'Дата', render: function (n) { return '<span class="num">' + PF.fmt.date(n.date) + '</span>'; } },
        { label: 'Заголовок', render: function (n) { return '<strong>' + esc(n.title) + '</strong>'; } },
        { label: 'Категория', render: function (n) { return '<span class="tag tag-muted">' + esc(PF.NEWS_CATS[n.category] || '') + '</span>'; } },
        { label: 'Статус', render: function (n) { return onOff(n.published, 'Опубликовано', 'Черновик'); } }
      ]
    },

    achievements: {
      entity: 'achievements', singular: 'достижение', empty: 'Достижений нет.',
      label: function (a) { return a.title; },
      list: function () { return PF.store.list('achievements'); },
      search: function (a) { return a.title + ' ' + (a.clientName || ''); },
      fields: [
        { name: 'kind', label: 'Тип', type: 'select', default: 'case', options: [{ value: 'case', label: 'Кейс «до/после»' }, { value: 'cert', label: 'Сертификат тренера' }] },
        { name: 'title', label: 'Название', type: 'text', required: true, max: 120 },
        { name: 'description', label: 'Описание', type: 'textarea', max: 400 },
        { name: 'clientName', label: 'Клиент (инициалы)', type: 'text', max: 40, hint: 'Для кейсов, например «Алмаз К.»' },
        { name: 'result', label: 'Результат', type: 'text', max: 80, hint: 'Например: −14 кг · −6 см' },
        { name: 'trainerId', label: 'Тренер', type: 'select', options: trainerOptions },
        { name: 'year', label: 'Год', type: 'number', min: 2000, max: 2100 },
        { name: 'beforeImage', label: 'Фото «до»', type: 'image' },
        { name: 'afterImage', label: 'Фото «после»', type: 'image' },
        { name: 'image', label: 'Изображение сертификата', type: 'image' }
      ],
      columns: [
        { label: 'Тип', render: function (a) { return '<span class="tag ' + (a.kind === 'cert' ? 'tag-warn' : '') + '">' + (a.kind === 'cert' ? 'Сертификат' : 'Кейс') + '</span>'; } },
        { label: 'Название', render: function (a) { return '<strong>' + esc(a.title) + '</strong>'; } },
        { label: 'Клиент / результат', render: function (a) { return esc(a.clientName || '—') + '<br><span class="muted">' + esc(a.result || '') + '</span>'; } },
        { label: 'Тренер', render: function (a) { return esc(trainerName(a.trainerId)); } }
      ]
    },

    requests: {
      entity: 'requests', singular: 'заявку', noEdit: true,
      label: function (r) { return 'заявку от ' + r.name; }
    },
    bookings: {
      entity: 'bookings', singular: 'бронирование', noEdit: true,
      label: function () { return 'бронирование'; }
    }
  };

  /* ---------- Формы ---------- */
  function fieldHtml(f, item, id) {
    var v = item ? item[f.name] : (f.default !== undefined ? f.default : '');
    var label = '<label for="' + id + '">' + esc(f.label) + (f.required ? ' <span class="muted" aria-hidden="true">*</span>' : '') + '</label>';
    var hint = f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '';
    var req = f.required ? ' required' : '';
    switch (f.type) {
      case 'checkbox':
        var checked = item ? !!item[f.name] : !!f.defaultOn;
        return '<label class="check" for="' + id + '"><input type="checkbox" id="' + id + '" name="' + f.name + '"' + (checked ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
      case 'textarea':
        return label + '<textarea id="' + id + '" name="' + f.name + '"' + req + (f.max ? ' maxlength="' + f.max * 4 + '"' : '') + '>' + esc(v || '') + '</textarea>' + hint;
      case 'lines':
        return label + '<textarea id="' + id + '" name="' + f.name + '">' + esc((item && item[f.name] || []).join('\n')) + '</textarea>' + hint;
      case 'select':
        var opts = typeof f.options === 'function' ? f.options() : f.options;
        return label + '<select id="' + id + '" name="' + f.name + '"' + req + '>' + opts.map(function (o) {
          var sel = String(o.value) === String(v === null || v === undefined ? '' : v) ? ' selected' : '';
          return '<option value="' + esc(o.value) + '"' + sel + '>' + esc(o.label) + '</option>';
        }).join('') + '</select>' + hint;
      case 'image':
        return label +
          '<input type="file" id="' + id + '-file" accept="image/*" data-img="' + f.name + '">' +
          '<input type="hidden" name="' + f.name + '" value="' + esc(v || '') + '">' +
          '<img class="img-preview" alt="Предпросмотр" ' + (v ? 'src="' + esc(v) + '"' : 'hidden') + '>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-clear-img="' + f.name + '" style="margin-top:8px;align-self:flex-start"' + (v ? '' : ' hidden') + '>Убрать фото</button>' +
          '<span class="hint">JPG, PNG или WebP, до 300 КБ</span>';
      case 'number':
        return label + '<input id="' + id + '" name="' + f.name + '" type="number" inputmode="decimal" step="any"' +
          (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') + req +
          ' value="' + esc(v === null || v === undefined ? '' : v) + '">' + hint;
      default:
        var autocomplete = f.type === 'password' ? ' autocomplete="new-password"' : ' autocomplete="off"';
        return label + '<input id="' + id + '" name="' + f.name + '" type="' + f.type + '"' + req + autocomplete +
          ' value="' + esc(v === null || v === undefined ? '' : v) + '">' + hint;
    }
  }

  function buildForm(cfg, item) {
    var fields = typeof cfg.fields === 'function' ? cfg.fields(item) : cfg.fields;
    var form = document.createElement('form');
    form.className = 'form';
    form.noValidate = true;
    var prefix = 'f' + Math.random().toString(36).slice(2, 7) + '-';
    form.innerHTML = fields.map(function (f) {
      return '<div class="field">' + fieldHtml(f, item, prefix + f.name) + '</div>';
    }).join('');
    form._fields = fields;
    return form;
  }

  function rulesOf(fields) {
    var rules = {};
    fields.forEach(function (f) {
      var r = {};
      if (f.required) r.required = typeof f.required === 'string' ? f.required : 'Заполните поле';
      if (f.type === 'email') { r.pattern = PF.validators.email; r.patternMsg = 'Проверьте формат e-mail'; }
      if (f.type === 'tel') { r.pattern = PF.validators.phone; r.patternMsg = 'Формат: +996 555 123 456'; }
      if (f.type === 'password') { r.pattern = PF.validators.password; r.patternMsg = 'Минимум 8 символов, буквы и цифры'; }
      if (f.type === 'text' || f.type === 'textarea') {
        if (f.min != null) r.min = f.min;
        if (f.max != null) r.max = f.max;
      }
      if (f.type === 'number') {
        r.test = function (v) {
          var n = Number(v);
          return !isNaN(n) && (f.min == null || n >= f.min) && (f.max == null || n <= f.max);
        };
        r.testMsg = 'Допустимо: ' + (f.min != null ? 'от ' + f.min : '') + (f.max != null ? ' до ' + f.max : '');
      }
      rules[f.name] = r;
    });
    return rules;
  }

  function collect(form, fields) {
    var out = {};
    fields.forEach(function (f) {
      var el = form.elements[f.name];
      if (!el) return;
      if (f.type === 'checkbox') out[f.name] = el.checked;
      else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
      else if (f.type === 'lines') out[f.name] = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      else if (f.type === 'image') out[f.name] = el.value || '';
      else out[f.name] = String(el.value || '').trim();
    });
    return out;
  }

  function readImage(input) {
    var form = input.form;
    var file = input.files && input.files[0];
    var name = input.getAttribute('data-img');
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      PF.ui.toast('Выберите изображение (JPG, PNG или WebP).', 'error');
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      PF.ui.toast('Файл больше 300 КБ. Сожмите изображение и попробуйте снова.', 'error');
      input.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      form.elements[name].value = reader.result;
      var wrap = input.parentNode;
      var img = wrap.querySelector('.img-preview');
      img.src = reader.result;
      img.hidden = false;
      wrap.querySelector('[data-clear-img]').hidden = false;
    };
    reader.readAsDataURL(file);
  }

  function openEditor(panel, item) {
    var cfg = CFG[panel];
    var form = buildForm(cfg, item);
    var modal = PF.ui.modal({
      title: (item ? 'Редактирование: ' : 'Новый(ая) ') + cfg.singular,
      body: form,
      wide: true,
      actions: [
        { label: 'Отмена', variant: 'btn-ghost' },
        { label: 'Сохранить', variant: 'btn-primary', onClick: function () { form.requestSubmit(); } }
      ]
    });
    form.addEventListener('change', function (e) {
      if (e.target.matches && e.target.matches('input[type="file"][data-img]')) readImage(e.target);
    });
    form.addEventListener('click', function (e) {
      var clear = e.target.closest('[data-clear-img]');
      if (!clear) return;
      var name = clear.getAttribute('data-clear-img');
      form.elements[name].value = '';
      var wrap = clear.parentNode;
      wrap.querySelector('.img-preview').hidden = true;
      clear.hidden = true;
      wrap.querySelector('input[type="file"]').value = '';
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(form);
      if (!PF.ui.validate(form, rulesOf(form._fields))) return;
      var values = collect(form, form._fields);
      if (cfg.beforeSave) {
        var err = cfg.beforeSave(values, item);
        if (err) { PF.ui.toast(err, 'error'); return; }
      }
      if (item) values.id = item.id;
      if (!PF.store.save(cfg.entity, values)) return;
      PF.ui.toast('Изменения сохранены.', 'success');
      modal.close();
      refresh(panel);
    });
  }

  function removeItem(panel, id) {
    var cfg = CFG[panel];
    var item = PF.store.get(cfg.entity, id);
    if (!item) return;
    if (cfg.canDelete && !cfg.canDelete(item)) {
      PF.ui.toast('Этот аккаунт нельзя удалить.', 'error');
      return;
    }
    var extra = panel === 'users' ? ' Заявки, записи и уведомления клиента тоже будут удалены.' : '';
    PF.ui.confirm('Удалить «' + cfg.label(item) + '»? Действие нельзя отменить.' + extra, { okText: 'Удалить', danger: true })
      .then(function (ok) {
        if (!ok) return;
        if (cfg.beforeDelete) cfg.beforeDelete(item);
        PF.store.remove(cfg.entity, id);
        PF.ui.toast('Удалено.', 'info');
        refresh(panel);
      });
  }

  /* ---------- Рендер таблиц ---------- */
  function renderCrud(panel) {
    var cfg = CFG[panel];
    var box = document.querySelector('[data-table="' + panel + '"]');
    var q = (filters[panel] || '').trim().toLowerCase();
    var rows = cfg.list();
    if (q && cfg.search) rows = rows.filter(function (r) { return cfg.search(r).toLowerCase().indexOf(q) !== -1; });
    if (!rows.length) {
      box.innerHTML = PF.ui.empty(q ? 'Ничего не найдено по запросу.' : cfg.empty);
      return;
    }
    var head = cfg.columns.map(function (c) { return '<th scope="col">' + c.label + '</th>'; }).join('');
    var body = rows.map(function (r) {
      var cells = cfg.columns.map(function (c) { return '<td>' + c.render(r) + '</td>'; }).join('');
      var actions = (cfg.rowActions ? cfg.rowActions(r) : '') +
        (cfg.noEdit ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-act="edit" data-id="' + esc(r.id) + '">Изменить</button>') +
        '<button class="btn btn-ghost btn-sm" type="button" data-act="del" data-id="' + esc(r.id) + '" style="color:var(--danger)">Удалить</button>';
      return '<tr>' + cells + '<td><div class="actions" style="justify-content:flex-end">' + actions + '</div></td></tr>';
    }).join('');
    box.innerHTML = '<table><thead><tr>' + head + '<th scope="col" style="text-align:right">Действия</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function renderRequests() {
    var box = document.querySelector('[data-table="requests"]');
    var list = PF.store.list('requests')
      .filter(function (r) { return filters.requests === 'all' || r.status === filters.requests; })
      .sort(byNewest('createdAt'));
    if (!list.length) { box.innerHTML = PF.ui.empty('Заявок с таким статусом нет.'); return; }
    box.innerHTML = '<table><thead><tr><th>Дата</th><th>Имя</th><th>Телефон</th><th>Сообщение</th><th>Статус</th><th style="text-align:right">Действия</th></tr></thead><tbody>' +
      list.map(function (r) {
        var select = '<select data-req="' + esc(r.id) + '" aria-label="Статус заявки от ' + esc(r.name) + '">' +
          Object.keys(PF.REQUEST_STATUS).map(function (k) {
            return '<option value="' + k + '"' + (k === r.status ? ' selected' : '') + '>' + PF.REQUEST_STATUS[k] + '</option>';
          }).join('') + '</select>';
        return '<tr><td class="num muted">' + PF.fmt.dateTime(r.createdAt) + '</td><td><strong>' + esc(r.name) + '</strong></td>' +
          '<td><a href="tel:' + esc(String(r.phone).replace(/\s/g, '')) + '">' + esc(r.phone) + '</a></td>' +
          '<td style="max-width:320px">' + esc(r.message || '—') + '</td><td>' + select + '</td>' +
          '<td><div class="actions" style="justify-content:flex-end"><button class="btn btn-ghost btn-sm" type="button" data-act="del" data-id="' + esc(r.id) + '" style="color:var(--danger)">Удалить</button></div></td></tr>';
      }).join('') + '</tbody></table>';
  }

  function renderBookings() {
    var box = document.querySelector('[data-table="bookings"]');
    var sessions = PF.store.list('sessions');
    var list = PF.store.list('bookings')
      .filter(function (b) { return filters.bookings === 'all' || b.status === filters.bookings; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })
      .slice(0, 200);
    if (!list.length) { box.innerHTML = PF.ui.empty('Бронирований с таким статусом нет.'); return; }
    box.innerHTML = '<table><thead><tr><th>Клиент</th><th>Занятие</th><th>Дата</th><th>Статус</th><th style="text-align:right">Действия</th></tr></thead><tbody>' +
      list.map(function (b) {
        var u = PF.store.get('users', b.userId);
        var s = sessions.find(function (x) { return x.id === b.sessionId; });
        var select = '<select data-book="' + esc(b.id) + '" aria-label="Статус бронирования">' +
          Object.keys(PF.BOOKING_STATUS).map(function (k) {
            return '<option value="' + k + '"' + (k === b.status ? ' selected' : '') + '>' + PF.BOOKING_STATUS[k] + '</option>';
          }).join('') + '</select>';
        return '<tr><td><strong>' + esc(u ? u.name : 'Удалённый клиент') + '</strong></td>' +
          '<td>' + esc(s ? s.title : '—') + '<br><span class="muted num">' + esc(s ? s.time : '') + '</span></td>' +
          '<td class="num">' + PF.fmt.date(b.date) + '</td><td>' + select + '</td>' +
          '<td><div class="actions" style="justify-content:flex-end"><button class="btn btn-ghost btn-sm" type="button" data-act="del" data-id="' + esc(b.id) + '" style="color:var(--danger)">Удалить</button></div></td></tr>';
      }).join('') + '</tbody></table>';
  }

  function renderDashboard() {
    var s = PF.services.stats();
    var kpis = [
      ['Клиенты', s.clients.toLocaleString('ru-RU'), s.blocked ? 'заблокировано: ' + s.blocked : 'аккаунтов без администраторов'],
      ['Активные абонементы', s.activeSubs, 'действуют сегодня'],
      ['Продажи, всего', PF.fmt.money(s.salesTotal), 'за всё время'],
      ['Продажи за месяц', PF.fmt.money(s.salesMonth), 'текущий месяц'],
      ['Посещения', s.visits, 'отмечено тренерами'],
      ['Новые заявки', s.newRequests, 'ожидают ответа']
    ];
    document.getElementById('kpi-box').innerHTML = kpis.map(function (k) {
      return '<div class="card"><span>' + esc(k[0]) + '</span><strong class="num">' + esc(String(k[1])) + '</strong><p class="muted" style="font-size:.85rem;margin:6px 0 0">' + esc(k[2]) + '</p></div>';
    }).join('');

    var max = Math.max.apply(null, s.lastDays.map(function (d) { return d.sum; })) || 1;
    document.getElementById('chart-box').innerHTML =
      '<h3 class="sec-title">Продажи за 7 дней, KGS</h3>' +
      '<div class="bars" role="img" aria-label="Столбчатая диаграмма продаж за 7 дней">' +
      s.lastDays.map(function (d) {
        var h = d.sum ? Math.max((d.sum / max) * 100, 4) : 2;
        return '<div><div class="bar" style="height:' + h.toFixed(1) + '%">' +
          (d.sum ? '<span>' + esc(Number(d.sum).toLocaleString('ru-RU')) + '</span>' : '') +
          '</div><div class="lbl">' + esc(d.label) + '</div></div>';
      }).join('') + '</div>';

    var rows = s.recentPurchases.map(function (p) {
      var u = PF.store.get('users', p.userId);
      return '<tr><td class="num muted">' + PF.fmt.dateTime(p.createdAt) + '</td><td>' + esc(u ? u.name : '—') + '</td><td>' + esc(p.planName) + '</td><td class="num">' + esc(PF.fmt.money(p.price)) + '</td></tr>';
    }).join('');
    document.getElementById('recent-box').innerHTML =
      '<h3 class="sec-title">Последние продажи</h3>' +
      (rows ? '<div class="table-wrap" style="border:0"><table><thead><tr><th>Дата</th><th>Клиент</th><th>Абонемент</th><th>Сумма</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
            : PF.ui.empty('Продаж пока нет.'));
  }

  function bindSettings() {
    if (settingsBound) return;
    settingsBound = true;
    var box = document.querySelector('[data-settings-box]');
    var s = PF.store.getSettings();
    var fields = [
      { name: 'brand', label: 'Название клуба', type: 'text', required: true, max: 40 },
      { name: 'phone', label: 'Телефон', type: 'tel', required: true, hint: 'Формат: +996 555 123 456' },
      { name: 'whatsapp', label: 'WhatsApp (номер с кодом страны)', type: 'text', required: true, hint: 'Например: 996555123456' },
      { name: 'email', label: 'E-mail для связи', type: 'email', required: true },
      { name: 'address', label: 'Адрес', type: 'text', required: true, max: 160 },
      { name: 'hours', label: 'Часы работы', type: 'text', required: true, max: 120 },
      { name: 'lat', label: 'Широта (для карты)', type: 'number', required: true, min: -90, max: 90 },
      { name: 'lng', label: 'Долгота (для карты)', type: 'number', required: true, min: -180, max: 180 }
    ];
    var form = document.createElement('form');
    form.className = 'form';
    form.noValidate = true;
    form.innerHTML = '<h3 style="margin-bottom:4px">Контакты и часы работы</h3>' +
      fields.map(function (f) { return '<div class="field">' + fieldHtml(f, s, 'set-' + f.name) + '</div>'; }).join('') +
      '<div class="form-foot"><button class="btn btn-primary" type="submit">Сохранить настройки</button></div>';
    box.appendChild(form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(form);
      var rules = rulesOf(fields);
      rules.whatsapp.test = function (v) {
        return /^\+?[\d\s()-]+$/.test(v) && /^\d{10,15}$/.test(v.replace(/\D/g, ''));
      };
      rules.whatsapp.testMsg = 'Номер с кодом страны: 10–15 цифр, например 996555123456';
      if (!PF.ui.validate(form, rules)) return;
      var values = collect(form, fields);
      values.whatsapp = values.whatsapp.replace(/\D/g, '');
      PF.store.saveSettings(values);
      PF.ui.toast('Настройки сохранены. Изменения видны посетителям сайта.', 'success');
    });
  }

  function refresh(panel) {
    if (panel === 'dashboard') renderDashboard();
    else if (panel === 'bookings') renderBookings();
    else if (panel === 'requests') renderRequests();
    else if (panel === 'settings') bindSettings();
    else if (CFG[panel] && !CFG[panel].noEdit) renderCrud(panel);
  }

  function show(panel) {
    if (!TITLES[panel]) panel = 'dashboard';
    current = panel;
    PF.qsa('.admin-side [data-panel]').forEach(function (b) {
      b.setAttribute('aria-current', String(b.getAttribute('data-panel') === panel));
    });
    PF.qsa('.panel').forEach(function (p) {
      p.classList.toggle('is-active', p.id === 'panel-' + panel);
    });
    document.getElementById('panel-title').textContent = TITLES[panel][0];
    document.getElementById('panel-sub').textContent = TITLES[panel][1];
    document.title = TITLES[panel][0] + ' · Admin | PowerFit';
    history.replaceState(null, '', '#' + panel);
    refresh(panel);
  }

  document.addEventListener('DOMContentLoaded', function () {
    ME = PF.auth.requireAdmin();
    if (!ME) return;

    var start = (location.hash || '#dashboard').slice(1);
    show(TITLES[start] ? start : 'dashboard');

    document.querySelector('.admin-side').addEventListener('click', function (e) {
      var b = e.target.closest('[data-panel]');
      if (b) show(b.getAttribute('data-panel'));
    });

    PF.qsa('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () { openEditor(b.getAttribute('data-add'), null); });
    });

    document.querySelector('.admin-main').addEventListener('input', function (e) {
      var s = e.target.getAttribute && e.target.getAttribute('data-search');
      if (s) { filters[s] = e.target.value; renderCrud(s); }
    });

    document.querySelector('.admin-main').addEventListener('change', function (e) {
      var t = e.target;
      if (t.getAttribute('data-filter')) {
        filters[t.getAttribute('data-filter')] = t.value;
        refresh(t.getAttribute('data-filter'));
      }
      if (t.hasAttribute('data-req')) {
        PF.store.save('requests', { id: t.getAttribute('data-req'), status: t.value });
        PF.ui.toast('Статус заявки обновлён.', 'success');
      }
      if (t.hasAttribute('data-book')) {
        var booking = PF.store.get('bookings', t.getAttribute('data-book'));
        if (booking) {
          PF.store.save('bookings', { id: booking.id, status: t.value });
          if (t.value === 'done' && booking.status !== 'done') {
            PF.services.notify(booking.userId, 'Посещение отмечено. Спасибо за тренировку!');
          }
          PF.ui.toast('Статус бронирования обновлён.', 'success');
        }
        renderDashboard();
      }
    });

    document.querySelector('.admin-main').addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]');
      if (act) {
        var table = act.closest('[data-table]');
        var panel = table ? table.getAttribute('data-table') : current;
        var id = act.getAttribute('data-id');
        var kind = act.getAttribute('data-act');
        if (kind === 'edit') openEditor(panel, PF.store.get(CFG[panel].entity, id));
        if (kind === 'del') removeItem(panel, id);
        if (kind === 'block') {
          var u = PF.store.get('users', id);
          if (!u || u.id === ME.id) return;
          PF.store.save('users', { id: u.id, blocked: !u.blocked });
          PF.ui.toast(u.blocked ? 'Пользователь разблокирован.' : 'Пользователь заблокирован.', u.blocked ? 'success' : 'warning');
          refresh('users');
        }
      }
      if (e.target.closest('[data-reset]')) {
        PF.ui.confirm('Сбросить все демо-данные? Введённые вами клиенты, записи и заявки будут удалены.', { okText: 'Сбросить', danger: true })
          .then(function (ok) {
            if (!ok) return;
            PF.store.reset();
            location.replace('index.html');
          });
      }
    });
  });
})();
