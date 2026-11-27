import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('call and directions clicks send anonymous intent events without interrupting navigation', async () => {
  const listeners = {}, beacons = [], events = [];
  const window = {location:{pathname:'/memberships/',search:'?email=private@example.com'}};
  const document = {addEventListener(name, callback) {listeners[name] = callback;},dispatchEvent(event) {events.push(event);}};
  const context = {window,document,Blob,navigator:{sendBeacon(path,blob) {beacons.push({path,blob});return true;}},CustomEvent:class {constructor(type, options) {this.type=type;this.detail=options.detail;}}};
  runInNewContext(readFileSync(new URL('../site/assets/site-events.js',import.meta.url),'utf8'),context);
  const click = href => listeners.click({target:{closest() {return {getAttribute(name) {return name==='href'?href:null;}};}}});
  click('tel:+12243236938');
  click('https://www.google.com/maps/search/?api=1&query=Bubble+Lane+Auto+Spa+731+Addison+Road');
  click('https://www.google.com/maps/search/?api=1&query=Bubble+Lane+Auto+Spa&query_place_id=review-place');
  click('/memberships/');
  assert.equal(beacons.length,2);
  assert.equal(beacons.every(beacon=>beacon.path==='/api/events'),true);
  assert.deepEqual(await Promise.all(beacons.map(async beacon=>JSON.parse(await beacon.blob.text()))),[
    {event:'call_click',page:'/memberships/'},
    {event:'directions_click',page:'/memberships/'}
  ]);
  window.BubbleLaneEvents.record('request_success',{phone:'must not be emitted'});
  assert.equal(beacons.length,2,'Server owns successful-request counting; the client must not double count it.');
  assert.equal(window.dataLayer.length,3);
  assert.deepEqual(JSON.parse(JSON.stringify(window.dataLayer[2])),{event:'request_success',page:'/memberships/'});
  assert.equal(JSON.stringify(window.dataLayer).includes('private@'),false);
  assert.equal(JSON.stringify(events).includes('phone'),false);
  window.BubbleLaneEvents.record('unsupported');
  assert.equal(window.dataLayer.length,3);
});

test('a blocked measurement transport never prevents a customer link action', () => {
  const listeners = {};
  const context = {window:{location:{pathname:'/'}},document:{addEventListener(name,callback){listeners[name]=callback;},dispatchEvent(){}},Blob,navigator:{sendBeacon(){throw new Error('blocked');}},CustomEvent:class {}};
  runInNewContext(readFileSync(new URL('../site/assets/site-events.js',import.meta.url),'utf8'),context);
  assert.doesNotThrow(()=>listeners.click({target:{closest(){return {getAttribute(name){return name==='href'?'tel:+12243236938':null;}};}}}));
});
