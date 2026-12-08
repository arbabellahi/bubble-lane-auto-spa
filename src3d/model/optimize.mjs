import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplifyPrimitive, textureCompress, meshopt, quantize, reorder } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
// Builds site/assets/models/car.glb from the Khronos "Car Concept" sample asset (CC BY 4.0).
// Usage (from src3d/): LEVEL=high node model/optimize.mjs 0.45 ../site/assets/models/car.glb
// Put the original CarConcept.glb in src3d/model/source/ first (see src3d/README.md); it is not committed.
const here = name => fileURLToPath(new URL(name, import.meta.url));
const [ratio, out, mode] = [Number(process.argv[2] || 0.45), process.argv[3] || here("../../site/assets/models/car.glb"), process.argv[4] || "meshopt"];
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(process.env.SOURCE || here("./source/CarConcept.glb"));
const root = doc.getRoot();
// The logos (and their separate copyright lines) are removed below; the model credit stays in the file.
root.getAsset().copyright = "Car Concept: model and textures by Eric Chadwick, (c) 2024 Darmstadt Graphics Group GmbH, CC BY 4.0 International. Modified for Bubble Lane Auto Spa: logos removed, simplified, recolored.";
// 1. Remove material variants (paint is set at runtime) and the Khronos logos.
for (const ext of root.listExtensionsUsed()) if (ext.extensionName === "KHR_materials_variants") ext.dispose();
const tex = root.listTextures();
tex[3].setImage(fs.readFileSync(here("./plate.png"))).setMimeType("image/png").setName("plate");
tex[10].setImage(fs.readFileSync(here("./tire-base.png"))).setMimeType("image/png").setName("tire-base");
tex[11].setImage(fs.readFileSync(here("./flat-normal.png"))).setMimeType("image/png").setName("tire-normal");
// 2. Name the unnamed material; drop the unused texture later via prune.
for (const m of root.listMaterials()) if (!m.getName()) m.setName("Trim");
// 2b. Drop the very heavy wiper blades, reuse one wheel for all four, and
//     remove data the renderer does not need (tangents; AO UVs where AO is off).
const byName = Object.fromEntries(root.listNodes().map(n => [n.getName(), n]));
byName["BodyWindshieldWipers"]?.dispose();
const kind = n => /Rim$/.test(n.getName()) ? "Rim" : /BrakePad$/.test(n.getName()) ? "BrakePad" : /BrakeDisc$/.test(n.getName()) ? "BrakeDisc" : "Tire";
const src = Object.fromEntries(byName["WheelFrontL"].listChildren().map(c => [kind(c), c]));
for (const w of ["WheelFrontL", "WheelFrontR", "WheelRearL", "WheelRearR"]) {
  for (const c of byName[w].listChildren()) {
    const k = kind(c); c.setName(w + k);
    if (w !== "WheelFrontL") c.setMesh(src[k].getMesh());
    if (/R$/.test(w)) c.setRotation([0, 0, 1, 0]); // 180° about the up axis so the same wheel faces outward
  }
}
for (const mat of root.listMaterials()) { if (mat.getOcclusionTexture() && mat.getOcclusionStrength() === 0) mat.setOcclusionTexture(null); }
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const t = prim.getAttribute("TANGENT"); if (t) prim.setAttribute("TANGENT", null);
  const mat = prim.getMaterial(); if (prim.getAttribute("TEXCOORD_1") && !(mat && mat.getOcclusionTexture())) prim.setAttribute("TEXCOORD_1", null);
}
// 3. Geometry: weld, simplify, compress.
await doc.transform(dedup(), prune(), weld());
// Per-part simplification: painted body panels and glass keep every triangle (no seam
// cracks, clean reflections); wheels, brakes, interior and hidden mechanics are reduced.
const plan = name => /^Body(Hood$|RearPanelsColor1|PanelsColor2|Pillars|RoofPanel|Door[LR]Color[12]$|Door[LR]Mirror|HoodTopgrill)/.test(name) ? null
  : /Window|Windshield$|Rearwindow|Headlights|Taillights|Turnsignals|License/.test(name) ? null
  : /Rim$/.test(name) ? { ratio: 0.42, error: 0.002 }
  : /BrakePad|BrakeDisc|Axles|Engine|Underside/.test(name) ? { ratio: 0.3, error: 0.004 }
  : /^Interior|HoodInterior|HoodUnder|TaillightsPanels|Gasket|WipersBase|Handle/.test(name) ? { ratio: ratio, error: 0.002 }
  : { ratio: 0.6, error: 0.001 };
const done = new Set();
for (const node of root.listNodes()) { const mesh = node.getMesh(); if (!mesh || done.has(mesh)) continue; done.add(mesh); const opt = plan(node.getName()); if (!opt) continue;
  for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, lockBorder: true, ...opt }); }
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 78, resize: [1024, 1024] }),
  prune(),
  ...(mode === "meshopt" ? [meshopt({ encoder: MeshoptEncoder, level: process.env.LEVEL || "medium" })] : [reorder({ encoder: MeshoptEncoder }), quantize()]),
);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute("POSITION").getCount()) / 3;
await io.write(out, doc);
console.log(out, "ratio", ratio, mode, "| tris", Math.round(tris), "| meshes", root.listMeshes().length, "| mats", root.listMaterials().length, "| textures", root.listTextures().map(t => `${t.getName()}:${t.getSize()?.join("x")}:${Math.round(t.getImage().byteLength / 1024)}KB`).join(" "), "| file", Math.round(fs.statSync(out).size / 1024) + "KB", "| ext", root.listExtensionsUsed().map(e => e.extensionName.replace("KHR_", "").replace("EXT_", "")).join(","));
