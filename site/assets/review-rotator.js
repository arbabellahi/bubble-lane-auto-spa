(function () {
  'use strict';
  var root = document.querySelector('#customer-reviews');
  if (!root) return;
  var slides = Array.from(root.querySelectorAll('.review-slide'));
  var controls = root.querySelector('.review-controls');
  var pause = root.querySelector('[data-review-pause]');
  var position = root.querySelector('#review-position');
  var announcement = root.querySelector('[data-review-announcement]');
  if (slides.length < 2 || !controls || !pause) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var index = 0, timer = 0, visible = false, hovered = false, focused = false;
  var userPaused = reduced.matches;
  function globalPaused() {
    return document.body.classList.contains('motion-paused') ||
      document.documentElement.classList.contains('motion-paused');
  }
  function show(next, manual) {
    index = (next + slides.length) % slides.length;
    slides.forEach(function (slide, i) { slide.hidden = i !== index; });
    position.textContent = (index + 1) + ' / ' + slides.length;
    if (manual && announcement) announcement.textContent =
      'Review ' + (index + 1) + ' of ' + slides.length + '. ' +
      slides[index].querySelector('figcaption strong').textContent + '. ' +
      slides[index].querySelector('blockquote').textContent;
  }
  function sync() {
    window.clearTimeout(timer); timer = 0;
    var motionLocked = reduced.matches || globalPaused();
    var paused = userPaused || motionLocked;
    pause.disabled = motionLocked;
    pause.textContent = motionLocked ? 'Motion paused' : (paused ? 'Play' : 'Pause');
    pause.setAttribute('aria-label', motionLocked ? 'Review rotation paused by motion preference' : (paused ? 'Start review rotation' : 'Pause review rotation'));
    pause.setAttribute('aria-pressed', String(paused));
    if (!paused && visible && !hovered && !focused && !document.hidden) {
      timer = window.setTimeout(function () { show(index + 1, false); sync(); }, 9000);
    }
  }
  root.querySelector('[data-review-prev]').addEventListener('click', function () {
    userPaused = true; show(index - 1, true); sync();
  });
  root.querySelector('[data-review-next]').addEventListener('click', function () {
    userPaused = true; show(index + 1, true); sync();
  });
  pause.addEventListener('click', function () { userPaused = !userPaused; sync(); });
  root.addEventListener('mouseenter', function () { hovered = true; sync(); });
  root.addEventListener('mouseleave', function () { hovered = false; sync(); });
  root.addEventListener('focusin', function () { focused = true; sync(); });
  root.addEventListener('focusout', function (event) {
    if (!root.contains(event.relatedTarget)) { focused = false; sync(); }
  });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', function () { if (reduced.matches) userPaused = true; sync(); });
  if ('MutationObserver' in window) {
    var motionObserver = new MutationObserver(sync);
    motionObserver.observe(document.body, {attributes:true, attributeFilter:['class']});
    motionObserver.observe(document.documentElement, {attributes:true, attributeFilter:['class']});
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries.some(function (entry) { return entry.isIntersecting; }); sync();
    }, {threshold:.2}).observe(root);
  } else visible = true;
  controls.hidden = false;
  show(0, false); sync();
}());
