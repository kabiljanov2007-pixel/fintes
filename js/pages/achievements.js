/* Достижения: слайдер «до/после» и список сертификатов */
(function () {
  'use strict';
  var PF = window.PF;

  function layerContent(img, label) {
    return img ? '<img src="' + PF.esc(img) + '" alt="' + PF.esc(label) + '" loading="lazy">' : '<span>' + PF.esc(label) + '</span>';
  }

  function caseCard(c, trainers, i) {
    var t = trainers.find(function (x) { return x.id === c.trainerId; });
    return '<article class="card case" data-tilt data-reveal style="--delay:' + Math.min(i * 90, 360) + 'ms">' +
      '<div class="compare" style="--pos:50%">' +
        '<div class="compare-layer compare-before">' + layerContent(c.beforeImage, 'До') + '</div>' +
        '<div class="compare-layer compare-after">' + layerContent(c.afterImage, 'После') + '</div>' +
        '<div class="compare-handle" aria-hidden="true"></div>' +
        '<span class="compare-tag l" aria-hidden="true">До</span>' +
        '<span class="compare-tag r" aria-hidden="true">После</span>' +
        '<input type="range" min="0" max="100" value="50" aria-label="Сравнить фото до и после: ' + PF.esc(c.title) + '">' +
      '</div>' +
      '<div class="case-body">' +
        '<p class="result">' + PF.esc(c.result || '') + '</p>' +
        '<h3>' + PF.esc(c.title) + '</h3>' +
        '<p class="muted">' + PF.esc(c.description || '') + '</p>' +
        '<p class="muted" style="margin:0">' + PF.esc(c.clientName || '') + (t ? ' · тренер ' + PF.esc(t.name) : '') + '</p>' +
      '</div>' +
    '</article>';
  }

  function certCard(c, trainers, i) {
    var t = trainers.find(function (x) { return x.id === c.trainerId; });
    var media = c.image
      ? '<img src="' + PF.esc(c.image) + '" alt="' + PF.esc(c.title) + '" loading="lazy">'
      : '<span class="ph">' + PF.esc(String(c.year || '')) + '</span>';
    return '<article class="card" data-tilt data-reveal style="--delay:' + Math.min(i * 90, 360) + 'ms">' +
      '<div class="card-media card-media-orange">' + media + '</div>' +
      '<h3>' + PF.esc(c.title) + '</h3>' +
      '<p>' + PF.esc(c.description || '') + '</p>' +
      '<p class="muted" style="margin:0">' + (t ? PF.esc(t.name) : '') + ' · ' + PF.esc(String(c.year || '')) + '</p>' +
      '</article>';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var casesGrid = document.getElementById('cases-grid');
    var certsGrid = document.getElementById('certs-grid');
    PF.ui.skeleton(casesGrid, 3);
    PF.ui.skeleton(certsGrid, 3);

    Promise.all([PF.api.list('achievements'), PF.api.list('trainers')]).then(function (res) {
      var all = res[0], trainers = res[1];
      var cases = all.filter(function (a) { return a.kind === 'case'; });
      var certs = all.filter(function (a) { return a.kind === 'cert'; });
      casesGrid.innerHTML = cases.length ? cases.map(function (c, i) { return caseCard(c, trainers, i); }).join('') : PF.ui.empty('Кейсы скоро появятся.');
      certsGrid.innerHTML = certs.length ? certs.map(function (c, i) { return certCard(c, trainers, i); }).join('') : PF.ui.empty('Сертификаты скоро появятся.');
      PF.ui.done(casesGrid);
      PF.ui.done(certsGrid);
      PF.ui.observeReveal(casesGrid);
      PF.ui.observeReveal(certsGrid);
    });

    casesGrid.addEventListener('input', function (e) {
      var range = e.target;
      if (range.type !== 'range') return;
      range.closest('.compare').style.setProperty('--pos', range.value + '%');
    });
  });
})();
