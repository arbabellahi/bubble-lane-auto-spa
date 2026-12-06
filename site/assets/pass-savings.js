const plans = [
  { key: 'Basic Monthly', name: 'Basic Exterior', single: 'Basic Express' },
  { key: 'Ultimate Monthly', name: 'Ultimate Exterior', single: 'Ultimate Express' },
  { key: 'Silver Monthly', name: 'Silver Inside & Out', single: 'Silver', cap: 4 },
  { key: 'Gold Monthly', name: 'Gold Inside & Out', single: 'Gold', cap: 4 },
  { key: 'Diamond Monthly', name: 'Diamond Inside & Out', single: 'Diamond', cap: 4 },
];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dollars = cents => money.format(cents / 100);
const plural = (count, singular, multiple) => count === 1 ? singular : multiple;

export function comparePass(catalog, key, visits) {
  const plan = plans.find(plan => plan.key === key);
  if (!plan || !Number.isInteger(visits) || visits < 1 || visits > 8) return null;
  const pass = catalog.services[key];
  const wash = catalog.services[plan.single];
  if (!pass?.enabled || !wash?.enabled || !Number.isInteger(pass.price) || !Number.isInteger(wash.price)) return null;
  const extraVisits = Math.max(0, visits - (plan.cap ?? visits));
  const extraCost = extraVisits * wash.price;
  const atRenewal = pass.price + extraCost;
  const singleTotal = visits * wash.price;
  const offer = catalog.offers?.BUBBLE20;
  const firstMonth = offer?.enabled ? atRenewal - Math.round(pass.price * offer.percent / 100) : null;
  return { plan, extraVisits, perWash: wash.price, passFee: pass.price, atRenewal, singleTotal, firstMonth, saved: singleTotal - atRenewal };
}

function initializeCalculator() {
  const section = document.getElementById('pass-savings');
  if (!section) return;
  const catalog = JSON.parse(document.getElementById('business-catalog').textContent);
  const active = plans.filter(plan => catalog.services[plan.key]?.enabled);
  if (!active.length) return;
  const find = id => section.querySelector('#' + id);
  const select = find('savings-plan');
  const range = find('savings-visits');
  let key = document.querySelector('[data-monthly-plan][aria-pressed="true"]:not([hidden])')?.dataset.monthlyPlan ?? active[0].key;
  if (select) {
    for (const plan of active) select.add(new Option(plan.name, plan.key));
    select.value = key;
    select.addEventListener('change', () => { key = select.value; update(); });
  } else {
    document.addEventListener('bubblelane:monthly-plan', event => { key = event.detail; update(); });
  }
  function update() {
    const visits = Number(range.value);
    find('savings-count').textContent = visits + ' ' + plural(visits, 'time', 'times');
    range.setAttribute('aria-valuetext', visits + ' ' + plural(visits, 'wash', 'washes') + ' per month');
    const total = comparePass(catalog, key, visits);
    const first = find('savings-first');
    first.hidden = total?.firstMonth == null;
    first.textContent = '';
    find('savings-single').textContent = total ? dollars(total.singleTotal) : '—';
    find('savings-pass').textContent = total ? dollars(total.atRenewal) : '—';
    if (!total) {
      find('savings-difference').textContent = 'Ask the spa for a comparison for this pass.';
      find('savings-terms').textContent = '';
      return;
    }
    const { plan, perWash, passFee, extraVisits, saved } = total;
    const extraWashes = extraVisits + ' extra ' + plural(extraVisits, 'wash', 'washes') + ' at ' + dollars(perWash) + ' each.';
    const term = plan.cap
      ? 'Sedan rates. The ' + dollars(passFee) + ' pass includes four visits per billing month.' + (extraVisits ? ' The estimate includes ' + extraWashes : '')
      : 'The ' + dollars(passFee) + ' pass covers all ' + visits + ' ' + plural(visits, 'wash', 'washes') + '.';
    find('savings-terms').textContent = plan.name + ' · ' + dollars(perWash) + ' per single wash. ' + term + ' Up to one visit per day.';
    find('savings-difference').textContent = saved > 0 ? 'Save ' + dollars(saved) + ' with the pass.' : saved < 0 ? 'Single washes cost ' + dollars(-saved) + ' less.' : 'Both options cost the same.';
    if (total.firstMonth !== null) first.textContent = 'New members with BUBBLE20 pay ' + dollars(total.firstMonth) + ' for this first month' + (extraVisits ? ', including the extra washes' : '') + '.';
  }
  range.addEventListener('input', update);
  update();
  section.hidden = false;
}
if (typeof document !== 'undefined') initializeCalculator();
