/* Контакты: данные из настроек, карта, заявка (сохраняется в «Заявки» админ-панели) */
(function () {
  'use strict';
  var PF = window.PF;

  function renderInfo(s) {
    var tel = s.phone.replace(/\s/g, '');
    var waNum = s.whatsapp.replace(/\D/g, '');
    /* 996555123456 → +996 555 123 456 */
    var waText = /^996\d{9}$/.test(waNum)
      ? '+' + waNum.replace(/^(996)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')
      : '+' + waNum;
    document.getElementById('contact-list').innerHTML = [
      ['A', 'Адрес', PF.esc(s.address)],
      ['T', 'Телефон', '<a href="tel:' + PF.esc(tel) + '">' + PF.esc(s.phone) + '</a>'],
      ['W', 'WhatsApp', '<a href="https://wa.me/' + PF.esc(waNum) + '" rel="noopener">' + PF.esc(waText) + '</a>'],
      ['@', 'E-mail', '<a href="mailto:' + PF.esc(s.email) + '">' + PF.esc(s.email) + '</a>'],
      ['H', 'Часы работы', PF.esc(s.hours)]
    ].map(function (row, i) {
      /* row[2] уже экранирован */
      return '<li data-reveal style="--delay:' + i * 80 + 'ms"><span class="ic" aria-hidden="true">' + row[0] + '</span><div><strong>' + PF.esc(row[1]) + '</strong><br>' +
        row[2] + '</div></li>';
    }).join('');
    document.getElementById('wa-link').href = 'https://wa.me/' + waNum;
    document.getElementById('tel-link').href = 'tel:' + tel;

    var d = 0.006;
    var bbox = [s.lng - d * 1.6, s.lat - d, s.lng + d * 1.6, s.lat + d].join('%2C');
    document.getElementById('map').src = 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox +
      '&layer=mapnik&marker=' + s.lat + '%2C' + s.lng;
    PF.ui.observeReveal(document.getElementById('contact-list'));
  }

  function validPhone(v) { return PF.validators.phone.test(v); }

  document.addEventListener('DOMContentLoaded', function () {
    var list = document.getElementById('contact-list');
    PF.ui.skeleton(list, 3, 'row');

    PF.api.settings().then(function (s) {
      renderInfo(s);
      PF.ui.done(list);
    });

    var form = document.getElementById('lead-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      PF.ui.clearErrors(form);
      var ok = PF.ui.validate(form, {
        name: { required: true, min: 2, max: 60 },
        phone: { required: 'Укажите телефон', test: function (v) { return validPhone(PF.normalizePhone(v)); }, testMsg: 'Формат: +996 555 123 456' },
        message: { max: 600 },
        consent: { required: 'Нужно согласие на обработку данных' }
      });
      if (!ok) return;
      var btn = form.querySelector('button[type="submit"]');
      PF.ui.busy(btn, true);
      PF.api._wait(function () {
        PF.store.save('requests', {
          name: form.elements.name.value.trim(),
          phone: PF.normalizePhone(form.phone.value),
          message: form.message.value.trim(),
          status: 'new',
          source: 'contacts'
        });
      }).then(function () {
        PF.ui.busy(btn, false);
        form.reset();
        PF.ui.toast('Спасибо! Заявка отправлена, мы свяжемся с вами.', 'success');
      });
    });
  });
})();
