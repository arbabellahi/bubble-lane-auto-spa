(function () {
  'use strict';
  var root = document.querySelector('#monthly');
  var booking = window.BubbleLaneBooking;
  if (!root || !booking) return;
  var monthlyService = root.querySelector('#monthly-service');
  var monthlyVisits = root.querySelector('#monthly-visits');
  var offerService = root.querySelector('#offer-service');
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function updateRoutine() {
    var quote = booking.getQuote(monthlyService.value, '0');
    var visits = Number(monthlyVisits.value);
    if (quote.amount === null || ![2, 4, 6, 8].includes(visits)) return;
    var total = money(quote.amount * visits);
    root.querySelector('#monthly-regular-total').textContent = total;
    root.querySelector('#monthly-regular-note').textContent = visits + ' ' + quote.service + ' visits at ' + money(quote.amount) + ' each' + (quote.kind === 'full' ? ' (sedan).' : '.');
    root.querySelector('#monthly-request').setAttribute('data-plan-interest', quote.service + ' · about ' + visits + ' visits per month; regular pay-per-visit comparison ' + total + (quote.kind === 'full' ? ' for a sedan.' : '.'));
  }
  function updateOffer() {
    var quote = booking.getQuote(offerService.value, '0', 'BUBBLE20');
    root.querySelector('#offer-regular-price').textContent = money(quote.regularAmount);
    root.querySelector('#offer-price').textContent = money(quote.amount);
    root.querySelector('#offer-savings').textContent = 'Save ' + money(quote.discount);
    root.querySelector('#use-first-visit-offer').setAttribute('data-request', quote.service);
  }
  monthlyService.addEventListener('change', updateRoutine);
  monthlyVisits.addEventListener('change', updateRoutine);
  offerService.addEventListener('change', updateOffer);
  root.querySelector('#copy-offer-code').addEventListener('click', async function () {
    var status = root.querySelector('#offer-copy-status');
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText('BUBBLE20');
      status.textContent = 'BUBBLE20 copied. Mention it before your first visit.';
    } catch (_) {
      status.textContent = 'Your code is BUBBLE20. Use the offer button or show this code at the spa.';
    }
  });
  updateRoutine();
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
