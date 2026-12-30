import test from 'node:test';
import assert from 'node:assert/strict';
import {selectNext} from './next-tranche.mjs';
function row(title,extra={}){return {title,status:'completed',conclusion:'success',branch:'main',event:'push',...extra}}
const prefix=Array.from({length:36},(_,i)=>row('Homepage verifier cursor='+i*50));
const complete=[...prefix,row('Homepage tranche cursor=1800 count=300')];
test('exact contiguous verified prior prefix and bounded tranche',()=>assert.deepEqual(selectNext(complete),{status:'ready',cursor:2100,count:300}));
test('overlap, gap, malformed span, non-main, failed prior attempt stop',()=>{
 for(const r of [[...complete,row('Homepage tranche cursor=2000 count=300')],[...complete,row('Homepage tranche cursor=2150 count=300')],[...complete,row('Homepage tranche cursor=garbage')],[...complete,row('Homepage tranche cursor=2100 count=300',{branch:'other'})],[...complete,row('Homepage tranche cursor=2100 count=300',{conclusion:'failure'})]])assert.equal(selectNext(r).status,'blocked');
});
test('does not dispatch during queued or running worker',()=>{for(const status of ['queued','in_progress','waiting'])assert.equal(selectNext([...complete,row('Homepage tranche cursor=2100 count=300',{status,conclusion:''})]).status,'idle')});
test('exhaustion and bounded remainder',()=>{
 const rows=Array.from({length:166},(_,i)=>row('Homepage tranche cursor='+i*300+' count=300'));
 assert.deepEqual(selectNext(rows),{status:'ready',cursor:49800,count:200});
 assert.deepEqual(selectNext([...rows,row('Homepage tranche cursor=49800 count=200')]),{status:'finished',cursor:50000});
});
test('any unknown history prefix fails closed',()=>assert.equal(selectNext([]).status,'blocked'));
