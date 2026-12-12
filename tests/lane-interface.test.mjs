import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = file => readFileSync(new URL('../site/' + file, import.meta.url), 'utf8');
const script = source('assets/lane-status.js');
const now = Date.parse('2026-12-02T17:00:00Z');
const settle = () => new Promise(resolve => setImmediate(resolve));

function browser(first) {
  const chip = {hidden:true,textContent:'',dataset:{}}, listeners = {}, timers = new Map();
  const attributes = new Set();
  const root = {
    hasAttribute: key => attributes.has(key),
    toggleAttribute(key, on) { if (on) attributes.add(key); else attributes.delete(key); },
  };
  const env = {
    Event,
    document:{documentElement:root,dispatchEvent(event){listeners[event.type]?.();},hidden:false,getElementById:() => chip,addEventListener:(key,fn)=>{listeners[key]=fn;}},
    window:{addEventListener:(key,fn)=>{listeners[key]=fn;}},
    navigator:{onLine:true}, AbortController, Date:class extends Date {static now(){return now;}},
    setTimeout(fn,delay){timers.set(fn,delay);return fn;}, clearTimeout(fn){timers.delete(fn);},
    setInterval(fn){listeners.poll=fn;},
    fetch:async (path,opts)=>{
      assert.equal(path,'/api/lane-status'); assert.equal(opts.credentials,'omit'); assert.equal(opts.cache,'no-store');
      return {ok:true,headers:{get:()=>new Date(now).toUTCString()},json:async()=>first};
    },
  };
  vm.runInNewContext(script,env);
  return {chip,listeners,timers,env};
}

test('a valid public update expires on an open tab; hidden, offline and failure clear the notice', async () => {
  const {chip,listeners,timers,env} = browser({status:'short-line',validUntil:new Date(now+75000).toISOString()});
  await settle();
  assert.equal(chip.textContent,'Open · short line'); assert.equal(chip.hidden,false);
  const expiry = [...timers].find(([,delay]) => delay===74000)?.[0];
  assert.ok(expiry); expiry(); assert.equal(chip.hidden,true);
  await listeners.poll(); assert.equal(chip.hidden,false);
  listeners.offline(); assert.equal(chip.hidden,true);
  await listeners.online(); assert.equal(chip.hidden,false);
  env.document.hidden = true; await listeners.visibilitychange(); assert.equal(chip.hidden,true);
  env.document.hidden = false; env.fetch = async () => {throw new Error('network');};
  await listeners.visibilitychange(); assert.equal(chip.hidden,true);
});

test('closed, unknown, expired or undated conditions have no public chip', async () => {
  for (const data of [{status:null},{status:'<img>',validUntil:new Date(now+180000).toISOString()},
    {status:'weather',validUntil:new Date(now).toISOString()}, {status:'no-wait'}]) {
    const {chip} = browser(data);
    await settle(); assert.equal(chip.hidden,true); assert.equal(chip.textContent,'');
  }
});

test('staff control exposes exactly three selections and public banner assets are linked', () => {
  const staff = source('admin/owner.html');
  assert.deepEqual([...staff.matchAll(/data-set-lane="([^"]+)"/g)].map(m=>m[1]), ['no-wait','short-line','weather']);
  for(const page of ['index.html','memberships/index.html']) assert.match(source(page),/href="\/assets\/visit-status\.css/);
});

test('attendant deep links resolve to Booth, manager has Today, and one tap sends one authenticated update', async () => {
  for (const role of ['attendant','manager']) {
    const nodes=new Map(),calls=[];
    function element(id) {
      if (!nodes.has(id)) nodes.set(id, {
        id,dataset:{},textContent:'',attrs:{},handlers:{},classList:{toggle(){}},
        addEventListener(name,fn){this.handlers[name]=fn;},setAttribute(name,value){this.attrs[name]=value;},
        append(child){child.parentElement=this;},replaceChildren(){},querySelector(){return element('nested');}
      });
      return nodes.get(id);
    }
    const tabs=['today','booth','bookings','business','close','photos','alerts'].map(name=>{
      const tab=element('tab-'+name);tab.dataset.tab=name;return tab;
    });
    const buttons=['no-wait','short-line','weather'].map(name=>{
      const button=element(name);button.dataset.setLane=name;button.textContent=name;return button;
    });
    const document = {getElementById:element,querySelector:element,addEventListener(){},createDocumentFragment(){return element('fragment');},
      querySelectorAll(selector){return selector==='[data-tab]'?tabs:selector==='[data-set-lane]'?buttons:[];}};
    const location={hash:role==='attendant'?'#bookings':'',pathname:'/admin/',search:''};
    vm.runInNewContext(source('assets/owner-dashboard.js'),{
      document,location,history:{replaceState(){}},AbortController,FormData,URL,Intl,
      window:{setTimeout(){},clearTimeout(){},setInterval(){},addEventListener(){}},
      navigator:{onLine:true,userAgent:'test'},
      async fetch(path,options){
        calls.push({path,options});
        let data;
        if(path==='/api/admin/session') data={role,owner:false,csrfToken:'test'};
        else if(path==='/api/admin/bookings') data={bookings:[]};
        else if(path==='/api/admin/lane-status') data={status:options.body?'short-line':null, selected:options.body?'short-line':null,updatedAt:options.body?new Date(now).toISOString():null};
        else throw new Error('unexpected request');
        return {ok:true,json:async()=>data};
      }
    });
    await settle();
    assert.deepEqual(tabs.filter(tab=>!tab.hidden).map(tab=>tab.dataset.tab),role==='attendant'?['booth']:['today','bookings']);
    assert.equal(element('staff-lane').parentElement.id,role==='attendant'?'panel-booth':'panel-today');
    assert.match(element('staff-lane-status').textContent,/No update has been entered/);
    await buttons[1].handlers.click();
    const writes=calls.filter(c=>c.options.method==='PUT');
    assert.equal(writes.length,1);
    assert.deepEqual(JSON.parse(writes[0].options.body),{status:'short-line'});
    assert.equal(writes[0].options.headers['X-CSRF-Token'],'test');
    assert.equal(buttons[1].attrs['aria-pressed'],'true');
    if(role==='attendant') assert.ok(calls.every(c=>['/api/admin/session','/api/admin/lane-status'].includes(c.path)));
  }
});

test('staff weather closure is shared with hours and forecast until reopening or expiry', async () => {
  const {env,listeners,timers} = browser({status:'weather',validUntil:new Date(now+60000).toISOString()});
  const changes = [];
  listeners['bubblelane:operating-status'] = () => changes.push(env.document.documentElement.hasAttribute('data-weather-closed'));
  await settle();
  assert.deepEqual(changes,[true]);
  env.fetch = async () => { throw new Error('temporary outage'); };
  await listeners.poll();
  assert.deepEqual(changes,[true], 'a valid closure survives a transient outage');
  const expire = [...timers].find(([,delay]) => delay === 59000)[0];
  expire();
  assert.deepEqual(changes,[true,false]);
});

test('dry weather links to the published offer or price board according to saved offers', async () => {
  for (const [enabled, expected] of [['yes','/#offer'],['no','/#prices']]) {
    const action = {};
    const strip = {dataset:{offers:enabled},querySelector:() => action};
    vm.runInNewContext(source('assets/wash-index.js'), {
      document:{getElementById:()=>strip},
      fetch:async()=>({status:200,json:async()=>({condition:'dry-window',checkedAt:new Date().toISOString()})}),
    });
    await settle();
    assert.equal(action.href,expected);
    assert.ok(source('index.html').includes('id="'+expected.slice(2)+'"'));
  }
});
