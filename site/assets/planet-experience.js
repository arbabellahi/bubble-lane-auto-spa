/* Bubble Lane interactive service planet. Three.js r128 is self-hosted under vendor/.
   Progressive enhancement: the accessible service controls and SVG world work without WebGL. */
(function () {
'use strict';
const root = document.querySelector('#planet-experience');
const stageHost = document.querySelector('#planet-stage');
const canvas = document.querySelector('#planet-canvas');
if (!root || !stageHost || !canvas) return;
const scriptURL = document.currentScript && document.currentScript.src;
const vendorURL = new URL('vendor/three-r128.min.js', scriptURL || location.href).href;
const TAU = Math.PI * 2;
const A_T = 0;
const ANG = {express:-0.45, full:1.25, detail:2.45, passes:3.55, visit:4.65};
const stops = {
  express:{name:'Stay in. Shine on.', price:'From $9.99', description:'An exterior tunnel wash. Stay in your car; leave ready for the road.', action:'See Express prices', section:'#services', package:'basic'},
  full:{name:'We clean inside, too.', price:'From $34.99', description:'Inside & out, from the exterior to the vacuuming. Our team does the work. Sedan price.', action:'See inside & out prices', section:'#services', package:'silver'},
  detail:{name:'Hands-on. Head-turning.', price:'From $249.99', description:'Full detailing by appointment. Hand wash available by quote.', action:'See detailing', section:'#services', package:'detail'},
  passes:{name:'Make clean a habit.', price:'From $19.99/mo', description:'Exterior or inside & out plans. Take 20% off your first month with BUBBLE20.', action:'See monthly plans', section:'#monthly'},
  visit:{name:'Your local happy place.', price:'731 Addison Road', description:'Addison, IL. 10am–6pm every day except Tuesday.', action:'Plan your visit', section:'#visit'}
};
const stopButtons = Array.from(root.querySelectorAll('[data-planet-stop]'));
const washButton = root.querySelector('#planet-wash');
const washStatus = root.querySelector('#planet-wash-status');
const stopAction = root.querySelector('#planet-stop-action');
const fallbackWorld = root.querySelector('#planet-fallback-world');
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduce = reduceQuery.matches;
const smallScreen = window.matchMedia('(max-width:760px)').matches;
let drive = ANG.express, spd = 0, clean = 1, tier = null, run = null;
let selected = 'express', targetDrive = ANG.express, idle = true;
let seed = 11;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const wrap = a => {a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI;};
let sparkle = () => {}, renderScene = () => {}, resizeScene = () => {};
let THREE, renderer = null, loadStarted = false, pageActive = true, inView = false;
let frameID = 0, last = 0, elapsed = 0, lastPhase = '';
function motionAllowed() {
  return pageActive && !document.hidden && !reduce && inView &&
    !document.body.classList.contains('motion-paused') &&
    !document.documentElement.classList.contains('motion-paused') &&
    !document.body.classList.contains('page-hidden') &&
    !document.body.classList.contains('bubble-dialog-open') &&
    !document.querySelector('dialog[open]');
}
function announce(text) {if (washStatus && washStatus.textContent !== text) washStatus.textContent = text;}
function paintFallback() {
  if (fallbackWorld) fallbackWorld.setAttribute('transform', 'rotate('+(drive * 180 / Math.PI).toFixed(3)+' 400 400)');
  root.classList.toggle('planet-fallback-washing', Boolean(run));
}
function draw(dt, dd, inTunnel) {
  paintFallback();
  try { renderScene(dt, dd, inTunnel, elapsed); }
  catch (_) { failScene(); }
}
function failScene() {
  renderScene = () => {}; resizeScene = () => {};
  if (renderer) {try {renderer.dispose();} catch (_) {} renderer = null;}
  root.classList.remove('planet-ready'); root.classList.add('planet-unavailable');
  root.removeAttribute('aria-busy');
}
function syncLoop() {
  if (motionAllowed()) {if (!frameID) {last = performance.now(); frameID = requestAnimationFrame(frame);}}
  else {if (frameID) cancelAnimationFrame(frameID); frameID = 0; draw(0,0,false);}
}
function chooseStop(key, initiated) {
  if (!Object.prototype.hasOwnProperty.call(stops,key)) return;
  selected = key;
  const data = stops[key];
  stopButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.planetStop === key)));
  [['#planet-stop-name',data.name],['#planet-stop-price',data.price],['#planet-stop-description',data.description]].forEach(([selector,text]) => {const el=root.querySelector(selector); if(el)el.textContent=text;});
  if (stopAction) stopAction.textContent = data.action;
  root.dataset.planetActive = key;
  if (initiated) {idle = false; run = null; if (washButton) washButton.disabled = false; announce('');}
  targetDrive = ANG[key] + TAU * Math.round((drive - ANG[key]) / TAU);
  if (!motionAllowed()) {drive = targetDrive; draw(0,0,false);}
  syncLoop();
}
stopButtons.forEach(button => button.addEventListener('click', () => chooseStop(button.dataset.planetStop,true)));
if (stopAction) stopAction.addEventListener('click', () => {
  const data = stops[selected];
  if (data.package) document.dispatchEvent(new CustomEvent('bubblelane:package-chosen', {detail:{key:data.package}}));
  if (data.package && window.BubbleLanePackages) window.BubbleLanePackages.select(data.package);
  const target = document.querySelector(data.section);
  if (target) target.scrollIntoView({behavior:reduce || document.body.classList.contains('motion-paused') ? 'auto':'smooth',block:'start'});
  const heading = data.package ? document.querySelector('#package-title') : target && target.querySelector('h2');
  if (heading) {if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex','-1'); heading.focus({preventScroll:true});}
});
function startWash() {
  if (run) return;
  chooseStop('express',false); idle = false;
  if (!motionAllowed()) {drive = ANG.express; clean = 1; announce('Express wash: presoak, soft-cloth wash, then power air dry.'); draw(0,0,false); return;}
  let tunnelAngle = A_T + TAU * Math.ceil((drive + 0.25 - A_T) / TAU);
  if (tunnelAngle-drive > 5) {drive = tunnelAngle-0.65;}
  run = {from:drive, to:tunnelAngle+0.54, elapsed:0, duration:4.5};
  clean = 0.4; lastPhase = ''; if(washButton) washButton.disabled = true;
  announce('Rolling into the tunnel.'); syncLoop();
}
if (washButton) washButton.addEventListener('click',startWash);
function frame(now) {
  frameID = 0;
  if (!motionAllowed()) return;
  const dt = Math.min(0.04, Math.max(0,(now-last)/1000)); last=now; elapsed+=dt;
  const before = drive;
  if (run) {
    run.elapsed += dt;
    const p = Math.min(1,run.elapsed/run.duration), e=p*p*(3-2*p);
    drive = run.from+(run.to-run.from)*e;
    clean = Math.min(1,0.4+p*0.7);
    const phase=p<0.2?'Rolling into the tunnel.':p<0.6?'Presoak and soft-cloth wash.':p<0.93?'Rinse and power air dry.':'Ready for the road.';
    if(phase!==lastPhase){lastPhase=phase;announce(phase);}
    if(p>=1){run=null;targetDrive=drive;clean=1;sparkle();if(washButton)washButton.disabled=false;}
  } else if (idle) {drive += dt*0.055;}
  else {drive += (targetDrive-drive)*(1-Math.exp(-dt*3));}
  const dd=drive-before; spd=dt?dd/dt:0;
  draw(dt,dd,Boolean(run && Math.abs(wrap(drive-A_T))<0.27));
  if(motionAllowed()) frameID=requestAnimationFrame(frame);
}
function buildScene(renderer) {
  const R = 5;
  const C = h => new THREE.Color(h);
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0 }, o || {}));
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0x0c1550, 14, 26); scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const camBase = new THREE.Vector3(), look = new THREE.Vector3();
  const stage = new THREE.Group(); scene.add(stage);
  const world = new THREE.Group(); stage.add(world);
  renderer.shadowMap.enabled = !smallScreen;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // reflections for paint, glass and gems
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const eg = new THREE.SphereGeometry(20, 32, 16), ep = eg.attributes.position, ec = [];
  for (let i = 0; i < ep.count; i++) {
    const y = ep.getY(i) / 20;
    const c = y > 0.04 ? C('#6f8cff').lerp(C('#e4ebff'), (y - 0.04) / 0.96) : y > -0.03 ? C('#c6ff3d') : C('#060a22').lerp(C('#2b45c9'), Math.max(0, (y + 1) / 0.97));
    ec.push(c.r, c.g, c.b);
  }
  eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3));
  envScene.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const softbox = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  softbox.position.set(2, 14, 6); envScene.add(softbox);
  const env = pm.fromScene(envScene, 0.04).texture;

  // lights
  stage.add(new THREE.HemisphereLight(0xb9c7ff, 0x1a1f55, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  sun.position.set(4, 14, 8); sun.target.position.set(0, 5, 0);
  stage.add(sun, sun.target);
  sun.castShadow = !smallScreen; sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  const rimL = new THREE.DirectionalLight(0x7fa0ff, 0.45); rimL.position.set(-8, 4, -6); stage.add(rimL);

  const M = {
    white: std('#eef2ff', { roughness: 0.7 }),
    blue: std('#3d6bff', { roughness: 0.55 }),
    navy: std('#1b2a7a'),
    lime: std('#c6ff3d', { emissive: C('#5f8a00'), emissiveIntensity: 0.35, roughness: 0.5 }),
    pad: std('#1d2350', { roughness: 0.9 }),
    glass: std('#9cc0ff', { transparent: true, opacity: 0.22, roughness: 0.05, envMap: env, depthWrite: false }),
    warm: new THREE.MeshBasicMaterial({ color: '#ffc77a' }),
    win: new THREE.MeshBasicMaterial({ color: '#fff0c2' }),
    skin: std('#d9a679'), skin2: std('#a86f45')
  };
  const dv = new THREE.Vector3(), eu = new THREE.Euler();
  function place(o, a, b, r) {
    dv.set(Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b));
    o.position.copy(dv).multiplyScalar(r === undefined ? R - 0.03 : r);
    eu.set(b, 0, -a, 'ZYX'); o.quaternion.setFromEuler(eu);
    return o;
  }
  const BLD = { full: ANG.full - 0.4, detail: ANG.detail - 0.42, passes: ANG.passes - 0.4, visit: ANG.visit - 0.38 };
  function mk(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // canvas textures for signage
  const repaints = [];
  const DISP = '"Arial Black", Arial, sans-serif';
  function sign(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 4;
    const paintIt = () => { const g = cv.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); tx.needsUpdate = true; };
    paintIt(); repaints.push(paintIt); return tx;
  }
  function fit(g, text, maxW, size, weight) { let s = size; do { g.font = weight + ' ' + s + 'px ' + DISP; s -= 2; } while (g.measureText(text).width > maxW && s > 10); }
  const banner = (text, bg) => sign(1024, 256, (g, w, h) => {
    g.fillStyle = bg || '#3d6bff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c6ff3d'; g.fillRect(0, h - 28, w, 28);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, w - 90, 116, 900); g.fillText(text, w / 2, h / 2 - 12);
  });
  const pylonTex = sign(320, 1024, (g, w, h) => {
    g.fillStyle = '#3d6bff'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; fit(g, 'BUBBLE', w - 40, 76, 900); g.fillText('BUBBLE', w / 2, 170);
    g.fillStyle = '#c6ff3d'; fit(g, 'BUBBLE', w - 40, 76, 900); g.fillText('LANE', w / 2, 270);
    g.fillStyle = '#ffffff'; fit(g, 'AUTO SPA', w - 60, 40, 700); g.fillText('AUTO SPA', w / 2, 360);
    g.fillStyle = '#c6ff3d'; g.fillRect(40, 430, w - 80, 8);
    g.fillStyle = '#eef2ff'; ['SILVER', 'GOLD', 'DIAMOND'].forEach((t, i) => { fit(g, 'DIAMOND', w - 80, 40, 700); g.fillText(t, w / 2, 530 + i * 110); });
  });
  const doorTex = sign(256, 256, (g, w, h) => {
    g.fillStyle = '#e6ebfb'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8c2e6'; for (let y = 18; y < h; y += 30) g.fillRect(0, y, w, 5);
    g.fillStyle = '#3d6bff'; g.fillRect(0, h - 22, w, 22);
  });
  const streetTex = sign(512, 128, (g, w, h) => {
    g.fillStyle = '#2b4cff'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ADDISON RD', w - 60, 64, 700); g.fillText('ADDISON RD', w / 2, h / 2 + 2);
  });
  
  const faceMat = (tx, base) => [base, base, base, base, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }), base];

  // planet
  const pg = new THREE.IcosahedronGeometry(R, smallScreen ? 3 : 4), P = pg.attributes.position, v = new THREE.Vector3(), cols = [];
  const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const rd = n => Math.round(n * 1000) / 1000;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    const az = Math.abs(v.z), amp = az > 0.42 ? Math.min(1, (az - 0.42) / 0.25) : 0;
    const n = h3(rd(v.x), rd(v.y), rd(v.z));
    v.multiplyScalar(R + (n - 0.5) * 0.24 * amp);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  const pal = ['#2238a8', '#1e3299', '#2843bb', '#1b2c8c', '#243cae'], fc = new THREE.Vector3(), pc = new THREE.Color();
  for (let f = 0; f < P.count; f += 3) {
    fc.set(0, 0, 0);
    for (let k = 0; k < 3; k++) fc.add(v.fromBufferAttribute(P, f + k));
    fc.normalize();
    const r = h3(fc.x * 3.1, fc.y * 2.7, fc.z * 1.3), az = Math.abs(fc.z);
    let hex = pal[Math.floor(r * pal.length) % pal.length];
    if (az > 0.5 && r > 0.88) hex = '#1f8fa0'; else if (az > 0.5 && r < 0.07) hex = '#3b5ee0';
    pc.set(hex);
    for (let k = 0; k < 3; k++) cols.push(pc.r, pc.g, pc.b);
  }
  pg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const planet = new THREE.Mesh(pg, std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }));
  planet.receiveShadow = true; world.add(planet);

  const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 32, 20), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vN; void main(){ float i = pow(clamp(-vN.z, 0.0, 1.0), 2.0) * 2.0; gl_FragColor = vec4(0.38, 0.56, 1.0, 1.0) * i; }',
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
  }));
  stage.add(atm);

  // ring road
  const road = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 1.3, 180, 1, true), std('#141936', { roughness: 0.9, side: THREE.DoubleSide }));
  road.rotation.x = Math.PI / 2; road.receiveShadow = true; world.add(road);
  const curbG = new THREE.TorusGeometry(R + 0.065, 0.035, 6, 180);
  [-0.66, 0.66].forEach(z => { const m = new THREE.Mesh(curbG, M.white); m.position.z = z; world.add(m); });
  const dum = new THREE.Object3D();
  const dashN = 80, dashes = new THREE.InstancedMesh(box(0.22, 0.02, 0.05), M.lime, dashN);
  for (let i = 0; i < dashN; i++) { place(dum, i / dashN * TAU, 0, R + 0.065); dum.scale.set(1, 1, 1); dum.updateMatrix(); dashes.setMatrixAt(i, dum.matrix); }
  world.add(dashes);

  // car
  function makeCar(paintMat, glassMat) {
    const g = new THREE.Group(), wheels = [];
    const s = new THREE.Shape();
    s.moveTo(-0.84, 0.12); s.lineTo(0.8, 0.12); s.quadraticCurveTo(0.92, 0.14, 0.88, 0.27); s.lineTo(0.74, 0.38); s.lineTo(0.2, 0.43); s.lineTo(-0.6, 0.45); s.lineTo(-0.86, 0.4); s.lineTo(-0.84, 0.12);
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3, curveSegments: 8 });
    body.translate(0, 0, -0.36); mk(body, paintMat, 0, 0, 0, g);
    const w = new THREE.Shape();
    w.moveTo(0.22, 0.44); w.quadraticCurveTo(0.02, 0.66, -0.16, 0.66); w.lineTo(-0.38, 0.65); w.quadraticCurveTo(-0.58, 0.6, -0.66, 0.46); w.lineTo(0.22, 0.44);
    const cab = new THREE.ExtrudeGeometry(w, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 10 });
    cab.translate(0, 0, -0.3); mk(cab, glassMat, 0, 0, 0, g);
    mk(box(0.4, 0.035, 0.56), paintMat, -0.26, 0.675, 0, g);
    mk(box(1.5, 0.035, 0.85), M.lime, 0, 0.15, 0, g);
    mk(box(0.15, 0.03, 0.8), paintMat, -0.8, 0.6, 0, g);
    [-0.25, 0.25].forEach(z => mk(box(0.03, 0.14, 0.03), M.navy, -0.78, 0.52, z, g));
    const lamp = new THREE.MeshBasicMaterial({ color: '#f4ffd6' }), tail = new THREE.MeshBasicMaterial({ color: '#ff3b6b' });
    [-0.23, 0.23].forEach(z => { mk(box(0.05, 0.06, 0.16), lamp, 0.885, 0.28, z, g); mk(box(0.05, 0.05, 0.18), tail, -0.885, 0.33, z, g); });
    const tire = new THREE.CylinderGeometry(0.17, 0.17, 0.13, 18), hubG = new THREE.CylinderGeometry(0.1, 0.1, 0.135, 10);
    const tireM = std('#0f1226', { roughness: 0.6 }), hubM = std('#d3d9ea', { metalness: 0.8, roughness: 0.3, envMap: env });
    [[0.52, 0.38], [0.52, -0.38], [-0.52, 0.38], [-0.52, -0.38]].forEach(([x, z]) => {
      const wg = new THREE.Group(); wg.position.set(x, 0.17, z);
      mk(tire, tireM, 0, 0, 0, wg).rotation.x = Math.PI / 2;
      mk(hubG, hubM, 0, 0, 0, wg).rotation.x = Math.PI / 2;
      mk(box(0.19, 0.035, 0.14), M.lime, 0, 0, 0, wg);
      g.add(wg); wheels.push(wg);
    });
    return { g, wheels };
  }
  const paint = std('#3d6bff', { roughness: 0.2, metalness: 0.35, envMap: env });
  const glassCar = std('#0a0f2c', { roughness: 0.06, metalness: 0.9, envMap: env });
  const car = makeCar(paint, glassCar);
  car.g.position.set(0, R + 0.06, 0); stage.add(car.g);

  // tunnel wash, spans the road
  const tunnel = new THREE.Group();
  mk(box(2.3, 1.4, 0.14), M.white, 0, 0.48, -0.8, tunnel);
  const pane = new THREE.Mesh(box(2.2, 0.82, 0.03), M.glass); pane.position.set(0, 0.66, 0.8); tunnel.add(pane);
  [-1.1, 0, 1.1].forEach(x => mk(box(0.1, 1.4, 0.14), M.white, x, 0.48, 0.8, tunnel));
  mk(box(2.3, 0.3, 0.14), M.white, 0, 0.08, 0.8, tunnel);
  mk(box(2.5, 0.18, 1.9), M.blue, 0, 1.25, 0, tunnel);
  mk(box(2.52, 0.07, 1.92), M.lime, 0, 1.13, 0, tunnel);
  mk(box(1.8, 0.44, 0.08), faceMat(banner('EXPRESS WASH'), M.white), 0, 1.6, 0.55, tunnel);
  const brushes = [];
  const brushG = new THREE.CylinderGeometry(0.17, 0.17, 0.86, 10);
  const bMats = ['#ff5fa8', '#c6ff3d', '#5fd0ff'].map(c => std(c, { roughness: 1, flatShading: true }));
  [[-0.55, 0.57], [-0.55, -0.57], [0.45, 0.57], [0.45, -0.57]].forEach(([x, z], i) => brushes.push(mk(brushG, bMats[i % 3], x, 0.56, z, tunnel)));
  const topBrush = mk(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 10), bMats[2], 0, 0.98, 0, tunnel); topBrush.rotation.x = Math.PI / 2; brushes.push(topBrush);
  place(tunnel, A_T, 0, R + 0.06); world.add(tunnel);

  function person(parent, x, z, shirt, skin) {
    mk(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), M.navy, x, 0.07, z, parent);
    mk(new THREE.CylinderGeometry(0.07, 0.08, 0.24, 8), shirt, x, 0.26, z, parent);
    mk(new THREE.SphereGeometry(0.075, 12, 10), skin, x, 0.46, z, parent);
  }

  // full service canopy with staff-run vacuums
  const canopy = new THREE.Group();
  mk(box(2.2, 0.16, 1.25), M.pad, 0, -0.03, 0, canopy);
  [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]].forEach(([x, z]) => mk(box(0.07, 1.05, 0.07), M.white, x, 0.52, z, canopy));
  mk(box(2.3, 0.1, 1.35), M.blue, 0, 1.08, 0, canopy);
  mk(box(2.32, 0.05, 1.37), M.lime, 0, 1.01, 0, canopy);
  mk(box(1.5, 0.32, 0.06), faceMat(banner('FULL SERVICE'), M.white), 0, 1.3, 0.6, canopy);
  [-0.6, 0, 0.6].forEach(x => {
    mk(box(0.2, 0.55, 0.2), M.white, x, 0.28, -0.35, canopy);
    mk(box(0.22, 0.05, 0.22), M.lime, x, 0.57, -0.35, canopy);
    mk(new THREE.TorusGeometry(0.15, 0.022, 6, 14, Math.PI), M.navy, x + 0.1, 0.4, -0.22, canopy).rotation.z = -Math.PI / 2;
  });
  person(canopy, -0.3, 0.15, M.lime, M.skin);
  person(canopy, 0.35, 0.05, M.blue, M.skin2);
  place(canopy, BLD.full, -0.3); world.add(canopy);

  // three heated detail garages
  const garage = new THREE.Group();
  mk(box(2.8, 1.3, 1.1), M.white, 0, 0.45, 0, garage);
  mk(box(2.9, 0.12, 1.2), M.blue, 0, 1.16, 0, garage);
  mk(box(2.92, 0.06, 1.22), M.lime, 0, 1.06, 0, garage);
  const doorM = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.6 });
  [-0.9, 0.9].forEach(x => mk(box(0.72, 0.72, 0.04), doorM, x, 0.38, 0.56, garage));
  const bay = new THREE.Mesh(box(0.72, 0.72, 0.04), M.warm); bay.position.set(0, 0.38, 0.54); garage.add(bay);
  mk(box(2.3, 0.24, 0.05), faceMat(banner('HAND WASH & DETAILING'), M.white), 0, 0.9, 0.57, garage);
  const mini = makeCar(std('#ff4d6d', { roughness: 0.3, metalness: 0.3, envMap: env }), glassCar);
  mini.g.scale.setScalar(0.42); mini.g.rotation.y = -Math.PI / 2; mini.g.position.set(0, -0.06, 0.95); garage.add(mini.g);
  place(garage, BLD.detail, -0.4); world.add(garage);

  // pass HQ: pylon and three gems
  const hq = new THREE.Group();
  mk(box(0.62, 2.3, 0.24), faceMat(pylonTex, M.blue), -1.0, 1.0, 0, hq);
  mk(box(0.7, 0.08, 0.3), M.lime, -1.0, 2.18, 0, hq);
  const gemMats = {
    silver: std('#dfe5f2', { metalness: 1, roughness: 0.18, envMap: env }),
    gold: std('#f2c14e', { metalness: 1, roughness: 0.22, envMap: env }),
    diamond: std('#c8f6ff', { metalness: 0.1, roughness: 0.02, envMap: env, emissive: C('#2fb8ff'), emissiveIntensity: 0.3, transparent: true, opacity: 0.9 })
  };
  const gems = {};
  ['silver', 'gold', 'diamond'].forEach((k, i) => {
    const x = -0.2 + i * 0.62;
    mk(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 16), M.white, x, 0.08, 0, hq);
    mk(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 16), M.lime, x, 0.24, 0, hq);
    const gm = mk(new THREE.OctahedronGeometry(0.2, 0), gemMats[k], x, 0.64, 0, hq); gm.scale.y = 1.3; gems[k] = gm;
  });
  place(hq, BLD.passes, -0.34); world.add(hq);

  // office, map pin, street sign
  const office = new THREE.Group();
  mk(box(1.3, 1.0, 0.9), M.white, -0.5, 0.35, 0, office);
  mk(box(1.4, 0.1, 1.0), M.blue, -0.5, 0.9, 0, office);
  const win = new THREE.Mesh(box(0.9, 0.26, 0.03), M.win); win.position.set(-0.55, 0.52, 0.46); office.add(win);
  mk(box(0.22, 0.4, 0.03), M.navy, -0.15, 0.2, 0.46, office);
  const pin = new THREE.Group(); pin.position.set(0.75, 1.35, 0);
  mk(new THREE.SphereGeometry(0.28, 20, 14), M.lime, 0, 0.2, 0, pin);
  mk(new THREE.ConeGeometry(0.26, 0.55, 18), M.lime, 0, -0.2, 0, pin).rotation.x = Math.PI;
  mk(new THREE.SphereGeometry(0.1, 12, 10), M.navy, 0, 0.22, 0.22, pin);
  office.add(pin);
  mk(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6), M.navy, 1.45, 0.45, 0.1, office);
  mk(box(0.72, 0.18, 0.03), faceMat(streetTex, M.blue), 1.45, 0.98, 0.1, office);
  place(office, BLD.visit, -0.32); world.add(office);

  // lamps along the back curb
  const lampPole = new THREE.CylinderGeometry(0.025, 0.03, 0.9, 6), lampHead = new THREE.SphereGeometry(0.07, 10, 8), bulb = new THREE.MeshBasicMaterial({ color: '#efffd0' });
  const busy = [A_T, BLD.full, BLD.detail, BLD.passes, BLD.visit];
  for (let a = 0.17; a < TAU; a += 0.34) {
    if (busy.some(s => Math.abs(wrap(a - s)) < 0.36)) continue;
    const g = new THREE.Group(); mk(lampPole, M.navy, 0, 0.45, 0, g);
    const hd = new THREE.Mesh(lampHead, bulb); hd.position.y = 0.92; g.add(hd);
    place(g, a, -0.175); world.add(g);
  }

  // trees and houses
  const avoid = [[A_T, 0], [BLD.full, -0.3], [BLD.detail, -0.4], [BLD.passes, -0.34], [BLD.visit, -0.32]];
  const clear = (a, b) => !avoid.some(([sa, sb]) => Math.abs(wrap(a - sa)) < 0.48 && Math.abs(b - sb) < 0.42);
  const treeN = smallScreen ? 48 : 80;
  const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
  const trunkG = new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6); trunkG.translate(0, 0.15, 0);
  const leaves = new THREE.InstancedMesh(cone, std('#ffffff', { flatShading: true, roughness: 0.9 }), treeN);
  const trunks = new THREE.InstancedMesh(trunkG, M.navy, treeN);
  const leafCols = ['#c6ff3d', '#9be23a', '#2fc4a4', '#7ef0c9', '#5fd0ff'].map(C);
  let ti = 0, guard = 0;
  while (ti < treeN && guard++ < 4000) {
    const a = rnd() * TAU, front = rnd() < 0.55, b = front ? 0.58 + rnd() * 0.95 : -(0.55 + rnd() * 0.55);
    if (!clear(a, b)) continue;
    const s = front ? 0.55 + rnd() * 0.3 : 0.75 + rnd() * 0.55;
    place(dum, a, b, R - 0.05); dum.scale.setScalar(s); dum.updateMatrix(); trunks.setMatrixAt(ti, dum.matrix);
    dum.translateY(0.24 * s); dum.scale.set(0.26 * s, 0.78 * s, 0.26 * s); dum.updateMatrix(); leaves.setMatrixAt(ti, dum.matrix);
    leaves.setColorAt(ti, leafCols[Math.floor(rnd() * leafCols.length)]);
    ti++;
  }
  leaves.count = trunks.count = ti;
  leaves.castShadow = trunks.castShadow = true; leaves.receiveShadow = true;
  world.add(leaves, trunks);
  const roofG = new THREE.ConeGeometry(0.42, 0.32, 4); roofG.rotateY(Math.PI / 4);
  const walls = ['#eef2ff', '#d9e0ff', '#ffffff'].map(c => std(c, { roughness: 0.75 })), roofs = [M.blue, M.lime, M.navy];
  let hn = 0; guard = 0;
  while (hn < 10 && guard++ < 2000) {
    const a = rnd() * TAU, front = rnd() < 0.5, b = front ? 0.75 + rnd() * 0.5 : -(0.62 + rnd() * 0.3);
    if (!clear(a, b)) continue;
    const g = new THREE.Group();
    mk(box(0.5, 0.6, 0.5), walls[hn % 3], 0, 0.12, 0, g);
    mk(roofG, roofs[hn % 3], 0, 0.58, 0, g);
    const wnd = new THREE.Mesh(box(0.14, 0.12, 0.02), M.win); wnd.position.set(0.1, 0.24, 0.26); g.add(wnd);
    place(g, a, b); g.rotateY(rnd() * Math.PI); g.scale.setScalar(front ? 0.8 : 1.05);
    world.add(g); hn++;
  }

  // stars
  const dc = document.createElement('canvas'); dc.width = dc.height = 64;
  const dg = dc.getContext('2d'), gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = gr; dg.fillRect(0, 0, 64, 64);
  const dotTex = new THREE.CanvasTexture(dc);
  const stP = [];
  for (let i = 0; i < (smallScreen ? 160 : 360); i++) {
    const th = rnd() * TAU, ph = Math.acos(2 * rnd() - 1), r = 45 + rnd() * 30;
    const z = r * Math.sin(ph) * Math.sin(th); if (z > 10) continue;
    stP.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), z);
  }
  const stG = new THREE.BufferGeometry(); stG.setAttribute('position', new THREE.Float32BufferAttribute(stP, 3));
  const stars = new THREE.Points(stG, new THREE.PointsMaterial({ size: 0.5, map: dotTex, color: '#cfd8ff', transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
  scene.add(stars);

  // iridescent soap bubbles
  const bubMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = vec4(position, 1.0); vec3 n = normal; \n#ifdef USE_INSTANCING\n p = instanceMatrix * p; n = mat3(instanceMatrix) * n; \n#endif\n vec4 mv = modelViewMatrix * p; vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uT; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(dot(n, normalize(vV))); float rim = pow(f, 2.2); vec3 ir = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + f * 1.4 + uT * 0.05)); vec3 col = mix(vec3(0.8, 0.92, 1.0), ir, 0.55); vec3 L = normalize(vec3(-0.4, 0.7, 0.6)); float sp = pow(max(dot(reflect(-L, n), normalize(vV)), 0.0), 36.0); gl_FragColor = vec4(col + sp, clamp(rim * 0.85 + 0.05 + sp, 0.0, 1.0)); }',
    transparent: true, depthWrite: false
  });
  const sph = new THREE.SphereGeometry(1, 18, 12);
  const BN = smallScreen ? 12 : 24, bubs = new THREE.InstancedMesh(sph, bubMat, BN); bubs.frustumCulled = false; stage.add(bubs);
  const spawnB = (o, init) => {
    const th = (rnd() - 0.5) * 2.4, b = (rnd() - 0.45) * 1.5;
    o.x = Math.sin(th) * Math.cos(b) * R; o.y = Math.cos(th) * Math.cos(b) * R; o.z = Math.sin(b) * R;
    o.vx = (rnd() - 0.5) * 0.16; o.vy = 0.25 + rnd() * 0.4; o.vz = (rnd() - 0.5) * 0.12;
    o.s = 0.07 + rnd() * 0.2; o.max = 6 + rnd() * 6; o.life = init ? rnd() * o.max : 0; return o;
  };
  const bs = Array.from({ length: BN }, () => spawnB({}, true));
  const FN = smallScreen ? 36 : 80, foam = new THREE.InstancedMesh(sph, bubMat, FN); foam.frustumCulled = false; stage.add(foam);
  const fs = Array.from({ length: FN }, () => ({ life: 1, max: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0 }));
  let fi = 0, emitAcc = 0;

  // sparkle burst after a wash or a pass pick
  const SN = smallScreen ? 16 : 30, sp = new Float32Array(SN * 3), sv = [];
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sm = new THREE.PointsMaterial({ size: 0.26, map: dotTex, color: '#eaffb0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const sparks = new THREE.Points(sg, sm); sparks.frustumCulled = false; stage.add(sparks);
  let sparkT = 0;
  sparkle = () => {
    sparkT = 1.4;
    for (let i = 0; i < SN; i++) { sp[i * 3] = (rnd() - 0.5) * 1.7; sp[i * 3 + 1] = R + 0.2 + rnd() * 0.6; sp[i * 3 + 2] = (rnd() - 0.5) * 0.9; sv[i] = [(rnd() - 0.5) * 1.3, 0.4 + rnd() * 1.3, (rnd() - 0.5) * 0.9]; }
    sg.attributes.position.needsUpdate = true;
  };

  // Keep the world inside its own responsive stage, never behind the page.
  let mx = 0, my = 0, tmx = 0, tmy = 0;
  function layout() {
    const w = Math.max(1, stageHost.clientWidth), h = Math.max(1, stageHost.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 600 ? 1.25 : 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h > 1.05 ? 43 : 48;
    camBase.set(0, 8.6, 14.8); look.set(0, 2.2, 0); stage.position.x = 0;
    fog.near = 16; fog.far = 30;
    camera.position.copy(camBase); camera.lookAt(look); camera.updateProjectionMatrix();
  }
  resizeScene = layout; layout();
  stageHost.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !motionAllowed()) return;
    const box = stageHost.getBoundingClientRect();
    tmx = (e.clientX - box.left) / Math.max(1, box.width) - 0.5;
    tmy = (e.clientY - box.top) / Math.max(1, box.height) - 0.5;
  }, {passive:true});
  stageHost.addEventListener('pointerleave', () => { tmx = tmy = 0; }, {passive:true});
  const DIRTY = C('#194274'), BASE = C('#3d6bff'), want = new THREE.Color();
  let brushV = 0;
  renderScene = (dt, dd, inT, t) => {
    world.rotation.z = drive;
    car.wheels.forEach(w => { w.rotation.z -= dd * R / 0.17; });
    car.g.position.y = R + 0.06 + (reduce ? 0 : Math.sin(t * 18) * 0.006 * Math.min(1, Math.abs(spd)));
    want.copy(BASE);
    paint.color.copy(DIRTY).lerp(want, clean);
    const metal = 0.38;
    paint.metalness = 0.1 + (metal - 0.1) * clean;
    paint.roughness = 0.82 - 0.64 * clean;
    brushV += ((inT ? 16 : 0) - brushV) * Math.min(1, dt * 3);
    brushes.forEach((b, i) => { b.rotation.y += brushV * dt * (i % 2 ? -1 : 1); });
    for (const k in gems) {
      const g = gems[k], s = tier === k ? 1.6 : 1;
      g.rotation.y += dt * (tier === k ? 2.4 : 1);
      g.scale.x += (s - g.scale.x) * Math.min(1, dt * 6); g.scale.z = g.scale.x; g.scale.y = g.scale.x * 1.3;
      g.position.y = 0.64 + (reduce ? 0 : Math.sin(t * 2 + g.position.x * 3) * 0.04);
    }
    pin.position.y = 1.35 + (reduce ? 0 : Math.sin(t * 2.2) * 0.07);
    stars.rotation.y = t * 0.004;
    bubMat.uniforms.uT.value = t;

    dum.quaternion.identity();
    for (let i = 0; i < BN; i++) {
      const o = bs[i]; o.life += dt; if (o.life > o.max) spawnB(o, false);
      o.x += (o.vx - spd * R * 0.35) * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const k = o.life / o.max, s = o.s * Math.min(1, o.life * 2) * (k > 0.92 ? (1 - k) / 0.08 : 1);
      dum.position.set(o.x + Math.sin(t * 1.3 + i) * 0.08, o.y, o.z); dum.scale.setScalar(Math.max(s, 1e-4)); dum.updateMatrix(); bubs.setMatrixAt(i, dum.matrix);
    }
    bubs.instanceMatrix.needsUpdate = true;

    if (inT) {
      emitAcc += dt * (smallScreen ? 32 : 72);
      const rel = A_T - drive, xT = Math.sin(rel) * (R + 0.06), yT = Math.cos(rel) * (R + 0.06);
      while (emitAcc > 1) {
        emitAcc -= 1;
        const o = fs[fi]; fi = (fi + 1) % FN;
        const side = rnd() < 0.5 ? -1 : 1, mode = rnd();
        o.x = xT + (rnd() - 0.5) * 2.2; o.y = yT + 0.15 + rnd() * 1.0;
        o.z = mode < 0.6 ? (rnd() - 0.5) * 0.9 : side * (0.86 + rnd() * 0.15);
        o.vx = (rnd() - 0.5) * 0.4; o.vy = 0.3 + rnd() * 0.7; o.vz = o.z * 0.3;
        if (mode > 0.85) { o.x = xT + side * 1.3; o.vx = side * 0.6; }
        o.s = 0.05 + rnd() * 0.11; o.life = 0; o.max = 0.9 + rnd() * 0.9;
      }
    }
    let foamChanged = false;
    for (let i = 0; i < FN; i++) {
      const o = fs[i];
      if (o.life < o.max) {
        foamChanged = true;
        o.life += dt; o.x += (o.vx - spd * R) * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        const k = Math.min(1, o.life / o.max);
        dum.position.set(o.x, o.y, o.z); dum.scale.setScalar(Math.max(o.s * Math.min(1, o.life * 6) * (1 - k * k), 1e-4));
      } else dum.scale.setScalar(1e-4);
      dum.updateMatrix(); foam.setMatrixAt(i, dum.matrix);
    }
    if (foamChanged || inT) foam.instanceMatrix.needsUpdate = true;

    if (sparkT > 0) {
      sparkT -= dt; sm.opacity = Math.max(0, sparkT / 1.4);
      for (let i = 0; i < SN; i++) { sp[i * 3] += sv[i][0] * dt; sp[i * 3 + 1] += sv[i][1] * dt; sp[i * 3 + 2] += sv[i][2] * dt; sv[i][1] -= dt * 0.7; }
      sg.attributes.position.needsUpdate = true;
    }

    mx += (tmx - mx) * Math.min(1, dt * 2); my += (tmy - my) * Math.min(1, dt * 2);
    camera.position.set(camBase.x - mx * 0.9, camBase.y + my * 0.5, camBase.z);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
}

function initializeThree() {
  if (!window.THREE) {failScene(); syncLoop(); return;}
  THREE=window.THREE;
  try {
    renderer=new THREE.WebGLRenderer({canvas,antialias:!smallScreen,alpha:true,powerPreference:'low-power'});
    renderer.outputEncoding=THREE.sRGBEncoding;
    buildScene(renderer);
    root.classList.remove('planet-unavailable'); root.classList.add('planet-ready');
    draw(0,0,false);
  } catch (_) {failScene();}
  syncLoop();
}
function loadScene() {
  if(loadStarted)return;loadStarted=true;
  if(window.THREE){initializeThree();return;}
  const script=document.createElement('script');script.src=vendorURL;script.async=true;
  script.onload=initializeThree;script.onerror=()=>{failScene();syncLoop();};
  document.head.append(script);
}
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failScene();syncLoop();});
if('IntersectionObserver' in window){
  new IntersectionObserver(entries=>{
    entries.forEach(entry=>{inView=entry.isIntersecting;if(inView)loadScene();syncLoop();});
  },{rootMargin:'120px 0px',threshold:0}).observe(root);
} else {inView=true;loadScene();}
function resize(){resizeScene();if(inView)draw(0,0,false);syncLoop();}
if('ResizeObserver' in window)new ResizeObserver(resize).observe(stageHost);
window.addEventListener('resize',resize,{passive:true});
document.addEventListener('visibilitychange',syncLoop);
window.addEventListener('pagehide',()=>{pageActive=false;syncLoop();});
window.addEventListener('pageshow',()=>{pageActive=true;syncLoop();});
reduceQuery.addEventListener('change',()=>{reduce=reduceQuery.matches;if(reduce&&run){run=null;clean=1;if(washButton)washButton.disabled=false;announce('Express wash: presoak, soft-cloth wash, then power air dry.');}drive=targetDrive;syncLoop();});
if('MutationObserver' in window){
  const observer=new MutationObserver(syncLoop);
  observer.observe(document.body,{attributes:true,attributeFilter:['class']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  document.querySelectorAll('dialog').forEach(dialog=>observer.observe(dialog,{attributes:true,attributeFilter:['open']}));
}
chooseStop('express',false);
paintFallback();
}());
