/* ==========================================================================
   PowerFit — UI-утилиты: toast, модальные окна, skeleton, валидация форм,
   анимации при прокрутке, параллакс, 3D-наклон карточек, счётчики.
   ========================================================================== */
(function () {
  'use strict';

  var PF = (window.PF = window.PF || {});
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  PF.esc = function (value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* Короткие помощники выборки элементов */
  PF.qs = function (sel, root) { return (root || document).querySelector(sel); };
  PF.qsa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var ui = {
    /* ---------- Toast ---------- */
    toast: function (message, type, timeout) {
      var box = document.getElementById('toasts');
      if (!box) {
        box = document.createElement('div');
        box.id = 'toasts';
        box.className = 'toasts';
        box.setAttribute('role', 'status');
        box.setAttribute('aria-live', 'polite');
        document.body.appendChild(box);
      }
      var el = document.createElement('div');
      el.className = 'toast toast-' + (type || 'info');
      el.textContent = message;
      box.appendChild(el);
      requestAnimationFrame(function () { el.classList.add('is-in'); });
      setTimeout(function () {
        el.classList.remove('is-in');
        setTimeout(function () { el.remove(); }, 300);
      }, timeout || 4200);
    },

    /* ---------- Модальное окно ----------
       opts: { title, body (Node|string), actions: [{label, variant, onClick}], wide } */
    modal: function (opts) {
      var overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      var dialog = document.createElement('div');
      dialog.className = 'modal' + (opts.wide ? ' modal-wide' : '');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      var titleId = 'modal-title-' + Date.now();
      dialog.setAttribute('aria-labelledby', titleId);
      dialog.innerHTML =
        '<header class="modal-head"><h2 id="' + titleId + '">' + PF.esc(opts.title || '') + '</h2>' +
        '<button type="button" class="icon-btn" aria-label="Закрыть">&times;</button></header>' +
        '<div class="modal-body"></div><footer class="modal-foot"></footer>';
      var body = dialog.querySelector('.modal-body');
      if (opts.body && typeof opts.body === 'object') body.appendChild(opts.body);
      else body.innerHTML = opts.body || '';
      var foot = dialog.querySelector('.modal-foot');
      (opts.actions || []).forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn ' + (a.variant || 'btn-ghost');
        b.textContent = a.label;
        b.addEventListener('click', function () {
          if (a.onClick) a.onClick(api);
          else api.close();
        });
        foot.appendChild(b);
      });
      if (!opts.actions || !opts.actions.length) foot.remove();

      overlay.appendChild(dialog);
      document.body.appendChild(overlay);
      document.body.classList.add('no-scroll');
      var previous = document.activeElement;

      function onKey(e) { if (e.key === 'Escape') api.close(); }
      var closed = false;
      function close() {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey);
        document.body.classList.remove('no-scroll');
        overlay.classList.remove('is-open');
        setTimeout(function () { overlay.remove(); }, 200);
        if (previous && previous.focus) previous.focus();
        if (opts.onClose) opts.onClose();
      }
      var api = { el: dialog, body: body, close: close };

      dialog.querySelector('.icon-btn').addEventListener('click', close);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
      document.addEventListener('keydown', onKey);
      requestAnimationFrame(function () {
        overlay.classList.add('is-open');
        var first = dialog.querySelector('input, select, textarea, button.btn-primary, .icon-btn');
        if (first) first.focus();
      });
      return api;
    },

    /* Промис: true — подтверждено, false — отмена */
    confirm: function (message, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        var p = document.createElement('p');
        p.textContent = message;
        var answered = false;
        var answer = function (value, api) {
          answered = true;
          resolve(value);
          api.close();
        };
        ui.modal({
          title: opts.title || 'Подтвердите действие',
          body: p,
          onClose: function () { if (!answered) resolve(false); },
          actions: [
            { label: 'Отмена', variant: 'btn-ghost', onClick: function (api) { answer(false, api); } },
            { label: opts.okText || 'Подтвердить', variant: opts.danger ? 'btn-danger' : 'btn-primary', onClick: function (api) { answer(true, api); } }
          ]
        });
      });
    },

    /* ---------- Skeleton ---------- */
    skeleton: function (el, count, kind) {
      if (!el) return;
      el.setAttribute('aria-busy', 'true');
      var html = '';
      for (var i = 0; i < (count || 3); i++) {
        html += kind === 'row'
          ? '<div class="skeleton skeleton-row"></div>'
          : '<div class="skeleton skeleton-card"><span class="sk-line w60"></span><span class="sk-line"></span><span class="sk-line w80"></span></div>';
      }
      el.innerHTML = html;
    },
    done: function (el) {
      if (el) el.removeAttribute('aria-busy');
    },

    /* ---------- Валидация форм ----------
       rules: { fieldName: { required: true|'текст', min, max, pattern, patternMsg, test(v, form), testMsg } } */
    validate: function (form, rules) {
      var ok = true, first = null;
      Object.keys(rules).forEach(function (name) {
        var input = form.elements[name];
        if (!input) return;
        var rule = rules[name];
        var raw = input.type === 'checkbox' ? input.checked : String(input.value || '').trim();
        var msg = '';
        if (typeof raw === 'boolean') {
          if (rule.required && !raw) msg = typeof rule.required === 'string' ? rule.required : 'Необходимо согласие';
        } else if (rule.required && raw === '') {
          msg = typeof rule.required === 'string' ? rule.required : 'Поле обязательно для заполнения';
        } else if (raw !== '') {
          if (rule.min != null && raw.length < rule.min) msg = rule.minMsg || 'Минимум ' + rule.min + ' символов';
          else if (rule.max != null && raw.length > rule.max) msg = 'Максимум ' + rule.max + ' символов';
          else if (rule.pattern && !rule.pattern.test(raw)) msg = rule.patternMsg || 'Неверный формат';
          else if (rule.test && !rule.test(raw, form)) msg = rule.testMsg || 'Проверьте значение';
        }
        ui.setFieldError(input, msg);
        if (msg) {
          ok = false;
          first = first || input;
        }
      });
      if (first) first.focus();
      return ok;
    },
    setFieldError: function (input, msg) {
      var wrap = input.closest('.field') || input.parentNode;
      var id = (input.name || input.id || 'field') + '-err';
      var err = wrap.querySelector('.field-error');
      if (!err) {
        err = document.createElement('small');
        err.className = 'field-error';
        err.id = id;
        err.setAttribute('aria-live', 'polite');
        wrap.appendChild(err);
      }
      err.textContent = msg || '';
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg) input.setAttribute('aria-describedby', id);
      else input.removeAttribute('aria-describedby');
    },
    clearErrors: function (form) {
      PF.qsa('input, select, textarea', form).forEach(function (el) { ui.setFieldError(el, ''); });
    },

    /* Блокировка кнопки на время запроса */
    busy: function (btn, on, label) {
      if (!btn) return;
      if (on) {
        btn.dataset.label = btn.textContent;
        btn.textContent = label || 'Сохраняем…';
        btn.disabled = true;
      } else {
        btn.textContent = btn.dataset.label || btn.textContent;
        btn.disabled = false;
      }
    },

    /* ---------- Анимации ---------- */
    observeReveal: function (root) {
      var nodes = PF.qsa('[data-reveal]:not(.is-visible)', root);
      if (reduceMotion || !('IntersectionObserver' in window)) {
        nodes.forEach(function (n) { n.classList.add('is-visible'); });
        return;
      }
      if (!ui._revealIO) {
        ui._revealIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add('is-visible');
              ui._revealIO.unobserve(en.target);
            }
          });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      }
      nodes.forEach(function (n) { ui._revealIO.observe(n); });
    },

    countUp: function (root) {
      PF.qsa('[data-count]:not([data-counted])', root).forEach(function (el) {
        el.dataset.counted = '1';
        var target = Number(el.dataset.count);
        if (reduceMotion) { el.textContent = target.toLocaleString('ru-RU'); return; }
        var start = null, dur = 1600;
        function step(ts) {
          if (!start) start = ts;
          var p = Math.min((ts - start) / dur, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased).toLocaleString('ru-RU') + (el.dataset.suffix || '');
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    },

    initMotion: function () {
      ui.observeReveal(document);
      ui.countUp(document);

      if (!reduceMotion) {
        var layers = PF.qsa('[data-parallax]');
        if (layers.length) {
          var ticking = false;
          var update = function () {
            var y = window.scrollY;
            layers.forEach(function (el) {
              var speed = Number(el.dataset.parallax) || 0.2;
              el.style.transform = 'translate3d(0,' + (y * speed).toFixed(1) + 'px,0)';
            });
            ticking = false;
          };
          window.addEventListener('scroll', function () {
            if (!ticking) { ticking = true; requestAnimationFrame(update); }
          }, { passive: true });
          update();
        }
        /* 3D-наклон интерактивных карточек */
        document.addEventListener('mousemove', function (e) {
          var card = e.target.closest && e.target.closest('[data-tilt]');
          if (!card) return;
          var r = card.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width - 0.5;
          var y = (e.clientY - r.top) / r.height - 0.5;
          card.style.transform = 'perspective(900px) rotateX(' + (-y * 6).toFixed(2) + 'deg) rotateY(' + (x * 8).toFixed(2) + 'deg) translateY(-4px)';
        });
        document.addEventListener('mouseout', function (e) {
          var card = e.target.closest && e.target.closest('[data-tilt]');
          if (card && !card.contains(e.relatedTarget)) card.style.transform = '';
        });
      }
    },

    /* Пустое состояние для списков */
    empty: function (text) {
      return '<div class="empty"><p>' + PF.esc(text) + '</p></div>';
    }
  };

  PF.ui = ui;
})();
