import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const showcaseScript = readFileSync(new URL('../site/assets/owner-showcase.js', import.meta.url), 'utf8');

// Execute the actual public script against a minimal DOM and a local catalog.
// No network, browser, production photo edits or generated captions are involved.
function showcase(photos) {
  class Element {
    textContent = ''; hidden = false; disabled = false; complete = true; naturalWidth = 1200; src = '';
    listeners = new Map(); attributes = new Map(); dataset = {};
    set innerHTML(_) { throw new Error('Photo metadata must be rendered as text, never HTML.'); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    addEventListener(name, handler) { this.listeners.set(name, handler); }
    click() { this.listeners.get('click')?.({ preventDefault() {} }); }
  }
  const ids = ['showcase-photo', 'showcase-photo-stage', 'showcase-caption', 'showcase-description',
    'showcase-controls', 'showcase-previous', 'showcase-next', 'showcase-count', 'showcase-announcement', 'showcase-error'];
  const elements = new Map(ids.map(id => [id, new Element()]));
  const gallery = new Element();
  gallery.querySelector = selector => elements.get(selector.slice(1)) || null;
  const document = { querySelector: selector => selector === '#owner-showcase' ? gallery : null };
  const window = {
    location: { origin: 'https://bubblelaneautospa.com' }, setTimeout, clearTimeout,
    fetch: async (path, options) => {
      assert.equal(path, '/api/hero-photos');
      assert.equal(options.cache, 'no-store');
      return { ok: true, json: async () => ({ photos }) };
    },
  };
  vm.runInNewContext(showcaseScript, { document, window, URL, AbortController, Image: Element });
  return { get: id => elements.get(id) };
}

async function rendered(h, index, total) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (h.get('showcase-count').textContent === `${index} / ${total}` &&
        h.get('showcase-photo-stage').attributes.get('aria-busy') === 'false') return;
    await new Promise(resolve => setImmediate(resolve));
  }
  throw new Error(`Photo ${index} did not render.`);
}

const catalogPhoto = (id, caption, alt, position = 0) => ({ id, caption, alt, position,
  url: '/media/' + id, width: 1200, height: 900 });

test('public photos show the complete multiline caption and description as safe literal text', async () => {
  const caption = 'TRD\n' + 'Full caption beyond the previous 160-character cutoff. '.repeat(8) + '<em>Owner wording</em>';
  const description = 'Diamond - Deep Clean\n' + 'Service details beyond the previous 180-character description limit. '.repeat(7) + '<img src=x onerror=alert(1)>';
  assert.ok(caption.length > 160 && description.length > 180);
  const h = showcase([catalogPhoto('customer-truck', caption, description)]);
  await rendered(h, 1, 1);
  assert.equal(h.get('showcase-caption').textContent, caption);
  assert.equal(h.get('showcase-description').textContent, description);
  assert.equal(h.get('showcase-description').hidden, false);
});

test('photo navigation shows distinct descriptions and clears duplicated or absent text', async () => {
  const h = showcase([
    catalogPhoto('truck-photo', 'TRD', 'Diamond - Deep Clean', 0),
    catalogPhoto('cadillac-photo', 'Cadillac detail', '  CADILLAC\n detail  ', 1),
    catalogPhoto('interior-photo', 'Interior detail', '', 2),
  ]);
  await rendered(h, 1, 3);
  assert.equal(h.get('showcase-description').textContent, 'Diamond - Deep Clean');
  assert.equal(h.get('showcase-description').hidden, false);
  h.get('showcase-next').click();
  await rendered(h, 2, 3);
  assert.equal(h.get('showcase-caption').textContent, 'Cadillac detail');
  assert.equal(h.get('showcase-description').hidden, true);
  assert.equal(h.get('showcase-description').textContent, '', 'The prior photo’s service must not remain on another photo.');
  h.get('showcase-next').click();
  await rendered(h, 3, 3);
  assert.equal(h.get('showcase-caption').textContent, 'Interior detail');
  assert.equal(h.get('showcase-description').hidden, true);
  assert.equal(h.get('showcase-description').textContent, '');
  h.get('showcase-next').click();
  await rendered(h, 1, 3);
  assert.equal(h.get('showcase-description').hidden, false);
  assert.equal(h.get('showcase-description').textContent, 'Diamond - Deep Clean');
});


test('responsive variants select safe catalogue sources and preserve unoptimized originals', async () => {
  const h = showcase([{...catalogPhoto('responsive-photo','Interior','Complete caption'),sources:[
    {url:'/media/responsive-photo?size=480',width:360},
    {url:'https://outside.example/photo.jpg',width:720},
    {url:'/media/responsive-photo?size=1600',width:1200}
  ]},catalogPhoto('original-photo','Original','Full-size original',1)]);
  await rendered(h,1,2);
  assert.equal(h.get('showcase-photo').srcset,'https://bubblelaneautospa.com/media/responsive-photo?size=480 360w, https://bubblelaneautospa.com/media/responsive-photo?size=1600 1200w');
  assert.equal(h.get('showcase-photo').src,'https://bubblelaneautospa.com/media/responsive-photo?size=1600');
  h.get('showcase-next').click(); await rendered(h,2,2);
  assert.equal(h.get('showcase-photo').srcset,'');
  assert.equal(h.get('showcase-photo').src,'https://bubblelaneautospa.com/media/original-photo');
});
