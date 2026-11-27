(function () {
  'use strict';
  var services = {
    'Basic Express': { price: 999, kind: 'express' }, 'Ultimate Express': { price: 1999, kind: 'express' },
    'Silver': { price: 3499, kind: 'full' }, 'Gold': { price: 4999, kind: 'full' }, 'Diamond': { price: 6999, kind: 'full' },
    'Full Detail': { price: 24999, kind: 'detail' }, 'Hand Wash': { price: null, kind: 'quote' },
    'Monthly passes': { price: null, kind: 'quote' }, 'Dealer / fleet care': { price: null, kind: 'quote' }, 'Not sure yet': { price: null, kind: 'quote' }
  };
  var sizes = { '0': { label: 'Sedan', supplement: 0 }, '499': { label: 'SUV / crossover', supplement: 499 }, '999': { label: '3-row / pickup / van', supplement: 999 } };
  var windows = { flexible: 'Flexible', morning: '10am–12pm', afternoon: '12pm–3pm', late: '3pm–6pm' };
  function owns(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  function clean(value) { return String(value == null ? '' : value).trim(); }
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function serviceName(value) { return owns(services, value) ? value : 'Not sure yet'; }
  function vehicleSize(value) { return owns(sizes, String(value)) ? sizes[String(value)] : sizes['0']; }
  function getQuote(service, size, coupon) {
    var name = serviceName(service), data = services[name], vehicle = vehicleSize(size);
    var regularAmount = data.price === null ? null : data.price + (data.kind === 'full' ? vehicle.supplement : 0);
    var code = clean(coupon).toUpperCase();
    var couponError = code && code !== 'BUBBLE20' ? 'That offer code is not available.' : code && data.kind !== 'full' ? 'BUBBLE20 applies to a first Silver, Gold or Diamond visit.' : '';
    var discount = code === 'BUBBLE20' && !couponError ? Math.round(regularAmount * 20 / 100) : 0;
    var amount = regularAmount === null ? null : regularAmount - discount;
    var display = amount === null ? 'Ask for a quote' : (data.kind === 'detail' ? 'From ' : '') + money(amount);
    var qualifier, summary, scope;
    if (data.kind === 'full') {
      qualifier = vehicle.label + ' · non-member price'; summary = 'Estimated menu total: ' + money(amount) + ' per visit (non-member)';
      scope = 'Maintenance cleaning. Extraction, stains and heavy soil quoted separately.';
    } else if (data.kind === 'express') {
      qualifier = 'Exterior wash · per visit'; summary = 'Menu price: ' + money(amount) + ' per visit';
      scope = 'Exterior service. Inside & out care is a separate package.';
    } else if (data.kind === 'detail') {
      qualifier = 'Starting price · by appointment'; summary = 'Full Detail starting price: from ' + money(amount);
      scope = 'Final price and scope depend on your vehicle and condition.';
    } else {
      qualifier = 'Personalized for your needs'; summary = 'Price: to be quoted by our team';
      scope = name === 'Monthly passes' ? 'Our team will explain the options, prices and plan terms.' : 'Our team confirms the service, scope and price.';
    }
    if (discount) {
      qualifier = vehicle.label + ' · first-visit offer estimate';
      summary = 'First-visit estimate: ' + money(amount) + ' with BUBBLE20. Regular ' + money(regularAmount) + '; save ' + money(discount) + '.';
      scope = 'First-visit eligibility confirmed at the spa. Add-ons and extra care are separate.';
    }
    return { service: name, kind: data.kind, amount: amount, regularAmount: regularAmount, discount: discount, coupon: discount ? code : '', couponError: couponError, display: display, qualifier: qualifier, summary: summary, scope: scope, sizeLabel: vehicle.label, supplement: data.kind === 'full' ? vehicle.supplement : 0 };
  }
  function chicagoDay(now) {
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now || new Date()), values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + '-' + values.month + '-' + values.day;
  }
  function validatePreferredDate(value, today) {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Choose a valid date.';
    var parts = value.split('-').map(Number), day = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (day.getUTCFullYear() !== parts[0] || day.getUTCMonth() !== parts[1] - 1 || day.getUTCDate() !== parts[2]) return 'Choose a valid date.';
    if (value < (today || chicagoDay())) return 'Choose today or a future date.';
    if (day.getUTCDay() === 2) return 'We’re closed Tuesdays. Choose Monday or Wednesday–Sunday.';
    return '';
  }
  function readableDate(value) {
    if (!value) return 'Flexible';
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value + 'T12:00:00Z'));
  }
  function timeWindow(value) { return owns(windows, value) ? windows[value] : windows.flexible; }
  function validatePhone(value) { return clean(value).replace(/\D/g, '').length >= 7 ? '' : 'Enter a phone number with at least 7 digits.'; }
  function makeReference() {
    var random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return 'BL-' + random.toUpperCase();
  }
  function buildSubmission(data, reference) {
    return {
      request_reference: reference,
      name: clean(data.name), phone: clean(data.phone), email: clean(data.email),
      service: serviceName(data.service), size: String(data.size), vehicle: clean(data.vehicle),
      date: clean(data.date), window: clean(data.window), notes: clean(data.notes), honey: clean(data.honey),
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
      var state = providerState(response.ok, result);
      if (state !== 'accepted') throw submissionError(state);
      return { reference: payload.request_reference };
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
  if (typeof module === 'object' && module.exports) module.exports = { getQuote: getQuote, chicagoDay: chicagoDay, validatePreferredDate: validatePreferredDate, validatePhone: validatePhone, readableDate: readableDate, buildSubmission: buildSubmission, providerState: providerState, sendBooking: sendBooking };
  if (typeof window !== 'undefined') window.BubbleLaneBooking = { getQuote: getQuote };
  if (typeof document === 'undefined') return;
  var dialog = document.querySelector('#request-dialog'), form = document.querySelector('#request-form'), serviceSelect = document.querySelector('#request-service');
  if (!dialog || !form || !serviceSelect) return;
  var sizeSelect = document.querySelector('#request-vehicle-size'), dateInput = document.querySelector('#request-date'), timeSelect = document.querySelector('#request-time');
  var couponInput = document.querySelector('#request-coupon'), couponRow = document.querySelector('#request-coupon-row');
  var steps = Array.from(form.querySelectorAll('[data-booking-step]')), progress = dialog.querySelector('.booking-progress'), progressItems = Array.from(dialog.querySelectorAll('[data-booking-progress]'));
  var backButton = document.querySelector('#booking-back'), nextButton = document.querySelector('#booking-next'), actions = dialog.querySelector('.booking-actions'), finalHelp = document.querySelector('#booking-send-help');
  var status = document.querySelector('#form-status'), successPanel = document.querySelector('#booking-success'), newRequestButton = document.querySelector('#booking-new-request');
  var opener = null, savedOverflow = '', currentStep = 0, submissionState = 'idle', requestReference = '', requestSignature = '', acceptedData = null;
  var monthlyInterest = '', removedCoupon = false;
  if (!steps.length) return;
  form.noValidate = true;
  function fieldValue(name) { var field = form.elements.namedItem(name); return field && typeof field.value === 'string' ? clean(field.value) : ''; }
  function collect() {
    var service = serviceName(serviceSelect.value), notes = fieldValue('notes');
    if (service === 'Monthly passes' && monthlyInterest) notes = 'Monthly plan interest: ' + monthlyInterest + (notes ? '\n' + notes : '');
    return { service: service, size: sizeSelect ? sizeSelect.value : '0', vehicle: fieldValue('vehicle'), date: fieldValue('preferred_date'), window: fieldValue('preferred_time'), name: fieldValue('name'), phone: fieldValue('phone'), email: fieldValue('email'), notes: notes, honey: fieldValue('_honey'), coupon: couponInput && couponInput.checked && services[service].kind === 'full' ? 'BUBBLE20' : '' };
  }
  function write(selector, value) { var node = dialog.querySelector(selector); if (node) node.textContent = value; }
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
    var eligible = services[serviceName(serviceSelect.value)].kind === 'full';
    if (!eligible && couponInput && couponInput.checked) { couponInput.checked = false; removedCoupon = true; }
    if (couponRow) couponRow.hidden = !eligible;
    var quote = getQuote(serviceSelect.value, sizeSelect ? sizeSelect.value : '0', couponInput && couponInput.checked ? 'BUBBLE20' : '');
    write('#request-estimate-price', quote.display); write('#request-estimate-label', quote.qualifier); write('#request-estimate-scope', quote.scope);
    var offer = dialog.querySelector('#request-offer-summary');
    if (offer) { offer.textContent = quote.discount ? 'BUBBLE20 · regular ' + money(quote.regularAmount) + ' · save ' + money(quote.discount) : removedCoupon && !eligible ? 'BUBBLE20 does not apply to this service. The regular estimate is shown.' : ''; offer.hidden = !offer.textContent; }
    var plan = dialog.querySelector('#request-monthly-summary');
    if (plan) { plan.textContent = monthlyInterest; plan.hidden = serviceSelect.value !== 'Monthly passes' || !monthlyInterest; }
    var estimate = dialog.querySelector('#request-estimate'); if (estimate) estimate.classList.toggle('is-quote', quote.amount === null);
    if (sizeSelect) Array.from(sizeSelect.options).forEach(function (option) { var size = vehicleSize(option.value); option.textContent = size.label + (quote.kind === 'full' ? size.supplement ? ' · +' + money(size.supplement) : ' · base price' : ''); });
    updateReview();
  }
  function updateReview() {
    var data = collect(), quote = getQuote(data.service, data.size, data.coupon), validDate = !validatePreferredDate(data.date, chicagoDay());
    write('#booking-review-service', quote.service); write('#booking-review-vehicle', (data.vehicle ? data.vehicle + ' · ' : '') + quote.sizeLabel);
    write('#booking-review-time', (validDate ? readableDate(data.date) : 'Choose a valid date') + ' · ' + timeWindow(data.window));
    write('#booking-review-price', quote.display); write('#booking-review-qualifier', quote.discount ? 'BUBBLE20 · save ' + money(quote.discount) + ' · eligibility confirmed at check-in' : quote.kind === 'full' ? 'Non-member estimate · extra care quoted separately' : quote.qualifier);
  }
  function updateSubmitButton() {
    if (!nextButton) return;
    var label = nextButton.querySelector('[data-next-label]');
    if (label) label.textContent = submissionState === 'pending' ? 'Sending your request…' : currentStep === steps.length - 1 ? 'Send booking request' : 'Continue';
  }
  function showStep(index, focus) {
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
    form.setAttribute('aria-busy', String(pending));
    updateSubmitButton();
  }
  function showAccepted(focus) {
    if (!acceptedData) return;
    var quote = getQuote(acceptedData.service, acceptedData.size, acceptedData.coupon);
    steps.forEach(function (step) { step.hidden = true; });
    if (progress) progress.hidden = true;
    if (actions) actions.hidden = true;
    if (finalHelp) finalHelp.hidden = true;
    if (status) status.hidden = true;
    if (successPanel) successPanel.hidden = false;
    write('#booking-success-reference', requestReference);
    write('#booking-success-service', quote.service + ' · ' + quote.display);
    write('#booking-success-vehicle', acceptedData.vehicle + ' · ' + quote.sizeLabel);
    write('#booking-success-time', readableDate(acceptedData.date) + ' · ' + timeWindow(acceptedData.window) + ' (Chicago time)');
    var successOffer = dialog.querySelector('#booking-success-offer');
    if (successOffer) { successOffer.textContent = quote.discount ? 'BUBBLE20 included in your request. Save ' + money(quote.discount) + ' from the regular ' + money(quote.regularAmount) + '. Staff confirms first-visit eligibility at check-in.' : ''; successOffer.hidden = !quote.discount; }
    if (focus && dialog.open) { var heading = dialog.querySelector('#booking-success-heading'); if (heading) heading.focus({ preventScroll: true }); dialog.scrollTop = 0; }
  }
  function refreshDateMinimum() { if (dateInput) dateInput.min = chicagoDay(); }
  function validateStep(index) {
    var step = steps[index]; if (!step) return true;
    refreshDateMinimum();
    var fields = Array.from(step.querySelectorAll('input, select, textarea'));
    fields.forEach(function (field) {
      field.setCustomValidity('');
      if (field.required && !clean(field.value)) field.setCustomValidity(field.name === 'vehicle' ? 'Enter your vehicle’s make and model.' : field.name === 'name' ? 'Enter your name.' : field.name === 'phone' ? 'Enter a phone number.' : 'Please complete this field.');
      else if (field === dateInput) field.setCustomValidity(validatePreferredDate(field.value, dateInput.min));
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
      var requested = clean(trigger.getAttribute('data-request'));
      if (!owns(services, requested)) { var currentTitle = document.querySelector('#package-title'); requested = currentTitle && owns(services, currentTitle.textContent.trim()) ? currentTitle.textContent.trim() : 'Not sure yet'; }
      serviceSelect.value = requested;
      if (couponInput && trigger.getAttribute('data-coupon') === 'BUBBLE20') couponInput.checked = true;
      monthlyInterest = requested === 'Monthly passes' ? clean(trigger.getAttribute('data-plan-interest')) : '';
      removedCoupon = false;
      if (services[requested].kind === 'full' && sizeSelect) { var menuSize = document.querySelector('#vehicle-size'); var inheritedSize = trigger.getAttribute('data-request-size') || (menuSize ? menuSize.value : sizeSelect.value); sizeSelect.value = owns(sizes, inheritedSize) ? inheritedSize : '0'; }
      clearFeedback(); Array.from(form.querySelectorAll('input, select, textarea')).forEach(function (field) { field.setCustomValidity(''); });
      refreshDateMinimum(); updateEstimate(); showStep(0, false);
    }
    opener = trigger;
    if (!dialog.open) { savedOverflow = document.body.style.overflow; dialog.showModal(); document.body.style.overflow = 'hidden'; }
    requestAnimationFrame(function () {
      if (!dialog.open) return;
      if (submissionState === 'accepted') showAccepted(true);
      else if (submissionState === 'pending') { if (status) status.focus({ preventScroll: true }); }
      else showStep(currentStep, true);
    });
  }
  document.addEventListener('click', function (event) { var target = event.target; var trigger = target && typeof target.closest === 'function' ? target.closest('[data-request]') : null; if (!trigger) return; event.preventDefault(); openRequest(trigger); });
  // Closing never cancels an in-flight send or clears an accepted request.
  dialog.addEventListener('close', function () { document.body.style.overflow = savedOverflow; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; });
  if (backButton) backButton.addEventListener('click', function () { if (submissionState === 'pending' || submissionState === 'accepted') return; clearFeedback(); showStep(currentStep - 1, true); });
  serviceSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); });
  if (sizeSelect) sizeSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); });
  if (couponInput) couponInput.addEventListener('change', function () { removedCoupon = false; clearFeedback(); updateEstimate(); });
  form.addEventListener('input', function (event) { if (event.target && typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity(''); clearFeedback(); if (currentStep === steps.length - 1) updateReview(); });
  if (dateInput) dateInput.addEventListener('change', function () { dateInput.setCustomValidity(validatePreferredDate(dateInput.value, chicagoDay())); updateReview(); });
  if (timeSelect) timeSelect.addEventListener('change', updateReview);
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submissionState === 'pending' || submissionState === 'accepted') return;
    clearFeedback();
    if (currentStep < steps.length - 1) { if (validateStep(currentStep)) showStep(currentStep + 1, true); return; }
    if (!validateAll()) return;
    var data = collect(), signature = JSON.stringify(data);
    if (signature !== requestSignature || !requestReference) { requestReference = makeReference(); requestSignature = signature; }
    var payload = buildSubmission(data, requestReference);
    submissionState = 'pending'; setPending(true); feedback('Sending your request securely…', false);
    try {
      await sendBooking(payload);
      acceptedData = data; submissionState = 'accepted'; setPending(false); showAccepted(true);
    } catch (error) {
      submissionState = 'error'; setPending(false);
      var message = error.code === 'activation-required' ? 'Online requests are temporarily unavailable. Please call (224) 323-6938 to arrange your visit.' : error.code === 'timeout' || error.code === 'network' || error.code === 'invalid-response' ? 'We couldn’t confirm whether your request arrived. Please call (224) 323-6938 before sending again so we can check for duplicates.' : 'Your request could not be confirmed. Your details are still here. Please try again or call (224) 323-6938.';
      feedback(message + ' Reference: ' + requestReference + '.', true);
      if (dialog.open && status) { status.focus({ preventScroll: true }); status.scrollIntoView({ block: 'nearest', behavior: 'auto' }); }
    }
  });
  if (newRequestButton) newRequestButton.addEventListener('click', function () {
    if (submissionState !== 'accepted') return;
    submissionState = 'idle'; acceptedData = null; requestReference = ''; requestSignature = '';
    form.reset(); monthlyInterest = ''; removedCoupon = false; setPending(false); clearFeedback(); refreshDateMinimum(); updateEstimate(); showStep(0, true);
  });
  refreshDateMinimum(); updateEstimate(); showStep(0, false);
}());
