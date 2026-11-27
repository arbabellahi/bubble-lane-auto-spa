(function () {
  'use strict';
  var gallery = document.querySelector('#owner-showcase');
  if (!gallery) return;
  var image = gallery.querySelector('#showcase-photo');
  var stage = gallery.querySelector('#showcase-photo-stage');
  var caption = gallery.querySelector('#showcase-caption');
  var description = gallery.querySelector('#showcase-description');
  var controls = gallery.querySelector('#showcase-controls');
  var previous = gallery.querySelector('#showcase-previous');
  var next = gallery.querySelector('#showcase-next');
  var counter = gallery.querySelector('#showcase-count');
  var announcement = gallery.querySelector('#showcase-announcement');
  var errorNote = gallery.querySelector('#showcase-error');
  if (!image || !stage || !caption || !controls || !previous || !next) return;

  var photos = [
    { id: 'initial-front', url: '/assets/front-after-1600.webp', caption: 'Front interior after cleaning.', alt: 'Driver area after cleaning, with vacuumed carpet and original seat', width: 1536, height: 1152, position: 0 },
    { id: 'initial-rear', url: '/assets/rear-after-1600.webp', caption: 'Rear interior after cleaning.', alt: 'Rear footwell after cleaning, photographed from a different angle between the seats', width: 1152, height: 1536, position: 1 }
  ];
  var activeIndex = 0, targetIndex = 0, renderRevision = 0, swipeStart = null, hasInteracted = false;
  function fullURL(value) {
    try {
      var url = new URL(value, window.location.origin + '/');
      return url.origin === window.location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch (error) { return ''; }
  }
  function normalizePhoto(photo, index) {
    if (!photo || typeof photo !== 'object' || typeof photo.url !== 'string') return null;
    var url = fullURL(photo.url);
    if (!url) return null;
    var text = typeof photo.caption === 'string' ? photo.caption.trim() : '';
    var alt = typeof photo.alt === 'string' ? photo.alt.trim() : '';
    return {
      id: typeof photo.id === 'string' ? photo.id : String(index), url: url,
      caption: text || 'Detailed at Bubble Lane Auto Spa.',
      alt: alt || text || 'Customer vehicle after detailing at Bubble Lane Auto Spa',
      width: Number(photo.width) > 0 ? Math.round(Number(photo.width)) : 1536,
      height: Number(photo.height) > 0 ? Math.round(Number(photo.height)) : 1152,
      position: Number.isFinite(Number(photo.position)) ? Number(photo.position) : index
    };
  }
  photos = photos.map(normalizePhoto);
  function updateControls() {
    controls.hidden = photos.length < 2;
    previous.disabled = next.disabled = photos.length < 2;
    if (counter) counter.textContent = (activeIndex + 1) + ' / ' + photos.length;
  }
  function clearError() { if (errorNote) { errorNote.hidden = true; errorNote.textContent = ''; } }
  function comparableText(value) { return value.trim().replace(/\s+/g, ' ').toLowerCase(); }
  function setPhotoSource(target, photo) {
    // Only the bundled fallback has responsive variants. Uploaded photo URLs
    // remain exactly as supplied by the owner's catalogue.
    var sources = photo.url === fullURL('/assets/front-after-1600.webp')
      ? '/assets/front-after-800.webp 800w, /assets/front-after-1600.webp 1536w'
      : photo.url === fullURL('/assets/rear-after-1600.webp')
        ? '/assets/rear-after-800.webp 600w, /assets/rear-after-1600.webp 1152w' : '';
    target.sizes = image.sizes || '(max-width:800px) 90vw, 700px';
    target.srcset = sources;
    target.src = photo.url;
  }
  function commitPhoto(photo, index, speak) {
    activeIndex = targetIndex = index;
    setPhotoSource(image, photo);
    // The full text is in figcaption; keep the image alternative concise.
    image.alt = photo.alt.length <= 180 ? photo.alt : photo.caption.length <= 180 ? photo.caption : 'Customer vehicle at Bubble Lane Auto Spa';
    image.width = photo.width;
    image.height = photo.height;
    caption.textContent = photo.caption;
    // The owner's description was previously only exposed as image alt text.
    // Keep it visible beneath the caption without repeating an identical fallback.
    if (description) {
      var detail = comparableText(photo.alt) === comparableText(photo.caption) ? '' : photo.alt;
      description.textContent = detail;
      description.hidden = !detail;
    }
    stage.setAttribute('aria-busy', 'false');
    clearError(); updateControls();
    if (speak && announcement) announcement.textContent = 'Photo ' + (index + 1) + ' of ' + photos.length + '. ' + photo.caption + (description && !description.hidden ? '. ' + description.textContent : '');
  }
  function loadPhoto(photo) {
    if (image.complete && image.naturalWidth > 0 && image.src === photo.url) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var preload = new Image(), settled = false;
      var timer = window.setTimeout(function () { finish(false); }, 12000);
      function finish(ok) {
        if (settled) return;
        settled = true; window.clearTimeout(timer); preload.onload = preload.onerror = null;
        if (ok) resolve(); else reject(new Error('Photo unavailable'));
      }
      preload.onload = function () { finish(preload.naturalWidth > 0); };
      preload.onerror = function () { finish(false); };
      setPhotoSource(preload, photo);
      if (preload.complete) finish(preload.naturalWidth > 0);
    });
  }
  function showPhoto(index, speak) {
    if (!photos.length) return;
    targetIndex = (index + photos.length) % photos.length;
    var destination = targetIndex, photo = photos[destination], revision = ++renderRevision;
    stage.setAttribute('aria-busy', 'true'); clearError();
    loadPhoto(photo).then(function () {
      if (revision === renderRevision) commitPhoto(photo, destination, speak);
    }).catch(function () {
      if (revision !== renderRevision) return;
      stage.setAttribute('aria-busy', 'false');
      if (errorNote) { errorNote.hidden = false; errorNote.textContent = 'That photo couldn’t load. Try another photo.'; }
    });
  }
  function selectPhoto(index) { activateGallery(); hasInteracted = true; showPhoto(index, true); }
  function step(amount) { if (photos.length > 1) selectPhoto(targetIndex + amount); }
  previous.addEventListener('click', function () { step(-1); });
  next.addEventListener('click', function () { step(1); });
  gallery.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    else if (event.key === 'Home') { event.preventDefault(); selectPhoto(0); }
    else if (event.key === 'End') { event.preventDefault(); selectPhoto(photos.length - 1); }
  });
  stage.addEventListener('pointerdown', function (event) {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
  });
  stage.addEventListener('pointermove', function (event) {
    if (!swipeStart || swipeStart.id !== event.pointerId) return;
    var dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipeStart.horizontal = true;
      try { if (!stage.hasPointerCapture(event.pointerId)) stage.setPointerCapture(event.pointerId); } catch (error) { /* Pointer may have ended. */ }
      if (event.cancelable) event.preventDefault();
    }
  }, { passive: false });
  stage.addEventListener('pointerup', function (event) {
    if (!swipeStart || swipeStart.id !== event.pointerId) return;
    var dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y;
    if (swipeStart.horizontal && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1);
    swipeStart = null;
  });
  stage.addEventListener('pointercancel', function () { swipeStart = null; });
  updateControls();

  // Wait until the customer reaches the real-work section. Avoid paying for
  // either the fallback image or the owner cover during the cinematic hero.
  var activated = false, galleryObserver;
  function activateGallery() {
    if (activated) return;
    activated = true;
    if (galleryObserver) galleryObserver.disconnect();
    image.loading = 'eager';
    var deferredSource = typeof image.getAttribute === 'function' ? image.getAttribute('data-src') : null;
    if (deferredSource) {
      var source = fullURL(deferredSource);
      if (source) {
        var deferredSet = image.getAttribute('data-srcset');
        if (deferredSet) image.srcset = deferredSet;
        image.src = source;
      }
    }
    // Published owner photos enhance the fallback; failures leave it usable.
    if (typeof window.fetch !== 'function') return;
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var catalogTimer = window.setTimeout(function () { if (controller) controller.abort(); }, 8000);
    window.fetch('/api/hero-photos', { headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller ? controller.signal : undefined })
    .then(function (response) { if (!response.ok) throw new Error('Photos unavailable'); return response.json(); })
    .then(function (result) {
      if (!result || !Array.isArray(result.photos)) return;
      var published = result.photos.map(normalizePhoto).filter(Boolean).sort(function (a, b) { return a.position - b.position; });
      if (!published.length) return;
      var existing = hasInteracted ? published.findIndex(function (photo) { return photo.url === image.src; }) : -1;
      var firstIndex = existing >= 0 ? existing : 0;
      return loadPhoto(published[firstIndex]).then(function () {
        // The owner's first photo is the cover unless the visitor has already chosen a photo.
        var current = hasInteracted ? published.findIndex(function (photo) { return photo.url === image.src; }) : -1;
        if (current >= 0) firstIndex = current;
        ++renderRevision;
        photos = published;
        commitPhoto(photos[firstIndex], firstIndex, false);
      });
    }).catch(function () { /* Original customer photos remain available. */ })
    .finally(function () { window.clearTimeout(catalogTimer); });
  }
  if (typeof window.IntersectionObserver === 'function') {
    galleryObserver = new window.IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) activateGallery();
    }, { rootMargin: '300px 0px' });
    galleryObserver.observe(gallery);
  } else activateGallery();
}());
