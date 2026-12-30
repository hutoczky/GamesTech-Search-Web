"use strict";
// Verified public metadata; no new requests, no promoted/paid placement.
// This small fallback is used only if the server own-index has zero results.
// Provenance: GitHub CI run 52766104835, artifact 18246632802.
(() => {
  const sources=[{"domain":"formatxsuite.com","url":"https://formatxsuite.com/","title":"FormatX Suite Pro | Technikusi operációs réteg","description":"","checked_at":"2026-12-30T14:06:03.226Z","source_kind":"verified_homepage_metadata","source_ref":"https://formatxsuite.com/","discovered_via":"Owner-authorized public official site and linked proof pages","discovery_release":"formatx-official-20261230","discovery_rank":4,"robots_checked":true,"https_verified":true,"license_note":"Factual title and URL; short site-provided meta description when available, original owner rights retained"},{"domain":"formatxsuite.com","url":"https://formatxsuite.com/scifi-ui/verification.html","title":"Bizonyítéki központ | FormatX","description":"FormatX nyilvános bizonyítéki központ.","checked_at":"2026-12-30T14:06:08.415Z","source_kind":"verified_homepage_metadata","source_ref":"https://formatxsuite.com/scifi-ui/verification.html","discovered_via":"Owner-authorized public official site and linked proof pages","discovery_release":"formatx-official-20261230","discovery_rank":5,"robots_checked":true,"https_verified":true,"license_note":"Factual title and URL; short site-provided meta description when available, original owner rights retained"},{"domain":"formatxsuite.com","url":"https://formatxsuite.com/scifi-ui/technical-report.html","title":"Technikai bizonyítékriport | FormatX Suite Pro","description":"","checked_at":"2026-12-30T14:06:13.601Z","source_kind":"verified_homepage_metadata","source_ref":"https://formatxsuite.com/scifi-ui/technical-report.html","discovered_via":"Owner-authorized public official site and linked proof pages","discovery_release":"formatx-official-20261230","discovery_rank":6,"robots_checked":true,"https_verified":true,"license_note":"Factual title and URL; short site-provided meta description when available, original owner rights retained"},{"domain":"formatxsuite.com","url":"https://formatxsuite.com/scifi-ui/security.html","title":"Biztonsági modell | FormatX","description":"FormatX nyilvános biztonsági modell és bizonyítékállapot.","checked_at":"2026-12-30T14:06:18.842Z","source_kind":"verified_homepage_metadata","source_ref":"https://formatxsuite.com/scifi-ui/security.html","discovered_via":"Owner-authorized public official site and linked proof pages","discovery_release":"formatx-official-20261230","discovery_rank":7,"robots_checked":true,"https_verified":true,"license_note":"Factual title and URL; short site-provided meta description when available, original owner rights retained"},{"domain":"formatxsuite.com","url":"https://formatxsuite.com/scifi-ui/downloads/","title":"Letöltések és platformállapot | FormatX Suite Pro","description":"","checked_at":"2026-12-30T14:06:23.987Z","source_kind":"verified_homepage_metadata","source_ref":"https://formatxsuite.com/scifi-ui/downloads/","discovered_via":"Owner-authorized public official site and linked proof pages","discovery_release":"formatx-official-20261230","discovery_rank":8,"robots_checked":true,"https_verified":true,"license_note":"Factual title and URL; short site-provided meta description when available, original owner rights retained"}];
  const aliases=[{"from":"https://www.formatxsuite.com/","to":"https://formatxsuite.com/","checked_at":"2026-12-30T14:05:52.572Z"},{"from":"https://formatxsuite.com/scifi-ui","to":"https://formatxsuite.com/","checked_at":"2026-12-30T14:05:57.900Z"},{"from":"https://formatxsuite.com/scifi-ui/","to":"https://formatxsuite.com/","checked_at":"2026-12-30T14:06:03.226Z"}];
  const allowed=new Set(sources.map(r=>r.url));
  const hostAliases=new Map(aliases.filter(a=>new URL(a.from).hostname!==new URL(a.to).hostname).map(a=>[new URL(a.from).hostname,new URL(a.to).hostname]));
  const canonical=raw=>{
    try{const u=new URL(raw);u.hash="";const exact=u.href;
      return aliases.find(x=>x.from===exact)?.to||exact;
    }catch{return "";}
  };
  const key=s=>String(s).normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const tokens=s=>key(s).split(" ").filter(Boolean);
  const scope=s=>String(s||"").toLowerCase();
  function find(query){
    if(!query||query.page!==1||typeof query.q!=="string"||!["all","titles","text","hu","en","recent"].includes(query.mode)||![undefined,"","hu","und","en","de"].includes(query.lang))return [];
    if(query.mode==="en"||query.lang&&query.lang!=="hu")return [];
    let q=query.q.trim(),host=scope(query.host),siteCount=0,bad=false;
    q=q.replace(/(^|\s)site:([^\s"]+)/giu,(_,space,raw)=>{
      siteCount++;const p=scope(raw);if(host&&host!==p)bad=true;host=p;return space;
    }).trim();
    if(bad||siteCount>1||/\bsite:/i.test(q)||!q&&!host||q.length>160||(q.match(/"/g)||[]).length%2)return [];
    const queryTerms=[];for(const chunk of q.match(/"[^"\n]*"|[^\s]+/gu)||[]){
      const phrase=chunk.startsWith('"')&&chunk.endsWith('"');
      if(!phrase&&chunk.includes('"'))return [];
      const words=tokens(phrase?chunk.slice(1,-1):chunk);
      if(phrase&&words.length)queryTerms.push({words,phrase:true});else for(const word of words)queryTerms.push({words:[word],phrase:false});
    }
    if(queryTerms.reduce((n,x)=>n+x.words.length,0)>12||q&&!queryTerms.length)return [];
    const queryKey=key(q);
    const candidates=[];
    for(const r of sources){
      if(!allowed.has(r.url)||r.robots_checked!==true||r.https_verified!==true)continue;
      const u=new URL(r.url);const actualAliases=aliases.filter(a=>a.to===r.url).map(a=>new URL(a.from));
      if(host&&(hostAliases.get(host)||host)!==u.hostname)continue;
      // Exact trusted www alias applies to the canonical domain's scoped pages.
      const title=key(r.title),body=key(r.description||""),site=key([u.hostname,u.pathname,...actualAliases.flatMap(a=>[a.hostname,a.pathname])].join(" "));
      const fields=query.mode==="titles"?[title]:query.mode==="text"?[body]:[title,body,site];
      function matches(field,term){const w=term.words;if(term.phrase)return (" "+field+" ").includes(" "+w.join(" ")+" ");return field.split(" ").some(t=>w[0].length>=4?t.startsWith(w[0]):t===w[0]);}
      if(!queryTerms.every(t=>fields.some(f=>matches(f,t))))continue;
      let relevance=queryTerms.reduce((n,t)=>n+(matches(title,t)?8:0)+(matches(body,t)?1:0)+(matches(site,t)?3:0),0);
      if(queryKey&&(title===queryKey||title.replaceAll(" ","")===queryKey.replaceAll(" ","")))relevance+=100;
      if(queryKey&&title.startsWith(queryKey+" "))relevance+=8;
      if(queryKey&&key(u.hostname)===queryKey)relevance+=100;
      candidates.push({r,relevance});
    }
    candidates.sort((a,b)=>query.mode==="recent"?b.r.checked_at.localeCompare(a.r.checked_at)||a.r.url.localeCompare(b.r.url):b.relevance-a.relevance||a.r.url.localeCompare(b.r.url));
    return candidates.map(({r})=>({url:r.url,title:r.title,snippet:r.description||"",lang:"hu",indexed:r.checked_at,revision:null,source_kind:"official_local",source_ref:r.url,source_date:r.checked_at.slice(0,10),source_license:"FACTUAL-METADATA",historical:false,translation:null,reason:"Ellenőrzött helyi kiegészítés · GitHub CI"}));
  }
  function merge(query,results){
    // No API count or pagination is modified; no overlay once own index has any result.
    if(!results||results.server_side!==true||results.total!==0||query.page!==1||!Array.isArray(results.items)||results.items.some(x=>x.source_kind!=="mwmbl_live"))return results;
    const local=find(query);if(!local.length)return results;
    const seen=new Set(local.map(x=>canonical(x.url)));
    const external=results.items.filter(x=>!seen.has(canonical(x.url)));
    const items=[];
    for(let i=0;i<Math.max(local.length,external.length);i++){if(local[i])items.push(local[i]);if(external[i])items.push(external[i]);}
    return {...results,items,local_overlay_count:local.length,live_added:typeof results.live_added==="number"?external.length:results.live_added};
  }
  window.gamesTechVerifiedOverlay=Object.freeze({merge});
})();
