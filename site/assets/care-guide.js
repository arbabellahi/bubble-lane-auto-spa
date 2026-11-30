(function () {
  'use strict';

  var guide = document.querySelector('.package-guide');
  if (!guide) return;

  var names = { exterior: 'Exterior', wheels: 'Wheels', interior: 'Interior', mats: 'Mats', seats: 'Seats' };
  var summaries = {
    silver: 'Your everyday refresh, inside and out.',
    gold: 'Silver care, plus deeper interior cleaning and rubber mats.',
    diamond: 'Gold care, plus seats and surface protection.',
    basic: 'A fresh exterior for the road ahead.',
    ultimate: 'Basic care, plus extra shine and wheel care.',
    detail: 'Personalized care, agreed with you.',
    hand: 'An exterior wash by hand.',
    premiumHand: 'An exterior hand wash with 3D Wash N Wax.'
  };
  var additions = { gold: ['interior', 'mats'], diamond: ['interior', 'seats'], ultimate: ['exterior', 'wheels'] };
  var exteriorCare = 'Ultimate exterior wash, hand towel dry and door-jamb care.';
  var wheelCare = 'Wheel cleaning and hand-applied tire shine.';
  var goldInterior = 'Deep vacuum and air blow-out; inside glass, dash, vents, console, cup holders and panels.';
  var rubberMats = 'Rubber floor-mat wash. Carpet-mat shampoo is a separate add-on.';
  var descriptions = {
    silver: {
      exterior: exteriorCare,
      wheels: wheelCare,
      interior: 'Maintenance vacuum, inside glass and a dash wipe.'
    },
    gold: { exterior: exteriorCare, wheels: wheelCare, interior: goldInterior, mats: rubberMats },
    diamond: {
      exterior: exteriorCare,
      wheels: wheelCare,
      interior: 'Gold\u2019s deeper interior care, plus protectant on compatible surfaces.',
      mats: rubberMats,
      seats: 'Leather or vinyl seat wipe-down. Shampoo, extraction and stain treatment are separate detailing services.'
    },
    basic: { exterior: 'Exterior scrub, soft-cloth tunnel wash, exterior window cleaning and power air dry.' },
    ultimate: {
      exterior: 'Includes the Basic Express scrub and exterior windows, plus underbody wash, triple foam and a hand towel dry.',
      wheels: 'Wheel cleaning is included.'
    },
    hand: { exterior: 'Our team washes the exterior by hand. You approve the final price after we review the size and condition of your vehicle.' },
    premiumHand: { exterior: 'Exterior hand washing with 3D Wash N Wax car shampoo. A separate spray-on ceramic finish is not included. You approve the final quote before work.' }
  };
  var currentKey = '', currentData = null, selectedArea = null, keyboardArea = null;
  var controls = Array.from(guide.querySelectorAll('[data-care], [data-care-pin]'));
  var regions = Array.from(guide.querySelectorAll('[data-region]'));
  var q = function (selector) { return guide.querySelector(selector); };
  var setText = function (selector, value) { var element = q(selector); if (element) element.textContent = value; };

  function areaOf(element) { return element.dataset.care || element.dataset.carePin || element.dataset.region; }
  function statusOf(area) {
    if (!currentData) return 'excluded';
    if (currentData.care.indexOf(area) !== -1) return (additions[currentKey] || []).indexOf(area) !== -1 ? 'added' : 'included';
    if (currentData.category === 'detail') return 'consult';
    return area === 'mats' ? 'optional' : 'excluded';
  }
  function statusText(status) {
    if (status === 'added') return 'Added with ' + currentData.name;
    if (status === 'included') return 'Included with ' + currentData.name;
    if (status === 'consult') return 'Confirm the care with our team';
    if (status === 'optional') return 'Available as an add-on';
    return 'Not included in ' + currentData.name;
  }
  function descriptionOf(area, status) {
    if (status === 'included' || status === 'added') return (descriptions[currentKey] || {})[area] || 'Our team will confirm the care for this area.';
    if (status === 'consult') {
      if (currentKey === 'hand' || currentKey === 'premiumHand') return names[area] + ' care is not automatically included with a hand wash. Ask our team to include it in your quote.';
      return 'Tell us about your ' + (area === 'exterior' ? 'paintwork' : area === 'interior' ? 'cabin' : area) + ' and what needs attention. We agree on the care and final price before work.';
    }
    if (status === 'optional') return 'Ask about adding floor-mat care. Gold and Diamond include a rubber floor-mat wash; carpet-mat shampoo is separate.';
    if (area === 'wheels') return 'Choose Ultimate Express for wheel cleaning.';
    if (area === 'interior') return 'Express washes are exterior only. Choose Silver, Gold or Diamond for maintenance interior care.';
    if (area === 'seats') return 'Dedicated seat care is not included. Diamond adds a leather or vinyl seat wipe-down; ask about detailing for deeper cleaning.';
    return 'Ask our team about adding care for this area.';
  }
  function paintAreas() {
    if (!currentData) return;
    guide.classList.toggle('has-care-focus', Boolean(selectedArea || keyboardArea));
    controls.concat(regions).forEach(function (element) {
      var area = areaOf(element), status = statusOf(area), selected = area === selectedArea;
      element.classList.toggle('is-included', status === 'included' || status === 'added');
      element.classList.toggle('is-added', status === 'added');
      element.classList.toggle('is-consult', status === 'consult');
      element.classList.toggle('is-selected', selected);
      element.classList.toggle('is-focused', area === keyboardArea);
      if (element.matches('[data-region]')) return;
      element.setAttribute('aria-pressed', String(selected));
      element.setAttribute('aria-label', names[area] + ': ' + statusText(status) + (selected ? '. Care details shown.' : '. Show care details.'));
      var symbol = element.querySelector('.care-symbol'), label = element.querySelector('.care-state');
      if (symbol) symbol.textContent = status === 'added' || status === 'optional' ? '+' : status === 'included' ? '\u2713' : status === 'consult' ? '?' : '\u2013';
      if (label) label.textContent = { added: 'Added', included: 'Included', consult: 'Ask us', optional: currentData.category === 'full' ? 'Add-on $' + (JSON.parse(document.getElementById('business-catalog').textContent).extras.rubber / 100).toFixed(2) : 'Ask us', excluded: 'Not included' }[status];
    });
  }
  function paintPanel() {
    if (!currentData) return;
    if (!selectedArea) {
      setText('#care-focus-status', currentData.category === 'detail' ? 'Scope confirmed with you' : 'Your package, visualized');
      setText('#care-focus-title', 'Explore the care');
      setText('#care-focus-detail', 'Tap a marker on the car or an area below to see what\u2019s included.');
      return;
    }
    var status = statusOf(selectedArea);
    setText('#care-focus-status', statusText(status));
    setText('#care-focus-title', names[selectedArea]);
    setText('#care-focus-detail', descriptionOf(selectedArea, status));
  }
  controls.forEach(function (control) {
    control.addEventListener('click', function () {
      var area = areaOf(control);
      selectedArea = selectedArea === area ? null : area;
      keyboardArea = null;
      paintAreas(); paintPanel();
    });
    control.addEventListener('focus', function () {
      if (control.matches(':focus-visible')) { keyboardArea = areaOf(control); paintAreas(); }
    });
    control.addEventListener('blur', function () { keyboardArea = null; paintAreas(); });
  });
  window.BubbleLaneCareGuide = {
    update: function (key, data) {
      if (!data || !Array.isArray(data.care)) return;
      if (key !== currentKey) { selectedArea = null; keyboardArea = null; }
      currentKey = key; currentData = data;
      guide.dataset.currentPackage = key; guide.dataset.currentCategory = data.category;
      setText('#service-visual-label', data.name);
      setText('#service-visual-title', summaries[key] || data.description);
      var added = (additions[key] || []).filter(function (area) { return data.care.indexOf(area) !== -1; });
      var legend = q('[data-care-added-legend]'); if (legend) legend.hidden = added.length === 0;
      setText('#care-added-legend', 'Added with ' + data.name);
      setText('#care-base-legend', key === 'detail' ? 'Care to discuss' : 'Included care');
      var packageOptions = q('#care-package-options'); if (packageOptions) packageOptions.hidden = data.category !== 'full';
      guide.querySelectorAll('[data-guide-package]').forEach(function (button) {
        var active = button.dataset.guidePackage === key;
        button.classList.toggle('selected', active);
        button.setAttribute('aria-pressed', String(active));
      });
      paintAreas(); paintPanel();
    }
  };
}());
