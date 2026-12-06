import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const image = 'bubble-lane-wordmark-v2.webp';

test('header and footer use the transparent wordmark at its intrinsic aspect ratio on every branded page', () => {
  const bytes = readFileSync(site + 'assets/' + image);
  assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.ok(bytes[20] & 0x10, 'Wordmark needs an alpha channel for both backgrounds');
  const width = bytes.readUIntLE(24, 3) + 1;
  const height = bytes.readUIntLE(27, 3) + 1;
  let pages = 0;
  for (const file of globSync('**/*.html', { cwd: site })) {
    const html = readFileSync(site + file, 'utf8');
    if (!/<header\b[^>]*class="site-header\b/.test(html)) continue;
    pages++;
    assert.ok(html.includes('/assets/brand-wordmark-v2.css'), file);
    for (const part of ['header', 'footer']) {
      const region = html.match(new RegExp('<' + part + '\\b[^>]*class="site-' + part + '\\b[^>]*>[\\s\\S]*?</' + part + '>'))?.[0];
      assert.ok(region, file + ' ' + part);
      const img = region.match(/<img\b[^>]*\bclass="brand-logo"[^>]*>/)?.[0];
      assert.ok(img?.includes('src="/assets/' + image + '"'), file + ' ' + part);
      assert.ok(img.includes('width="' + width + '" height="' + height + '"'), file + ' ' + part);
      assert.match(img, /alt="Bubble Lane Auto Spa(?: home)?"/, file + ' ' + part);
    }
  }
  assert.ok(pages > 0, 'Expected branded public pages');
});
