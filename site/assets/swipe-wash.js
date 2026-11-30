(() => {
  'use strict';
  const width = 960;
  const defaultHeight = 540;
  const brush = 54;
  const cell = 10;
  const threshold = 0.70;

  function parseOutline(source,height = defaultHeight) {
    const pairs = String(source || '').trim().split(/\s+/).map(pair => pair.split(','));
    if (pairs.length < 3 || pairs.some(pair => pair.length !== 2 || pair.some(v => !v ||
        !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1))) return [];
    return pairs.map(([x,y]) => ({x:Number(x) * width, y:Number(y) * height}));
  }

  function inside(x,y,outline) {
    let result = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const a = outline[i], b = outline[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) result = !result;
    }
    return result;
  }

  function makeCoverage(outline,height = defaultHeight) {
    const columns = Math.ceil(width / cell), rows = Math.ceil(height / cell);
    const grid = new Uint8Array(columns * rows);
    let eligible = 0, cleared = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
      if (inside((x+.5)*cell, (y+.5)*cell, outline)) { grid[y*columns+x] = 1; eligible++; }
    }
    function mark(a,b) {
      const dx = b.x-a.x, dy = b.y-a.y, lengthSquared = dx*dx+dy*dy;
      const minX = Math.max(0, Math.floor((Math.min(a.x,b.x)-brush)/cell));
      const maxX = Math.min(columns-1, Math.floor((Math.max(a.x,b.x)+brush)/cell));
      const minY = Math.max(0, Math.floor((Math.min(a.y,b.y)-brush)/cell));
      const maxY = Math.min(rows-1, Math.floor((Math.max(a.y,b.y)+brush)/cell));
      for (let y=minY; y<=maxY; y++) for (let x=minX; x<=maxX; x++) {
        const index = y*columns+x;
        if (grid[index] !== 1) continue;
        const px = (x+.5)*cell-a.x, py = (y+.5)*cell-a.y;
        const fraction = lengthSquared ? Math.max(0,Math.min(1,(px*dx+py*dy)/lengthSquared)) : 0;
        if ((px-fraction*dx)**2 + (py-fraction*dy)**2 <= brush**2) {
          grid[index] = 2;
          cleared++;
        }
      }
      return eligible ? cleared/eligible : 0;
    }
    return {eligible,mark};
  }

  function offerDetails(catalog) {
    const eligible = ['Silver','Gold','Diamond','Full Detail','Ultimate Express','Basic Express'];
    const service = eligible.find(name => catalog?.services?.[name]?.enabled === true);
    const offer = catalog?.offers?.BUBBLE10;
    return service && offer?.enabled === true && Number.isInteger(offer.percent) && offer.percent > 0 && offer.percent <= 100
      ? {service, coupon:'BUBBLE10', message:'First visit? ' + offer.percent + '% off with BUBBLE10'}
      : {service:service || 'Not sure yet', coupon:'', message:'All clean.'};
  }

  async function mount(root) {
    if (!root.dataset.outline || root.dataset.washReady) return;
    const clean = root.querySelector('.swipe-wash__clean');
    const dirty = new Image();
    dirty.src = root.dataset.dirtySrc;
    try { await Promise.all([clean.decode(),dirty.decode()]); } catch { return; }
    // The supplied pair may use different resolutions but must share the same framing.
    const ratio = clean.naturalWidth / clean.naturalHeight;
    if (!Number.isFinite(ratio) || ratio <= 0 || Math.abs(dirty.naturalWidth/dirty.naturalHeight-ratio) > .005) return;
    const height = Math.round(width / ratio);
    const outline = parseOutline(root.dataset.outline,height);
    if (!outline.length) return;
    const coverage = makeCoverage(outline,height);
    if (!coverage.eligible) return;
    root.querySelector('.swipe-wash__frame').style.aspectRatio = clean.naturalWidth+' / '+clean.naturalHeight;
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = width; canvas.height = height;
    ctx.drawImage(dirty,0,0,width,height);
    ctx.beginPath();
    outline.forEach((v,i) => { if (!i) ctx.moveTo(v.x,v.y); else ctx.lineTo(v.x,v.y); });
    ctx.closePath(); ctx.clip();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = brush*2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    const touch = root.querySelector('.swipe-wash__touch');
    touch.style.clipPath = 'polygon('+outline.map(v => v.x/width*100+'% '+v.y/height*100+'%').join(',')+')';
    const skip = root.querySelector('.swipe-wash__skip');
    const request = root.querySelector('.swipe-wash__request');
    const text = root.querySelector('.swipe-wash__message');
    let catalog = null;
    try { catalog = JSON.parse(document.getElementById('business-catalog').textContent); } catch { /* Standard request is still available. */ }
    const offer = offerDetails(catalog);
    request.dataset.request = offer.service;
    if (offer.coupon) request.dataset.coupon = offer.coupon;

    let pointer = null, last = null, finished = false;
    function stop() {
      if (pointer !== null && touch.hasPointerCapture(pointer)) touch.releasePointerCapture(pointer);
      pointer = null; last = null; root.removeAttribute('data-scrubbing');
    }
    function reveal() {
      if (finished) return;
      finished = true; stop();
      const wasFocused = document.activeElement === skip;
      canvas.hidden = true; touch.hidden = true; skip.hidden = true;
      clean.alt = 'Clean blue car in side profile.';
      text.textContent = offer.message; request.hidden = false;
      if (wasFocused) request.focus({preventScroll:true});
    }
    function wipe(event) {
      if (event.pointerId !== pointer || finished) return;
      const bounds = touch.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const point = {x:(event.clientX-bounds.left)/bounds.width*width,y:(event.clientY-bounds.top)/bounds.height*height};
      const a = last || point;
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(point.x,point.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(point.x,point.y,brush,0,Math.PI*2); ctx.fill();
      root.style.setProperty('--wash-x',point.x/width*100+'%');
      root.style.setProperty('--wash-y',point.y/height*100+'%');
      last = point;
      if (coverage.mark(a,point) >= threshold) reveal();
    }
    touch.addEventListener('pointerdown', event => {
      if (finished || pointer !== null || event.button !== 0 || !event.isPrimary) return;
      pointer = event.pointerId; last = null;
      touch.setPointerCapture(pointer); root.setAttribute('data-scrubbing',''); wipe(event);
    });
    touch.addEventListener('pointermove',wipe);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) touch.addEventListener(type,event => {
      if (event.pointerId === pointer) stop();
    });
    skip.addEventListener('click',reveal);
    clean.alt = 'Blue car covered in road dirt, ready to wash.';
    root.dataset.washReady = 'true'; root.hidden = false;
    root.dispatchEvent(new CustomEvent('bubblelane:wash-ready',{bubbles:true}));
  }

  if (typeof document !== 'undefined') document.querySelectorAll('[data-swipe-wash]').forEach(mount);
  if (typeof module !== 'undefined' && module.exports) module.exports = {parseOutline,makeCoverage,offerDetails,mount};
})();
