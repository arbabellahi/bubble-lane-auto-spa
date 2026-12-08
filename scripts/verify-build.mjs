import { Miniflare } from "miniflare";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

// Exercise the compiled Worker in an isolated runtime, not the public website.
const config = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const serverRoot = resolve("dist/server");
const modulePaths = readdirSync(serverRoot, {recursive:true})
  .filter(name => name.endsWith(".js") && name !== "index.js");
const mf = new Miniflare({
  modules: ["index.js", ...modulePaths].map(name => ({type:"ESModule",path:resolve(serverRoot,name)})),
  modulesRoot: serverRoot,
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  cf: false,
  d1Databases: ["DB"],
  r2Buckets: ["BUCKET"],
  assets: {
    directory: resolve("dist/client"), binding: "ASSETS",
    routerConfig: { invoke_user_worker_ahead_of_assets: true, has_user_worker: true },
    assetConfig: { html_handling: "none" },
  },
  outboundService: () => new Response("External network disabled in build check", {status:502}),
});
try {
  const db = await mf.getD1Database("DB");
  for (const name of readdirSync("drizzle").filter(name => name.endsWith(".sql")).sort()) {
    const migration = readFileSync("drizzle/" + name, "utf8");
    for (const sql of migration.split("--> statement-breakpoint").filter(s => s.trim())) {
      await db.prepare(sql.trim()).run();
    }
  }
  const homepage = await mf.dispatchFetch("https://bubblelaneautospa.com/");
  assert.equal(homepage.status, 200);
  const home = await homepage.text();
  // The redesigned homepage loads the owner photos into the work gallery and
  // carries the shared request dialog, hours and source tracking.
  assert.match(home, /id="work-grid"/);
  assert.match(home, /id="request-dialog"/);
  assert.match(home, /id="business-catalog"/);
  assert.match(home, /\/assets\/visit-source\.js[\s\S]*\/assets\/request-flow\.js/);
  assert.doesNotMatch(home, /\[\[[a-z]+(?::|\]\])|<!--(?:site-header|request-dialog|visit)-->/i);
  // The 3D wash journey: markup, engine, model and the fallback stills are all served from this site.
  assert.match(home, /<section class="journey" id="journey" data-journey/);
  for (const [path, type] of [[home.match(/data-engine="([^"]+)"/)[1], /javascript/], [home.match(/data-model="([^"]+)"/)[1], /gltf|octet-stream/], ["/assets/bl-journey.js", /javascript/], ["/assets/wash/wide-0.webp", /webp/], ["/assets/wash/tall-0.webp", /webp/]]) {
    const asset = await mf.dispatchFetch("https://bubblelaneautospa.com" + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get("content-type") || "", type, path);
    await asset.arrayBuffer();
  }
  const api = await mf.dispatchFetch("https://bubblelaneautospa.com/api/hero-photos");
  assert.equal(api.status, 200);
  assert.equal((await api.json()).photos.length, 2);
  const privateAPI = await mf.dispatchFetch("https://bubblelaneautospa.com/api/admin/bookings");
  assert.equal(privateAPI.status, 401);
  const privatePage = await mf.dispatchFetch("https://bubblelaneautospa.com/admin/");
  assert.equal(privatePage.status, 401);
  assert.match(await privatePage.text(), /Sign in with ChatGPT/);
  const privateAsset = await mf.dispatchFetch("https://bubblelaneautospa.com/admin/owner.html");
  assert.equal(privateAsset.status, 404);
  const sw = await mf.dispatchFetch("https://bubblelaneautospa.com/admin/sw.js");
  assert.equal(sw.status, 200);
  assert.match(sw.headers.get("content-type"), /javascript/);
  const image = await mf.dispatchFetch("https://bubblelaneautospa.com/assets/front-after.jpg");
  assert.equal(image.status, 200);
  await image.arrayBuffer();
  const www = await mf.dispatchFetch("https://www.bubblelaneautospa.com/?source=check", {redirect:"manual"});
  assert.equal(www.status, 301);
  assert.equal(www.headers.get("location"), "https://bubblelaneautospa.com/?source=check");
  console.log("Built Worker verified: homepage, photo API, owner access, private shell, service worker, original image and www redirect.");
} finally {
  await mf.dispose();
}
