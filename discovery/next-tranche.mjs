import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const TOTAL=50000,COUNT=300,BATCH=50;
export const DAILY_BUDGET=1200;
function span(row){
 const title=String(row.title||'');let m=title.match(/^Homepage verifier cursor=(\d+)$/),start,size;
 if(m){start=Number(m[1]);size=BATCH;}
 else {m=title.match(/^Homepage tranche cursor=(\d+) count=(\d+)$/);if(!m){if(/^Homepage (?:tranche|verifier) cursor=/.test(title))throw Error('malformed attempted span');return null;}start=Number(m[1]);size=Number(m[2]);}
 if(!Number.isSafeInteger(start)||start<0||start%BATCH||!Number.isSafeInteger(size)||size<BATCH||size>COUNT||size%BATCH||start+size>TOTAL)throw Error('invalid attempted span');
 if(row.branch!=='main'||row.event!=='push'&&row.event!=='workflow_dispatch')throw Error('untrusted attempted span');
 const timestamp=row.startedAt||row.createdAt;
 if(typeof timestamp!=='string'||!Number.isFinite(Date.parse(timestamp)))throw Error('missing attempted UTC date');
 return {start,end:start+size,size,day:new Date(timestamp).toISOString().slice(0,10)};
}
const utcDay=now=>new Date(now).toISOString().slice(0,10);
export function selectNext(history,{now=Date.now()}={}){
 const spans=[];let used=0;const day=utcDay(now);
 try {
   for(const row of history) {
     const s=span(row);if(!s)continue;
     if(s.day===day)used+=s.size;
     if(row.status!=='completed')return {status:'idle',reason:'verified worker already active'};
     if(row.conclusion!=='success')return {status:'blocked',reason:'prior attempt did not finish safely',cursor:s.start};
     spans.push(s);
   }
 }catch(e){return {status:'blocked',reason:e.message};}
 spans.sort((a,b)=>a.start-b.start);
 let cursor=0;
 for(const s of spans){if(s.start!==cursor)return {status:'blocked',reason:s.start<cursor?'overlapping prior span':'prior range gap',cursor};cursor=s.end;}
 if(cursor===TOTAL)return {status:'finished',cursor};
 if(cursor===0)return {status:'blocked',reason:'no verified predecessor'};
 const budgetRemaining=Math.max(0,DAILY_BUDGET-used);
 if(budgetRemaining<BATCH)return {status:'budget_wait',cursor,day,attempted_today:used,daily_budget:DAILY_BUDGET};
 return {status:'ready',cursor,count:Math.min(COUNT,TOTAL-cursor,Math.floor(budgetRemaining/BATCH)*BATCH),day,attempted_today:used,daily_budget:DAILY_BUDGET};
}
export function checkWorkerBudget(history,{runId,cursor,count,now=Date.now()}){
 if(!/^\d+$/.test(String(runId))||!Number.isSafeInteger(cursor)||cursor<0||cursor%BATCH||!Number.isSafeInteger(count)||count<BATCH||count>COUNT||count%BATCH||cursor+count>TOTAL)throw Error('invalid worker input');
 const day=utcDay(now);let used=0,found=false;
 for(const row of history){
   const s=span(row);if(!s)continue;
   if(String(row.id)===String(runId)){
      if(s.start!==cursor||s.size!==count||s.day!==day)throw Error('current run/history UTC mismatch');
      found=true;continue;
   }
   if(s.day===day)used+=s.size;
 }
 if(!found)throw Error('current run absent from history');
 if(used+count>DAILY_BUDGET)throw Error('UTC daily verification budget exceeded');
 return {status:'allowed',day,attempted_before:used,requested:count,daily_budget:DAILY_BUDGET};
}
function parse(raw){
 return raw.trim().split('\n').filter(Boolean).map(x=>{
   const [id,title,status,conclusion,branch,event,createdAt,startedAt]=x.split('\t');return {id,title,status,conclusion,branch,event,createdAt,startedAt};
 });
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [mode,file,runId,cursor,count]=process.argv.slice(2);
 const history=parse(await fs.readFile(file,'utf8'));
 if(mode==='select')console.log(JSON.stringify(selectNext(history)));
 else if(mode==='budget')console.log(JSON.stringify(checkWorkerBudget(history,{runId,cursor:Number(cursor),count:Number(count)})));
 else throw Error('usage');
}
