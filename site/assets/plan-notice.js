(function () {
  'use strict';
  var notice = document.querySelector('.plan-side-note');
  var hero = document.querySelector('#experience');
  var monthly = document.querySelector('#monthly');
  var visit = document.querySelector('#visit');
  var dialog = document.querySelector('#request-dialog');
  if (!notice || !hero || !monthly || !visit || !window.IntersectionObserver) return;

  var desktop = window.matchMedia('(min-width: 1280px)');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var heroPassed = false;
  var monthlyVisible = false;
  var visitReached = false;
  var pageActive = true;
  var introPlayed = false;
  var focusFrame = 0;

  function motionAllowed() {
    return !reduced.matches && !document.body.classList.contains('motion-paused') &&
      !document.documentElement.classList.contains('motion-paused');
  }

  function updateNotice() {
    var available = desktop.matches && pageActive && !document.hidden && !(dialog && dialog.open);
    // Keep the link visible while it owns keyboard focus, even at its destination.
    var show = available && (notice.contains(document.activeElement) || (heroPassed && !monthlyVisible && !visitReached));
    notice.setAttribute('data-plan-notice-visible', String(show));
    if (!show || !motionAllowed()) notice.classList.remove('plan-note-intro');
    else if (!introPlayed) {
      introPlayed = true;
      notice.classList.add('plan-note-intro');
    }
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.target === hero) heroPassed = entry.boundingClientRect.top < 0 && entry.intersectionRatio <= .65;
      if (entry.target === monthly) monthlyVisible = entry.isIntersecting;
      if (entry.target === visit) visitReached = entry.isIntersecting || entry.boundingClientRect.top < 0;
    });
    updateNotice();
  }, { threshold: [0, .65, 1] });
  [hero, monthly, visit].forEach(function (section) { observer.observe(section); });

  function listen(query) {
    if (query.addEventListener) query.addEventListener('change', updateNotice);
    else query.addListener(updateNotice);
  }
  listen(desktop);
  listen(reduced);
  notice.addEventListener('focusin', updateNotice);
  notice.addEventListener('focusout', function () {
    if (focusFrame) window.cancelAnimationFrame(focusFrame);
    focusFrame = window.requestAnimationFrame(function () { focusFrame = 0; updateNotice(); });
  });
  notice.addEventListener('animationend', function (event) {
    if (event.animationName === 'plan-note-arrival') notice.classList.remove('plan-note-intro');
  });
  document.addEventListener('visibilitychange', updateNotice);
  window.addEventListener('pagehide', function () {
    pageActive = false;
    if (focusFrame) window.cancelAnimationFrame(focusFrame);
    focusFrame = 0;
    updateNotice();
  });
  window.addEventListener('pageshow', function () { pageActive = true; updateNotice(); });
  if (window.MutationObserver) {
    var stateObserver = new MutationObserver(updateNotice);
    stateObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    stateObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (dialog) stateObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  updateNotice();
}());
