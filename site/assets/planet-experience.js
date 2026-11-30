/* A native-scroll car-care story. The timeline is reversible and deterministic;
   the self-hosted WebGL scene and SVG fallback share the same progress state. */
(function () {
'use strict';
const root=document.querySelector('#planet-experience');
const stageHost=document.querySelector('#planet-stage');
const canvas=document.querySelector('#planet-canvas');
if(!root||!stageHost||!canvas)return;
const scriptURL=document.currentScript&&document.currentScript.src||location.href;
const assetURL=name=>new URL(name,scriptURL).href;
const vendorURL=assetURL('vendor/three-r128.min.js');
const wordmarkURL=assetURL('bubble-lane-original-wordmark.webp');
const logoURL=assetURL('bubble-lane-original-sign.webp');
// The same page can be inspected in its lightweight renderer without changing
// anyone's saved preferences: append ?scene=svg. Canonical content is unchanged.
const scenePreference=new URL(window.location&&window.location.href||scriptURL).searchParams.get('scene');
// The SVG has the approved storefront and land geometry. Keep one visual
// throughout the public journey until the WebGL artwork matches it.
const requestedSVG=scenePreference==='svg';
const TAU=Math.PI*2,ANG={arrival:-.75,express:0,full:1.25,detail:2.45,passes:3.55,visit:-.75};
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const p=clamp(n);return p*p*(3-2*p);};
const between=(p,a,b)=>ease((p-a)/(b-a));
const lerp=(a,b,p)=>a+(b-a)*p;
// A short, time-based follow keeps native scrolling direct at any refresh rate.
// Service dwell comes from the timeline, never from delaying the visitor's input.
const FOLLOW_TIME=.13;
const savedCatalog=document.querySelector('#business-catalog');
const business=savedCatalog?JSON.parse(savedCatalog.textContent):null;
function chapterPrice(names,lead) {
  const prices=names.map(name=>business?.services[name]).filter(s=>s?.enabled&&s.price!==null).map(s=>s.price);
  return prices.length?lead+'$'+(Math.min(...prices)/100).toFixed(2):'See available services';
}
const chapters={
  road:{at:.03,heading:'Life gets messy. We clean the inside too.',description:'Staffed vacuums, hand washes and heated detailing bays.',price:chapterPrice(['Silver','Gold','Diamond'],'Inside & Out from '),request:'Not sure yet'},
  wash:{at:.265,heading:'Bring on the bubbles.',description:'Stay in your car. No appointment needed.',price:chapterPrice(['Basic Express','Ultimate Express'],'From '),request:'Basic Express'},
  interior:{at:.53,heading:'We vacuum. You relax.',description:'Cabin care, done by our team.',price:chapterPrice(['Silver','Gold','Diamond'],'From '),request:'Silver'},
  detail:{at:.745,heading:'Care in every corner.',description:'Exterior hand washes and full detailing by appointment.',price:chapterPrice(['Full Detail'],'Full detail from '),request:'Full Detail'},
  finish:{at:.96,heading:'Keep that clean feeling.',description:business?.offers.BUBBLE20.enabled?business.offers.BUBBLE20.percent+'% off your first membership month.':'Explore our monthly passes.',price:chapterPrice(Object.keys(business?.services||{}).filter(n=>n.endsWith(' Monthly')),'Monthly from '),request:'Basic Monthly',coupon:'BUBBLE20'}
};
const stepButtons=Array.from(root.querySelectorAll('[data-journey-step]'));
const action=root.querySelector('#planet-stop-action'),book=root.querySelector('#journey-book');
const washVisit=root.querySelector('#journey-wash-visit');
const fallbackWorld=root.querySelector('#planet-fallback-world');
const fallbackWheels=Array.from(root.querySelectorAll('.journey-wheel')).map(element=>({element,base:element.getAttribute('transform')||''}));
const progressElement=root.querySelector('#journey-progress');
const sticky=root.querySelector('.journey-stage')||stageHost;
const reduceQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen=window.matchMedia('(max-width:760px), (max-height:500px)').matches;
let reduce=reduceQuery.matches,targetProgress=0,visualProgress=0,chosenChapter=null,drive=-1.15,clean=0,elapsed=0;
let renderer=null,THREE,loadStarted=false,inView=false,pageActive=true,frameID=0,last=0,scrollDirty=true,resizeDirty=false;
let renderScene=()=>{},resizeScene=()=>{},restoreScene=()=>{},disposeScene=()=>{};
let sceneSuspended=true,sceneGeneration=0,contextLost=false,restoreQueued=false,restoreAttempts=0;
const MAX_CONTEXT_RESTORES=2,sceneDiagnostics=[];
let seed=17;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function timelineState(progress){
  const p=clamp(progress);
  const phase=p<.15?'road':p<.38?'wash':p<.63?'interior':p<.83?'detail':'finish';
  let angle;
  if(p<.075)angle=lerp(-1.15,ANG.arrival,between(p,0,.075));
  else if(p<.105)angle=ANG.arrival;
  else if(p<.17)angle=lerp(ANG.arrival,-.56,between(p,.105,.17));
  else if(p<.235)angle=lerp(-.56,ANG.express,between(p,.17,.235));
  else if(p<.29)angle=ANG.express;
  else if(p<.38)angle=lerp(ANG.express,.66,between(p,.29,.38));
  else if(p<.46)angle=lerp(.66,ANG.full,between(p,.38,.46));
  else if(p<.59)angle=ANG.full;
  else if(p<.635)angle=lerp(ANG.full,1.53,between(p,.59,.635));
  else if(p<.69)angle=lerp(1.53,ANG.detail,between(p,.635,.69));
  else if(p<.8)angle=ANG.detail;
  else if(p<.845)angle=lerp(ANG.detail,2.78,between(p,.8,.845));
  else angle=lerp(2.78,ANG.passes,between(p,.845,1));
  const foam=between(p,.19,.225)*(1-between(p,.30,.365));
  const cabinOpen=between(p,.445,.47)*(1-between(p,.595,.625));
  const treatment=phase==='wash'&&foam>.02?'wash':p>=.46&&p<.595?'vacuum':p>=.69&&p<.805?'detail':'idle';
  const exteriorDirt=(.55+.45*between(p,.015,.14))*(1-between(p,.22,.325));
  const mudSpray=between(p,0,.02)*(1-between(p,.15,.18));
  const cleanTrail=clamp(between(p,.325,.37)*(1-between(p,.445,.46))+between(p,.59,.62)*(1-between(p,.67,.69))+between(p,.80,.84))*(1-exteriorDirt);
  const stop=p<.075?'road':p<.17?'arrival':p<.335?'tunnel':p<.46?'clean-exit':p<.635?'vacuum':p<.83?'detail':'leaving';
  return {progress:p,phase,stop,angle,exteriorDirt,interiorDirt:1-between(p,.47,.585),foam,cabinOpen,detailShine:between(p,.70,.80),mudSpray,cleanTrail,treatment};
}
let state=timelineState(0);
function animationsAllowed(){return pageActive&&!document.hidden&&!reduce&&inView&&
 !document.body.classList.contains('motion-paused')&&!document.documentElement.classList.contains('motion-paused')&&
 !document.body.classList.contains('page-hidden')&&!document.body.classList.contains('bubble-dialog-open')&&
 !document.body.classList.contains('bubble-save-data')&&!document.querySelector('dialog[open]');}
const painted={transform:'',wheel:'',phase:'',stop:'',worldPhase:'',treatment:'',values:{}};
const activeChapter=()=>chosenChapter||state.phase;
function setText(id,text){const element=root.querySelector(id);if(element&&element.textContent!==text)element.textContent=text;}
function paintState(){
 if(fallbackWorld&&!root.classList.contains('planet-ready')){
   // SVG's y-axis points down, unlike WebGL. The road must move left under
   // the right-facing headlights in both renderers.
   const transform='rotate('+(-drive*180/Math.PI).toFixed(3)+' 400 400)';
   if(transform!==painted.transform){fallbackWorld.setAttribute('transform',transform);painted.transform=transform;}
   const wheel=((drive+1.15)*247/14*180/Math.PI).toFixed(2);
   if(wheel!==painted.wheel){fallbackWheels.forEach(({element,base})=>element.setAttribute('transform',base+' rotate('+wheel+')'));painted.wheel=wheel;}
 }
 if(painted.worldPhase!==state.phase){painted.worldPhase=state.phase;root.dataset.journeyPhase=state.phase;}
 if(painted.stop!==state.stop){painted.stop=state.stop;root.dataset.journeyStop=state.stop;}
 const phase=activeChapter();
 if(painted.phase!==phase){
   painted.phase=phase;const chapter=chapters[phase];
   root.dataset.mode=phase;
   // The service/location line and price shortcut stay fixed while the story changes.
   setText('#showcase-heading',chapter.heading);setText('#planet-stop-description',chapter.description);
   const price = root.querySelector('#planet-stop-price');
   const figure = price?.querySelector('b');
   if (figure) {
     const [label, amount] = chapter.price.split('$');
     price.firstChild.textContent = label;
     figure.textContent = '$' + amount;
   } else {
     setText('#planet-stop-price', chapter.price);
   }
   setText('#journey-step-label',{road:'On the road',wash:'Tunnel wash',interior:'Inside & out',detail:'Hand care',finish:'Fresh again'}[phase]);
   if(washVisit)washVisit.hidden=phase!=='wash';
   if(book){book.hidden=phase==='wash';book.toggleAttribute('data-request-generic',phase==='road');book.dataset.request=chapter.request;if(chapter.coupon)book.dataset.coupon=chapter.coupon;else delete book.dataset.coupon;book.textContent=phase==='road'?'Help me choose':phase==='finish'?'Request this pass':'Request a time';}
   stepButtons.forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.journeyStep===phase));if(button.dataset.journeyStep===phase)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
 }
 if(painted.treatment!==state.treatment){painted.treatment=state.treatment;root.dataset.planetTreatment=state.treatment;root.dataset.planetPhase=state.treatment==='idle'?'idle':'care';root.classList.toggle('planet-fallback-washing',state.treatment==='wash');}
 const values={'--journey-progress':state.progress,'--exterior-dirt':state.exteriorDirt,'--interior-dirt':state.interiorDirt,'--wash-foam':state.foam,'--detail-shine':state.detailShine,'--cabin-open':state.cabinOpen,'--mud-spray':state.mudSpray,'--clean-trail':state.cleanTrail,'--exit-bubbles':state.cleanTrail};
 Object.entries(values).forEach(([key,value])=>{const v=value.toFixed(3);if(painted.values[key]!==v){root.style.setProperty(key,v);painted.values[key]=v;}});
 if(progressElement){const value=String(Math.round(state.progress*100));if(progressElement.getAttribute('aria-valuenow')!==value)progressElement.setAttribute('aria-valuenow',value);}
}
function recordSceneEvent(reason,outcome,error,operation){
 const diagnostic={reason,outcome,operation:operation||null,stage:state.phase,stop:state.stop,
  progress:Number(state.progress.toFixed(4)),mode:root.dataset.sceneRenderer||'svg',
  viewport:{width:window.innerWidth||0,height:window.innerHeight||0,dpr:window.devicePixelRatio||1},
  canvas:{width:stageHost.clientWidth||0,height:stageHost.clientHeight||0},
  restoreAttempt:restoreAttempts,time:new Date().toISOString()};
 if(error)diagnostic.error={name:String(error.name||'Error').slice(0,60),message:String(error.message||error).slice(0,240)};
 sceneDiagnostics.push(diagnostic);if(sceneDiagnostics.length>8)sceneDiagnostics.shift();
 // Local, bounded graphics-only diagnostics. Form/contact data and page
 // URLs or query strings are never included in these records or transmitted.
 root.dataset.sceneReason=reason;root.dataset.sceneDiagnostics=JSON.stringify(sceneDiagnostics);
 if(outcome==='fallback'||outcome==='awaiting-context')console.warn('Bubble Lane scene:',diagnostic);
 return diagnostic;
}
function releaseScene(){
 sceneGeneration++;contextLost=false;restoreQueued=false;sceneSuspended=true;
 try{disposeScene();}catch(_){}disposeScene=()=>{};renderScene=()=>{};resizeScene=()=>{};restoreScene=()=>{};
 if(renderer){try{renderer.dispose();}catch(_){}renderer=null;}
}
function showFallback(){root.classList.remove('planet-ready');root.classList.add('planet-unavailable');root.removeAttribute('aria-busy');root.dataset.sceneRenderer='svg';paintState();}
function failScene(reason,error,operation){
 const canRestore=reason==='context-loss'&&renderer&&restoreAttempts<MAX_CONTEXT_RESTORES;
 sceneSuspended=true;contextLost=Boolean(canRestore);
 root.dataset.sceneState=canRestore?'awaiting-context':'fallback';
 recordSceneEvent(reason,canRestore?'awaiting-context':'fallback',error,operation);
 if(!canRestore)releaseScene();
 showFallback();
}
function draw(dt,delta){paintState();if(sceneSuspended||!inView||!pageActive||document.hidden)return;try{renderScene(dt,delta,elapsed,state);}catch(error){failScene('render-exception',error,'frame');}}
function resizeActiveScene(){if(sceneSuspended)return;try{resizeScene();}catch(error){failScene('render-exception',error,'resize');}}
function restoreContext(){
 if(!contextLost||!renderer||restoreQueued||restoreAttempts>=MAX_CONTEXT_RESTORES)return;
 restoreQueued=true;const generation=sceneGeneration;
 // Three's own restoration handler runs on this event too. Wait until every
 // handler has completed before using the restored context and its caches.
 queueMicrotask(()=>{
  restoreQueued=false;if(generation!==sceneGeneration||!contextLost||!renderer)return;
  contextLost=false;restoreAttempts++;root.dataset.sceneState='restoring';
  try{
   resizeScene(true);restoreScene();renderer.shadowMap.needsUpdate=true;
   renderScene(0,0,elapsed,state); // A real frame must succeed before declaring recovery.
   sceneSuspended=false;root.classList.remove('planet-unavailable');root.classList.add('planet-ready');
   root.dataset.sceneRenderer='webgl';root.dataset.sceneState='ready';root.removeAttribute('aria-busy');
   recordSceneEvent('context-restored','recovered');
  }catch(error){failScene('render-exception',error,'context-restore');}
  syncLoop();
 });
}
function updateState(dt=0,immediate=false){
 const before=drive;
 if(immediate)visualProgress=targetProgress;
 else if(dt>0){
   visualProgress=lerp(visualProgress,targetProgress,1-Math.exp(-dt/FOLLOW_TIME));
   if(Math.abs(targetProgress-visualProgress)<.00002)visualProgress=targetProgress;
 }
 state=timelineState(visualProgress);drive=state.angle;clean=1-state.exteriorDirt;
 if(chosenChapter&&Math.abs(targetProgress-visualProgress)<.002)chosenChapter=null;
 return drive-before;
}
function syncLoop(){
 if(scrollDirty)readScroll();
 if(animationsAllowed()){if(!frameID){last=performance.now();frameID=requestAnimationFrame(frame);}}
 else{if(frameID)cancelAnimationFrame(frameID);frameID=0;const delta=updateState(0,true);draw(0,delta);}
}
function metrics(){const rect=root.getBoundingClientRect();const stickyHeight=sticky.getBoundingClientRect().height||window.innerHeight||1;return{rect,range:Math.max(0,rect.height-stickyHeight)};}
function readScroll(){scrollDirty=false;const m=metrics();if(m.range>1)targetProgress=clamp(-m.rect.top/m.range);if(chosenChapter&&Math.abs(targetProgress-chapters[chosenChapter].at)>.003)chosenChapter=null;}
function onScroll(){scrollDirty=true;if(!frameID){last=performance.now();frameID=requestAnimationFrame(frame);}}
window.addEventListener('scroll',onScroll,{passive:true});
stepButtons.forEach(button=>button.addEventListener('click',event=>{
 const chapter=chapters[button.dataset.journeyStep];if(!chapter)return;event.preventDefault();
 const m=metrics();
 const top=(window.scrollY||document.documentElement.scrollTop||0)+m.rect.top+m.range*chapter.at;
 // A direct choice lands on its own service stop, with text and artwork in
 // agreement. Natural scrolling still follows the continuous eased journey.
 chosenChapter=button.dataset.journeyStep;targetProgress=chapter.at;const delta=updateState(0,true);draw(0,delta);
 const scrollStyle=document.documentElement.style,previousBehavior=scrollStyle.scrollBehavior;
 try{scrollStyle.scrollBehavior='auto';window.scrollTo({top:Math.max(0,top),behavior:'auto'});}
 finally{scrollStyle.scrollBehavior=previousBehavior;}
 syncLoop();
}));
if(action)action.addEventListener('click',event=>{
 const target=document.querySelector('#services');if(!target)return;
 event.preventDefault();target.scrollIntoView({behavior:animationsAllowed()?'smooth':'auto',block:'start'});
 const heading=target.querySelector('h2');if(heading){if(!heading.hasAttribute('tabindex'))heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
});
function frame(now){
 frameID=0;
 if(resizeDirty){resizeDirty=false;resizeActiveScene();}
 if(scrollDirty)readScroll();
 if(!animationsAllowed()){const delta=updateState(0,true);draw(0,delta);return;}
 const following=Math.abs(targetProgress-visualProgress)>.0001;
 const interval=1000/(following?60:30);
 if(now-last<interval-.5){frameID=requestAnimationFrame(frame);return;}
 const dt=Math.min(.25,Math.max(0,(now-last)/1000));last=now;elapsed+=dt;
 const delta=updateState(dt);draw(dt,delta);
 if(animationsAllowed()&&(!sceneSuspended||Math.abs(targetProgress-visualProgress)>.0001))frameID=requestAnimationFrame(frame);
}
function buildScene(){
  const R=5,planetRadius=4.5,roadInner=planetRadius+.06,roadOuter=R+.055,roadFaceZ=.63,heroScale=1.35;
  const laneRadius=(roadInner+roadOuter)/2,C=h=>new THREE.Color(h).convertSRGBToLinear();
  const scene=new THREE.Scene();
  const generation=sceneGeneration,resourceScenes=[scene],renderTargets=[];
  let removePointerListeners=()=>{};
  disposeScene=()=>{
    removePointerListeners();const geometries=new Set(),materials=new Set(),textures=new Set();
    resourceScenes.forEach(resourceScene=>resourceScene.traverse(object=>{if(object.geometry)geometries.add(object.geometry);if(object.material)(Array.isArray(object.material)?object.material:[object.material]).forEach(material=>materials.add(material));}));
    materials.forEach(material=>{Object.values(material).forEach(value=>{if(value&&value.isTexture)textures.add(value);});if(material.uniforms)Object.values(material.uniforms).forEach(uniform=>{if(uniform.value&&uniform.value.isTexture)textures.add(uniform.value);});});
    geometries.forEach(geometry=>geometry.dispose());materials.forEach(material=>material.dispose());textures.forEach(texture=>texture.dispose());renderTargets.forEach(target=>target.dispose());
  };
  const camera=new THREE.PerspectiveCamera(42,1,.1,100);
  const stage=new THREE.Group();scene.add(stage);
  const world=new THREE.Group();world.name='BubbleLaneWorld';stage.add(world);
  const std=(color,opts)=>new THREE.MeshStandardMaterial(Object.assign({color:C(color),roughness:.65,metalness:0},opts||{}));
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const mk=(geometry,material,x,y,z,parent)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=!material.transparent&&!material.isMeshBasicMaterial;m.receiveShadow=!material.transparent;parent.add(m);return m;};
  const vec=new THREE.Vector3(), eu=new THREE.Euler(), dummy=new THREE.Object3D();
  function place(object,a,b,r){vec.set(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));object.position.copy(vec).multiplyScalar(r===undefined?R-.025:r);eu.set(b,0,-a,'ZYX');object.quaternion.setFromEuler(eu);return object;}

  // A cool studio environment keeps the cyan paint reflective without purple lighting.
  const envScene=new THREE.Scene();envScene.background=C('#ccefff');
  resourceScenes.push(envScene);
  const lightPanel=new THREE.Mesh(box(18,.6,6),new THREE.MeshBasicMaterial({color:'#ffffff'}));lightPanel.position.set(-4,13,6);envScene.add(lightPanel);
  const bluePanel=new THREE.Mesh(box(16,14,.6),new THREE.MeshBasicMaterial({color:'#149ef2'}));bluePanel.position.set(0,1,-14);envScene.add(bluePanel);
  const pm=new THREE.PMREMGenerator(renderer);let envTarget;try{envTarget=pm.fromScene(envScene,.12);}finally{pm.dispose();}renderTargets.push(envTarget);const env=envTarget.texture;
  restoreScene=()=>{
    // Render-target pixels do not survive context loss. Rebuild the small
    // studio reflection map; canvas/photo textures and mesh buffers retain
    // their CPU sources and are re-uploaded by Three on the next frame.
    const previous=envTarget,generator=new THREE.PMREMGenerator(renderer);
    try{envTarget=generator.fromScene(envScene,.12);}finally{generator.dispose();}
    renderTargets[renderTargets.indexOf(previous)]=envTarget;
    scene.traverse(object=>{if(object.material)(Array.isArray(object.material)?object.material:[object.material]).forEach(material=>{if(material.envMap===previous.texture){material.envMap=envTarget.texture;material.needsUpdate=true;}});});
    previous.dispose();
  };
  const hemisphere=new THREE.HemisphereLight('#e8fbff','#0c4770',.95);stage.add(hemisphere);
  const sun=new THREE.DirectionalLight('#ffffff',1.05);sun.position.set(-6,12,10);sun.target.position.set(0,0,0);stage.add(sun,sun.target);
  sun.castShadow=!smallScreen;sun.shadow.mapSize.set(512,512);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:32});sun.shadow.bias=-.0006;sun.shadow.normalBias=.025;
  const fill=new THREE.DirectionalLight('#55d9ff',.45);fill.position.set(7,2,3);stage.add(fill);
  renderer.shadowMap.enabled=!smallScreen;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const M={
    blue:std('#0a84ff',{roughness:.35,metalness:.1}),cyan:std('#25c6ff',{roughness:.28,metalness:.12}),
    navy:std('#06102e'),white:std('#f4fbff',{roughness:.35}),silver:std('#c8dce4',{metalness:.55,roughness:.32}),
    lime:std('#e8f5ff',{roughness:.5}),road:std('#183b52',{roughness:.82}),
    glass:std('#a7e8ff',{transparent:true,opacity:.22,depthWrite:false,metalness:.35,roughness:.08,envMap:env}),
    skin:std('#c58c69'),rubber:std('#0b2034',{roughness:.85})
  };
  function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
  function sign(text,bg,fg){return tex(1024,200,(g,w,h)=>{g.fillStyle=bg||'#06102e';g.fillRect(0,0,w,h);g.fillStyle=fg||'#ffffff';g.textAlign='center';g.textBaseline='middle';g.font='italic 800 88px Arial, sans-serif';g.fillText(text,w/2,h/2,w-65);g.fillStyle='#25c6ff';g.fillRect(0,h-12,w,12);});}
  function plane(texture,w,h,x,y,z,parent){return mk(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}),x,y,z,parent);}
  const textureLoader=new THREE.TextureLoader();
  function originalLogo(url){const t=textureLoader.load(url,()=>{if(generation!==sceneGeneration||!renderer)return;if(inView)draw(0,0);},undefined,()=>{if(generation!==sceneGeneration||!renderer)return;failScene('asset-load',new Error('A brand texture could not be loaded.'),'brand-texture');syncLoop();});t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
  const wordmark=originalLogo(wordmarkURL),originalSign=originalLogo(logoURL);
  const brick=tex(512,256,(g,w,h)=>{g.fillStyle='#0877c6';g.fillRect(0,0,w,h);g.strokeStyle='#0662a0';g.lineWidth=3;for(let row=0;row<8;row++){const y=row*32;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();for(let x=(row%2)*32;x<w;x+=64){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+32);g.stroke();}}});
  const brickMat=std('#ffffff',{map:brick,roughness:.83});

  // Bright blue water, natural green islands and no oversized central logo.
  const terrain=tex(1024,512,(g,w,h)=>{
    g.fillStyle='#139de4';g.fillRect(0,0,w,h);
    const island=(x,y,sx,sy,rotation)=>{g.save();g.translate(x,y);g.rotate(rotation);g.scale(sx,sy);g.beginPath();g.moveTo(-1,-.15);g.bezierCurveTo(-1.1,-.8,-.55,-1,.05,-.7);g.bezierCurveTo(.35,-1,1.05,-.55,.8,-.1);g.bezierCurveTo(1.1,.4,.45,.85,.05,.62);g.bezierCurveTo(-.3,1,-.9,.6,-1,-.15);g.fillStyle='#4bb76b';g.fill();g.lineWidth=.055;g.strokeStyle='#82cf82';g.stroke();g.restore();};
    island(135,190,110,90,-.3);island(302,335,77,125,.3);island(565,188,160,98,-.15);island(678,340,85,105,-.4);island(876,275,90,65,.2);island(980,140,70,65,-.2);
  });
  const planet=mk(new THREE.SphereGeometry(planetRadius,smallScreen?48:64,smallScreen?32:48),std('#ffffff',{map:terrain,roughness:.52,metalness:.06,envMap:env,envMapIntensity:.28}),0,0,0,world);
  planet.receiveShadow=true;
  const halo=new THREE.Mesh(new THREE.SphereGeometry(planetRadius*1.025,32,24),new THREE.ShaderMaterial({vertexShader:'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n;varying vec3 v;void main(){float f=pow(1.0-abs(dot(normalize(n),normalize(v))),3.0);gl_FragColor=vec4(.35,.87,1.0,f*.23);}',transparent:true,depthWrite:false}));stage.add(halo);
  const road=mk(new THREE.CylinderGeometry(roadOuter,roadOuter,1.22,128,1,true),Object.assign(M.road.clone(),{side:THREE.DoubleSide}),0,0,0,world);road.name='JourneyRoad';road.rotation.x=Math.PI/2;
  // The original belt was almost edge-on to the camera. A visible front lane
  // preserves its depth while giving the WebGL scene the SVG's readable road.
  const roadFace=mk(new THREE.RingGeometry(roadInner,roadOuter,128),M.road,0,0,roadFaceZ,world);roadFace.name='JourneyRoadFace';
  mk(new THREE.TorusGeometry(roadInner,.022,6,128),M.white,0,0,roadFaceZ+.01,world);
  const curbGeo=new THREE.TorusGeometry(R+.063,.026,6,128);
  [-.62,.62].forEach(z=>mk(curbGeo,M.cyan,0,0,z,world));
  const dashCount=72,dashes=new THREE.InstancedMesh(box(.2,.034,.018),M.white,dashCount);
  for(let i=0;i<dashCount;i++){const a=i/dashCount*TAU;dummy.position.set(Math.sin(a)*laneRadius,Math.cos(a)*laneRadius,roadFaceZ+.02);dummy.rotation.set(0,0,-a);dummy.scale.set(1,1,1);dummy.updateMatrix();dashes.setMatrixAt(i,dummy.matrix);}dashes.name='JourneyRoadMarkings';world.add(dashes);

  // A lower, longer blue coupe with dark glazing and silver multi-spoke wheels.
  function makeCar(paint,glass){
    const g=new THREE.Group(),wheels=[];
    const s=new THREE.Shape();s.moveTo(-1,.14);s.lineTo(.98,.14);s.quadraticCurveTo(1.08,.18,1,.29);s.lineTo(.75,.38);s.lineTo(.25,.405);s.lineTo(-.6,.42);s.lineTo(-.99,.34);s.closePath();
    const geom=new THREE.ExtrudeGeometry(s,{depth:.73,bevelEnabled:true,bevelThickness:.045,bevelSize:.035,bevelSegments:4,curveSegments:12});geom.translate(0,0,-.365);mk(geom,paint,0,0,0,g);
    const cabin=new THREE.Shape();cabin.moveTo(.3,.415);cabin.quadraticCurveTo(.04,.65,-.19,.65);cabin.quadraticCurveTo(-.51,.65,-.73,.42);cabin.closePath();
    const cab=new THREE.ExtrudeGeometry(cabin,{depth:.59,bevelEnabled:true,bevelThickness:.025,bevelSize:.016,bevelSegments:3,curveSegments:14});cab.translate(0,0,-.295);const cabinMesh=mk(cab,glass,0,0,0,g);
    const roof=mk(box(.37,.025,.6),paint,-.2,.655,0,g);
    [-.382,.382].forEach(z=>{mk(box(1.62,.035,.025),M.cyan,0,.17,z,g);mk(box(.025,.19,.02),paint,-.27,.5,z*.8,g);});
    const headlight=new THREE.MeshBasicMaterial({color:'#e9fcff'}),taillight=new THREE.MeshBasicMaterial({color:'#ff3650'});
    [-.27,.27].forEach(z=>{mk(box(.028,.038,.16),headlight,1.019,.27,z,g);mk(box(.028,.042,.17),taillight,-1.018,.28,z,g);});
    const tire=new THREE.CylinderGeometry(.19,.19,.12,24),hub=new THREE.CylinderGeometry(.125,.125,.125,24);
    [[.64,.39],[.64,-.39],[-.66,.39],[-.66,-.39]].forEach(([x,z])=>{const w=new THREE.Group();w.position.set(x,.19,z);mk(tire,M.rubber,0,0,0,w).rotation.x=Math.PI/2;mk(hub,M.silver,0,0,0,w).rotation.x=Math.PI/2;for(let k=0;k<5;k++){const sp=mk(box(.235,.018,.13),M.navy,0,0,0,w);sp.rotation.z=k/5*Math.PI;}g.add(w);wheels.push(w);});
    return{g,wheels,cabinMesh,roof};
  }
  const paint=std('#0a84ff',{roughness:.16,metalness:.42,envMap:env,envMapIntensity:.9});
  const carGlass=std('#04243d',{roughness:.07,metalness:.72,envMap:env,emissive:'#25c6ff',emissiveIntensity:0,transparent:true,opacity:1,depthWrite:false});
  const car=makeCar(paint,carGlass);car.g.name='JourneyCar';car.g.scale.setScalar(heroScale);car.g.position.set(0,R+.07,.03);stage.add(car.g);
  const dirtMat=std('#795235',{transparent:true,opacity:1,roughness:1,depthWrite:false});
  const exteriorMud=new THREE.Group();car.g.add(exteriorMud);
  const mudGeometry=new THREE.SphereGeometry(1,10,8);
  for(let i=0;i<28;i++){const side=i%2?-1:1;const patch=mk(mudGeometry,dirtMat,-.9+rnd()*1.8,.2+rnd()*.17,side*.402,exteriorMud);patch.scale.set(.045+rnd()*.105,.025+rnd()*.045,.01);}
  for(let i=0;i<10;i++){const patch=mk(mudGeometry,dirtMat,.38+rnd()*.5,.425,-.26+rnd()*.52,exteriorMud);patch.scale.set(.04+rnd()*.08,.009,.035+rnd()*.06);}
  const sprayCount=smallScreen?8:12,mudSprayMat=std('#926c48',{transparent:true,opacity:0,roughness:1,depthWrite:false});
  const mudSpray=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),mudSprayMat,sprayCount);mudSpray.frustumCulled=false;stage.add(mudSpray);
  const interior=new THREE.Group();car.g.add(interior);
  const upholstery=std('#12394b',{roughness:.85});mk(box(1.05,.035,.5),upholstery,-.13,.39,0,interior);
  [-.32,.12].forEach(x=>[-.15,.15].forEach(z=>{mk(box(.22,.065,.19),M.navy,x,.44,z,interior);mk(box(.05,.2,.19),M.navy,x-.08,.51,z,interior);}));
  const interiorMudMat=std('#8b633c',{transparent:true,opacity:1,roughness:1,depthWrite:false});
  const interiorMud=new THREE.Group();interior.add(interiorMud);
  const crumbGeometry=new THREE.SphereGeometry(.034,8,6);
  for(let i=0;i<17;i++){const crumb=mk(crumbGeometry,interiorMudMat,-.57+rnd()*.95,.435,-.21+rnd()*.42,interiorMud);crumb.scale.set(1.5,.4,1);}
  for(let i=0;i<5;i++){const patch=mk(mudGeometry,interiorMudMat,-.53+i*.18,.432,i%2?.16:-.16,interiorMud);patch.scale.set(.09,.008,.055);}
  const muddyRoad=new THREE.Group();
  for(let i=0;i<22;i++){const patch=mk(new THREE.SphereGeometry(1,12,8),std(i%2?'#966c44':'#775038',{roughness:1}),0,0,0,muddyRoad);const a=-1.2+i/21*.8,r=laneRadius+(rnd()-.5)*.18;patch.position.set(Math.sin(a)*r,Math.cos(a)*r,roadFaceZ+.033);patch.rotation.z=-a;patch.scale.set(.13+rnd()*.13,.045+rnd()*.045,.009);}
  world.add(muddyRoad);

  // The actual Addison facade: blue brick, silver fascia, real logo and lime prices.
  const shop=new THREE.Group();shop.name='BubbleLaneTunnel';
  const structure=(w,h,d,material,x,y,z)=>{const part=mk(box(w,h,d),material,x,y,z,shop);part.userData.carWashStructure=true;return part;};
  // The car travels along local x. Both ends stay open, and all rigid supports
  // sit outside the road corridor; only the soft brushes touch the bodywork.
  [-1.6,1.6].forEach(x=>[-.78,.78].forEach(z=>structure(.14,1.35,.14,brickMat,x,.66,z)));
  structure(1.25,1.3,1,brickMat,1.05,.64,-1.35);
  structure(1.37,.14,1.14,M.silver,1.05,1.36,-1.35);
  structure(3.5,.15,1.75,M.silver,0,1.42,0);
  structure(3.53,.48,.13,M.silver,0,1.72,.8);
  plane(wordmark,2.32,.405,-.06,1.73,.875,shop);
  const pricePanel=(amount,caption)=>tex(256,256,(g,w,h)=>{g.fillStyle='#c6f21a';g.fillRect(0,0,w,h);g.fillStyle='#06102e';g.textAlign='center';g.font='900 90px Arial';g.fillText(amount,w/2,119,w-15);g.font='800 22px Arial';g.fillText(caption,w/2,184,w-16);});
  // Prices remain in the fixed chapter card for readability.

  structure(.035,1.2,.045,M.silver,1.06,.6,-.82);structure(.035,1.2,.045,M.silver,1.6,.6,-.82);structure(.58,.035,.045,M.silver,1.33,1.2,-.82);
  structure(.52,1.14,.02,M.glass,1.33,.6,-.815);
  structure(.04,.25,.045,M.white,1.13,.63,-.79);
  plane(sign('TUNNEL WASH'),1.4,.2,-.5,1.17,.79,shop);
  const brushTexture=tex(256,128,(g,w,h)=>{for(let x=0;x<w;x+=32){g.fillStyle=x%64?'#25c6ff':'#0a84ff';g.fillRect(x,0,32,h);}});
  const brushes=[],brushMat=std('#ffffff',{map:brushTexture,roughness:.88});
  [[-.93,-.48],[.13,-.48],[-.93,.45],[.13,.45]].forEach(([x,z])=>brushes.push(mk(new THREE.CylinderGeometry(.16,.16,.85,20),brushMat,x,.55,z,shop)));
  const topBrush=mk(new THREE.CylinderGeometry(.145,.145,1.12,20),brushMat,-.4,1.02,0,shop);topBrush.rotation.x=Math.PI/2;brushes.push(topBrush);
  brushes.forEach(brush=>{brush.castShadow=false;});
  place(shop,ANG.express,0,R+.06);world.add(shop);

  // The staffed Inside & Out lane and adjoining hand-care garages.
  const canopy=new THREE.Group();
  mk(box(2.6,.11,1.5),M.road,0,0,0,canopy);
  [[-1.1,-.62],[1.1,-.62],[-1.1,.62],[1.1,.62]].forEach(([x,z])=>mk(box(.055,1.05,.055),M.silver,x,.55,z,canopy));
  mk(box(2.7,.08,1.6),M.cyan,0,1.12,0,canopy);plane(sign('INSIDE & OUT'),2.2,.29,0,1.32,.76,canopy);
  [-.82,.82].forEach(x=>{mk(new THREE.CylinderGeometry(.12,.13,.5,16),M.blue,x,.3,-.42,canopy);mk(new THREE.TorusGeometry(.2,.024,8,22,Math.PI*1.5),M.navy,x,.51,-.31,canopy);});
  place(canopy,ANG.full,-.09,R+.02);world.add(canopy);
  const garage=new THREE.Group();garage.name='DetailGarages';
  mk(box(2.95,.12,1.45),M.silver,0,1.18,0,garage);mk(box(2.8,1.1,.12),brickMat,0,.56,-.61,garage);
  [-1.4,-.46,.46,1.4].forEach(x=>mk(box(.1,1.1,1.3),brickMat,x,.56,0,garage));
  mk(box(2.8,.2,.12),brickMat,0,1.03,.67,garage);plane(sign('HAND WASH & DETAIL'),2.55,.25,0,1.08,.74,garage);
  const garageWorkers=[],garageCloths=[];
  [-.94,0,.94].forEach((x,i)=>{
    mk(box(.81,.035,1.18),M.road,x,.03,.04,garage);
    const mini=makeCar(std(i===1?'#f1f6f8':i===0?'#0a84ff':'#254665',{roughness:.24,metalness:.32,envMap:env}),std('#092a3e',{roughness:.15}));
    mini.g.scale.setScalar(.33);mini.g.rotation.y=Math.PI/2;mini.g.position.set(x,.06,.42);mini.g.traverse(part=>{if(part.isMesh)part.castShadow=false;});garage.add(mini.g);
    const worker=new THREE.Group();worker.position.set(x+.29,.04,.78);garage.add(worker);
    [-.026,.026].forEach(sx=>mk(new THREE.CylinderGeometry(.018,.02,.14,8),M.navy,sx,.07,0,worker));
    mk(new THREE.CylinderGeometry(.044,.055,.16,10),M.blue,0,.2,0,worker);mk(new THREE.SphereGeometry(.046,12,8),M.skin,0,.33,0,worker);
    const arm=mk(box(.17,.026,.03),M.blue,-.07,.23,-.025,worker);arm.castShadow=false;garageWorkers.push(arm);
    const rag=mk(box(.11,.016,.08),M.cyan,x+.12,.27,.52,garage);rag.castShadow=false;garageCloths.push(rag);
  });
  place(garage,ANG.detail,-.25);world.add(garage);
  const pass=new THREE.Group();mk(box(.075,1.3,.08),M.silver,0,.6,0,pass);mk(box(1.92,1.06,.11),M.navy,0,1.34,0,pass);plane(originalSign,1.84,.78,0,1.45,.06,pass);plane(sign('MONTHLY PASSES','#e8f5ff','#0a1330'),1.85,.24,0,.95,.064,pass);place(pass,ANG.passes,-.11);pass.visible=!smallScreen;world.add(pass);
  const office=new THREE.Group();mk(box(1.5,.9,.8),brickMat,-.2,.45,0,office);mk(box(1.65,.12,.95),M.silver,-.2,.94,0,office);plane(wordmark,1.4,.244,-.2,.81,.415,office);mk(box(.44,.57,.03),M.glass,-.28,.35,.415,office);plane(sign('731 ADDISON RD'),1.45,.27,0,1.16,.4,office);
  const pin=new THREE.Group();mk(new THREE.TorusGeometry(.16,.055,10,22),M.lime,0,.24,0,pin);mk(new THREE.ConeGeometry(.09,.22,16),M.lime,0,.015,0,pin).rotation.z=Math.PI;pin.position.set(.95,.9,.15);office.add(pin);place(office,ANG.arrival,-.1);office.name='BubbleLaneAddisonArrival';world.add(office);
  plane(sign('ADDISON, IL'),1.3,.22,-.2,.17,.425,office);

  // Sparse, rounded landscaping instead of a field of sharp polygons and houses.
  const trees=[.62,1.88,3.04,4.05,5.3,5.8];
  trees.forEach((a,i)=>{const g=new THREE.Group();mk(new THREE.CylinderGeometry(.025,.035,.32,8),std('#785735'),0,.14,0,g);const crown=mk(new THREE.SphereGeometry(.17,16,12),std(i%2?'#3c9d50':'#70b959',{roughness:.7}),0,.43,0,g);crown.scale.y=1.35;g.scale.setScalar(1.25);place(g,a,.52,planetRadius+.02);world.add(g);});

  // Staff, a real hose and nozzle, plus particles moving out of the car cabin.
  const work=new THREE.Group();work.scale.setScalar(heroScale);work.position.set(0,R+.075,.05);stage.add(work);
  const vacuum=new THREE.Group();work.add(vacuum);
  mk(new THREE.CylinderGeometry(.15,.17,.49,20),M.blue,-1.23,.28,.76,vacuum);mk(new THREE.SphereGeometry(.155,16,12),M.silver,-1.23,.54,.76,vacuum);
  const hoseCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-1.23,.51,.78),new THREE.Vector3(-1.05,.9,.88),new THREE.Vector3(-.55,.76,.78),new THREE.Vector3(-.26,.58,.48)]);
  mk(new THREE.TubeGeometry(hoseCurve,24,.026,8,false),M.navy,0,0,0,vacuum);
  const nozzle=new THREE.Group();mk(box(.29,.045,.075),M.navy,0,0,0,nozzle);mk(box(.08,.065,.1),M.cyan,-.17,0,0,nozzle);nozzle.position.set(-.12,.56,.43);vacuum.add(nozzle);
  const staff=new THREE.Group();staff.position.set(-.64,0,.86);vacuum.add(staff);
  [-.075,.075].forEach(x=>mk(new THREE.CylinderGeometry(.035,.039,.25,10),M.navy,x,.13,0,staff));
  mk(new THREE.CylinderGeometry(.09,.105,.28,14),M.blue,0,.39,0,staff);mk(new THREE.SphereGeometry(.085,18,12),M.skin,0,.62,0,staff);mk(new THREE.CylinderGeometry(.09,.09,.035,18),M.navy,0,.68,0,staff);
  const arm=mk(new THREE.CylinderGeometry(.028,.028,1,10),M.blue,0,0,0,work);arm.castShadow=false;
  const armStart=new THREE.Vector3(-.59,.49,.84),armEnd=new THREE.Vector3(),armDelta=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const dustN=12,dust=new THREE.InstancedMesh(new THREE.SphereGeometry(.025,8,6),std('#b89162',{roughness:1}),dustN);work.add(dust);
  const wipe=new THREE.Group();work.add(wipe);const cloth=mk(box(.32,.026,.22),M.cyan,.54,.44,.36,wipe);cloth.rotation.x=-.08;
  const wipeHand=mk(new THREE.SphereGeometry(.058,12,10),M.skin,.54,.49,.36,wipe);
  cloth.castShadow=wipeHand.castShadow=false;
  const detailStaff=new THREE.Group();detailStaff.position.set(.96,0,.89);wipe.add(detailStaff);
  [-.075,.075].forEach(x=>mk(new THREE.CylinderGeometry(.035,.039,.25,10),M.navy,x,.13,0,detailStaff));
  mk(new THREE.CylinderGeometry(.09,.105,.28,14),M.blue,0,.39,0,detailStaff);mk(new THREE.SphereGeometry(.085,18,12),M.skin,0,.62,0,detailStaff);mk(new THREE.CylinderGeometry(.09,.09,.035,18),M.navy,0,.68,0,detailStaff);
  const detailArm=mk(new THREE.CylinderGeometry(.029,.029,1,10),M.blue,0,0,0,wipe);detailArm.castShadow=false;
  const detailArmStart=new THREE.Vector3(.92,.49,.86),detailArmDelta=new THREE.Vector3();
  mk(new THREE.CylinderGeometry(.13,.15,.25,16),M.cyan,1.23,.14,.63,wipe);
  const bucketHandle=mk(new THREE.TorusGeometry(.115,.013,6,18,Math.PI),M.silver,1.23,.28,.63,wipe);bucketHandle.rotation.y=Math.PI/2;

  // Blue-white glass stays dominant; a few rims catch soft pink/green light.
  // Instance colors preserve the single draw call and leave wash foam neutral.
  const bubMat=new THREE.ShaderMaterial({uniforms:{uT:{value:0}},vertexShader:'varying vec3 n;varying vec3 v;varying vec3 rimTint;void main(){vec4 p=vec4(position,1.0);vec3 nn=normal;rimTint=vec3(.92,.99,1.0);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;nn=mat3(instanceMatrix)*nn;\n#endif\n#ifdef USE_INSTANCING_COLOR\nrimTint=instanceColor;\n#endif\nvec4 mv=modelViewMatrix*p;n=normalize(normalMatrix*nn);v=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',fragmentShader:'uniform float uT;varying vec3 n;varying vec3 v;varying vec3 rimTint;void main(){vec3 N=normalize(n);vec3 V=normalize(v);float f=1.0-abs(dot(N,V));float rim=pow(f,2.1);vec3 col=mix(vec3(.28,.79,1.0),vec3(.92,.99,1.0),rim);float tint=smoothstep(.68,.99,f)*(.4+.06*sin(uT*.16+N.x*3.+N.y*2.));col=mix(col,rimTint,tint);float shine=pow(max(dot(reflect(-normalize(vec3(-.4,.8,.7)),N),V),0.),42.);gl_FragColor=vec4(col+shine*.8,clamp(rim*.68+.035+shine*.65,0.,.92));}',transparent:true,depthWrite:false});
  const sphere=new THREE.SphereGeometry(1,18,14);
  const count=smallScreen?11:17,bubbles=new THREE.InstancedMesh(sphere,bubMat,count);bubbles.frustumCulled=false;stage.add(bubbles);
  const bubbleRims=[new THREE.Color().setRGB(.92,.99,1),new THREE.Color('#F29ACB'),new THREE.Color('#82DFA1')];
  for(let i=0;i<count;i++)bubbles.setColorAt(i,bubbleRims[i%7===1?1:i%7===4?2:0]);
  bubbles.instanceColor.needsUpdate=true;
  const bubbleState=Array.from({length:count},(_,i)=>({x:(rnd()-.5)*13,y:-3+rnd()*10,z:1+rnd()*2.6,s:.11+rnd()*.22,phase:rnd()*TAU,rate:.1+rnd()*.08}));
  const foamN=smallScreen?20:32,foam=new THREE.InstancedMesh(sphere,bubMat,foamN);foam.frustumCulled=false;stage.add(foam);
  // r128 caches this shared material's instancing-color shader. Every mesh
  // using it needs the same attribute signature, including neutral wash foam.
  for(let i=0;i<foamN;i++)foam.setColorAt(i,bubbleRims[0]);
  foam.instanceColor.needsUpdate=true;
  const foamState=Array.from({length:foamN},()=>({phase:rnd(),x:(rnd()-.5)*1.8,z:(rnd()-.5)*.9,s:.045+rnd()*.07}));
  const trailCount=smallScreen?8:12,cleanTrail=new THREE.InstancedMesh(sphere,bubMat,trailCount);cleanTrail.frustumCulled=false;stage.add(cleanTrail);
  for(let i=0;i<trailCount;i++)cleanTrail.setColorAt(i,bubbleRims[i===2?1:i===6?2:0]);
  cleanTrail.instanceColor.needsUpdate=true;
  const sparkGroup=new THREE.Group();sparkGroup.scale.setScalar(heroScale);sparkGroup.position.set(0,R+.07+.23*heroScale,.03+.37*heroScale);stage.add(sparkGroup);
  const sparkMat=new THREE.MeshBasicMaterial({color:'#e8fcff',transparent:true,opacity:0});
  const pinkSpark=new THREE.MeshBasicMaterial({color:'#F29ACB',transparent:true,opacity:0}),greenSpark=new THREE.MeshBasicMaterial({color:'#82DFA1',transparent:true,opacity:0});
  for(let i=0;i<8;i++){const star=new THREE.Group(),glint=i===2?pinkSpark:i===5?greenSpark:sparkMat;mk(box(.18,.022,.018),glint,0,0,0,star);mk(box(.022,.18,.018),glint,0,0,0,star);star.position.set((rnd()-.5)*2.2,.2+rnd()*.6,rnd()*.5);sparkGroup.add(star);}

  // Fit a sphere enclosing every building in BOTH axes. This is independent of
  // viewport shape and avoids the previous shifted-target / clipped-globe camera.
  const cameraBase=new THREE.Vector3(),cameraDirection=new THREE.Vector3(0,.2,1).normalize(),look=new THREE.Vector3(0,0,0);
  let mx=0,my=0,tx=0,ty=0,layoutWidth=0,layoutHeight=0,layoutRatio=0;
  function layout(force=false){
    const width=Math.max(1,stageHost.clientWidth),height=Math.max(1,stageHost.clientHeight);
    const ratio=Math.min(window.devicePixelRatio||1,width<600?1.25:1.5);
    if(!force&&width===layoutWidth&&height===layoutHeight&&ratio===layoutRatio)return;
    layoutWidth=width;layoutHeight=height;layoutRatio=ratio;
    renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.fov=42;
    const vertical=THREE.MathUtils.degToRad(camera.fov/2),horizontal=Math.atan(Math.tan(vertical)*camera.aspect);
    const radius=7.45, distance=radius/Math.sin(Math.min(vertical,horizontal))*1.045;
    cameraBase.copy(cameraDirection).multiplyScalar(distance);camera.far=Math.max(80,distance+20);camera.position.copy(cameraBase);camera.lookAt(look);camera.updateProjectionMatrix();
  }
  resizeScene=layout;layout();
  const pointerMove=event=>{if(sceneSuspended||event.pointerType!=='mouse'||!animationsAllowed())return;const r=stageHost.getBoundingClientRect();tx=(event.clientX-r.left)/Math.max(1,r.width)-.5;ty=(event.clientY-r.top)/Math.max(1,r.height)-.5;};
  const pointerLeave=()=>{tx=ty=0;};
  stageHost.addEventListener('pointermove',pointerMove,{passive:true});stageHost.addEventListener('pointerleave',pointerLeave,{passive:true});
  removePointerListeners=()=>{stageHost.removeEventListener('pointermove',pointerMove);stageHost.removeEventListener('pointerleave',pointerLeave);};
  const dirty=C('#12619b'),blue=C('#0a84ff');
  // Mesh transforms that never move locally need not be rebuilt each frame.
  // Their parent groups still carry the globe, wheels and floating particles.
  const movingMeshes=new Set([...brushes,...garageWorkers,...garageCloths,arm,cloth,wipeHand,detailArm]);
  scene.traverse(object=>{if(object.isMesh&&!movingMeshes.has(object)){object.updateMatrix();object.matrixAutoUpdate=false;}});
  let brushSpeed=0,lastShadowDrive=NaN,lastShadowRoof=null,lastShadowMode='';
  renderScene=(dt,delta,time,journey)=>{
    const mode=journey.treatment;
    world.rotation.z=drive;
    car.wheels.forEach(w=>{w.rotation.z=-drive*R/(.19*heroScale);});
    paint.color.copy(dirty).lerp(blue,clean);paint.roughness=.45-.29*clean;
    carGlass.emissiveIntensity=mode==='vacuum'?.28+.06*Math.sin(time*1.9):0;
    carGlass.opacity=1-journey.cabinOpen*.88;car.roof.visible=journey.cabinOpen<.25;
    exteriorMud.visible=journey.exteriorDirt>.001;dirtMat.opacity=journey.exteriorDirt;
    interiorMud.visible=journey.interiorDirt>.001;interiorMudMat.opacity=journey.interiorDirt;
    mudSpray.visible=journey.mudSpray>.01;
    mudSprayMat.opacity=journey.mudSpray*.82;
    if(mudSpray.visible){for(let i=0;i<sprayCount;i++){const p=(time*.75+i/sprayCount)%1;dummy.position.set((-.88-p*.9)*heroScale,R+.07+(.06+Math.sin(p*Math.PI)*.31)*heroScale,(.42+Math.sin(i*2.3)*.11)*heroScale);dummy.scale.set(.03*(1-p)*heroScale,.019*(1-p)*heroScale,.025*(1-p)*heroScale);dummy.quaternion.identity();dummy.updateMatrix();mudSpray.setMatrixAt(i,dummy.matrix);}mudSpray.instanceMatrix.needsUpdate=true;}
    garageWorkers.forEach((arm,i)=>{arm.rotation.z=mode==='detail'?Math.sin(time*1.9+i)*.25:0;});
    garageCloths.forEach((rag,i)=>{rag.position.z=.52+(mode==='detail'?Math.sin(time*1.9+i)*.08:0);});
    brushSpeed+=((mode==='wash'?6.4:0)-brushSpeed)*(1-Math.exp(-dt*4));brushes.forEach((b,i)=>{b.rotation.y+=brushSpeed*dt*(i%2?-1:1);});
    vacuum.visible=arm.visible=dust.visible=mode==='vacuum';wipe.visible=mode==='detail';
    if(mode==='vacuum'){
      nozzle.position.x=-.12+Math.sin(time*2.1)*.17;nozzle.position.y=.54+Math.sin(time*1.4)*.03;nozzle.rotation.z=Math.sin(time*2.1)*.08;
      staff.rotation.z=Math.sin(time*1.25)*.02;
      armEnd.copy(nozzle.position);armEnd.z+=.1;armDelta.subVectors(armEnd,armStart);arm.position.copy(armStart).addScaledVector(armDelta,.5);arm.scale.y=armDelta.length();arm.quaternion.setFromUnitVectors(up,armDelta.normalize());
      for(let i=0;i<dustN;i++){const p=(time*.45+i/dustN)%1;dummy.position.set(-.05-p*1.07,.4+Math.sin(p*Math.PI)*.44,.35+p*.4);dummy.scale.setScalar(Math.sin(p*Math.PI)*.9+.1);dummy.quaternion.identity();dummy.updateMatrix();dust.setMatrixAt(i,dummy.matrix);}dust.instanceMatrix.needsUpdate=true;
    }
    if(mode==='detail'){
      cloth.position.x=.47+Math.sin(time*1.9)*.25;cloth.position.z=.31+Math.cos(time*1.9)*.11;wipeHand.position.copy(cloth.position);wipeHand.position.y+=.055;cloth.rotation.y=Math.sin(time*1.4)*.2;
      detailArmDelta.subVectors(wipeHand.position,detailArmStart);detailArm.position.copy(detailArmStart).addScaledVector(detailArmDelta,.5);detailArm.scale.y=detailArmDelta.length();detailArm.quaternion.setFromUnitVectors(up,detailArmDelta.normalize());
    }
    pin.position.y=.9+(reduce?0:Math.sin(time*.85)*.028);
    bubMat.uniforms.uT.value=time*.7;dummy.quaternion.identity();
    bubbleState.forEach((b,i)=>{const y=((b.y+time*b.rate+3)%12)-3;const life=(y+3)/12;const fade=Math.min(1,life*9,(1-life)*9);dummy.position.set(b.x+Math.sin(time*.3+b.phase)*.2,y,b.z);dummy.scale.setScalar(Math.max(.001,b.s*fade));dummy.updateMatrix();bubbles.setMatrixAt(i,dummy.matrix);});bubbles.instanceMatrix.needsUpdate=true;
    foam.visible=mode==='wash';
    if(mode==='wash'){foamState.forEach((b,i)=>{const p=(time*.4+b.phase)%1;dummy.position.set((b.x+Math.sin(time*1.3+i)*.06)*heroScale,R+.07+(.13+p*.9)*heroScale,.03+(b.z+.07)*heroScale);dummy.scale.setScalar(b.s*heroScale*Math.sin(p*Math.PI)*journey.foam);dummy.updateMatrix();foam.setMatrixAt(i,dummy.matrix);});foam.instanceMatrix.needsUpdate=true;}
    cleanTrail.visible=journey.cleanTrail>.01;
    if(cleanTrail.visible){for(let i=0;i<trailCount;i++){const p=(time*.23+i/trailCount)%1;dummy.position.set((-1.03-p*1.08)*heroScale,R+.07+(.2+p*.7+Math.sin(i*2)*.08)*heroScale,(.5+Math.sin(i*1.3)*.12)*heroScale);dummy.scale.setScalar((.07+(i%3)*.025)*heroScale*Math.sin(p*Math.PI)*journey.cleanTrail);dummy.updateMatrix();cleanTrail.setMatrixAt(i,dummy.matrix);}cleanTrail.instanceMatrix.needsUpdate=true;}
    sparkMat.opacity=journey.detailShine*(.42+.12*Math.sin(time*1.2));pinkSpark.opacity=greenSpark.opacity=sparkMat.opacity*.65;sparkGroup.rotation.z=Math.sin(time*.2)*.1;
    mx+=(tx-mx)*(1-Math.exp(-dt*2.6));my+=(ty-my)*(1-Math.exp(-dt*2.6));camera.position.set(cameraBase.x+mx*.3,cameraBase.y+my*.2,cameraBase.z);camera.lookAt(look);
    // The sun is fixed. Reuse its map at service stops instead of re-rendering
    // every building for ambient bubbles and small hand/brush movements.
    if(!Number.isFinite(lastShadowDrive)||Math.abs(drive-lastShadowDrive)>.001||car.roof.visible!==lastShadowRoof||mode!==lastShadowMode){renderer.shadowMap.needsUpdate=true;lastShadowDrive=drive;lastShadowRoof=car.roof.visible;lastShadowMode=mode;}
    renderer.render(scene,camera);
  };
}
function initializeThree(){
 if(!window.THREE){failScene('asset-load',new Error('The 3D engine was not available after loading.'),'engine');syncLoop();return;}THREE=window.THREE;
 root.dataset.sceneState='initializing';sceneGeneration++;
 try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});renderer.outputEncoding=THREE.sRGBEncoding;buildScene();renderScene(0,0,elapsed,state);sceneSuspended=false;root.classList.remove('planet-unavailable');root.classList.add('planet-ready');root.dataset.sceneRenderer='webgl';root.dataset.sceneState='ready';root.removeAttribute('aria-busy');}catch(error){failScene('initialization',error,'initialize');}
 syncLoop();
}
function loadPreferredScene(){
 if(scenePreference==='webgl'&&!reduce&&!window.navigator?.connection?.saveData)loadScene();
 else{root.dataset.sceneState='illustration';root.dataset.sceneRenderer='svg';if(requestedSVG)root.dataset.sceneReason='requested-svg';}
}
function loadScene(){if(loadStarted)return;loadStarted=true;if(requestedSVG){root.dataset.sceneState='illustration';root.dataset.sceneReason='requested-svg';showFallback();return;}root.dataset.sceneState='loading';if(window.THREE){initializeThree();return;}const script=document.createElement('script');script.src=vendorURL;script.async=true;script.onload=initializeThree;script.onerror=()=>{failScene('asset-load',new Error('The 3D engine could not be loaded.'),'engine');syncLoop();};document.head.append(script);}
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();if(!renderer)return;failScene('context-loss',null,restoreAttempts>=MAX_CONTEXT_RESTORES?'recovery-limit':'graphics-context');syncLoop();});
canvas.addEventListener('webglcontextrestored',restoreContext);
if('IntersectionObserver'in window){new IntersectionObserver(entries=>{entries.forEach(entry=>{inView=entry.isIntersecting;root.classList.toggle('motion-region-active',inView);if(inView)loadPreferredScene();syncLoop();});},{rootMargin:'100px 0px',threshold:0}).observe(root);}else{inView=true;root.classList.add('motion-region-active');loadPreferredScene();}
function resize(){resizeDirty=true;onScroll();}
if('ResizeObserver'in window)new ResizeObserver(resize).observe(stageHost);
window.addEventListener('resize',resize,{passive:true});document.addEventListener('visibilitychange',syncLoop);
window.addEventListener('pagehide',()=>{pageActive=false;syncLoop();});window.addEventListener('pageshow',()=>{pageActive=true;onScroll();syncLoop();});
reduceQuery.addEventListener('change',()=>{reduce=reduceQuery.matches;onScroll();syncLoop();});
if('MutationObserver'in window){const observer=new MutationObserver(syncLoop);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});document.querySelectorAll('dialog').forEach(dialog=>observer.observe(dialog,{attributes:true,attributeFilter:['open']}));}
readScroll();updateState(0,true);paintState();
}());
