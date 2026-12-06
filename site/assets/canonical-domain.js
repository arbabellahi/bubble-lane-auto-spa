(function () {
  'use strict';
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
