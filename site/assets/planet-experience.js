/* Bubble Lane's branded service world. Accessible controls and the animated SVG
   stay usable when the optional, self-hosted WebGL renderer is unavailable. */
(function () {
'use strict';
const root = document.querySelector('#planet-experience');
const stageHost = document.querySelector('#planet-stage');
const canvas = document.querySelector('#planet-canvas');
if (!root || !stageHost || !canvas) return;
const assetURL = name => new URL(name, document.currentScript && document.currentScript.src || location.href).href;
const vendorURL = assetURL('vendor/three-r128.min.js');
const wordmarkURL = assetURL('bubble-lane-original-wordmark.webp');
const logoURL = assetURL('bubble-lane-original-sign.webp');
const TAU = Math.PI * 2;
const ANG = {express:0, full:1.25, detail:2.45, passes:3.55, visit:4.65};
const initialAngle = -0.42;
const stops = {
  express:{name:'Stay in. Shine on.',price:'From $9.99',description:'A tunnel wash for the outside. Stay in your car; leave with a fresh shine.',action:'See Express prices',section:'#services',package:'basic'},
  full:{name:'We vacuum. You relax.',price:'From $34.99',description:'Exterior wash, cabin care and vacuuming—done by our team. Sedan prices.',action:'See inside & out prices',section:'#services',package:'silver'},
  detail:{name:'Care in every corner.',price:'From $249.99',description:'Hands-on detailing, by appointment. Prefer a hand wash? Ask for a quote.',action:'See detailing',section:'#services',package:'detail'},
  passes:{name:'Your next clean, covered.',price:'From $19.99/mo',description:'Exterior or inside & out plans. Save 20% on your first month with BUBBLE20.',action:'See monthly plans',section:'#monthly'},
  visit:{name:'Your Bubble Lane.',price:'731 Addison Road',description:'Addison, IL. 10am–6pm every day except Tuesday.',action:'Plan your visit',section:'#visit'}
};
const buttons = Array.from(root.querySelectorAll('[data-planet-stop]'));
const treatmentButton = root.querySelector('#planet-wash');
const treatmentLabel = root.querySelector('#planet-wash-label');
const status = root.querySelector('#planet-wash-status');
const action = root.querySelector('#planet-stop-action');
const fallbackWorld = root.querySelector('#planet-fallback-world');
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = window.matchMedia('(max-width:760px)').matches;
let reduce = reduceQuery.matches;
let drive=initialAngle, targetDrive=initialAngle, selected='express', manual=false, run=null;
let clean=1, speed=0, elapsed=0, scrollProgress=0;
let renderer=null, THREE, loadStarted=false, inView=false, pageActive=true;
let frameID=0, last=0, lastPhase='';
let renderScene=()=>{}, resizeScene=()=>{}, sparkle=()=>{};
let seed=17;
const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
const nearestAngle=(angle,from)=>angle+TAU*Math.round((from-angle)/TAU);
const ease=t=>t*t*(3-2*t);
function allowed(){
  return pageActive&&!document.hidden&&!reduce&&inView&&
    !document.body.classList.contains('motion-paused')&&
    !document.documentElement.classList.contains('motion-paused')&&
    !document.body.classList.contains('page-hidden')&&
    !document.body.classList.contains('bubble-dialog-open')&&
    !document.body.classList.contains('bubble-save-data')&&
    !document.querySelector('dialog[open]');
}
function announce(text){if(status&&status.textContent!==text)status.textContent=text;}
function label(text){
  if(treatmentLabel){treatmentLabel.textContent=text;return;}
  if(treatmentButton){Array.from(treatmentButton.childNodes).filter(n=>n.nodeType===3).forEach(n=>n.remove());treatmentButton.append(document.createTextNode(text));}
}
function updateTreatmentButton(){
  label(selected==='full'?'See interior care':selected==='detail'?'See hand care':'Run the wash');
  if(treatmentButton)treatmentButton.disabled=Boolean(run);
}
function treatment(){return run&&run.phase==='care'?run.kind:'idle';}
const painted={transform:'',mode:'',phase:'',progress:''};
function paintFallback(){
  if(fallbackWorld&&!root.classList.contains('planet-ready')){
    const transform='rotate('+(drive*180/Math.PI).toFixed(3)+' 400 400)';
    if(transform!==painted.transform){fallbackWorld.setAttribute('transform',transform);painted.transform=transform;}
  }
  const mode=treatment();
  const phase=run?run.phase:'idle',progress=run?run.progress.toFixed(3):'0';
  if(mode!==painted.mode){root.dataset.planetTreatment=mode;root.classList.toggle('planet-fallback-washing',mode==='wash');painted.mode=mode;}
  if(phase!==painted.phase){root.dataset.planetPhase=phase;painted.phase=phase;}
  if(progress!==painted.progress){root.style.setProperty('--planet-care-progress',progress);painted.progress=progress;}
}
function draw(dt,delta){paintFallback();try{renderScene(dt,delta,elapsed,treatment());}catch(_){failScene();}}
function failScene(){
  renderScene=()=>{};resizeScene=()=>{};
  if(renderer){try{renderer.dispose();}catch(_){}renderer=null;}
  root.classList.remove('planet-ready');root.classList.add('planet-unavailable');root.removeAttribute('aria-busy');
}
function syncLoop(){
  if(allowed()){if(!frameID){last=performance.now();frameID=requestAnimationFrame(frame);}}
  else{if(frameID)cancelAnimationFrame(frameID);frameID=0;draw(0,0);}
}
function staticDescription(kind){
  return kind==='vacuum'?'Our team vacuums the cabin and cleans inside & out.':kind==='detail'?'Hands-on care for the bodywork. Hand wash is available by quote.':'Presoak, soft-cloth wash and power air dry.';
}
function chooseStop(key,initiated){
  if(!Object.prototype.hasOwnProperty.call(stops,key))return;
  selected=key;const data=stops[key];
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.planetStop===key)));
  [['#planet-stop-name',data.name],['#planet-stop-price',data.price],['#planet-stop-description',data.description]].forEach(([id,text])=>{const el=root.querySelector(id);if(el)el.textContent=text;});
  if(action)action.textContent=data.action;
  root.dataset.planetActive=key;
  if(initiated){manual=true;run=null;targetDrive=nearestAngle(ANG[key],drive);announce(key==='full'?'Our team does the vacuuming.':key==='detail'?'Careful, hands-on attention.':'');}
  if(!allowed()&&initiated){drive=targetDrive;draw(0,0);}
  updateTreatmentButton();syncLoop();
}
function revealTreatmentStage(){
  const rect=stageHost.getBoundingClientRect();
  const header=document.querySelector('#site-header');
  const mobileActions=document.querySelector('.mobile-actions');
  const top=Math.max(12,header?header.getBoundingClientRect().bottom+12:12);
  const viewportHeight=window.innerHeight||document.documentElement.clientHeight||800;
  const actionsRect=mobileActions&&mobileActions.getBoundingClientRect();
  const bottom=actionsRect&&actionsRect.height>0?Math.min(viewportHeight,actionsRect.top)-12:viewportHeight-12;
  if(rect.top>=top&&rect.bottom<=bottom)return;
  const scrollTop=window.scrollY||document.documentElement.scrollTop||0;
  const animate=!reduce&&!document.body.classList.contains('motion-paused')&&
    !document.documentElement.classList.contains('motion-paused')&&!document.body.classList.contains('bubble-save-data');
  window.scrollTo({top:Math.max(0,scrollTop+rect.top-top),behavior:animate?'smooth':'auto'});
}
function beginTreatment(kind){
  if(run)return;
  manual=true;
  const key=kind==='vacuum'?'full':kind==='detail'?'detail':'express';
  if(selected!==key)chooseStop(key,false);
  const arrival=nearestAngle(ANG[key],drive);
  targetDrive=arrival;
  // A service tap is an explicit request to see this demonstration. Reveal the
  // car on smaller screens, but do not move an already visible stage.
  revealTreatmentStage();
  if(!allowed()){drive=arrival;clean=1;announce(staticDescription(kind));draw(0,0);return;}
  run={kind,from:drive,to:arrival,elapsed:0,duration:kind==='wash'?6:5.4,phase:'approach',progress:0};
  if(kind==='wash')clean=.55;
  lastPhase='';announce(kind==='vacuum'?'Pulling in for cabin care.':kind==='detail'?'Pulling in for hands-on care.':'Rolling into the tunnel.');
  updateTreatmentButton();syncLoop();
}
buttons.forEach(b=>b.addEventListener('click',()=>{
  chooseStop(b.dataset.planetStop,true);
  if(selected==='full')beginTreatment('vacuum');
  else if(selected==='detail')beginTreatment('detail');
}));
if(treatmentButton)treatmentButton.addEventListener('click',()=>beginTreatment(selected==='full'?'vacuum':selected==='detail'?'detail':'wash'));
if(action)action.addEventListener('click',()=>{
  const data=stops[selected];
  if(data.package)document.dispatchEvent(new CustomEvent('bubblelane:package-chosen',{detail:{key:data.package}}));
  if(data.package&&window.BubbleLanePackages)window.BubbleLanePackages.select(data.package);
  const target=document.querySelector(data.section);
  if(target)target.scrollIntoView({behavior:reduce||document.body.classList.contains('motion-paused')?'auto':'smooth',block:'start'});
  const heading=data.package?document.querySelector('#package-title'):target&&target.querySelector('h2');
  if(heading){if(!heading.hasAttribute('tabindex'))heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
});
function onScroll(){
  const box=root.getBoundingClientRect();
  scrollProgress=Math.max(0,Math.min(1,-box.top/Math.max(1,box.height)));
  if(!manual)syncLoop();
}
window.addEventListener('scroll',onScroll,{passive:true});
function frame(now){
  frameID=0;if(!allowed())return;
  const dt=Math.min(.04,Math.max(0,(now-last)/1000));last=now;elapsed+=dt;
  const previous=drive;
  if(run){
    run.elapsed+=dt;const p=Math.min(1,run.elapsed/run.duration);run.progress=p;
    const approach=.25, finish=.88;
    run.phase=p<approach?'approach':p<finish?'care':'finish';
    drive=run.from+(run.to-run.from)*ease(Math.min(1,p/approach));
    // A small continuous roll through the brushes; no teleport or full revolution.
    if(run.kind==='wash'&&p>=approach)drive=run.to+.28*ease((p-approach)/(1-approach));
    if(run.kind==='wash')clean=Math.min(1,.55+p*.55);
    const phase=run.kind==='vacuum'?(p<approach?'Pulling in for cabin care.':p<.64?'We vacuum the cabin.':p<finish?'The finishing touches.':'Fresh inside & out.'):
      run.kind==='detail'?(p<approach?'Pulling in for hands-on care.':p<finish?'Careful hand washing and finishing.':'Attention to every curve.'):
      (p<approach?'Rolling into the tunnel.':p<.62?'Presoak and soft-cloth wash.':p<finish?'Rinse and power air dry.':'Ready for the road.');
    if(phase!==lastPhase){lastPhase=phase;announce(phase);}
    if(p>=1){run=null;targetDrive=drive;clean=1;sparkle();updateTreatmentButton();}
  }else{
    if(!manual)targetDrive=initialAngle+scrollProgress*1.1+Math.sin(elapsed*.18)*.065;
    drive+=(targetDrive-drive)*(1-Math.exp(-dt*3.8));
  }
  const delta=drive-previous;speed=dt?delta/dt:0;
  draw(dt,delta);
  if(allowed())frameID=requestAnimationFrame(frame);
}
function buildScene(){
  const R=5, C=h=>new THREE.Color(h).convertSRGBToLinear();
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(42,1,.1,100);
  const stage=new THREE.Group();scene.add(stage);
  const world=new THREE.Group();stage.add(world);
  const std=(color,opts)=>new THREE.MeshStandardMaterial(Object.assign({color:C(color),roughness:.65,metalness:0},opts||{}));
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const mk=(geometry,material,x,y,z,parent)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
  const vec=new THREE.Vector3(), eu=new THREE.Euler(), dummy=new THREE.Object3D();
  function place(object,a,b,r){vec.set(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));object.position.copy(vec).multiplyScalar(r===undefined?R-.025:r);eu.set(b,0,-a,'ZYX');object.quaternion.setFromEuler(eu);return object;}

  // A cool studio environment keeps the cyan paint reflective without purple lighting.
  const envScene=new THREE.Scene();envScene.background=C('#ccefff');
  const lightPanel=new THREE.Mesh(box(18,.6,6),new THREE.MeshBasicMaterial({color:'#ffffff'}));lightPanel.position.set(-4,13,6);envScene.add(lightPanel);
  const bluePanel=new THREE.Mesh(box(16,14,.6),new THREE.MeshBasicMaterial({color:'#149ef2'}));bluePanel.position.set(0,1,-14);envScene.add(bluePanel);
  const pm=new THREE.PMREMGenerator(renderer),envTarget=pm.fromScene(envScene,.12),env=envTarget.texture;pm.dispose();
  const hemisphere=new THREE.HemisphereLight('#e8fbff','#0c4770',.95);stage.add(hemisphere);
  const sun=new THREE.DirectionalLight('#ffffff',1.05);sun.position.set(-6,12,10);sun.target.position.set(0,0,0);stage.add(sun,sun.target);
  sun.castShadow=!smallScreen;sun.shadow.mapSize.set(512,512);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:32});sun.shadow.bias=-.0006;sun.shadow.normalBias=.025;
  const fill=new THREE.DirectionalLight('#55d9ff',.45);fill.position.set(7,2,3);stage.add(fill);
  renderer.shadowMap.enabled=!smallScreen;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const M={
    blue:std('#0a84ff',{roughness:.35,metalness:.1}),cyan:std('#25c6ff',{roughness:.28,metalness:.12}),
    navy:std('#06102e'),white:std('#f4fbff',{roughness:.35}),silver:std('#c8dce4',{metalness:.55,roughness:.32}),
    lime:std('#c6f21a',{roughness:.5}),road:std('#183b52',{roughness:.82}),
    glass:std('#a7e8ff',{transparent:true,opacity:.22,depthWrite:false,metalness:.35,roughness:.08,envMap:env}),
    skin:std('#c58c69'),rubber:std('#0b2034',{roughness:.85})
  };
  function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
  function sign(text,bg,fg){return tex(1024,200,(g,w,h)=>{g.fillStyle=bg||'#06102e';g.fillRect(0,0,w,h);g.fillStyle=fg||'#ffffff';g.textAlign='center';g.textBaseline='middle';g.font='italic 800 88px Arial, sans-serif';g.fillText(text,w/2,h/2,w-65);g.fillStyle='#25c6ff';g.fillRect(0,h-12,w,12);});}
  function plane(texture,w,h,x,y,z,parent){return mk(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}),x,y,z,parent);}
  const textureLoader=new THREE.TextureLoader();
  function originalLogo(url){const t=textureLoader.load(url,()=>{if(inView)draw(0,0);});t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;}
  const wordmark=originalLogo(wordmarkURL),originalSign=originalLogo(logoURL);
  const brick=tex(512,256,(g,w,h)=>{g.fillStyle='#0877c6';g.fillRect(0,0,w,h);g.strokeStyle='#0662a0';g.lineWidth=3;for(let row=0;row<8;row++){const y=row*32;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();for(let x=(row%2)*32;x<w;x+=64){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+32);g.stroke();}}});
  const brickMat=std('#ffffff',{map:brick,roughness:.83});

  // Smooth, luminous bubble-blue sphere. The original logo is a fixed front badge.
  const planet=mk(new THREE.SphereGeometry(R,smallScreen?48:64,smallScreen?32:48),std('#129ee9',{roughness:.31,metalness:.18,envMap:env,envMapIntensity:.55}),0,0,0,world);
  planet.receiveShadow=true;
  const halo=new THREE.Mesh(new THREE.SphereGeometry(R*1.025,32,24),new THREE.ShaderMaterial({vertexShader:'varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n;varying vec3 v;void main(){float f=pow(1.0-abs(dot(normalize(n),normalize(v))),3.0);gl_FragColor=vec4(.35,.87,1.0,f*.23);}',transparent:true,depthWrite:false}));stage.add(halo);
  const badge=new THREE.Group();badge.position.set(0,-.25,R+.18);badge.rotation.x=-.14;
  mk(box(3.58,1.57,.045),M.navy,0,0,0,badge);plane(originalSign,3.5,1.49,0,0,.029,badge);stage.add(badge);
  const road=mk(new THREE.CylinderGeometry(R+.055,R+.055,1.22,128,1,true),Object.assign(M.road.clone(),{side:THREE.DoubleSide}),0,0,0,world);road.rotation.x=Math.PI/2;
  const curbGeo=new THREE.TorusGeometry(R+.063,.026,6,128);
  [-.62,.62].forEach(z=>mk(curbGeo,M.cyan,0,0,z,world));
  const dashCount=72,dashes=new THREE.InstancedMesh(box(.19,.022,.046),M.white,dashCount);
  for(let i=0;i<dashCount;i++){place(dummy,i/dashCount*TAU,0,R+.065);dummy.scale.set(1,1,1);dummy.updateMatrix();dashes.setMatrixAt(i,dummy.matrix);}world.add(dashes);

  // A lower, longer blue coupe with dark glazing and silver multi-spoke wheels.
  function makeCar(paint,glass){
    const g=new THREE.Group(),wheels=[];
    const s=new THREE.Shape();s.moveTo(-1,.14);s.lineTo(.98,.14);s.quadraticCurveTo(1.08,.18,1,.29);s.lineTo(.75,.38);s.lineTo(.25,.405);s.lineTo(-.6,.42);s.lineTo(-.99,.34);s.closePath();
    const geom=new THREE.ExtrudeGeometry(s,{depth:.73,bevelEnabled:true,bevelThickness:.045,bevelSize:.035,bevelSegments:4,curveSegments:12});geom.translate(0,0,-.365);mk(geom,paint,0,0,0,g);
    const cabin=new THREE.Shape();cabin.moveTo(.3,.415);cabin.quadraticCurveTo(.04,.65,-.19,.65);cabin.quadraticCurveTo(-.51,.65,-.73,.42);cabin.closePath();
    const cab=new THREE.ExtrudeGeometry(cabin,{depth:.59,bevelEnabled:true,bevelThickness:.025,bevelSize:.016,bevelSegments:3,curveSegments:14});cab.translate(0,0,-.295);mk(cab,glass,0,0,0,g);
    mk(box(.37,.025,.6),paint,-.2,.655,0,g);
    [-.382,.382].forEach(z=>{mk(box(1.62,.035,.025),M.cyan,0,.17,z,g);mk(box(.025,.19,.02),paint,-.27,.5,z*.8,g);});
    const headlight=new THREE.MeshBasicMaterial({color:'#e9fcff'}),taillight=new THREE.MeshBasicMaterial({color:'#ff3650'});
    [-.27,.27].forEach(z=>{mk(box(.028,.038,.16),headlight,1.019,.27,z,g);mk(box(.028,.042,.17),taillight,-1.018,.28,z,g);});
    const tire=new THREE.CylinderGeometry(.19,.19,.12,24),hub=new THREE.CylinderGeometry(.125,.125,.125,24);
    [[.64,.39],[.64,-.39],[-.66,.39],[-.66,-.39]].forEach(([x,z])=>{const w=new THREE.Group();w.position.set(x,.19,z);mk(tire,M.rubber,0,0,0,w).rotation.x=Math.PI/2;mk(hub,M.silver,0,0,0,w).rotation.x=Math.PI/2;for(let k=0;k<5;k++){const sp=mk(box(.235,.018,.13),M.navy,0,0,0,w);sp.rotation.z=k/5*Math.PI;}g.add(w);wheels.push(w);});
    return{g,wheels};
  }
  const paint=std('#0a84ff',{roughness:.16,metalness:.42,envMap:env,envMapIntensity:.9});
  const carGlass=std('#04243d',{roughness:.07,metalness:.72,envMap:env,emissive:'#25c6ff',emissiveIntensity:0});
  const car=makeCar(paint,carGlass);car.g.position.set(0,R+.07,.03);stage.add(car.g);

  // The actual Addison facade: blue brick, silver fascia, real logo and lime prices.
  const shop=new THREE.Group();
  mk(box(.36,1.35,1.55),brickMat,-1.48,.66,0,shop);
  mk(box(.35,1.35,1.55),brickMat,.55,.66,0,shop);
  mk(box(.88,1.35,1.55),brickMat,1.2,.66,0,shop);
  mk(box(3.5,.15,1.75),M.silver,0,1.42,0,shop);
  mk(box(3.53,.48,.13),M.silver,0,1.72,.8,shop);
  plane(wordmark,2.32,.405,-.06,1.73,.875,shop);
  const pricePanel=(amount,caption)=>tex(256,256,(g,w,h)=>{g.fillStyle='#c6f21a';g.fillRect(0,0,w,h);g.fillStyle='#06102e';g.textAlign='center';g.font='900 90px Arial';g.fillText(amount,w/2,119,w-15);g.font='800 22px Arial';g.fillText(caption,w/2,184,w-16);});
  plane(pricePanel('$9.99','EXPRESS WASH'),.54,.42,-1.46,1.73,.88,shop);
  plane(pricePanel('$19.99','MONTHLY FROM'),.54,.42,1.45,1.73,.88,shop);
  mk(box(.035,1.2,.045),M.silver,1.06,.6,.8,shop);mk(box(.035,1.2,.045),M.silver,1.6,.6,.8,shop);mk(box(.58,.035,.045),M.silver,1.33,1.2,.8,shop);
  mk(box(.52,1.14,.02),M.glass,1.33,.6,.815,shop);
  mk(box(.04,.25,.045),M.white,1.13,.63,.845,shop);
  plane(sign('TUNNEL WASH'),1.4,.2,-.5,1.17,.79,shop);
  const brushTexture=tex(256,128,(g,w,h)=>{for(let x=0;x<w;x+=32){g.fillStyle=x%64?'#25c6ff':'#0a84ff';g.fillRect(x,0,32,h);}});
  const brushes=[],brushMat=std('#ffffff',{map:brushTexture,roughness:.88});
  [[-.93,-.48],[.13,-.48],[-.93,.45],[.13,.45]].forEach(([x,z])=>brushes.push(mk(new THREE.CylinderGeometry(.16,.16,.85,20),brushMat,x,.55,z,shop)));
  const topBrush=mk(new THREE.CylinderGeometry(.145,.145,1.12,20),brushMat,-.4,1.02,0,shop);topBrush.rotation.x=Math.PI/2;brushes.push(topBrush);
  place(shop,ANG.express,0,R+.06);world.add(shop);

  // The staffed Inside & Out lane and adjoining hand-care garages.
  const canopy=new THREE.Group();
  mk(box(2.6,.11,1.5),M.road,0,0,0,canopy);
  [[-1.1,-.62],[1.1,-.62],[-1.1,.62],[1.1,.62]].forEach(([x,z])=>mk(box(.055,1.05,.055),M.silver,x,.55,z,canopy));
  mk(box(2.7,.08,1.6),M.cyan,0,1.12,0,canopy);plane(sign('INSIDE & OUT'),2.2,.29,0,1.32,.76,canopy);
  [-.82,.82].forEach(x=>{mk(new THREE.CylinderGeometry(.12,.13,.5,16),M.blue,x,.3,-.42,canopy);mk(new THREE.TorusGeometry(.2,.024,8,22,Math.PI*1.5),M.navy,x,.51,-.31,canopy);});
  place(canopy,ANG.full,-.09,R+.02);world.add(canopy);
  const garage=new THREE.Group();
  mk(box(2.8,1.1,1.12),brickMat,0,.55,0,garage);mk(box(2.94,.13,1.2),M.silver,0,1.14,0,garage);
  const shutter=tex(256,256,(g,w,h)=>{g.fillStyle='#b8d5df';g.fillRect(0,0,w,h);g.fillStyle='#8caebb';for(let y=0;y<h;y+=24)g.fillRect(0,y,w,2);});
  [-.88,0,.88].forEach(x=>plane(shutter,.72,.76,x,.4,.567,garage));plane(sign('HAND WASH & DETAIL'),2.55,.28,0,.98,.59,garage);
  place(garage,ANG.detail,-.11);world.add(garage);
  const pass=new THREE.Group();mk(box(.075,1.3,.08),M.silver,0,.6,0,pass);mk(box(1.92,1.06,.11),M.navy,0,1.34,0,pass);plane(originalSign,1.84,.78,0,1.45,.06,pass);plane(sign('MONTHLY PASSES','#c6f21a','#06102e'),1.85,.24,0,.95,.064,pass);place(pass,ANG.passes,-.11);world.add(pass);
  const office=new THREE.Group();mk(box(1.5,.9,.8),brickMat,-.2,.45,0,office);mk(box(1.65,.12,.95),M.silver,-.2,.94,0,office);plane(wordmark,1.4,.244,-.2,.81,.415,office);mk(box(.44,.57,.03),M.glass,-.28,.35,.415,office);plane(sign('731 ADDISON RD'),1.45,.27,0,1.16,.4,office);
  const pin=new THREE.Group();mk(new THREE.TorusGeometry(.16,.055,10,22),M.lime,0,.24,0,pin);mk(new THREE.ConeGeometry(.09,.22,16),M.lime,0,.015,0,pin).rotation.z=Math.PI;pin.position.set(.95,.9,.15);office.add(pin);place(office,ANG.visit,-.1);world.add(office);

  // Sparse, rounded landscaping instead of a field of sharp polygons and houses.
  const trees=[.62,1.88,3.04,4.05,5.3,5.8];
  trees.forEach((a,i)=>{const g=new THREE.Group();mk(new THREE.CylinderGeometry(.025,.035,.32,8),M.navy,0,.14,0,g);const crown=mk(new THREE.SphereGeometry(.17,16,12),std(i%2?'#44c1b2':'#63d8bd',{roughness:.7}),0,.43,0,g);crown.scale.y=1.35;place(g,a,-.45);world.add(g);});

  // Staff, a real hose and nozzle, plus particles moving out of the car cabin.
  const work=new THREE.Group();work.position.set(0,R+.075,.05);stage.add(work);
  const vacuum=new THREE.Group();work.add(vacuum);
  mk(new THREE.CylinderGeometry(.15,.17,.49,20),M.blue,-1.23,.28,.76,vacuum);mk(new THREE.SphereGeometry(.155,16,12),M.silver,-1.23,.54,.76,vacuum);
  const hoseCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-1.23,.51,.78),new THREE.Vector3(-1.05,.9,.88),new THREE.Vector3(-.55,.76,.78),new THREE.Vector3(-.26,.58,.48)]);
  mk(new THREE.TubeGeometry(hoseCurve,24,.026,8,false),M.navy,0,0,0,vacuum);
  const nozzle=new THREE.Group();mk(box(.29,.045,.075),M.navy,0,0,0,nozzle);mk(box(.08,.065,.1),M.cyan,-.17,0,0,nozzle);nozzle.position.set(-.12,.56,.43);vacuum.add(nozzle);
  const staff=new THREE.Group();staff.position.set(-.64,0,.86);vacuum.add(staff);
  [-.075,.075].forEach(x=>mk(new THREE.CylinderGeometry(.035,.039,.25,10),M.navy,x,.13,0,staff));
  mk(new THREE.CylinderGeometry(.09,.105,.28,14),M.blue,0,.39,0,staff);mk(new THREE.SphereGeometry(.085,18,12),M.skin,0,.62,0,staff);mk(new THREE.CylinderGeometry(.09,.09,.035,18),M.navy,0,.68,0,staff);
  const arm=mk(new THREE.CylinderGeometry(.028,.028,1,10),M.blue,0,0,0,work);
  const armStart=new THREE.Vector3(-.59,.49,.84),armEnd=new THREE.Vector3(),armDelta=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const dustN=12,dust=new THREE.InstancedMesh(new THREE.SphereGeometry(.018,8,6),M.cyan,dustN);work.add(dust);
  const wipe=new THREE.Group();work.add(wipe);const cloth=mk(box(.32,.026,.22),M.cyan,.54,.44,.36,wipe);cloth.rotation.x=-.08;
  const wipeHand=mk(new THREE.SphereGeometry(.058,12,10),M.skin,.54,.49,.36,wipe);

  // Cool glass bubbles: blue-white edges, only a hint of iridescence.
  const bubMat=new THREE.ShaderMaterial({uniforms:{uT:{value:0}},vertexShader:'varying vec3 n;varying vec3 v;void main(){vec4 p=vec4(position,1.0);vec3 nn=normal;\n#ifdef USE_INSTANCING\np=instanceMatrix*p;nn=mat3(instanceMatrix)*nn;\n#endif\nvec4 mv=modelViewMatrix*p;n=normalize(normalMatrix*nn);v=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',fragmentShader:'uniform float uT;varying vec3 n;varying vec3 v;void main(){vec3 N=normalize(n);vec3 V=normalize(v);float f=1.0-abs(dot(N,V));float rim=pow(f,2.1);vec3 col=mix(vec3(.28,.79,1.0),vec3(.92,.99,1.0),rim);col+=.035*cos(vec3(0.,1.9,3.6)+f*8.+uT*.1);float shine=pow(max(dot(reflect(-normalize(vec3(-.4,.8,.7)),N),V),0.),42.);gl_FragColor=vec4(col+shine*.8,clamp(rim*.68+.035+shine*.65,0.,.92));}',transparent:true,depthWrite:false});
  const sphere=new THREE.SphereGeometry(1,18,14);
  const count=smallScreen?11:17,bubbles=new THREE.InstancedMesh(sphere,bubMat,count);bubbles.frustumCulled=false;stage.add(bubbles);
  const bubbleState=Array.from({length:count},(_,i)=>({x:(rnd()-.5)*13,y:-3+rnd()*10,z:1+rnd()*2.6,s:.11+rnd()*.22,phase:rnd()*TAU,rate:.15+rnd()*.13}));
  const foamN=smallScreen?20:32,foam=new THREE.InstancedMesh(sphere,bubMat,foamN);foam.frustumCulled=false;stage.add(foam);
  const foamState=Array.from({length:foamN},()=>({phase:rnd(),x:(rnd()-.5)*1.8,z:(rnd()-.5)*.9,s:.045+rnd()*.07}));
  const sparkGroup=new THREE.Group();sparkGroup.position.set(0,R+.3,.4);stage.add(sparkGroup);let sparkLife=0;
  const sparkMat=new THREE.MeshBasicMaterial({color:'#e8fcff',transparent:true,opacity:0});
  for(let i=0;i<8;i++){const star=new THREE.Group();mk(box(.18,.022,.018),sparkMat,0,0,0,star);mk(box(.022,.18,.018),sparkMat,0,0,0,star);star.position.set((rnd()-.5)*2.2,.2+rnd()*.6,rnd()*.5);sparkGroup.add(star);}
  sparkle=()=>{sparkLife=1.1;};

  // Fit a sphere enclosing every building in BOTH axes. This is independent of
  // viewport shape and avoids the previous shifted-target / clipped-globe camera.
  const cameraBase=new THREE.Vector3(),cameraDirection=new THREE.Vector3(0,.2,1).normalize(),look=new THREE.Vector3(0,0,0);
  let mx=0,my=0,tx=0,ty=0;
  function layout(){
    const width=Math.max(1,stageHost.clientWidth),height=Math.max(1,stageHost.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,width<600?1.25:1.5));renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.fov=42;
    const vertical=THREE.MathUtils.degToRad(camera.fov/2),horizontal=Math.atan(Math.tan(vertical)*camera.aspect);
    const radius=7.45, distance=radius/Math.sin(Math.min(vertical,horizontal))*1.045;
    cameraBase.copy(cameraDirection).multiplyScalar(distance);camera.far=Math.max(80,distance+20);camera.position.copy(cameraBase);camera.lookAt(look);camera.updateProjectionMatrix();
  }
  resizeScene=layout;layout();
  stageHost.addEventListener('pointermove',event=>{if(event.pointerType!=='mouse'||!allowed())return;const r=stageHost.getBoundingClientRect();tx=(event.clientX-r.left)/Math.max(1,r.width)-.5;ty=(event.clientY-r.top)/Math.max(1,r.height)-.5;},{passive:true});
  stageHost.addEventListener('pointerleave',()=>{tx=ty=0;},{passive:true});
  const dirty=C('#12619b'),blue=C('#0a84ff');
  let brushSpeed=0;
  renderScene=(dt,delta,time,mode)=>{
    world.rotation.z=drive;
    car.wheels.forEach(w=>{w.rotation.z-=delta*R/.19;});
    paint.color.copy(dirty).lerp(blue,clean);paint.roughness=.45-.29*clean;
    carGlass.emissiveIntensity=mode==='vacuum'?.28+.08*Math.sin(time*3):0;
    brushSpeed+=((mode==='wash'?10:0)-brushSpeed)*(1-Math.exp(-dt*5));brushes.forEach((b,i)=>{b.rotation.y+=brushSpeed*dt*(i%2?-1:1);});
    vacuum.visible=arm.visible=dust.visible=mode==='vacuum';wipe.visible=mode==='detail';
    if(mode==='vacuum'){
      nozzle.position.x=-.12+Math.sin(time*3.8)*.17;nozzle.position.y=.54+Math.sin(time*2.2)*.035;nozzle.rotation.z=Math.sin(time*3.8)*.08;
      staff.rotation.z=Math.sin(time*1.9)*.025;
      armEnd.copy(nozzle.position);armEnd.z+=.1;armDelta.subVectors(armEnd,armStart);arm.position.copy(armStart).addScaledVector(armDelta,.5);arm.scale.y=armDelta.length();arm.quaternion.setFromUnitVectors(up,armDelta.normalize());
      for(let i=0;i<dustN;i++){const p=(time*.7+i/dustN)%1;dummy.position.set(-.05-p*1.07,.4+Math.sin(p*Math.PI)*.44,.35+p*.4);dummy.scale.setScalar(Math.sin(p*Math.PI)*.9+.1);dummy.quaternion.identity();dummy.updateMatrix();dust.setMatrixAt(i,dummy.matrix);}dust.instanceMatrix.needsUpdate=true;
    }
    if(mode==='detail'){cloth.position.x=.47+Math.sin(time*3)*.25;cloth.position.z=.31+Math.cos(time*3)*.11;wipeHand.position.copy(cloth.position);wipeHand.position.y+=.055;cloth.rotation.y=Math.sin(time*2.1)*.2;}
    pin.position.y=.9+(reduce?0:Math.sin(time*1.4)*.035);
    bubMat.uniforms.uT.value=time;dummy.quaternion.identity();
    bubbleState.forEach((b,i)=>{const y=((b.y+time*b.rate+3)%12)-3;const life=(y+3)/12;const fade=Math.min(1,life*9,(1-life)*9);dummy.position.set(b.x+Math.sin(time*.55+b.phase)*.24,y,b.z);dummy.scale.setScalar(Math.max(.001,b.s*fade));dummy.updateMatrix();bubbles.setMatrixAt(i,dummy.matrix);});bubbles.instanceMatrix.needsUpdate=true;
    foam.visible=mode==='wash';
    if(mode==='wash'){foamState.forEach((b,i)=>{const p=(time*.65+b.phase)%1;dummy.position.set(b.x+Math.sin(time*2+i)*.07,R+.2+p*.9,b.z+.1);dummy.scale.setScalar(b.s*Math.sin(p*Math.PI));dummy.updateMatrix();foam.setMatrixAt(i,dummy.matrix);});foam.instanceMatrix.needsUpdate=true;}
    if(sparkLife>0){sparkLife=Math.max(0,sparkLife-dt);sparkMat.opacity=sparkLife/.8;sparkGroup.rotation.z=time*.1;}else sparkMat.opacity=0;
    mx+=(tx-mx)*(1-Math.exp(-dt*2.6));my+=(ty-my)*(1-Math.exp(-dt*2.6));camera.position.set(cameraBase.x+mx*.3,cameraBase.y+my*.2,cameraBase.z);camera.lookAt(look);
    renderer.render(scene,camera);
  };
}
function initializeThree(){
  if(!window.THREE){failScene();syncLoop();return;}THREE=window.THREE;
  try{
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});renderer.outputEncoding=THREE.sRGBEncoding;
    buildScene();root.classList.remove('planet-unavailable');root.classList.add('planet-ready');draw(0,0);
  }catch(_){failScene();}
  syncLoop();
}
function loadScene(){if(loadStarted)return;loadStarted=true;if(window.THREE){initializeThree();return;}const script=document.createElement('script');script.src=vendorURL;script.async=true;script.onload=initializeThree;script.onerror=()=>{failScene();syncLoop();};document.head.append(script);}
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failScene();syncLoop();});
if('IntersectionObserver'in window){new IntersectionObserver(entries=>{entries.forEach(entry=>{inView=entry.isIntersecting;if(inView)loadScene();syncLoop();});},{rootMargin:'100px 0px',threshold:0}).observe(root);}else{inView=true;loadScene();}
function resize(){resizeScene();onScroll();if(inView)draw(0,0);syncLoop();}
if('ResizeObserver'in window)new ResizeObserver(resize).observe(stageHost);
window.addEventListener('resize',resize,{passive:true});document.addEventListener('visibilitychange',syncLoop);
window.addEventListener('pagehide',()=>{pageActive=false;syncLoop();});window.addEventListener('pageshow',()=>{pageActive=true;syncLoop();});
reduceQuery.addEventListener('change',()=>{reduce=reduceQuery.matches;if(reduce&&run){const kind=run.kind;run=null;clean=1;announce(staticDescription(kind));updateTreatmentButton();}drive=targetDrive;syncLoop();});
if('MutationObserver'in window){const observer=new MutationObserver(syncLoop);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});document.querySelectorAll('dialog').forEach(dialog=>observer.observe(dialog,{attributes:true,attributeFilter:['open']}));}
chooseStop('express',false);onScroll();paintFallback();
}());
