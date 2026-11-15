(function () {
  'use strict';

  var dialog = document.querySelector('#request-dialog');
  var form = document.querySelector('#request-form');
  var serviceSelect = document.querySelector('#request-service');
  if (!dialog || !form || !serviceSelect) return;

  var sizeSelect = document.querySelector('#request-vehicle-size');
  var sizeRow = document.querySelector('#request-size-row');
  var estimate = document.querySelector('#request-estimate');
  var status = document.querySelector('#form-status');
  var copyButton = document.querySelector('#copy-request');
  var copyFallback = document.querySelector('#request-copy-fallback');
  var copyText = document.querySelector('#request-copy-text');
  var opener = null;
  var emailAddress = 'info@bubblelaneautospa.com';

  var services = {
    'Basic Express': { price: 999, kind: 'express' },
    'Ultimate Express': { price: 1999, kind: 'express' },
    'Silver': { price: 3499, kind: 'full' },
    'Gold': { price: 4999, kind: 'full' },
    'Diamond': { price: 6999, kind: 'full' },
    'Full Detail': { price: 24999, kind: 'detail' },
    'Hand Wash': { price: null, kind: 'quote' },
    'Dealer / fleet care': { price: null, kind: 'quote' },
    'Not sure yet': { price: null, kind: 'quote' }
  };
  var sizes = {
    '0': { label: 'Sedan', supplement: 0 },
    '499': { label: 'SUV / crossover', supplement: 499 },
    '999': { label: '3-row / pickup / van', supplement: 999 }
  };

  function knownService(name) {
    return Object.prototype.hasOwnProperty.call(services, name);
  }

  function money(cents) {
    return '$' + (cents / 100).toFixed(2);
  }

  function selectedService() {
    return knownService(serviceSelect.value) ? serviceSelect.value : 'Not sure yet';
  }

  function selectedSize() {
    var key = sizeSelect ? sizeSelect.value : '0';
    return Object.prototype.hasOwnProperty.call(sizes, key) ? sizes[key] : sizes['0'];
  }

  function priceSummary() {
    var data = services[selectedService()];
    if (data.kind === 'full') {
      return 'Estimated menu total: ' + money(data.price + selectedSize().supplement) + ' per visit';
    }
    if (data.kind === 'express') return 'Menu price: ' + money(data.price) + ' per visit';
    if (data.kind === 'detail') return 'Starting menu price: from ' + money(data.price);
    return 'Price: quoted for your vehicle and requested service';
  }

  function scopeSummary() {
    var data = services[selectedService()];
    if (data.kind === 'full') {
      return 'Maintenance cleaning. Extraction, stains and heavy soil are quoted separately.';
    }
    if (data.kind === 'express') return 'Exterior wash service. Interior care is a separate package.';
    return 'Our team confirms scope, final price and availability before work.';
  }

  function clearFeedback() {
    if (status) status.textContent = '';
    if (copyFallback) copyFallback.hidden = true;
    if (copyText) copyText.value = '';
  }

  function updateEstimate() {
    var data = services[selectedService()];
    var hasSize = data.kind === 'full';
    if (sizeRow) sizeRow.hidden = !hasSize;
    if (sizeSelect) sizeSelect.disabled = !hasSize;
    if (!estimate) return;

    var summary = priceSummary() + '.';
    if (hasSize) {
      var size = selectedSize();
      summary += ' ' + size.label + (size.supplement ? '; non-member size supplement included.' : '; sedan base price.');
    }
    estimate.textContent = summary + ' ' + scopeSummary();
  }

  function openRequest(trigger) {
    var requested = (trigger.getAttribute('data-request') || '').trim();
    var menuTitle = document.querySelector('#package-title');
    if (!knownService(requested)) {
      var menuService = menuTitle ? menuTitle.textContent.trim() : '';
      requested = knownService(menuService) ? menuService : 'Not sure yet';
    }
    serviceSelect.value = requested;

    // A chosen vehicle class belongs to this request, while personal details stay editable.
    // Only full-service requests inherit a size supplement from the menu.
    if (services[requested].kind === 'full' && sizeSelect) {
      var menuSize = document.querySelector('#vehicle-size');
      var sizeValue = menuSize ? menuSize.value : sizeSelect.value;
      sizeSelect.value = Object.prototype.hasOwnProperty.call(sizes, sizeValue) ? sizeValue : '0';
    }
    clearFeedback();
    updateEstimate();
    if (typeof dialog.showModal !== 'function') {
      window.location.href = 'tel:+12243236938';
      return;
    }
    opener = trigger;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    var trigger = target && typeof target.closest === 'function' ? target.closest('[data-request]') : null;
    if (!trigger) return;
    event.preventDefault();
    openRequest(trigger);
  });

  dialog.addEventListener('close', function () {
    document.body.style.overflow = '';
    if (opener && opener.isConnected) opener.focus();
    opener = null;
  });

  serviceSelect.addEventListener('change', function () {
    clearFeedback();
    updateEstimate();
  });
  if (sizeSelect) sizeSelect.addEventListener('change', function () {
    clearFeedback();
    updateEstimate();
  });
  form.addEventListener('input', function (event) {
    if (event.target && typeof event.target.setCustomValidity === 'function') {
      event.target.setCustomValidity('');
    }
    clearFeedback();
  });

  function fieldValue(name) {
    var field = form.elements.namedItem(name);
    return field && typeof field.value === 'string' ? field.value.trim() : '';
  }

  function validateRequest() {
    // Require meaningful contact fields without imposing a country-specific phone format.
    ['name', 'phone'].forEach(function (name) {
      var field = form.elements.namedItem(name);
      if (!field || typeof field.setCustomValidity !== 'function') return;
      field.setCustomValidity(field.required && !fieldValue(name) ? 'Please enter ' + (name === 'name' ? 'your name.' : 'a phone number.') : '');
    });
    return typeof form.reportValidity !== 'function' || form.reportValidity();
  }

  function buildRequest() {
    var service = selectedService();
    var lines = [
      'Hello Bubble Lane Auto Spa,',
      '',
      'I would like to ask about ' + service + '.',
      '',
      'Name: ' + fieldValue('name'),
      'Phone: ' + fieldValue('phone'),
      'Vehicle: ' + (fieldValue('vehicle') || 'To discuss'),
      'Service: ' + service
    ];
    if (services[service].kind === 'full') {
      var size = selectedSize();
      lines.push('Vehicle size: ' + size.label);
      lines.push(size.supplement ? 'Non-member size supplement: ' + money(size.supplement) + ' (included in the estimate)' : 'Sedan base price');
    }
    lines.push(priceSummary());
    lines.push(scopeSummary());
    lines.push('', 'Condition / preferred day / details:', fieldValue('notes') || 'Please contact me to discuss availability.');
    lines.push('', 'Please confirm the quote and availability. Thank you.');
    return {
      subject: service + ' request — ' + fieldValue('name'),
      body: lines.join('\n')
    };
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!validateRequest()) return;
    clearFeedback();
    var request = buildRequest();
    window.location.href = 'mailto:' + emailAddress + '?subject=' + encodeURIComponent(request.subject) + '&body=' + encodeURIComponent(request.body);
    if (status) status.textContent = 'Your email app should open with the request ready. Send it there to contact us. If it does not open, choose Copy request or call (224) 323-6938.';
  });

  function showCopyFallback(text) {
    if (copyText) {
      copyText.readOnly = true;
      copyText.value = text;
    }
    if (copyFallback) copyFallback.hidden = false;
    if (status) status.textContent = copyText && copyFallback ? 'Automatic copying is unavailable. Select and copy the request below, then email it to ' + emailAddress + '. Nothing has been sent.' : 'Automatic copying is unavailable. Prepare an email instead, or call (224) 323-6938.';
    if (copyText && copyFallback) {
      copyText.focus();
      copyText.select();
    }
  }

  if (copyButton) copyButton.addEventListener('click', async function (event) {
    event.preventDefault();
    if (!validateRequest()) return;
    clearFeedback();
    var request = buildRequest();
    var text = 'To: ' + emailAddress + '\nSubject: ' + request.subject + '\n\n' + request.body;
    copyButton.disabled = true;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        showCopyFallback(text);
        return;
      }
      await navigator.clipboard.writeText(text);
      if (status) status.textContent = 'Request copied. Paste it into an email to ' + emailAddress + ' and send it. Nothing has been submitted or booked.';
    } catch (error) {
      showCopyFallback(text);
    } finally {
      copyButton.disabled = false;
    }
  });

  updateEstimate();
}());
