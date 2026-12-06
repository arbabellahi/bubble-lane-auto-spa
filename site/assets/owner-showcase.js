(function () {
  'use strict';
  var gallery = document.querySelector('#owner-showcase');
  if (!gallery) return;
  var image = gallery.querySelector('#showcase-photo');
  var stage = gallery.querySelector('#showcase-photo-stage');
  var caption = gallery.querySelector('#showcase-caption');
  var controls = gallery.querySelector('#showcase-controls');
  var previous = gallery.querySelector('#showcase-previous');
  var next = gallery.querySelector('#showcase-next');
  var counter = gallery.querySelector('#showcase-count');
  var announcement = gallery.querySelector('#showcase-announcement');
  var errorNote = gallery.querySelector('#showcase-error');
  if (!image || !stage || !caption || !controls || !previous || !next) return;

  var photos = [];
  var activeIndex = 0, targetIndex = 0, renderRevision = 0, swipeStart = null, displayedPhoto = null;
  var hasCover = image.dataset.galleryCover === 'true';
  gallery.dataset.galleryState = hasCover ? 'preview' : 'loading';
  image.hidden = !hasCover;
  stage.setAttribute('aria-busy', hasCover && image.complete && image.naturalWidth > 0 ? 'false' : 'true');
  caption.textContent = hasCover ? '' : 'Loading our latest work…';
  if (hasCover) {
    image.addEventListener('load', function () {
      if (!photos.length) stage.setAttribute('aria-busy', 'false');
    });
    image.addEventListener('error', function () {
      if (!photos.length) showEmpty('error', 'Our photos couldn’t load right now. Please refresh to try again.');
    });
  }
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
    // One exact legacy grammar correction; never rewrite a custom description.
    if (/^full[ \t]+detailed$/i.test(text)) text = 'Full Detail';
    if (/^full[ \t]+detailed$/i.test(alt)) alt = 'Full Detail';
    // Translate only the existing short owner labels. Longer, custom captions
    // and descriptions remain verbatim, including line breaks and punctuation.
    var vehicles = {trd:'TRD','toyota trd':'Toyota TRD',bmw:'BMW',cadillac:'Cadillac',porsche:'Porsche',lexus:'Lexus',mercedes:'Mercedes'};
    var vehicle = Object.prototype.hasOwnProperty.call(vehicles, text.toLowerCase()) ? vehicles[text.toLowerCase()] : '';
    var service = /^(silver)\s*[-–—]\s*clean$/i.exec(alt) || /^(gold|diamond)\s*[-–—]\s*(?:extra\s+)?deep\s*clean$/i.exec(alt);
    if (vehicle && service && !/[\r\n]/.test(alt)) {
      var packageName = service[1].charAt(0).toUpperCase() + service[1].slice(1).toLowerCase();
      text = vehicle + ' · ' + packageName + (packageName === 'Silver' ? '' : ' deep clean');
      alt = text;
    }
    if (vehicle && alt === 'Full Detail') text = vehicle + ' · Full Detail';
    return {
      id: typeof photo.id === 'string' ? photo.id : String(index), url: url,
      sources: Array.isArray(photo.sources) ? photo.sources.map(function (source) {
        return source && typeof source.url === 'string' && Number.isInteger(source.width) && source.width > 0 && source.width <= 12000 && fullURL(source.url)
          ? {url:fullURL(source.url),width:source.width} : null;
      }).filter(Boolean).sort(function(a,b) { return a.width-b.width; }) : [],
      caption: /^Detailed at Bubble Lane Auto Spa[.]?$/i.test(text) ? '' : text,
      alt: alt || text || 'Customer vehicle after detailing at Bubble Lane Auto Spa',
      width: Number(photo.width) > 0 ? Math.round(Number(photo.width)) : 1536,
      height: Number(photo.height) > 0 ? Math.round(Number(photo.height)) : 1152,
      position: Number.isFinite(Number(photo.position)) ? Number(photo.position) : index
    };
  }
  function updateControls() {
    controls.hidden = photos.length < 2;
    previous.disabled = next.disabled = photos.length < 2;
    if (counter) counter.textContent = photos.length ? (activeIndex + 1) + ' / ' + photos.length : '';
  }
  function clearError() { if (errorNote) { errorNote.hidden = true; errorNote.textContent = ''; } }
  function showEmpty(state, message) {
    gallery.dataset.galleryState = state;
    image.hidden = true;
    displayedPhoto = null;
    stage.setAttribute('aria-busy', 'false');
    caption.textContent = message;
    clearError(); updateControls();
  }
  function showCatalogError() {
    // A catalogue failure must not remove the real photo already supplied by
    // the HTML. The alias still checks the owner's publication state itself.
    if (hasCover && !image.hidden) {
      stage.setAttribute('aria-busy', 'false');
      if (errorNote) { errorNote.hidden = false; errorNote.textContent = 'More photos couldn’t load right now. Please refresh to browse the gallery.'; }
      return;
    }
    showEmpty('error', 'Our photos couldn’t load right now. Please refresh to try again.');
  }
  function photoSourceKey(photo) { return JSON.stringify([photo.id, photo.url, photo.sources, photo.width, photo.height]); }
  function setPhotoSource(target, photo) {
    // Select a derivative for the actual contained-photo width, not the wider frame.
    var rect = typeof stage.getBoundingClientRect === 'function' ? stage.getBoundingClientRect() : null;
    var shownWidth = rect && rect.width > 0 && rect.height > 0
      ? Math.min(rect.width, rect.height * photo.width / photo.height) : 0;
    var sizes = shownWidth ? Math.ceil(shownWidth) + 'px' : '(max-width:800px) 92vw, 1200px';
    var srcset = photo.sources.map(function (source) { return source.url + ' ' + source.width + 'w'; }).join(', ');
    var src = photo.sources.length ? photo.sources[photo.sources.length-1].url : photo.url;
    if (target.sizes !== sizes) target.sizes = sizes;
    if (target.srcset !== srcset) target.srcset = srcset;
    if (target.src !== src) target.src = src;
  }
  function commitPhoto(photo, index, speak) {
    activeIndex = targetIndex = index;
    displayedPhoto = photo;
    setPhotoSource(image, photo);
    image.alt = photo.alt;
    image.width = photo.width;
    image.height = photo.height;
    image.hidden = false;
    gallery.dataset.galleryState = 'ready';
    caption.textContent = photo.caption;
    stage.setAttribute('aria-busy', 'false');
    clearError(); updateControls();
    if (speak && announcement) announcement.textContent = 'Photo ' + (index + 1) + ' of ' + photos.length + '. ' + photo.caption;
  }
  function loadPhoto(photo) {
    if (image.complete && image.naturalWidth > 0 && displayedPhoto && photoSourceKey(displayedPhoto) === photoSourceKey(photo) && gallery.dataset.galleryState === 'ready') return Promise.resolve();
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
      if (image.hidden) {
        gallery.dataset.galleryState = 'error';
        caption.textContent = 'This photo couldn’t load right now.';
      }
      if (errorNote) { errorNote.hidden = false; errorNote.textContent = photos.length > 1 ? 'Try another photo with Previous or Next.' : 'Please refresh to try again.'; }
    });
  }
  function selectPhoto(index) { activateGallery(); showPhoto(index, true); refreshCatalog(false); }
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
  if (typeof window.ResizeObserver === 'function') {
    new window.ResizeObserver(function () {
      if (!image.hidden && photos[activeIndex]) setPhotoSource(image,photos[activeIndex]);
    }).observe(stage);
  }
  updateControls();

  // The first real photo starts in the HTML. Fetch navigation/caption metadata
  // near the section without hiding that image behind a loading placeholder.
  var preview = document.querySelector('#work-preview');
  var previewSection = preview && preview.closest('.services');
  var previewVisible = false;
  function renderPreview() {
    if (!preview) return;
    preview.replaceChildren();
    photos.slice(0, 3).forEach(function (photo) {
      var figure = document.createElement('figure');
      var link = document.createElement('a');
      var thumb = document.createElement('img');
      var label = document.createElement('figcaption');
      link.href = '#results';
      thumb.src = photo.sources && photo.sources.length ? photo.sources[0].url : photo.url;
      thumb.alt = photo.alt;
      thumb.width = photo.width; thumb.height = photo.height;
      thumb.loading = 'lazy'; thumb.decoding = 'async';
      label.textContent = photo.caption || 'View our work';
      link.append(thumb, label); figure.append(link); preview.append(figure);
    });
    preview.hidden = !photos.length;
  }
  var activated = false, galleryObserver, catalogRequest = null, lastCatalogAt = 0;
  var galleryVisible = !('IntersectionObserver' in window), refreshNeeded = false, returnTimer = 0;
  function canRefresh() { return (galleryVisible || previewVisible) && !document.hidden; }
  function queueReturnRefresh() {
    refreshNeeded = true;
    window.clearTimeout(returnTimer);
    if (!activated || !canRefresh()) return;
    // Focus and visibility commonly arrive together when leaving the owner tab.
    returnTimer = window.setTimeout(function () { returnTimer = 0; refreshCatalog(true); }, 120);
  }
  function activateGallery() {
    if (activated) return;
    activated = true;
    if (galleryObserver) galleryObserver.disconnect();
    image.loading = 'eager';
    refreshCatalog(true, true);
  }
  function refreshCatalog(force, initial) {
    if (!activated) return;
    if (!initial && !canRefresh()) { if (force) refreshNeeded = true; return; }
    if (catalogRequest) { if (force) refreshNeeded = true; return catalogRequest; }
    // Refresh on return, re-entry or a later gallery interaction, not on a timer.
    if (!initial && !force && !refreshNeeded && Date.now() - lastCatalogAt < 30000) return;
    refreshNeeded = false;
    lastCatalogAt = Date.now();
    if (typeof window.fetch !== 'function') {
      showCatalogError();
      return;
    }
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var catalogTimer = window.setTimeout(function () { if (controller) controller.abort(); }, 8000);
    catalogRequest = window.fetch('/api/hero-photos', { headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller ? controller.signal : undefined })
    .then(function (response) { if (!response.ok) throw new Error('Photos unavailable'); return response.json(); })
    .then(function (result) {
      if (!result || !Array.isArray(result.photos)) throw new Error('Photos unavailable');
      var published = result.photos.map(normalizePhoto).filter(Boolean).sort(function (a, b) { return a.position - b.position; });
      lastCatalogAt = Date.now();
      var requested = photos[targetIndex] || displayedPhoto;
      var existing = requested ? published.findIndex(function (photo) { return photo.id === requested.id; }) : -1;
      var displayed = displayedPhoto ? published.findIndex(function (photo) { return photo.id === displayedPhoto.id; }) : -1;
      var nextIndex = existing >= 0 ? existing : displayed >= 0 ? displayed : Math.min(activeIndex, Math.max(0, published.length - 1));
      // Invalidate older image preloads before replacing metadata. A removed or
      // hidden photo must disappear even if its replacement is still loading.
      renderRevision++;
      if (displayedPhoto && displayed < 0) {
        image.hidden = true; displayedPhoto = null; caption.textContent = '';
      }
      photos = published;
      renderPreview();
      activeIndex = displayed >= 0 ? displayed : nextIndex;
      if (!published.length) { activeIndex = targetIndex = 0; showEmpty('empty', 'New photos from our shop are on the way.'); return; }
      updateControls();
      showPhoto(nextIndex, false);
    }).catch(function () { if (!photos.length) showCatalogError(); })
    .finally(function () {
      window.clearTimeout(catalogTimer); catalogRequest = null;
      if (refreshNeeded && canRefresh()) queueReturnRefresh();
    });
    return catalogRequest;
  }
  if (typeof window.IntersectionObserver === 'function') {
    galleryObserver = new window.IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) activateGallery();
    }, { rootMargin: '300px 0px' });
    galleryObserver.observe(gallery);
    if (previewSection) galleryObserver.observe(previewSection);
    if (previewSection) new window.IntersectionObserver(function (entries) {
      previewVisible = entries.some(function (entry) { return entry.isIntersecting; });
      if (previewVisible) { if (!activated) activateGallery(); else refreshCatalog(refreshNeeded); }
    }, { threshold: 0 }).observe(previewSection);
    // Keep revalidation limited to the actual visible gallery. The first
    // observer still permits the existing one-time near-viewport preload.
    new window.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        galleryVisible = entry.isIntersecting;
        if (galleryVisible) { if (!activated) activateGallery(); else refreshCatalog(refreshNeeded); }
        else window.clearTimeout(returnTimer);
      });
    }, { threshold: 0 }).observe(gallery);
  } else activateGallery();
  window.addEventListener('focus', queueReturnRefresh);
  window.addEventListener('pageshow', function (event) { if (event.persisted) queueReturnRefresh(); });
  window.addEventListener('online', queueReturnRefresh);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) window.clearTimeout(returnTimer);
    else queueReturnRefresh();
  });
}());
