(function () {
  'use strict';
  var q = function (s, root) { return (root || document).querySelector(s); };
  var qa = function (s, root) { return Array.from((root || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var motionPaused = reduced.matches;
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
  reduced.addEventListener('change', function () { motionPaused = reduced.matches; updateMotion(); });
  function syncPageVisibility() {
    document.documentElement.classList.toggle('page-hidden', document.hidden);
  }
  document.addEventListener('visibilitychange', syncPageVisibility);
  syncPageVisibility();
  updateMotion();

  var packages = {
    silver: { name: 'Silver', category: 'full', number: '01', tagline: 'THE EVERYDAY REFRESH', description: 'Exterior wash, vacuum, glass and dash care.', includes: ['Ultimate exterior wash + hand-applied tire shine', 'Maintenance vacuum', 'Inside glass + dash wipe', 'Hand towel dry + door jambs'], care: ['exterior','wheels','interior'], visual: 'Your everyday refresh.' },
    gold: { name: 'Gold', category: 'full', number: '02', tagline: 'A LITTLE EXTRA GLOW', description: 'Inside & out, a deep vacuum and rubber-mat care.', includes: ['Ultimate exterior wash + hand-applied tire shine', 'Interior glass, dash wipe + door jambs', 'Deep vacuum + air blow-out', 'Vents, console, cup holders + panels', 'Rubber floor-mat wash'], care: ['exterior','wheels','interior','mats'], visual: 'That fresh-car feeling.' },
    diamond: { name: 'Diamond', category: 'full', number: '03', tagline: 'THE UPGRADED REFRESH', description: 'Gold care, seat wipe-down and surface protectant.', includes: ['Everything in Gold', 'Leather / vinyl seat wipe-down', 'Protectant on compatible surfaces'], care: ['exterior','wheels','interior','mats','seats'], visual: 'A little extra attention.' },
    basic: { name: 'Basic Express', category: 'express', number: '01', tagline: 'THE QUICK CLEAN', description: 'Exterior scrub, soft-cloth tunnel wash, exterior window cleaning and power air dry.', includes: ['Presoak, exterior scrub + soft-cloth tunnel wash', 'Exterior window cleaning + power air dry'], care: ['exterior'], visual: 'Fresh for the road ahead.' },
    ultimate: { name: 'Ultimate Express', category: 'express', number: '02', tagline: 'THE EXTRA SHINE', description: 'Underbody wash, triple foam and wheel cleaning.', includes: ['Everything in Basic Express', 'Underbody wash, triple foam + wheel cleaning', 'Hand towel dry'], care: ['exterior','wheels'], visual: 'Bring on the glow.' },
    detail: { name: 'Full Detail', from: true, category: 'detail', number: '01', tagline: 'THE FULL SPA TREATMENT', description: 'Personalized care. Scope and final price agreed with you.', includes: ['By appointment', 'Tell us your vehicle, condition and goals', 'Scope and final price agreed before work'], care: [], visual: 'Your car. Its own treatment.' },
    hand: { name: 'Hand Wash', category: 'detail', number: '02', tagline: 'REGULAR EXTERIOR HAND WASH', description: 'Our team washes the exterior by hand. Your vehicle’s size and condition determine the final price.', includes: ['Exterior hand wash', 'Scope and final price approved before work'], care: ['exterior'], visual: 'A hands-on kind of clean.' },
    premiumHand: { name: 'Premium Hand Wash', category: 'detail', number: '03', tagline: 'WASH & WAX BY HAND', description: 'Exterior hand wash using 3D Wash N Wax car shampoo. We quote your vehicle before work.', includes: ['3D Wash N Wax for the washing stage', 'Exterior only; final price approved before work', 'Separate spray-on ceramic finish not included'], care: ['exterior'], visual: 'Wash & wax by hand.' }
  };
  var business = JSON.parse(document.getElementById('business-catalog').textContent);
  Object.keys(packages).forEach(function(key) { packages[key].price=business.services[packages[key].name].price; });
  packages.hand.from=packages.hand.price!==null;
  packages.premiumHand.from=packages.premiumHand.price!==null;
  function supplement(value){return value==='499'?business.extras.suv:value==='999'?business.extras.large:0;}
  var categoryOptions = { full: ['silver','gold','diamond'], express: ['basic','ultimate'], detail: ['detail','hand','premiumHand'] };
  var categoryDefaults = { full: 'gold', express: 'ultimate', detail: 'detail' };
  Object.keys(categoryOptions).forEach(function(category){
    categoryOptions[category]=categoryOptions[category].filter(function(key){return business.services[packages[key].name].enabled;});
    if(!categoryOptions[category].includes(categoryDefaults[category])) categoryDefaults[category]=categoryOptions[category][0];
  });
  var currentCategory=Object.keys(categoryOptions).find(function(k){return categoryOptions[k].length;}), currentPackage=categoryDefaults[currentCategory];
  qa('[data-category]').forEach(function(tab){tab.hidden=!categoryOptions[tab.dataset.category].length;tab.setAttribute('aria-selected',String(tab.dataset.category===currentCategory));tab.tabIndex=tab.dataset.category===currentCategory?0:-1;});
  if(!currentPackage && q('#menu-panel')){q('#menu-panel').hidden=true;}
  var vehicleSize = q('#vehicle-size');
  var optionSummaries = {
    silver: 'Ultimate wash · maintenance vacuum · glass & dash',
    gold: 'Silver + deep vacuum, air blow-out & rubber mats',
    diamond: 'Gold + leather/vinyl seat wipe & protectant',
    basic: 'Exterior scrub · tunnel wash · exterior windows',
    ultimate: 'Basic + underbody, foam, wheel cleaning & hand towel dry',
    detail: 'By appointment · agreed scope for your vehicle',
    hand: 'Regular exterior wash by hand',
    premiumHand: '3D Wash N Wax · exterior only · price by quote'
  };
  function rememberPackage() { if (currentPackage && window.BubbleLaneSelection) window.BubbleLaneSelection.set(packages[currentPackage].name, vehicleSize ? vehicleSize.value : '0', ''); }
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function totalFor(data) { return data.price === null ? null : data.price + (data.category === 'full' ? supplement(vehicleSize.value) : 0); }
  function renderOptions() {
    var root = q('#package-options'); if (!root) return;
    root.replaceChildren();
    categoryOptions[currentCategory].forEach(function (key) {
      var data = packages[key], button = document.createElement('button');
      button.type = 'button'; button.className = 'package-option' + (key === currentPackage ? ' selected' : ''); button.dataset.package = key;
      button.setAttribute('aria-pressed', String(key === currentPackage));
      var title = document.createElement('span'), price = document.createElement('span'), summary = document.createElement('span');
      title.className = 'package-name'; price.className = 'package-option-price'; summary.className = 'package-option-summary';
      title.textContent = data.name; price.textContent = data.price === null ? 'Ask for a quote' : (data.from ? 'from ' : '') + money(totalFor(data));
      summary.textContent = optionSummaries[key];
      button.append(title, price, summary); button.addEventListener('click', function () { currentPackage = key; renderPackage(false); rememberPackage(); }); root.append(button);
    });
  }
  function renderComparison() {
    var size = vehicleSize ? vehicleSize.value : '0';
    qa('[data-compare-price]').forEach(function (el) { var data = packages[el.dataset.comparePrice]; if (data) el.textContent = money(data.price + supplement(size)); });
    var label = q('#compare-vehicle-label');
    if (label) label.textContent = (size === '499' ? 'SUV / crossover' : size === '999' ? '3-row / pickup / van' : 'Sedan') + ' prices · per visit';
    var compareSelect = q('#compare-vehicle-size'); if (compareSelect) compareSelect.value = size;
  }
  function renderPackage(rebuild) {
    var data = packages[currentPackage]; if (!q('#package-title')) return;
    if (!data) return;
    if (rebuild) renderOptions();
    renderComparison();
    qa('[data-package]').forEach(function (button) { var active = button.dataset.package === currentPackage; button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); });
    q('#package-title').textContent = data.name; q('#package-tagline').textContent = data.tagline; q('#package-number').textContent = data.number;
    q('#package-description').textContent = data.description; q('#price-prefix').textContent = data.from ? 'from' : '';
    var price = q('#price-amount'), total = totalFor(data);
    price.style.fontSize = total === null ? '38px' : '';
    price.textContent = total === null ? 'By quote' : money(total);
    q('#price-description').textContent = data.category === 'full' ? (vehicleSize.value === '0' ? 'sedan' : vehicleSize.value === '499' ? 'SUV / crossover' : '3-row / pickup / van') + ' · per visit' : data.category === 'express' ? 'exterior · per visit' : data.from ? 'by appointment' : 'quoted for your vehicle';
    var list = q('#package-inclusions'); list.replaceChildren(); data.includes.forEach(function (text) { var li = document.createElement('li'); li.textContent = text; list.append(li); });
    q('#vehicle-select').hidden = data.category !== 'full';
    q('#package-scope').textContent = data.category === 'full' ? 'Maintenance clean. Non-member size pricing.' : data.category === 'express' ? 'Drive in during opening hours. No appointment needed.' : 'By arrangement. Final price and time confirmed by our team.';
    var choose = q('#choose-package');
    choose.hidden = data.category === 'express';
    q('#express-package-visit').hidden = !choose.hidden;
    choose.dataset.request = data.name; choose.textContent = currentPackage === 'hand' ? 'Request a hand wash' : 'Request ' + data.name;
    var handWashPhoto = q('#hand-wash-example');
    if (handWashPhoto) handWashPhoto.hidden = currentPackage !== 'hand';
    if (window.BubbleLaneCareGuide) window.BubbleLaneCareGuide.update(currentPackage, data);
    var tourPrice = q('#care-guide-price'), tourNote = q('#care-guide-price-note'), tourChoose = q('#tour-choose-package');
    if (tourPrice) tourPrice.textContent = total === null ? 'By quote' : (data.from ? 'From ' : '') + money(total);
    if (tourNote) tourNote.textContent = q('#price-description').textContent;
    if (tourChoose) { tourChoose.dataset.selectService = currentPackage; tourChoose.textContent = 'Choose ' + data.name; }
    document.dispatchEvent(new CustomEvent('bubblelane:package-selected', { detail: { key: currentPackage, name: data.name } }));
  }
  function selectCategory(button, focus) {
    currentCategory = button.dataset.category; currentPackage = categoryDefaults[currentCategory];
    qa('[data-category]').forEach(function (item) { var active = item === button; item.setAttribute('aria-selected', String(active)); item.tabIndex = active ? 0 : -1; });
    q('#menu-panel').setAttribute('aria-labelledby', button.id); renderPackage(true); if (focus) button.focus();
  }
  var categoryTabs = qa('[data-category]').filter(function(tab){return !tab.hidden;});
  categoryTabs.forEach(function (button, index) {
    button.addEventListener('click', function () { selectCategory(button, false); });
    button.addEventListener('keydown', function (e) { var next; if (e.key === 'ArrowRight') next = (index + 1) % categoryTabs.length; if (e.key === 'ArrowLeft') next = (index + categoryTabs.length - 1) % categoryTabs.length; if (e.key === 'Home') next = 0; if (e.key === 'End') next = categoryTabs.length - 1; if (next !== undefined) { e.preventDefault(); selectCategory(categoryTabs[next], true); } });
  });
  qa('[data-guide-package]').forEach(function (button) {
    button.addEventListener('click', function () {
      var key = button.dataset.guidePackage;
      if (!packages[key] || packages[key].category !== currentCategory) return;
      currentPackage = key; renderPackage(false); rememberPackage();
    });
  });
  if (vehicleSize) vehicleSize.addEventListener('change', function () { renderPackage(true); if (currentPackage && window.BubbleLaneSelection && window.BubbleLaneSelection.get()?.service === packages[currentPackage].name) rememberPackage(); });
  window.BubbleLanePackages = { select: function (key) {
    var data = packages[key]; if (!data || !business.services[data.name].enabled || currentPackage === key) return;
    if (currentCategory !== data.category) selectCategory(q('[data-category="' + data.category + '"]'), false);
    currentPackage = key; renderPackage(true);
  } };
  if (q('#package-options')) renderPackage(true);
  var compareSelect = q('#compare-vehicle-size');
  if (compareSelect) compareSelect.addEventListener('change', function () { vehicleSize.value = compareSelect.value; renderPackage(true); if (window.BubbleLaneSelection && window.BubbleLaneSelection.get()?.service === packages[currentPackage].name) rememberPackage(); });
  qa('[data-select-service]').forEach(function (button) {
    button.addEventListener('click', function (event) {
      event.preventDefault();
      var key = button.dataset.selectService, data = packages[key]; if (!data || !business.services[data.name].enabled) return;
      document.dispatchEvent(new CustomEvent('bubblelane:package-chosen', { detail: { key: key } }));
      selectCategory(q('[data-category="' + data.category + '"]'), false);
      currentPackage = key; renderPackage(true); rememberPackage();
      var target = q('#menu-panel');
      target.scrollIntoView({ behavior: reduced.matches || motionPaused ? 'instant' : 'smooth', block: 'start' });
      q('#package-title').focus({ preventScroll: true });
    });
  });
  qa('[data-open-comparison]').forEach(function (link) {
    link.addEventListener('click', function () { var comparison = q('#package-comparison'); if (comparison) comparison.open = true; });
  });

  var photoDialog=q('#photo-dialog'),opener,photoSavedOverflow='';
  function openDialog(dialog,trigger){if(!dialog||typeof dialog.showModal!=='function')return false;opener=trigger||document.activeElement;photoSavedOverflow=document.body.style.overflow;dialog.showModal();document.body.style.overflow='hidden';return true;}
  qa('[data-lightbox]').forEach(function(link){link.addEventListener('click',function(e){if(!photoDialog||typeof photoDialog.showModal!=='function')return;e.preventDefault();var source=q('img',link),target=q('#photo-dialog-image');target.src=link.href;target.alt=source.alt;openDialog(photoDialog,link);});});
  qa('dialog').forEach(function(dialog){qa('[data-close-dialog]',dialog).forEach(function(button){button.addEventListener('click',function(){dialog.close();});});dialog.addEventListener('click',function(e){if(e.target===dialog){var box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();}});dialog.addEventListener('close',function(){if(dialog===photoDialog){document.body.style.overflow=photoSavedOverflow;if(opener&&opener.isConnected)opener.focus({preventScroll:true});}});});
  if(q('#year'))q('#year').textContent=String(new Date().getFullYear());
}());
