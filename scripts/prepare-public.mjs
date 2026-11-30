import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, "public");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const entry of await readdir(path.join(root, "site"))) {
  await cp(path.join(root, "site", entry), path.join(output, entry), {
    recursive: true,
    // All customer-facing HTML is rendered by the Worker from the current catalog.
    filter: (source) => !source.endsWith(".html") && !/blue-coupe-[^/]+\.png$/.test(source),
  });
}
// The private shell is bundled in the Worker, never served as a static asset.
await rm(path.join(output, "admin", "owner.html"), { force: true });
console.log("Prepared existing customer pages and assets for the server build.");
