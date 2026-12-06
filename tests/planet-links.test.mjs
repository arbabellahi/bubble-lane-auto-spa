import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../site/assets/planet-links.js',import.meta.url),'utf8');
function scene(disabled) {
  const ids=new Map(), docEvents=[], windowEvents={};
  class Element {
    constructor(tag) {this.tag=tag;this.dataset={};this.attributes={};this.children=[];this.events={};}
    append(...children){this.children.push(...children);}
    querySelector(key){return ids.get(key);}
    setAttribute(key,value){this.attributes[key]=String(value);}
    removeAttribute(key){delete this.attributes[key];}
    addEventListener(name,handler){this.events[name]=handler;}
    emit(name,event={}){this.events[name]?.(event);}
    click(){this.clicked=true;this.emit('click');}
    focus(){this.focused=true;this.emit('focus');}
  }
  const get=(name,tag='div')=>{const el=new Element(tag);ids.set(name,el);return el;};
  const hero=get('planet-experience'), stage=get('#planet-stage'), globe=get('.journey-fallback');
  const controls=get('.journey-controls');
  const groups=['express','full','detail','visit'].map(key=>{
    const group=get('g:'+key,'g'); group.dataset.planetLink=key; group.firstElementChild=new Element('g');
    const dest=get(key==='visit'?'visit':'tab-'+key);dest.hidden=disabled===key;return group;
  });
  get('visit-heading');
  globe.querySelectorAll=()=>groups;
  globe.getScreenCTM=()=>({a:.27,b:0});
  const document={getElementById:key=>ids.get(key),createElement:tag=>new Element(tag),
    createElementNS:(_ns,tag)=>new Element(tag),dispatchEvent:event=>docEvents.push(event.type)};
  const module={exports:{}};
  runInNewContext(script,{module,document,Event,window:{addEventListener:(name,fn)=>{windowEvents[name]=fn;}}});
  return {ids,hero,stage,controls,groups,docEvents,windowEvents,api:module.exports};
}

test('rotating artwork and compact directory link to the corresponding price tabs and office',()=>{
  const {ids,stage,groups,controls}=scene();
  const nav=controls.children[0].children[1];
  assert.equal(stage.attributes.role,'group');assert.equal(nav.children.length,4);
  for (const [i,group] of groups.entries()) {
    const key=group.dataset.planetLink, dest=key==='visit'?'visit':'tab-'+key;
    const link=group.firstElementChild.children[0];
    assert.equal(link.tag,'a');assert.equal(link.attributes.href,'#'+dest);
    assert.equal(nav.children[i].href,'#'+dest);
    link.click();
    if(key==='visit') assert.ok(ids.get('visit-heading').focused);
    else {assert.ok(ids.get(dest).clicked);assert.ok(ids.get(dest).focused);}
    const rect=link.children[1];assert.ok(+rect.attributes.width*.27>=44);assert.ok(+rect.attributes.height*.27>=44);
  }
});
test('a disabled category has no building action and browser modifier clicks keep native behavior',()=>{
  const {ids,groups,controls}=scene('full');
  assert.equal(groups[1].firstElementChild.children.length,0);
  assert.equal(controls.children[0].children[1].children.length,3);
  groups[0].firstElementChild.children[0].emit('click',{ctrlKey:true});
  assert.equal(ids.get('tab-express').clicked,undefined);
});
test('mouse, touch and keyboard can hold a moving target in place without disturbing the pause preference',()=>{
  const {hero,groups,windowEvents,docEvents}=scene();
  const link=groups[0].firstElementChild.children[0];
  link.emit('focus');assert.equal(hero.dataset.planetInteracting,'true');
  link.emit('pointerenter',{pointerType:'mouse'});link.emit('blur');
  assert.equal(hero.dataset.planetInteracting,'true');
  link.emit('pointerleave');assert.equal(hero.dataset.planetInteracting,'false');
  link.emit('pointerenter',{pointerType:'touch'});assert.equal(hero.dataset.planetInteracting,'false');
  link.emit('pointerdown');assert.equal(hero.dataset.planetInteracting,'true');
  windowEvents.pointercancel();assert.equal(hero.dataset.planetInteracting,'false');
  assert.deepEqual(docEvents,Array(4).fill('bubblelane:planet-interaction'));
});
