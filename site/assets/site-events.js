(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var allowed = ['request_success', 'call_click', 'directions_click'];
  var pages = ['/', '/express-wash/', '/inside-out-car-wash/', '/auto-detailing/', '/memberships/', '/ceramic-coating/', '/window-tint/', '/paint-protection-film/', '/remote-starters/', '/engine-wash/', '/headlight-restoration/', '/dealers/', '/privacy/'];
  function pagePath() { var path = window.location.pathname.replace(/(?:index\.html)?\/?$/, '/'); return pages.includes(path) ? path : '/'; }
  function record(name) {
    if (!allowed.includes(name)) return;
    var event = { event: name, page: pagePath() };
    // A standard, non-personal event stream for an owner's future reporting setup.
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(event);
    document.dispatchEvent(new CustomEvent('bubblelane:measurement', {detail:event}));
    // A successful request is counted authoritatively on the server, exactly once.
    if (name === 'request_success') return;
    var payload = JSON.stringify(event);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/events', new Blob([payload], {type:'application/json'}))) return;
      if (typeof fetch === 'function') fetch('/api/events', {method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true,credentials:'same-origin'}).catch(function () {});
    } catch (_) { /* Measurement must never interrupt a call or directions. */ }
  }
  window.BubbleLaneEvents = {record:record};
  document.addEventListener('click', function (event) {
    var link = event.target && typeof event.target.closest === 'function' ? event.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (/^tel:/i.test(href)) record('call_click');
    else if (link.getAttribute('data-measure') === 'directions' || /^(?:https?:\/\/)?(?:www\.)?google\.com\/maps\/(?:search|dir)\//i.test(href) && !/query_place_id=/.test(href)) record('directions_click');
  });
}());
