import sqlite3InitModule from "../sqlite/index.mjs";
import {openIndex} from "./engine.mjs";
const load=async (url,limit=32*1024*1024,immutable=false)=>{
  const reply=await fetch(url,{credentials:"same-origin",cache:immutable?"force-cache":"no-store",signal:AbortSignal.timeout(35000)});
  if(!reply.ok)throw Error("Index betöltési hiba");
  // Content-Length is HTTP wire size; gzip/br transport may be larger than its decoded bytes. Enforce the decoded stream bound and exact stored digest.
  const reader=reply.body.getReader(), chunks=[];let total=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw Error("Snapshot size limit");}chunks.push(value);}}finally{reader.releaseLock();}
  const out=new Uint8Array(total);let n=0;for(const c of chunks){out.set(c,n);n+=c.length;}return out;
};
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
async function loadSnapshot(){
  const base="./index/", head=await fetch(base+"manifest.json",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(35000)});
  if(!head.ok)throw Error("Snapshot manifest unavailable");const m=await head.json();
  if(m.format!=="gt-gzip-index-v1"||!Number.isSafeInteger(m.bytes)||m.bytes<4096||m.bytes>32*1024*1024||!Number.isSafeInteger(m.compressedBytes)||m.compressedBytes<1||m.compressedBytes>8*1024*1024||!Array.isArray(m.chunks)||!m.chunks.length||m.chunks.length>64||!/^([a-f0-9]{64})$/.test(m.sha256))throw Error("Invalid snapshot manifest");
  const combined=new Uint8Array(m.compressedBytes);let offset=0;
  for(let i=0;i<m.chunks.length;i++){
    const c=m.chunks[i];if(c.name!=="part-"+String(i).padStart(3,"0")+".bin"||!Number.isSafeInteger(c.bytes)||c.bytes<1||c.bytes>512*1024||!/^([a-f0-9]{64})$/.test(c.sha256))throw Error("Invalid snapshot chunk");
  }
  for(let i=0;i<m.chunks.length;i+=4){
    const results=await Promise.all(m.chunks.slice(i,i+4).map(async c=>{const b=await load(base+c.name,c.bytes,true);if(b.length!==c.bytes||await sha(b)!==c.sha256)throw Error("Snapshot chunk integrity failed");return b;}));
    for(const b of results){if(offset+b.length>combined.length)throw Error("Snapshot packed size mismatch");combined.set(b,offset);offset+=b.length;}
  }
  if(offset!==combined.length)throw Error("Snapshot packed size mismatch");
  const reader=new Blob([combined]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), raw=new Uint8Array(m.bytes);let n=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;if(n+value.byteLength>raw.length)throw Error("Snapshot expansion exceeds limit");raw.set(value,n);n+=value.byteLength;}}finally{reader.releaseLock();}
  if(n!==raw.length||await sha(raw)!==m.sha256)throw Error("Snapshot integrity failed");return raw;
}
const source=loadSnapshot().then(bytes=>({bytes,fallback:false})).catch(async cause=>{console.warn("Expanded snapshot unavailable:",String(cause?.message).slice(0,180));const bytes=await load("../index.sqlite3",512*1024);if(await sha(bytes)!=="5d2906ab0aa621e2aaf489326bcb24811793544e723380fb9793f182899690ea")throw Error("Prior snapshot integrity failed");return {bytes,fallback:true};});
const ready=Promise.all([sqlite3InitModule(),load("../plan.wasm"),source]).then(async([sqlite,plan,{bytes,fallback}])=>({db:await openIndex(sqlite,plan,bytes),fallback}));
self.onmessage=async({data:{id,query}})=>{
  try{
    const {db,fallback}=await ready;
    const result=query?db.search(query):{...db.stats(),index_fallback:fallback};
    self.postMessage({id,result});
  }catch(e){console.error("Search initialization/request failed:",String(e?.message).slice(0,180));self.postMessage({id,error:e.message==="400"?"400":"503"});}
};
