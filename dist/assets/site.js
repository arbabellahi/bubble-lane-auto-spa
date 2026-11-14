(function () {
  'use strict';
  var q = function (s, root) { return (root || document).querySelector(s); };
  var qa = function (s, root) { return Array.from((root || document).querySelectorAll(s)); };
  var toggle = q('.menu-toggle'), nav = q('#main-nav');
  function closeMenu() {
    if (!nav || !toggle) return;
    nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open navigation');
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    });
    qa('a', nav).forEach(function (a) { a.addEventListener('click', closeMenu); });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target) && !toggle.contains(e.target)) closeMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { closeMenu(); toggle.focus(); } });
  }
  var tabs = qa('[data-tab]');
  function activateTab(tab, focus) {
    tabs.forEach(function (t) {
      var active = t === tab;
      t.setAttribute('aria-selected', String(active)); t.tabIndex = active ? 0 : -1;
      var panel = q('#' + t.getAttribute('aria-controls')); if (panel) panel.hidden = !active;
    });
    if (focus) tab.focus();
  }
  if (tabs.length) {
    tabs.forEach(function (t, index) {
      t.addEventListener('click', function () { activateTab(t, false); });
      t.addEventListener('keydown', function (e) {
        var next;
        if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (e.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = tabs.length - 1;
        if (next !== undefined) { e.preventDefault(); activateTab(tabs[next], true); }
      });
    });
    activateTab(tabs[0], false);
  }
  var views = {
    front: {
      area: 'Front interior', before: 'assets/front-before.jpg', after: 'assets/front-after.jpg',
      beforeAlt: 'Driver seat and footwell before cleaning, with visible dirt and debris',
      afterAlt: 'The same driver area after cleaning, showing the vacuumed carpet and original seat',
      beforeSize: [1152,1536], afterSize: [1536,1152]
    },
    rear: {
      area: 'Rear interior', before: 'assets/rear-before.jpg', after: 'assets/rear-after.jpg',
      beforeAlt: 'Rear seat and rear footwell before cleaning, with visible dirt and debris',
      afterAlt: 'Rear footwell after cleaning, photographed from a different angle between the front and rear seats',
      beforeSize: [1152,1536], afterSize: [1152,1536]
    }
  };
  qa('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      var data = views[b.dataset.view]; if (!data) return;
      ['before', 'after'].forEach(function (type) {
        var img = q('#' + type + '-photo'), link = q('#' + type + '-photo-link');
        if (!img || !link) return;
        img.src = data[type]; img.alt = data[type + 'Alt'];
        img.width = data[type + 'Size'][0]; img.height = data[type + 'Size'][1];
        link.href = data[type]; link.setAttribute('aria-label', 'View original ' + data.area.toLowerCase() + ' ' + type + ' photo');
      });
      qa('[data-photo-area]').forEach(function (el) { el.textContent = data.area; });
      qa('[data-view]').forEach(function (el) { var active = el === b; el.classList.toggle('active', active); el.setAttribute('aria-pressed', String(active)); });
    });
  });
  var requestDialog = q('#request-dialog'), photoDialog = q('#photo-dialog'), opener;
  function openDialog(dialog, trigger) {
    if (!dialog || typeof dialog.showModal !== 'function') return false;
    opener = trigger || document.activeElement;
    dialog.showModal(); document.body.style.overflow = 'hidden';
    return true;
  }
  qa('[data-request]').forEach(function (b) {
    b.addEventListener('click', function () {
      var service = q('#request-service'); if (service) service.value = b.dataset.request || 'Not sure yet';
      if (!openDialog(requestDialog, b)) window.location.href = 'tel:+12243236938';
    });
  });
  qa('[data-lightbox]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (!photoDialog || typeof photoDialog.showModal !== 'function') return;
      e.preventDefault(); var source = q('img', link), target = q('#photo-dialog-image');
      target.src = link.href; target.alt = source.alt; openDialog(photoDialog, link);
    });
  });
  qa('dialog').forEach(function (dialog) {
    qa('[data-close-dialog]', dialog).forEach(function (b) { b.addEventListener('click', function () { dialog.close(); }); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) { var box = dialog.getBoundingClientRect(); if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close(); } });
    dialog.addEventListener('close', function () { document.body.style.overflow = ''; if (opener && opener.isConnected) opener.focus(); });
  });
  var form = q('#request-form');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault(); if (!form.reportValidity()) return;
    var data = new FormData(form);
    var name = String(data.get('name') || '').trim(), phone = String(data.get('phone') || '').trim();
    var service = String(data.get('service') || 'Not sure yet'), vehicle = String(data.get('vehicle') || '').trim();
    var notes = String(data.get('notes') || '').trim();
    var body = 'Hello Bubble Lane Auto Spa,\n\nI would like to ask about ' + service + '.\n\nName: ' + name + '\nPhone: ' + phone + '\nVehicle: ' + (vehicle || 'To discuss') + '\n\nPreferred day / details:\n' + (notes || 'Please contact me to discuss availability.') + '\n\nPlease confirm the quote and availability. Thank you.';
    var href = 'mailto:info@bubblelaneautospa.com?subject=' + encodeURIComponent(service + ' request — ' + name) + '&body=' + encodeURIComponent(body);
    window.location.href = href;
    q('#form-status').textContent = 'Please send the request from your email app. If it did not open, call (224) 323-6938 and we’ll help you arrange your visit.';
  });
  var year = q('#year'); if (year) year.textContent = String(new Date().getFullYear());
})();
