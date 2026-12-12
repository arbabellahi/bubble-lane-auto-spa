import { ApiError, type Env } from "./security.ts";
import defaults from "./business-defaults.json" with { type:"json" };

import { isSpecialty, specialtyNames } from "./specialties.ts";

type Hours = {open:string;close:string} | null;
type Service = {price:number|null;enabled:boolean};
type Offer = {percent:number;enabled:boolean};
export type BusinessConfig = {
  menuVersion?:number;
  hours:Hours[]; holidays:string[]; services:Record<string,Service>;
  offers:Record<string,Offer>; extras:Record<string,number>;
};

// Initial values are the menu and schedule already published when this dashboard launched.
// After the first save, reads use the most recent audited revision.
export const initialBusiness:BusinessConfig = defaults;
export const passCancellation = {
  method: "To cancel, call (224) 323-6938 or visit the spa in person during open hours.",
  cutoff: "Ask for the cancellation deadline before activation."
};
export const packageNames = ["Basic Express","Ultimate Express","Silver","Gold","Diamond","Full Detail","Hand Wash","Premium Hand Wash","Dealer Mini","Dealer Full"];
export function isDay(value:unknown):value is string {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+"T12:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10)===value;
}
function dict(value:unknown):Record<string,unknown> {
  if(!value || typeof value!=="object" || Array.isArray(value)) throw new ApiError(400,"Check the business settings.");
  return value as Record<string,unknown>;
}
export function whole(value:unknown,max:number,label:string) {
  if(typeof value!=="number" || !Number.isSafeInteger(value) || value<0 || value>max) throw new ApiError(400,"Check "+label+".");
  return value;
}
function toggle(value:unknown) {
  if(typeof value!=="boolean") throw new ApiError(400,"Check the on/off selections.");
  return value;
}
export function validateConfig(input:unknown):BusinessConfig {
  const data=dict(input);
  if(!Array.isArray(data.hours)||data.hours.length!==7) throw new ApiError(400,"Set hours for all seven days.");
  const hours=data.hours.map(day=>{
    if(day===null) return null;
    const {open,close}=dict(day), time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if(typeof open!=="string"||typeof close!=="string"||!time.test(open)||!time.test(close)||close<=open) throw new ApiError(400,"Closing time must follow opening time.");
    return {open,close};
  });
  if(!Array.isArray(data.holidays)||data.holidays.length>366||!data.holidays.every(isDay)) throw new ApiError(400,"Check the holiday closure dates.");
  const services:BusinessConfig["services"]={}, extras:BusinessConfig["extras"]={}, offers:BusinessConfig["offers"]={};
  for(const [key,original] of Object.entries(initialBusiness.services)) {
    const {price,enabled}=dict(dict(data.services)[key]);
    if (isSpecialty(key) && (original.price === null ? price !== null : typeof price !== "number" || price <= 0)) {
      throw new ApiError(400, original.price === null ? key + " requires an individual quote." : "Enter a positive starting price for " + key + ".");
    }
    services[key]={price:original.price===null && price===null ? null : whole(price,10000000,key+" price"),enabled:toggle(enabled)};
  }
  for(const key of Object.keys(initialBusiness.extras)) extras[key]=whole(dict(data.extras)[key],10000000,key+" price");
  for(const key of Object.keys(initialBusiness.offers)) {
    const {percent,enabled}=dict(dict(data.offers)[key]);
    offers[key]={percent:whole(percent,100,key+" percentage"),enabled:toggle(enabled)};
  }
  return {menuVersion:initialBusiness.menuVersion,hours,holidays:[...new Set(data.holidays as string[])].sort(),services,offers,extras};
}
// Upgrade old saved menus on read. The next owner edit saves the current service list.
export function upgradeServices(config:BusinessConfig, tintAlreadyMoved=false):BusinessConfig {
  const services={...config.services};
  const legacyCoating = services["Ceramic Coating"];
  if ((config.menuVersion ?? 0) < 2) {
    for (const key of ["Hand Wash", "Engine Wash"]) {
      services[key] = {...initialBusiness.services[key], enabled: services[key]?.enabled ?? true};
    }
  }
  // Version 6 replaces the spray bundles with a fixed-price premium hand wash.
  // Preserve availability and honor price changes made after this menu revision.
  if (!services["Premium Hand Wash"] || (config.menuVersion ?? 0) < 6) {
    services["Premium Hand Wash"] = {
      ...initialBusiness.services["Premium Hand Wash"],
      enabled: services["Premium Hand Wash"]?.enabled ?? services["Hand Wash"]?.enabled ?? true
    };
  }
  delete services["Tunnel wash + spray-on ceramic finish"];
  delete services["Hand wash + spray-on ceramic finish"];
  if (legacyCoating && !services["Spray-on Ceramic Finish"]) {
    services["Window Tint"] = {...initialBusiness.services["Window Tint"], enabled: services["Window Tint"]?.enabled ?? true};
  }
  delete services["Spray-on Ceramic Finish"];
  delete services["Ceramic Coating"];
  for (const name of specialtyNames) {
    services[name] ??= {...initialBusiness.services[name]};
  }
  // Version 8 (owner, 2026-12-09): tint starts at $349 for standard film and $549 for ceramic.
  // Only the previous defaults move, so a price the owner set in the dashboard is kept.
  if ((config.menuVersion ?? 0) < 8 && !tintAlreadyMoved) {
    for (const [name, from, to] of [["Window Tint", 29900, 34900], ["Ceramic Window Tint", 49900, 54900]] as const) {
      if (services[name]?.price === from) services[name] = {...services[name], price: to};
    }
  }
  delete services["Remote Starter"];
  delete services["Paint Protection Film"];
  return {...config,services,menuVersion:initialBusiness.menuVersion};
}
// Shown in the dashboard's change history when a release updates the saved menu.
export const MENU_UPDATE_NOTE = "Website update: tint from $349, ceramic tint from $549";
type RevisionRow = {revision:number;config:string;changed_at:string;changed_by:string};
const latestRevision=(env:Env)=>env.DB.prepare("SELECT revision,config,changed_at,changed_by FROM business_revisions ORDER BY revision DESC LIMIT 1")
  .first<RevisionRow>();
export async function readBusiness(env:Env) {
  let row=await latestRevision(env);
  if(!row) return {revision:0,config:initialBusiness,changedAt:null,changedBy:null};
  // When a release changes the menu, the upgraded menu is saved once as a new revision. A dashboard tab
  // or request form opened before the release then gets the usual "reload" answer instead of saving or
  // quoting the old menu. If the save cannot happen yet, the upgraded menu is still served.
  const saved=JSON.parse(row.config) as BusinessConfig;
  if((saved.menuVersion??0)<(initialBusiness.menuVersion??0)){
    // Once this update has been saved, a menu saved later by an older release (after a rollback) is the
    // owner's choice: it is served as saved, without moving prices again or adding another revision.
    if(await env.DB.prepare("SELECT 1 AS done FROM business_revisions WHERE changed_by=? LIMIT 1").bind(MENU_UPDATE_NOTE).first())
      return {revision:row.revision,config:upgradeServices(saved,true),changedAt:row.changed_at,changedBy:row.changed_by};
    try{
      const upgraded=validateConfig(upgradeServices(saved));
      await env.DB.prepare("INSERT OR IGNORE INTO business_revisions (revision,config,changed_by,changed_at) SELECT ?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM business_revisions),0)=?")
        .bind(row.revision+1,JSON.stringify(upgraded),MENU_UPDATE_NOTE,new Date().toISOString(),row.revision).run();
      row=(await latestRevision(env))??row;
    }catch{ console.error("The updated menu could not be saved yet."); }
  }
  return {revision:row.revision,config:upgradeServices(JSON.parse(row.config) as BusinessConfig),changedAt:row.changed_at,changedBy:row.changed_by};
}
export function hoursForDate(config:BusinessConfig,day:string):Hours {
  return isDay(day)&&!config.holidays.includes(day) ? config.hours[new Date(day+"T12:00:00Z").getUTCDay()] : null;
}
const clock=(time:string)=>{
  const [h,m]=time.split(":").map(Number);
  return (h%12||12)+(m?":"+String(m).padStart(2,"0"):"")+(h<12?"am":"pm");
};
// The three appointment windows are clipped to the selected day's actual operating hours.
export function timeWindow(config:BusinessConfig,day:string,window:string,currentTime?:string):string|null {
  if(window==="flexible" && !currentTime) return "Flexible";
  const openDays=config.hours.filter((h):h is NonNullable<Hours>=>h!==null);
  const hours=day?hoursForDate(config,day):openDays.length?{
    open:openDays.map(h=>h.open).sort()[0],close:openDays.map(h=>h.close).sort().at(-1)!
  }:null;
  if(!hours || (currentTime && currentTime >= hours.close)) return null;
  if(window==="flexible") return "Flexible";
  const start=window==="morning"?hours.open:window==="afternoon"?"12:00":"15:00";
  const end=window==="morning"?"12:00":window==="afternoon"?"15:00":hours.close;
  const from=start<hours.open?hours.open:start, to=end>hours.close?hours.close:end;
  return from<to && (!currentTime || currentTime<to) ?clock(from)+"–"+clock(to):null;
}
