import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { comparePass } from '../site/assets/pass-savings.js';
import { renderPublicCatalog } from '../server/public-catalog.ts';
import defaults from '../server/business-defaults.json' with { type: 'json' };

test('all five plans compare every slider position at renewal and discount only the first-month pass fee', () => {
  for (const [name, single, cap] of [
    ['Basic Monthly', 'Basic Express', 8], ['Ultimate Monthly', 'Ultimate Express', 8],
    ['Silver Monthly', 'Silver', 4], ['Gold Monthly', 'Gold', 4], ['Diamond Monthly', 'Diamond', 4],
  ]) {
    for (let n = 1; n <= 8; n++) {
      const result = comparePass(defaults, name, n);
      const fee = defaults.services[name].price;
      const price = defaults.services[single].price;
      assert.equal(result.singleTotal, n * price);
      assert.equal(result.atRenewal, fee + Math.max(0, n - cap) * price);
      assert.equal(result.saved, result.singleTotal - result.atRenewal);
      assert.equal(result.firstMonth, result.atRenewal - Math.round(fee * defaults.offers.BUBBLE20.percent / 100));
    }
  }
});

test('saved price and offer edits, ties, losses, quote-only and unavailable options', () => {
  const c = structuredClone(defaults);
  c.services['Basic Express'].price = 1001;
  c.services['Basic Monthly'].price = 2002;
  c.offers.BUBBLE20.percent = 35;
  assert.equal(comparePass(c,'Basic Monthly',1).saved,-1001);
  assert.equal(comparePass(c,'Basic Monthly',2).saved,0);
  assert.equal(comparePass(c,'Basic Monthly',3).firstMonth,1301);
  c.offers.BUBBLE20.enabled = false;
  assert.equal(comparePass(c,'Basic Monthly',3).firstMonth,null);
  c.services['Basic Express'].price = null;
  assert.equal(comparePass(c,'Basic Monthly',3),null);
  c.services.Gold.enabled = false;
  assert.equal(comparePass(c,'Gold Monthly',3),null);
  c.services['Diamond Monthly'].enabled = false;
  assert.equal(comparePass(c,'Diamond Monthly',3),null);
  for (const count of [0,9,2.3]) assert.equal(comparePass(c,'Silver Monthly',count),null);
});

test('public pages preserve raw accessible prices before scripts and memberships includes one labelled calculator', () => {
  const source = readFileSync(new URL('../site/memberships/index.html', import.meta.url), 'utf8');
  const page = renderPublicCatalog(source,defaults,'/memberships/');
  assert.equal(page.match(/id="savings-visits"/g).length,1);
  assert.match(page,/for="savings-visits"/);
  assert.match(page,/type="range" min="1" max="8"/);
  assert.match(page,/id="savings-plan"/);
  assert.match(page,/customer-prices\.css/);
  assert.match(page,/price-tags\.js/);
  assert.match(page,/pass-savings\.js/);
  assert.match(page,/class="card-price">\$19\.99 /);
  const c = structuredClone(defaults);
  for(const name in c.services) if(name.endsWith(' Monthly')) c.services[name].enabled=false;
  assert.doesNotMatch(renderPublicCatalog(source,c,'/memberships/'),/id="pass-savings"/);
});
