import sqlite3InitModule from "./sqlite/index.mjs";
import {openIndex} from "./engine.mjs";
const load=async url=>{
  const reply=await fetch(url,{credentials:"same-origin",cache:"no-store"});
  if(!reply.ok)throw Error("Index betöltési hiba");
  return new Uint8Array(await reply.arrayBuffer());
};
const ready=Promise.all([sqlite3InitModule(),load("./plan.wasm"),load("./index.sqlite3")])
  .then(args=>openIndex(...args));
self.onmessage=async({data:{id,query}})=>{
  try{
    const db=await ready;
    const result=query?db.search(query):db.stats();
    self.postMessage({id,result});
  }catch(e){self.postMessage({id,error:e.message==="400"?"400":"503"});}
};
