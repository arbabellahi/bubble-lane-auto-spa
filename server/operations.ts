import { ApiError, json, readJSON, textField, type Env } from "./security.ts";
import { initialBusiness, isDay, packageNames, readBusiness, validateConfig, whole } from "./business.ts";
import { specialtyNames } from "./specialties.ts";
import { chicagoDay } from "./bookings.ts";

const conflict=()=>new ApiError(409,"Someone saved a newer version. Reload to review their changes.");
const revision=(v:unknown)=>whole(v,2147483646,"the saved version");

async function business(request:Request,env:Env,actor:string) {
  if(request.method==="GET"){
    const current=await readBusiness(env);
    const history=await env.DB.prepare("SELECT revision,changed_at AS changedAt,changed_by AS changedBy FROM business_revisions ORDER BY revision DESC LIMIT 20").all();
    return json({...current,specialtyNames,history:history.results});
  }
  if(request.method!=="PUT") throw new ApiError(405,"Use the save button.");
  const data=await readJSON(request), expected=revision(data.revision);
  // The dashboard sends back the menu version it loaded. A page loaded before a release that changed the
  // menu must reload first, or it would save the old menu (and its old prices) as the new version.
  const sent=data.config && typeof data.config==="object" && !Array.isArray(data.config) ? (data.config as {menuVersion?:unknown}).menuVersion : undefined;
  if(typeof sent!=="number" || sent<(initialBusiness.menuVersion??0)) throw new ApiError(409,"The price list was updated. Reload to review it before saving.");
  const config=validateConfig(data.config), changedAt=new Date().toISOString();
  const result=await env.DB.prepare("INSERT OR IGNORE INTO business_revisions (revision,config,changed_by,changed_at) SELECT ?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM business_revisions),0)=?")
    .bind(expected+1,JSON.stringify(config),actor,changedAt,expected).run();
  if(!result.meta.changes) throw conflict();
  return json({revision:expected+1,changedAt,changedBy:actor,config});
}

async function daily(request:Request,env:Env,actor:string) {
  const day=new URL(request.url).searchParams.get("day")||chicagoDay();
  if(!isDay(day)||day>chicagoDay()) throw new ApiError(400,"Choose today or an earlier date.");
  if(request.method==="GET"){
    const row=await env.DB.prepare("SELECT day,gross,payments,cash,card,tips,packages,revision FROM daily_close WHERE day=?").bind(day).first<{packages:string}>();
    return json({day,packageNames,entry:row?{...row,packages:JSON.parse(row.packages)}:null});
  }
  if(request.method!=="PUT") throw new ApiError(405,"Use the save button.");
  const data=await readJSON(request), expected=revision(data.revision);
  if(data.day!==day) throw new ApiError(400,"Reopen the date before saving.");
  const gross=whole(data.gross,100000000,"gross sales"), cash=whole(data.cash,100000000,"cash"), card=whole(data.card,100000000,"card sales");
  const tips=whole(data.tips,100000000,"card tips"), payments=whole(data.payments,100000,"the payment count");
  if(cash+card!==gross) throw new ApiError(400,"Cash and card sales must add up to gross sales. Enter card tips separately.");
  const counts=data.packages;
  if(!counts||Array.isArray(counts)||typeof counts!=="object") throw new ApiError(400,"Check cars by package.");
  const packages:Record<string,number>={};
  for(const [key,value] of Object.entries(counts)){
    if(!packageNames.includes(key)) throw new ApiError(400,"Choose a listed package.");
    packages[key]=whole(value,100000,key+" count");
  }
  const values=[gross,payments,cash,card,tips,JSON.stringify(packages),expected+1,new Date().toISOString(),actor];
  const result=expected===0 ? await env.DB.prepare("INSERT OR IGNORE INTO daily_close (gross,payments,cash,card,tips,packages,revision,changed_at,changed_by,day) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind(...values,day).run() : await env.DB.prepare("UPDATE daily_close SET gross=?,payments=?,cash=?,card=?,tips=?,packages=?,revision=?,changed_at=?,changed_by=? WHERE day=? AND revision=?")
    .bind(...values,day,expected).run();
  if(!result.meta.changes) throw conflict();
  return json({day,revision:expected+1});
}

async function staff(request:Request,env:Env,actor:string) {
  if(request.method==="GET") return json({staff:(await env.DB.prepare("SELECT email,role FROM staff_access ORDER BY email").all()).results});
  if(!["PUT","DELETE"].includes(request.method)) throw new ApiError(405,"Unsupported staff action.");
  const data=await readJSON(request),email=textField(data,"email",254,3).toLowerCase();
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||email===request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()||email===env.ADMIN_OWNER_EMAIL?.trim().toLowerCase()) throw new ApiError(400,"Enter the staff member’s ChatGPT sign-in email.");
  if(request.method==="DELETE"){
    await env.DB.prepare("DELETE FROM staff_access WHERE email=?").bind(email).run();
  }else{
    if(data.role!=="manager"&&data.role!=="attendant") throw new ApiError(400,"Choose Manager or Attendant.");
    await env.DB.prepare("INSERT INTO staff_access (email,role,granted_at,granted_by) VALUES (?,?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role,granted_at=excluded.granted_at,granted_by=excluded.granted_by")
      .bind(email,data.role,new Date().toISOString(),actor).run();
  }
  return json({success:true});
}
export async function ownerOperation(path:string,request:Request,env:Env,ownerId:string) {
  const actor=(request.headers.get("oai-authenticated-user-email")||"owner")+" ("+ownerId+")";
  if(path==="/api/admin/business") return business(request,env,actor);
  if(path==="/api/admin/close") return daily(request,env,actor);
  if(path==="/api/admin/staff") return staff(request,env,actor);
  return null;
}
