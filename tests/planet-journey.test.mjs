import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../site/assets/planet-experience.js', import.meta.url), 'utf8');

// Run the shipped fallback/timeline code without WebGL or a network. Instrument
// closure state only inside this test copy; no testing API is shipped to users.
function journey() {
  let clock = 0, nextId = 0, scroll = 0, reads = 0, renders = 0;
  const frames = new Map(), events = new Map();
  class Element {
    attributes = new Map(); dataset = {}; textContent = ''; listeners = new Map();
    classes = new Set();
    classList = { contains: name => this.classes.has(name), add: name => this.classes.add(name),
      remove: name => this.classes.delete(name), toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
    style = { setProperty() {} };
    setAttribute(name, value) { this.attributes.set(name, value); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    addEventListener(name, callback) { this.listeners.set(name, callback); }
  }
  const root = new Element(), stage = new Element(), canvas = new Element(), sticky = new Element();
  root.getBoundingClientRect = () => { reads++; return { top: -scroll * 1000, height: 1800 }; };
  sticky.getBoundingClientRect = () => ({ height: 800 });
  const world = new Element(), wheels = [new Element(), new Element()], progress = new Element();
  wheels[0].setAttribute('transform', 'translate(-43 0)'); wheels[1].setAttribute('transform', 'translate(46 0)');
  root.querySelector = selector => ({ '#planet-fallback-world': world, '.journey-stage': sticky, '#journey-progress': progress }[selector] || null);
  root.querySelectorAll = selector => selector === '.journey-wheel' ? wheels : [];
  const document = { hidden: false, body: new Element(), documentElement: new Element(),
    currentScript: { src: 'https://bubblelaneautospa.com/assets/planet-experience.js' },
    querySelector: selector => ({ '#planet-experience': root, '#planet-stage': stage, '#planet-canvas': canvas }[selector] || null),
    querySelectorAll: () => [], addEventListener() {} };
  class Observer { observe() {} }
  const window = { innerHeight: 800, IntersectionObserver: Observer, ResizeObserver: Observer, MutationObserver: Observer,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (name, handler) => events.set(name, handler) };
  const sandbox = { document, window, URL, IntersectionObserver: Observer, ResizeObserver: Observer, MutationObserver: Observer,
    performance: { now: () => clock }, requestAnimationFrame: callback => { frames.set(++nextId, callback); return nextId; },
    cancelAnimationFrame: id => frames.delete(id) };
  const instrumented = source.replace(/\}\(\)\);\s*$/, `globalThis.inspectJourney = {
    timelineState, updateState, onScroll, syncLoop, paintState,
    get: () => ({ targetProgress, visualProgress, drive, state }),
    reset: (p, target=p) => { visualProgress=p; targetProgress=target; state=timelineState(p); drive=state.angle; chosenChapter=null; },
    active: value => { inView=value; }, reduced: value => { reduce=value; },
    renderer: callback => { renderScene=callback; }
  }; }());`);
  vm.runInNewContext(instrumented, sandbox);
  const api = sandbox.inspectJourney;
  api.renderer(() => renders++);
  function tick(ms=1000/60) { clock += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(clock)); }
  tick();
  return { api, root, world, wheels, document, frames, tick, setScroll: p => { scroll=p; },
    resetReads: () => { reads=0; }, reads: () => reads, renders: () => renders };
}

test('care stops hold position while the appropriate dirt clears', () => {
  const { api } = journey(), at = api.timelineState;
  for (const [start, end, angle] of [[.08,.10,-.75],[.24,.28,0],[.47,.58,1.25],[.70,.79,2.45]]) {
    assert.equal(at(start).angle, angle); assert.equal(at(end).angle, angle);
  }
  assert.ok(at(0).exteriorDirt >= .5);
  assert.equal(at(.14).exteriorDirt, 1);
  assert.equal(at(.35).exteriorDirt, 0);
  assert.equal(at(.38).interiorDirt, 1, 'exterior wash must not clean the cabin');
  assert.ok(at(.53).interiorDirt > 0 && at(.53).interiorDirt < 1);
  assert.equal(at(.59).interiorDirt, 0);
  assert.ok(at(.38).cleanTrail > .9);
  assert.equal(at(.81).detailShine, 1);
});

test('journey is continuous, forward and reversible with native scroll', () => {
  const { api } = journey(), at = api.timelineState;
  let prior = at(0);
  for (let i=1; i<=1000; i++) {
    const current=at(i/1000);
    assert.ok(current.angle >= prior.angle, 'forward scrolling cannot turn the road backward');
    assert.ok(current.angle-prior.angle < .04, 'no discontinuous station jumps');
    for (const key of ['exteriorDirt','interiorDirt','foam','cabinOpen','detailShine','mudSpray','cleanTrail']) assert.ok(current[key]>=0 && current[key]<=1);
    prior=current;
  }
  const remembered=JSON.stringify(at(.53));
  at(.9); at(.1);
  assert.equal(JSON.stringify(at(.53)),remembered, 'returning scroll restores the same care state');
  api.reset(.53); api.updateState(10);
  assert.equal(api.get().visualProgress,.53,'idle time does not drive the car');
});

test('scroll follow settles promptly and is refresh-rate independent', () => {
  const samples=[];
  for (const fps of [30,60,120]) {
    const { api }=journey(); api.reset(0,.96);
    for(let frame=0;frame<fps;frame++)api.updateState(1/fps);
    samples.push(api.get().visualProgress);
    assert.ok(.96-api.get().visualProgress<.001,'full-story jump settles within one second');
    api.reset(.96,0);
    for(let frame=0;frame<fps;frame++)api.updateState(1/fps);
    assert.ok(api.get().visualProgress<.001,'return-to-top follows just as promptly');
  }
  assert.ok(Math.max(...samples)-Math.min(...samples)<1e-12);
});

test('fallback road and wheel rotations agree with a right-facing car', () => {
  const h=journey(); h.api.reset(.265); h.api.paintState();
  assert.equal(h.world.getAttribute('transform'),'rotate(0.000 400 400)');
  h.api.reset(.53); h.api.paintState();
  assert.ok(h.world.getAttribute('transform').startsWith('rotate(-71.620 '));
  assert.ok(h.wheels[0].getAttribute('transform').startsWith('translate(-43 0) rotate('));
  assert.ok(Number(h.wheels[0].getAttribute('transform').match(/rotate\(([-\d.]+)/)[1])>0);
});

test('rapid scroll events share one layout read, and reduced motion does not loop', () => {
  const h=journey(); h.resetReads(); h.setScroll(.53);
  for(let i=0;i<100;i++)h.api.onScroll();
  assert.equal(h.reads(),0); assert.equal(h.frames.size,1);
  h.tick(); assert.equal(h.reads(),1); assert.equal(h.api.get().visualProgress,.53);
  h.api.active(true); h.api.reduced(true); h.setScroll(.745); h.api.onScroll(); h.tick();
  assert.equal(h.api.get().visualProgress,.745); assert.equal(h.frames.size,0);
});

test('idle decoration renders at 30 fps instead of display refresh', () => {
  const h=journey(); h.api.active(true); h.api.syncLoop();
  const before=h.renders();
  for(let i=0;i<120;i++)h.tick(1000/120);
  const draws=h.renders()-before;
  assert.ok(draws>=28 && draws<=31, `expected about 30 idle renders, got ${draws}`);
  h.document.hidden=true; h.api.syncLoop();
  assert.equal(h.frames.size,0);
});

test('shared bubble shader has instance colors on wash foam and both bubble meshes', () => {
  // Build the actual scene's particle meshes with its vendored Three r128.
  // That renderer reuses this material's colored program: a null instanceColor
  // on the first visible wash frame would crash its attribute-binding path.
  const vendorContext = {};
  vm.runInNewContext(readFileSync(new URL('../site/assets/vendor/three-r128.min.js', import.meta.url), 'utf8'), vendorContext);
  const THREE = vendorContext.THREE;
  const particleSource = source.slice(source.indexOf('  const bubMat='), source.indexOf('  const sparkGroup='));
  for (const smallScreen of [true, false]) {
    const context = { THREE, smallScreen, stage: new THREE.Group(), rnd: () => .5, TAU: Math.PI*2 };
    vm.runInNewContext(particleSource + '\nglobalThis.particles={bubbles,foam,cleanTrail,bubbleRims};', context);
    const { bubbles, foam, cleanTrail, bubbleRims } = context.particles;
    for (const mesh of [bubbles, foam, cleanTrail]) {
      assert.equal(mesh.material, bubbles.material);
      assert.equal(mesh.geometry, bubbles.geometry);
      assert.ok(mesh.instanceColor, 'every mesh sharing the shader must provide instanceColor');
      assert.equal(mesh.instanceColor.count, mesh.count);
      assert.equal(mesh.instanceColor.itemSize, 3);
    }
    const tint = new THREE.Color();
    for (let i=0; i<foam.count; i++) {
      foam.getColorAt(i,tint);
      for (const channel of ['r','g','b']) assert.ok(Math.abs(tint[channel]-bubbleRims[0][channel])<1e-6, 'foam keeps its original neutral rim');
    }
  }
});
