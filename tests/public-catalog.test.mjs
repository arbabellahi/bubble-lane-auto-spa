import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {renderPublicCatalog} from "../server/public-catalog.ts";
import {upgradeServices,validateConfig} from "../server/business.ts";
import config from "../server/business-defaults.json" with {type:"json"};

const root=new URL("../site/",import.meta.url);
const render=(file,settings)=>renderPublicCatalog(readFileSync(new URL(file,root),"utf8"),settings,"/"+file.replace(/index\.html$/,""));
const schema=html=>JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
test("all public pages render without template markers, including structured data",()=>{
  for(const file of readdirSync(root,{recursive:true}).filter(f=>f.endsWith(".html")&&!f.startsWith("admin/"))){
    const html=render(file,config);
    assert.doesNotMatch(html,/\[\[[a-z]+(?::|\]\])/i,file);
    if(html.includes('type="application/ld+json"'))schema(html);
  }
});
test("older menus keep owner settings and later pricing edits across the specialty change",()=>{
  const saved=structuredClone(config);
  delete saved.services["Tunnel wash + spray-on ceramic finish"];
  saved.services["Ceramic Coating"]={price:null,enabled:true};
  saved.services["Remote Starter"]={price:null,enabled:true};
  saved.services["Paint Protection Film"]={price:null,enabled:true};
  saved.services["Window Tint"]={price:null,enabled:false};
  saved.services.Gold.price=6700;
  const next=upgradeServices(saved);
  assert.equal(next.services.Gold.price,6700);
  assert.equal(next.services["Window Tint"].price,29900);
  assert.equal(next.services["Window Tint"].enabled,false);
  assert.equal(next.services["Tunnel wash + spray-on ceramic finish"].price,3999);
  assert.equal(next.services["Remote Starter"],undefined);
  next.services["Tunnel wash + spray-on ceramic finish"].price=4100;
  assert.equal(upgradeServices(next).services["Tunnel wash + spray-on ceramic finish"].price,4100);
});
test("version 2 ceramic add-ons migrate to the bundle without resetting unrelated prices",()=>{
  const saved=structuredClone(config);
  saved.menuVersion=2;
  delete saved.services["Tunnel wash + spray-on ceramic finish"];
  saved.services["Spray-on Ceramic Finish"]={price:4000,enabled:false};
  saved.services["Hand Wash"].price=4599;
  const next=upgradeServices(saved);
  assert.deepEqual(next.services["Tunnel wash + spray-on ceramic finish"],{price:3999,enabled:false});
  assert.equal(next.services["Hand Wash"].price,4599);
  assert.equal(next.services["Spray-on Ceramic Finish"],undefined);
});
test("an owner change reaches first HTML, schema, net offer amounts and the request form",()=>{
  const current=structuredClone(config);
  current.services.Gold.price=5301;current.extras.suv=701;
  current.services["Mini Headlight Polish"].price=3700;
  current.services["Tunnel wash + spray-on ceramic finish"].price=60000;
  current.services["Window Tint"].enabled=false;
  current.offers.BUBBLE10.percent=15;current.offers.BUBBLE20.enabled=false;
  current.hours[2]={open:"11:00",close:"20:00"};current.holidays=["2026-12-25"];
  const home=render("index.html",current),ld=schema(home);
  assert.match(home,/<option value="Gold">Gold · from \$53\.01<\/option>/);
  assert.match(home,/\$37\.00/);
  assert.match(home,/\$7\.01/);
  assert.match(home,/id="offer-price">\$45\.06</);
  assert.match(home,/Tue 11am–8pm/);assert.match(home,/Holiday closures 2026-12-25/);
  assert.equal(ld.specialOpeningHoursSpecification[0].validFrom,"2026-12-25");
  assert(ld.hasOfferCatalog.itemListElement.some(o=>o.itemOffered.name==="Gold"&&o.price==="53.01"));
  assert(!ld.hasOfferCatalog.itemListElement.some(o=>o.itemOffered.name==="Window Tint"));
  assert.doesNotMatch(home,/<option value="(?:Window Tint|BUBBLE20)">|href="\/window-tint\//);
  assert.match(render("window-tint/index.html",current),/This service is currently unavailable/);
  assert.match(render("ceramic-coating/index.html",current),/class="hero-price">\$600\.00 total/);
  assert.match(render("dealers/index.html",current),/href="\/\?service=Dealer%20%2F%20fleet%20care#request"/);
  const client={exports:{}};
  vm.runInNewContext(readFileSync(new URL("assets/request-flow.js",root),"utf8"),{module:client,BUSINESS_CONFIG:current});
  assert.equal(client.exports.getQuote("Gold","499","BUBBLE10").amount,5102);
  assert.equal(client.exports.validatePreferredDate("2026-12-01","2026-11-30"),"");
  assert.match(client.exports.validatePreferredDate("2026-12-25","2026-11-30"),/closed/);
});

test("hand ceramic bundle reaches existing menus, public prices, booking links and schema",()=>{
  const key="Hand wash + spray-on ceramic finish";
  const saved=structuredClone(config);
  delete saved.services[key];
  saved.menuVersion=3;
  const current=upgradeServices(saved);
  assert.deepEqual(current.services[key],{price:6900,enabled:true});
  current.services[key].price=7100;
  assert.equal(upgradeServices(current).services[key].price,7100);
  const home=render("index.html",current);
  assert.ok(home.includes('<option value="'+key+'">'+key+' · $71.00 total</option>'));
  const detail=render("ceramic-coating/index.html",current);
  assert.ok(detail.includes('href="/?service='+encodeURIComponent(key)+'#request"'));
  assert.ok(schema(detail)["@graph"][0].offers.some(o=>o.itemOffered.name===key && o.price==="71.00"));
  current.services[key].enabled=false;
  assert.ok(!render("index.html",current).includes('<option value="'+key+'">'));
  assert.ok(!render("ceramic-coating/index.html",current).includes('href="/?service='+encodeURIComponent(key)+'#request"'));
});

test("premium hand wash upgrades existing settings without pricing it or replacing owner edits",()=>{
  const saved=structuredClone(config);
  saved.menuVersion=4;
  delete saved.services["Premium Hand Wash"];
  saved.services["Hand Wash"]={price:4599,enabled:false};
  saved.services["Hand wash + spray-on ceramic finish"].price=7100;
  saved.hours[1]={open:"10:30",close:"16:30"};
  saved.holidays=["2026-12-25"];
  const snapshot=structuredClone(saved),current=upgradeServices(saved);
  assert.deepEqual(saved,snapshot);
  assert.deepEqual(current.services["Premium Hand Wash"],{price:null,enabled:false});
  for(const [name,service] of Object.entries(saved.services))assert.deepEqual(current.services[name],service);
  assert.deepEqual(current.hours,snapshot.hours);
  assert.deepEqual(current.holidays,snapshot.holidays);
  current.services["Premium Hand Wash"]={price:5700,enabled:true};
  assert.deepEqual(upgradeServices(current).services["Premium Hand Wash"],{price:5700,enabled:true});
});

test("premium hand wash stays quote-only across public copy, request form and schema until owner sets a price",()=>{
  const name="Premium Hand Wash",current=structuredClone(config);
  let home=render("index.html",current),detail=render("auto-detailing/index.html",current);
  assert.ok(home.includes('<option value="'+name+'">'+name+' · Quoted per vehicle</option>'));
  assert.ok(detail.includes('href="/?service=Premium%20Hand%20Wash#request"'));
  assert.match(detail,/3D Wash N Wax car shampoo/);
  assert.match(detail,/does not include a separate spray-on ceramic finish/);
  const offer=schema(detail)["@graph"][0].offers.find(o=>o.itemOffered.name===name);
  assert.ok(offer);
  assert.equal(Object.hasOwn(offer,"price"),false);
  assert.equal(Object.hasOwn(offer,"priceCurrency"),false);
  current.services[name].price=5700;
  const valid=validateConfig(current);
  home=render("index.html",valid);detail=render("auto-detailing/index.html",valid);
  assert.ok(home.includes('<option value="'+name+'">'+name+' · From $57.00</option>'));
  assert.equal(schema(detail)["@graph"][0].offers.find(o=>o.itemOffered.name===name).price,"57.00");
  current.services[name].enabled=false;
  assert.ok(!render("index.html",current).includes('<option value="'+name+'">'));
  assert.ok(!render("auto-detailing/index.html",current).includes('href="/?service=Premium%20Hand%20Wash#request"'));
  assert.ok(!schema(render("index.html",current)).hasOfferCatalog.itemListElement.some(o=>o.itemOffered.name===name));
});
