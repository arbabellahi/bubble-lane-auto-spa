import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../site/assets/planet-orbit.js', import.meta.url), 'utf8');
function simulate() {
  const handlers = {}, elements = new Map(), frames = new Map();
  let clock = 0, next = 0, reduced = false, inView, preferenceChanged;
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      dataset: {}, style: { setProperty() {} }, querySelector: element, querySelectorAll: () => [],
      setAttribute(name, value) { this[name] = value; }
    });
    return elements.get(selector);
  }
  const win = {IntersectionObserver: true, scrollY: 0, addEventListener(type, fn) { handlers[type] = fn; }};
  const doc = {hidden:false, querySelector: s => s === 'dialog[open]' ? null : element(s),
    addEventListener() {}, body: {matches: () => false}};
  vm.runInNewContext(script, {document: doc, window: win, URL, location: {href:'https://example.com/'},
    performance: {now: () => clock},
    matchMedia: () => ({get matches(){return reduced;}, addEventListener(type, fn){preferenceChanged=fn;}}),
    MutationObserver: class {observe(){}}, IntersectionObserver: class {constructor(fn){inView=fn;}observe(){}},
    requestAnimationFrame(fn) {frames.set(++next,fn);return next;}, cancelAnimationFrame(id){frames.delete(id);} });
  return {
    angle: () => parseFloat(element('#journey-orbit-car').transform.slice(7)),
    world: () => parseFloat(element('#planet-fallback-world').transform.slice(7)),
    tick(count) {for(let i=0;i<count;i++){clock+=1000/60;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(clock));}},
    scroll(y) {win.scrollY=y;handlers.scroll();},
    visible(value) {inView([{isIntersecting:value}]);},
    reduced(value) {reduced=value;preferenceChanged();}
  };
}
test('globe and car start unaided and scroll adds only a bounded forward boost', () => {
  const orbit=simulate(), idle=simulate();
  orbit.tick(60);idle.tick(60);
  assert.ok(orbit.angle()>0 && orbit.world()<65.89);
  const before=orbit.angle();
  for(let i=0;i<60;i++){orbit.scroll((i%2)*6000);orbit.tick(1);}
  idle.tick(60);
  assert.ok(orbit.angle()>idle.angle());
  assert.ok(orbit.angle()-before <= (idle.angle()-before)*1.8);
  orbit.tick(500);const settled=orbit.angle();orbit.tick(60);
  assert.ok(Math.abs(orbit.angle()-settled-before)<0.02);
});
test('motion stays still while offscreen or reduced motion is enabled and resumes without a jump', () => {
  const orbit=simulate();orbit.tick(20);const before=orbit.angle();
  orbit.visible(false);orbit.scroll(2000);orbit.tick(180);assert.equal(orbit.angle(),before);
  orbit.reduced(true);orbit.visible(true);orbit.tick(180);assert.equal(orbit.angle(),before);
  orbit.reduced(false);orbit.tick(1);assert.ok(orbit.angle()-before<0.2);
});
