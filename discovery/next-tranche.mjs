import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const TOTAL=50000,COUNT=300,BATCH=50;
export function selectNext(history){
  const spans=[];
  for(const row of history) {
    const title=String(row.title||'');let m=title.match(/^Homepage verifier cursor=(\d+)$/),start,size;
    if(m){start=Number(m[1]);size=BATCH;}
    else {m=title.match(/^Homepage tranche cursor=(\d+) count=(\d+)$/);if(!m){if(/^Homepage (?:tranche|verifier) cursor=/.test(title))return {status:'blocked',reason:'malformed attempted span'};continue;}start=Number(m[1]);size=Number(m[2]);}
    if(!Number.isSafeInteger(start)||start<0||start%BATCH||!Number.isSafeInteger(size)||size<BATCH||size>COUNT||size%BATCH||start+size>TOTAL)return {status:'blocked',reason:'invalid attempted span'};
    if(row.branch!=='main'||row.event!=='push'&&row.event!=='workflow_dispatch')return {status:'blocked',reason:'untrusted attempted span'};
    if(row.status!=='completed')return {status:'idle',reason:'verified worker already active'};
    if(row.conclusion!=='success')return {status:'blocked',reason:'prior attempt did not finish safely',cursor:start};
    spans.push({start,end:start+size});
  }
  spans.sort((a,b)=>a.start-b.start);
  let cursor=0;
  for(const s of spans){if(s.start!==cursor)return {status:'blocked',reason:s.start<cursor?'overlapping prior span':'prior range gap',cursor};cursor=s.end;}
  if(cursor===TOTAL)return {status:'finished',cursor};
  if(cursor===0)return {status:'blocked',reason:'no verified predecessor'};
  return {status:'ready',cursor,count:Math.min(COUNT,TOTAL-cursor)};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const raw=(await fs.readFile(process.argv[2],'utf8')).trim().split('\n').filter(Boolean);
  const history=raw.map(x=>{const [title,status,conclusion,branch,event]=x.split('\t');return {title,status,conclusion,branch,event};});
  const result=selectNext(history);
  console.log(JSON.stringify(result));
}
