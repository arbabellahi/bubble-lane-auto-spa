// Bubble Lane 3D wash journey.
// One brand-neutral concept car on a turntable. A single number (the journey position,
// in chapters) drives everything: camera, dirt, foam, rinse, shine, the door, the hood.
// The page owns the scroll and the HTML; this module only draws and reports where the
// hotspots are on screen. No eval, no workers, no network beyond the model URL (CSP-safe).
import {
  ACESFilmicToneMapping, AdditiveBlending, Box3, CanvasTexture, CircleGeometry, Color, DirectionalLight, DoubleSide,
  DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NormalBlending, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RingGeometry, Scene, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder_reference.js";

const TAU = Math.PI * 2;
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
// Piecewise track: [[position, value], ...] with eased segments.
function track(keys) {
  return t => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return lerp(v0, v1, smooth((t - t0) / (t1 - t0))); }
    }
    return keys[keys.length - 1][1];
  };
}
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// The journey. Positions are chapter numbers: 0 hero, 1 tunnel wash, 2 inside & out,
// 3 hand wash & detail, 4 specialty, 5 monthly pass.
export const CHAPTERS = 6;
const T = {
  dirt: track([[0.1, 0], [0.42, 1], [0.6, 1], [0.92, 0.3], [1.3, 0]]),
  foam: track([[0.46, 0], [0.86, 1], [1.1, 1], [1.44, 0]]),
  rinse: track([[1.04, 0], [1.2, 1], [1.46, 1], [1.64, 0]]),
  wet: track([[0, 0.35], [0.3, 0], [1.1, 0], [1.5, 1], [2.2, 0.55], [2.7, 0.6], [3, 1], [5, 0.8]]),
  door: track([[1.56, 0], [1.94, 1], [2.1, 1], [2.44, 0]]),
  hood: track([[3.46, 0], [3.9, 1], [4.12, 1], [4.46, 0]]),
  lights: track([[0, 0.9], [0.3, 0.15], [4.5, 0.15], [4.9, 1], [5, 1]]),
  roll: track([[0.08, 0], [0.26, 1], [0.5, 1], [0.66, 0]]),
  bubbles: track([[0, 0.55], [0.8, 1], [1.5, 1], [2, 0.3], [4.5, 0.3], [5, 1]]),
  sweep: track([[0, 0], [2.4, 0.4], [3.4, 2.6], [5, 3.6]]),
  cabin: track([[1.6, 0], [1.95, 1], [2.1, 1], [2.4, 0]]),
};
// Camera keys. yaw 0 looks at the nose, positive yaw moves toward the car's left side.
// side: where the car sits on wide screens (+1 right, -1 left, 0 centre).
const CAMERA = [
  { t: 0, yaw: 0.66, pitch: 0.13, dist: 7.4, tx: 0, ty: 0.62, tz: 0, side: 1, span: 4.3 },
  { t: 0.36, yaw: 1.32, pitch: 0.06, dist: 7.6, tx: 0, ty: 0.55, tz: 0, side: 1, span: 4.5 },
  { t: 1, yaw: 0.44, pitch: 0.25, dist: 7.4, tx: 0, ty: 0.7, tz: 0, side: -1, span: 4.3 },
  { t: 1.34, yaw: 1.12, pitch: 0.08, dist: 4.5, tx: 0.9, ty: 0.42, tz: 1.3, side: -1, span: 2.2 },
  { t: 2, yaw: 1.34, pitch: 0.5, dist: 5.9, tx: 0.3, ty: 0.72, tz: -0.1, side: 1.3, span: 4.0 },
  { t: 3, yaw: -0.52, pitch: 0.36, dist: 5.3, tx: 0, ty: 0.74, tz: 0.9, side: -1, span: 3.3 },
  { t: 4, yaw: 1.08, pitch: 0.3, dist: 6.6, tx: 0, ty: 0.85, tz: 0.6, side: 1, span: 4.4 },
  { t: 5, yaw: 0.66 + TAU, pitch: 0.12, dist: 8.2, tx: 0, ty: 0.62, tz: 0, side: 0, span: 4.6 },
];
const CAM = Object.fromEntries(["yaw", "pitch", "dist", "tx", "ty", "tz", "side", "span"].map(k => [k, track(CAMERA.map(c => [c.t, c[k]]))]));

export function supported() {
  try { const c = document.createElement("canvas"); return !!(window.WebGL2RenderingContext && c.getContext("webgl2")); } catch { return false; }
}

function studioEnvironment(renderer) {
  // A dark studio with soft light strips, baked once. It gives the paint long, clean
  // reflections in the brand colours without shipping an HDR file.
  const s = new Scene();
  s.background = new Color(0x02050d);
  const strip = (w, h, color, power, pos, rot) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide }));
    m.position.set(pos[0], pos[1], pos[2]); m.rotation.set(rot[0], rot[1], rot[2]); s.add(m);
  };
  strip(13, 3.4, 0xffffff, 5.5, [0, 7.5, 0], [Math.PI / 2, 0, 0]);
  strip(9, 1.5, 0xbfe9ff, 5, [-7.5, 3.4, 1.5], [0, Math.PI / 2.3, 0]);
  strip(9, 1.5, 0x4aa3ff, 4, [7.5, 2.8, -1.5], [0, -Math.PI / 2.3, 0]);
  strip(14, 1.1, 0xeaf6ff, 2.6, [-6.5, 1.5, 0], [0, Math.PI / 2, 0]);
  strip(14, 1.1, 0xeaf6ff, 2.6, [6.5, 1.5, 0], [0, -Math.PI / 2, 0]);
  strip(7, 0.45, 0x24c6ff, 7, [0, 1.3, -8.5], [0, 0, 0]);
  strip(5, 0.4, 0x8fdcff, 2.4, [-3, 1.0, 8.5], [0, Math.PI, 0]);
  strip(3, 0.4, 0xe6eef8, 2.2, [4.5, 1.6, 8], [0, Math.PI, 0]);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(s, 0.03);
  pmrem.dispose();
  s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return target;
}

function radialTexture(stops, size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, color]) => r.addColorStop(at, color));
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

const BUBBLE_VERT = `
  attribute float aPhase;
  varying vec3 vN; varying vec3 vV; varying float vPhase;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vV = normalize(cameraPosition - world.xyz);
    vPhase = aPhase;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const BUBBLE_FRAG = `
  precision highp float;
  uniform float uTime; uniform float uOpacity;
  varying vec3 vN; varying vec3 vV; varying float vPhase;
  vec3 film(float t) { vec3 c = 0.55 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + t)); return mix(vec3(0.42, 0.84, 1.0), c, 0.2); }
  void main() {
    vec3 n = normalize(vN); vec3 v = normalize(vV);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.4);
    vec3 col = film(rim * 0.9 + n.y * 0.22 + vPhase + uTime * 0.03);
    float spec = pow(clamp(dot(n, normalize(v + vec3(0.35, 0.8, 0.3))), 0.0, 1.0), 60.0);
    float spec2 = pow(clamp(dot(n, normalize(v + vec3(-0.5, -0.4, 0.2))), 0.0, 1.0), 24.0) * 0.25;
    float a = (rim * 0.85 + 0.035 + spec + spec2) * uOpacity;
    gl_FragColor = vec4(mix(col, vec3(1.0), spec + spec2 * 0.6) * a, a);
  }`;

// Suds. The same noise field is evaluated in the paint shader (a thin white film that follows
// every panel) and here in JS (to seat small bubbles on that film), so the two line up.
// An integer hash: bit-for-bit the same here and in the shader (a sin-based hash rounds differently per GPU).
function hash3(x, y, z) { let n = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f); n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 8) / 16777216; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), h = (a, b, c) => hash3(xi + a, yi + b, zi + c);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const sudsField = (x, y, z) => noise3(x * 2.4, y * 2.4, z * 2.4) * 0.6 + noise3(x * 7 + 3.1, y * 7 + 3.1, z * 7 + 3.1) * 0.28 + noise3(x * 19, y * 19, z * 19) * 0.12 + clamp01((y - 0.45) / 0.7) * 0.13;
const SUDS_EDGE = [1.04, 0.525]; // field threshold with no suds, and with full suds
const SUDS_GLSL = `
  uniform float uSuds; uniform float uSudsSlide; uniform float uDirt; varying vec3 vSudsPos;
  float sudsHash(vec3 p) { ivec3 q = ivec3(p); uint n = (uint(q.x) * 0x8da6b343u) ^ (uint(q.y) * 0xd8163841u) ^ (uint(q.z) * 0xcb1ab31fu); n = (n ^ (n >> 15)) * 0x2c1b3c6du; n = (n ^ (n >> 12)) * 0x297a2d39u; return float((n ^ (n >> 15)) >> 8) / 16777216.0; }
  float sudsNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sudsHash(i), sudsHash(i + vec3(1, 0, 0)), u.x), mix(sudsHash(i + vec3(0, 1, 0)), sudsHash(i + vec3(1, 1, 0)), u.x), u.y),
               mix(mix(sudsHash(i + vec3(0, 0, 1)), sudsHash(i + vec3(1, 0, 1)), u.x), mix(sudsHash(i + vec3(0, 1, 1)), sudsHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
  }
  // Road grime: tan patches, heavier low on the body, so a dirty car is still clearly the blue car.
  float dirtAt(vec3 p) {
    if (uDirt <= 0.001) return 0.0;
    float field = sudsNoise(p * 3.1 + 7.0) * 0.55 + sudsNoise(p * 11.0 + 1.7) * 0.3 + sudsNoise(p * 37.0) * 0.15 + clamp((0.8 - p.y) / 0.7, 0.0, 1.0) * 0.34;
    float edge = mix(1.3, 0.4, uDirt);
    return smoothstep(edge, edge + 0.3, field) * 0.86;
  }
  float sudsAt(vec3 p) {
    if (uSuds <= 0.001) return 0.0;
    p.y += uSudsSlide;
    float field = sudsNoise(p * 2.4) * 0.6 + sudsNoise(p * 7.0 + 3.1) * 0.28 + sudsNoise(p * 19.0) * 0.12 + clamp((p.y - 0.45) / 0.7, 0.0, 1.0) * 0.13;
    float edge = mix(${SUDS_EDGE[0].toFixed(3)}, ${SUDS_EDGE[1].toFixed(3)}, uSuds);
    return smoothstep(edge, edge + 0.085, field) * 0.97;
  }`;

export function createWash(canvas, options = {}) {
  const opt = Object.assign({ model: "/assets/models/car.glb", paint: "#1247ff", trim: "#060a14", seats: "#eef3fa", quality: "auto", onProgress: null }, options);
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const lowPower = coarse || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  let quality = opt.quality === "auto" ? (lowPower ? "low" : "high") : opt.quality;
  const Q = () => quality === "high" ? { dpr: 2, foam: 3000, bubbles: 30, drops: 260 } : { dpr: 1.5, foam: 1500, bubbles: 18, drops: 150 };

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = SRGBColorSpace;
  let dprCap = Q().dpr;
  const scene = new Scene();
  const camera = new PerspectiveCamera(31, 1, 0.1, 80);
  let envTarget = studioEnvironment(renderer);
  scene.environment = envTarget.texture;
  scene.environmentRotation = new Euler();
  const key = new DirectionalLight(0xffffff, 1.1); key.position.set(4, 7, 5); scene.add(key);

  // Stage: glossy floor that fades out, a light pool, a contact shadow and a turntable ring.
  const stage = new Group(); scene.add(stage);
  const floor = new Mesh(new CircleGeometry(10, 72), new MeshBasicMaterial({ map: radialTexture([[0, "rgba(10,26,78,.92)"], [0.32, "rgba(6,14,44,.82)"], [0.62, "rgba(4,8,26,.4)"], [1, "rgba(3,6,20,0)"]], 512), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; stage.add(floor);
  const pool = new Mesh(new PlaneGeometry(13, 13), new MeshBasicMaterial({ map: radialTexture([[0, "rgba(30,90,255,.42)"], [0.35, "rgba(25,160,255,.1)"], [0.7, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.004; stage.add(pool);
  const shadow = new Mesh(new PlaneGeometry(3.5, 6.3), new MeshBasicMaterial({ map: radialTexture([[0, "rgba(0,0,0,.9)"], [0.5, "rgba(0,0,0,.55)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.008; stage.add(shadow);
  const ring = new Mesh(new RingGeometry(2.74, 2.775, 128), new MeshBasicMaterial({ color: 0x24c6ff, transparent: true, opacity: 0.3, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; stage.add(ring);
  const ring2 = new Mesh(new RingGeometry(2.9, 2.91, 128), new MeshBasicMaterial({ color: 0xc9d6ea, transparent: true, opacity: 0.16, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.012; stage.add(ring2);

  const turntable = new Group(); scene.add(turntable);
  const rand = mulberry(20261208);
  const state = { layout: opt.layout || "auto", frame: [0.09, 0.51], frameTo: [0.09, 0.51], pos: 0, shown: 0, ready: false, running: false, time: 0, ambient: true, userYaw: 0, userVel: 0, dragging: false, pointerX: 0, pointerY: 0, px: 0, py: 0, wide: true, width: 1, height: 1, raf: 0, last: 0, lost: false };
  const DOOR = opt.door || [0.92, 0, 0]; // the door swings up, scissor style
  const parts = { paint: [], trim: [], glass: [], rims: [], seats: [], headlight: [], brake: [], wheels: [], doorL: null, doorR: null, hood: null };
  const hot = {};
  const suds = { uSuds: { value: 0 }, uSudsSlide: { value: 0 }, uDirt: { value: 0 }, uSudsMat: { value: new Matrix4() } };
  // Paint, trim and glass can all carry the suds film.
  function sudsify(m) {
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, suds);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSudsPos; uniform mat4 uSudsMat;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSudsPos = (uSudsMat * modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\n" + SUDS_GLSL)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat dirtCover = dirtAt(vSudsPos);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.24, 0.17), dirtCover);\ndiffuseColor.a = mix(diffuseColor.a, 0.92, dirtCover);\nfloat sudsCover = sudsAt(vSudsPos);\nfloat sudsGrain = 0.93 + 0.07 * sudsNoise(vSudsPos * 46.0);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.972, 1.0) * sudsGrain, sudsCover);\ndiffuseColor.a = mix(diffuseColor.a, 1.0, sudsCover);\nfloat coatCover = max(dirtCover, sudsCover);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.96, coatCover);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, coatCover);")
        .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - coatCover;\n#endif");
    };
    m.needsUpdate = true;
  }
  const listeners = { hotspots: [], frame: [] };
  let foam = null, drops = null, bubbles = null, cabinGlow = null;
  const tmpM = new Matrix4(), tmpQ = new Quaternion(), tmpS = new Vector3(), tmpP = new Vector3(), tmpV = new Vector3();

  function buildCar(gltf) {
    const car = gltf.scene;
    const spun = turntable.rotation.y; turntable.rotation.y = 0; turntable.updateMatrixWorld(true);
    turntable.add(car);
    car.updateMatrixWorld(true);
    const box = new Box3().setFromObject(car), center = box.getCenter(new Vector3());
    car.position.set(-center.x, -box.min.y, -center.z);
    car.updateMatrixWorld(true);
    const ground = new Box3().setFromObject(car, true).min.y; stage.position.y = ground;
    const paint = new Color(opt.paint), trim = new Color(opt.trim), seats = new Color(opt.seats);
    car.traverse(o => {
      if (/^Wheel(Front|Rear)[LR]$/.test(o.name)) parts.wheels.push(o);
      if (o.name === "BodyDoorLColor1") parts.doorL = o;
      if (o.name === "BodyDoorRColor1") parts.doorR = o;
      if (o.name === "BodyHood") parts.hood = o;
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        if (m.userData.bl) return; m.userData.bl = true;
        if (/^Paint 1/.test(m.name)) { m.color.copy(paint); m.metalness = 0.82; m.roughness = 0.27; m.clearcoat = 1; m.clearcoatRoughness = 0.035; m.envMapIntensity = 1.4; if (m.normalScale) m.normalScale.set(0.3, 0.3); parts.paint.push(m); }
        else if (/^Paint 2/.test(m.name)) { m.color.copy(trim); m.metalness = 0.7; m.roughness = 0.22; m.clearcoat = 1; m.clearcoatRoughness = 0.05; m.envMapIntensity = 1.1; parts.trim.push(m); }
        else if (/^Interior 3/.test(m.name)) { m.color.copy(seats); m.roughness = 0.55; parts.seats.push(m); }
        else if (m.name === "Glass") { m.transmission = 0; m.transparent = true; m.opacity = 0.4; m.color.set(0x081320); m.roughness = 0.03; m.metalness = 0.9; m.envMapIntensity = 1.7; m.depthWrite = false; parts.glass.push(m); }
        else if (m.name === "Rim2") { m.color.set(0xdfe6f0); m.roughness = 0.12; m.metalness = 1; m.envMapIntensity = 1.3; parts.rims.push(m); }
        else if (m.name === "Headlight") { m.emissive = new Color(0xdff3ff); parts.headlight.push(m); }
        else if (m.name === "Brakelight") { m.emissive = new Color(0xff2a3c); parts.brake.push(m); }
        else if (m.name === "Brake") { m.color.set(0xffe600); m.metalness = 0.4; m.roughness = 0.35; }
        m.userData.clean = { color: m.color.clone(), roughness: m.roughness, metalness: m.metalness, clearcoat: m.clearcoat || 0, env: m.envMapIntensity === undefined ? 1 : m.envMapIntensity, opacity: m.opacity };
      });
    });
    parts.paint.concat(parts.trim, parts.glass).forEach(sudsify);
    // Hotspots, in turntable space, from the real geometry.
    const boxOf = name => { const o = car.getObjectByName(name); return o ? new Box3().setFromObject(o) : null; };
    const wheel = car.getObjectByName("WheelFrontL"); if (wheel) { const p = wheel.getWorldPosition(new Vector3()); hot.wheels = { p: new Vector3(p.x + 0.16, p.y, p.z), n: new Vector3(1, 0, 0) }; }
    const head = boxOf("BodyHeadlights"); if (head) hot.headlights = { p: new Vector3(head.max.x * 0.72, (head.min.y + head.max.y) / 2, head.max.z - 0.05), n: new Vector3(0.45, 0.2, 0.87).normalize() };
    const glass = boxOf("BodyWindshield"); if (glass) hot.glass = { p: new Vector3(0.35, glass.max.y - 0.12, (glass.min.z + glass.max.z) / 2 + 0.1), n: new Vector3(0.2, 0.8, 0.55).normalize() };
    const hood = boxOf("BodyHood"); if (hood) { hot.paint = { p: new Vector3(-0.45, hood.max.y - 0.16, hood.max.z - 0.75), n: new Vector3(0, 1, 0.3).normalize() }; hot.engine = { p: new Vector3(0, hood.max.y - 0.3, hood.max.z - 1.0), n: new Vector3(0, 1, 0.2).normalize() }; }
    const seat = boxOf("InteriorSeatsColor2"); if (seat) hot.seats = { p: new Vector3(0, seat.max.y - 0.18, (seat.min.z + seat.max.z) / 2), n: new Vector3(0.7, 0.7, 0).normalize() };
    const door = boxOf("BodyDoorLColor1"); if (door) hot.door = { p: new Vector3(door.max.x, (door.min.y + door.max.y) / 2, (door.min.z + door.max.z) / 2), n: new Vector3(1, 0.1, 0) };
    const mats = boxOf("InteriorFloormats"); if (mats && door) hot.mats = { p: new Vector3(door.max.x - 0.3, mats.max.y + 0.08, (door.min.z + door.max.z) / 2 + 0.42), n: new Vector3(0.7, 0.7, 0).normalize() };
    const dash = boxOf("InteriorDashMid"); if (dash) hot.dash = { p: new Vector3(0, dash.max.y, (dash.min.z + dash.max.z) / 2), n: new Vector3(0.6, 0.8, 0).normalize() };
    const roof = boxOf("BodyRoofPanel"); if (roof) hot.roof = { p: new Vector3(0, roof.max.y, (roof.min.z + roof.max.z) / 2), n: new Vector3(0, 1, 0) };
    // Warm light inside the cabin for the interior chapter.
    cabinGlow = new Mesh(new SphereGeometry(0.5, 12, 8), new MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    cabinGlow.position.set(0, 0.95, -0.1); cabinGlow.scale.set(1.5, 0.5, 1.8); turntable.add(cabinGlow);
    // A darker patch under each tyre grounds the car on the floor.
    const patchMap = radialTexture([[0, "rgba(0,0,0,.78)"], [0.55, "rgba(0,0,0,.34)"], [1, "rgba(0,0,0,0)"]], 128);
    parts.wheels.forEach(w => {
      const at = w.getWorldPosition(new Vector3()); turntable.worldToLocal(at);
      const patch = new Mesh(new PlaneGeometry(0.62, 1.0), new MeshBasicMaterial({ map: patchMap, transparent: true, depthWrite: false }));
      patch.rotation.x = -Math.PI / 2; patch.position.set(at.x, ground + 0.011, at.z); patch.renderOrder = 1; turntable.add(patch);
    });
    buildFoam(car);
    turntable.rotation.y = spun;
    return car;
  }

  function buildFoam(car) {
    const q = Q();
    // Small, slightly flattened bubbles that sit on the suds film drawn by the paint shader.
    const geo = new SphereGeometry(1, 7, 5);
    const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0.9, emissive: new Color(0xc4dcff), emissiveIntensity: 0.26 });
    foam = new InstancedMesh(geo, mat, q.foam); foam.instanceMatrix.setUsage(DynamicDrawUsage); foam.frustumCulled = false; foam.visible = false;
    // Every painted or glazed exterior surface can take suds.
    const meshes = []; car.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && /^(Paint|Glass)/.test(o.material.name) && !/Mirror|Handle/.test(o.name + (o.parent ? o.parent.name : ""))) meshes.push(o); });
    const data = []; const p = new Vector3(), n = new Vector3(), tint = new Color();
    const inv = new Matrix4().copy(turntable.matrixWorld).invert();
    if (meshes.length) {
      // Weight each panel by its real area; the suds field decides where bubbles may sit.
      const up = new Vector3(0, 1, 0); let total = 0;
      const samplers = meshes.map(m => { const sm = new MeshSurfaceSampler(m).setRandomGenerator(rand).build(); const scale = m.matrixWorld.getMaxScaleOnAxis(); const area = (sm.distribution ? sm.distribution[sm.distribution.length - 1] : 1) * scale * scale; total += area; return { m, s: sm, upTo: total }; });
      foam.userData.areas = samplers.map((x, i) => [x.m.name, +(x.upTo - (i ? samplers[i - 1].upTo : 0)).toFixed(2)]);
      let guard = 0;
      while (data.length < q.foam && guard++ < q.foam * 60) {
        const r = rand() * total; const pick = samplers.find(x => r <= x.upTo) || samplers[0];
        pick.s.sample(p, n);
        p.applyMatrix4(pick.m.matrixWorld).applyMatrix4(inv); n.transformDirection(pick.m.matrixWorld).normalize();
        if (n.y < -0.25 || p.y < 0.22) continue;
        // Small bubbles sit where the film is, more of them on surfaces that face up.
        const field = sudsField(p.x, p.y, p.z);
        if (field < SUDS_EDGE[1] + 0.06 || rand() > 0.45 + 0.55 * Math.max(0, n.y)) continue;
        const size = 0.009 + rand() * rand() * 0.03, sq = 0.45 + rand() * 0.3, lift = size * sq * 0.4;
        const qn = new Quaternion().setFromUnitVectors(up, n);
        // Each bubble pops up just after the film has reached its spot.
        const th = clamp01((SUDS_EDGE[0] - field) / (SUDS_EDGE[0] - SUDS_EDGE[1])) * 0.8 + 0.04 + rand() * 0.06;
        const shade = 0.9 + rand() * 0.1;
        foam.setColorAt(data.length, tint.setRGB(shade * 0.97, shade * 0.99, shade));
        data.push({ x: p.x + n.x * lift, y: p.y + n.y * lift, z: p.z + n.z * lift, s: size, q: qn, th: Math.min(0.84, th), out: rand() * 0.75, wob: rand() * TAU, sq });
      }
    }
    if (foam.instanceColor) foam.instanceColor.needsUpdate = true;
    foam.userData.items = data; foam.count = data.length; turntable.add(foam);

    // Rinse: thin streaks of water falling around the car.
    const dgeo = new PlaneGeometry(0.014, 0.42);
    drops = new InstancedMesh(dgeo, new MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }), q.drops);
    drops.instanceMatrix.setUsage(DynamicDrawUsage); drops.frustumCulled = false; drops.visible = false;
    drops.userData.items = Array.from({ length: q.drops }, () => ({ x: (rand() - 0.5) * 3.4, z: (rand() - 0.5) * 5.4, y: rand() * 3.2, v: 3.2 + rand() * 2.6, r: rand() * TAU }));
    turntable.add(drops);
  }

  function buildBubbles() {
    const q = Q();
    const geo = new SphereGeometry(1, 24, 16);
    const phases = new Float32Array(q.bubbles); const items = [];
    for (let i = 0; i < q.bubbles; i++) {
      phases[i] = rand();
      const a = rand() * TAU, r = 2.1 + rand() * 3.4;
      items.push({ a, r, y: rand() * 4.2, size: 0.05 + rand() * rand() * 0.24, v: 0.12 + rand() * 0.2, sway: 0.2 + rand() * 0.35, ph: rand() * TAU, th: i / q.bubbles });
    }
    return { geo, phases, items };
  }
  {
    const b = buildBubbles();
    bubbles = new InstancedMesh(b.geo, new ShaderMaterial({ vertexShader: BUBBLE_VERT, fragmentShader: BUBBLE_FRAG, uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } }, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: NormalBlending }), b.items.length);
    b.geo.setAttribute("aPhase", new InstancedBufferAttribute(b.phases, 1));
    bubbles.instanceMatrix.setUsage(DynamicDrawUsage); bubbles.frustumCulled = false; bubbles.userData.items = b.items; bubbles.renderOrder = 5;
    scene.add(bubbles);
  }

  function applyState(t, dt) {
    const dirt = T.dirt(t), foamAmt = T.foam(t), rinse = T.rinse(t), wet = T.wet(t), door = T.door(t), hoodOpen = T.hood(t), lights = T.lights(t);
    const grime = tmpV.set(0.3, 0.29, 0.27);
    // k tints the whole material (dark trim and rims); haze is how much shine the dust takes off.
    const mix = (m, k, haze) => { const c = m.userData.clean; m.color.setRGB(lerp(c.color.r, grime.x, k), lerp(c.color.g, grime.y, k), lerp(c.color.b, grime.z, k)); m.roughness = lerp(c.roughness, 0.9, dirt * haze); m.metalness = lerp(c.metalness, 0.1, dirt * haze); if (c.clearcoat) m.clearcoat = lerp(c.clearcoat, 0.05, dirt * haze); m.envMapIntensity = lerp(c.env * (1 + 0.28 * wet), 0.55, dirt * haze); };
    const rinsed = t > 1.0 ? 1 - foamAmt : 0;
    suds.uSuds.value = foamAmt; suds.uSudsSlide.value = rinsed * rinsed * 0.45; suds.uDirt.value = dirt; suds.uSudsMat.value.makeRotationY(-state.userYaw);
    parts.paint.forEach(m => { mix(m, 0, 0.62); m.clearcoatRoughness = lerp(0.05, 0.012, wet); });
    parts.trim.forEach(m => mix(m, dirt * 0.4, 0.9));
    parts.rims.forEach(m => mix(m, dirt * 0.6, 0.9));
    parts.glass.forEach(m => { const c = m.userData.clean; m.roughness = lerp(c.roughness, 0.55, dirt); m.opacity = lerp(c.opacity, 0.5, dirt * 0.8); });
    parts.headlight.forEach(m => { m.emissiveIntensity = 0.3 + lights * 5; });
    parts.brake.forEach(m => { m.emissiveIntensity = 0.4 + lights * 2.2; });
    // Butterfly door and front-hinged hood, around the pivots that ship with the model.
    if (parts.doorL) parts.doorL.rotation.set(door * DOOR[0], door * DOOR[1], door * DOOR[2]);
    if (parts.hood) parts.hood.rotation.x = hoodOpen * 0.6;
    if (cabinGlow) cabinGlow.material.opacity = T.cabin(t) * 0.16;
    // Wheels roll during the road beat and drift slowly otherwise.
    const roll = T.roll(t);
    parts.wheels.forEach(w => w.children.forEach(c => { if (!/BrakePad/.test(c.name)) c.rotateX(roll * 9 * (state.ambient ? dt : 0) * (/R$/.test(w.name) ? -1 : 1)); }));
    // Foam grows blob by blob, then slides off in the rinse.
    if (foam) {
      const items = foam.userData.items, on = foamAmt > 0.002; foam.visible = on;
      if (on) {
        const rinsing = t > 1.0 ? 1 - foamAmt : 0;
        for (let i = 0; i < items.length; i++) {
          const f = items[i];
          const grow = t > 1.0 ? clamp01((foamAmt - f.out * 0.9) / 0.14) : clamp01((foamAmt - f.th) / 0.16);
          const s = f.s * smooth(grow) * (1 + 0.035 * Math.sin(state.time * 1.7 + f.wob));
          tmpP.set(f.x, f.y - rinsing * rinsing * (0.5 + f.out) * 0.9, f.z); tmpS.set(s, s * f.sq, s);
          foam.setMatrixAt(i, tmpM.compose(tmpP, f.q, tmpS));
        }
        foam.instanceMatrix.needsUpdate = true;
      }
    }
    if (drops) {
      const on = rinse > 0.01; drops.visible = on; drops.material.opacity = rinse * 0.5;
      if (on) {
        const items = drops.userData.items;
        for (let i = 0; i < items.length; i++) { const d = items[i]; d.y -= d.v * (state.ambient ? dt : 0); if (d.y < 0.05) d.y = 3.0 + (i % 7) * 0.05; tmpP.set(d.x, d.y, d.z); tmpQ.setFromAxisAngle(tmpV.set(0, 1, 0), d.r + turntable.rotation.y * -1); tmpS.set(1, 1, 1); drops.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS)); }
        drops.instanceMatrix.needsUpdate = true;
      }
    }
    // Soap bubbles drift up around the stage.
    const density = T.bubbles(t), items = bubbles.userData.items;
    bubbles.material.uniforms.uTime.value = state.time;
    for (let i = 0; i < items.length; i++) {
      const b = items[i]; b.y += b.v * (state.ambient ? dt : 0); if (b.y > 4.6) b.y = -0.2;
      const show = clamp01((density - b.th) / 0.12) * clamp01(b.y / 0.5) * clamp01((4.6 - b.y) / 0.8);
      const a = b.a + Math.sin(state.time * 0.3 + b.ph) * b.sway * 0.3;
      tmpP.set(Math.sin(a) * b.r + Math.sin(state.time * 0.7 + b.ph) * 0.12, b.y, Math.cos(a) * b.r);
      const s = b.size * show * (1 + 0.04 * Math.sin(state.time * 2.3 + b.ph)); tmpS.set(s, s, s);
      bubbles.setMatrixAt(i, tmpM.compose(tmpP, tmpQ.identity(), tmpS));
    }
    bubbles.instanceMatrix.needsUpdate = true;
    scene.environmentRotation.y = T.sweep(t) + state.time * 0.02;
    ring.material.opacity = 0.24 + 0.06 * Math.sin(state.time * 1.3) + wet * 0.12;
    ring.rotation.z = state.time * 0.05;
  }

  function applyCamera(t) {
    const aspect = state.width / state.height, centred = state.layout === "center", wide = state.layout === "wide" || (state.layout !== "tall" && !centred && aspect > 1.05); state.wide = wide;
    const vfov = camera.fov * Math.PI / 180;
    // Keep the car's visible span inside the part of the screen it is given.
    // Tall screens: the car is fitted into the band of the stage that the copy leaves free (state.frame).
    const band = Math.max(0.24, state.frame[1] - state.frame[0]);
    const paneW = centred ? 0.9 : wide ? 0.6 : 0.94, paneH = centred ? 0.86 : wide ? 0.8 : band;
    const hfovPane = 2 * Math.atan(Math.tan(vfov / 2) * aspect * paneW);
    const span = CAM.span(t);
    const need = Math.max((span / 2) / Math.tan(hfovPane / 2), (span * 0.3) / Math.tan((vfov * paneH) / 2));
    const dist = Math.max(CAM.dist(t), need);
    const idle = Math.sin(state.time * 0.32) * 0.07 * (1 - Math.min(1, Math.abs(t - Math.round(t)) * 3));
    const yaw = CAM.yaw(t) + idle + state.px * 0.1;
    const pitch = Math.max(0.03, CAM.pitch(t) - state.py * 0.05);
    turntable.rotation.y = state.userYaw;
    stage.rotation.y = state.userYaw;
    const tx = CAM.tx(t), ty = CAM.ty(t), tz = CAM.tz(t);
    camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(tx, ty, tz);
    // Shift the picture so the car sits beside (wide) or above (tall) the copy.
    const sx = centred ? 0 : wide ? CAM.side(t) * 0.2 : 0, sy = centred ? 0.03 : wide ? 0.02 : 0.5 - (state.frame[0] + state.frame[1]) / 2;
    camera.setViewOffset(state.width, state.height, -sx * state.width, sy * state.height, state.width, state.height);
  }

  const projected = [];
  function projectHotspots() {
    if (!listeners.hotspots.length) return;
    projected.length = 0;
    for (const id in hot) {
      const h = hot[id];
      tmpP.copy(h.p).applyMatrix4(turntable.matrixWorld);
      const facing = tmpV.copy(h.n).transformDirection(turntable.matrixWorld).dot(tmpS.copy(camera.position).sub(tmpP).normalize());
      tmpP.project(camera);
      projected.push({ id, x: (tmpP.x * 0.5 + 0.5) * state.width, y: (-tmpP.y * 0.5 + 0.5) * state.height, visible: facing > 0.12 && tmpP.z < 1 && Math.abs(tmpP.x) < 1.05 && Math.abs(tmpP.y) < 1.05, facing });
    }
    listeners.hotspots.forEach(cb => cb(projected, state.shown));
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    if (w === state.width && h === state.height && renderer.getPixelRatio() === Math.min(window.devicePixelRatio || 1, dprCap)) return;
    state.width = w; state.height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  let slowFrames = 0, measured = 0;
  function frame(now) {
    state.raf = state.running ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - (state.last || now)) / 1000); state.last = now; if (state.ambient) state.time += dt;
    if (state.lost) return;
    resize();
    // Ease toward the requested position so scrolling feels fluid, never jumpy.
    const gap = state.pos - state.shown;
    state.shown += Math.abs(gap) < 0.0004 ? gap : gap * Math.min(1, dt * 7.5);
    if (!state.dragging) { state.userYaw += state.userVel * dt; state.userVel *= Math.pow(0.04, dt); if (Math.abs(state.userVel) < 0.02) state.userYaw *= Math.pow(0.12, dt); }
    state.px += (state.pointerX - state.px) * Math.min(1, dt * 4); state.py += (state.pointerY - state.py) * Math.min(1, dt * 4);
    for (let i = 0; i < 2; i++) state.frame[i] += (state.frameTo[i] - state.frame[i]) * Math.min(1, dt * 3.5);
    if (state.ready) applyState(state.shown, dt);
    applyCamera(state.shown);
    renderer.render(scene, camera);
    if (state.ready) projectHotspots();
    listeners.frame.forEach(cb => cb(state.shown));
    // If the device cannot keep up, lower the resolution rather than stutter.
    if (state.ready && measured < 90) { measured++; if (dt > 0.03) slowFrames++; if (measured === 90 && slowFrames > 40 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.5); measured = 0; slowFrames = 0; } }
  }

  // Pointer: drag sideways to spin the car; vertical swipes still scroll the page.
  canvas.style.touchAction = "pan-y";
  let lastX = 0, lastT = 0;
  const down = e => { if (e.pointerType === "mouse" && e.button !== 0) return; state.dragging = true; lastX = e.clientX; lastT = performance.now(); state.userVel = 0; if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); canvas.classList.add("is-dragging"); };
  const move = e => {
    const r = canvas.getBoundingClientRect();
    state.pointerX = ((e.clientX - r.left) / r.width - 0.5) * 2; state.pointerY = ((e.clientY - r.top) / r.height - 0.5) * 2;
    if (!state.dragging) return;
    const now = performance.now(), dx = e.clientX - lastX; state.userYaw += dx * 0.006; state.userVel = dx * 0.006 / Math.max(0.008, (now - lastT) / 1000) * 0.6; lastX = e.clientX; lastT = now;
  };
  const up = () => { state.dragging = false; canvas.classList.remove("is-dragging"); };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("pointerleave", () => { state.pointerX = 0; state.pointerY = 0; });
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); state.lost = true; });
  // A restored context has lost the baked studio reflections; bake them again so the paint is not dark.
  canvas.addEventListener("webglcontextrestored", () => { state.lost = false; try { envTarget.dispose(); } catch { /* already gone with the old context */ } envTarget = studioEnvironment(renderer); scene.environment = envTarget.texture; });

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // The site's CSP (connect-src 'self') blocks fetch(blob:), which the default bitmap loader
  // uses for textures embedded in a GLB. Image elements may load blob: URLs, so use those.
  loader.register(parser => { parser.textureLoader = new TextureLoader(parser.options.manager); return { name: "BL_image_element_textures" }; });
  const ready = new Promise((resolve, reject) => {
    loader.load(opt.model, gltf => { try { buildCar(gltf); state.ready = true; applyState(state.shown, 0); resolve(api); } catch (e) { reject(e); } },
      e => { if (opt.onProgress && e.total) opt.onProgress(e.loaded / e.total); }, reject);
  });

  const api = {
    ready, chapters: CHAPTERS,
    setPosition(p, immediate) { state.pos = Math.min(CHAPTERS - 1, Math.max(0, p)); if (immediate) state.shown = state.pos; },
    get position() { return state.shown; },
    on(name, cb) { if (listeners[name]) listeners[name].push(cb); return api; },
    start() { if (state.running) return; state.running = true; state.last = 0; state.raf = requestAnimationFrame(frame); },
    stop() { state.running = false; if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0; },
    renderOnce() { frame(performance.now()); if (!state.running && state.raf) { cancelAnimationFrame(state.raf); state.raf = 0; } },
    setQuality(q) { quality = q; dprCap = Q().dpr; },
    // Ambient motion (bubbles, idle sway) can be paused; scroll-driven changes still draw.
    setAmbient(on) { state.ambient = !!on; },
    // "wide": car beside the copy. "tall": car above it. "center": no offset. "auto": decided by the canvas shape.
    setLayout(layout) { state.layout = layout || "auto"; },
    // Tall layout only: the top and bottom of the free band, as fractions of the stage height.
    setFrame(top, bottom, immediate) { state.frameTo = [Math.max(0, top), Math.min(1, Math.max(top + 0.24, bottom))]; if (immediate) state.frame = state.frameTo.slice(); },
    get ambient() { return state.ambient; },
    debug: { state, parts, hot, camera, turntable, get foam() { return foam; } },
    info() { return { quality, dpr: renderer.getPixelRatio(), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, foam: foam ? foam.count : 0, hotspots: Object.keys(hot) }; },
    dispose() {
      api.stop(); canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }); });
      envTarget.dispose(); renderer.dispose();
    },
  };
  return api;
}
