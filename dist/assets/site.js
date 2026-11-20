(function () {
  'use strict';
  var q = function (s, root) { return (root || document).querySelector(s); };
  var qa = function (s, root) { return Array.from((root || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var motionPaused = reduced.matches;
  var story = q('.story'), stage = q('.story-stage'), sceneImages = q('.story-images'), header = q('#site-header');
  var sceneFrames = qa('[data-scene-image]'), chapters = qa('[data-chapter]'), sceneButtons = qa('[data-scene]');
  var currentScene = 0, scrollFrame = 0, parallaxFrame = 0, parallaxPoint = null;
  function setScene(n) {
    currentScene = n;
    sceneFrames.forEach(function (el) { el.classList.toggle('is-active', +el.dataset.sceneImage === n); });
    chapters.forEach(function (el) { var active = +el.dataset.chapter === n; el.classList.toggle('is-active', active); el.setAttribute('aria-hidden', String(!active)); });
    sceneButtons.forEach(function (el) { var active = +el.dataset.scene === n; el.classList.toggle('active', active); el.setAttribute('aria-pressed', String(active)); });
  }
  function updateScroll() {
    scrollFrame = 0;
    if (header) header.classList.toggle('scrolled', window.scrollY > 35);
    if (!story || reduced.matches || motionPaused) return;
    var range = story.offsetHeight - window.innerHeight;
    var progress = clamp(-story.getBoundingClientRect().top / Math.max(1, range), 0, 1);
    var next = Math.min(2, Math.floor(progress * 3));
    if (next !== currentScene) setScene(next);
  }
  function onScroll() { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  sceneButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      var next = +button.dataset.scene;
      setScene(next);
      if (!reduced.matches && story) {
        var range = story.offsetHeight - window.innerHeight;
        window.scrollTo({ top: Math.max(0, story.offsetTop + range * (next === 0 ? 0 : (next + 0.15) / 3)), behavior: motionPaused ? 'instant' : 'smooth' });
      }
    });
  });
  var motionButton = q('.motion-toggle');
  function updateMotion() {
    document.body.classList.toggle('motion-paused', motionPaused);
    document.documentElement.classList.toggle('motion-paused', motionPaused);
    if (motionButton) {
      motionButton.setAttribute('aria-pressed', String(motionPaused));
      motionButton.setAttribute('aria-label', motionPaused ? 'Resume decorative motion' : 'Pause decorative motion');
      q('.motion-label', motionButton).textContent = motionPaused ? 'Motion paused' : 'Pause motion';
      motionButton.firstElementChild.textContent = motionPaused ? '>' : 'II';
    }
    if (motionPaused) resetParallax();
  }
  if (motionButton) motionButton.addEventListener('click', function () { motionPaused = !motionPaused; updateMotion(); });
  reduced.addEventListener('change', function () { motionPaused = reduced.matches; updateMotion(); updateScroll(); });
  function resetParallax() {
    if (parallaxFrame) cancelAnimationFrame(parallaxFrame);
    parallaxFrame = 0; parallaxPoint = null;
    if (sceneImages) { sceneImages.style.removeProperty('--scene-x'); sceneImages.style.removeProperty('--scene-y'); }
  }
  function renderParallax() {
    parallaxFrame = 0;
    if (!parallaxPoint || motionPaused || document.hidden || !sceneImages) return;
    var box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    sceneImages.style.setProperty('--scene-x', (((parallaxPoint.x - box.left) / box.width - .5) * -9).toFixed(2) + 'px');
    sceneImages.style.setProperty('--scene-y', (((parallaxPoint.y - box.top) / box.height - .5) * -5).toFixed(2) + 'px');
  }
  if (stage && sceneImages) {
    stage.addEventListener('pointermove', function (event) {
      if (motionPaused || event.pointerType !== 'mouse' || window.innerWidth < 850) return;
      parallaxPoint = { x: event.clientX, y: event.clientY };
      if (!parallaxFrame) parallaxFrame = requestAnimationFrame(renderParallax);
    }, { passive: true });
    stage.addEventListener('pointerleave', resetParallax);
  }
  function syncPageVisibility() {
    document.documentElement.classList.toggle('page-hidden', document.hidden);
    if (document.hidden) resetParallax();
  }
  document.addEventListener('visibilitychange', syncPageVisibility);
  syncPageVisibility();
  updateMotion(); updateScroll();

  var toggle = q('.menu-toggle'), nav = q('#main-nav');
  function closeMenu() { if (!nav || !toggle) return; nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open navigation'); }
  if (toggle && nav) {
    toggle.addEventListener('click', function () { var open = toggle.getAttribute('aria-expanded') !== 'true'; nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation'); });
    qa('a', nav).forEach(function (a) { a.addEventListener('click', closeMenu); });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target) && !toggle.contains(e.target)) closeMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { closeMenu(); toggle.focus(); } });
  }

  var packages = {
    silver: { name: 'Silver', price: 3499, category: 'full', number: '01', tagline: 'THE EVERYDAY REFRESH', description: 'Exterior wash, vacuum, glass and dash care.', includes: ['Ultimate exterior wash + hand-applied tire shine', 'Maintenance vacuum', 'Inside glass + dash wipe', 'Hand towel dry + door jambs'], care: ['exterior','wheels','interior'], visual: 'Your everyday refresh.' },
    gold: { name: 'Gold', price: 4999, category: 'full', number: '02', tagline: 'A LITTLE EXTRA GLOW', description: 'Inside & out, a deep vacuum and 4 clean mats.', includes: ['Ultimate exterior wash + hand-applied tire shine', 'Interior glass, dash wipe + door jambs', 'Deep vacuum + air blow-out', 'Vents, console, cup holders + panels', 'Carpet-mat shampoo or rubber-mat wash: 4 mats'], care: ['exterior','wheels','interior','mats'], visual: 'That fresh-car feeling.' },
    diamond: { name: 'Diamond', price: 6999, category: 'full', number: '03', tagline: 'THE UPGRADED REFRESH', description: 'Gold care, seat wipe-down, protectant and 6 clean mats.', includes: ['Everything in Gold', 'Mat cleaning upgraded to 6 mats', 'Leather / vinyl seat wipe-down', 'Protectant on compatible surfaces'], care: ['exterior','wheels','interior','mats','seats'], visual: 'A little extra attention.' },
    basic: { name: 'Basic Express', price: 999, category: 'express', number: '01', tagline: 'THE QUICK CLEAN', description: 'Exterior tunnel wash and power air dry.', includes: ['Presoak + soft-cloth tunnel wash', 'Power air dry'], care: ['exterior'], visual: 'Fresh for the road ahead.' },
    ultimate: { name: 'Ultimate Express', price: 1999, category: 'express', number: '02', tagline: 'THE EXTRA SHINE', description: 'Extra exterior care, towel dry and tire shine.', includes: ['Everything in Basic Express', 'Underbody wash, triple foam + wheel cleaning', 'Hand pre-scrub: tires, front + rear', 'Hand towel dry', 'Hand-applied tire shine'], care: ['exterior','wheels'], visual: 'Bring on the glow.' },
    detail: { name: 'Full Detail', price: 24999, from: true, category: 'detail', number: '01', tagline: 'THE FULL SPA TREATMENT', description: 'Personalized care. Scope and final quote agreed with you.', includes: ['By appointment', 'Tell us your vehicle, condition and goals', 'Scope and final quote agreed before work'], care: [], visual: 'Your car. Its own treatment.' },
    hand: { name: 'Hand Wash', price: null, category: 'detail', number: '02', tagline: 'THE HANDS-ON OPTION', description: 'Hands-on exterior care, quoted for your vehicle.', includes: ['Hand wash options available', 'Tell us about your vehicle', 'Ask for a quote before your visit'], care: ['exterior'], visual: 'A hands-on kind of clean.' }
  };
  var categoryOptions = { full: ['silver','gold','diamond'], express: ['basic','ultimate'], detail: ['detail','hand'] };
  var categoryDefaults = { full: 'gold', express: 'ultimate', detail: 'detail' };
  var categoryNames = { full: 'INSIDE & OUT', express: 'EXPRESS WASH', detail: 'PERSONALIZED CARE' };
  var currentCategory = 'full', currentPackage = 'gold';
  var vehicleSize = q('#vehicle-size');
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function totalFor(data) { return data.price === null ? null : data.price + (data.category === 'full' ? Number(vehicleSize.value) : 0); }
  function renderOptions() {
    var root = q('#package-options'); if (!root) return;
    root.replaceChildren();
    categoryOptions[currentCategory].forEach(function (key) {
      var data = packages[key], button = document.createElement('button');
      button.type = 'button'; button.className = 'package-option' + (key === currentPackage ? ' selected' : ''); button.dataset.package = key;
      button.setAttribute('aria-pressed', String(key === currentPackage));
      var title = document.createElement('span'), price = document.createElement('small');
      title.textContent = data.name; price.textContent = data.price === null ? 'Ask for a quote' : (data.from ? 'from ' : '') + money(totalFor(data));
      button.append(title, price); button.addEventListener('click', function () { currentPackage = key; renderPackage(false); }); root.append(button);
    });
  }
  function renderComparison() {
    var size = vehicleSize ? vehicleSize.value : '0';
    qa('[data-compare-price]').forEach(function (el) { var data = packages[el.dataset.comparePrice]; if (data) el.textContent = money(data.price + Number(size)); });
    var label = q('#compare-vehicle-label');
    if (label) label.textContent = (size === '499' ? 'SUV / crossover' : size === '999' ? '3-row / pickup / van' : 'Sedan') + ' prices · per visit';
    var compareSelect = q('#compare-vehicle-size'); if (compareSelect) compareSelect.value = size;
  }
  function renderPackage(rebuild) {
    var data = packages[currentPackage]; if (!q('#package-title')) return;
    if (rebuild) renderOptions();
    renderComparison();
    qa('[data-package]').forEach(function (button) { var active = button.dataset.package === currentPackage; button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); });
    q('#package-title').textContent = data.name; q('#package-tagline').textContent = data.tagline; q('#package-number').textContent = data.number;
    q('#package-description').textContent = data.description; q('#price-prefix').textContent = data.from ? 'from' : '';
    var price = q('#price-amount'), total = totalFor(data); price.replaceChildren();
    if (total === null) { price.textContent = 'Let’s talk.'; price.style.fontSize = '38px'; } else { price.style.fontSize = ''; var parts = (total / 100).toFixed(2).split('.'), decimals = document.createElement('small'); decimals.textContent = '.' + parts[1]; price.append('$' + parts[0], decimals); }
    q('#price-description').textContent = data.category === 'full' ? (vehicleSize.value === '0' ? 'sedan' : vehicleSize.value === '499' ? 'SUV / crossover' : '3-row / pickup / van') + ' · per visit' : data.category === 'express' ? 'exterior · per visit' : data.from ? 'by appointment' : 'quoted for your vehicle';
    var list = q('#package-inclusions'); list.replaceChildren(); data.includes.forEach(function (text) { var li = document.createElement('li'); li.textContent = text; list.append(li); });
    q('#vehicle-select').hidden = data.category !== 'full';
    q('#package-scope').textContent = data.category === 'full' ? 'Maintenance clean. Non-member size pricing.' : data.category === 'express' ? 'Exterior only. For interiors, choose Inside & out.' : 'By arrangement. Final price and time confirmed by our team.';
    var choose = q('#choose-package'); choose.dataset.request = data.name; choose.replaceChildren(); var arrow = document.createElement('span'); arrow.innerHTML = '<svg class="arrow-icon" viewBox="0 0 24 24"><path d="M5 19 19 5M5 5h14v14"/></svg>'; arrow.setAttribute('aria-hidden','true'); choose.append(currentPackage === 'hand' ? 'Request a hand wash quote' : 'Request a booking', arrow);
    q('#service-visual-label').textContent = categoryNames[data.category]; q('#service-visual-title').textContent = data.visual;
    qa('[data-care]').forEach(function (item) { var active = data.care.includes(item.dataset.care); item.classList.toggle('active', active); item.setAttribute('aria-label', item.textContent + (active ? ': included' : data.category === 'detail' ? ': ask about scope' : ': not included')); });
  }
  function selectCategory(button, focus) {
    currentCategory = button.dataset.category; currentPackage = categoryDefaults[currentCategory];
    qa('[data-category]').forEach(function (item) { var active = item === button; item.setAttribute('aria-selected', String(active)); item.tabIndex = active ? 0 : -1; });
    q('#menu-panel').setAttribute('aria-labelledby', button.id); renderPackage(true); if (focus) button.focus();
  }
  var categoryTabs = qa('[data-category]');
  categoryTabs.forEach(function (button, index) {
    button.addEventListener('click', function () { selectCategory(button, false); });
    button.addEventListener('keydown', function (e) { var next; if (e.key === 'ArrowRight') next = (index + 1) % categoryTabs.length; if (e.key === 'ArrowLeft') next = (index + categoryTabs.length - 1) % categoryTabs.length; if (e.key === 'Home') next = 0; if (e.key === 'End') next = categoryTabs.length - 1; if (next !== undefined) { e.preventDefault(); selectCategory(categoryTabs[next], true); } });
  });
  if (vehicleSize) vehicleSize.addEventListener('change', function () { renderPackage(true); });
  if (q('#package-options')) renderPackage(true);
  var compareSelect = q('#compare-vehicle-size');
  if (compareSelect) compareSelect.addEventListener('change', function () { vehicleSize.value = compareSelect.value; renderPackage(true); });
  qa('[data-select-service]').forEach(function (button) {
    button.addEventListener('click', function (event) {
      event.preventDefault();
      var key = button.dataset.selectService, data = packages[key]; if (!data) return;
      selectCategory(q('[data-category="' + data.category + '"]'), false);
      currentPackage = key; renderPackage(true);
      var target = q('#menu-panel');
      target.scrollIntoView({ behavior: reduced.matches || motionPaused ? 'instant' : 'smooth', block: 'start' });
      q('#package-title').focus({ preventScroll: true });
    });
  });
  qa('[data-open-comparison]').forEach(function (link) {
    link.addEventListener('click', function () { var comparison = q('#package-comparison'); if (comparison) comparison.open = true; });
  });

  // A same-composition image overlay supplies the wash demonstration. No customer photos are changed.
  var studioMode = 'shine', rinseCanvas = q('#rinse-canvas'), rinseContext = rinseCanvas ? rinseCanvas.getContext('2d') : null;
  var rinseSample = document.createElement('canvas'), rinseSampleContext = rinseSample.getContext('2d', { willReadFrequently: true });
  var foamImage = new Image(), foamReady = false, rinseInitialized = false, rinsing = false, lastPoint = null, rinseStart = null, rinseMoves = 0, rinseFraction = 0;
  var rinseCssWidth = 0, rinseCssHeight = 0, lastRinseSample = 0;
  foamImage.onload = function () { foamReady = true; if (studioMode === 'rinse') resetRinse(); };
  function fitFoam() {
    if (!rinseCanvas || !rinseContext || !foamReady) return false;
    var rect = rinseCanvas.getBoundingClientRect(); if (!rect.width || !rect.height) return false;
    rinseCssWidth = rect.width; rinseCssHeight = rect.height;
    var ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    rinseCanvas.width = Math.round(rect.width * ratio); rinseCanvas.height = Math.round(rect.height * ratio);
    var scale = Math.max(rinseCanvas.width / foamImage.width, rinseCanvas.height / foamImage.height);
    var dw = foamImage.width * scale, dh = foamImage.height * scale;
    // Match the CSS object-fit / object-position used by the clean base photograph.
    var pos = window.innerWidth <= 640 ? .59 : window.innerWidth <= 900 ? .5 : .6;
    rinseContext.globalCompositeOperation = 'source-over'; rinseContext.clearRect(0,0,rinseCanvas.width,rinseCanvas.height);
    rinseContext.drawImage(foamImage, (rinseCanvas.width - dw) * pos, (rinseCanvas.height - dh) * .5, dw, dh);
    return true;
  }
  function resetRinse() {
    if (!fitFoam()) return;
    rinseInitialized = true; rinsing = false; lastPoint = null; rinseFraction = 0; rinseMoves = 0; lastRinseSample = 0;
    if (q('#rinse-hint')) q('#rinse-hint').style.opacity = '1';
    if (q('#rinse-progress')) q('#rinse-progress').textContent = foamReady ? 'Ready to rinse' : 'Preparing the foam…';
  }
  function rinsePoint(event) { var r = rinseCanvas.getBoundingClientRect(); return { x: (event.clientX-r.left) / r.width * rinseCanvas.width, y: (event.clientY-r.top) / r.height * rinseCanvas.height }; }
  function measureRinse() {
    if (!rinseContext || !rinseSampleContext || !rinseCanvas.width || !rinseCanvas.height) return;
    // Sample a small copy instead of reading every full-resolution canvas pixel during a swipe.
    var sampleWidth = 96, sampleHeight = Math.max(1, Math.round(sampleWidth * rinseCanvas.height / rinseCanvas.width));
    if (rinseSample.width !== sampleWidth || rinseSample.height !== sampleHeight) { rinseSample.width = sampleWidth; rinseSample.height = sampleHeight; }
    rinseSampleContext.clearRect(0, 0, sampleWidth, sampleHeight);
    rinseSampleContext.drawImage(rinseCanvas, 0, 0, sampleWidth, sampleHeight);
    var pixels = rinseSampleContext.getImageData(0,0,sampleWidth,sampleHeight).data, total = 0, cleared = 0;
    for (var i=3;i<pixels.length;i+=4) { total++; if (pixels[i] < 90) cleared++; }
    rinseFraction = cleared / total;
    q('#rinse-progress').textContent = rinseFraction > .9 ? 'Fresh blue. Fresh start.' : Math.round(rinseFraction * 100) + '% rinsed';
    if (rinseFraction > .96) rinseContext.clearRect(0,0,rinseCanvas.width,rinseCanvas.height);
  }
  function paintRinse(event) {
    if (!rinseContext || !foamReady) return;
    var p = rinsePoint(event), radius = rinseCanvas.width * .065;
    rinseContext.globalCompositeOperation = 'destination-out'; rinseContext.lineCap = 'round'; rinseContext.lineJoin = 'round'; rinseContext.lineWidth = radius*2;
    rinseContext.beginPath(); if (lastPoint) { rinseContext.moveTo(lastPoint.x,lastPoint.y); rinseContext.lineTo(p.x,p.y); } else { rinseContext.moveTo(p.x,p.y); rinseContext.lineTo(p.x+.1,p.y+.1); } rinseContext.stroke(); lastPoint = p;
    q('#rinse-hint').style.opacity='0'; rinseMoves++;
    if (rinseMoves % 8 === 0 && event.timeStamp - lastRinseSample >= 100) { lastRinseSample = event.timeStamp; measureRinse(); }
  }
  if (rinseCanvas && rinseContext) {
    rinseCanvas.addEventListener('pointerdown', function (e) { if (e.button !== 0 && e.pointerType === 'mouse') return; rinsing = true; lastPoint = null; rinseStart = { x:e.clientX, y:e.clientY, type:e.pointerType, decided:e.pointerType!=='touch' }; rinseCanvas.setPointerCapture(e.pointerId); if (e.pointerType !== 'touch') paintRinse(e); });
    rinseCanvas.addEventListener('pointermove', function (e) { if (!rinsing) return; if (rinseStart && !rinseStart.decided) { var dx=Math.abs(e.clientX-rinseStart.x),dy=Math.abs(e.clientY-rinseStart.y); if (dx<8 && dy<8) return; if (dy>dx) { rinsing=false; return; } rinseStart.decided=true; } paintRinse(e); });
    function endRinse(e) { if (rinsing) measureRinse(); rinsing = false; lastPoint=null; rinseStart=null; if (e && rinseCanvas.hasPointerCapture(e.pointerId)) rinseCanvas.releasePointerCapture(e.pointerId); }
    rinseCanvas.addEventListener('pointerup',endRinse); rinseCanvas.addEventListener('pointercancel',endRinse);
    q('#reset-rinse').addEventListener('click',resetRinse);
    q('#rinse-all').addEventListener('click',function(){rinseContext.clearRect(0,0,rinseCanvas.width,rinseCanvas.height);rinseFraction=1;q('#rinse-progress').textContent='Fresh blue. Fresh start.';q('#rinse-hint').style.opacity='0';});
    if (window.ResizeObserver) new ResizeObserver(function (entries) {
      var rect = entries[0].contentRect;
      if (studioMode==='rinse' && foamReady && rect.width && rect.height && (Math.abs(rect.width-rinseCssWidth) > .5 || Math.abs(rect.height-rinseCssHeight) > .5)) resetRinse();
    }).observe(rinseCanvas);
  }
  function setStudio(mode) {
    studioMode=mode;
    qa('[data-studio]').forEach(function(b){var active=b.dataset.studio===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    qa('[data-studio-view]').forEach(function(v){var active=v.dataset.studioView===mode;v.hidden=!active;v.classList.toggle('active',active);});
    if (mode==='rinse') { if (!foamImage.src) foamImage.src='assets/blue-coupe-foam.webp'; if (foamReady && !rinseInitialized) requestAnimationFrame(resetRinse); }
    if (mode==='spin') { var c=q('#hero-canvas'); if (window.BubbleLaneHero && c) { var api=window.BubbleLaneHero.mount(c); if(api) requestAnimationFrame(api.render); } }
    var note=q('.studio-note'); if(note) note.textContent=mode==='spin'?'Illustrative 3D coupe. Drag or use the arrows to explore.':mode==='rinse'?'A little wash-day fun. Swipe sideways on mobile, or choose Rinse all.':'Rinse, rotate, explore. Choose a mode above.';
  }
  qa('[data-studio]').forEach(function(button){button.addEventListener('click',function(){setStudio(button.dataset.studio);});});
  qa('[data-rotate]').forEach(function(button){button.addEventListener('click',function(){var c=q('#hero-canvas');if(c)c.dispatchEvent(new CustomEvent('bubblelane:rotate',{detail:{delta:Number(button.dataset.rotate)}}));});});
  if(q('#reset-car'))q('#reset-car').addEventListener('click',function(){var c=q('#hero-canvas');if(c)c.dispatchEvent(new CustomEvent('bubblelane:reset'));});
  setStudio('shine');
  var studioDisclosure=q('.studio-disclosure'), smallStudio=window.matchMedia('(max-width:900px)');
  if (studioDisclosure && window.IntersectionObserver) new IntersectionObserver(function (entries) {
    studioDisclosure.classList.toggle('is-offscreen', !entries[0].isIntersecting);
  }).observe(studioDisclosure);
  function syncStudioDisclosure(){if(studioDisclosure)studioDisclosure.open=!smallStudio.matches;}
  syncStudioDisclosure(); smallStudio.addEventListener('change',syncStudioDisclosure);

  var views={front:{area:'Front interior',before:'assets/front-before.jpg',after:'assets/front-after.jpg',beforeAlt:'Driver seat and footwell before cleaning, with dirt and debris visible',afterAlt:'Driver area after cleaning, with vacuumed carpet and original seat',beforeSize:[1152,1536],afterSize:[1536,1152]},rear:{area:'Rear interior',before:'assets/rear-before.jpg',after:'assets/rear-after.jpg',beforeAlt:'Rear seat and rear footwell before cleaning, with dirt and debris visible',afterAlt:'Rear footwell after cleaning, photographed from a different angle between the seats',beforeSize:[1152,1536],afterSize:[1152,1536]}};
  qa('[data-view]').forEach(function(button){button.addEventListener('click',function(){var data=views[button.dataset.view];if(!data)return;['before','after'].forEach(function(type){var img=q('#'+type+'-photo'),link=q('#'+type+'-photo-link');img.src=data[type];img.alt=data[type+'Alt'];img.width=data[type+'Size'][0];img.height=data[type+'Size'][1];link.href=data[type];link.setAttribute('aria-label','Open original '+data.area.toLowerCase()+' '+type+' photo');});qa('[data-photo-area]').forEach(function(el){el.textContent=data.area;});qa('[data-view]').forEach(function(el){var active=el===button;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));});});});

  var photoDialog=q('#photo-dialog'),opener,photoSavedOverflow='';
  function openDialog(dialog,trigger){if(!dialog||typeof dialog.showModal!=='function')return false;opener=trigger||document.activeElement;photoSavedOverflow=document.body.style.overflow;dialog.showModal();document.body.style.overflow='hidden';return true;}
  qa('[data-lightbox]').forEach(function(link){link.addEventListener('click',function(e){if(!photoDialog||typeof photoDialog.showModal!=='function')return;e.preventDefault();var source=q('img',link),target=q('#photo-dialog-image');target.src=link.href;target.alt=source.alt;openDialog(photoDialog,link);});});
  qa('dialog').forEach(function(dialog){qa('[data-close-dialog]',dialog).forEach(function(button){button.addEventListener('click',function(){dialog.close();});});dialog.addEventListener('click',function(e){if(e.target===dialog){var box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();}});dialog.addEventListener('close',function(){if(dialog===photoDialog){document.body.style.overflow=photoSavedOverflow;if(opener&&opener.isConnected)opener.focus({preventScroll:true});}});});
  if(q('#year'))q('#year').textContent=String(new Date().getFullYear());
}());
