import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../site/assets/planet-experience.js', import.meta.url), 'utf8');

// Run the shipped fallback/timeline code without WebGL or a network. Instrument
// closure state only inside this test copy; no testing API is shipped to users.
function journey({ search='' }={}) {
  let clock = 0, nextId = 0, scroll = 0, reads = 0, renders = 0;
  const frames = new Map(), events = new Map(), microtasks=[],scripts=[],warnings=[];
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
    removeEventListener(name, callback) { if(this.listeners.get(name)===callback)this.listeners.delete(name); }
    toggleAttribute(name,on) { if(on)this.setAttribute(name,'');else this.removeAttribute(name); }
  }
  const root = new Element(), stage = new Element(), canvas = new Element(), sticky = new Element();
  root.getBoundingClientRect = () => { reads++; return { top: -scroll * 1000, height: 1800 }; };
  sticky.getBoundingClientRect = () => ({ height: 800 });
  const world = new Element(), wheels = [new Element(), new Element()], progress = new Element();
  const book = new Element(), heading = new Element();
  const buttons=['road','wash','interior','detail','finish'].map(step=>{const button=new Element();button.dataset.journeyStep=step;return button;});
  wheels[0].setAttribute('transform', 'translate(-43 0)'); wheels[1].setAttribute('transform', 'translate(46 0)');
  root.querySelector = selector => ({ '#planet-fallback-world': world, '.journey-stage': sticky, '#journey-progress': progress, '#journey-book':book, '#showcase-heading':heading }[selector] || null);
  root.querySelectorAll = selector => selector === '.journey-wheel' ? wheels : selector==='[data-journey-step]'?buttons:[];
  const document = { hidden: false, body: new Element(), documentElement: new Element(),
    currentScript: { src: 'https://bubblelaneautospa.com/assets/planet-experience.js' },
    querySelector: selector => ({ '#planet-experience': root, '#planet-stage': stage, '#planet-canvas': canvas }[selector] || null),
    querySelectorAll: () => [], addEventListener() {}, createElement: () => new Element(), head:{append:element=>scripts.push(element)} };
  class Observer { observe() {} }
  const window = { innerWidth:1200,innerHeight: 800, location:{href:'https://bubblelaneautospa.com/'+search}, IntersectionObserver: Observer, ResizeObserver: Observer, MutationObserver: Observer,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (name, handler) => events.set(name, handler),get scrollY(){return scroll*1000;},scrollTo:({top})=>{scroll=top/1000;} };
  const sandbox = { document, window, URL, IntersectionObserver: Observer, ResizeObserver: Observer, MutationObserver: Observer,
    performance: { now: () => clock }, requestAnimationFrame: callback => { frames.set(++nextId, callback); return nextId; },
    cancelAnimationFrame: id => frames.delete(id), queueMicrotask:callback=>microtasks.push(callback),console:{warn:(...args)=>warnings.push(args)} };
  const instrumented = source.replace(/\}\(\)\);\s*$/, `globalThis.inspectJourney = {
    timelineState, updateState, onScroll, syncLoop, paintState, loadScene, initializeThree, failScene, resizeActiveScene,
    get: () => ({ targetProgress, visualProgress, drive, state }),
    graphicsState:()=>({renderer,sceneSuspended,contextLost,restoreQueued,restoreAttempts,sceneGeneration}),
    reset: (p, target=p) => { visualProgress=p; targetProgress=target; state=timelineState(p); drive=state.angle; chosenChapter=null; },
    active: value => { inView=value; }, reduced: value => { reduce=value; },
    renderer: callback => { renderScene=callback;sceneSuspended=false; },
    graphics:options=>{renderer={shadowMap:{},dispose:options.dispose||(()=>{})};renderScene=options.render||(()=>{});resizeScene=options.resize||(()=>{});restoreScene=options.restore||(()=>{});disposeScene=options.release||(()=>{});sceneSuspended=false;root.classList.add('planet-ready');root.dataset.sceneRenderer='webgl';root.dataset.sceneState='ready';},
    engine:engine=>{window.THREE=engine;}
  }; }());`);
  vm.runInNewContext(instrumented, sandbox);
  const api = sandbox.inspectJourney;
  api.renderer(() => renders++);
  function tick(ms=1000/60) { clock += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(clock)); }
  tick();
  return { api, root, world, wheels, document, canvas, buttons, book, heading, frames, tick, events,scripts,warnings,microtasks,flushMicrotasks:()=>{while(microtasks.length)microtasks.shift()();}, setScroll: p => { scroll=p; },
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

test('a direct chapter choice aligns the service text, action and artwork immediately', () => {
  const h=journey();h.api.active(true);h.api.reset(0);
  h.buttons.find(button=>button.dataset.journeyStep==='detail').listeners.get('click')({preventDefault(){}});
  assert.equal(h.api.get().visualProgress,.745);
  assert.equal(h.api.get().state.phase,'detail');
  assert.equal(h.api.get().state.angle,2.45);
  assert.equal(h.heading.textContent,'Care in every corner.');
  assert.equal(h.book.dataset.request,'Full Detail');
  assert.equal(h.root.dataset.mode,h.root.dataset.journeyPhase);
  // Returning by a chapter choice also restores its earlier dirt state.
  h.buttons[0].listeners.get('click')({preventDefault(){}});
  assert.equal(h.api.get().visualProgress,.03);
  assert.equal(h.book.dataset.request,'Not sure yet');
  assert.ok(h.api.get().state.exteriorDirt>.5);
  assert.equal(h.frames.size,1,'chapter selection must not start a second animation loop');
});

test('context loss keeps the SVG usable, restores the same renderer, and has a fixed recovery limit', () => {
  const h=journey();let disposed=0,released=0,draws=0,resizes=0,resourceRestores=0;
  h.api.graphics({render:()=>draws++,resize:force=>{assert.equal(force,true);resizes++;},restore:()=>resourceRestores++,dispose:()=>disposed++,release:()=>released++});
  h.api.active(true);h.setScroll(.53);h.api.reset(.53);h.api.paintState();
  const originalRenderer=h.api.graphicsState().renderer;
  const lost=h.canvas.listeners.get('webglcontextlost'),restored=h.canvas.listeners.get('webglcontextrestored');
  let prevented=0;
  for(let attempt=1;attempt<=2;attempt++){
    lost({preventDefault(){prevented++;}});
    assert.equal(h.root.dataset.sceneState,'awaiting-context');
    assert.equal(h.root.dataset.sceneRenderer,'svg');
    assert.equal(h.root.dataset.journeyPhase,'interior');
    assert.ok(h.world.getAttribute('transform').startsWith('rotate(-71.620 '));
    assert.equal(h.book.dataset.request,'Silver');
    assert.equal(disposed,0,'a recoverable context must not be disposed');
    const priorDraws=draws;h.tick();assert.equal(draws,priorDraws,'lost context must not render');
    restored();restored();assert.equal(h.microtasks.length,1,'duplicate restore events are coalesced');
    h.flushMicrotasks();
    assert.equal(h.api.graphicsState().renderer,originalRenderer,'restoration reuses the scene and renderer');
    assert.equal(h.root.dataset.sceneState,'ready');
    assert.equal(h.root.dataset.sceneRenderer,'webgl');
    assert.equal(h.api.graphicsState().restoreAttempts,attempt);
    assert.ok(draws>priorDraws,'a successful frame is required before reporting recovery');
    assert.equal(h.frames.size,1,'recovery must not create another animation loop');
  }
  lost({preventDefault(){prevented++;}});restored();h.flushMicrotasks();
  assert.equal(prevented,3);assert.equal(disposed,1);assert.equal(released,1);assert.equal(resizes,2);assert.equal(resourceRestores,2);
  assert.equal(h.root.dataset.sceneState,'fallback');assert.equal(h.root.dataset.sceneRenderer,'svg');
  assert.equal(h.api.graphicsState().renderer,null);
  const records=JSON.parse(h.root.dataset.sceneDiagnostics);
  assert.equal(records.at(-1).operation,'recovery-limit');
  assert.equal(records.at(-1).stage,'interior');assert.equal(records.at(-1).stop,'vacuum');
  assert.deepEqual(records.at(-1).viewport,{width:1200,height:800,dpr:1});
  assert.equal(records.filter(record=>record.outcome==='recovered').length,2);
});

test('a failed restoration stays in fallback and stale queued recovery cannot resurrect a disposed scene', () => {
  const h=journey();let disposed=0;
  h.api.graphics({render:()=>{throw new Error('Restore draw failed');},dispose:()=>disposed++});
  h.canvas.listeners.get('webglcontextlost')({preventDefault(){}});
  h.canvas.listeners.get('webglcontextrestored')();h.flushMicrotasks();
  assert.equal(h.root.dataset.sceneState,'fallback');assert.equal(disposed,1);
  let last=JSON.parse(h.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'render-exception');assert.equal(last.operation,'context-restore');
  assert.equal(last.error.message,'Restore draw failed');
  h.canvas.listeners.get('webglcontextrestored')();h.flushMicrotasks();assert.equal(disposed,1);

  h.api.graphics({dispose:()=>disposed++});
  h.canvas.listeners.get('webglcontextlost')({preventDefault(){}});
  h.canvas.listeners.get('webglcontextrestored')();
  h.api.failScene('asset-load',new Error('Asset unavailable'),'brand-texture');
  h.flushMicrotasks();
  assert.equal(h.root.dataset.sceneState,'fallback');assert.equal(h.api.graphicsState().renderer,null);
  assert.equal(disposed,2);
  last=JSON.parse(h.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'asset-load');
});

test('rendering and resize exceptions are discoverable while fallback keeps chapter navigation working', () => {
  const h=journey();h.api.active(true);h.api.graphics({render:()=>{throw new Error('Frame failed');}});
  h.api.syncLoop();h.tick(40);
  let last=JSON.parse(h.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'render-exception');assert.equal(last.operation,'frame');assert.equal(last.mode,'webgl');
  assert.equal(h.root.dataset.sceneRenderer,'svg');
  h.buttons.find(button=>button.dataset.journeyStep==='wash').listeners.get('click')({preventDefault(){}});
  assert.equal(h.root.dataset.journeyStop,'tunnel');assert.equal(h.book.dataset.request,'Basic Express');
  h.api.graphics({resize:()=>{throw new Error('Resize failed');}});h.api.resizeActiveScene();
  last=JSON.parse(h.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'render-exception');assert.equal(last.operation,'resize');
  for(let i=0;i<12;i++)h.api.failScene('asset-load',new Error('Asset unavailable'),'engine');
  assert.equal(JSON.parse(h.root.dataset.sceneDiagnostics).length,8,'diagnostic history is bounded');
});

test('initialization and engine asset failures are classified; SVG selection never loads WebGL', () => {
  const init=journey();init.api.engine({WebGLRenderer:class {constructor(){throw new Error('No graphics context');}}});init.api.loadScene();
  let last=JSON.parse(init.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'initialization');assert.equal(last.error.message,'No graphics context');
  assert.equal(init.root.dataset.sceneState,'fallback');
  init.api.loadScene();assert.equal(JSON.parse(init.root.dataset.sceneDiagnostics).length,1,'initialization must not repeat on re-entry');
  const asset=journey();asset.api.loadScene();assert.equal(asset.scripts.length,1);asset.scripts[0].onerror();
  last=JSON.parse(asset.root.dataset.sceneDiagnostics).at(-1);
  assert.equal(last.reason,'asset-load');assert.equal(last.operation,'engine');
  const svg=journey({search:'?scene=svg'});svg.api.loadScene();
  assert.equal(svg.scripts.length,0);assert.equal(svg.root.dataset.sceneState,'illustration');
  assert.equal(svg.root.dataset.sceneRenderer,'svg');assert.equal(svg.root.dataset.sceneReason,'requested-svg');
});

test('dialog pause, visibility and resize scheduling preserve the service state without extra loops', () => {
  const h=journey();h.api.active(true);h.setScroll(.745);h.api.reset(.745);h.api.syncLoop();
  h.document.body.classList.add('bubble-dialog-open');h.api.syncLoop();assert.equal(h.frames.size,0);
  assert.equal(h.api.get().state.phase,'detail');
  h.document.body.classList.remove('bubble-dialog-open');h.api.syncLoop();assert.equal(h.frames.size,1);
  h.events.get('pagehide')();assert.equal(h.frames.size,0);
  h.events.get('pageshow')();assert.equal(h.frames.size,1);
  for(let i=0;i<20;i++)h.events.get('resize')();assert.equal(h.frames.size,1);
  h.tick(40);assert.equal(h.api.get().state.phase,'detail');
  h.document.hidden=true;h.api.syncLoop();assert.equal(h.frames.size,0);
  h.document.hidden=false;h.api.syncLoop();assert.equal(h.frames.size,1);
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
