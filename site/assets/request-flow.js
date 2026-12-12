(function () {
  'use strict';
  var catalog = typeof BUSINESS_CONFIG !== 'undefined' ? BUSINESS_CONFIG : typeof document !== 'undefined' ? JSON.parse(document.getElementById('business-catalog').textContent) : require('../../server/business-defaults.json'); // eslint-disable-line @typescript-eslint/no-require-imports -- Node test fallback only
  var services = {
    'Basic Express': { kind: 'express' }, 'Ultimate Express': { kind: 'express' },
    'Silver': { kind: 'full' }, 'Gold': { kind: 'full' }, 'Diamond': { kind: 'full' },
    'Full Detail': { kind: 'detail' }, 'Hand Wash': { kind: 'quote' }, 'Premium Hand Wash': { kind: 'bundle' },
    'Mini Headlight Polish': { kind: 'headlights', scope: 'Exterior polish for light haze. No UV coating is included.' },
    'Regular Headlight Restoration': { kind: 'headlights', scope: 'Exterior sanding and polishing for heavier haze. No UV coating is included.' },
    'Basic Monthly': { kind: 'monthly', category: 'exterior' }, 'Ultimate Monthly': { kind: 'monthly', category: 'exterior' },
    'Silver Monthly': { kind: 'monthly', category: 'inside-out' }, 'Gold Monthly': { kind: 'monthly', category: 'inside-out' }, 'Diamond Monthly': { kind: 'monthly', category: 'inside-out' },
    'Window Tint': { kind: 'inquiry' },
    'Monthly passes': { kind: 'inquiry' }, 'Dealer / fleet care': { kind: 'inquiry' }, 'Not sure yet': { kind: 'help' }
  };
  var specialtyQuotes = catalog.specialtyQuotes || {};
  Object.keys(specialtyQuotes).forEach(function (name) { services[name] = { kind: 'specialty' }; });
  var giftName = 'Gift a month of Gold';
  if (catalog.services[giftName] && catalog.services[giftName].enabled) services[giftName]={kind:'gift'};
  Object.keys(services).forEach(function (name) { services[name].price = catalog.services[name].price; });
  var sizes = { '0': { label: 'Sedan', supplement: 0 }, '499': { label: 'SUV / crossover', supplement: catalog.extras.suv }, '999': { label: '3-row / pickup / van', supplement: catalog.extras.large } };
  var windows = {flexible:'Flexible',morning:'Morning',afternoon:'Afternoon',late:'Late day'};
  function availableWindows(date, now) {
    now = now || new Date();
    var currentTime = date && date === chicagoDay(now) ? new Intl.DateTimeFormat('en-GB', {timeZone:'America/Chicago',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now) : '';
    var open = catalog.hours.filter(Boolean);
    var day = date ? catalog.holidays.includes(date) ? null : catalog.hours[new Date(date + 'T12:00:00Z').getUTCDay()] : open.length ? {
      open:open.map(function(h){return h.open;}).sort()[0], close:open.map(function(h){return h.close;}).sort().pop()
    } : null;
    var result = {flexible:'Flexible'};
    function clock(time) { var h=Number(time.slice(0,2)),m=time.slice(3); return (h%12||12)+(m==='00'?'':':'+m)+(h<12?'am':'pm'); }
    if(day) Object.entries({morning:[day.open,'12:00'],afternoon:['12:00','15:00'],late:['15:00',day.close]}).forEach(function(entry) {
      var start=[entry[1][0],day.open].sort()[1], end=[entry[1][1],day.close].sort()[0];
      if(start<end && currentTime<end) result[entry[0]]=clock(start)+'–'+clock(end);
    });
    return result;
  }
  function owns(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  function clean(value) { return String(value == null ? '' : value).trim(); }
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function serviceName(value) { return owns(services,value) && catalog.services[value].enabled ? value : catalog.services['Not sure yet'].enabled ? 'Not sure yet' : Object.keys(services).find(function(k){return catalog.services[k].enabled;}) || 'Not sure yet'; }
  // A page's default package or scroll position is not a customer choice.
  function resolveRequestSelection(requested, generic, selection) {
    return generic ? serviceName(selection && selection.service) : serviceName(requested);
  }
  function vehicleSize(value) { return owns(sizes, String(value)) ? sizes[String(value)] : sizes['0']; }
  function couponsForService(service) {
    var kind = services[serviceName(service)].kind;
    return (kind === 'monthly' ? ['BUBBLE20'] : ['full', 'express', 'detail'].includes(kind) ? ['BUBBLE10'] : []).filter(function(code){return catalog.offers[code].enabled;});
  }
  var engine = catalog.services['Engine Wash'];
  function availableAddon(name, item) {
    return item && item.enabled && Number.isInteger(item.price) && owns(services,name) && catalog.services[name].enabled && ['full','express','detail','quote','bundle'].includes(services[name].kind);
  }
  function canAddEngine(name) { return availableAddon(name,engine); }
  function getQuote(service, size, coupon, addEngine) {
    var name = serviceName(service), data = services[name], vehicle = vehicleSize(size);
    var regularAmount = data.price === null ? null : data.price + (data.kind === 'full' ? vehicle.supplement : 0);
    var code = clean(coupon).toUpperCase();
    var eligibleCoupons = couponsForService(name), eligibleCoupon = eligibleCoupons[0] || '';
    var couponError = code && !['BUBBLE20', 'BUBBLE10'].includes(code) ? 'Choose one available offer code. Offers cannot be combined.' :
      code && !eligibleCoupons.includes(code) ? code === 'BUBBLE20' ? 'BUBBLE20 applies only to the first month of a monthly membership.' : 'BUBBLE10 applies only to a first single-visit wash or Full Detail.' : '';
    var percent = catalog.offers[code] ? catalog.offers[code].percent : 0;
    var discount = code && !couponError ? Math.round(regularAmount * percent / 100) : 0;
    var amount = regularAmount === null ? null : regularAmount - discount;
    var largerPass = data.category === 'inside-out' && vehicle !== sizes['0'];
    var isStartingPrice = data.kind === 'detail' || ['quote','inquiry'].includes(data.kind) && data.price !== null || largerPass;
    var sizeQualification = largerPass ? 'Sedan starting rate shown. Your vehicle’s monthly rate is confirmed at signup.' : '';
    var display = amount === null ? data.kind === 'quote' ? 'Ask for a quote' : name === 'Monthly passes' ? 'Choose a monthly plan' : name === 'Dealer / fleet care' ? 'Business care inquiry' : data.kind === 'inquiry' ? 'Service details at the spa' : 'We’ll help you choose' : (isStartingPrice ? 'From ' : '') + money(amount);
    var qualifier, summary, scope, renewalDisplay = '', planAllowance = '', planTerms = '', period = data.kind === 'monthly' ? 'month' : 'visit';
    if (data.kind === 'specialty') {
      display = specialtyQuotes[name].estimate;
      qualifier = catalog.quoteConfirmation;
      summary = name + ' · ' + display;
      scope = specialtyQuotes[name].description + ' ' + catalog.specialtyNote;
      isStartingPrice = amount !== null;
    } else if (data.kind === 'full') {
      qualifier = vehicle.label + ' · non-member price'; summary = 'Estimated menu total: ' + money(amount) + ' per visit (non-member)';
      scope = 'Maintenance cleaning. Additional care is priced and approved before work begins.';
    } else if (data.kind === 'express') {
      qualifier = 'Exterior wash · per visit'; summary = 'Menu price: ' + money(amount) + ' per visit';
      scope = name === 'Ultimate Express'
        ? 'Basic Express plus a tire pre-scrub, underbody wash, triple foam, wheel cleaning, a full hand towel dry and tire shine.'
        : 'Exterior scrub, tunnel wash, exterior window cleaning, power air dry and hand-dried windows.';
    } else if (data.kind === 'bundle') {
      qualifier = '3D Wash N Wax + ceramic wash';
      display += ' total';
      summary = name + ' · ' + display;
      scope = 'Exterior hand wash using 3D Wash N Wax car shampoo, followed by a ceramic wash. Both steps are included.';
    } else if (data.kind === 'headlights') {
      qualifier = 'Both front headlights';
      summary = name + ': ' + money(amount) + ' for the pair';
      scope = data.scope;
    } else if (data.kind === 'detail') {
      qualifier = 'Starting price · by appointment'; summary = 'Full Detail starting price: from ' + money(amount);
      scope = 'Final price and scope depend on your vehicle and condition.';
    } else if (data.kind === 'monthly') {
      display += discount ? ' first month' : '/month';
      qualifier = (data.category === 'inside-out' ? 'Inside & out · ' + (isStartingPrice ? 'starting sedan rate' : 'sedan rate') : 'Exterior wash membership') + (discount ? ' · first-month offer' : '');
      renewalDisplay = discount ? 'Then ' + (isStartingPrice ? 'from ' : '') + money(regularAmount) + '/month' : '';
      summary = discount ? name + ': ' + display + ' with BUBBLE20; then ' + (isStartingPrice ? 'from ' : '') + money(regularAmount) + '/month.' : name + ': ' + display + '.';
      planAllowance = data.category === 'inside-out' ? '4 Inside & Out visits per billing month · max 1 per day · no rollover' : 'Unlimited exterior washes · max 1 per day';
      planTerms = planAllowance + '. One vehicle. Renews monthly after activation until canceled.';
      var exteriorBenefit = name === 'Ultimate Monthly' ? 'Everything in Basic Monthly, plus a tire pre-scrub, underbody wash, triple foam, wheel cleaning, a full hand towel dry and tire shine. ' :
        name === 'Basic Monthly' ? 'Exterior scrub, tunnel wash, exterior window cleaning, power air dry and hand-dried windows. ' : '';
      scope = exteriorBenefit + planTerms + ' ' + (catalog.passCancellation || '') + ' ' + (sizeQualification ? sizeQualification + ' ' : '') + 'Eligibility, activation and payment are confirmed at the spa. This request does not activate a membership.';
    } else if (data.kind === 'gift') {
      display = 'Gift inquiry';
      qualifier = 'One month of Gold';
      summary = 'Gift pricing and pickup confirmed by the spa.';
      scope = 'Our team will contact you about gifting one month. No payment or recurring enrollment starts with this request.';
    } else if (data.kind === 'quote') {
      qualifier = 'Regular hand wash · exterior only';
      summary = name + ': ' + (amount === null ? 'quote needed' : display);
      scope = 'Exterior hand wash. Vehicle size, condition and requested extras affect the final price. We inspect your vehicle and get your approval before work.';
    } else {
      qualifier = name === 'Monthly passes' ? 'Select a priced monthly plan' : name === 'Dealer / fleet care' ? 'For your business vehicles' : data.kind === 'inquiry' ? 'By appointment' : 'Service guidance';
      summary = display;
      scope = name === 'Monthly passes' ? 'Choose Basic, Ultimate, Silver, Gold or Diamond Monthly to see the plan price and included visits.' : name === 'Dealer / fleet care' ? 'Tell us about your vehicles and care needs. Our team will help arrange business service.' : data.kind === 'inquiry' ? 'Tell us about your vehicle. Our team confirms service details, pricing and appointment availability at the spa.' : 'Our team will help you choose a service from the menu.';
    }
    if (discount && data.kind !== 'monthly') {
      var offerVisit = 'First wash or detail';
      qualifier = (isStartingPrice ? 'Starting price' : vehicle.label) + ' · ' + offerVisit.toLowerCase() + ' offer';
      summary = offerVisit + ' estimate: ' + display + ' with ' + code + '. Regular ' + (isStartingPrice ? 'from ' : '') + money(regularAmount) + '; save ' + money(discount) + '.';
      scope = 'Offer eligibility is confirmed at the spa. ' + (data.kind === 'detail' ? 'Final detail pricing depends on your vehicle and condition. ' : '') + 'Add-ons and extra care are separate. One offer per visit.';
    }
    var breakdown = '';
    var withEngine = addEngine && canAddEngine(name);
    if (withEngine) {
      var extra = engine.price;
      breakdown = (amount === null ? 'Wash by quote' : (isStartingPrice ? 'Wash from ' : 'Wash ') + money(amount)) + (discount ? ' with ' + code : '') + ' + engine-bay cleaning from ' + money(engine.price);
      if (amount !== null) amount += extra;
      isStartingPrice = true;
      display = amount === null ? 'Wash quote + ' + money(extra) : (isStartingPrice ? 'From ' : '') + money(amount);
      summary = breakdown;
      qualifier = breakdown;
    }
    return { service: name, kind: data.kind, breakdown: breakdown, amount: amount, regularAmount: regularAmount, discount: discount, coupon: discount ? code : '', couponError: couponError, eligibleCoupon: eligibleCoupon, eligibleCoupons: eligibleCoupons, display: display, qualifier: qualifier, summary: summary, scope: scope, renewalDisplay: renewalDisplay, period: period, isStartingPrice: isStartingPrice, sizeQualification: sizeQualification, planAllowance: planAllowance, planTerms: planTerms, sizeLabel: vehicle.label, supplement: data.kind === 'full' ? vehicle.supplement : 0 };
  }
  function chicagoDay(now) {
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now || new Date()), values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + '-' + values.month + '-' + values.day;
  }
  function validatePreferredDate(value, today, now) {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Choose a valid date.';
    var parts = value.split('-').map(Number), day = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (day.getUTCFullYear() !== parts[0] || day.getUTCMonth() !== parts[1] - 1 || day.getUTCDate() !== parts[2]) return 'Choose a valid date.';
    if (value < (today || chicagoDay())) return 'Choose today or a future date.';
    if (!catalog.hours[day.getUTCDay()] || catalog.holidays.includes(value)) return 'The spa is closed on this date. Choose another day.';
    if (value === chicagoDay(now) && Object.keys(availableWindows(value, now)).length === 1) return 'The spa has closed for today. Choose a future open date.';
    var latest = new Date((today || chicagoDay()) + 'T12:00:00Z');
    latest.setUTCFullYear(latest.getUTCFullYear() + 1);
    if (day > latest) return 'Choose a date within the next year.';
    return '';
  }
  function readableDate(value) {
    if (!value) return 'Flexible';
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value + 'T12:00:00Z'));
  }
  function timeWindow(value) {
    var option = Array.from(timeSelect.options).find(function (entry) { return entry.value === value; });
    return option ? option.textContent : windows.flexible;
  }
  function validatePhone(value) {
    var digits = clean(value).replace(/\D/g, '').length;
    return digits >= 7 && digits <= 20 ? '' : 'Enter a phone number with 7 to 20 digits.';
  }
  function makeReference() {
    var random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return 'BL-' + random.toUpperCase();
  }
  // Where the visit came from (see visit-source.js). Only these five labels are
  // ever sent, and only when present; a direct visit sends none of them.
  var sourceFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer_host'];
  function sourceOf(source) {
    var result = {};
    if (source && typeof source === 'object') sourceFields.forEach(function (name) {
      if (typeof source[name] === 'string' && source[name]) result[name] = source[name];
    });
    return result;
  }
  function buildSubmission(data, reference, source) {
    return {
      request_reference: reference,
      ...sourceOf(source),
      ...(data.engine_addon && canAddEngine(data.service) ? {engine_addon:true,engine_notice:clean(data.engine_notice)} : {}),
      ...(Number.isInteger(catalog.revision) ? {catalog_revision:catalog.revision} : {}),
      name: clean(data.name), phone: clean(data.phone), email: clean(data.email),
      service: serviceName(data.service), size: String(data.size), vehicle: clean(data.vehicle),
      date: clean(data.date), window: clean(data.window), notes: clean(data.notes), honey: clean(data.honey),
      ...(data.service === 'Dealer / fleet care' ? {
        business_name: clean(data.business_name), vehicle_volume: clean(data.vehicle_volume),
        services_needed: clean(data.services_needed), schedule: clean(data.schedule)
      } : {}),
      ...(clean(data.coupon) ? { coupon: clean(data.coupon).toUpperCase() } : {})
    };
  }

  function providerState(ok, result) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return 'invalid-response';
    var message = typeof result.message === 'string' ? result.message : '';
    if (/activat|verif(?:y|ication)|confirm[^.]*email|email[^.]*confirm/i.test(message)) return 'activation-required';
    return ok && (result.success === true || result.success === 'true') ? 'accepted' : 'rejected';
  }
  function submissionError(code) { var error = new Error('Booking request could not be confirmed.'); error.code = code; return error; }
  async function sendBooking(payload, transport, timeoutMs) {
    transport = transport || (typeof fetch === 'function' ? fetch : null);
    if (!transport) throw submissionError('unavailable');
    var controller = typeof AbortController === 'function' ? new AbortController() : null, timer, timedOut = false;
    var request = (async function () {
      var response = await transport('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });
      var result;
      try { result = await response.json(); } catch (error) { throw submissionError('invalid-response'); }
      if (response.status === 400 && result && result.code === 'window-ended') throw submissionError('window-ended');
      if (response.status === 429) throw submissionError('rate-limited');
      var state = providerState(response.ok, result);
      if (state !== 'accepted') throw submissionError(state);
      // A generic success flag is not proof that this request was saved. The
      // backend echoes the durable identifier for new submissions and retries.
      if (typeof result.reference !== 'string' || result.reference !== payload.request_reference) throw submissionError('invalid-response');
      return { reference: result.reference };
    }());
    try {
      return await Promise.race([request, new Promise(function (resolve, reject) {
        timer = setTimeout(function () { timedOut = true; if (controller) controller.abort(); reject(submissionError('timeout')); }, timeoutMs || 20000);
      })]);
    } catch (error) {
      if (timedOut) throw submissionError('timeout');
      if (error && error.code) throw error;
      throw submissionError('network');
    } finally { clearTimeout(timer); }
  }
  // Pure helpers can be verified with a mocked transport; no email app is involved.
  if (typeof module === 'object' && module.exports) module.exports = { getQuote: getQuote, resolveRequestSelection: resolveRequestSelection, chicagoDay: chicagoDay, validatePreferredDate: validatePreferredDate, availableWindows: availableWindows, validatePhone: validatePhone, readableDate: readableDate, buildSubmission: buildSubmission, providerState: providerState, sendBooking: sendBooking };
  if (typeof window !== 'undefined') window.BubbleLaneBooking = { getQuote: getQuote };
  if (typeof document === 'undefined') return;
  var deliberateSelection = null;
  function rememberSelection(service, size, coupon, addEngine) {
    service = serviceName(service);
    if (services[service].kind === 'express' && !addEngine) service = 'Not sure yet';
    deliberateSelection = { service: service, engine: !!addEngine && canAddEngine(service), size: owns(sizes, String(size)) ? String(size) : '0', coupon: couponsForService(service).includes(clean(coupon).toUpperCase()) ? clean(coupon).toUpperCase() : '' };
    Array.from(document.querySelectorAll('[data-request-generic]')).forEach(function (button) {
      button.textContent = 'Request a time';
      button.setAttribute('aria-label', service === 'Not sure yet' ? 'Request a time' : 'Request ' + service);
    });
    document.dispatchEvent(new CustomEvent('bubblelane:selection-changed', { detail: { service: service } }));
  }
  window.BubbleLaneSelection = { get: function () { return deliberateSelection ? Object.assign({}, deliberateSelection) : null; }, set: rememberSelection };
  var dialog = document.querySelector('#request-dialog'), form = document.querySelector('#request-form'), serviceSelect = document.querySelector('#request-service');
  if (!dialog || !form || !serviceSelect) return;
  var sizeSelect = document.querySelector('#request-vehicle-size'), dateInput = document.querySelector('#request-date'), timeSelect = document.querySelector('#request-time');
  var engineInput = document.querySelector('#request-engine'), engineRow = document.querySelector('#request-engine-row');
  var engineAck = document.querySelector('#request-engine-ack'), engineTerms = document.querySelector('#request-engine-terms');
  var couponInput = document.querySelector('#request-coupon'), couponRow = document.querySelector('#request-coupon-row');
  var steps = Array.from(form.querySelectorAll('[data-booking-step]')), progress = dialog.querySelector('.booking-progress'), progressItems = Array.from(dialog.querySelectorAll('[data-booking-progress]'));
  var backButton = document.querySelector('#booking-back'), nextButton = document.querySelector('#booking-next'), actions = dialog.querySelector('.booking-actions'), finalHelp = document.querySelector('#booking-send-help');
  var status = document.querySelector('#form-status'), successPanel = document.querySelector('#booking-success'), newRequestButton = document.querySelector('#booking-new-request');
  var opener = null, savedOverflow = '', currentStep = 0, submissionState = 'idle', requestReference = '', requestSignature = '', acceptedData = null;
  var monthlyInterest = '', removedCoupon = '', uncertainSignature = '';
  var dealerFields = dialog.querySelector('#request-dealer-fields'), vehicleInput = dialog.querySelector('#request-vehicle');
  // Mobile keyboards can resize only the visual viewport, leaving 100dvh larger
  // than the usable screen. Fit this open dialog, without changing the page scroll.
  var bookingViewport = window.visualViewport;
  var compactBooking = window.matchMedia('(max-width: 900px), (pointer: coarse)');
  var viewportFrame = 0;
  function clearDialogViewport() {
    dialog.removeAttribute('data-viewport-fit');
    dialog.style.removeProperty('--booking-visible-height');
    dialog.style.removeProperty('--booking-visible-top');
  }
  function fitDialogViewport() {
    viewportFrame = 0;
    if (!dialog.open || !bookingViewport || !compactBooking.matches || Math.abs(bookingViewport.scale - 1) > .05) { clearDialogViewport(); return; }
    if (bookingViewport.height < 80) return;
    dialog.style.setProperty('--booking-visible-height', Math.floor(bookingViewport.height) + 'px');
    dialog.style.setProperty('--booking-visible-top', Math.max(0, Math.floor(bookingViewport.offsetTop)) + 'px');
    dialog.setAttribute('data-viewport-fit', '');
    var active = document.activeElement;
    if (!active || !dialog.contains(active) || !active.matches('input:not([type="hidden"]), select, textarea')) return;
    var field = active.getBoundingClientRect(), bounds = dialog.getBoundingClientRect();
    var top = bounds.top + 16, bottom = bounds.bottom - 16;
    if (field.height > bottom - top || field.top < top) dialog.scrollTop += field.top - top;
    else if (field.bottom > bottom) dialog.scrollTop += field.bottom - bottom;
  }
  function scheduleDialogViewportFit() {
    if (dialog.open && !viewportFrame) viewportFrame = requestAnimationFrame(fitDialogViewport);
  }
  if (bookingViewport) {
    bookingViewport.addEventListener('resize', scheduleDialogViewportFit, {passive:true});
    bookingViewport.addEventListener('scroll', scheduleDialogViewportFit, {passive:true});
    compactBooking.addEventListener('change', scheduleDialogViewportFit);
    dialog.addEventListener('focusin', scheduleDialogViewportFit);
    dialog.addEventListener('close', function () {
      if (viewportFrame) cancelAnimationFrame(viewportFrame);
      viewportFrame = 0; clearDialogViewport();
    });
  }
  if (!steps.length) return;
  form.noValidate = true;
  function fieldValue(name) { var field = form.elements.namedItem(name); return field && typeof field.value === 'string' ? clean(field.value) : ''; }
  function collect() {
    var service = serviceName(serviceSelect.value), notes = fieldValue('notes');
    if (service === 'Monthly passes' && monthlyInterest) notes = 'Monthly plan interest: ' + monthlyInterest + (notes ? '\n' + notes : '');
    return { service: service, engine_addon: !!(engineInput && engineInput.checked && canAddEngine(service)), engine_notice: engineAck && engineAck.checked ? engineAck.value : '', size: sizeSelect ? sizeSelect.value : '0', vehicle: service === 'Dealer / fleet care' ? 'Business fleet' : service === giftName ? 'Gift recipient vehicle' : fieldValue('vehicle'), date: fieldValue('preferred_date'), window: fieldValue('preferred_time'), name: fieldValue('name'), phone: fieldValue('phone'), email: fieldValue('email'), notes: notes, honey: fieldValue('_honey'), coupon: couponInput ? clean(couponInput.value).toUpperCase() : '', ...(service === 'Dealer / fleet care' ? {business_name:fieldValue('business_name'),vehicle_volume:fieldValue('vehicle_volume'),services_needed:fieldValue('services_needed'),schedule:fieldValue('schedule')} : {}) };
  }
  function write(selector, value) { var node = dialog.querySelector(selector); if (node) node.textContent = value; }
  function writeOptional(selector, value) { var node = dialog.querySelector(selector); if (node) { node.textContent = value; node.hidden = !value; } }
  function feedback(message, error) {
    if (!status) return;
    status.setAttribute('role', error ? 'alert' : 'status');
    status.setAttribute('aria-live', error ? 'assertive' : 'polite');
    status.classList.toggle('is-error', !!error);
    status.textContent = message;
  }
  function clearFeedback() {
    if (submissionState === 'pending' || submissionState === 'accepted') return;
    submissionState = 'idle'; feedback('', false);
  }
  function updateEstimate() {
    // Engine cleaning is paired with a base wash; a base that cannot take it drops the pairing.
    if (engineInput && engineInput.checked && serviceSelect.value && !canAddEngine(serviceSelect.value)) engineInput.checked = false;
    var pairing = !!(engineInput && engineInput.checked);
    var emptyBase = pairing && !serviceSelect.value;
    Array.from(serviceSelect.options).forEach(function (option) {
      if (option.hasAttribute('data-base-prompt')) {
        option.hidden = !emptyBase;
        return;
      }
      var show = pairing ? canAddEngine(option.value) : !option.hasAttribute('data-engine-base');
      option.hidden = option.disabled = !show;
    });
    // Without engine cleaning, Express is a drive-in visit rather than a request.
    var base = services[serviceSelect.value];
    if (!pairing && (!serviceSelect.value || (base && base.kind === 'express'))) {
      serviceSelect.value = serviceName('Not sure yet');
    }
    write('#request-service-label', pairing ? 'Wash to pair with engine cleaning' : 'Service');
    var showEngine = emptyBase || canAddEngine(serviceSelect.value);
    if (engineRow) engineRow.hidden = !showEngine;
    if (engineInput && !showEngine) engineInput.checked = false;
    var needsAck = pairing && !emptyBase && showEngine;
    if (engineTerms) engineTerms.hidden = !needsAck;
    if (engineAck) {
      engineAck.disabled = !needsAck; engineAck.required = needsAck;
      if (!needsAck) engineAck.checked = false;
    }
    var dealer = serviceSelect.value === 'Dealer / fleet care';
    if (dealerFields) { dealerFields.hidden = !dealer; dealerFields.disabled = !dealer; Array.from(dealerFields.querySelectorAll('input, textarea, select')).forEach(function (field) { field.disabled = !dealer; }); }
    if (vehicleInput) { var needsVehicle = !dealer && serviceSelect.value !== giftName; vehicleInput.required = needsVehicle; vehicleInput.disabled = !needsVehicle; var vehicleLabel = vehicleInput.closest('label'); if (vehicleLabel) vehicleLabel.hidden = !needsVehicle; }
    var sizeRow = dialog.querySelector('#request-size-row'); if (sizeRow) sizeRow.hidden = dealer || serviceSelect.value === giftName;
    if (sizeSelect) sizeSelect.disabled = dealer || serviceSelect.value === giftName;
    var eligibleCoupons = couponsForService(serviceSelect.value), isMonthly = services[serviceName(serviceSelect.value)].kind === 'monthly';
    if (couponInput) {
      var selectedCoupon = clean(couponInput.value).toUpperCase();
      if (selectedCoupon && !eligibleCoupons.includes(selectedCoupon)) { couponInput.value = ''; removedCoupon = selectedCoupon; }
      Array.from(couponInput.options || []).forEach(function (option) {
        var unavailable = !!option.value && !eligibleCoupons.includes(option.value);
        option.hidden = unavailable; option.disabled = unavailable;
      });
    }
    if (couponRow) couponRow.hidden = !eligibleCoupons.length;
    write('#request-coupon-label', isMonthly ? 'New-member offer' : 'First wash or detail offer');
    write('#request-coupon-help', isMonthly ? 'BUBBLE20 takes ' + catalog.offers.BUBBLE20.percent + '% off your first month. The regular monthly rate applies afterward. Eligibility and activation are confirmed at the spa.' : 'BUBBLE10 takes ' + catalog.offers.BUBBLE10.percent + '% off your first Express, Silver, Gold or Diamond wash, or Full Detail. Excludes hand washes, add-ons and other offers. Eligibility is confirmed at the spa.');
    var quote = getQuote(serviceSelect.value, sizeSelect ? sizeSelect.value : '0', couponInput ? couponInput.value : '', engineInput && engineInput.checked);
    var notes = form.elements.namedItem('notes');
    if (notes) {
      if (!notes.dataset.originalHint) notes.dataset.originalHint = notes.placeholder;
      notes.placeholder = quote.kind === 'specialty' ? 'Existing tint, paint condition, coverage or work you’d like us to review…' : notes.dataset.originalHint;
    }
    write('#request-estimate-price', quote.display); write('#request-estimate-label', quote.qualifier); write('#request-estimate-scope', quote.scope);
    var offerSummary = quote.discount ? quote.coupon + (isMonthly ? ' · ' + catalog.offers.BUBBLE20.percent + '% off your first month' : ' · ' + catalog.offers.BUBBLE10.percent + '% off your first wash or detail') : removedCoupon ? removedCoupon + ' was removed after the service changed. ' + (quote.amount === null ? '' : 'The regular price is shown. ') + (eligibleCoupons.length ? 'Select an eligible offer above if you qualify.' : '') : '';
    writeOptional('#request-offer-summary', quote.couponError || offerSummary);
    writeOptional('#request-renewal-summary', quote.renewalDisplay);
    var plan = dialog.querySelector('#request-monthly-summary');
    if (plan) { plan.textContent = monthlyInterest; plan.hidden = serviceSelect.value !== 'Monthly passes' || !monthlyInterest; }
    var estimate = dialog.querySelector('#request-estimate');
    if (estimate) { estimate.hidden = emptyBase; estimate.classList.toggle('is-quote', quote.amount === null); }
    if (sizeSelect) Array.from(sizeSelect.options).forEach(function (option) { var size = vehicleSize(option.value); option.textContent = size.label + (quote.kind === 'full' ? size.supplement ? ' · +' + money(size.supplement) : ' · base price' : services[quote.service].category === 'inside-out' ? size.supplement ? ' · rate at signup' : ' · listed rate' : ''); });
    updateReview();
  }
  function updateReview() {
    var data = collect(), quote = getQuote(data.service, data.size, data.coupon, data.engine_addon), validDate = !validatePreferredDate(data.date, chicagoDay());
    write('#booking-review-service', quote.service); write('#booking-review-vehicle', data.service === giftName ? 'Confirmed by the spa' : data.service === 'Dealer / fleet care' ? (data.vehicle_volume || 'Fleet inquiry') : (data.vehicle ? data.vehicle + ' · ' : '') + quote.sizeLabel);
    writeOptional('#booking-review-business', data.business_name || '');
    write('#booking-review-time', [data.date && (validDate ? readableDate(data.date) : 'Choose a valid date'), timeWindow(data.window)].filter(Boolean).join(' · '));
    var qualifier = quote.kind === 'monthly' ? (quote.discount ? 'BUBBLE20 · first-month offer. ' : '') + quote.planTerms + ' ' + (quote.sizeQualification ? quote.sizeQualification + ' ' : '') + 'Activation and payment at the spa.' : quote.discount ? quote.coupon + ' · ' + catalog.offers.BUBBLE10.percent + '% off your first wash or detail · eligibility confirmed at the spa' : quote.kind === 'full' ? 'Non-member estimate · additional care priced separately' : quote.qualifier;
    write('#booking-review-price', quote.display); write('#booking-review-qualifier', quote.breakdown || qualifier);
    writeOptional('#booking-review-renewal', quote.renewalDisplay);
  }
  function updateSubmitButton() {
    if (!nextButton) return;
    var label = nextButton.querySelector('[data-next-label]');
    if (label) label.textContent = submissionState === 'pending' ? 'Sending your request…' : currentStep === steps.length - 1 ? (owns(specialtyQuotes,serviceSelect.value) ? 'Send quote request' : 'Send booking request') : 'Continue';
  }
  function showStep(index, focus) {
    refreshTimeOptions();
    currentStep = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, i) { step.hidden = i !== currentStep; });
    if (progress) progress.hidden = false;
    if (actions) actions.hidden = false;
    if (successPanel) successPanel.hidden = true;
    if (status) status.hidden = false;
    progressItems.forEach(function (item, i) { item.classList.toggle('is-current', i === currentStep); item.classList.toggle('is-complete', i < currentStep); if (i === currentStep) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current'); });
    if (backButton) backButton.hidden = currentStep === 0;
    if (finalHelp) finalHelp.hidden = currentStep !== steps.length - 1;
    updateSubmitButton(); updateReview();
    if (focus && dialog.open) { var heading = steps[currentStep].querySelector('[data-step-heading]'); if (heading) heading.focus({ preventScroll: true }); dialog.scrollTop = 0; }
  }
  function setPending(pending) {
    Array.from(form.querySelectorAll('input, select, textarea, button')).forEach(function (control) { control.disabled = pending; });
    if (!pending) updateEstimate();
    form.setAttribute('aria-busy', String(pending));
    updateSubmitButton();
  }
  function showAccepted(focus) {
    if (!acceptedData) return;
    var quote = getQuote(acceptedData.service, acceptedData.size, acceptedData.coupon, acceptedData.engine_addon);
    steps.forEach(function (step) { step.hidden = true; });
    if (progress) progress.hidden = true;
    if (actions) actions.hidden = true;
    if (finalHelp) finalHelp.hidden = true;
    if (status) status.hidden = true;
    if (successPanel) successPanel.hidden = false;
    write('#booking-success-reference', requestReference);
    write('#booking-success-service', quote.service + ' · ' + quote.display);
    write('#booking-success-vehicle', acceptedData.service === giftName ? 'Confirmed by the spa' : acceptedData.service === 'Dealer / fleet care' ? (acceptedData.vehicle_volume || 'Fleet inquiry') : acceptedData.vehicle + ' · ' + quote.sizeLabel);
    writeOptional('#booking-success-business', acceptedData.business_name || '');
    write('#booking-success-time', [acceptedData.date && readableDate(acceptedData.date), timeWindow(acceptedData.window)].filter(Boolean).join(' · ') + ' (Chicago time)');
    var successOffer = quote.discount ? quote.coupon + ' included in your request: ' + (quote.kind === 'monthly' ? '' + catalog.offers.BUBBLE20.percent + '% off your first membership month.' : '' + catalog.offers.BUBBLE10.percent + '% off your first wash or detail. Staff confirms first-visit eligibility at the spa.') : '';
    if (quote.kind === 'monthly') successOffer += (successOffer ? ' ' : '') + quote.planTerms + ' ' + (quote.sizeQualification ? quote.sizeQualification + ' ' : '') + 'Your membership is not activated yet. Eligibility, activation and payment are confirmed at the spa.';
    writeOptional('#booking-success-offer', [quote.breakdown,successOffer,quote.kind === 'specialty' ? catalog.quoteConfirmation : ''].filter(Boolean).join('. '));
    writeOptional('#booking-success-renewal', quote.renewalDisplay);
    if (focus && dialog.open) { var heading = dialog.querySelector('#booking-success-heading'); if (heading) heading.focus({ preventScroll: true }); dialog.scrollTop = 0; }
  }
  function refreshDateMinimum() {
    if (!dateInput) return;
    dateInput.min = chicagoDay();
    var latest = new Date(dateInput.min + 'T12:00:00Z');
    latest.setUTCFullYear(latest.getUTCFullYear() + 1);
    dateInput.max = latest.toISOString().slice(0, 10);
  }
  function validateStep(index) {
    var step = steps[index]; if (!step) return true;
    refreshDateMinimum();
    var fields = Array.from(step.querySelectorAll('input, select, textarea')).filter(function (field) { return !field.disabled; });
    fields.forEach(function (field) {
      field.setCustomValidity('');
      if (field.required && !clean(field.value)) field.setCustomValidity(field.name === 'vehicle' ? 'Enter your vehicle’s make and model.' : field.name === 'name' ? 'Enter your name.' : field.name === 'phone' ? 'Enter a phone number.' : 'Please complete this field.');
      else if ((field.name === 'name' || field.name === 'vehicle') && field.required && clean(field.value).length < 2) {
        field.setCustomValidity(field.name === 'name' ? 'Enter at least two characters for your name.' : 'Enter your vehicle’s make and model.');
      }
      else if (field === dateInput) field.setCustomValidity(validatePreferredDate(field.value, dateInput.min));
      else if (field === timeSelect && !availableWindows(dateInput.value)[field.value]) {
        refreshTimeOptions();
        field.setCustomValidity('That time window has ended. Choose a remaining window or Flexible.');
      }
      else if (field.name === 'phone') field.setCustomValidity(validatePhone(field.value));
    });
    var invalid = fields.find(function (field) { return !field.checkValidity(); });
    if (!invalid) return true;
    if (currentStep !== index) showStep(index, false);
    invalid.focus(); invalid.reportValidity(); return false;
  }
  function validateAll() { for (var i = 0; i < steps.length; i++) if (!validateStep(i)) return false; return true; }
  function openRequest(trigger) {
    if (typeof dialog.showModal !== 'function') { window.location.href = 'tel:+12243236938'; return; }
    if (submissionState === 'idle') {
      var generic = trigger.hasAttribute('data-request-generic');
      // Engine cleaning starts from an explicit choice of base wash, Express included.
      // If no wash can take it right now, the form opens as a general request.
      var chooseBase = trigger.getAttribute('data-request') === 'Engine Wash' && Object.keys(services).some(canAddEngine);
      var requested = resolveRequestSelection(clean(trigger.getAttribute('data-request')), generic, deliberateSelection);
      serviceSelect.value = chooseBase ? '' : requested;
      if (engineInput) engineInput.checked = chooseBase || !!(generic && deliberateSelection ? deliberateSelection.engine : trigger.hasAttribute('data-engine'));
      if (engineAck) engineAck.checked = false;
      removedCoupon = '';
      var requestedCoupon = generic && deliberateSelection ? deliberateSelection.coupon : clean(trigger.getAttribute('data-coupon')).toUpperCase();
      if (couponInput) {
        if (couponsForService(requested).includes(requestedCoupon)) couponInput.value = requestedCoupon;
        else { couponInput.value = ''; removedCoupon = requestedCoupon; }
      }
      monthlyInterest = requested === 'Monthly passes' ? clean(trigger.getAttribute('data-plan-interest')) : '';
      if (sizeSelect) { var menuSize = document.querySelector('#vehicle-size'); var inheritedSize = generic && deliberateSelection ? deliberateSelection.size : trigger.getAttribute('data-request-size') || (services[requested].kind === 'full' && menuSize ? menuSize.value : sizeSelect.value); sizeSelect.value = owns(sizes, inheritedSize) ? inheritedSize : '0'; }
      if (!generic && serviceSelect.value) rememberSelection(requested, sizeSelect ? sizeSelect.value : '0', requestedCoupon, engineInput && engineInput.checked);
      clearFeedback(); Array.from(form.querySelectorAll('input, select, textarea')).forEach(function (field) { field.setCustomValidity(''); });
      refreshDateMinimum(); updateEstimate(); showStep(0, false);
    }
    opener = trigger;
    if (!dialog.open) { savedOverflow = document.body.style.overflow; dialog.showModal(); document.body.style.overflow = 'hidden'; }
    scheduleDialogViewportFit();
    requestAnimationFrame(function () {
      if (!dialog.open) return;
      if (submissionState === 'accepted') showAccepted(true);
      else if (submissionState === 'pending') { if (status) status.focus({ preventScroll: true }); }
      else showStep(currentStep, true);
    });
  }
  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    var plan = target.closest('[data-monthly-plan]');
    if (plan) rememberSelection(plan.getAttribute('data-monthly-plan'), '0', 'BUBBLE20');
    var trigger = target.closest('[data-request]'); if (!trigger) return;
    event.preventDefault(); openRequest(trigger);
  });
  // Closing never cancels an in-flight send or clears an accepted request.
  dialog.addEventListener('close', function () { document.body.style.overflow = savedOverflow; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; });
  if (backButton) backButton.addEventListener('click', function () { if (submissionState === 'pending' || submissionState === 'accepted') return; clearFeedback(); showStep(currentStep - 1, true); });
  function rememberFormSelection() { rememberSelection(serviceSelect.value, sizeSelect ? sizeSelect.value : '0', couponInput ? couponInput.value : '', engineInput && engineInput.checked); }
  if (engineInput) engineInput.addEventListener('change',function () { clearFeedback(); updateEstimate(); rememberFormSelection(); });
  serviceSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); rememberFormSelection(); });
  if (sizeSelect) sizeSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); rememberFormSelection(); });
  if (couponInput) couponInput.addEventListener('change', function () { removedCoupon = ''; clearFeedback(); updateEstimate(); rememberFormSelection(); });
  form.addEventListener('input', function (event) { if (event.target && typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity(''); clearFeedback(); if (currentStep === steps.length - 1) updateReview(); });
  function updateDateFeedback() {
    refreshTimeOptions();
    var message = validatePreferredDate(dateInput.value, chicagoDay());
    dateInput.setCustomValidity(message);
    dateInput.setAttribute('aria-invalid', String(Boolean(message)));
    var note = document.querySelector('#booking-date-error');
    note.textContent = message;
    note.hidden = !message;
    updateReview();
  }
  function refreshTimeOptions(){
    if (!timeSelect) return;
    var times=availableWindows(dateInput.value), selected=timeSelect.value;
    Array.from(timeSelect.options).forEach(function(option){ option.hidden=option.disabled=!times[option.value]; option.textContent=times[option.value]||windows[option.value]; });
    if(!times[selected])timeSelect.value='flexible';
  }
  refreshTimeOptions();
  if (dateInput) dateInput.addEventListener('change', updateDateFeedback);
  if (timeSelect) timeSelect.addEventListener('change', updateReview);
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submissionState === 'pending' || submissionState === 'accepted') return;
    clearFeedback();
    if (currentStep < steps.length - 1) { if (validateStep(currentStep)) showStep(currentStep + 1, true); return; }
    var data = collect(), signature = JSON.stringify(data);
    // An exact retry can recover the saved reference even if its time window just ended.
    if (signature !== uncertainSignature && !validateAll()) return;
    if (signature !== requestSignature || !requestReference) { requestReference = makeReference(); requestSignature = signature; }
    var payload = buildSubmission(data, requestReference, window.BubbleLaneSource ? window.BubbleLaneSource.get() : null);
    submissionState = 'pending'; setPending(true); feedback('Sending your request securely…', false);
    try {
      var accepted = await sendBooking(payload);
      requestReference = accepted.reference;
      acceptedData = data; submissionState = 'accepted'; setPending(false); showAccepted(true);
      if (window.BubbleLaneEvents) window.BubbleLaneEvents.record('request_success', { service: data.service });
    } catch (error) {
      uncertainSignature = ['timeout','network','invalid-response'].includes(error.code) ? signature : '';
      submissionState = 'error'; setPending(false);
      var message = error.code === 'activation-required' ? 'Online requests are temporarily unavailable. Please call (224) 323-6938 to arrange your visit.' : error.code === 'timeout' || error.code === 'network' || error.code === 'invalid-response' ? 'We couldn’t confirm whether your request arrived. Please call (224) 323-6938 before sending again so we can check for duplicates.' : 'Your request could not be confirmed. Your details are still here. Please try again or call (224) 323-6938.';
      if (error.code === 'window-ended') {
        showStep(1, true); updateDateFeedback();
        message = 'That time window has ended. Choose another preference. Your contact details are saved in this form.';
      }
      if (error.code === 'rate-limited') message = 'Too many requests were sent recently. Please call (224) 323-6938 or try again in an hour.';
      feedback(message + ' Reference: ' + requestReference + '.', true);
      if (dialog.open && status) { status.focus({ preventScroll: true }); status.scrollIntoView({ block: 'nearest', behavior: 'auto' }); }
    }
  });
  if (newRequestButton) newRequestButton.addEventListener('click', function () {
    if (submissionState !== 'accepted') return;
    submissionState = 'idle'; acceptedData = null; requestReference = ''; requestSignature = ''; uncertainSignature = '';
    form.reset(); updateDateFeedback(); monthlyInterest = ''; removedCoupon = ''; setPending(false); clearFeedback(); refreshDateMinimum(); updateEstimate(); showStep(0, true);
  });
  refreshDateMinimum(); updateEstimate(); showStep(0, false);
  // Service pages reuse this form, its service registry, and its offer rules.
  // A deep link preselects the request only; it never submits customer details.
  var requestParams = new URLSearchParams(window.location.search);
  var linkedService = clean(requestParams.get('service'));
  var linkedCeramic = requestParams.get('ceramic') === '1' || ['Ceramic Coating', 'Spray-on Ceramic Finish', 'Tunnel wash + spray-on ceramic finish', 'Hand wash + spray-on ceramic finish'].includes(linkedService);
  var linkedEngine = requestParams.get('engine') === '1' || linkedService === 'Engine Wash';
  var chooseBase = linkedService === 'Engine Wash' && Object.keys(services).some(canAddEngine);
  if (linkedCeramic && window.location.hash === '#request') {
    window.location.replace('/auto-detailing/#hand-wash');
    return;
  }
  var unavailableAddon = linkedEngine && !chooseBase && !canAddEngine(linkedService) ? 'Engine-bay cleaning' : '';
  if (window.location.hash === '#request' && (unavailableAddon || owns(services,linkedService) && !catalog.services[linkedService].enabled)) {
    var unavailable=document.createElement('p');unavailable.setAttribute('role','status');unavailable.textContent=(unavailableAddon || linkedService)+' is currently unavailable. Choose another service below.';
    var menu=document.getElementById('services'); if(menu){menu.prepend(unavailable);menu.scrollIntoView();}
  } else if (window.location.hash === '#request' && !linkedEngine && owns(services, linkedService) && services[linkedService].kind === 'express') {
    window.location.replace('/#visit');
  } else if (window.location.hash === '#request' && (chooseBase || owns(services, linkedService))) {
    var linkedTrigger = document.createElement('button');
    linkedTrigger.setAttribute('data-request', linkedService);
    if (chooseBase || linkedEngine && canAddEngine(linkedService)) linkedTrigger.setAttribute('data-engine','1');
    var linkedCoupon = clean(requestParams.get('coupon')).toUpperCase();
    if (couponsForService(linkedService).includes(linkedCoupon)) linkedTrigger.setAttribute('data-coupon', linkedCoupon);
    requestAnimationFrame(function () {
      openRequest(linkedTrigger);
      opener = document.querySelector('.header-cta');
    });
  }
}());
