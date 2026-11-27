(function () {
  'use strict';
  var hero = document.querySelector('.planet-experience, .cinematic-hero');
  var orbits = hero && hero.querySelector('.hero-orbits');
  if (!hero) return;

  // Each bubble keeps its scroll-position wrapper. Only its glass surface floats.
  function surface(bubble, index, lift, sway, duration) {
    bubble.style.setProperty('--orb-lift', (lift || 70) + 'px');
    bubble.style.setProperty('--orb-sway', (sway || 28) + 'px');
    bubble.style.setProperty('--orb-duration', (duration || 24) + 's');
    bubble.style.setProperty('--orb-delay', (-4.2 - index * 3.1) + 's');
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
    surface(bubble, index, [76, 58, 64, 86, 66, 50, 72][index], [24, -20, 18, -24, 20, -16, 22][index], [24, 22, 26, 28, 25, 23, 27][index]);
  });
  }
  // The scroll journey has its own floating field, behind the car and copy.
  // Keep the sticky stage untouched: the generic bubble-scene wrapper is not used.
  var journey = hero.querySelector('.journey-stage');
  if (journey) {
    var journeyField = document.createElement('div');
    journeyField.className = 'ambient-bubble-field bubble-field-light journey-bubble-field';
    journeyField.setAttribute('aria-hidden', 'true');
    [[3,58,100,112],[36,25,62,92],[41,81,110,130],[90,24,92,105],[94,65,60,120],[15,84,46,116],[63,12,34,76]].forEach(function (spec,index) {
      var bubble = document.createElement('span');
      bubble.className = 'ambient-bubble';
      if (index === 1 || index === 5) bubble.classList.add('bubble-pink');
      if (index === 3) bubble.classList.add('bubble-green');
      bubble.style.setProperty('--orb-size', spec[2]+'px');
      bubble.style.left = spec[0]+'%'; bubble.style.top = spec[1]+'%';
      surface(bubble,index,spec[3],index%2?-24:24,22+index*1.1);
      journeyField.append(bubble);
    });
    // A few soft glints share the bubbles' motion controls and never cover UI.
    [[24,18,20,'pink'],[69,20,15,'green'],[82,77,19,'pink'],[50,88,14,'green']].forEach(function (spec,index) {
      var sparkle = document.createElement('span');
      sparkle.className = 'journey-sparkle sparkle-' + spec[3] + ' sparkle-' + (index+1);
      sparkle.style.setProperty('--sparkle-x', spec[0]+'%');
      sparkle.style.setProperty('--sparkle-y', spec[1]+'%');
      sparkle.style.setProperty('--sparkle-size', spec[2]+'px');
      sparkle.style.setProperty('--sparkle-duration', (11+index*1.2)+'s');
      sparkle.style.setProperty('--sparkle-delay', (-2.7-index*3.1)+'s');
      journeyField.append(sparkle);
    });
    journey.prepend(journeyField);
  }
  hero.classList.add('motion-region');
  var regions = [hero];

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
