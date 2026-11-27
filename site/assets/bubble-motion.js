(function () {
  'use strict';
  var hero = document.querySelector('.planet-experience, .cinematic-hero');
  var orbits = hero && hero.querySelector('.hero-orbits');
  if (!hero) return;

  // Each bubble keeps its scroll-position wrapper. Only its glass surface floats.
  function surface(bubble, index, lift, sway, duration) {
    bubble.style.setProperty('--orb-lift', (lift || 70) + 'px');
    bubble.style.setProperty('--orb-sway', (sway || 28) + 'px');
    bubble.style.setProperty('--orb-duration', (duration || 14) + 's');
    bubble.style.setProperty('--orb-delay', (-2.3 - index * 2.7) + 's');
    var shell = document.createElement('span');
    shell.className = 'bubble-shell';
    bubble.append(shell);
  }

  if (orbits) {
  ['four', 'five', 'six', 'seven'].forEach(function (name) {
    var bubble = document.createElement('span');
    bubble.className = 'hero-bubble hero-bubble-' + name;
    orbits.append(bubble);
  });
  orbits.querySelectorAll('.hero-bubble').forEach(function (bubble, index) {
    surface(bubble, index, [90, 64, 78, 104, 76, 58, 86][index], [34, -27, 20, -35, 24, -20, 30][index], [14, 11, 13, 16, 12, 10, 15][index]);
  });
  }
  // The scroll journey has its own floating field, behind the car and copy.
  // Keep the sticky stage untouched: the generic bubble-scene wrapper is not used.
  var journey = hero.querySelector('.journey-stage');
  if (journey) {
    var journeyField = document.createElement('div');
    journeyField.className = 'ambient-bubble-field bubble-field-light journey-bubble-field';
    journeyField.setAttribute('aria-hidden', 'true');
    [[3,58,100,140],[36,25,62,110],[41,81,110,170],[90,24,92,125],[94,65,60,150],[15,84,46,145],[63,12,34,90]].forEach(function (spec,index) {
      var bubble = document.createElement('span');
      bubble.className = 'ambient-bubble';
      bubble.style.setProperty('--orb-size', spec[2]+'px');
      bubble.style.left = spec[0]+'%'; bubble.style.top = spec[1]+'%';
      surface(bubble,index,spec[3],index%2?-30:30,9+index*.6);
      journeyField.append(bubble);
    });
    journey.prepend(journeyField);
  }
  hero.classList.add('motion-region');
  var regions = [hero];

  function addField(selector, light, bubbles) {
    var host = document.querySelector(selector);
    if (!host) return;
    host.classList.add('bubble-scene', 'motion-region');
    var field = document.createElement('div');
    field.className = 'ambient-bubble-field' + (light ? ' bubble-field-light' : '');
    field.setAttribute('aria-hidden', 'true');
    bubbles.forEach(function (spec, index) {
      var bubble = document.createElement('span');
      bubble.className = 'ambient-bubble';
      bubble.style.setProperty('--orb-size', spec[2] + 'px');
      bubble.style.left = spec[0] + '%';
      bubble.style.top = spec[1] + '%';
      surface(bubble, index + 2, spec[3], index % 2 ? -25 : 25, 13 + index * 2);
      field.append(bubble);
    });
    host.prepend(field);
    regions.push(host);
  }
  addField('.tour-stage', false, [[1, 62, 84, 68], [92, 22, 74, 84], [52, 10, 34, 50], [97, 80, 116, 72]]);
  addField('.brand-statement', false, [[79, 46, 156, 68], [94, 82, 76, 85], [-2, 84, 104, 64]]);
  addField('#specialty-care', true, [[-2, 30, 96, 82], [94, 45, 144, 100], [74, 12, 50, 62]]);
  document.body.classList.add('bubble-motion');

  // Run decorative animation only where it can actually be seen.
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('motion-region-active', entry.isIntersecting); });
    }, { rootMargin: '60px 0px', threshold: 0 });
    regions.forEach(function (region) { observer.observe(region); });
  } else {
    regions.forEach(function (region) { region.classList.add('motion-region-active'); });
  }
  if (navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || ''))) {
    document.body.classList.add('bubble-save-data');
  }
  var dialogs = Array.from(document.querySelectorAll('dialog'));
  function syncDialogMotion() { document.body.classList.toggle('bubble-dialog-open', dialogs.some(function (dialog) { return dialog.open; })); }
  if ('MutationObserver' in window) {
    var dialogObserver = new MutationObserver(syncDialogMotion);
    dialogs.forEach(function (dialog) { dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] }); });
  }
  syncDialogMotion();
}());
