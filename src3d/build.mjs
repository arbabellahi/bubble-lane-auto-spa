// Bundles the 3D engine into one self-hosted ES module: site/assets/bl3d.js
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
const outfile = new URL("../site/assets/bl3d.js", import.meta.url).pathname;
await build({
  entryPoints: [new URL("./engine.js", import.meta.url).pathname],
  bundle: true, format: "esm", minify: true, target: ["es2020"], outfile, legalComments: "none",
  banner: { js: "/* Bubble Lane 3D wash journey. three.js (MIT) and the meshoptimizer reference decoder (MIT) are bundled. Source: src3d/. */" },
});
const bytes = readFileSync(outfile);
if (/\beval\(|new Function\(/.test(bytes.toString())) throw new Error("Bundle must not use eval/new Function (CSP).");
console.log(`bl3d.js ${(bytes.length / 1024).toFixed(0)} KB, ${(gzipSync(bytes).length / 1024).toFixed(0)} KB gzip`);
