# The 3D wash journey

Source for the 3D car on the home page. The site serves two built files:

| Built file | Built from | Command (run in `src3d/`) |
| --- | --- | --- |
| `site/assets/bl3d.js` | `engine.js` + three.js | `npm run build` |
| `site/assets/models/car.glb` | `model/optimize.mjs` + the original model | `npm run model` |

Both built files are committed, so the site build (`npm run build` in the repo root) needs
nothing from this folder. Run `npm install` here only when you change the engine or model.

## How it fits together

- `engine.js` exports `createWash(canvas, options)`. One number, the journey position
  (0 to 5), drives everything: camera, dust, foam, rinse, the door, the hood, bubbles.
- `site/assets/bl-journey.js` turns page scroll into that position, swaps the chapter
  copy, and places the price pins over the parts the engine reports each frame.
- Without WebGL, with reduced motion, with data saver on, or without scripts, the page
  shows the stills in `site/assets/wash/` instead. Nothing on the page depends on the 3D.
- The site's security policy allows scripts from this site only. The bundle uses no
  `eval`, no workers and no WebAssembly (the mesh decoder is the plain-JS one in `vendor/`).

`dev/index.html` is a harness: serve the repo root (`python3 -m http.server 8933`) and open
`/src3d/dev/index.html?p=2&hot` to hold a position and show the hotspots.

## The car model

`model/optimize.mjs` reads `model/source/CarConcept.glb` (not committed, 11.8 MB). Download it from
<https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept/glTF-Binary>.

- "Car Concept": model and textures by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH,
  licensed CC BY 4.0. It was started from a CC0 model by Unity Fan.
- The Khronos and 3D Commerce logos on the original are trademarks outside that licence. The
  script replaces them (plate and tyre textures in `model/`) and removes the wipers,
  material variants and unused data. Painted panels and glass keep every triangle; wheels,
  interior and hidden parts are simplified. Result: about 107,000 triangles, 1.2 MB.
- The credit is shown at `/privacy#credits` and in `site/assets/models/LICENSE.txt`. Keep both
  if the model changes.

## Stills

`site/assets/wash/{wide,tall,still}-N.webp` are renders of stops 0 to 5 from the dev harness
(landscape, portrait and centred). Re-render them when the scene or camera changes.
