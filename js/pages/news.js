/* Новости: поиск, фильтр по категории, просмотр полного текста в модальном окне */
(function () {
  'use strict';
  var PF = window.PF;
  var items = [];
  var cat = 'all';
  var q = '';
  var grid, chipsBox, search;

  var CAT_STYLE = { programs: '', promo: 'card-media-orange', marathon: '' };

  function render() {
    var query = q.trim().toLowerCase();
    var list = items.filter(function (n) {
      if (cat !== 'all' && n.category !== cat) return false;
      if (!query) return true;
      return (n.title + ' ' + n.excerpt).toLowerCase().indexOf(query) !== -1;
    }).sort(function (a, b) { return b.date.localeCompare(a.date); });

    if (!list.length) {
      grid.innerHTML = PF.ui.empty('Ничего не найдено. Измените поиск или категорию.');
      return;
    }
    grid.innerHTML = list.map(function (n, i) {
      var media = n.image
        ? '<img src="' + PF.esc(n.image) + '" alt="" loading="lazy">'
        : '<span class="ph" aria-hidden="true">PowerFit</span>';
      return '<article class="card news-card" data-tilt data-reveal style="--delay:' + Math.min(i * 80, 320) + 'ms">' +
        '<div class="card-media ' + (CAT_STYLE[n.category] || '') + '">' + media + '</div>' +
        '<span class="tag">' + PF.esc(PF.NEWS_CATS[n.category] || 'Новость') + '</span>' +
        '<h3 style="margin-top:14px">' + PF.esc(n.title) + '</h3>' +
        '<p>' + PF.esc(n.excerpt) + '</p>' +
        '<time class="news-date" datetime="' + PF.esc(n.date) + '">' + PF.fmt.date(n.date) + '</time>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-open="' + PF.esc(n.id) + '">Читать далее</button>' +
        '</article>';
    }).join('');
    PF.ui.observeReveal(grid);
  }

  function open(id) {
    var n = items.find(function (x) { return x.id === id; });
    if (!n) return;
    var body = document.createElement('div');
    body.innerHTML = '<p class="muted">' + PF.fmt.date(n.date) + ' · ' + PF.esc(PF.NEWS_CATS[n.category] || '') + '</p>' +
      '<p></p>';
    body.querySelector('p:last-child').textContent = n.body || n.excerpt;
    PF.ui.modal({
      title: n.title,
      body: body,
      actions: [{ label: 'Закрыть', variant: 'btn-ghost' }, { label: 'Записаться', variant: 'btn-primary', onClick: function (api) { api.close(); location.href = 'schedule.html'; } }]
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    grid = document.getElementById('news-grid');
    chipsBox = document.getElementById('cat-chips');
    search = document.getElementById('news-search');
    PF.ui.skeleton(grid, 3);

    PF.api.list('news').then(function (all) {
      items = all.filter(function (n) { return n.published; });
      PF.ui.done(grid);
      render();
    });

    chipsBox.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-cat]');
      if (!chip) return;
      cat = chip.dataset.cat;
      PF.qsa('[data-cat]', chipsBox).forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      render();
    });
    search.addEventListener('input', function () { q = search.value; render(); });
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-open]');
      if (b) open(b.getAttribute('data-open'));
    });
  });
})();
