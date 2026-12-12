/* Bubble Lane public pages (2026-12 redesign): navigation, open-now status,
   vehicle-size pricing, the labelled work gallery and the mobile action bar.
   Booking itself stays in request-flow.js; source tracking in visit-source.js. */
(function () {
  'use strict';
  function clock(t) { var h = +t.slice(0, 2), m = +t.slice(3, 5); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); }
  function dayName(i) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]; }
  function addDays(date, n) { var d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  // now = {day: 0-6 (Sunday first), date: 'YYYY-MM-DD', time: 'HH:MM'} in America/Chicago.
  function openStatusAt(catalog, now) {
    if (!catalog || !Array.isArray(catalog.hours) || catalog.hours.length !== 7) return null;
    var holidays = Array.isArray(catalog.holidays) ? catalog.holidays : [];
    var today = holidays.indexOf(now.date) >= 0 ? null : catalog.hours[now.day];
    if (today && now.time >= today.open && now.time < today.close) return { open: true, text: 'Open now · until ' + clock(today.close) };
    for (var i = 0; i < 8; i++) {
      var date = addDays(now.date, i), day = (now.day + i) % 7, hours = holidays.indexOf(date) >= 0 ? null : catalog.hours[day];
      if (!hours) continue;
      if (i === 0 && now.time >= hours.open) continue;
      return { open: false, text: 'Closed now · opens ' + (i === 0 ? 'today' : i === 1 ? 'tomorrow' : dayName(day)) + ' ' + clock(hours.open) };
    }
    return { open: false, text: 'Call for hours' };
  }
  // Owner captions read "Vehicle area · Service"; anything else stays whole.
  function splitCaption(text) {
    var clean = String(text == null ? '' : text).trim();
    var i = clean.lastIndexOf(' · ');
    return i > 0 ? { subject: clean.slice(0, i), service: clean.slice(i + 3) } : { subject: clean, service: '' };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { openStatusAt: openStatusAt, splitCaption: splitCaption, clock: clock };
  if (typeof document === 'undefined') return;
  window.blStarted = true; // canonical-domain.js shows all content if this never runs
  var q = function (s, r) { return (r || document).querySelector(s); };
  var qa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var catalog = null;
  try { var node = document.getElementById('business-catalog'); catalog = node ? JSON.parse(node.textContent) : null; } catch (e) { catalog = null; }

  /* Navigation */
  var toggle = q('.menu-toggle'), nav = q('#main-nav');
  function closeNav() { if (!toggle || !nav) return; nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open));
    });
    qa('a', nav).forEach(function (a) { a.addEventListener('click', closeNav); });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target) && !toggle.contains(e.target)) closeNav(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { closeNav(); toggle.focus(); } });
    window.addEventListener('resize', function () { if (window.innerWidth > 1119) closeNav(); }, { passive: true });
  }
  var here = window.location.pathname.replace(/index\.html$/, '');
  qa('.main-nav a').forEach(function (a) { if (a.getAttribute('href') === here && here !== '/') a.setAttribute('aria-current', 'page'); });
  var year = q('#year'); if (year) year.textContent = String(new Date().getFullYear());

  /* Any [data-close-dialog] closes its dialog */
  document.addEventListener('click', function (e) {
    var closer = e.target && e.target.closest ? e.target.closest('[data-close-dialog]') : null;
    if (!closer) return;
    var dialog = closer.closest('dialog'); if (dialog && dialog.open) dialog.close();
  });

  /* Open-now line, computed in Chicago time from the owner's saved hours */
  function chicagoNow() {
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date());
    var get = function (t) { var p = parts.find(function (x) { return x.type === t; }); return p ? p.value : ''; };
    var days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { day: days[get('weekday')], date: get('year') + '-' + get('month') + '-' + get('day'), time: get('hour') + ':' + get('minute') };
  }
  function openStatus() { return openStatusAt(catalog, chicagoNow()); }
  function refreshOpenStatus() {
    var status = document.documentElement.hasAttribute('data-weather-closed')
      ? {open:false, text:'Closed for weather'}
      : openStatus();
    if (!status) return;
    qa('[data-open-status]').forEach(function (el) {
      el.textContent = status.text;
      el.setAttribute('data-open', String(status.open));
      el.hidden = false;
    });
  }
  refreshOpenStatus();
  document.addEventListener('bubblelane:operating-status', refreshOpenStatus);
  document.addEventListener('visibilitychange', refreshOpenStatus);
  window.addEventListener('focus', refreshOpenStatus);
  window.setInterval(refreshOpenStatus, 30000);

  /* Inside & Out vehicle size switch: prices follow the saved size supplements */
  var size = q('#vehicle-size');
  function money(c) { return '$' + (c / 100).toFixed(2); }
  function renderSizes() {
    if (!size || !catalog) return;
    var extra = size.value === '499' ? catalog.extras.suv : size.value === '999' ? catalog.extras.large : 0;
    qa('[data-size-price]').forEach(function (el) {
      var svc = catalog.services[el.getAttribute('data-size-price')];
      if (svc && typeof svc.price === 'number') el.textContent = money(svc.price + extra);
    });
    qa('[data-size-label]').forEach(function (el) { el.textContent = size.value === '499' ? 'SUV / crossover' : size.value === '999' ? '3-row, pickup or van' : 'sedan'; });
    qa('[data-request][data-size-aware]').forEach(function (el) { el.setAttribute('data-request-size', size.value); });
  }
  if (size) { size.addEventListener('change', renderSizes); renderSizes(); }

  /* Work gallery: the owner-managed photos, labelled with the service shown */
  var grid = q('#work-grid');
  var lightbox = q('#photo-dialog'), lightboxImage = q('#photo-dialog-image'), lightboxCaption = q('#photo-dialog-caption');
  function sameOrigin(value) {
    try { var u = new URL(value, window.location.origin + '/'); return u.origin === window.location.origin ? u.href : ''; } catch (e) { return ''; }
  }
  function openPhoto(photo) {
    if (!lightbox || typeof lightbox.showModal !== 'function') { window.open(photo.full, '_blank', 'noopener'); return; }
    lightboxImage.src = photo.full; lightboxImage.alt = photo.alt;
    lightboxCaption.textContent = photo.caption;
    lightbox.showModal();
  }
  function renderGallery(photos) {
    var limit = Number(grid.getAttribute('data-limit') || 8), more = q('#work-more');
    grid.replaceChildren();
    photos.forEach(function (raw, index) {
      var url = sameOrigin(raw.url); if (!url) return;
      var sources = Array.isArray(raw.sources) ? raw.sources.filter(function (s) { return s && sameOrigin(s.url) && s.width > 0; }) : [];
      var parts = splitCaption(raw.caption);
      var photo = { full: sources.length ? sameOrigin(sources[sources.length - 1].url) : url, alt: String(raw.alt || raw.caption || 'Customer vehicle cleaned at Bubble Lane'), caption: String(raw.caption || '') };
      var figure = document.createElement('figure'); figure.className = 'work-item';
      if (index >= limit) figure.hidden = true;
      var button = document.createElement('button'); button.type = 'button';
      button.setAttribute('aria-label', 'Enlarge photo: ' + (photo.caption || photo.alt));
      var img = document.createElement('img');
      img.src = sources.length ? sameOrigin(sources[0].url) : url;
      if (sources.length) { img.srcset = sources.map(function (s) { return sameOrigin(s.url) + ' ' + s.width + 'w'; }).join(', '); img.sizes = '(min-width: 1100px) 22vw, (min-width: 720px) 31vw, 47vw'; }
      img.alt = photo.alt; img.loading = 'lazy'; img.decoding = 'async';
      img.width = raw.width || 1200; img.height = raw.height || 1600;
      button.append(img);
      button.addEventListener('click', function () { openPhoto(photo); });
      var cap = document.createElement('figcaption');
      cap.append(document.createTextNode(parts.subject));
      if (parts.service) { cap.append(document.createElement('br')); var b = document.createElement('b'); b.textContent = parts.service; cap.append(b); }
      figure.append(button, cap); grid.append(figure);
    });
    if (more) {
      var hidden = qa('.work-item[hidden]', grid).length;
      more.hidden = !hidden;
      var btn = q('button', more);
      if (btn) { btn.textContent = 'Show all ' + photos.length + ' photos'; btn.onclick = function () { qa('.work-item[hidden]', grid).forEach(function (f) { f.hidden = false; }); more.hidden = true; }; }
    }
  }
  if (grid) {
    var note = q('#work-status');
    fetch('/api/hero-photos', { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (data) {
      var photos = Array.isArray(data && data.photos) ? data.photos : [];
      if (!photos.length) { if (note) { note.textContent = 'Photos of our latest work are on Instagram @bubblelaneautospa.'; note.hidden = false; } return; }
      renderGallery(photos); if (note) note.hidden = true;
    }).catch(function () { if (note) { note.textContent = 'Our photos couldn’t load right now. See our latest work on Instagram @bubblelaneautospa.'; note.hidden = false; } });
  }

  /* Mobile action bar: appears after the first screen, stays out of the way of the footer and dialogs */
  var bar = q('#action-bar'), hero = q('.journey, .page-hero'), footer = q('.site-footer');
  if (bar && 'IntersectionObserver' in window) {
    document.body.classList.add('has-action-bar');
    var heroVisible = true, footerVisible = false;
    var update = function () { var dialogOpen = !!q('dialog[open]'); bar.classList.toggle('is-visible', !heroVisible && !footerVisible && !dialogOpen); };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.target === hero) heroVisible = e.isIntersecting; if (e.target === footer) footerVisible = e.isIntersecting; });
      update();
    }, { rootMargin: '0px 0px -30% 0px' });
    if (hero) io.observe(hero); else heroVisible = false;
    if (footer) io.observe(footer);
    qa('dialog').forEach(function (d) { d.addEventListener('close', update); });
    document.addEventListener('click', function () { requestAnimationFrame(update); });
    update();
  }
  /* Scroll reveals */
  var revealables = qa('[data-reveal]');
  if (revealables.length && 'IntersectionObserver' in window) {
    var revealer = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); revealer.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealables.forEach(function (el) { revealer.observe(el); });
  } else revealables.forEach(function (el) { el.classList.add('is-in'); });

  /* Package stack: pick a layer, see what it adds */
  qa('.stack-wrap').forEach(function (wrap) {
    var slabs = qa('.slab', wrap).filter(function (b) { return !b.hidden; }), panels = q('.tier-panels', wrap);
    if (!slabs.length || !panels) return;
    panels.classList.add('is-stacked');
    function choose(tier, focusPanel) {
      slabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tier') === tier)); });
      qa('.tier-panel', panels).forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-tier') === tier); });
      // An add-on that the chosen package already includes says so instead of showing its price.
      qa('[data-included-with]', wrap.closest('.board-card') || document).forEach(function (row) {
        var price = q('[data-addon-price]', row); if (!price) return;
        if (!price.hasAttribute('data-price')) price.setAttribute('data-price', price.textContent);
        var included = row.getAttribute('data-included-with').split(' ').indexOf(tier) >= 0;
        price.textContent = included ? 'Included with ' + tier : price.getAttribute('data-price');
        row.classList.toggle('is-included', included);
      });
      if (focusPanel) { var live = q('.tier-panel.is-active h4', panels); if (live) { live.setAttribute('tabindex', '-1'); live.focus({ preventScroll: true }); } }
    }
    slabs.forEach(function (b) { b.addEventListener('click', function () { choose(b.getAttribute('data-tier'), true); }); });
    var wanted = panels.getAttribute('data-default');
    choose(slabs.some(function (b) { return b.getAttribute('data-tier') === wanted; }) ? wanted : slabs[0].getAttribute('data-tier'), false);
  });

  /* The moving banner runs on its own; its button pauses and resumes it. */
  qa('[data-marquee-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var banner = button.closest('[data-marquee]'), paused = !banner.classList.contains('is-paused');
      banner.classList.toggle('is-paused', paused);
      button.setAttribute('aria-pressed', String(paused));
      button.setAttribute('aria-label', paused ? 'Play the moving banner' : 'Pause the moving banner');
    });
  });
}());
