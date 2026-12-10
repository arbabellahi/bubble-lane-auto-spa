/* The wash journey on the homepage.
   Scrolling moves one number (the journey position). Chapters, pins and the 3D car all
   follow it. Without scripts, with reduced motion, or without WebGL the same chapters
   are shown as a simple column with still images, so nothing is lost. */
(function () {
  'use strict';
  function smooth(t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }
  // scroll: pixels scrolled into the journey; span: scrollable pixels; stops: chapter count.
  // Each chapter holds for a moment, then eases into the next.
  function positionFor(scroll, span, stops) {
    if (!(span > 0) || stops < 2) return 0;
    var raw = Math.min(1, Math.max(0, scroll / span)) * (stops - 1);
    if (raw >= stops - 1) return stops - 1;
    var i = Math.floor(raw);
    return i + smooth((raw - i - 0.16) / 0.72);
  }
  function scrollFor(index, span, stops) { return stops < 2 ? 0 : (index / (stops - 1)) * span; }
  // Which way a pin's label points. It keeps its preferred side unless that would run off the stage.
  function pinDirection(x, width, below, prefer) {
    var left = prefer === 'left' ? x > width * 0.34 : prefer === 'right' ? x > width * 0.82 : x > width * 0.6;
    return (below ? 'down' : '') + (below && left ? '-' : '') + (left ? 'left' : '');
  }
  // Which presentation a window gets. Wide: the copy sits beside the car. Tall: the copy sits under it.
  // A window too short to hold both gets the simple column of chapters instead of the pinned stage.
  function layoutFor(width, height) {
    var mode = width >= 900 && width / height > 1.05 ? 'wide' : 'tall';
    return { mode: mode, live: width >= 300 && height >= (mode === 'wide' ? 560 : 530) };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { positionFor: positionFor, scrollFor: scrollFor, pinDirection: pinDirection, layoutFor: layoutFor };
  if (typeof document === 'undefined') return;

  var journey = document.querySelector('.journey[data-journey]');
  if (!journey) return;
  // A stop can be switched off in the owner's settings (it is then served with the hidden attribute).
  function shown(el) { return !el.hidden; }
  var chapters = Array.prototype.slice.call(journey.querySelectorAll('.chapter')).filter(shown);
  // Each chapter names the position of its scene in the 3D journey.
  var scenes = chapters.map(function (c) { return Number(c.getAttribute('data-chapter')); });
  var canvas = journey.querySelector('.journey-canvas');
  var poster = journey.querySelector('.journey-poster img');
  var links = Array.prototype.slice.call(journey.querySelectorAll('.journey-nav a')).filter(shown);
  var pins = Array.prototype.slice.call(journey.querySelectorAll('.pin'));
  var bar = journey.querySelector('.journey-progress i');
  var motionButton = journey.querySelector('[data-motion-toggle]');
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var stops = chapters.length;
  var root = document.documentElement;
  // The pinned stage is sized in svh; browsers without that unit get the simple column.
  var svh = !!(window.CSS && window.CSS.supports && window.CSS.supports('height', '1svh'));
  if (stops < 2 || reduce.matches || !svh || !('IntersectionObserver' in window) || !window.requestAnimationFrame) { root.removeAttribute('data-stage'); return; }
  window.blJourneyStarted = true;

  journey.style.setProperty('--stops', String(stops));
  var top = 0, span = 1, active = -1, pos = 0, frame = 0, wash = null, ready = false, visible = true, paused = false, live = false, mode = '';
  var stills = journey.getAttribute('data-stills'), version = journey.getAttribute('data-version') || '1';
  function measure() { var r = journey.getBoundingClientRect(); top = r.top + window.scrollY; span = Math.max(1, journey.offsetHeight - window.innerHeight); }
  function still(i) { return stills + '/' + mode + '-' + scenes[i] + '.webp?v=' + version; }
  function scene(p) { var i = Math.min(stops - 2, Math.floor(p)); return scenes[i] + (scenes[i + 1] - scenes[i]) * (p - i); }
  function showStill(i) {
    if (!poster || !stills) return;
    var next = still(i); if (poster.getAttribute('src') === next) return;
    var list = poster.parentNode.querySelectorAll('source'); for (var n = 0; n < list.length; n++) list[n].parentNode.removeChild(list[n]);
    poster.setAttribute('src', next);
  }
  // On tall screens the car is fitted into the part of the stage above the active chapter's copy.
  var header = document.querySelector('.site-header'), stage = journey.querySelector('.journey-stage'), bandBottom = 0;
  var copyLayer = journey.querySelector('.journey-chapters');
  if (copyLayer) copyLayer.addEventListener('scroll', function () { if (copyLayer.scrollTop || copyLayer.scrollLeft) { copyLayer.scrollTop = 0; copyLayer.scrollLeft = 0; } });
  function frameCar(immediate) {
    if (!wash || !wash.setFrame || mode !== 'tall' || active < 0) return;
    var body = chapters[active].querySelector('.chapter-body'), box = stage.getBoundingClientRect();
    if (!body || !box.height) return;
    var topEdge = ((header ? header.offsetHeight : 0) + (window.innerWidth < 600 ? 10 : 40)) / box.height, bottomEdge = (body.getBoundingClientRect().top - box.top - 10) / box.height;
    wash.setFrame(topEdge, bottomEdge, immediate);
    bandBottom = bottomEdge * box.height;
  }
  function setActive(i) {
    active = i;
    journey.setAttribute('data-scene', String(scenes[i]));
    journey.setAttribute('data-side', chapters[i].getAttribute('data-side') || 'left');
    chapters.forEach(function (c, n) { c.classList.toggle('is-active', n === i); c.classList.toggle('is-past', n < i); });
    links.forEach(function (a, n) { a.classList.toggle('is-current', n === i); if (n === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
    // Until the 3D scene is ready (or if it never is), the poster shows this chapter's still.
    if (!ready) showStill(i);
    if (!wash) pins.forEach(function (p) { p.classList.remove('is-on'); });
    frameCar(false);
  }
  function update() {
    frame = 0;
    if (!live) return;
    pos = positionFor(window.scrollY - top, span, stops);
    var i = Math.round(pos);
    if (i !== active) setActive(i);
    if (wash) wash.setPosition(scene(pos));
    if (bar) bar.style.setProperty('--p', (pos / (stops - 1)).toFixed(4));
  }
  function request() { if (!frame) frame = window.requestAnimationFrame(update); }
  function go(i, smoothScroll) { window.scrollTo({ top: Math.round(top + scrollFor(i, span, stops)) + 1, behavior: smoothScroll ? 'smooth' : 'instant' }); }
  function sync() { if (!wash) return; if (live && visible && !document.hidden) wash.start(); else wash.stop(); }
  // Runs at start and whenever the window changes shape (rotation, resize, split view).
  // A hidden probe reports the small-viewport height (100svh), the unit the stage is sized in.
  var probe = document.createElement('div'), decidedW = 0, decidedS = -1;
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  journey.appendChild(probe);
  function arrange() {
    var w = window.innerWidth, h = window.innerHeight, next = layoutFor(w, h);
    // A phone toolbar sliding in or out changes the window height but not the small-viewport height the
    // stage is sized in, so the presentation must not flip. A real resize changes both and is decided again.
    var small = probe.offsetHeight;
    if (mode && w === decidedW && small === decidedS) next = { mode: mode, live: live };
    else { decidedW = w; decidedS = small; }
    pins.forEach(function (p) { p.labelWidth = 0; });
    if (next.mode !== mode) { mode = next.mode; if (wash && wash.setLayout) wash.setLayout(mode); if (!ready && active >= 0) showStill(active); }
    if (next.live !== live) {
      live = next.live;
      if (!live) { active = -1; journey.removeAttribute('data-scene'); journey.removeAttribute('data-side'); showStill(0); }
    }
    // The stylesheet reads this: html[data-stage="wide|tall"] pins the stage; without it the chapters are a plain column.
    if (live) root.setAttribute('data-stage', mode); else root.removeAttribute('data-stage');
    measure(); sync();
    if (live) { update(); frameCar(false); }
    if (live && wantBoot && !booted) boot();
  }

  links.forEach(function (a, n) { a.addEventListener('click', function (e) { if (!live) return; e.preventDefault(); go(n, true); }); });
  // Keyboard and screen-reader users: focusing anything in a chapter brings that chapter on stage.
  chapters.forEach(function (c, n) { c.addEventListener('focusin', function () { if (live && n !== active) go(n, false); }); });
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', arrange, { passive: true });
  window.addEventListener('load', function () { measure(); request(); });
  arrange();
  // Deep links such as /#stop-2 land on the right chapter.
  var hash = /^#stop-(\d)$/.exec(window.location.hash), landing = hash ? scenes.indexOf(Number(hash[1])) : -1; if (live && landing > 0) go(landing, false);

  function placePins(list) {
    // Labels low on the stage point up, away from the copy (which sits under the car on tall screens).
    var byId = {}, width = canvas.clientWidth, tall = mode !== 'wide';
    var floor = tall && bandBottom ? bandBottom - 70 : canvas.clientHeight * (tall ? 0.33 : 0.82);
    for (var k = 0; k < list.length; k++) byId[list[k].id] = list[k];
    for (var n = 0; n < pins.length; n++) {
      var pin = pins[n], h = byId[pin.getAttribute('data-pin')];
      var on = !!h && h.visible && !pin.hidden && Number(pin.getAttribute('data-chapter')) === scenes[active] && Math.abs(pos - active) < 0.22;
      pin.classList.toggle('is-on', on);
      if (!h || !on) continue;
      // On tall screens a label that would sit under the stop markers and pause button drops below its point.
      var ceiling = tall ? (header ? header.offsetHeight : 0) + 84 : 0;
      var dir = pinDirection(h.x, width, (pin.hasAttribute('data-below') || h.y < ceiling) && h.y < floor, pin.getAttribute('data-prefer'));
      pin.style.transform = 'translate(' + h.x.toFixed(1) + 'px,' + h.y.toFixed(1) + 'px)';
      pin.setAttribute('data-dir', dir);
      // Keep the whole label on the stage: slide it sideways when it would cross an edge.
      var label = pin.lastElementChild, w = pin.labelWidth || (pin.labelWidth = label.offsetWidth), gap = tall ? 22 : 46, edge = 8;
      var left = /left/.test(dir) ? h.x - gap - w : h.x + gap, shift = left < edge ? edge - left : left + w > width - edge ? width - edge - (left + w) : 0;
      label.style.setProperty('--sx', shift.toFixed(0) + 'px');
    }
  }
  // The engine and model are fetched once, and only while the pinned journey is showing.
  var wantBoot = false, booted = false;
  function boot() {
    wantBoot = true;
    var connection = navigator.connection || {};
    if (!live || booted || connection.saveData || !canvas) return;
    booted = true;
    function url(name) { return new URL(journey.getAttribute(name), document.baseURI).href; }
    import(url('data-engine')).then(function (mod) {
      if (!mod.supported()) return;
      wash = mod.createWash(canvas, { model: url('data-model'), layout: mode });
      wash.setPosition(scene(pos), true);
      frameCar(true);
      wash.setAmbient(!paused);
      wash.on('hotspots', placePins);
      sync();
      // The 3D scene is shown only while the model is loaded and the graphics context is alive (a browser
      // can drop the context after a long time in the background). Otherwise the stills carry on.
      var loaded = false, lost = false;
      var show = function () {
        ready = loaded && !lost && !!wash;
        journey.classList.toggle('is-3d', ready);
        if (motionButton) motionButton.hidden = !ready;
        if (!ready) { pins.forEach(function (p) { p.classList.remove('is-on'); }); if (active >= 0) showStill(active); }
      };
      canvas.addEventListener('webglcontextlost', function () { lost = true; show(); });
      canvas.addEventListener('webglcontextrestored', function () { lost = false; show(); });
      return wash.ready.then(function () { loaded = true; show(); }, function (error) { loaded = false; if (wash) wash.stop(); wash = null; show(); throw error; });
    }).catch(function () { if (wash) wash.stop(); wash = null; ready = false; journey.classList.remove('is-3d'); if (motionButton) motionButton.hidden = true; /* The stills stay in place. */ });
  }
  new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; sync(); }).observe(journey);
  document.addEventListener('visibilitychange', sync);
  // The pause control appears once there is motion to pause (when the 3D scene is ready).
  if (motionButton) {
    motionButton.addEventListener('click', function () {
      paused = !paused;
      motionButton.setAttribute('aria-pressed', String(paused));
      motionButton.textContent = paused ? 'Play motion' : 'Pause motion';
      document.documentElement.classList.toggle('motion-paused', paused);
      if (wash) wash.setAmbient(!paused);
    });
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(boot, { timeout: 1500 }); else window.setTimeout(boot, 400);
}());
