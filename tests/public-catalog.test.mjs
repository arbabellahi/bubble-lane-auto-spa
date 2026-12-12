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
  assert.equal(next.services["Window Tint"].price,34900);
  assert.equal(next.services["Window Tint"].enabled,false);
  assert.equal(next.services["Tunnel wash + spray-on ceramic finish"],undefined);
  assert.equal(next.services["Remote Starter"],undefined);
});
test("version 8 moves tint to $349 and $549 once and keeps prices the owner set",()=>{
  const saved=structuredClone(config);
  saved.menuVersion=7;
  saved.services["Window Tint"]={price:29900,enabled:true};
  saved.services["Ceramic Window Tint"]={price:49900,enabled:false};
  saved.services["One-Step Paint Correction"]={price:49900,enabled:true};
  const next=upgradeServices(saved);
  assert.deepEqual(next.services["Window Tint"],{price:34900,enabled:true});
  assert.deepEqual(next.services["Ceramic Window Tint"],{price:54900,enabled:false});
  assert.equal(next.services["One-Step Paint Correction"].price,49900,"paint correction shares the old number but is not tint");
  assert.equal(next.menuVersion,8);
  assert.equal(saved.services["Window Tint"].price,29900,"the saved revision itself is not changed");
  const custom=structuredClone(saved); custom.services["Window Tint"].price=31900;
  assert.equal(upgradeServices(custom).services["Window Tint"].price,31900,"a price the owner chose is kept");
  // Once the owner saves at version 8, even a deliberate return to the old price is kept.
  const chosen=validateConfig({...next,services:{...next.services,"Window Tint":{price:29900,enabled:true}}});
  assert.equal(chosen.menuVersion,8);
  assert.equal(upgradeServices(chosen).services["Window Tint"].price,29900);
});
test("starting prices are given to search engines as a minimum price, fixed prices as a price",()=>{
  const home=schema(render("index.html",config));
  const offer=name=>home.hasOfferCatalog.itemListElement.find(item=>item.itemOffered.name===name);
  for(const name of ["Window Tint","Full Detail","Hand Wash","Engine Wash"]){
    assert.equal(offer(name).price,undefined,name);
    assert.equal(offer(name).priceSpecification.minPrice,config.services[name].price/100,name);
  }
  assert.equal(offer("Window Tint").priceSpecification.minPrice,349);
  assert.deepEqual([offer("Gold").price,offer("Mini Headlight Polish").price,offer("Regular Headlight Restoration").price],["49.99","49.99","59.99"]);
});
test("version 2 spray add-ons are retired without resetting unrelated prices",()=>{
  const saved=structuredClone(config);
  saved.menuVersion=2;
  delete saved.services["Tunnel wash + spray-on ceramic finish"];
  saved.services["Spray-on Ceramic Finish"]={price:4000,enabled:false};
  saved.services["Hand Wash"].price=4599;
  const next=upgradeServices(saved);
  assert.equal(next.services["Tunnel wash + spray-on ceramic finish"],undefined);
  assert.equal(next.services["Hand Wash"].price,4599);
  assert.equal(next.services["Spray-on Ceramic Finish"],undefined);
});
test("an owner change reaches first HTML, schema, net offer amounts and the request form",()=>{
  const current=structuredClone(config);
  current.services.Gold.price=5301;current.extras.suv=701;
  current.services["Mini Headlight Polish"].price=3700;
  current.services["Premium Hand Wash"].price=6000;
  current.services["Window Tint"].enabled=false;
  current.services["Ceramic Window Tint"].enabled=false;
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
  assert.ok(render("auto-detailing/index.html",current).includes("$60.00 <small>total</small>"));
  assert.match(render("dealers/index.html",current),/href="\/\?service=Dealer%20%2F%20fleet%20care#request"/);
  const client={exports:{}};
  vm.runInNewContext(readFileSync(new URL("assets/request-flow.js",root),"utf8"),{module:client,BUSINESS_CONFIG:current});
  assert.equal(client.exports.getQuote("Gold","499","BUBBLE10").amount,5102);
  assert.equal(client.exports.validatePreferredDate("2026-12-01","2026-11-30"),"");
  assert.match(client.exports.validatePreferredDate("2026-12-25","2026-11-30"),/closed/);
});

test("existing menus gain the premium price once and retire standalone spray services",()=>{
  const saved=structuredClone(config);
  saved.menuVersion=5;
  saved.services["Premium Hand Wash"]={price:null,enabled:false};
  saved.services["Hand wash + spray-on ceramic finish"]={price:6900,enabled:true};
  saved.services["Tunnel wash + spray-on ceramic finish"]={price:3999,enabled:true};
  saved.services["Hand Wash"].price=4599;
  saved.holidays=["2026-12-25"];
  const current=upgradeServices(saved);
  assert.deepEqual(current.services["Premium Hand Wash"],{price:5999,enabled:false});
  assert.equal(current.services["Hand Wash"].price,4599);
  assert.deepEqual(current.holidays,saved.holidays);
  assert.ok(Object.keys(current.services).every(name=>!name.includes("spray-on")));
  assert.equal(saved.services["Hand wash + spray-on ceramic finish"].price,6900);
  current.services["Premium Hand Wash"]={price:5700,enabled:true};
  assert.deepEqual(upgradeServices(current).services["Premium Hand Wash"],{price:5700,enabled:true});
});

test("premium price and inclusions agree on both public pages, in the form and in schema",()=>{
  const name="Premium Hand Wash", current=structuredClone(config);
  const home=render("index.html",current);
  assert.ok(home.includes('<option value="Premium Hand Wash">Premium Hand Wash · $59.99 total</option>'));
  for(const file of ["index.html","auto-detailing/index.html"]){
    const html=render(file,current);
    assert.ok(html.includes("$59.99 <small>total</small>"));
    assert.ok(html.includes('href="/?service=Premium%20Hand%20Wash#request"'));
    assert.match(html,/3D Wash N Wax car shampoo, then follow with a ceramic wash/);
    assert.doesNotMatch(html,/spray-on ceramic finish/i);
  }
  const offers=schema(render("auto-detailing/index.html",current))["@graph"][0].offers;
  assert.equal(offers.find(o=>o.itemOffered.name===name).price,"59.99");
  current.services[name].enabled=false;
  assert.ok(!render("index.html",validateConfig(current)).includes('<option value="'+name+'">'));
  assert.ok(!render("auto-detailing/index.html",current).includes('href="/?service=Premium%20Hand%20Wash#request"'));
});

test("specialty cards, schema and request form use the owner's current prices and quote policy", () => {
  const settings = structuredClone(config);
  settings.services["Window Tint"].enabled = false;
  settings.services["One-Step Paint Correction"].price = 52500;
  const home = render("index.html", settings);
  const catalog = JSON.parse(home.match(/id="business-catalog">([\s\S]*?)<\/script>/)[1]);
  const client = {exports:{}};
  vm.runInNewContext(readFileSync(new URL("assets/request-flow.js", root), "utf8"), {module:client, BUSINESS_CONFIG:catalog});
  for (const [service, price] of Object.entries({"Ceramic Window Tint":549, "One-Step Paint Correction":525, "Two-Step Paint Correction":999, "Ceramic Coatings":null})) {
    const estimate = price === null ? "Quote required" : "Starting at $" + price;
    const file = service === "Ceramic Window Tint" ? "window-tint/index.html" : "auto-detailing/index.html";
    const page = render(file, settings);
    assert.ok(page.includes('href="/?service=' + encodeURIComponent(service) + '#request"'));
    assert.ok(page.includes('<p class="specialty-rate">' + (price === null ? "Request a Quote" : estimate) + '</p>'));
    // The home price board lists the same starting prices in whole dollars.
    const board = home.slice(home.indexOf('id="specialty"'), home.indexOf('</section>', home.indexOf('id="specialty"')));
    if (service === "Ceramic Window Tint") assert.match(board, /<small>(?:<span hidden>[^<]*<\/span>)?<span><span hidden> · <\/span>ceramic from \$549<\/span><\/small>/, "ceramic tint stays listed when standard film is off");
    // Each paint-correction row opens its own request with its own starting price.
    if (service === "One-Step Paint Correction") assert.match(board, /data-request="One-Step Paint Correction"><span>One-step paint correction<small>[^<]+<\/small><\/span><b><small class="pre">from<\/small>\$525<\/b>/);
    if (service === "Two-Step Paint Correction") assert.match(board, /data-request="Two-Step Paint Correction"><span>Two-step paint correction<small>[^<]+<\/small><\/span><b><small class="pre">from<\/small>\$999<\/b>/);
    if (service === "Ceramic Coatings") assert.match(board, /href="\/\?service=Ceramic%20Coatings#request" data-request="Ceramic Coatings"><span>Ceramic coating<small>[^<]*<\/small><\/span><b>Quote<\/b>/);
    const offer = schema(home).hasOfferCatalog.itemListElement.find(item => item.itemOffered.name === service);
    assert.equal(offer.price, undefined);
    assert.equal(offer.priceSpecification?.minPrice, price ?? undefined);
    for (const size of ["0", "499", "999"]) {
      const quote = client.exports.getQuote(service, size, "BUBBLE10", true);
      assert.equal(quote.display, estimate);
      assert.equal(quote.discount, 0);
      assert.equal(quote.supplement, 0);
      assert.ok(quote.couponError);
    }
  }
  assert.doesNotMatch(home, /<option value="Window Tint">/);
  assert.match(home, /<option value="Ceramic Window Tint">/);
  // With standard film off, the board keeps the tint row for ceramic film only.
  assert.match(home, /<li><a class="menu-link" href="\/window-tint\/"><span>Window tint<small><span hidden>Standard film from [^<]*<\/span>/);
});

test("each paint-correction action survives independently and engine base choices honor the menu",()=>{
  for(const disabled of ["One-Step Paint Correction","Two-Step Paint Correction"]){
    const settings=structuredClone(config);
    settings.services[disabled].enabled=false;
    settings.services["Basic Express"].enabled=false;
    settings.offers.BUBBLE10.enabled=settings.offers.BUBBLE20.enabled=false;
    const html=render("index.html",settings);
    const other=disabled.startsWith("One")?"Two-Step Paint Correction":"One-Step Paint Correction";
    assert.ok(html.includes('data-request="'+other+'"'));
    assert.ok(!html.includes('data-request="'+disabled+'"'));
    assert.ok(!html.includes('<option value="Basic Express"'));
    assert.ok(html.includes('<option value="Ultimate Express" data-engine-base'));
    assert.ok(html.includes('data-offers="no"'));
  }
  // A quote-only price reads "Quote", never "from Quote".
  const quoted=structuredClone(config);
  quoted.services["One-Step Paint Correction"].price=null;
  const row=render("index.html",quoted).match(/<li><a class="menu-link"[^>]*data-request="One-Step Paint Correction">[\s\S]*?<\/li>/)[0];
  assert.match(row,/<b>Quote<\/b>/);
  assert.doesNotMatch(row,/from<\/small>Quote/);
});
