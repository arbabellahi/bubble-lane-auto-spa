import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const file = path => new URL('../'+path,import.meta.url);
const script = readFileSync(file('site/assets/swipe-wash.js'),'utf8');
const source = '0.15,0.45 0.30,0.34 0.70,0.34 0.85,0.45 0.85,0.74 0.15,0.74';
const catalog = {services:{Silver:{enabled:true},Gold:{enabled:true}},offers:{BUBBLE10:{enabled:true,percent:10}}};
function fixtures(options={}) {
  const doc = {querySelectorAll:()=>[],getElementById:()=>({textContent:JSON.stringify(catalog)})};
  const module = {exports:{}};
  function element(props={}) {
    const handlers = {};
    return Object.assign({dataset:{},hidden:false,style:{setProperty(){}},addEventListener:(name,fn)=>handlers[name]=fn,
      fire:(name,e={})=>handlers[name]?.(e),focus(){doc.activeElement=this;},setAttribute(){},removeAttribute(){},dispatchEvent(){}},props);
  }
  const ctx = new Proxy({}, {get:(target,key)=>target[key] || (()=>{})});
  const frame=element(), clean=element({decode:async()=>{},naturalWidth:1600,naturalHeight:900});
  const touch=element({getBoundingClientRect:()=>({left:0,top:0,width:960,height:540}),
    hasPointerCapture:()=>true, setPointerCapture(){}, releasePointerCapture(){}});
  const skip=element(), request=element({hidden:true}), message=element(), canvas=element({getContext:()=>ctx});
  const selectors={'.swipe-wash__frame':frame,'.swipe-wash__clean':clean,canvas,'.swipe-wash__touch':touch,
    '.swipe-wash__skip':skip,'.swipe-wash__request':request,'.swipe-wash__message':message};
  const root=element({dataset:{outline:source,dirtySrc:'/assets/swipe-wash-dirty.webp'},hidden:true,querySelector:key=>selectors[key]});
  class Image {
    naturalWidth=options.dirtyWidth||1600; naturalHeight=900;
    async decode() { if (options.failed) throw new Error('Image unavailable'); }
  }
  runInNewContext(script,{module,document:doc,Image,CustomEvent:class {}});
  return {api:module.exports,doc,root,clean,touch,skip,request,message,canvas};
}

test('counts unique cleared area on the illustrated car and ignores background and repeat strokes',()=>{
  const {api}=fixtures(), area=api.makeCoverage(api.parseOutline(source));
  assert.ok(area.eligible>500);
  assert.equal(area.mark({x:0,y:0},{x:940,y:0}),0);
  const a={x:300,y:260}, b={x:650,y:260};
  const once=area.mark(a,b);
  assert.ok(once>0 && once<.7);
  for(let i=0;i<8;i++) assert.equal(area.mark(b,a),once);
  let fraction=once;
  for(let y=180;y<450;y+=40) fraction=area.mark({x:0,y},{x:960,y});
  assert.equal(fraction,1);
});

test('pointer scratch unlocks the CTA only after crossing 70% of the car',async()=>{
  const f=fixtures(); await f.api.mount(f.root);
  const ev=(x,y)=>({isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y});
  const measured=f.api.makeCoverage(f.api.parseOutline(source));
  let previous={x:250,y:260};
  f.touch.fire('pointerdown',ev(previous.x,previous.y)); measured.mark(previous,previous);
  assert.equal(f.request.hidden,true);
  for (const point of [{x:680,y:260},{x:770,y:350},{x:200,y:350},{x:245,y:215}]) {
    f.touch.fire('pointermove',ev(point.x,point.y));
    const portion=measured.mark(previous,point);
    assert.equal(f.request.hidden,portion<.7);
    previous=point;
    if (!f.request.hidden) break;
  }
  assert.equal(f.request.hidden,false);
});

test('Wash it reveals the configured offer and transfers keyboard focus to the existing booking action',async()=>{
  const f=fixtures(); await f.api.mount(f.root);
  assert.equal(f.root.hidden,false); assert.equal(f.request.hidden,true);
  f.skip.focus(); f.skip.fire('click');
  assert.equal(f.skip.hidden,true); assert.equal(f.canvas.hidden,true); assert.equal(f.touch.hidden,true);
  assert.equal(f.doc.activeElement,f.request); assert.equal(f.request.hidden,false);
  assert.equal(f.request.dataset.request,'Silver'); assert.equal(f.request.dataset.coupon,'BUBBLE10');
  assert.equal(f.message.textContent,'First visit? 10% off with BUBBLE10');
  const {offerDetails}=f.api;
  assert.equal(offerDetails({services:{Gold:{enabled:true}},offers:{BUBBLE10:{enabled:true,percent:14}}}).message,'First visit? 14% off with BUBBLE10');
  assert.equal(offerDetails({services:{Gold:{enabled:true}},offers:{}}).coupon,'');
  assert.equal(offerDetails({services:{Silver:{enabled:false}},offers:catalog.offers}).coupon,'');
});

test('incomplete or mismatched images and incomplete polygons keep the component dormant',async()=>{
  for(const options of [{failed:true},{dirtyWidth:900}]) {
    const f=fixtures(options); await f.api.mount(f.root); assert.equal(f.root.hidden,true);
  }
  for(const invalid of ['', '0,0 1,0', '0,0 1,0 2,1','0,0 1,0 NaN,1','0,0 .5,0 1,0']) {
    const f=fixtures(); f.root.dataset.outline=invalid; await f.api.mount(f.root); assert.equal(f.root.hidden,true);
  }
});

test('component stays under the 30 KB code budget and confines touch handling to the outline',()=>{
  const assets=['site/assets/swipe-wash.js','site/assets/swipe-wash.css','server/swipe-wash.html'];
  assert.ok(assets.reduce((sum,path)=>sum+statSync(file(path)).size,0)<30000);
  const css=readFileSync(file(assets[1]),'utf8');
  assert.deepEqual([...css.matchAll(/([^{}]+)\{[^{}]*touch-action:\s*none/g)].map(match=>match[1].trim().split('*/').pop().trim()),['.swipe-wash__touch']);
  assert.match(css,/prefers-reduced-motion: reduce/);
});
