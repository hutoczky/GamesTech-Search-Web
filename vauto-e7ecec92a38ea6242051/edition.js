"use strict";
window.gamesTechEdition=(()=>{
  const scriptBase=new URL(".",document.currentScript.src);
  let worker,serial=0,initialized=false;
  const requests=new Map();
  function fail(){
    worker?.terminate();worker=null;initialized=false;
    for(const r of requests.values())r.reject(Error("503"));
    requests.clear();
  }
  function run(query,signal){
    if(!worker){
      worker=new Worker(new URL("worker.mjs",scriptBase),{type:"module"});
      worker.onerror=fail;
      worker.onmessage=({data:{id,result,error}})=>{
        const req=requests.get(id);
        if(!req)return;
        if(error)req.reject(Error(error));else {initialized=true;req.resolve(result);}
      };
    }
    const id=++serial;
    let timer,onAbort;
    return new Promise((resolve,reject)=>{
      requests.set(id,{resolve,reject});
      timer=setTimeout(fail,initialized?30000:90000);
      onAbort=()=>reject(new DOMException("Megszakítva","AbortError"));
      if(signal?.aborted){onAbort();return;}
      signal?.addEventListener("abort",onAbort,{once:true});
      worker.postMessage({id,query});
    }).finally(()=>{
      clearTimeout(timer);
      requests.delete(id);
      signal?.removeEventListener("abort",onAbort);
    });
  }
  return {stats:()=>run(null),search:run};
})();
