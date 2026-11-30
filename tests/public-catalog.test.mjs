import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {renderPublicCatalog} from "../server/public-catalog.ts";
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
test("an owner change reaches first HTML, schema, net offer amounts and the request form",()=>{
  const current=structuredClone(config);
  current.services.Gold.price=5301;current.extras.suv=701;
  current.services["Mini Headlight Polish"].price=3700;
  current.services["Ceramic Coating"].price=60000;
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
  assert.match(render("ceramic-coating/index.html",current),/class="hero-price">From \$600\.00/);
  assert.match(render("dealers/index.html",current),/href="\/\?service=Dealer%20%2F%20fleet%20care#request"/);
  const client={exports:{}};
  vm.runInNewContext(readFileSync(new URL("assets/request-flow.js",root),"utf8"),{module:client,BUSINESS_CONFIG:current});
  assert.equal(client.exports.getQuote("Gold","499","BUBBLE10").amount,5102);
  assert.equal(client.exports.validatePreferredDate("2026-12-01","2026-11-30"),"");
  assert.match(client.exports.validatePreferredDate("2026-12-25","2026-11-30"),/closed/);
});
