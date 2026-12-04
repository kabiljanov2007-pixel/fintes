/* Главная: абонементы (покупка) и тренеры */
(function () {
  'use strict';
  var PF = window.PF;
  var money = PF.fmt.money;

  function durationText(days) {
    if (days === 1) return '1 день';
    return days + ' дн.';
  }

  function planCard(p, i) {
    var popular = p.popular;
    function visitsWord(n) {
      var m10 = n % 10, m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return 'посещение';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'посещения';
      return 'посещений';
    }
    return '<article class="card plan' + (popular ? ' is-popular' : '') + '" data-tilt data-reveal style="--delay:' + (i * 90) + 'ms">' +
      (popular ? '<span class="plan-ribbon">Хит</span>' : '') +
      '<h3>' + PF.esc(p.name) + '</h3>' +
      '<div class="plan-price num">' + PF.esc(money(p.price).replace(' KGS', '')) + '<small>KGS</small></div>' +
      '<p class="plan-meta">' + durationText(p.durationDays) + ' · ' +
        (p.visits ? p.visits + ' ' + visitsWord(p.visits) : 'безлимитные посещения') + '</p>' +
      '<ul>' + (p.features || []).map(function (f) { return '<li>' + PF.esc(f) + '</li>'; }).join('') + '</ul>' +
      '<button class="btn ' + (popular ? 'btn-primary' : 'btn-ghost') + ' btn-block" type="button" data-buy="' + PF.esc(p.id) + '">Оформить</button>' +
      '</article>';
  }

  function trainerCard(t, i) {
    var initials = t.name.split(' ').map(function (s) { return s.charAt(0); }).join('').slice(0, 2);
    return '<article class="card trainer" data-tilt data-reveal style="--delay:' + (i * 90) + 'ms">' +
      '<div class="trainer-photo" aria-hidden="true">' +
        (t.image ? '<img src="' + PF.esc(t.image) + '" alt="" loading="lazy">' : PF.esc(initials)) +
      '</div>' +
      '<h3>' + PF.esc(t.name) + '</h3>' +
      '<p class="spec">' + PF.esc(t.specialty) + '</p>' +
      '<p class="exp">Опыт: ' + Number(t.experience) + ' лет</p>' +
      '<p class="muted">' + PF.esc(t.bio) + '</p>' +
      '</article>';
  }

  function buy(planId) {
    var user = PF.auth.current();
    if (!user) {
      PF.ui.toast('Войдите или зарегистрируйтесь, чтобы оформить абонемент.', 'info');
      setTimeout(function () {
        location.href = 'auth.html?next=' + encodeURIComponent('index.html#plans');
      }, 700);
      return;
    }
    var plan = PF.store.get('plans', planId);
    if (!plan) return;
    PF.ui.confirm(
      'Оформить абонемент «' + plan.name + '» за ' + money(plan.price) + '? Срок — ' + durationText(plan.durationDays) +
      '. Оплата в демо-режиме: абонемент активируется сразу.',
      { okText: 'Оформить' }
    ).then(function (ok) {
      if (!ok) return;
      try {
        PF.services.buyPlan(user, planId);
        PF.ui.toast('Абонемент «' + plan.name + '» активирован. Спасибо!', 'success');
        PF.notifyAuthChange();
      } catch (e) {
        PF.ui.toast(e.message, 'error');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var plansGrid = document.getElementById('plans-grid');
    var trainersGrid = document.getElementById('trainers-grid');
    PF.ui.skeleton(plansGrid, 4);
    PF.ui.skeleton(trainersGrid, 4);

    PF.api.list('plans').then(function (plans) {
      var active = plans.filter(function (p) { return p.active; });
      plansGrid.innerHTML = active.length ? active.map(planCard).join('') : PF.ui.empty('Абонементы скоро появятся.');
      PF.ui.done(plansGrid);
      PF.ui.observeReveal(plansGrid);
    });
    PF.api.list('trainers').then(function (trainers) {
      var active = trainers.filter(function (t) { return t.active; });
      trainersGrid.innerHTML = active.length ? active.map(trainerCard).join('') : PF.ui.empty('Тренеры скоро появятся.');
      PF.ui.done(trainersGrid);
      PF.ui.observeReveal(trainersGrid);
    });

    plansGrid.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-buy]');
      if (btn) buy(btn.getAttribute('data-buy'));
    });
  });
})();
