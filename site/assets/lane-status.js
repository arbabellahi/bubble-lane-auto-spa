(() => {
  const chip = document.getElementById('live-lane');
  if (!chip) return;
  const labels = { 'no-wait': 'Open · no wait', 'short-line': 'Open · short line', weather: 'Closed for weather' };
  let expiryTimer, active;
  function setWeatherClosure(closed) {
    if (document.documentElement.hasAttribute('data-weather-closed') === closed) return;
    document.documentElement.toggleAttribute('data-weather-closed', closed);
    document.dispatchEvent(new Event('bubblelane:operating-status'));
  }
  function clear() {
    setWeatherClosure(false);
    clearTimeout(expiryTimer);
    chip.hidden = true;
    chip.textContent = '';
    delete chip.dataset.lane;
  }
  function pause() {
    active?.abort();
    active = null;
    // A known closure remains valid until its expiry, including while offline.
    if (chip.dataset.lane !== 'weather') clear();
  }
  async function refresh() {
    if (document.hidden || navigator.onLine === false) { pause(); return; }
    if (active) return;
    const request = new AbortController();
    active = request;
    const timeout = setTimeout(() => request.abort(), 8000);
    const started = Date.now();
    try {
      const response = await fetch('/api/lane-status', {credentials:'omit',cache:'no-store',signal:request.signal});
      if (!response.ok) throw new Error('Lane status unavailable');
      const {status, validUntil} = await response.json();
      if (request !== active) return;
      const expires = Date.parse(validUntil);
      const serverTime = Date.parse(response.headers.get('Date'));
      const now = Date.now();
      // Use the server clock when supplied. HTTP Date has one-second precision.
      const lifetime = expires - (Number.isFinite(serverTime) ? serverTime + 1000 + now - started : now);
      if (!Object.hasOwn(labels, status) || !Number.isFinite(lifetime) || lifetime <= 0) { clear(); return; }
      clearTimeout(expiryTimer);
      if (chip.dataset.lane !== status) chip.textContent = labels[status];
      chip.dataset.lane = status;
      setWeatherClosure(status === 'weather');
      chip.hidden = false;
      expiryTimer = setTimeout(clear, lifetime);
    } catch {
      if (request === active && chip.dataset.lane !== 'weather') clear();
    } finally {
      clearTimeout(timeout);
      if (request === active) active = null;
    }
  }
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('offline', pause);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30000);
  refresh();
})();
