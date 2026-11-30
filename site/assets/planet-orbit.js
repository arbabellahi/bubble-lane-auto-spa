// The illustrated road moves under the wheels while the car circles the globe.
(() => {
  'use strict';
  const hero = document.querySelector('#planet-experience');
  if (!hero) return;
  // The alternate 3D preview is explicitly requested and loaded separately.
  if (new URL(location.href).searchParams.get('scene') === 'webgl') {
    hero.classList.add('webgl-preview');
    const script = document.createElement('script');
    script.src = '/assets/planet-experience.js?v=38';
    document.head.append(script);
    return;
  }

  const world = hero.querySelector('#planet-fallback-world');
  const car = hero.querySelector('#journey-orbit-car');
  const wheels = Array.from(car.querySelectorAll('.journey-wheel'), element => ({
    element, base: element.getAttribute('transform')
  }));
  const controls = Array.from(hero.querySelectorAll('[data-journey-step]'));
  const caption = hero.querySelector('#journey-step-label');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Angles are measured from the original illustrated starting position.
  const stops = [
    { name: 'road', label: 'On the road', start: 0, at: 4 },
    { name: 'wash', label: 'Tunnel wash', start: 46, at: 66 },
    { name: 'interior', label: 'Staffed vacuuming', start: 116, at: 137 },
    { name: 'detail', label: 'Hand detailing', start: 185, at: 206 },
    { name: 'finish', label: 'Freshly detailed', start: 237, at: 263 }
  ];
  const secondsPerCircuit = 34;
  const startAngle = 65.89;
  let angle = 0, boost = 0, smoothedBoost = 0, frame = 0, lastFrame = 0;
  let visible = true, previousStop;
  let lastScroll = window.scrollY, lastScrollTime = performance.now();
  const previousValues = new Map();

  function ramp(position, start, end) {
    const t = Math.max(0, Math.min(1, (position - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }
  function style(name, value) {
    const rounded = value.toFixed(3);
    if (previousValues.get(name) !== rounded) {
      hero.style.setProperty(name, rounded);
      previousValues.set(name, rounded);
    }
  }
  function rotate(element, degrees) {
    element.setAttribute('transform', 'rotate(' + degrees.toFixed(3) + ' 400 400)');
  }
  function paint() {
    const position = angle % 360;
    rotate(world, startAngle - angle * 0.25);
    rotate(car, angle * 0.75);
    const spin = (angle * 247 / 9) % 360;
    for (const wheel of wheels) {
      wheel.element.setAttribute('transform', wheel.base + ' rotate(' + spin.toFixed(2) + ')');
    }
    const stop = stops.findLast(item => position >= item.start);
    if (stop !== previousStop) {
      previousStop = stop;
      hero.dataset.journeyPhase = stop.name;
      caption.textContent = stop.label;
      controls.forEach(button => {
        const active = button.dataset.journeyStep === stop.name;
        button.setAttribute('aria-pressed', String(active));
        if (active) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }
    const treatment = position >= 56 && position <= 77 ? 'wash'
      : position >= 127 && position <= 148 ? 'vacuum'
      : position >= 195 && position <= 217 ? 'detail' : 'idle';
    if (hero.dataset.planetTreatment !== treatment) hero.dataset.planetTreatment = treatment;
    const washed = ramp(position, 59, 77), vacuumed = ramp(position, 130, 148);
    const newDirt = ramp(position, 329, 360);
    style('--exterior-dirt', (1 - washed) * (0.55 + 0.45 * ramp(position, 0, 42)) + 0.55 * newDirt);
    style('--interior-dirt', 1 - vacuumed + newDirt);
    style('--wash-foam', ramp(position, 53, 63) * (1 - ramp(position, 68, 82)));
    style('--cabin-open', ramp(position, 118, 128) * (1 - ramp(position, 148, 158)));
    style('--detail-shine', ramp(position, 196, 216) * (1 - newDirt));
    style('--clean-trail', washed * (1 - newDirt));
    style('--mud-spray', ramp(position, 0, 10) * (1 - ramp(position, 28, 44)));
    style('--journey-progress', position / 360);
  }
  function animate(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    smoothedBoost += (boost - smoothedBoost) * (1 - Math.exp(-dt / 0.14));
    boost *= Math.exp(-dt / 0.55);
    angle += dt * (360 / secondsPerCircuit) * (1 + smoothedBoost);
    paint();
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    const paused = !visible || document.hidden || reduced.matches || hero.dataset.planetInteracting === 'true' ||
      document.body.matches('.motion-paused, .bubble-save-data, .bubble-dialog-open') ||
      document.querySelector('dialog[open]');
    if (paused) {
      cancelAnimationFrame(frame);
      frame = 0;
      boost = smoothedBoost = 0;
    } else if (!frame) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }
  window.addEventListener('scroll', () => {
    const now = performance.now(), y = window.scrollY;
    if (frame) boost = Math.min(0.8, Math.abs(y - lastScroll) / Math.max(16, now - lastScrollTime) * 0.35);
    lastScroll = y;
    lastScrollTime = now;
  }, { passive: true });
  for (const button of controls) {
    button.addEventListener('click', () => {
      const target = stops.find(item => item.name === button.dataset.journeyStep);
      if (target) {
        angle = Math.floor(angle / 360) * 360 + target.at;
        boost = smoothedBoost = 0;
        paint();
      }
    });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(hero);
  }
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('bubblelane:planet-interaction', sync);
  window.addEventListener('pageshow', sync);
  paint();
  sync();
})();
