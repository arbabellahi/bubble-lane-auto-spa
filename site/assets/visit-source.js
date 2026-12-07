(function () {
  'use strict';
  // Remembers where this visit came from, for this browser tab only, so a request
  // can be tied to the Instagram or TikTok link that brought the visitor.
  //   - Reads only utm_source, utm_medium, utm_campaign, utm_content and the HOST
  //     of document.referrer. Never the rest of the referrer URL, never other
  //     query parameters, never the visitor's name, phone or email.
  //   - Keeps them in sessionStorage (gone when the tab closes). No cookies, no
  //     third-party analytics, no network request of its own.
  //   - The server checks every value again before saving it.
  var KEY = 'bl_visit_source';
  var TAGS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  var TAG_PATTERN = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
  var HOST_PATTERN = /^[a-z0-9](?:[a-z0-9.-]{0,98}[a-z0-9])?$/;

  // A campaign tag is a short label we chose, such as "instagram" or "ig-bio".
  // Anything else (spaces, @, slashes, very long text) is dropped, not trimmed,
  // so an email address or name pasted into a link is never kept.
  function tag(value) {
    var text = String(value == null ? '' : value).trim().toLowerCase();
    return TAG_PATTERN.test(text) ? text : '';
  }
  function host(value) {
    var text = String(value == null ? '' : value).trim().toLowerCase().replace(/^www\./, '');
    return HOST_PATTERN.test(text) ? text : '';
  }
  function isOwnHost(name) {
    return name === 'bubblelaneautospa.com' || /\.bubblelaneautospa\.com$/.test(name);
  }
  // Pure: what does this landing tell us? Only non-empty fields are returned.
  function parse(search, referrer, ownHost) {
    var found = {}, params;
    try { params = new URLSearchParams(search || ''); } catch (_) { params = new URLSearchParams(''); }
    TAGS.forEach(function (name) {
      var value = tag(params.get(name));
      if (value) found[name] = value;
    });
    var from = '';
    try { from = host(new URL(referrer).hostname); } catch (_) { from = ''; }
    // Moving between our own pages is not a source.
    if (from && !isOwnHost(from) && from !== host(ownHost)) found.referrer_host = from;
    return found;
  }
  function hasTags(value) { return TAGS.some(function (name) { return !!(value && value[name]); }); }
  function hasAny(value) { return hasTags(value) || !!(value && value.referrer_host); }
  // Tagged link beats an earlier visit; otherwise the first source of the visit stays.
  function choose(stored, found) {
    if (hasTags(found)) return found;
    if (hasAny(stored)) return stored;
    return found || {};
  }
  function clean(value) {
    var result = {};
    if (!value || typeof value !== 'object') return result;
    TAGS.forEach(function (name) { var item = tag(value[name]); if (item) result[name] = item; });
    var from = host(value.referrer_host);
    if (from && !isOwnHost(from)) result.referrer_host = from;
    return result;
  }
  if (typeof module === 'object' && module.exports) module.exports = { tag: tag, host: host, parse: parse, choose: choose, clean: clean };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var storage = null;
  try { storage = window.sessionStorage; storage.getItem(KEY); } catch (_) { storage = null; }
  var memory = {};
  function stored() {
    if (storage) {
      try { var raw = storage.getItem(KEY); if (raw) return clean(JSON.parse(raw)); } catch (_) { /* Treat unreadable data as empty. */ }
    }
    return memory;
  }
  function landing() { return parse(window.location.search, document.referrer, window.location.hostname); }
  function remember() {
    var next = choose(stored(), landing());
    memory = next;
    if (storage) { try { storage.setItem(KEY, JSON.stringify(next)); } catch (_) { /* Keep the in-page copy. */ } }
  }
  remember();
  // The request form reads this when a request is sent. An empty object means
  // direct, or a visit whose source was not available; the form sends nothing then.
  window.BubbleLaneSource = { get: function () { return choose(stored(), landing()); } };
}());
