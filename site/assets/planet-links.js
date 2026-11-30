(() => {
  'use strict';
  const svgNS = 'http://www.w3.org/2000/svg';
  // Geometry is local to each building, inside its translated and rotated SVG group.
  const buildings = {
    express:{label:'Wash tunnel · Express Wash', target:'tab-express', width:214,height:122},
    full:{label:'Vacuum lane · Inside & Out', target:'tab-full', width:181,height:124},
    detail:{label:'Detail bays · Full Detail', target:'tab-detail', width:222,height:138},
    visit:{label:'Office · Hours and directions', target:'visit', width:184,height:126},
  };
  function hitDimensions(building,scale) {
    const min = scale > 0 ? Math.ceil(44 / scale) : 0;
    return {width:Math.max(building.width,min),height:Math.max(building.height,min)};
  }
  function svg(tag,attributes={}) {
    const element = document.createElementNS(svgNS,tag);
    for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,String(value));
    return element;
  }
  function init() {
    const hero = document.getElementById('planet-experience');
    const stage = hero?.querySelector('#planet-stage');
    const globe = stage?.querySelector('.journey-fallback');
    if (!globe || globe.dataset.hasBuildingLinks) return;
    const controlRow = hero.querySelector('.journey-controls');
    const targets = [];
    const directory = document.createElement('details');
    directory.className = 'planet-link-directory';
    const summary = document.createElement('summary'); summary.textContent = 'Planet links';
    const nav = document.createElement('nav'); nav.setAttribute('aria-label','Planet buildings');
    directory.append(summary,nav);
    let hover = null, focus = null, press = null;
    function sync() {
      const active = !!(hover || focus || press);
      if ((hero.dataset.planetInteracting === 'true') === active) return;
      hero.dataset.planetInteracting = String(active);
      document.dispatchEvent(new Event('bubblelane:planet-interaction'));
    }
    for (const group of globe.querySelectorAll('[data-planet-link]')) {
      const spec = buildings[group.dataset.planetLink];
      const mount = group.firstElementChild;
      const destination = spec && document.getElementById(spec.target);
      if (!mount || !destination || destination.hidden) continue;
      const href = '#' + spec.target;
      const link = svg('a',{href,'aria-label':spec.label,class:'planet-building-link',tabindex:0});
      const title = svg('title'); title.textContent = spec.label;
      const rect = svg('rect',{rx:12,class:'planet-building-target'});
      const pin = svg('g',{class:'planet-building-pin',transform:'translate(0 -110)','aria-hidden':'true'});
      pin.append(svg('circle',{r:12,fill:'#071d36',stroke:'#e8f5ff','stroke-width':2}),
        svg('path',{d:'m-1 -3 2-2a3 3 0 0 1 4 4L3 1M1 3l-2 2a3 3 0 0 1-4-4l2-2M-2 2l4-4',fill:'none',stroke:'#fff','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));
      link.append(title,rect,pin);
      mount.append(link);
      targets.push({rect,spec});
      const alternative = document.createElement('a');
      alternative.href = href; alternative.textContent = spec.label;
      nav.append(alternative);
      function open(event) {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
        if (spec.target.startsWith('tab-')) destination.click();
        directory.open = false;
        const focusTarget = spec.target === 'visit' ? document.getElementById('visit-heading') : destination;
        if (focusTarget) {
          if (spec.target === 'visit') focusTarget.setAttribute('tabindex','-1');
          focusTarget.focus({preventScroll:true});
        }
        // The native fragment link sets browser history and scrolls to the selected section.
      }
      for (const item of [link,alternative]) item.addEventListener('click',open);
      link.addEventListener('pointerenter',event => { if(event.pointerType !== 'touch'){hover=link;sync();} });
      link.addEventListener('pointerleave',() => {if(hover===link){hover=null;sync();}});
      link.addEventListener('focus',() => {focus=link;sync();});
      link.addEventListener('blur',() => {if(focus===link){focus=null;sync();}});
      link.addEventListener('pointerdown',() => {press=link;sync();});
    }
    if (!targets.length) return;
    function release() {press=null;sync();}
    window.addEventListener('pointerup',release,{passive:true});
    window.addEventListener('pointercancel',release,{passive:true});
    window.addEventListener('blur',() => {press=hover=null;sync();});
    globe.dataset.hasBuildingLinks='true';
    stage.setAttribute('role','group');
    stage.setAttribute('aria-label','Bubble Lane planet. Choose a building for services or directions.');
    globe.removeAttribute('aria-hidden');
    globe.setAttribute('role','group'); globe.setAttribute('aria-label','Interactive illustration');
    controlRow?.append(directory);
    directory.addEventListener('keydown',event=>{
      if (event.key === 'Escape' && directory.open) { directory.open=false;summary.focus(); }
    });
    function sizeTargets() {
      const matrix=globe.getScreenCTM();
      if(!matrix) return;
      const scale=Math.hypot(matrix.a,matrix.b);
      for(const {rect,spec} of targets) {
        const {width,height}=hitDimensions(spec,scale);
        rect.setAttribute('x',String(-width/2));
        rect.setAttribute('y',String(-spec.height/2+10-height/2));
        rect.setAttribute('width',String(width)); rect.setAttribute('height',String(height));
      }
    }
    sizeTargets();
    if ('ResizeObserver' in window) new ResizeObserver(sizeTargets).observe(globe);
    else window.addEventListener('resize',sizeTargets,{passive:true});
  }
  if (typeof document !== 'undefined') init();
  if (typeof module !== 'undefined' && module.exports) module.exports = {buildings,hitDimensions,init};
})();
