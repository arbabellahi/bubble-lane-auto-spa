(function () {
  'use strict';
  // Lets the stylesheet stage scroll reveals only when scripts are running.
  document.documentElement.classList.add('js');
  // If the page script never starts (failed download), show everything instead of leaving reveal blocks hidden.
  document.addEventListener('DOMContentLoaded', function () { if (!window.blStarted) document.documentElement.classList.remove('js'); });
  // The home page's wash journey picks its layout before first paint, so the page does not jump.
  // 'wide': copy beside the car. 'tall': copy under it. '' (reduced motion, very short or old
  // browsers): a simple column of chapters. bl-journey.js keeps the attribute current on resize.
  function journeyMode() {
    var w = window.innerWidth, h = window.innerHeight;
    if (!w || !h || !('IntersectionObserver' in window) || !window.requestAnimationFrame) return '';
    // The pinned stage is sized in svh units.
    if (!(window.CSS && window.CSS.supports && window.CSS.supports('height', '1svh'))) return '';
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
    var mode = w >= 900 && w / h > 1.05 ? 'wide' : 'tall';
    return w >= 300 && h >= (mode === 'wide' ? 560 : 530) ? mode : '';
  }
  window.blJourneyMode = journeyMode;
  var mode = journeyMode();
  if (mode) {
    document.documentElement.setAttribute('data-stage', mode);
    // If the journey script never starts, fall back to the simple column instead of an empty stage.
    document.addEventListener('DOMContentLoaded', function () { if (!window.blJourneyStarted) document.documentElement.removeAttribute('data-stage'); });
  }
  var location = window.location;
  // Admin/auth/API hosts must stay where the signed-in session was established.
  if (/^\/(?:admin|api|media)(?:\/|$)|^\/(?:signin|signout)-with-chatgpt/.test(location.pathname)) return;
  var aliases = ['www.bubblelaneautospa.com', 'bubble-lane-auto-spa.browneucalyptus8.chatgpt.site'];
  var embedded = false;
  try { embedded = window.top !== window.self; } catch (_) { embedded = true; }
  if (!aliases.includes(location.hostname) || embedded) return;
  var canonical = new URL(location.href);
  canonical.protocol = 'https:'; canonical.hostname = 'bubblelaneautospa.com'; canonical.port = '';
  // Same-site fallback for dispatch layers that normalize the host before the Worker.
  window.location.replace(canonical.href);
}());
