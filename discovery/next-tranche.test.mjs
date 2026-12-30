import test from 'node:test';
import assert from 'node:assert/strict';
import {selectNext,checkWorkerBudget} from './next-tranche.mjs';
const now=Date.parse('2026-12-30T12:00:00Z'),old='2026-12-29T11:00:00Z',today='2026-12-30T01:00:00Z',next='2026-12-31T01:00:00Z';
let id=0;
function row(title,extra={}){return {id:String(++id),title,status:'completed',conclusion:'success',branch:'main',event:'push',createdAt:old,startedAt:old,...extra}}
const prefix=Array.from({length:36},(_,i)=>row('Homepage verifier cursor='+i*50));
const complete=[...prefix,row('Homepage tranche cursor=1800 count=300')];
const selected=rows=>selectNext(rows,{now});
test('exact contiguous verified prior prefix and bounded tranche',()=>assert.deepEqual(selected(complete),{status:'ready',cursor:2100,count:300,day:'2026-12-30',attempted_today:0,daily_budget:1200}));
test('overlap, gap, malformed span, non-main, failed prior attempt stop',()=>{
 for(const r of [[...complete,row('Homepage tranche cursor=2000 count=300')],[...complete,row('Homepage tranche cursor=2150 count=300')],[...complete,row('Homepage tranche cursor=garbage')],[...complete,row('Homepage tranche cursor=2100 count=300',{branch:'other'})],[...complete,row('Homepage tranche cursor=2100 count=300',{conclusion:'failure'})]])assert.equal(selected(r).status,'blocked');
});
test('does not dispatch during queued or running worker',()=>{for(const status of ['queued','in_progress','waiting'])assert.equal(selected([...complete,row('Homepage tranche cursor=2100 count=300',{status,conclusion:''})]).status,'idle')});
test('exhaustion and bounded remainder',()=>{
 const rows=Array.from({length:166},(_,i)=>row('Homepage tranche cursor='+i*300+' count=300'));
 assert.equal(selected(rows).count,200);
 assert.deepEqual(selected([...rows,row('Homepage tranche cursor=49800 count=200')]),{status:'finished',cursor:50000});
});
test('any unknown history prefix fails closed',()=>assert.equal(selected([]).status,'blocked'));
test('hard 1200 UTC day budget, no additional dispatch; next UTC day resumes',()=>{
 const recent=Array.from({length:4},(_,i)=>row('Homepage tranche cursor='+(2100+i*300)+' count=300',{createdAt:today,startedAt:today}));
 const rows=[...complete,...recent];assert.deepEqual(selected(rows),{status:'budget_wait',cursor:3300,day:'2026-12-30',attempted_today:1200,daily_budget:1200});
 assert.equal(selectNext(rows,{now:Date.parse(next)}).cursor,3300);
});
test('old 50 batches count toward the same cap and remainder rounded to safe size',()=>{
 const recent=Array.from({length:23},(_,i)=>row('Homepage verifier cursor='+(2100+i*50),{createdAt:today,startedAt:today}));
 const r=selected([...complete,...recent]);assert.equal(r.attempted_today,1150);assert.equal(r.count,50);
});
test('independent worker hard budget and run provenance enforcement',()=>{
 const recent=Array.from({length:3},(_,i)=>row('Homepage tranche cursor='+(2100+i*300)+' count=300',{createdAt:today,startedAt:today}));
 const current=row('Homepage tranche cursor=3000 count=300',{createdAt:today,startedAt:today,status:'in_progress',conclusion:''});
 const rows=[...complete,...recent,current];assert.equal(checkWorkerBudget(rows,{runId:current.id,cursor:3000,count:300,now}).status,'allowed');
 const extra=row('Homepage verifier cursor=3300',{createdAt:today,startedAt:today});
 assert.throws(()=>checkWorkerBudget([...rows,extra],{runId:current.id,cursor:3000,count:300,now}),/daily verification budget/);
 assert.throws(()=>checkWorkerBudget(rows,{runId:'999999999',cursor:3000,count:300,now}),/absent/);
});
