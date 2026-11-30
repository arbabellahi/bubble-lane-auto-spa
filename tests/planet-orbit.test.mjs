import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../site/assets/planet-orbit.js', import.meta.url), 'utf8');
function simulate() {
  const handlers = {}, elements = new Map(), frames = new Map();
  let clock = 0, next = 0, reduced = false, paused = false, inView, preferenceChanged, bodyChanged;
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      dataset: {}, style: { setProperty() {} }, querySelector: element, querySelectorAll: () => [],
      setAttribute(name, value) { this[name] = value; }
    });
    return elements.get(selector);
  }
  const win = {IntersectionObserver: true, scrollY: 0, addEventListener(type, fn) { handlers[type] = fn; }};
  const doc = {hidden:false, querySelector: s => s === 'dialog[open]' ? null : element(s),
    addEventListener() {}, body: {matches: () => paused}};
  vm.runInNewContext(script, {document: doc, window: win, URL, location: {href:'https://example.com/'},
    performance: {now: () => clock},
    matchMedia: () => ({get matches(){return reduced;}, addEventListener(type, fn){preferenceChanged=fn;}}),
    MutationObserver: class {constructor(fn){bodyChanged=fn;}observe(){}}, IntersectionObserver: class {constructor(fn){inView=fn;}observe(){}},
    requestAnimationFrame(fn) {frames.set(++next,fn);return next;}, cancelAnimationFrame(id){frames.delete(id);} });
  return {
    angle: () => 65.89 - parseFloat(element('#planet-fallback-world').transform.slice(7)),
    carTransform: () => element('#journey-orbit-car').transform,
    phase: () => element('#planet-experience').dataset.journeyPhase,
    pause(value) {paused=value;bodyChanged();},
    world: () => parseFloat(element('#planet-fallback-world').transform.slice(7)),
    tick(count) {for(let i=0;i<count;i++){clock+=1000/60;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(clock));}},
    scroll(y) {win.scrollY=y;handlers.scroll();},
    visible(value) {inView([{isIntersecting:value}]);},
    reduced(value) {reduced=value;preferenceChanged();}
  };
}
test('globe starts unaided and scroll adds only a bounded forward boost', () => {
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

test('one full circuit brings every station past the stationary foreground car', () => {
  const orbit = simulate();
  const phases = new Set();
  for (let frame = 0; frame < 34 * 60; frame++) {
    phases.add(orbit.phase());
    assert.equal(orbit.carTransform(), undefined);
    orbit.tick(1);
  }
  assert.deepEqual([...phases], ['road', 'wash', 'interior', 'detail', 'finish']);
  assert.ok(Math.abs((orbit.angle() + 0.01) % 360) < 0.02);
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const carIndex = html.indexOf('id="planet-fallback-car" transform="translate(400 147)"');
  for (const id of ['planet-fallback-world', 'planet-fallback-vacuum', 'planet-fallback-handwash']) {
    const index = html.indexOf('id="' + id + '"');
    assert.ok(index >= 0 && index < carIndex, id + ' must paint behind the car');
  }
});

test('the user pause freezes the world and resumes in place', () => {
  const orbit = simulate();
  orbit.tick(60);
  orbit.pause(true);
  const stopped = orbit.world();
  orbit.tick(120);
  assert.equal(orbit.world(), stopped);
  orbit.pause(false);
  orbit.tick(1);
  assert.ok(orbit.world() < stopped && stopped - orbit.world() < 0.2);
});
