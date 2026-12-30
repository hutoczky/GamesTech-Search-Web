import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readSeeds,batch,SEED_SHA,SOURCE} from './verify-homepages.mjs';
export const BATCH_SIZE=50, MAX_COUNT=300, TOTAL=50000;
const sha=x=>createHash('sha256').update(x).digest('hex');
export function validateState(state) {
  const {cursor,count,seedArtifact,seedDigest,batchSize}=state;
  assert.equal(seedArtifact,18175609203); assert.equal(seedDigest,SEED_SHA); assert.equal(batchSize,BATCH_SIZE);
  assert(Number.isSafeInteger(cursor)&&cursor>=0&&cursor%50===0);
  assert(Number.isSafeInteger(count)&&count>=50&&count<=MAX_COUNT&&count%50===0&&cursor+count<=TOTAL);
  return {cursor,count};
}
export function guard(state,runId,history) {
  const {cursor,count}=validateState(state);let previous=cursor===0;
  for(const row of history) {
    if(String(row.id)===String(runId))continue;
    let m=row.title.match(/^Homepage verifier cursor=(\d+)$/),start,size;
    if(m){start=Number(m[1]);size=50;}
    else {
      m=row.title.match(/^Homepage tranche cursor=(\d+) count=(\d+)$/);
      if(!m){assert(!/^Homepage (?:tranche|verifier) cursor=/.test(row.title),'Malformed prior run title');continue}
      start=Number(m[1]);size=Number(m[2]);
    }
    assert(Number.isSafeInteger(start)&&start%50===0&&start>=0&&Number.isSafeInteger(size)&&size>=50&&size<=MAX_COUNT&&size%50===0&&start+size<=TOTAL,'Malformed prior span');
    assert(start+size<=cursor||start>=cursor+count,'Prior attempt overlaps this range');
    if(start+size===cursor&&row.status==='completed'&&row.conclusion==='success')previous=true;
  }
  assert(previous,'No completed successful predecessor');return {cursor,count};
}
export async function executeTranche(rows,state,out,runBatch=batch){
  const {cursor,count}=validateState(state);assert.equal(rows.length,TOTAL);
  await fs.mkdir(out,{recursive:false});const batches=[];
  for(let offset=0;offset<count;offset+=BATCH_SIZE){
    const c=cursor+offset;const result=await runBatch(rows,c,BATCH_SIZE);
    assert.equal(result.summary.cursor,c);assert.equal(result.summary.next_cursor,c+BATCH_SIZE);
    assert.equal(result.summary.attempted,BATCH_SIZE);assert.equal(result.records.length+result.skips.length,BATCH_SIZE);
    const expected=rows.slice(c,c+BATCH_SIZE).map(x=>x.domain).sort();
    assert.deepEqual([...result.records,...result.skips].map(x=>x.domain).sort(),expected);
    for(const row of result.records){assert(row.robots_checked===true&&row.https_verified===true&&row.title?.trim()&&new URL(row.url).protocol==='https:');}
    const dir=path.join(out,'cursor-'+c);await fs.mkdir(dir);
    const files={'verified-homepages.jsonl':result.records.map(x=>JSON.stringify(x)).join('\n')+(result.records.length?'\n':''),'skipped-seeds.jsonl':result.skips.map(x=>JSON.stringify(x)).join('\n')+(result.skips.length?'\n':''),'summary.json':JSON.stringify(result.summary,null,2)+'\n'};
    for(const [name,v] of Object.entries(files))await fs.writeFile(path.join(dir,name),v,{flag:'wx'});
    const hashes=Object.entries(files).map(([name,v])=>sha(v)+'  '+name).join('\n')+'\n';
    await fs.writeFile(path.join(dir,'SHA256SUMS'),hashes,{flag:'wx'});
    batches.push({cursor:c,next_cursor:c+50,verified:result.records.length,skipped:result.skips.length,sha256sums:sha(hashes)});
  }
  const manifest={schema:1,source:SOURCE,seed_sha256:SEED_SHA,cursor,next_cursor:cursor+count,attempted:count,verified:batches.reduce((a,x)=>a+x.verified,0),batches,warning:'Only verified metadata candidates; review and deduplicate before publication.'};
  await fs.writeFile(path.join(out,'tranche.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  return manifest;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const [mode,stateFile,arg1,arg2]=process.argv.slice(2);
  const state=JSON.parse(await fs.readFile(stateFile,'utf8'));
  if(mode==='guard'){
    const history=(await fs.readFile(arg1,'utf8')).trim().split('\n').filter(Boolean).map(line=>{const [id,title,status,conclusion]=line.split('\t');return {id,title,status,conclusion}});
    console.log(JSON.stringify(guard(state,arg2,history)));
  }else if(mode==='run'){
    console.log(JSON.stringify(await executeTranche(await readSeeds(arg1),state,arg2)));
  }else throw Error('usage');
}
