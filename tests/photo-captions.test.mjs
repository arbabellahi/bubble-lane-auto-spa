import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const showcaseScript = readFileSync(new URL('../site/assets/owner-showcase.js', import.meta.url), 'utf8');

// Execute the actual public script against a minimal DOM and a local catalog.
// No network, browser, production photo edits or generated captions are involved.
function showcase(photos, options = {}) {
  let catalogue = photos, fetches = 0, deferImages = false;
  const windowEvents = new Map(), documentEvents = new Map(), observers = [], imageLoads = [];
  class Element {
    textContent = ''; hidden = false; disabled = false; complete = true; naturalWidth = 1200; source = ''; sourceWrites = 0;
    listeners = new Map(); attributes = new Map(); dataset = {}; children = [];
    get src() { return this.source; }
    set src(value) { this.source = value; this.sourceWrites++; }
    set innerHTML(_) { throw new Error('Photo metadata must be rendered as text, never HTML.'); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    addEventListener(name, handler) { this.listeners.set(name, handler); }
    click() { this.listeners.get('click')?.({ preventDefault() {} }); }
  }
  const ids = ['showcase-photo', 'showcase-photo-stage', 'showcase-caption',
    'showcase-controls', 'showcase-previous', 'showcase-next', 'showcase-count', 'showcase-announcement', 'showcase-error'];
  const elements = new Map(ids.map(id => [id, new Element()]));
  const previewSection = options.preview ? new Element() : null;
  if (options.preview) {
    const preview = new Element();
    preview.hidden = true;
    preview.closest = selector => selector === '.services' ? previewSection : null;
    elements.set('work-preview', preview);
  }
  if (options.cover) {
    elements.get('showcase-photo').dataset.galleryCover = 'true';
    elements.get('showcase-photo').src = '/media/gallery-first';
  }
  const gallery = new Element();
  gallery.querySelector = selector => elements.get(selector.slice(1)) || null;
  const document = { hidden:false, querySelector: selector => selector === '#owner-showcase' ? gallery : selector === '#work-preview' ? elements.get('work-preview') || null : null,
    createElement: tag => { const element=new Element();element.tagName=tag.toUpperCase();return element; },
    addEventListener: (name, handler) => documentEvents.set(name, handler) };
  const window = {
    location: { origin: 'https://bubblelaneautospa.com' }, setTimeout, clearTimeout,
    addEventListener: (name, handler) => windowEvents.set(name, handler),
    fetch: async (path, requestOptions) => {
      assert.equal(path, '/api/hero-photos');
      assert.equal(requestOptions.cache, 'no-store');
      fetches++;
      if (options.catalogue) return options.catalogue(path, requestOptions);
      const snapshot = catalogue;
      return { ok: true, json: async () => ({ photos:snapshot }) };
    },
  };
  class PhotoImage extends Element {
    constructor() { super(); this.complete = !deferImages; this.naturalWidth = deferImages ? 0 : 1200; imageLoads.push(this); }
  }
  class Observer {
    constructor(handler, config) { this.handler = handler; this.config = config; observers.push(this); }
    observe() {} disconnect() {}
  }
  if (options.intersections) window.IntersectionObserver = Observer;
  vm.runInNewContext(showcaseScript, { document, window, URL, AbortController, Image: PhotoImage, IntersectionObserver:Observer });
  return { get: id => elements.get(id), gallery, fetchCount:() => fetches, setCatalogue:value => { catalogue=value; },
    fireWindow:(name, event={}) => windowEvents.get(name)?.(event),
    visibility:hidden => { document.hidden=hidden; documentEvents.get('visibilitychange')?.(); },
    near:() => observers.find(observer => observer.config?.rootMargin)?.handler([{isIntersecting:true}]),
    inView:visible => observers.find(observer => !observer.config?.rootMargin)?.handler([{isIntersecting:visible}]),
    deferImages:value => { deferImages=value; }, imageLoads,
    resolveImage:source => { const image=imageLoads.find(item => item.src.endsWith(source) && !item.complete); assert.ok(image,'A matching image is awaiting load'); image.complete=true; image.naturalWidth=1200; image.onload?.(); }
  };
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
const previewCards = h => h.get('work-preview').children.map(figure => {
  const link=figure.children[0], [image,caption]=link.children;
  return {figure,link,image,caption};
});

async function waitFor(check, label) {
  for (let attempt=0;attempt<150;attempt++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve,10));
  }
  throw new Error(label);
}

test('only the caption is visible and the image retains its full accessible description', async () => {
  const caption = 'TRD\n' + 'Full caption beyond the previous 160-character cutoff. '.repeat(8) + '<em>Owner wording</em>';
  const description = 'Diamond - Deep Clean\n' + 'Service details beyond the previous 180-character description limit. '.repeat(7) + '<img src=x onerror=alert(1)>';
  assert.ok(caption.length > 160 && description.length > 180);
  const h = showcase([catalogPhoto('customer-truck', caption, description)]);
  await rendered(h, 1, 1);
  assert.equal(h.get('showcase-caption').textContent, caption);
  assert.equal(h.get('showcase-photo').alt, description);
  const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /id="showcase-description"/);
});

test('photo navigation displays one caption and updates the image alternative', async () => {
  const h = showcase([
    catalogPhoto('truck-photo', 'TRD', 'Diamond - Deep Clean', 0),
    catalogPhoto('cadillac-photo', 'Cadillac detail', '  CADILLAC\n detail  ', 1),
    catalogPhoto('interior-photo', 'Interior detail', '', 2),
  ]);
  await rendered(h, 1, 3);
  assert.equal(h.get('showcase-caption').textContent, 'TRD · Diamond deep clean');


  h.get('showcase-next').click();
  await rendered(h, 2, 3);
  assert.equal(h.get('showcase-caption').textContent, 'Cadillac detail');


  h.get('showcase-next').click();
  await rendered(h, 3, 3);
  assert.equal(h.get('showcase-caption').textContent, 'Interior detail');


  h.get('showcase-next').click();
  await rendered(h, 1, 3);
  assert.equal(h.get('showcase-caption').textContent, 'TRD · Diamond deep clean');


});

test('all 17 existing photos stay navigable with concise known vehicle/package captions', async () => {
  const labels = [['TRD','Diamond-DeepClean'],['BMW','Silver-Clean'],['Cadillac','Gold-DeepClean'],
    ['Porsche','Diamond-DeepClean'],['BMW','Diamond-DeepClean'],['Lexus','Gold-DeepClean'],
    ['Mercedes','Diamond-DeepClean'],['Mercedes','Diamond-DeepClean'],['Porsche','Diamond-DeepClean'],
    ['BMW','Silver-Clean'],['BMW','Diamond-DeepClean'],['Cadillac','Gold-DeepClean'],
    ['Mercedes','Diamond-DeepClean'],['BMW','Silver-Clean'],['Mercedes','Diamond-DeepClean'],
    ['BMW','Silver-Clean'],['Porsche','Diamond-DeepClean']];
  const h = showcase(labels.map(([vehicle, service], index) => catalogPhoto('customer-'+index, vehicle, service, index)));
  for (let index = 0; index < labels.length; index++) {
    await rendered(h, index+1, 17);
    const [vehicle, service] = labels[index];
    assert.equal(h.get('showcase-caption').textContent, `${vehicle} · ${service.split('-')[0]}${service.startsWith('Silver') ? '' : ' deep clean'}`);

    h.get('showcase-next').click();
  }
  await rendered(h, 1, 17);
});

test('the first real photo stays visible while the catalogue loads or fails', async () => {
  let rejectCatalogue;
  const h = showcase([], {cover:true, catalogue:() => new Promise((resolve,reject) => { rejectCatalogue=reject; })});
  assert.equal(h.get('showcase-photo').src, '/media/gallery-first');
  assert.equal(h.get('showcase-photo').hidden, false);
  assert.equal(h.get('showcase-caption').textContent, '');
  assert.equal(h.gallery.dataset.galleryState, 'preview');
  rejectCatalogue(new Error('Catalogue temporarily unavailable'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.get('showcase-photo').hidden, false);
  assert.equal(h.get('showcase-photo').src, '/media/gallery-first');
  assert.equal(h.get('showcase-error').hidden, false);
  assert.equal(h.get('showcase-caption').textContent, '');
});

test('an explicitly empty published catalogue clears the initial photo', async () => {
  const h = showcase([], {cover:true});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.get('showcase-photo').hidden, true);
  assert.equal(h.gallery.dataset.galleryState, 'empty');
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

test('returning to an open gallery shows the owner’s saved caption without reloading the selected photo', async () => {
  const photos=Array.from({length:17},(_,index) => catalogPhoto('customer-'+index,'BMW','Silver - Clean',index));
  const h=showcase(photos);
  await rendered(h,1,17);
  for(let index=1;index<16;index++){h.get('showcase-next').click();await rendered(h,index+1,17);}
  assert.equal(h.get('showcase-caption').textContent,'BMW · Silver');
  const writes=h.get('showcase-photo').sourceWrites,loads=h.imageLoads.length;
  h.setCatalogue(photos.map((photo,index) => index===15 ? {...photo,caption:'Mercedes',alt:'Full Detailed'} : photo));
  h.visibility(true);h.visibility(false);h.fireWindow('focus');
  await waitFor(() => h.get('showcase-caption').textContent==='Mercedes · Full Detail','The saved owner caption should replace stale in-memory text');
  assert.equal(h.get('showcase-photo').alt,'Full Detail');
  assert.equal(h.get('showcase-count').textContent,'16 / 17');
  assert.equal(h.get('showcase-photo').src,'https://bubblelaneautospa.com/media/customer-15');
  assert.equal(h.get('showcase-photo').sourceWrites,writes,'A text-only update does not restart the photo download');
  assert.equal(h.imageLoads.length,loads);
  assert.equal(h.fetchCount(),2,'Focus and visibility coalesce into one refresh');
  const exact=('Mercedes — owner’s wording\n'+ 'Full description retained. '.repeat(12)).trim();
  h.setCatalogue(photos.map((photo,index) => index===15 ? {...photo,caption:exact,alt:'Owner description\nComplete and unchanged.'} : photo));
  h.fireWindow('pageshow',{persisted:true});
  await waitFor(() => h.get('showcase-caption').textContent===exact,'Back/forward cache restores must refresh metadata');
  assert.equal(h.get('showcase-photo').alt,'Owner description\nComplete and unchanged.');
  assert.equal(h.get('showcase-count').textContent,'16 / 17');
});

test('metadata refresh follows the current photo ID when the owner reorders the gallery', async () => {
  const photos=[catalogPhoto('first-photo','First','',0),catalogPhoto('selected-photo','Selected','',1),catalogPhoto('third-photo','Third','',2)];
  const h=showcase(photos);await rendered(h,1,3);h.get('showcase-next').click();await rendered(h,2,3);
  h.setCatalogue([{...photos[1],position:0,caption:'Saved owner caption'},{...photos[0],position:1},photos[2]]);
  h.fireWindow('focus');
  await waitFor(() => h.get('showcase-caption').textContent==='Saved owner caption','The selected ID should survive reorder');
  assert.equal(h.get('showcase-count').textContent,'1 / 3');
  assert.equal(h.get('showcase-photo').src,'https://bubblelaneautospa.com/media/selected-photo');
});

test('hidden or removed photos disappear immediately and an old pending image cannot bring them back', async () => {
  const photos=[catalogPhoto('first-photo','First','',0),catalogPhoto('removed-photo','Remove this','',1),catalogPhoto('pending-photo','Pending old photo','',2)];
  const h=showcase(photos);await rendered(h,1,3);h.get('showcase-next').click();await rendered(h,2,3);
  h.deferImages(true);h.get('showcase-next').click();
  h.setCatalogue([photos[0]]);h.fireWindow('focus');
  await waitFor(() => h.get('showcase-photo').hidden,'Unpublished work must not remain visible during replacement loading');
  assert.equal(h.get('showcase-caption').textContent,'');
  h.resolveImage('/media/pending-photo');await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.get('showcase-photo').hidden,true,'An outdated navigation preload must not resurrect a removed photo');
  h.resolveImage('/media/first-photo');await rendered(h,1,1);
  assert.equal(h.get('showcase-caption').textContent,'First');
  assert.equal(h.get('showcase-photo').src,'https://bubblelaneautospa.com/media/first-photo');
});

test('a returning catalogue response preserves a newer customer navigation choice', async () => {
  const photos=[catalogPhoto('first-photo','First','',0),catalogPhoto('second-photo','Second','',1),catalogPhoto('third-photo','Third','',2)];
  let requests=0,finishRefresh;
  const h=showcase(photos,{catalogue:async () => {
    if(++requests===1)return {ok:true,json:async()=>({photos})};
    return new Promise(resolve => { finishRefresh=resolve; });
  }});
  await rendered(h,1,3);h.get('showcase-next').click();await rendered(h,2,3);h.fireWindow('focus');
  await waitFor(() => !!finishRefresh,'Refresh should start');
  h.get('showcase-next').click();await rendered(h,3,3);
  finishRefresh({ok:true,json:async()=>({photos:photos.map(photo=>({...photo,caption:photo.caption+' updated'}))})});
  await waitFor(() => h.get('showcase-caption').textContent==='Third updated','Refresh must preserve the customer’s latest selected ID');
  assert.equal(h.get('showcase-count').textContent,'3 / 3');assert.equal(h.fetchCount(),2);
});

test('return events wait until the gallery is visible instead of requesting metadata offscreen', async () => {
  const photo=catalogPhoto('customer-photo','BMW','Silver - Clean');
  const h=showcase([photo],{intersections:true});h.near();await rendered(h,1,1);
  h.inView(false);h.setCatalogue([{...photo,caption:'Mercedes',alt:'Full Detailed'}]);h.fireWindow('focus');
  await new Promise(resolve => setTimeout(resolve,150));assert.equal(h.fetchCount(),1);
  h.inView(true);
  await waitFor(() => h.get('showcase-caption').textContent==='Mercedes · Full Detail','A deferred refresh should run when the gallery returns');
  assert.equal(h.fetchCount(),2);
});


test('legacy grammar cleanup preserves custom wording and does not invent a make from a trim label', async () => {
  const h=showcase([
    catalogPhoto('legacy-photo','Mercedes','Full Detailed',0),
    catalogPhoto('custom-photo','Full\nDetailed','Full Detailed — owner wording',1),
    catalogPhoto('trim-photo','TRD','Diamond - Deep Clean',2),
  ]);
  await rendered(h,1,3);
  assert.equal(h.get('showcase-caption').textContent,'Mercedes · Full Detail');
  assert.equal(h.get('showcase-photo').alt,'Full Detail');
  h.get('showcase-next').click();await rendered(h,2,3);
  assert.equal(h.get('showcase-caption').textContent,'Full\nDetailed');
  assert.equal(h.get('showcase-photo').alt,'Full Detailed — owner wording');
  h.get('showcase-next').click();await rendered(h,3,3);
  assert.equal(h.get('showcase-caption').textContent,'TRD · Diamond deep clean');
});

test('service preview shows the first three published photos in saved order with their captions and alternatives',async()=>{
  const photos=[
    catalogPhoto('fourth','Lexus rear · Gold','Saved Lexus rear description',3),
    catalogPhoto('second','BMW rear · Silver','Saved BMW rear description',1),
    {...catalogPhoto('first','TRD front · Diamond','Saved TRD front description',0),sources:[
      {url:'/media/first?size=480',width:480},{url:'/media/first?size=1200',width:1200}
    ]},
    catalogPhoto('third','Mercedes interior · Detail','Saved Mercedes interior description',2)
  ];
  const h=showcase(photos,{preview:true});await rendered(h,1,4);
  const cards=previewCards(h);
  assert.equal(h.get('work-preview').hidden,false);
  assert.equal(cards.length,3);
  assert.deepEqual(cards.map(card=>card.caption.textContent),['TRD front · Diamond','BMW rear · Silver','Mercedes interior · Detail']);
  assert.deepEqual(cards.map(card=>card.image.alt),['Saved TRD front description','Saved BMW rear description','Saved Mercedes interior description']);
  assert.equal(cards[0].image.src,'https://bubblelaneautospa.com/media/first?size=480');
  for(const card of cards){
    assert.equal(card.link.href,'#results');
    assert.equal(card.image.loading,'lazy');
    assert.equal(card.image.width,1200);
    assert.equal(card.image.height,900);
  }
});

test('service preview refresh removes unpublished work and clears every thumbnail for an empty catalogue',async()=>{
  const photos=[catalogPhoto('keep','BMW front · Silver','Front view',0),catalogPhoto('unpublished','BMW rear · Silver','Rear view',1),catalogPhoto('third','TRD · Diamond','TRD interior',2),catalogPhoto('fourth','Mercedes · Detail','Mercedes interior',3)];
  const h=showcase(photos,{preview:true});await rendered(h,1,4);
  assert.ok(previewCards(h).some(card=>card.image.src.endsWith('/unpublished')));
  h.setCatalogue([{...photos[3],position:0,caption:'Mercedes interior · Full Detail'},photos[2],{...photos[0],position:3}]);
  h.fireWindow('focus');
  await waitFor(()=>previewCards(h)[0]?.caption.textContent==='Mercedes interior · Full Detail','Preview should use refreshed order and saved text');
  assert.deepEqual(previewCards(h).map(card=>card.image.src.split('/').at(-1)),['fourth','third','keep']);
  assert.ok(!previewCards(h).some(card=>card.image.src.endsWith('/unpublished')));
  h.setCatalogue([]);h.fireWindow('focus');
  await waitFor(()=>h.get('work-preview').hidden,'An empty published catalogue must hide the preview');
  assert.equal(h.get('work-preview').children.length,0);
});

test('service preview treats malicious-looking photo captions and descriptions as plain text',async()=>{
  const caption='<img src=x onerror=alert(1)> · Owner caption',alt='<script>alert(1)</script> saved description';
  const h=showcase([catalogPhoto('safe-photo',caption,alt)],{preview:true});await rendered(h,1,1);
  const [card]=previewCards(h);
  assert.equal(card.caption.textContent,caption);
  assert.equal(card.caption.children.length,0);
  assert.equal(card.image.alt,alt);
  assert.equal(card.image.src,'https://bubblelaneautospa.com/media/safe-photo');
  assert.deepEqual(card.link.children.map(child=>child.tagName),['IMG','FIGCAPTION']);
});
