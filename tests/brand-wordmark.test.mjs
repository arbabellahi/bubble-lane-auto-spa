import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { siteHeader, siteFooter, expandPartials } from '../server/partials.ts';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const image = 'bubble-lane-wordmark-v2.webp';

test('header and footer use the transparent wordmark at its intrinsic aspect ratio on every branded page', () => {
  const bytes = readFileSync(site + 'assets/' + image);
  assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.ok(bytes[20] & 0x10, 'Wordmark needs an alpha channel for both backgrounds');
  const width = bytes.readUIntLE(24, 3) + 1;
  const height = bytes.readUIntLE(27, 3) + 1;
  // One shared header and footer partial serves every public page.
  for (const [part, markup] of [['header', siteHeader], ['footer', siteFooter]]) {
    const img = markup.match(/<img\b[^>]*>/)?.[0];
    assert.ok(img?.includes('src="/assets/' + image + '"'), part);
    assert.ok(img.includes('width="' + width + '" height="' + height + '"'), part);
    assert.match(img, /alt="Bubble Lane Auto Spa"/, part);
  }
  let pages = 0;
  for (const file of globSync('**/*.html', { cwd: site })) {
    if (file.startsWith('admin/')) continue;
    const html = readFileSync(site + file, 'utf8');
    if (!html.includes('<!--site-header-->')) continue;
    pages++;
    assert.ok(html.includes('<!--site-footer-->'), file + ' footer');
    const rendered = expandPartials(html);
    assert.match(rendered, /<header\b[^>]*class="site-header\b/, file);
    assert.match(rendered, /<footer\b[^>]*class="site-footer\b/, file);
    assert.ok(html.includes('/assets/bl.css'), file + ' uses the shared design system');
  }
  assert.ok(pages >= 10, 'Expected every public page to use the shared header and footer');
});
