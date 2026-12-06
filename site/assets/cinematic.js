(function () {
  'use strict';
  var hero = document.querySelector('.cinematic-hero');
  var tour = document.querySelector('#package-tour');
  if (!hero || !tour) return;
  var stage = tour.querySelector('.tour-stage');
  var car = tour.querySelector('.care-visual');
  var header = document.querySelector('.site-header');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var desktop = window.matchMedia('(min-width:1024px) and (min-height:780px)');
  var connection = navigator.connection;
  var slow = Boolean(connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || '')));
  var enabled = false, frame = 0, visible = true;
  var names = ['silver','gold','diamond'];
  var lastTier = '', skipAutoUntilExit = false;
  var statement = document.querySelector('.statement-text');
  var words = [];
  var pill = document.querySelector('#desktop-booking-pill');
  var footer = document.querySelector('.site-footer');
  var dialog = document.querySelector('#request-dialog');
  function clamp(n) { return Math.max(0, Math.min(1,n)); }
  function sceneTop() { return header ? Math.ceil(header.getBoundingClientRect().height) : 104; }
  function motionAllowed() { return !reduced.matches && !document.body.classList.contains('motion-paused') && !document.documentElement.classList.contains('motion-paused'); }
  if (statement) {
    var original = statement.textContent.trim();
    statement.setAttribute('aria-label', original);
    statement.replaceChildren();
    original.split(/\s+/).forEach(function (word, index, list) {
      var span = document.createElement('span'); span.className = 'statement-word'; span.setAttribute('aria-hidden','true'); span.textContent = word; statement.append(span);
      if (index < list.length-1) statement.append(document.createTextNode(' ')); words.push(span);
    });
  }
  function setMode() {
    enabled = desktop.matches && motionAllowed() && !slow;
    hero.classList.toggle('is-cinematic', enabled && !hero.classList.contains('planet-experience'));
    tour.classList.toggle('is-cinematic', enabled);
    tour.style.setProperty('--tour-top', sceneTop()+'px');
    var hint = tour.querySelector('.tour-scroll-hint');
    if (hint) hint.textContent = enabled ? 'Scroll through Silver, Gold & Diamond. Or choose a package above.' : 'Choose a package. Tap an area to explore.';
    if (!enabled) {
      hero.style.removeProperty('--hero-y'); hero.style.removeProperty('--hero-scale'); hero.style.removeProperty('--hero-copy-y'); hero.style.removeProperty('--bubble-y');
      car.style.removeProperty('--car-x'); car.style.removeProperty('--car-y'); car.style.removeProperty('--car-scale'); car.style.removeProperty('--car-angle');
    }
    requestRender();
  }
  function selectTier(key) {
    if (key === lastTier) return;
    lastTier = key;
    if (window.BubbleLanePackages) window.BubbleLanePackages.select(key);
  }
  function render() {
    frame = 0;
    if (!visible || document.hidden) return;
    var height = window.innerHeight, heroBox = hero.getBoundingClientRect(), tourBox = tour.getBoundingClientRect();
    if (enabled) {
      var heroRange = Math.max(1,hero.offsetHeight-height), hp = clamp(-heroBox.top/heroRange);
      hero.style.setProperty('--hero-y', (hp*48).toFixed(2)+'px');
      hero.style.setProperty('--hero-scale', (1+hp*.12).toFixed(4));
      hero.style.setProperty('--hero-copy-y', (-hp*55).toFixed(2)+'px');
      hero.style.setProperty('--bubble-y', (-hp*90).toFixed(2)+'px');
      var top = sceneTop(), range = Math.max(1,tour.offsetHeight-stage.offsetHeight), p = clamp((top-tourBox.top)/range);
      tour.style.setProperty('--tour-progress', String(p));
      car.style.setProperty('--car-x', ((1-p)*58-p*22).toFixed(2)+'px');
      car.style.setProperty('--car-y', (-Math.sin(p*Math.PI)*14).toFixed(2)+'px');
      car.style.setProperty('--car-scale', (1+p*.09).toFixed(4));
      car.style.setProperty('--car-angle', ((1-p)*-7+p*3).toFixed(2)+'deg');
      if (skipAutoUntilExit && tourBox.bottom < height-2) skipAutoUntilExit = false;
      if (!skipAutoUntilExit && tourBox.top <= top+2 && tourBox.bottom >= height-2) selectTier(names[Math.min(2,Math.floor(p*3))]);
    }
    if (statement) {
      var r=statement.getBoundingClientRect(), progress=clamp((height*.88-r.top)/(height*.62+r.height*.3));
      words.forEach(function(word,i){word.style.opacity=motionAllowed()?String(.35+.65*clamp(progress*1.6-i/words.length)):'1';});
    }
    if (pill) {
      var bottomSafe = !footer || footer.getBoundingClientRect().top > height;
      pill.hidden = !desktop.matches || tourBox.bottom > 150 || !bottomSafe || Boolean(dialog && dialog.open);
    }
  }
  function requestRender() { if (!frame && visible && !document.hidden) frame=requestAnimationFrame(render); }
  tour.querySelectorAll('[data-guide-package]').forEach(function(button){
    button.addEventListener('click',function(){
      var index=names.indexOf(button.dataset.guidePackage); if(index<0)return;
      lastTier=button.dataset.guidePackage;
      if (enabled) {
        var rect=tour.getBoundingClientRect(), range=Math.max(1,tour.offsetHeight-stage.offsetHeight);
        window.scrollTo({top:window.scrollY+rect.top-sceneTop()+range*([.12,.5,.88][index]),behavior:'smooth'});
      } else tour.style.setProperty('--tour-progress',String((index+1)/3));
    });
  });
  document.addEventListener('bubblelane:package-selected',function(event){
    var index=names.indexOf(event.detail && event.detail.key);
    lastTier=event.detail && event.detail.key || '';
    if (!enabled && index>=0) tour.style.setProperty('--tour-progress',String((index+1)/3));
  });
  document.addEventListener('bubblelane:package-chosen',function(){ skipAutoUntilExit = true; });
  window.addEventListener('scroll',requestRender,{passive:true});
  window.addEventListener('resize',setMode,{passive:true});
  window.addEventListener('load',requestRender,{once:true});
  document.addEventListener('visibilitychange',requestRender);
  window.addEventListener('pagehide',function(){visible=false;if(frame)cancelAnimationFrame(frame);frame=0;});
  window.addEventListener('pageshow',function(){visible=true;setMode();});
  reduced.addEventListener('change',setMode); desktop.addEventListener('change',setMode);
  if (window.MutationObserver) {
    var motionObserver=new MutationObserver(setMode);
    motionObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
    motionObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    if(dialog)new MutationObserver(requestRender).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  setMode();
}());
