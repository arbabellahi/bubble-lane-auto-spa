// Dev harness: ?p=2.0 holds a journey position; ?hot shows hotspot markers; no query = follows the mouse wheel.
import { createWash, supported } from "/site/assets/bl3d.js";
const q = new URLSearchParams(location.search);
const canvas = document.getElementById("stage");
window.__state = { supported: supported() };
const wash = createWash(canvas, { model: "/site/assets/models/car.glb", quality: q.get("q") || "auto", layout: q.get("layout") || "auto", door: q.get("door") ? q.get("door").split(",").map(Number) : undefined });
window.__wash = wash;
let p = Number(q.get("p") || 0);
wash.setPosition(p, true);
if (q.has("hot")) {
  const dots = document.getElementById("dots"), els = {};
  wash.on("hotspots", list => list.forEach(h => { const el = els[h.id] || (els[h.id] = dots.appendChild(Object.assign(document.createElement("div"), { className: "dot", textContent: h.id }))); el.hidden = !h.visible; el.style.left = h.x + "px"; el.style.top = h.y + "px"; }));
}
addEventListener("wheel", e => { p = Math.min(5, Math.max(0, p + e.deltaY * 0.0012)); wash.setPosition(p); });
wash.ready.then(() => { const f = wash.debug.foam; window.__state.areas = f.userData.areas; window.__state.front = f.userData.items.filter(i => i.z > 1.0).length + '/' + f.userData.items.length; window.__state.ready = true; window.__state.info = wash.info(); }).catch(e => { window.__state.error = String(e && e.message || e); });
if (q.has('yaw')) { wash.debug.state.dragging = true; wash.debug.state.userYaw = Number(q.get('yaw')); }
if (q.has('hood')) wash.ready.then(() => { const h = wash.debug.parts.hood; window.__state.hood = { pos: h.position.toArray(), rot: [h.rotation.x, h.rotation.y, h.rotation.z], kids: h.children.map(c => c.name) }; const d = wash.debug.parts.doorL; window.__state.door = { pos: d.position.toArray() }; });
wash.start();
