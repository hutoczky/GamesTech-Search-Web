/* Replace browser/edition.js only in the SERVER edition. No WASM/download,
 * no external search engine, no client-side credentials. Set the exact
 * reviewed server API base in the script data-api attribute before release. */
'use strict';
window.gamesTechEdition=(()=>{
 const script=document.currentScript,base=new URL(script?.dataset.api||'./',script.src);
 if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('Érvénytelen szerver API');
 if(base.username||base.password||base.search||base.hash)throw Error('Érvénytelen szerver API');
 async function request(name,body,signal){const url=new URL(`api/${name}`,base),timeout=AbortSignal.timeout(15000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const options={method:body===undefined?'GET':'POST',mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:combined};if(body!==undefined){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
  const r=await fetch(url,options);if(!r.ok)throw Error(String(r.status));const result=await r.json();if(!result.server_side)throw Error('503');return result;
 }
 return Object.freeze({serverSide:true,stats:()=>request('stats'),search:(query,signal)=>request('search',query,signal)});
})();
