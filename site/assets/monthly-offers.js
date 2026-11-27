(function () {
  'use strict';
  var root = document.querySelector('#monthly');
  var booking = window.BubbleLaneBooking;
  if (!root || !booking) return;
  var offerService = root.querySelector('#offer-service');
  var planButtons = Array.from(root.querySelectorAll('[data-monthly-plan]'));
  var selectedPlan = 'Basic Monthly';
  var plans = {
    'Basic Monthly': { title: 'Basic Exterior', single: 999, benefits: 'Presoak, soft-cloth wash and power air dry. Up to one exterior wash per day.' },
    'Ultimate Monthly': { title: 'Ultimate Exterior', single: 1999, benefits: 'Basic care plus underbody, triple foam, wheels, hand pre-scrub, towel dry and tire shine. Up to one exterior wash per day.' },
    'Silver Monthly': { title: 'Silver Inside & Out', single: 3499, benefits: '4 visits per billing month. Ultimate wash, maintenance vacuum, inside glass, dash, towel dry and door jambs. Sedan pricing.' },
    'Gold Monthly': { title: 'Gold Inside & Out', single: 4999, benefits: '4 visits per billing month. Silver care plus deep vacuum, air blow-out, vents, console, cup holders, panels and rubber-mat wash. Sedan pricing.' },
    'Diamond Monthly': { title: 'Diamond Inside & Out', single: 6999, benefits: '4 visits per billing month. Gold care plus leather or vinyl seat wipe-down and protectant on compatible surfaces. Sedan pricing.' }
  };
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function updatePlan() {
    var quote = booking.getQuote(selectedPlan, '0', 'BUBBLE20');
    var plan = plans[selectedPlan];
    if (!plan || quote.amount === null) return;
    planButtons.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.monthlyPlan === selectedPlan)); });
    root.querySelector('#monthly-selected-name').textContent = plan.title;
    root.querySelector('#monthly-benefits').textContent = plan.benefits;
    root.querySelector('#monthly-first-price').textContent = money(quote.amount);
    root.querySelector('#monthly-renewal-price').textContent = quote.renewalDisplay;
    root.querySelector('#monthly-saving').textContent = 'Save ' + money(quote.discount) + ' on your first month.';
    root.querySelector('#monthly-value-note').textContent = 'At 4 visits, save ' + money(plan.single * 4 - quote.regularAmount) + ' versus paying per wash' + (selectedPlan === 'Basic Monthly' || selectedPlan === 'Ultimate Monthly' ? '.' : ' (sedan).');
    var request = root.querySelector('#monthly-request');
    request.dataset.request = selectedPlan;
    request.textContent = 'Request this pass';
    request.setAttribute('aria-label', 'Request ' + plan.title + ' pass');
  }
  function updateOffer() {
    var quote = booking.getQuote(offerService.value, '0', 'BUBBLE10');
    var starting = quote.kind === 'detail';
    root.querySelector('#offer-regular-price').textContent = (starting ? 'From ' : '') + money(quote.regularAmount);
    root.querySelector('#offer-price').textContent = (starting ? 'From ' : '') + money(quote.amount);
    root.querySelector('#offer-savings').textContent = 'Save ' + money(quote.discount) + (starting ? ' on base price' : '');
    root.querySelector('#offer-vehicle-note').textContent = starting ? 'Starting-price example. Your final detailing scope and price are agreed before work.' : quote.kind === 'express' ? 'Exterior wash. No full-service vehicle-size supplement.' : 'Sedan example. The booking form adjusts for your vehicle size.';
    root.querySelector('#use-first-visit-offer').setAttribute('data-request', quote.service);
  }
  planButtons.forEach(function (button) { button.addEventListener('click', function () { selectedPlan = button.dataset.monthlyPlan; updatePlan(); }); });
  offerService.addEventListener('change', updateOffer);
  function attachCopy(buttonId, statusId, code, label) {
    root.querySelector(buttonId).addEventListener('click', async function () {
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

  // A finite highlight along the card edge; all content stays stationary.
  var cards = Array.from(root.querySelectorAll('.monthly-card, .offer-card'));
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var visibleCards = new Set();
  var enteredCards = new Set();
  var pageActive = true;
  function motionAllowed() {
    return pageActive && !document.hidden && !reducedMotion.matches &&
      !document.body.classList.contains('motion-paused') &&
      !document.documentElement.classList.contains('motion-paused') &&
      !document.documentElement.classList.contains('page-hidden');
  }
  function playSheen(card) {
    if (!motionAllowed() || card.classList.contains('value-sheen-active')) return false;
    card.classList.add('value-sheen-active');
    return true;
  }
  function syncSheen() {
    if (!motionAllowed()) {
      cards.forEach(function (card) { card.classList.remove('value-sheen-active'); });
      return;
    }
    visibleCards.forEach(function (card) {
      if (!enteredCards.has(card) && playSheen(card)) enteredCards.add(card);
    });
  }
  cards.forEach(function (card) {
    card.addEventListener('pointerenter', function () {
      if (finePointer.matches) playSheen(card);
    });
    card.addEventListener('focusin', function (event) {
      if (!card.contains(event.relatedTarget)) playSheen(card);
    });
    card.addEventListener('animationend', function (event) {
      if (event.animationName === 'value-edge-sheen') card.classList.remove('value-sheen-active');
    });
  });
  if ('IntersectionObserver' in window) {
    var cardObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && entry.intersectionRatio >= .12) visibleCards.add(entry.target);
        else {
          visibleCards.delete(entry.target);
          entry.target.classList.remove('value-sheen-active');
        }
      });
      syncSheen();
    }, { threshold: .12, rootMargin: '0px 0px -32px 0px' });
    cards.forEach(function (card) { cardObserver.observe(card); });
  }
  if ('MutationObserver' in window) {
    var motionObserver = new MutationObserver(syncSheen);
    motionObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  reducedMotion.addEventListener('change', syncSheen);
  document.addEventListener('visibilitychange', syncSheen);
  window.addEventListener('pagehide', function () { pageActive = false; syncSheen(); });
  window.addEventListener('pageshow', function () { pageActive = true; syncSheen(); });
}());
