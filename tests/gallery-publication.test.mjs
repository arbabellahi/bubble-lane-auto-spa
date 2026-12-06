import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { listPhotos, publicPhotos, reorderPhotos, servePhoto, updatePhoto } from '../server/photos.ts';

// Exercise publication and the cover alias against the real handlers, without
// production data, browser automation, external requests or owner credentials.
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  const migrations = new URL('../drizzle/', import.meta.url);
  db.exec(readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()
    .map(name => readFileSync(new URL(name, migrations), 'utf8')).join('\n'));
  db.exec("INSERT INTO settings (key,value) VALUES ('photos_initialized','1')");
  t.after(() => db.close());
  function statement(sql, args = []) {
    return {
      bind(...values) { return statement(sql, values); },
      async first() { const row = db.prepare(sql).get(...args); return row ? {...row} : null; },
      async all() { return {results:db.prepare(sql).all(...args).map(row => ({...row}))}; },
      async run() { return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}; },
    };
  }
  const env = {
    DB: {prepare:statement, async batch(items) { return Promise.all(items.map(item => item.run())); }},
    BUCKET: {async get(key) { return {body:new TextEncoder().encode(key),size:key.length,httpEtag:'"'+key+'"'}; }},
    ASSETS: {async fetch() { throw new Error('This fixture uses uploaded originals.'); }},
  };
  function add(id, caption, alt, position, published = 1) {
    db.prepare('INSERT INTO photos (id,object_key,caption,alt,width,height,content_type,position,published,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id,'object-'+id,caption,alt,1200,900,'image/jpeg',position,published,'2026-11-27T12:00:00Z');
  }
  const request = (path, data) => new Request('https://bubblelaneautospa.com'+path,
    data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {});
  return {db, env, add, request};
}

test('approved Mercedes photo is inserted once after TRD and owner edits, hiding and removal survive refresh', async t => {
  const f = fixture(t);
  const trd = '948c66ec-0172-4a8d-96bf-268cd1137222';
  const mercedes = 'mercedes-amg-gt-interior-20261129';
  f.add('earlier-photo', 'Original cover', 'Original description', 0);
  f.add(trd, 'TRD', 'Diamond - Deep Clean', 1);
  f.add('later-photo', 'BMW', 'Owner text', 2);
  const before = f.db.prepare('SELECT id, caption, alt, published FROM photos ORDER BY position').all();
  let catalog = await (await publicPhotos(f.env)).json();
  assert.deepEqual(catalog.photos.map(photo => photo.id), ['earlier-photo', trd, mercedes, 'later-photo']);
  assert.deepEqual(f.db.prepare('SELECT id, caption, alt, published FROM photos WHERE id != ? ORDER BY position').all(mercedes), before);
  const firstPositions = f.db.prepare('SELECT id, position FROM photos ORDER BY position').all();
  await Promise.all([publicPhotos(f.env), listPhotos(f.env), publicPhotos(f.env)]);
  assert.deepEqual(f.db.prepare('SELECT id, position FROM photos ORDER BY position').all(), firstPositions);
  const request = f.request('/api/admin/photos/' + mercedes, {caption:'Owner edited caption', published:false});
  await updatePhoto(request, mercedes, f.env);
  catalog = await (await publicPhotos(f.env)).json();
  assert.equal(catalog.photos.length, 3);
  const owner = await (await listPhotos(f.env)).json();
  assert.equal(owner.photos.find(photo => photo.id === mercedes).caption, 'Owner edited caption');
  await updatePhoto(new Request('https://bubblelaneautospa.com/api/admin/photos/' + mercedes, {method:'DELETE'}), mercedes, f.env);
  await listPhotos(f.env);
  await publicPhotos(f.env);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS count FROM photos WHERE id = ?').get(mercedes).count, 0);
});

test('Mercedes import respects gallery capacity and never inserts without the saved TRD anchor', async t => {
  const f = fixture(t);
  f.add('different-cover', 'TRD', 'Owner photo', 0);
  assert.equal((await (await publicPhotos(f.env)).json()).photos.length, 1);
  f.add('948c66ec-0172-4a8d-96bf-268cd1137222', 'TRD', '', 1);
  for (let i = 2; i < 30; i++) f.add('saved-photo-' + i, 'Saved photo', '', i);
  assert.equal((await (await listPhotos(f.env)).json()).photos.length, 30);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS count FROM settings WHERE key = 'gallery_mercedes_gt_20261129'").get().count, 0);
});

test('saved order, owner cover ID, public cover ID and initial image agree through reorder and hiding', async t => {
  const f=fixture(t);
  f.add('photo-trd','TRD','Diamond - Deep Clean',0);
  f.add('photo-mercedes','Mercedes','Full Detailed',1);
  for(let i=2;i<17;i++) f.add('photo-customer-'+String(i).padStart(2,'0'),'Customer vehicle','',i);
  const inspect=async expected => {
    const owner=await (await listPhotos(f.env)).json(), catalog=await (await publicPhotos(f.env)).json();
    const initial=await servePhoto(f.request('/media/gallery-first'),'gallery-first',f.env);
    assert.equal(owner.coverId,expected);
    assert.equal(owner.photos.find(photo=>photo.published).id,expected);
    assert.equal(catalog.coverId,expected);
    assert.equal(catalog.photos[0].id,expected);
    assert.equal(initial.headers.get('X-Gallery-Photo-Id'),expected);
    assert.equal(await initial.text(),'object-'+expected);
    return {owner,catalog};
  };
  const before=await inspect('photo-trd');
  assert.equal(before.owner.photos.length,17);
  assert.equal(before.catalog.photos.length,17);
  const ids=['photo-mercedes',...before.owner.photos.filter(photo=>photo.id!=='photo-mercedes').map(photo=>photo.id)];
  assert.equal((await reorderPhotos(f.request('/api/admin/photos/reorder',{ids}),f.env)).status,200);
  await inspect('photo-mercedes');
  assert.equal((await updatePhoto(f.request('/api/admin/photos/photo-mercedes',{published:false}),'photo-mercedes',f.env)).status,200);
  const hidden=await inspect('photo-trd');
  assert.equal(hidden.owner.photos.length,17,'Hiding never deletes the owner’s photo');
  assert.equal(hidden.catalog.photos.length,16);
  assert.equal((await updatePhoto(f.request('/api/admin/photos/photo-mercedes',{published:true}),'photo-mercedes',f.env)).status,200);
  const restored=await inspect('photo-mercedes');
  assert.equal(restored.catalog.photos.length,17);
});

test('cover ordering has a deterministic tie-breaker and label cleanup changes only the exact legacy phrase', async t => {
  const f=fixture(t);
  // Concurrent uploads can share a position and timestamp. Both queries must
  // still select the same deterministic first visible photo.
  f.add('photo-z-last','Full Detailed','Full Detailed',0);
  f.add('photo-a-first','TRD','Full Detailed',0);
  f.add('photo-hidden','Hidden','',-1,0);
  const owner=await (await listPhotos(f.env)).json(), catalog=await (await publicPhotos(f.env)).json();
  const initial=await servePhoto(f.request('/media/gallery-first'),'gallery-first',f.env);
  assert.equal(owner.coverId,'photo-a-first');
  assert.equal(catalog.coverId,owner.coverId);
  assert.equal(initial.headers.get('X-Gallery-Photo-Id'),owner.coverId);
  assert.equal(catalog.photos[0].caption,'TRD','A trim does not supply an inferred make or model');
  assert.equal(catalog.photos[0].alt,'Full Detail');
  assert.equal(owner.photos.find(photo=>photo.id==='photo-z-last').caption,'Full Detail');
  assert.equal(f.db.prepare('SELECT alt FROM photos WHERE id = ?').get('photo-a-first').alt,'Full Detailed','Read formatting does not mutate saved owner data');
  const exact='Full Detailed is the owner’s draft\nKeep this complete custom wording.';
  let response=await updatePhoto(f.request('/api/admin/photos/photo-a-first',{caption:'Full Detailed',alt:exact}),'photo-a-first',f.env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).photo.caption,'Full Detail');
  assert.equal(f.db.prepare('SELECT caption FROM photos WHERE id = ?').get('photo-a-first').caption,'Full Detail');
  assert.equal(f.db.prepare('SELECT alt FROM photos WHERE id = ?').get('photo-a-first').alt,exact);
  response=await updatePhoto(f.request('/api/admin/photos/photo-a-first',{caption:'Custom caption',alt:' full detailed '}),'photo-a-first',f.env);
  assert.equal((await response.json()).photo.alt,'Full Detail');
});

test('reviewed captions keep the saved package for each view and respect later owner edits', async t => {
  const f = fixture(t);
  const front = '7a73ef15-8c55-414e-9801-46388f1e6586';
  const rear = 'fa4e4def-01bf-4641-ba1d-d0d838b3088d';
  const custom = '38b75dec-2da0-49f0-9177-981781f5c724';
  f.add(front, 'BMW', 'Silver - Clean', 3);
  f.add(rear, 'BMW', 'Silver - Clean', 4);
  f.add(custom, 'My custom BMW caption', 'Full Detailed', 5, 0);

  const catalog = await (await publicPhotos(f.env)).json();
  assert.deepEqual(catalog.photos.map(p => p.id), [front, rear]);
  assert.deepEqual(catalog.photos.map(p => p.caption), ['BMW front · Silver', 'BMW rear · Silver']);
  assert.match(catalog.photos[0].alt, /front seats/i);
  assert.match(catalog.photos[1].alt, /rear bench/i);

  const hidden = f.db.prepare('SELECT * FROM photos WHERE id = ?').get(custom);
  assert.equal(hidden.published, 0);
  assert.equal(hidden.caption, 'My custom BMW caption');
  assert.equal(hidden.alt, 'Full Detailed');
  // Deliberately returning to the old label after the release is an owner choice.
  f.db.prepare('UPDATE photos SET caption = ?, alt = ? WHERE id = ?').run('BMW', 'Silver - Clean', rear);
  await listPhotos(f.env);
  assert.equal(f.db.prepare('SELECT alt FROM photos WHERE id = ?').get(rear).alt, 'Silver - Clean');
});

test('short labels upgrade previously reviewed production rows while retaining later alt text and owner captions', async t => {
  const f = fixture(t);
  f.db.prepare("INSERT INTO settings (key,value) VALUES ('gallery_descriptions_20261130','1')").run();
  f.add('948c66ec-0172-4a8d-96bf-268cd1137222', 'Toyota TRD · Full Detail', 'Updated accessible description', 0);
  f.add('3ec00f00-a715-4134-bd61-79ba01f94ef6', 'Owner label', 'Owner alt', 1);
  const {photos} = await (await publicPhotos(f.env)).json();
  assert.deepEqual(photos.map(p => p.caption), ['TRD front · Full Detail', 'Mercedes-AMG GT front · Diamond deep clean', 'Owner label']);
  assert.equal(photos[0].alt, 'Updated accessible description');
  assert.equal(photos[2].alt, 'Owner alt');
});
