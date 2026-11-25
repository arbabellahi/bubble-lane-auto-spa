(function () {
  'use strict';
  if (window.location.hostname !== 'www.bubblelaneautospa.com') return;
  var canonical = new URL(window.location.href);
  canonical.protocol = 'https:';
  canonical.hostname = 'bubblelaneautospa.com';
  canonical.port = '';
  window.location.replace(canonical.href);
}());
