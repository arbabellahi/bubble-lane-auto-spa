import {engineNotice} from "./engine-notice.ts";
import { passCancellation, timeWindow, type BusinessConfig } from "./business.ts";

import { isSpecialty, specialtyCatalog, specialtyCards, specialtyEstimate, specialtyNames, specialtyServices, specialtyNote, quoteConfirmation } from "./specialties.ts";
import { handWashSpread } from "./hand-wash-markup.ts";
import { expandPartials } from "./partials.ts";

const groups:Record<string,string[]> = {
  engineBases:["Basic Express","Ultimate Express","Silver","Gold","Diamond","Full Detail","Hand Wash","Premium Hand Wash"],
  inside:["Silver","Gold","Diamond"], express:["Basic Express","Ultimate Express"],
  detail:["Full Detail","Hand Wash","Premium Hand Wash"], handWash:["Hand Wash","Premium Hand Wash"], headlights:["Mini Headlight Polish","Regular Headlight Restoration"],
  monthly:["Basic Monthly","Ultimate Monthly","Silver Monthly","Gold Monthly","Diamond Monthly"],
  paintCare:specialtyNames.filter(name => name !== "Ceramic Window Tint"),
  monthlyExterior:["Basic Monthly","Ultimate Monthly"],monthlyInside:["Silver Monthly","Gold Monthly","Diamond Monthly"],
  specialtyMenu:["Mini Headlight Polish","Regular Headlight Restoration","Engine Wash","Window Tint",...specialtyNames],
  tint:["Window Tint","Ceramic Window Tint"], paintCorrection:["One-Step Paint Correction","Two-Step Paint Correction"],
};
const pages:Record<string,string[]> = {
  "express-wash":groups.express, "inside-out-car-wash":groups.inside,"memberships":groups.monthly,
  "auto-detailing":[...groups.detail, ...specialtyNames.filter(name => name !== "Ceramic Window Tint")],"headlight-restoration":groups.headlights,"engine-wash":["Engine Wash"],
  "window-tint":["Window Tint", "Ceramic Window Tint"],
  "dealers":["Dealer / fleet care"]
};
const dayNames=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const asJson=(data:unknown)=>JSON.stringify(data).replace(/</g,"\\u003c");
const dollars=(cents:number)=>"$"+(cents/100).toFixed(2);
// Whole-dollar prices read as "$349" on the price board; others keep their cents.
const shortDollars=(cents:number)=>cents%100===0?"$"+cents/100:dollars(cents);
// Shown on the pages as "from" or "starting" prices, so structured data gives them as a minimum price.
const startingPrices = new Set(["Full Detail","Hand Wash","Engine Wash","Window Tint"]);
const serviceDescriptions:Record<string,string> = {
  "Engine Wash":"Engine-bay cleaning add-on starting price. Vehicle inspection and approval of the final price are required.",
  "Hand Wash":"Exterior hand wash starting price. Staff confirms the price for the vehicle’s size and condition before work.",
  "Premium Hand Wash":"Exterior hand wash with 3D Wash N Wax followed by a ceramic wash. Both steps are included in the package price.",
  "Window Tint":"Starting price. Final quote depends on vehicle and film."
};
function clock(t:string) {
  const [h,m]=t.split(":").map(Number);
  return (h%12||12)+(m?":"+String(m).padStart(2,"0"):"")+(h<12?"am":"pm");
}
function schedule(c:BusinessConfig) {
  const grouped=new Map<string,string[]>();
  for(const i of [1,2,3,4,5,6,0]) {
    const d=c.hours[i], range=d?clock(d.open)+"–"+clock(d.close):"Closed";
    grouped.set(range,[...(grouped.get(range)||[]),dayNames[i].slice(0,3)]);
  }
  const rows=[...grouped.entries()].map(([range,days])=>[days.join(", "),range]);
  if(c.holidays.length) rows.push(["Holiday closures",c.holidays.join(", ")]);
  return rows;
}
export function renderPublicCatalog(template:string,c:BusinessConfig,pathname:string,revision=0):string {
  const slug=pathname.split("/").filter(x=>x!=="index.html"&&x).join("/");
  const available=(key:string)=>(groups[key]||pages[key]||[key]).some(k=>c.services[k]?.enabled||c.offers[k]?.enabled);
  const onPrice=(key:string)=>c.services[key]?.enabled ? c.services[key].price : null;
  const rows=schedule(c);
  function token(_:string,op:string,key:string):string {
    const n=onPrice(key), regular=n==null?null:n;
    const offer=c.offers[key?.endsWith(" Monthly")?"BUBBLE20":"BUBBLE10"];
    const discount=regular===null||isSpecialty(key)||!offer?.enabled?0:Math.round(regular*offer.percent/100);
    switch(op) {
      case "hours": return rows.map(([d,t])=>d+" "+t).join(" · ");
      case "hoursList": return rows.map(([d,t])=>"<div><span>"+d+"</span><strong>"+t+"</strong></div>").join("");
      case "passCancellation": return passCancellation.method.replace("(224) 323-6938", '<a href="tel:+12243236938">(224) 323-6938</a>') + " " + passCancellation.cutoff;
      case "offersEnabled": return Object.values(c.offers).some(offer => offer.enabled) ? "yes" : "no";
      case "engineRisk": return engineNotice.text;
      case "engineVersion": return engineNotice.version;
      case "window": return timeWindow(c,"",key)||"Unavailable";
      case "monthLabel": return c.offers.BUBBLE20?.enabled?"FIRST MONTH WITH BUBBLE20":"MONTHLY RATE";
      case "extra": return dollars(c.extras[key]);
      case "percent": return String(c.offers[key]?.percent??0);
      case "specialtyPrice": return !available(key) ? "Currently unavailable" : regular === null ? "Request a Quote" : specialtyEstimate(regular);
      case "price": return regular===null?(c.services[key]?.enabled?"By quote":"Unavailable"):dollars(regular);
      case "short": return regular===null?(c.services[key]?.enabled?"Quote":"Unavailable"):shortDollars(regular);
      case "fromShort": return regular===null?(c.services[key]?.enabled?"Quote":"Unavailable"):'<small class="pre">from</small>'+shortDollars(regular);
      case "quote": return !available(key)?"Currently unavailable":regular===null?"Quoted per vehicle":"From "+dollars(regular);
      case "optional": return regular===null?"":"From "+dollars(regular)+".";
      case "minimumShort": {
        const amounts=groups[key].map(onPrice).filter((v):v is number=>typeof v==="number");
        return amounts.length?shortDollars(Math.min(...amounts)):"Unavailable";
      }
      case "minimum": {
        const amounts=groups[key].map(onPrice).filter((v):v is number=>typeof v==="number");
        return amounts.length?dollars(Math.min(...amounts)):"Unavailable";
      }
      case "first": return regular===null?"Unavailable":dollars(regular-discount);
      case "discount": return dollars(discount);
      case "savings": {
        const single=key.replace(" Monthly","").replace(/^(Basic|Ultimate)$/,"$1 Express");
        const unit=onPrice(single);
        return regular===null||unit==null?"—":dollars(Math.max(0,unit*4-regular));
      }
      case "hide": return available(key)?"":" hidden";
      case "promotion": return c.offers[key]?.enabled?(c.offers[key].percent+"% off "+(key==="BUBBLE20"?"your first month":"your first eligible wash or detail")):"Standard pricing applies";
      default: throw new Error("Unknown business template field "+op);
    }
  }
  let html=expandPartials(template)
    .replace("<!--specialty-home-->", () => specialtyCards(c, specialtyNames))
    .replace("<!--specialty-paint-->", () => specialtyCards(c, specialtyNames.filter(name => name !== "Ceramic Window Tint")))
    .replace("<!--specialty-tint-->", () => specialtyCards(c, ["Ceramic Window Tint"]))
    .replace("<!--specialty-options-->", () => specialtyNames.filter(name => c.services[name]?.enabled).map(name =>
      `<option value="${name}">${name} · ${specialtyEstimate(c.services[name].price)}</option>`).join("\n"))
    .replace("<!--hand-wash-spread-->", handWashSpread).replace(/\[\[([A-Za-z]+)(?::([^\]]+))?\]\]/g,token);
  html=html.replace(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,(_,json)=>{
    const data=JSON.parse(json);
    const nodes=data["@graph"]||[data];
    for(const node of nodes) {
      if(node["@type"]==="AutoWash"){
        node.openingHoursSpecification=c.hours.flatMap((h,i)=>h?[{"@type":"OpeningHoursSpecification",dayOfWeek:dayNames[i],opens:h.open,closes:h.close}]:[]);
        if(c.holidays.length)node.specialOpeningHoursSpecification=c.holidays.map(day=>({"@type":"OpeningHoursSpecification",validFrom:day,validThrough:day,opens:"00:00",closes:"00:00"}));
      }
      const names=node["@type"]==="AutoWash"?Object.keys(c.services):node["@type"]==="Service"?pages[slug]||[]:[];
      const offers=names.filter(name=>c.services[name]?.enabled&&(c.services[name].price!==null||isSpecialty(name)||name==="Premium Hand Wash")).map(name=>({
        "@type":"Offer",
        ...(isSpecialty(name) ? (c.services[name].price === null ? {description:"Request a Quote"} : {
          description:specialtyEstimate(c.services[name].price),
          priceSpecification:{"@type":"PriceSpecification",minPrice:c.services[name].price! / 100,priceCurrency:"USD"}
        }) : c.services[name].price===null?{description:"Price quoted for the vehicle before work."}
          : startingPrices.has(name)?{priceSpecification:{"@type":"PriceSpecification",minPrice:c.services[name].price!/100,priceCurrency:"USD"}}
          : {price:(c.services[name].price!/100).toFixed(2),priceCurrency:"USD"}),
        itemOffered:{"@type":"Service",name,...(isSpecialty(name) ? {description:specialtyServices[name].description} : serviceDescriptions[name]?{description:serviceDescriptions[name]}:{})}
      }));
      if(node["@type"]==="AutoWash")node.hasOfferCatalog={"@type":"OfferCatalog",name:"Wash and detailing menu",itemListElement:offers};
      else if(offers.length)node.offers=offers;
    }
    return '<script type="application/ld+json">'+asJson(data)+'</script>';
  });
  // A search snippet must never quote a price for something that is switched off.
  html=html.replace(/(<meta (?:name="(?:twitter:)?description"|property="og:description") content=")([^"]*)(">)/g,(tag,open,text,close)=>
    /Unavailable/.test(text)?open+"Car wash and auto detailing at 731 S Addison Rd, Addison, IL. See current services and prices, and request a time."+close:tag);
  html=html.replace(/<option\b[^>]*value="([^"]+)"[^>]*>[\s\S]*?<\/option>/g,(option,key)=>
    ((key in c.services || key in c.offers)&&!available(key))?"":option);
  html=html.replace(/ data-coupon="(BUBBLE\d+)"/g,(attr,key)=>available(key)?attr:"");
  // Keep off-menu service pages reachable from bookmarks, with a clear availability notice.
  if(pages[slug]&&!pages[slug].some(available)) html=html.replace(/(<h1\b[^>]*>[\s\S]*?<\/h1>)/,"$1<p>This service is currently unavailable.</p>");
  html=html.replace(/<a\b[^>]*href="([^"]+)"[^>]*>[\s\S]*?<\/a>/g,(tag,href)=>{
    const s=/[?&]service=([^&#]+)/.exec(href);
    if(s&&!available(decodeURIComponent(s[1])))return "";
    const dest=href.match(/^\/([^/#?]+)\/(?:#.*)?$/)?.[1];
    if(dest&&pages[dest]&&!available(dest))return "";
    return tag.replace(/&amp;coupon=(BUBBLE\d+)/g,(param,code)=>available(code)?param:"");
  });
  const hasCalculator = html.includes("<!--pass-savings-->");
  if (hasCalculator) {
    const choosePlan = slug === "memberships";
    html = html.replace("<!--pass-savings-->", available("monthly") ? `
      <section class="pass-calculator" id="pass-savings" aria-labelledby="pass-savings-heading" hidden>
        <h3 id="pass-savings-heading">What would I spend each month?</h3>
        ${choosePlan ? '<label class="pass-plan-label">Monthly pass <select id="savings-plan"></select></label>' : ''}
        <label for="savings-visits">I wash <b id="savings-count">4 times</b> a month</label>
        <div class="pass-range"><span aria-hidden="true">1</span><input id="savings-visits" type="range" min="1" max="8" step="1" value="4"><span aria-hidden="true">8</span></div>
        <div aria-live="polite" aria-atomic="true">
          <dl class="pass-totals"><div><dt>Pay per wash</dt><dd id="savings-single">—</dd></div><div><dt>With the pass at renewal</dt><dd id="savings-pass">—</dd></div></dl>
          <p id="savings-difference" class="pass-difference"></p><p id="savings-terms"></p><p id="savings-first" hidden></p>
        </div>
      </section>` : "");
  }
  const calculatorAsset = hasCalculator ? '<script type="module" src="/assets/pass-savings.js"></script>' : '';
  return html.replace("</head>",()=>'<script type="application/json" id="business-catalog">'+asJson({...c,revision,specialtyQuotes:specialtyCatalog(c),specialtyNote,quoteConfirmation,passCancellation:passCancellation.method+" "+passCancellation.cutoff})+'</script>'+calculatorAsset+'</head>');
}