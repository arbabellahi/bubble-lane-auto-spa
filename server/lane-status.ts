import {hoursForDate,readBusiness,type BusinessConfig} from "./business.ts";
import {ApiError,json,readJSON,type Env} from "./security.ts";

const statuses=["no-wait","short-line","weather"] as const;
type LaneStatus=typeof statuses[number];
type LaneRow={status:LaneStatus;updated_at:string};
const chicago=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});

export function laneTime(now:Date) {
  const parts=Object.fromEntries(chicago.formatToParts(now).map(p=>[p.type,p.value]));
  return {day:parts.year+"-"+parts.month+"-"+parts.day,time:parts.hour+":"+parts.minute};
}
export function publicLane(config:BusinessConfig,row:LaneRow|null,now:Date) {
  const {day,time}=laneTime(now), hours=hoursForDate(config,day);
  if (!hours || time<hours.open || time>=hours.close || !row || !statuses.includes(row.status)) return null;
  const updated=new Date(row.updated_at), age=now.getTime()-updated.getTime();
  if (!Number.isFinite(age) || age<0 || laneTime(updated).day!==day) return null;
  if (row.status!=="weather" && age>=60*60*1000) return null;
  return row.status;
}
async function latest(env:Env,day:string) {
  return env.DB.prepare("SELECT status,updated_at FROM lane_updates WHERE day=?").bind(day).first<LaneRow>();
}
export async function laneResponse(env:Env,staff=false,now=new Date()) {
  const {day}=laneTime(now);
  const [row,current]=await Promise.all([latest(env,day),readBusiness(env)]);
  const status=publicLane(current.config,row,now);
  let validUntil:string|null=null;
  if(status && row) {
    const hours=hoursForDate(current.config,day)!;
    const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
    const untilClose=(minutes(hours.close)-minutes(laneTime(now).time))*60000;
    const closing=now.getTime()-now.getUTCSeconds()*1000-now.getUTCMilliseconds()+untilClose;
    validUntil=new Date(status==="weather"?closing:Math.min(closing,Date.parse(row.updated_at)+3600000)).toISOString();
  }
  return json(staff?{status,selected:row?.status??null,updatedAt:row?.updated_at??null}:{status,validUntil});
}
export async function setLane(request:Request,env:Env,actor:string,now=new Date()) {
  const data=await readJSON(request),status=data.status;
  if(!statuses.some(value=>value===status)) throw new ApiError(400,"Choose a lane status.");
  const {day}=laneTime(now);
  await env.DB.prepare("INSERT INTO lane_updates(day,status,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(day) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at,updated_by=excluded.updated_by WHERE excluded.updated_at >= lane_updates.updated_at").bind(day,status,now.toISOString(),actor).run();
  return laneResponse(env,true,now);
}
