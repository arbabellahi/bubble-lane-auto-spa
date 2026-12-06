(function () {
  'use strict';
  var root = document;
  var catalog=JSON.parse(root.getElementById('business-catalog').textContent);
  var booking = window.BubbleLaneBooking;
  if (!root.querySelector('#monthly') || !booking) return;
  var offerService = root.querySelector('#offer-service');
  var offerSize = root.querySelector('#offer-size');
  var menuSize = root.querySelector('#vehicle-size');
  var lastMenuPackage = root.querySelector('#package-title').textContent;
  var planButtons = Array.from(root.querySelectorAll('[data-monthly-plan]'));
  var selectedPlan = planButtons.find(function(b){return catalog.services[b.dataset.monthlyPlan].enabled;})?.dataset.monthlyPlan;
  var plans = {
    'Basic Monthly': { title: 'Basic Exterior', single: 'Basic Express', benefits: 'Exterior scrub, soft-cloth tunnel wash, exterior window cleaning and power air dry. Up to one exterior wash per day.' },
    'Ultimate Monthly': { title: 'Ultimate Exterior', single: 'Ultimate Express', benefits: 'Everything in Basic Exterior, plus underbody wash, triple foam, wheel cleaning and a hand towel dry. Up to one exterior wash per day.' },
    'Silver Monthly': { title: 'Silver Inside & Out', single: 'Silver', benefits: '4 visits per billing month. Ultimate wash, maintenance vacuum, inside glass, dash, towel dry and door jambs. Sedan pricing.' },
    'Gold Monthly': { title: 'Gold Inside & Out', single: 'Gold', benefits: '4 visits per billing month. Silver care plus deep vacuum, air blow-out, vents, console, cup holders, panels and rubber-mat wash. Sedan pricing.' },
    'Diamond Monthly': { title: 'Diamond Inside & Out', single: 'Diamond', benefits: '4 visits per billing month. Gold care plus leather or vinyl seat wipe-down and protectant on compatible surfaces. Sedan pricing.' }
  };
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function updatePlan() {
    if(!selectedPlan)return;
    var quote = booking.getQuote(selectedPlan, '0', catalog.offers.BUBBLE20.enabled ? 'BUBBLE20' : '');
    var plan = plans[selectedPlan];
    if (!plan || quote.amount === null) return;
    root.querySelector('#monthly-value-note').hidden=!catalog.services[plan.single].enabled || catalog.services[plan.single].price * 4 <= quote.regularAmount;
    planButtons.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.monthlyPlan === selectedPlan)); });
    root.querySelector('#monthly-selected-name').textContent = plan.title;
    root.querySelector('#monthly-benefits').textContent = plan.benefits;
    root.querySelector('#monthly-first-price').textContent = money(quote.amount);
    var renewal = root.querySelector('#monthly-renewal-price');
    var renewalFigure = renewal.querySelector('.price-figure');
    if (renewalFigure) renewalFigure.textContent = money(quote.regularAmount);
    else renewal.textContent = quote.renewalDisplay;
    root.querySelector('#monthly-saving').textContent = 'Save ' + money(quote.discount) + ' on your first month.';
    root.querySelector('#monthly-value-note').textContent = 'At 4 visits, save ' + money(Math.max(0, catalog.services[plan.single].price * 4 - quote.regularAmount)) + ' versus paying per wash' + (selectedPlan === 'Basic Monthly' || selectedPlan === 'Ultimate Monthly' ? '.' : ' (sedan).');
    var request = root.querySelector('#monthly-request');
    request.dataset.request = selectedPlan;
    if(catalog.offers.BUBBLE20.enabled)request.dataset.coupon='BUBBLE20';else delete request.dataset.coupon;
    request.textContent = 'Request this pass';
    request.setAttribute('aria-label', 'Request ' + plan.title + ' pass');
    root.dispatchEvent(new CustomEvent('bubblelane:monthly-plan', { detail: selectedPlan }));
  }
  function updateOffer() {
    if (!offerService.value || !catalog.offers.BUBBLE10.enabled) return;
    var quote = booking.getQuote(offerService.value, offerSize.value, 'BUBBLE10');
    root.querySelector('#offer-size-field').hidden = quote.kind !== 'full';
    var starting = quote.kind === 'detail';
    root.querySelector('#offer-regular-price').textContent = (starting ? 'From ' : '') + money(quote.regularAmount);
    root.querySelector('#offer-price').textContent = (starting ? 'From ' : '') + money(quote.amount);
    root.querySelector('#offer-savings').textContent = 'Save ' + money(quote.discount) + (starting ? ' on base price' : '');
    root.querySelector('#offer-vehicle-note').textContent = starting ? 'Starting-price example. Your final detailing scope and price are agreed before work.' : quote.kind === 'express' ? 'Drive in during opening hours and mention BUBBLE10 before service.' : quote.sizeLabel + ' price with the first-visit offer.';
    var request = root.querySelector('#use-first-visit-offer');
    request.setAttribute('data-request', quote.service);
    request.setAttribute('data-request-size', offerSize.value);
    request.hidden = quote.kind === 'express';
    root.querySelector('#visit-first-visit-offer').hidden = !request.hidden;
  }
  planButtons.forEach(function (button) { button.addEventListener('click', function () { selectedPlan = button.dataset.monthlyPlan; updatePlan(); }); });
  offerService.addEventListener('change', updateOffer);
  offerSize.value = menuSize.value;
  offerSize.addEventListener('change', function () {
    menuSize.value = offerSize.value;
    menuSize.dispatchEvent(new Event('change'));
  });
  root.addEventListener('bubblelane:package-selected', function (event) {
    var name = event.detail.name;
    if (lastMenuPackage !== name && Array.from(offerService.options).some(function (option) { return option.value === name; })) {
      offerService.value = name;
    }
    lastMenuPackage = name;
    offerSize.value = menuSize.value;
    updateOffer();
  });
  function attachCopy(buttonId, statusId, code, label) {
    root.querySelector(buttonId)?.addEventListener('click', async function () {
      var status = root.querySelector(statusId);
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(code);
        status.textContent = code + ' copied. ' + label;
      } catch (_) {
        status.textContent = 'Your code is ' + code + '. Show this code at the spa or use the offer button.';
      }
    });
  }
  attachCopy('#copy-offer-code', '#offer-copy-status', 'BUBBLE10', 'Use it on your first wash or detail.');
  attachCopy('#copy-monthly-code', '#monthly-copy-status', 'BUBBLE20', 'Use it when you activate your first membership.');
  updatePlan();
  updateOffer();

}());
