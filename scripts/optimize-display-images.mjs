// Non-destructive display derivatives. Original customer photos remain untouched.
// Requires ImageMagick with WebP support: node scripts/optimize-display-images.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'assets');
const jobs = [
  { source: 'bubble-lane-logo.jpeg', stem: 'logo', edges: [128], budget: 15000 },
  { source: 'blue-coupe-hero.png', stem: 'blue-coupe', edges: [1600, 800], budget: 150000 },
  ...['front-before', 'front-after', 'rear-before', 'rear-after'].map(stem =>
    ({ source: stem + '.jpg', stem, edges: [1600, 800], budget: 200000 })),
  { source: 'engine-bay-cleaning-original.png', stem: 'engine-bay-cleaning', edges: [1600, 800], budget: 200000 },
];

function run(args) {
  const result = spawnSync('magick', args, { maxBuffer: 20 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(result.stderr?.toString() || 'ImageMagick conversion failed.');
  return result.stdout;
}

const report = [];
for (const job of jobs) {
  const source = join(assets, job.source);
  // Keep a byte-for-byte check so the script cannot accidentally overwrite a source.
  const original = readFileSync(source);
  for (const edge of job.edges) {
    let encoded, quality;
    for (quality of [80, 76, 72, 68, 64, 60, 56, 52]) {
      encoded = run([source, '-auto-orient', '-resize', `${edge}x${edge}>`,
        '-strip', '-define', 'webp:method=6', '-quality', String(quality), 'webp:-']);
      if (encoded.length <= job.budget) break;
    }
    if (encoded.length > job.budget) throw new Error(`${job.source} at ${edge}px exceeds the ${job.budget}-byte display budget.`);
    const file = `${job.stem}-${edge}.webp`, target = join(assets, file);
    writeFileSync(target, encoded);
    const [width, height] = run(['identify', '-format', '%w %h', target]).toString().trim().split(' ').map(Number);
    report.push({ file, width, height, bytes: statSync(target).size, quality });
  }
  if (!readFileSync(source).equals(original)) throw new Error(`Original changed unexpectedly: ${job.source}`);
}
console.log(JSON.stringify(report, null, 2));
