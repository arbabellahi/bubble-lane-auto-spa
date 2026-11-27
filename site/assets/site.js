(function () {
  'use strict';
  var q = function (s, root) { return (root || document).querySelector(s); };
  var qa = function (s, root) { return Array.from((root || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var motionPaused = reduced.matches;
  var header = q('#site-header'), scrollFrame = 0;
  function updateScroll() {
    scrollFrame = 0;
    if (header) header.classList.toggle('scrolled', window.scrollY > 35);
  }
  function onScroll() { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  var motionButtons = qa('.motion-toggle');
  function updateMotion() {
    document.body.classList.toggle('motion-paused', motionPaused);
    document.documentElement.classList.toggle('motion-paused', motionPaused);
    motionButtons.forEach(function (motionButton) {
      motionButton.setAttribute('aria-pressed', String(motionPaused));
      motionButton.setAttribute('aria-label', motionPaused ? 'Resume decorative motion' : 'Pause decorative motion');
      q('.motion-label', motionButton).textContent = motionPaused ? 'Motion paused' : 'Pause motion';
      motionButton.firstElementChild.textContent = motionPaused ? '>' : 'II';
    });
  }
  motionButtons.forEach(function (motionButton) { motionButton.addEventListener('click', function () { motionPaused = !motionPaused; updateMotion(); }); });
  reduced.addEventListener('change', function () { motionPaused = reduced.matches; updateMotion(); updateScroll(); });
  function syncPageVisibility() {
    document.documentElement.classList.toggle('page-hidden', document.hidden);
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
    gold: { name: 'Gold', price: 4999, category: 'full', number: '02', tagline: 'A LITTLE EXTRA GLOW', description: 'Inside & out, a deep vacuum and rubber-mat care.', includes: ['Ultimate exterior wash + hand-applied tire shine', 'Interior glass, dash wipe + door jambs', 'Deep vacuum + air blow-out', 'Vents, console, cup holders + panels', 'Rubber floor-mat wash'], care: ['exterior','wheels','interior','mats'], visual: 'That fresh-car feeling.' },
    diamond: { name: 'Diamond', price: 6999, category: 'full', number: '03', tagline: 'THE UPGRADED REFRESH', description: 'Gold care, seat wipe-down and surface protectant.', includes: ['Everything in Gold', 'Leather / vinyl seat wipe-down', 'Protectant on compatible surfaces'], care: ['exterior','wheels','interior','mats','seats'], visual: 'A little extra attention.' },
    basic: { name: 'Basic Express', price: 999, category: 'express', number: '01', tagline: 'THE QUICK CLEAN', description: 'Exterior tunnel wash and power air dry.', includes: ['Presoak + soft-cloth tunnel wash', 'Power air dry'], care: ['exterior'], visual: 'Fresh for the road ahead.' },
    ultimate: { name: 'Ultimate Express', price: 1999, category: 'express', number: '02', tagline: 'THE EXTRA SHINE', description: 'Extra exterior care, towel dry and tire shine.', includes: ['Everything in Basic Express', 'Underbody wash, triple foam + wheel cleaning', 'Hand pre-scrub: tires, front + rear', 'Hand towel dry', 'Hand-applied tire shine'], care: ['exterior','wheels'], visual: 'Bring on the glow.' },
    detail: { name: 'Full Detail', price: 24999, from: true, category: 'detail', number: '01', tagline: 'THE FULL SPA TREATMENT', description: 'Personalized care. Scope and final price agreed with you.', includes: ['By appointment', 'Tell us your vehicle, condition and goals', 'Scope and final price agreed before work'], care: [], visual: 'Your car. Its own treatment.' },
    hand: { name: 'Hand Wash', price: null, category: 'detail', number: '02', tagline: 'THE HANDS-ON OPTION', description: 'Hands-on exterior care, quoted for your vehicle.', includes: ['Hand wash options available', 'Tell us about your vehicle', 'Ask for a quote before your visit'], care: ['exterior'], visual: 'A hands-on kind of clean.' }
  };
  var categoryOptions = { full: ['silver','gold','diamond'], express: ['basic','ultimate'], detail: ['detail','hand'] };
  var categoryDefaults = { full: 'gold', express: 'ultimate', detail: 'detail' };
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
    var choose = q('#choose-package'); choose.dataset.request = data.name; choose.replaceChildren(); var arrow = document.createElement('span'); arrow.innerHTML = '<svg class="arrow-icon" viewBox="0 0 24 24"><path d="M5 19 19 5M5 5h14v14"/></svg>'; arrow.setAttribute('aria-hidden','true'); choose.append(currentPackage === 'hand' ? 'Request a hand wash quote' : 'Request a time', arrow);
    if (window.BubbleLaneCareGuide) window.BubbleLaneCareGuide.update(currentPackage, data);
    var tourPrice = q('#care-guide-price'), tourNote = q('#care-guide-price-note'), tourChoose = q('#tour-choose-package');
    if (tourPrice) tourPrice.textContent = total === null ? 'By quote' : (data.from ? 'From ' : '') + money(total);
    if (tourNote) tourNote.textContent = q('#price-description').textContent;
    if (tourChoose) { tourChoose.dataset.selectService = currentPackage; tourChoose.textContent = 'Choose ' + data.name; }
    document.dispatchEvent(new CustomEvent('bubblelane:package-selected', { detail: { key: currentPackage } }));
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
  qa('[data-guide-package]').forEach(function (button) {
    button.addEventListener('click', function () {
      var key = button.dataset.guidePackage;
      if (!packages[key] || packages[key].category !== currentCategory) return;
      currentPackage = key; renderPackage(false);
    });
  });
  if (vehicleSize) vehicleSize.addEventListener('change', function () { renderPackage(true); });
  window.BubbleLanePackages = { select: function (key) {
    var data = packages[key]; if (!data || currentPackage === key) return;
    if (currentCategory !== data.category) selectCategory(q('[data-category="' + data.category + '"]'), false);
    currentPackage = key; renderPackage(true);
  } };
  if (q('#package-options')) renderPackage(true);
  var compareSelect = q('#compare-vehicle-size');
  if (compareSelect) compareSelect.addEventListener('change', function () { vehicleSize.value = compareSelect.value; renderPackage(true); });
  qa('[data-select-service]').forEach(function (button) {
    button.addEventListener('click', function (event) {
      event.preventDefault();
      var key = button.dataset.selectService, data = packages[key]; if (!data) return;
      document.dispatchEvent(new CustomEvent('bubblelane:package-chosen', { detail: { key: key } }));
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

  var views={front:{area:'Front interior',before:'assets/front-before.jpg',after:'assets/front-after.jpg',beforeAlt:'Driver seat and footwell before cleaning, with dirt and debris visible',afterAlt:'Driver area after cleaning, with vacuumed carpet and original seat',beforeSize:[1152,1536],afterSize:[1536,1152]},rear:{area:'Rear interior',before:'assets/rear-before.jpg',after:'assets/rear-after.jpg',beforeAlt:'Rear seat and rear footwell before cleaning, with dirt and debris visible',afterAlt:'Rear footwell after cleaning, photographed from a different angle between the seats',beforeSize:[1152,1536],afterSize:[1152,1536]}};
  qa('[data-view]').forEach(function(button){button.addEventListener('click',function(){var data=views[button.dataset.view];if(!data)return;['before','after'].forEach(function(type){var img=q('#'+type+'-photo'),link=q('#'+type+'-photo-link');img.src=data[type].replace('.jpg','-1600.webp');img.srcset=data[type].replace('.jpg','-800.webp')+' '+(data[type+'Size'][0]>data[type+'Size'][1]?800:600)+'w, '+img.src+' '+data[type+'Size'][0]+'w';img.sizes='(max-width:640px) 45vw, 44vw';img.alt=data[type+'Alt'];img.width=data[type+'Size'][0];img.height=data[type+'Size'][1];link.href=data[type];link.setAttribute('aria-label','Open original '+data.area.toLowerCase()+' '+type+' photo');});qa('[data-photo-area]').forEach(function(el){el.textContent=data.area;});qa('[data-view]').forEach(function(el){var active=el===button;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));});});});

  var photoDialog=q('#photo-dialog'),opener,photoSavedOverflow='';
  function openDialog(dialog,trigger){if(!dialog||typeof dialog.showModal!=='function')return false;opener=trigger||document.activeElement;photoSavedOverflow=document.body.style.overflow;dialog.showModal();document.body.style.overflow='hidden';return true;}
  qa('[data-lightbox]').forEach(function(link){link.addEventListener('click',function(e){if(!photoDialog||typeof photoDialog.showModal!=='function')return;e.preventDefault();var source=q('img',link),target=q('#photo-dialog-image');target.src=link.href;target.alt=source.alt;openDialog(photoDialog,link);});});
  qa('dialog').forEach(function(dialog){qa('[data-close-dialog]',dialog).forEach(function(button){button.addEventListener('click',function(){dialog.close();});});dialog.addEventListener('click',function(e){if(e.target===dialog){var box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();}});dialog.addEventListener('close',function(){if(dialog===photoDialog){document.body.style.overflow=photoSavedOverflow;if(opener&&opener.isConnected)opener.focus({preventScroll:true});}});});
  if(q('#year'))q('#year').textContent=String(new Date().getFullYear());
}());
