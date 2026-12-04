/* Калькуляторы: ИМТ (с интерпретацией) и суточная норма калорий (формула Миффлина — Сан Жеора) */
(function () {
  'use strict';
  var PF = window.PF;

  var RANGES = {
    height: { min: 100, max: 250, msg: 'Рост: от 100 до 250 см' },
    weight: { min: 30, max: 300, msg: 'Вес: от 30 до 300 кг' },
    age: { min: 14, max: 90, msg: 'Возраст: от 14 до 90 лет' }
  };

  function rules(fields) {
    var r = {};
    fields.forEach(function (f) {
      r[f] = {
        required: 'Заполните поле',
        test: function (v) { var n = Number(v); return n >= RANGES[f].min && n <= RANGES[f].max; },
        testMsg: RANGES[f].msg
      };
    });
    return r;
  }

  function bmiCategory(bmi) {
    if (bmi < 18.5) return { label: 'Недостаточный вес', color: '#3aa0ff', tip: 'Добавьте калорийность и силовые тренировки, чтобы набрать мышечную массу. Проконсультируйтесь с врачом, если снижение веса не объяснимо.' };
    if (bmi < 25) return { label: 'Норма', color: '#2ecc71', tip: 'Отличный ориентир. Поддерживайте её регулярными тренировками и сбалансированным питанием.' };
    if (bmi < 30) return { label: 'Избыточный вес', color: '#f5c542', tip: 'Сочетание силовых тренировок и кардио при дефиците калорий даст заметный результат за 8–12 недель.' };
    return { label: 'Ожирение', color: '#ff4d4f', tip: 'Начните с программы под контролем тренера: щадящая нагрузка, постепенное увеличение и контроль питания.' };
  }

  function renderBmi(bmi, h, w) {
    var cat = bmiCategory(bmi);
    var pct = Math.min(Math.max((bmi - 12) / (40 - 12), 0), 1) * 100;
    var ideal = (18.5 * Math.pow(h / 100, 2)).toFixed(1) + ' – ' + (24.9 * Math.pow(h / 100, 2)).toFixed(1) + ' кг';
    return '<p class="muted" style="margin:0">Ваш ИМТ</p>' +
      '<div class="result-big num">' + bmi.toFixed(1) + '</div>' +
      '<p style="margin:10px 0 0;font-weight:700;color:' + cat.color + '">' + cat.label + '</p>' +
      '<div class="bmi-scale" role="img" aria-label="Шкала ИМТ, маркер на позиции ' + bmi.toFixed(1) + '">' +
        '<span class="bmi-marker" style="left:' + pct.toFixed(1) + '%"></span></div>' +
      '<div class="bmi-labels"><span>&lt;18.5</span><span>18.5–24.9</span><span>25–29.9</span><span>30+</span></div>' +
      '<p style="margin-top:18px">' + cat.tip + '</p>' +
      '<p class="muted" style="margin:0">Норма массы при вашем росте: ' + ideal + ' (вес ' + w + ' кг).</p>';
  }

  function renderKcal(data) {
    var rows = [
      { label: 'Похудение', value: Math.round(data.tdee * 0.85), hint: '−15% к норме' },
      { label: 'Поддержание', value: Math.round(data.tdee), hint: 'вес стабилен' },
      { label: 'Набор массы', value: Math.round(data.tdee * 1.1), hint: '+10% к норме' }
    ];
    return '<p class="muted" style="margin:0">Суточная норма (поддержание веса)</p>' +
      '<div class="result-big num">' + Math.round(data.tdee).toLocaleString('ru-RU') + ' <small style="font-size:1rem;color:var(--muted)">ккал</small></div>' +
      '<p style="margin-top:10px">Базовый обмен (BMR): <strong class="num">' + Math.round(data.bmr).toLocaleString('ru-RU') + ' ккал</strong>. Формула Миффлина — Сан Жеора.</p>' +
      '<div class="kcal-list">' + rows.map(function (r) {
        return '<div><strong class="num">' + r.value.toLocaleString('ru-RU') + '</strong><span>' + r.label + ' · ' + r.hint + '</span></div>';
      }).join('') + '</div>' +
      '<p class="muted" style="margin-top:16px;font-size:.9rem">Белок — 1.6–2.2 г на кг веса при силовых тренировках. Для персонального плана питания обратитесь к тренеру клуба.</p>';
  }

  function show(box, html) {
    box.innerHTML = html;
    box.hidden = false;
    box.animate && box.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'ease-out' });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var bmiForm = document.getElementById('bmi-form');
    var kcalForm = document.getElementById('kcal-form');

    bmiForm.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(bmiForm);
      var ok = PF.ui.validate(bmiForm, rules(['height', 'weight']));
      if (!ok) return;
      var h = Number(bmiForm.height.value), w = Number(bmiForm.weight.value);
      var bmi = w / Math.pow(h / 100, 2);
      show(document.getElementById('bmi-result'), renderBmi(bmi, h, w));
    });

    kcalForm.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(kcalForm);
      var ok = PF.ui.validate(kcalForm, rules(['age', 'height', 'weight']));
      if (!ok) return;
      var age = Number(kcalForm.age.value), h = Number(kcalForm.height.value), w = Number(kcalForm.weight.value);
      var male = kcalForm.gender.value === 'male';
      var bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161);
      var tdee = bmr * Number(kcalForm.activity.value);
      show(document.getElementById('kcal-result'), renderKcal({ bmr: bmr, tdee: tdee }));
    });
  });
})();
