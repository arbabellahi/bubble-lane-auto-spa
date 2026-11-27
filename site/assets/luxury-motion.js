(function () {
  'use strict';

  function enhanceHero() {
    var hero = document.querySelector('.owner-showcase');
    if (!hero || hero.classList.contains('luxury-motion')) return;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    var visible = !window.IntersectionObserver;
    var pageActive = true;
    var pointerFrame = 0;
    var photoFrame = 0;
    var clientX = 0;
    var clientY = 0;
    var photo = hero.querySelector('#showcase-photo');

    var atmosphere = document.createElement('div');
    atmosphere.className = 'spa-atmosphere';
    atmosphere.setAttribute('aria-hidden', 'true');
    ['aqua', 'blue'].forEach(function (tone) {
      var glow = document.createElement('span');
      glow.className = 'spa-glow spa-glow--' + tone;
      atmosphere.appendChild(glow);
    });
    hero.insertBefore(atmosphere, hero.firstChild);
    hero.classList.add('luxury-motion');

    function canMove() {
      return pageActive && visible && !document.hidden && !reduced.matches &&
        !document.body.classList.contains('motion-paused') &&
        !document.documentElement.classList.contains('motion-paused');
    }

    function resetDepth() {
      if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      hero.style.removeProperty('--spa-pointer-x');
      hero.style.removeProperty('--spa-pointer-y');
    }

    function updateMotion() {
      var running = canMove();
      var state = String(running);
      if (hero.getAttribute('data-luxury-running') !== state) hero.setAttribute('data-luxury-running', state);
      if (running && !hero.hasAttribute('data-luxury-intro')) hero.setAttribute('data-luxury-intro', 'true');
      if (!running || !pointer.matches) resetDepth();
      if (!running && photo) {
        if (photoFrame) window.cancelAnimationFrame(photoFrame);
        photoFrame = 0;
        photo.classList.remove('spa-photo-arrived');
      }
    }

    function drawDepth() {
      pointerFrame = 0;
      if (!canMove() || !pointer.matches) return;
      var bounds = hero.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      var x = Math.max(-1, Math.min(1, (clientX - bounds.left) / bounds.width * 2 - 1));
      var y = Math.max(-1, Math.min(1, (clientY - bounds.top) / bounds.height * 2 - 1));
      hero.style.setProperty('--spa-pointer-x', (x * 8).toFixed(2) + 'px');
      hero.style.setProperty('--spa-pointer-y', (y * 8).toFixed(2) + 'px');
    }

    hero.addEventListener('pointermove', function (event) {
      if (!canMove() || !pointer.matches || event.pointerType === 'touch') return;
      clientX = event.clientX;
      clientY = event.clientY;
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(drawDepth);
    }, { passive: true });
    hero.addEventListener('pointerleave', resetDepth, { passive: true });
    hero.addEventListener('pointercancel', resetDepth, { passive: true });

    if (photo) photo.addEventListener('load', function () {
      photo.classList.remove('spa-photo-arrived');
      if (photoFrame) window.cancelAnimationFrame(photoFrame);
      photoFrame = 0;
      if (!canMove()) return;
      // Restart only on a completed image load, never in a continuous frame loop.
      void photo.offsetWidth;
      photoFrame = window.requestAnimationFrame(function () {
        photoFrame = 0;
        if (canMove()) photo.classList.add('spa-photo-arrived');
      });
    });

    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        updateMotion();
      }, { threshold: 0 }).observe(hero);
    }

    function listen(query) {
      if (query.addEventListener) query.addEventListener('change', updateMotion);
      else query.addListener(updateMotion);
    }
    listen(reduced);
    listen(pointer);
    document.addEventListener('visibilitychange', updateMotion);
    window.addEventListener('pagehide', function () { pageActive = false; updateMotion(); });
    window.addEventListener('pageshow', function () { pageActive = true; updateMotion(); });
    if (window.MutationObserver) {
      var observer = new MutationObserver(updateMotion);
      observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    updateMotion();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enhanceHero, { once: true });
  else enhanceHero();
}());
