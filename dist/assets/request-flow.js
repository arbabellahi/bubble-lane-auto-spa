(function () {
  'use strict';
  var emailAddress = 'info@bubblelaneautospa.com';
  var services = {
    'Basic Express': { price: 999, kind: 'express' }, 'Ultimate Express': { price: 1999, kind: 'express' },
    'Silver': { price: 3499, kind: 'full' }, 'Gold': { price: 4999, kind: 'full' }, 'Diamond': { price: 6999, kind: 'full' },
    'Full Detail': { price: 24999, kind: 'detail' }, 'Hand Wash': { price: null, kind: 'quote' },
    'Monthly passes': { price: null, kind: 'quote' }, 'Dealer / fleet care': { price: null, kind: 'quote' }, 'Not sure yet': { price: null, kind: 'quote' }
  };
  var sizes = { '0': { label: 'Sedan', supplement: 0 }, '499': { label: 'SUV / crossover', supplement: 499 }, '999': { label: '3-row / pickup / van', supplement: 999 } };
  var windows = { flexible: 'Flexible', morning: '9am–12pm', afternoon: '12pm–3pm', late: '3pm–5pm' };
  function owns(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  function clean(value) { return String(value == null ? '' : value).trim(); }
  function money(cents) { return '$' + (cents / 100).toFixed(2); }
  function serviceName(value) { return owns(services, value) ? value : 'Not sure yet'; }
  function vehicleSize(value) { return owns(sizes, String(value)) ? sizes[String(value)] : sizes['0']; }
  function getQuote(service, size) {
    var name = serviceName(service), data = services[name], vehicle = vehicleSize(size);
    var amount = data.price === null ? null : data.price + (data.kind === 'full' ? vehicle.supplement : 0);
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
    return { service: name, kind: data.kind, amount: amount, display: display, qualifier: qualifier, summary: summary, scope: scope, sizeLabel: vehicle.label, supplement: data.kind === 'full' ? vehicle.supplement : 0 };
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
    if (day.getUTCDay() === 0) return 'We’re closed Sundays. Choose Monday–Saturday.';
    return '';
  }
  function readableDate(value) {
    if (!value) return 'Flexible';
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value + 'T12:00:00Z'));
  }
  function buildRequest(data) {
    var quote = getQuote(data.service, data.size), time = owns(windows, data.window) ? windows[data.window] : windows.flexible;
    var lines = ['Hello Bubble Lane Auto Spa,', '', 'I would like to arrange a visit. Please confirm a time and final quote.', '', 'Service: ' + quote.service, 'Vehicle: ' + (clean(data.vehicle) || 'To discuss'), 'Vehicle size: ' + quote.sizeLabel, quote.summary];
    if (quote.kind === 'full' && quote.supplement) lines.push('Non-member size supplement included: ' + money(quote.supplement));
    lines.push(quote.scope, '', 'Preferred day: ' + readableDate(clean(data.date)), 'Preferred time window: ' + time + ' (Chicago time)', 'These are preferences, subject to confirmation.', '', 'Name: ' + clean(data.name), 'Phone: ' + clean(data.phone));
    if (clean(data.email)) lines.push('Email: ' + clean(data.email));
    if (clean(data.notes)) lines.push('', 'Vehicle condition / notes:', clean(data.notes));
    lines.push('', 'Thank you!');
    return { subject: quote.service + ' visit request — ' + clean(data.name).replace(/[\r\n]+/g, ' '), body: lines.join('\n') };
  }
  function makeMailto(request) { return 'mailto:' + emailAddress + '?subject=' + encodeURIComponent(request.subject) + '&body=' + encodeURIComponent(request.body); }
  // Pure helpers support local verification without opening or sending an email.
  if (typeof module === 'object' && module.exports) module.exports = { getQuote: getQuote, chicagoDay: chicagoDay, validatePreferredDate: validatePreferredDate, readableDate: readableDate, buildRequest: buildRequest, makeMailto: makeMailto };
  if (typeof document === 'undefined') return;
  var dialog = document.querySelector('#request-dialog'), form = document.querySelector('#request-form'), serviceSelect = document.querySelector('#request-service');
  if (!dialog || !form || !serviceSelect) return;
  var sizeSelect = document.querySelector('#request-vehicle-size'), dateInput = document.querySelector('#request-date'), timeSelect = document.querySelector('#request-time');
  var steps = Array.from(form.querySelectorAll('[data-booking-step]')), progressItems = Array.from(dialog.querySelectorAll('[data-booking-progress]'));
  var backButton = document.querySelector('#booking-back'), nextButton = document.querySelector('#booking-next'), copyButton = document.querySelector('#copy-request'), finalHelp = document.querySelector('#booking-send-help');
  var status = document.querySelector('#form-status'), copyFallback = document.querySelector('#request-copy-fallback'), copyText = document.querySelector('#request-copy-text');
  var opener = null, savedOverflow = '', currentStep = 0, feedbackRevision = 0;
  if (!steps.length) return;
  form.noValidate = true;
  function fieldValue(name) { var field = form.elements.namedItem(name); return field && typeof field.value === 'string' ? clean(field.value) : ''; }
  function collect() { return { service: serviceName(serviceSelect.value), size: sizeSelect ? sizeSelect.value : '0', vehicle: fieldValue('vehicle'), date: fieldValue('preferred_date'), window: fieldValue('preferred_time'), name: fieldValue('name'), phone: fieldValue('phone'), email: fieldValue('email'), notes: fieldValue('notes') }; }
  function write(selector, value) { var node = dialog.querySelector(selector); if (node) node.textContent = value; }
  function clearFeedback() { feedbackRevision++; if (status) status.textContent = ''; if (copyFallback) copyFallback.hidden = true; if (copyText) copyText.value = ''; }
  function updateEstimate() {
    var quote = getQuote(serviceSelect.value, sizeSelect ? sizeSelect.value : '0');
    write('#request-estimate-price', quote.display); write('#request-estimate-label', quote.qualifier); write('#request-estimate-scope', quote.scope);
    var estimate = dialog.querySelector('#request-estimate'); if (estimate) estimate.classList.toggle('is-quote', quote.amount === null);
    if (sizeSelect) Array.from(sizeSelect.options).forEach(function (option) { var size = vehicleSize(option.value); option.textContent = size.label + (quote.kind === 'full' ? size.supplement ? ' · +' + money(size.supplement) : ' · base price' : ''); });
    updateReview();
  }
  function updateReview() {
    var data = collect(), quote = getQuote(data.service, data.size), validDate = !validatePreferredDate(data.date, chicagoDay());
    write('#booking-review-service', quote.service); write('#booking-review-vehicle', (data.vehicle ? data.vehicle + ' · ' : '') + quote.sizeLabel);
    write('#booking-review-time', (validDate ? readableDate(data.date) : 'Choose a valid date') + ' · ' + (owns(windows, data.window) ? windows[data.window] : windows.flexible));
    write('#booking-review-price', quote.display); write('#booking-review-qualifier', quote.kind === 'full' ? 'Non-member estimate · extra care quoted separately' : quote.qualifier);
  }
  function showStep(index, focus) {
    currentStep = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, i) { step.hidden = i !== currentStep; });
    progressItems.forEach(function (item, i) { item.classList.toggle('is-current', i === currentStep); item.classList.toggle('is-complete', i < currentStep); if (i === currentStep) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current'); });
    if (backButton) backButton.hidden = currentStep === 0;
    if (nextButton) { var label = nextButton.querySelector('[data-next-label]'); if (label) label.textContent = currentStep === steps.length - 1 ? 'Open email to send' : 'Continue'; }
    if (copyButton) copyButton.hidden = currentStep !== steps.length - 1;
    if (finalHelp) finalHelp.hidden = currentStep !== steps.length - 1;
    updateReview();
    if (focus && dialog.open) { var heading = steps[currentStep].querySelector('[data-step-heading]'); if (heading) heading.focus({ preventScroll: true }); dialog.scrollTop = 0; }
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
    });
    var invalid = fields.find(function (field) { return !field.checkValidity(); });
    if (!invalid) return true;
    if (currentStep !== index) showStep(index, false);
    invalid.focus(); invalid.reportValidity(); return false;
  }
  function validateAll() { for (var i = 0; i < steps.length; i++) if (!validateStep(i)) return false; return true; }
  function openRequest(trigger) {
    var requested = clean(trigger.getAttribute('data-request'));
    if (!owns(services, requested)) { var currentTitle = document.querySelector('#package-title'); requested = currentTitle && owns(services, currentTitle.textContent.trim()) ? currentTitle.textContent.trim() : 'Not sure yet'; }
    serviceSelect.value = requested;
    if (services[requested].kind === 'full' && sizeSelect) { var menuSize = document.querySelector('#vehicle-size'); var inheritedSize = trigger.getAttribute('data-request-size') || (menuSize ? menuSize.value : sizeSelect.value); sizeSelect.value = owns(sizes, inheritedSize) ? inheritedSize : '0'; }
    clearFeedback(); Array.from(form.querySelectorAll('input, select, textarea')).forEach(function (field) { field.setCustomValidity(''); });
    refreshDateMinimum(); updateEstimate(); showStep(0, false);
    if (typeof dialog.showModal !== 'function') { window.location.href = 'tel:+12243236938'; return; }
    opener = trigger; savedOverflow = document.body.style.overflow; if (!dialog.open) dialog.showModal(); document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { showStep(0, true); });
  }
  document.addEventListener('click', function (event) { var target = event.target; var trigger = target && typeof target.closest === 'function' ? target.closest('[data-request]') : null; if (!trigger) return; event.preventDefault(); openRequest(trigger); });
  // Close/backdrop/Escape handling comes from site.js and the native dialog.
  dialog.addEventListener('close', function () { document.body.style.overflow = savedOverflow; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; });
  if (backButton) backButton.addEventListener('click', function () { clearFeedback(); showStep(currentStep - 1, true); });
  serviceSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); });
  if (sizeSelect) sizeSelect.addEventListener('change', function () { clearFeedback(); updateEstimate(); });
  form.addEventListener('input', function (event) { if (event.target && typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity(''); clearFeedback(); if (currentStep === steps.length - 1) updateReview(); });
  if (dateInput) dateInput.addEventListener('change', function () { dateInput.setCustomValidity(validatePreferredDate(dateInput.value, chicagoDay())); updateReview(); });
  if (timeSelect) timeSelect.addEventListener('change', updateReview);
  form.addEventListener('submit', function (event) {
    event.preventDefault(); clearFeedback();
    if (currentStep < steps.length - 1) { if (validateStep(currentStep)) showStep(currentStep + 1, true); return; }
    if (!validateAll()) return;
    window.location.href = makeMailto(buildRequest(collect()));
    if (status) status.textContent = 'Your email draft is ready. Send it in your email app to request your visit. If the app does not open, use Copy request.';
  });
  function showCopyFallback(text) {
    if (copyText) { copyText.readOnly = true; copyText.value = text; } if (copyFallback) copyFallback.hidden = false;
    if (status) status.textContent = 'Select and copy your draft below, then email it to ' + emailAddress + '. Nothing has been sent.';
    if (copyText) { copyText.focus(); copyText.select(); }
  }
  if (copyButton) copyButton.addEventListener('click', async function () {
    clearFeedback(); if (!validateAll()) return;
    var draft = buildRequest(collect()), text = 'To: ' + emailAddress + '\nSubject: ' + draft.subject + '\n\n' + draft.body, revision = feedbackRevision;
    copyButton.disabled = true;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') { showCopyFallback(text); return; }
      await navigator.clipboard.writeText(text);
      if (status && revision === feedbackRevision) status.textContent = 'Draft copied. Paste it into an email to ' + emailAddress + ' and send it. Nothing is booked yet.';
    } catch (error) { if (revision === feedbackRevision) showCopyFallback(text); }
    finally { copyButton.disabled = false; }
  });
  refreshDateMinimum(); updateEstimate(); showStep(0, false);
}());
