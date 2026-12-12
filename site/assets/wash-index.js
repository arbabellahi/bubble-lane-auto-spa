(() => {
  const strip = document.getElementById('wash-index');
  if (!strip) return;
  const suggestions = {
    'recent-snow': ['Recent snow near Addison', 'Snow was reported at O’Hare in the past 72 hours. If you see road salt on your car, an exterior wash can rinse it away.', 'See exterior washes', '/express-wash/'],
    'rain-ahead': ['Rain in the Addison forecast', 'Rain is possible in the next 24 hours. Our team can still clean the inside.', 'See Inside & Out', '/inside-out-car-wash/'],
    'dry-window': ['A good window for a wash', 'The Addison hourly forecast shows a low chance of precipitation over the next 24 hours.', ...(strip.dataset.offers === 'yes' ? ['See wash offers', '/#offer'] : ['See prices', '/#prices'])],
  };
  fetch('/api/wash-index', {credentials: 'omit'}).then(async response => {
    if (response.status !== 200) return;
    const data = await response.json();
    if (!Object.prototype.hasOwnProperty.call(suggestions, data.condition)) return;
    const age = Date.now() - Date.parse(data.checkedAt);
    if (!Number.isFinite(age) || age < -60000 || age > 3 * 60 * 60 * 1000) return;
    const [title, detail, label, href] = suggestions[data.condition];
    const action = strip.querySelector('[data-wash-action]');
    strip.querySelector('[data-wash-title]').textContent = title;
    strip.querySelector('[data-wash-detail]').textContent = detail;
    action.textContent = label;
    action.href = href;
    const checked = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}).format(new Date(data.checkedAt));
    strip.querySelector('[data-wash-source]').textContent = `National Weather Service data · Checked ${checked} CT`;
    strip.hidden = false;
  }).catch(() => {});
})();
