"use strict";

const edition=window.gamesTechEdition;
const $ = id => document.getElementById(id);
const input = $("q");
const modes = [...document.querySelectorAll("[data-mode]")];
const root = document.documentElement;
const hu = new Intl.NumberFormat("hu-HU", {maximumFractionDigits: 3});
const language = code => ({hu:"Magyar",en:"Angol",de:"Német",fr:"Francia",it:"Olasz",es:"Spanyol",und:"Ismeretlen"}[code] || code.toUpperCase());
let mode = "all", stats = null, current = null, active = 0, controller;
let translate = true;
// Mwmbl anonymous public API: 1 request/second, 1000/month/IP. No credentials.
// Live results are transient, isolated from the own index, CC BY-NC-SA 4.0.
function safeResults(raw) {
  if (!raw || !Array.isArray(raw.results)) throw new Error('invalid-response');
  const seen=new Set(), results=[];
  for(const item of raw.results.slice(0,100)) {
    if (!item || typeof item.url!=='string' || typeof item.title!=='string') continue;
    let url;try{url=new URL(item.url)}catch{continue}
    if (!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')||url.hostname.endsWith('.local')||url.hostname.endsWith('.internal')||url.hostname.endsWith('.test')||url.hostname.endsWith('.invalid')||/^\d+(?:\.\d+){3}$/.test(url.hostname)||url.hostname.startsWith('[')) continue;
    url.hash='';if(seen.has(url.href))continue;seen.add(url.href);
    const title=item.title.trim().slice(0,300);if(!title)continue;
    results.push({url:url.href,title,description:typeof item.content==='string'?item.content.trim().slice(0,500):'',source:'Mwmbl',license:'CC BY-NC-SA 4.0'});
  }
  return results;
}
function provider({fetcher=globalThis.fetch,now=()=>Date.now()}={}) {
  let last=-Infinity, blockedUntil=0, inflight=false;
  const cache=new Map();
  return async(q,signal)=>{
    const text=String(q).trim();if(!text||text.length>220)throw new Error('invalid-query');
    if(cache.has(text))return cache.get(text);
    if(now()<blockedUntil)throw new Error('rate-limit');
    const delay=Math.max(0,1100-(now()-last));
    if(delay)await new Promise((resolve,reject)=>{let timer;const abort=()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));};if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},delay);});
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    if(inflight||now()<blockedUntil)throw new Error('rate-limit');
    last=now();inflight=true;
    try{
      const target=new URL('https://api.mwmbl.org/api/v2/search/');target.searchParams.set('q',text);
      const response=await fetcher(target,{credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
      if(response.status===429){blockedUntil=now()+60000;throw new Error('rate-limit')}
      if(!response.ok)throw new Error('unavailable');
      const value=safeResults(await response.json());
      if(cache.size>=20)cache.delete(cache.keys().next().value);
      cache.set(text,value);return value;
    }finally{inflight=false}
  };
}

const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const button = (text, fn) => {
  const b = el("button",text);
  b.type="button";
  b.onclick=fn;
  return b;
};
function setTheme(light){
  root.classList.toggle("light",light);
  const label = light ? "Sötét mód" : "Világos mód";
  $("theme").title=label;
  $("theme").setAttribute("aria-label",label);
  $("theme").querySelector("use").setAttribute("href",light?"#moon":"#sun");
  drawSky();
}
$("theme").onclick=()=>{
  const light=!root.classList.contains("light");
  setTheme(light);
  try{localStorage.setItem("gt-theme",light?"light":"dark");}catch{}
};
$("help").onclick=()=>$("about").showModal();
$("close").onclick=()=>$("about").close();
function connected(ok){
  $("connection").textContent=ok?(edition?"Betöltve":"Elérhető"):"Nincs válasz";
  $("connection").classList.toggle("up",ok);
  $("sourceMenu").disabled=!ok;
}
function options(select, values, names){
  const before=select.value;
  select.replaceChildren(select.options[0]);
  for (const v of values) select.add(new Option(names(v),v));
  if(values.includes(before)) select.value=before;
}
async function refresh(){
  try{
    if(edition)stats=await edition.stats();
    else{
      const reply=await fetch("/api/stats",{signal:AbortSignal.timeout(6000)});
      if(!reply.ok) throw Error();
      stats=await reply.json();
    }
    connected(true);
    $("count").textContent=hu.format(stats.documents)+(edition?" rekord":" oldal");
    $("sources").textContent=edition?"42% · 10/24 célteszt":hu.format(stats.hosts.length)+" indexelt domain";
    $("domainItems").replaceChildren(...stats.hosts.map(host=>{
      const item=button("",()=>{
        $("catalog").close();reset();input.value="";changed();$("host").value=host;markFilters();search();
      });
      item.append(el("span",host),el("span",hu.format(stats.per_host[host])+(edition?" rekord":" oldal")));
      return item;
    }));
    $("sourceMenu").disabled=!stats.hosts.length;
    $("prompt").textContent=stats.documents ?
      (stats.demo?"Mintakeresések a bemutató indexben":"Próbáld ki az indexben") :
      "Az index üres. Kezdéshez futtasd a seed, majd a crawl parancsot.";
    $("scope").textContent=stats.demo ?
      "Bemutató mód. "+hu.format(stats.documents)+" magyar, angol és német Wikipédia-szócikkrészlet. CC BY-SA 4.0, rövidítve. Minden találat az eredeti oldalra vezet." :
      hu.format(stats.documents)+" indexelt oldal. A teljes internetnek csak a bejárt része kereshető.";
    if(edition){
      $("prompt").textContent=hu.format(stats.documents)+" rekord · "+"saját index · "+stats.collected.slice(0,10);
      $("scope").textContent="A saját index "+stats.documents+" valódi rekordot tartalmaz "+stats.hosts.length+" gépnévről: "+(stats.source_kinds?.wikipedia||0)+" Wikipédia-részlet (CC BY-SA 4.0) és "+(stats.source_kinds?.wikidata||0)+" Wikidata-fogalomadat (CC0), "+(stats.source_kinds?.mdn||0)+" MDN dokumentációs cím- és kategóriaadat (CC BY-SA 2.5; nem teljes szöveg). Utolsó gyűjtés: "+stats.collected+" UTC. A saját index keresése a böngésződben fut; az alapból bekapcsolt élő keresés a Mwmbl szolgáltatást is lekérdezi. Kikapcsolható. Nem a teljes webet keresi.";
      if(stats.index_fallback){$("prompt").textContent+=" · korábbi ellenőrzött index";$("scope").textContent+=" A kibővített index betöltése nem sikerült, a korábbi ellenőrzött snapshot működik.";}
      $("translationHelp").textContent=stats.translated+" idegen nyelvű találathoz tartozik szerkesztett magyar fordítás. Az eredeti szöveget és a gyűjtéskori forrást is megnyithatod. Ha az eredeti szövegekben nincs találat, az Összes nézet idézőjel nélküli kereséskor a magyar fordításokat is ellenőrzi. Az élő webkeresés alapból be van kapcsolva; a keresőkifejezés a Mwmbl szolgáltatásához jut. Kikapcsolható. A böngésző a témát és ezt a beállítást menti, keresési előzményeket nem.";
    }
    if(stats.demo||edition){
      const license=el("a"," Licenc");
      license.href="https://creativecommons.org/licenses/by-sa/4.0/";
      license.rel="noreferrer";
      $("scope").append(license);
      if(edition&&stats.source_kinds?.wikidata){const cc0=el("a"," · Wikidata CC0");cc0.href="https://creativecommons.org/publicdomain/zero/1.0/";cc0.rel="noreferrer";$("scope").append(cc0);}
      if(edition&&stats.source_kinds?.mdn){const a=el("a"," · Mozilla Contributors, MDN CC BY-SA 2.5");a.href="https://creativecommons.org/licenses/by-sa/2.5/";a.rel="noreferrer";$("scope").append(a);}
    }
    $("examples").replaceChildren(...stats.examples.map(s=>button(s,()=>{input.value=s; changed(); search();})));
    options($("host"),stats.hosts,v=>v);
    options($("lang"),stats.languages,language);
  }catch{
    connected(false);
    $("prompt").textContent=edition?"Az index betöltése sikertelen. Frissítsd az oldalt.":"Nem érhető el a helyi kereső.";
    $("examples").replaceChildren(button("Újra",refresh));
  }
}
$("sourceMenu").onclick=()=>$("catalog").showModal();
$("closeCatalog").onclick=()=>$("catalog").close();
const quick=$("quickHits");
let quickTimer,quickRequest,selected=-1;
function dismiss(){
  clearTimeout(quickTimer);
  quickRequest?.abort();
  selected=-1;
  input.removeAttribute("aria-activedescendant");
  input.setAttribute("aria-expanded","false");
  quick.hidden=true;
  quick.replaceChildren();
}
function choose(index){
  const item=quick.children[index];
  if(!item)return;
  const title=item.firstChild.textContent;
  input.value=title;changed();search();
}
function suggest(){
  dismiss();
  const q=input.value.trim();
  if(mode==="text" || q.length<3 || q.includes('"') || q.includes(":") || !$("filters").hidden)return;
  quickTimer=setTimeout(async()=>{
    const request=new AbortController();
    quickRequest=request;
    try{
      const lang=["hu","en"].includes(mode)?mode:$("lang").value;
      const res=await queryIndex({q,mode:"titles",host:$("host").value,lang,page:1},request.signal);
      if(request.signal.aborted || document.activeElement!==input || res.correction || !res.items.length)return;
      // Suggestions are actual stored titles. No history or external requests.
      const rows=res.items.filter(h=>h.title.length<=160 && !h.title.includes('"') && h.title.split(/[^\p{L}\p{N}]+/u).length<=12).slice(0,4);
      if(!rows.length)return;
      quick.replaceChildren(...rows.map((h,i)=>{
        const item=el("li",null);
        item.setAttribute("role","option");item.setAttribute("aria-selected","false");
        item.id="choice-"+i;
        item.append(el("span",h.title),el("small",new URL(h.url).hostname));
        item.onmousedown=e=>e.preventDefault();
        item.onclick=()=>choose(i);
        return item;
      }));
      quick.hidden=false;
      input.setAttribute("aria-expanded","true");
    }catch{/* Suggestions are optional. Enter always performs a full search. */}
  },190);
}
input.addEventListener("keydown",e=>{
  if(quick.hidden || e.isComposing)return;
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dismiss();return;}
  if(e.key==="Enter" && selected>=0){e.preventDefault();choose(selected);return;}
  if(!["ArrowDown","ArrowUp"].includes(e.key))return;
  e.preventDefault();
  const n=quick.children.length;
  selected=selected===-1?(e.key==="ArrowDown"?0:n-1):(selected+n+(e.key==="ArrowDown"?1:-1))%n;
  [...quick.children].forEach((item,i)=>item.setAttribute("aria-selected",String(i===selected)));
  input.setAttribute("aria-activedescendant",quick.children[selected].id);
  quick.children[selected].scrollIntoView({block:"nearest"});
});
document.addEventListener("pointerdown",e=>{if(!quick.contains(e.target)&&e.target!==input)dismiss();});
document.addEventListener("focusin",e=>{if(e.target!==input)dismiss();});
function changed(){
  $("clear").hidden=!input.value;
  input.setCustomValidity("");
}
input.oninput=()=>{changed();suggest();};
$("clear").onclick=()=>{input.value="";changed();input.focus();};
function toggleFilters(show){
  $("filters").hidden=!show;
  $("tuner").setAttribute("aria-expanded",String(show));
}
$("tuner").onclick=()=>toggleFilters($("filters").hidden);
function setMode(m){
  mode=m;
  modes.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));
  if(mode==="hu"||mode==="en") $("lang").value="";
  markFilters();
}
function markFilters(){
  const filter=[$("host").value,$("lang").value&&language($("lang").value)].filter(Boolean).join(" · ");
  $("tuner").classList.toggle("active",Boolean(filter));
  $("tuner").title=filter?"Aktív szűrő · "+filter:"Szűrők";
  $("clearFilter").hidden=!filter;
  $("clearFilter").textContent=filter+"  ×";
  $("clearFilter").setAttribute("aria-label","Szűrő törlése · "+filter);
}
modes.forEach(b=>{
  b.onclick=()=>{
    setMode(b.dataset.mode);
    if(current || input.value.trim())search();
    else input.focus();
  };
});
$("host").onchange=$("lang").onchange=()=>{
  if($("lang").value && ["hu","en"].includes(mode))setMode("all");
  markFilters();
  if(current)search(1,false);
};
function reset(){
  $("lang").value=$("host").value="";
  setMode("all");
}
$("reset").onclick=()=>{reset();if(current)search(1,false);};
$("clearFilter").onclick=()=>{reset();search();};
function home(){
  dismiss();
  controller?.abort();
  $("search").removeAttribute("aria-busy");
  active++;
  current=null;
  document.body.classList.remove("showing");
  $("results").hidden=true;
  $("hits").replaceChildren();
  $("liveResults").hidden=true;
  $("status").textContent="";
  toggleFilters(false);
  reset();
  input.value="";
  changed();
  input.focus({preventScroll:true});
  window.scrollTo(0,0);
  drawSky();refresh();
}
$("home").onclick=e=>{e.preventDefault();home();};
$("backHome").onclick=home;
document.onkeydown=e=>{
  if ($("about").open||$("catalog").open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  if(e.key==="/" && e.target!==input&&e.target.tagName!=="SELECT"){
    e.preventDefault();input.focus();input.select();
  }
  if(e.key==="Escape"){
    if(!$("filters").hidden){e.preventDefault();toggleFilters(false);$("tuner").focus();}
    else if(current){e.preventDefault();home();}
    else if(input.value){input.value="";changed();}
  }
};

// Live web lookup is enabled by default on hosted edition. Search submit discloses provider; no requests during typing.
const extended=provider();
let liveEnabled=Boolean(edition);
try{if(edition&&localStorage.getItem("gt-live-web")==="off")liveEnabled=false;}catch{}
const liveEligible=q=>edition&&q.q&&q.mode==='all'&&!q.host&&!q.lang&&!q.q.includes(':')&&q.page===1;
function updateLiveToggle(){
  $('liveToggle').textContent=liveEnabled?'Élő webkeresés: BE':'Élő webkeresés: KI';
  $('liveToggle').setAttribute('aria-pressed',String(liveEnabled));
  $('liveResultToggle').textContent=liveEnabled?'Élő webkeresés: BE':'Élő webkeresés: KI';
  $('liveResultToggle').setAttribute('aria-pressed',String(liveEnabled));
  $('liveDisclosure').hidden=!edition;
  $('liveDisclosure').textContent=liveEnabled?'Élő keresés: a beírt kifejezést kereséskor a Mwmbl is megkapja. Kikapcsolható.':'Csak a saját indexben keresel; a kifejezés nem kerül a Mwmbl-hez.';
  $('liveResultDisclosure').hidden=!edition;
  $('liveResultDisclosure').textContent=liveEnabled?'Élő keresés · a kifejezés a Mwmbl-hez jut. Kikapcsolható.':'Csak a saját indexben keresel.';
}
$('liveToggle').hidden=!edition;
$('liveResultToggle').hidden=!edition;
updateLiveToggle();
$('liveResultToggle').onclick=$('liveToggle').onclick=()=>{
  liveEnabled=!liveEnabled;try{localStorage.setItem('gt-live-web',liveEnabled?'on':'off')}catch{}
  if(!liveEnabled){controller?.abort();$('liveResults').hidden=true;}
  updateLiveToggle();if(current)search(1,false);
};
function renderLiveRow(hit){
  const row=el('li',null),url=new URL(hit.url),head=el('h3',null),a=el('a',hit.title);a.href=url.href;a.rel='noopener noreferrer';a.target='_blank';head.append(a);
  const address=el('p',null,'address');address.append(el('strong',url.hostname),el('bdi',url.pathname));
  row.dataset.origin='live';const label=el('small','Élő web · '+hit.source+(hit.license?' · '+hit.license:''));row.append(address,head);if(hit.description)row.append(el('p',hit.description));row.append(label);return row;
}
async function renderLive(query,seq,signal,localResults){
  const notice=$('liveResults'),status=$('liveStatus'),list=$('hits');
  const originalRows=[...list.children],localHits=localResults.items;
  notice.hidden=false;status.textContent='Élő webes keresés…';$('empty').hidden=true;
  const localLabel=hu.format(localResults.total)+' saját találat';
  $('summary').textContent=localLabel+' · élő webes keresés…';$('status').textContent=$('summary').textContent;
  try{
    const results=await extended(query.q,signal);
    if(seq!==active||signal.aborted||!liveEnabled)return;
    const canon=s=>{let u=new URL(s);u.hash='';return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+u.search};
    const seen=new Set(localHits.map(h=>canon(h.url)));
    const filtered=results.filter(h=>{let k=canon(h.url);if(seen.has(k))return false;seen.add(k);return true;});
    const liveRows=filtered.map(renderLiveRow),combined=[];
    // Exact local titles are preserved first; otherwise web and local hits are interleaved.
    for(let i=0;i<Math.max(originalRows.length,liveRows.length);i++){if(originalRows[i])combined.push(originalRows[i]);if(liveRows[i])combined.push(liveRows[i]);}
    list.replaceChildren(...combined);
    $('empty').hidden=combined.length>0;
    if(!combined.length)$('empty').querySelector('h3').textContent='Nincs találat';
    $('summary').textContent=localLabel+' · '+hu.format(filtered.length)+' élő webes találat';
    $('status').textContent=$('summary').textContent;
    status.textContent=filtered.length?hu.format(new Set(filtered.map(h=>new URL(h.url).hostname.replace(/^www\./,''))).size)+' külső webhely · Mwmbl':'Nincs további webes találat.';
  }catch(error){if(seq===active&&!signal.aborted){$('empty').hidden=true;$('summary').textContent=localLabel+' · az élő kereső nem elérhető';$('status').textContent=$('summary').textContent;status.textContent=error.message==='rate-limit'?'Az ingyenes élő forrás elérte a lekérdezési korlátot. A saját index továbbra is működik.':'Az élő forrás most nem érhető el. A saját index továbbra is működik.';}}
}

$("search").onsubmit=e=>{e.preventDefault();search();};
$("explore").onclick=()=>{input.value="";changed();search();};
$("allDocs").onclick=()=>{reset();$("explore").click();};

function resultItem(hit){
  const row=el("li",null);
  const link=el("a",hit.title);
  const url=new URL(hit.url);
  if(!["https:","http:"].includes(url.protocol))throw Error();
  link.href=url.href;
  link.rel="noopener noreferrer";
  link.target="_blank";
  const address=el("p",null,"address");
  const host=el("strong",url.host);
  let path=url.pathname;
  try{path=decodeURI(path);}catch{}
  address.append(host,el("bdi",path));
  address.title=url.href;
  const heading=el("h3",null);
  heading.append(link);
  const excerpt=el("p",hit.snippet);
  const label=el("small",language(hit.lang)+" · "+(stats?.demo||edition?"Gyűjtve ":"Indexelve ")+hit.indexed.slice(0,10)+" · "+hit.reason);
  if(edition && hit.source_kind){label.append(document.createTextNode(hit.source_kind==="wikidata"?" · Wikidata fogalomadat · CC0":hit.source_kind==="mdn"?" · MDN címadat · Mozilla Contributors · CC BY-SA 2.5":" · Wikipédia · CC BY-SA 4.0"));}
  if(edition && Number.isSafeInteger(hit.revision)){
    const ref=el("a","Forrásváltozat");
    if(hit.source_kind==="mdn"){const src=new URL(hit.source_ref);if(src.origin!=="https://github.com"||!/^\/mdn\/content\/blob\/[0-9a-f]{40}\/files\/en-us\/(web|glossary|learn_web_development|games|webassembly)\//.test(src.pathname))throw Error("Invalid MDN provenance");ref.href=src.href;}else ref.href=new URL("/w/index.php?oldid="+hit.revision,url.origin).href;
    ref.target="_blank";ref.rel="noopener noreferrer";
    label.append(document.createTextNode(" · "),ref);
  }
  const note=el("div","","translation");
  link.lang=excerpt.lang=hit.lang;
  row.append(address,heading,excerpt,label,note);
  const original=()=>{
    link.textContent=hit.title;excerpt.textContent=hit.snippet;
    link.lang=excerpt.lang=hit.lang;
  };
  if(hit.lang==="hu")return {row};
  if(edition&&hit.source_kind==="mdn"&&!hit.translation){note.textContent="Eredeti angol címadat · Magyar fordítás még nincs";return {row};}
  if(!stats?.translation || !stats.translation_languages?.includes(hit.lang) || !translate){
    note.textContent=!translate?"Eredeti szöveg":"Eredeti szöveg · Magyar fordítás nem érhető el";
    return {row};
  }
  note.textContent="Eredeti szöveg · Fordítás folyamatban…";
  const apply=data=>{
    if(!data){note.textContent="Eredeti szöveg · A fordítás nem sikerült";return;}
    let showing=true;
    const update=()=>{
      if(showing){
        link.lang=excerpt.lang="hu";
        link.textContent=data.title;excerpt.textContent=data.snippet;
      }else original();
      note.replaceChildren(document.createTextNode(showing?(data.edited?"Szerkesztett fordítás · ":"Gépi fordítás · "):"Eredeti szöveg · "),
        button(showing?"Eredeti megtekintése":"Magyar fordítás",()=>{showing=!showing;update();}));
    };
    update();
  };
  return {row,apply};
}
function queryIndex(query,signal){
  return edition?edition.search(query,signal):post("/api/search",query,signal);
}
async function post(path,payload,signal){
  const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal});
  if(!r.ok)throw Error(String(r.status));
  return r.json();
}
async function translateHit(payload,signal){
  // Aborting a request cannot cancel an already-running neural inference.
  // Bounded busy retries recover from fast navigation without queuing work.
  for(const wait of [0,400,900,1800,3000]){
    if(wait) await new Promise(resolve=>setTimeout(resolve,wait));
    if(signal.aborted) throw new DOMException("Aborted","AbortError");
    try{return await post("/api/translate",payload,signal);}
    catch(err){if(err.message!=="429")throw err;}
  }
  throw Error("429");
}
async function render(query,results,seq){
  const rows=results.items.map(resultItem);
  $("hits").replaceChildren(...rows.map(r=>r.row));
  $("hits").start=(results.page-1)*5+1;
  $("empty").hidden=results.total!==0;
  $("empty").querySelector("h3").textContent="Nincs találat a saját indexben";
  const speed=results.elapsed_ms===0?"< 1 ms":hu.format(results.elapsed_ms)+" ms";
  $("speed").textContent=speed;
  const count=hu.format(results.total)+" találat · "+speed;
  $("summary").textContent=count;
  $("status").textContent=count;
  $("correction").hidden=!results.correction;
  if(results.correction)$("correction").textContent="Javasolt írásmóddal talált eredmények: "+results.correction;
  const pager=$("pager");
  pager.replaceChildren();
  if(results.pages>1){
    const prev=button("Előző",()=>search(results.page-1));
    const next=button("Következő",()=>search(results.page+1));
    prev.disabled=results.page<=1;
    next.disabled=results.page>=results.pages;
    pager.append(prev,el("span",results.page+" / "+results.pages),next);
  }
  $("local").hidden=!(stats?.demo||edition);
  $("translationView").hidden=!stats?.translation;
  for(const [index,r] of rows.entries()){
    if(seq!==active)return;
    if(!r.apply)continue;
    try{
      const data=edition?results.items[index].translation:await translateHit({query,index,url:results.items[index].url},controller.signal);
      if(seq===active)r.apply(data);
    }catch{if(seq===active)r.apply(null);}
  }
}
$("translationView").onclick=()=>{
  translate=!translate;
  $("translationView").textContent=translate?"Magyar fordítás bekapcsolva":"Magyar fordítás kikapcsolva";
  $("translationView").setAttribute("aria-pressed",String(translate));
  if(current)search(current.page,false);
};
async function search(page=1,focus=true){
  dismiss();
  const query={q:input.value.trim(),host:$("host").value,lang:$("lang").value,mode,page};
  controller?.abort();
  controller=new AbortController();
  const seq=++active;
  $("status").textContent="Keresés…";
  if(current){$("hits").replaceChildren();$("empty").hidden=true;$("liveResults").hidden=true;$("summary").textContent="Keresés…";}
  $("search").setAttribute("aria-busy","true");
  try{
    const results=await queryIndex(query,controller.signal);
    if(seq!==active)return;
    current={...query,page:results.page};
    connected(true);
    document.body.classList.add("showing");
    if(edition && !stats)await refresh();
    if(seq!==active)return;
    $("results").hidden=false;
    $("liveResults").hidden=true;
    render(query,results,seq);
    if(liveEnabled&&liveEligible(query))void renderLive(query,seq,controller.signal,results);
    if(focus){
      toggleFilters(false);
      $("summary").focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }catch(err){
    if(seq!==active)return;
    const invalid=err.message==="400"||err.message==="422";
    const msg=invalid?"Ellenőrizd az idézőjeleket és a szűrőket. Legfeljebb 12 szót írj be.":"A kereső nem elérhető. Próbáld újra.";
    if(!invalid)connected(false);
    $("status").textContent=msg;
    input.setCustomValidity(msg);
    input.reportValidity();
    input.setCustomValidity("");
  }finally{if(seq===active)$("search").removeAttribute("aria-busy");}
}

// Original orbital drawing. It is rendered on resize or theme changes only.
// The small status and orbit beacons use CSS and stop with reduced motion.
function drawSky(){
  const c=$("sky"),ctx=c.getContext("2d");
  if(!ctx)return;
  const w=c.clientWidth,h=c.clientHeight;
  const dpr=Math.min(devicePixelRatio,2,Math.sqrt(4e6/(w*h)));
  c.width=Math.floor(w*dpr);c.height=Math.floor(h*dpr);
  ctx.scale(dpr,dpr);
  const compact=w<=900,light=root.classList.contains("light");
  const rgb=light?"13,101,137":"127,223,255";
  const ink=a=>"rgba("+rgb+","+a+")";
  const twopi=Math.PI*2;
  let seed=1895;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  function path(alpha,line=1){
    ctx.strokeStyle=ink(alpha);ctx.lineWidth=line;ctx.stroke();
  }
  function dot(x,y,r,alpha,shine=0){
    ctx.beginPath();ctx.arc(x,y,r,0,twopi);ctx.fillStyle=ink(alpha);
    ctx.shadowColor=ink(.9);ctx.shadowBlur=shine;ctx.fill();ctx.shadowBlur=0;
  }
  function ring(x,y,r,t,rot,a,line=1,start=0,end=twopi){
    ctx.beginPath();ctx.ellipse(x,y,r,t,rot,start,end);path(a,line);
  }
  function mesh(x,y,scale,flip){
    ctx.save();ctx.translate(x,y);ctx.scale(scale*flip,scale);
    const points=[[-22,45],[28,8],[66,108],[128,54],[174,129],[227,169],[260,256],[316,281],[202,278],[211,373],[132,341],[73,302],[19,359],[-10,192],[50,196],[120,192],[94,266],[155,222],[13,250],[266,212],[-48,131]];
    for(let i=0;i<points.length;i++){
      const [x,y]=points[i];
      for(let j=0;j<i;j++){
        const [u,v]=points[j],dist=Math.hypot(u-x,v-y);
        if(dist<139){
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
          path((1-dist/194)*(1-x/445)*.45,.95);
        }
      }
      dot(x,y,2+random()*3.6,.18+random()*.2,6);
    }
    ctx.restore();
  }
  function orbits(cx,cy,s,side){
    ctx.save();ctx.translate(cx,cy);ctx.scale(s,s);ctx.rotate(-.31);
    const haze=ctx.createRadialGradient(0,0,2,0,0,109);
    haze.addColorStop(0,ink(.24));haze.addColorStop(.4,ink(.075));haze.addColorStop(1,ink(0));
    ctx.fillStyle=haze;ctx.fillRect(-120,-120,240,240);
    for(const [i,r] of [74,101,113,139,163,187].entries()){
      if(i===2) ctx.setLineDash([2,4,9,3]);
      ring(0,0,r,r*.244+.4,0,[.28,.6,.44,.28,.39,.61][i],i===5?1.1:.7);
      ctx.setLineDash([]);
    }
    if(!side)ring(0,0,91,16,1.12,.54,.9);
    for(let i=0;i<190;i++){
      const a=random()*twopi,r=112+random()*15;
      dot(r*Math.cos(a),r*.24*Math.sin(a),.25+random()*.6,.42);
    }
    ring(0,0,13,13,0,.84,1.1);
    for(let j=-10;j<=10;j+=4){
      const a=Math.sqrt(169-j*j);
      ring(0,j,a,a*.22,0,.65,.6);
      if(j>0)ring(0,0,j,13,0,.6,.65);
    }
    const sats=side?[[187,3],[163,5.85],[74,2.4],[113,3.8]]:[[187,2.38],[101,3.24],[113,1.94],[139,5.78]];
    for(const [i,[r,a]] of sats.entries()){
      const x=Math.cos(a)*r,y=Math.sin(a)*r*.244;
      dot(x,y,i?3.2:5.2,.9,12);
      if(!i)ring(x,y,8,8,0,.33,.7);
    }
    ctx.restore();
  }
  for(let i=0;i<175;i++)dot(random()*w,random()*h,.3+random()*.95,random()*.22);
  const s=Math.min(w/1440,h/765),half=w*.5,cy=h*.56;
  const r=compact?w*.61:Math.min(w*.3,h*.61);
  ctx.save();
  ctx.beginPath();ctx.rect(0,document.querySelector("header").offsetHeight,w,h);ctx.clip();
  for(const [i,ratio] of [.84,1,1.208].entries()){
    const radius=r*ratio;
    ring(half,cy,radius,radius,0,.112,2);
    const start=i===1?2.45:3.1;
    ring(half,cy,radius,radius,0,i===1?.4:.145,2.1,start,start+1.38);
    ring(half,cy,radius,radius,0,i===1?.46:.18,2.1,-.95,.85);
  }
  if(!compact){
    const x=half+r*.89,y=cy+r*.456;
    ctx.setLineDash([7,3,18,3]);
    for(const k of [14,27,34,41])ring(x,y,k*s,k*s,0,.43,.9);
    ctx.setLineDash([]);
    dot(x,y,5*s,.95,17);
    dot(half+r*.76,cy+r*.65,4*s,.8,10);
    for(let i=0;i<9;i++){
      ctx.fillStyle=ink(.18+random()*.18);
      ctx.fillRect(half-.274*w+(i>4?34:0),cy+.202*h+11*i*s,(12+random()*53)*s,3*s);
    }
  }
  mesh(0,h*.48,Math.min(w/1140,1.4),1);mesh(w,h*.11,Math.min(w/1190,1.4),-1);
  const orbitScale=compact?Math.min(w/1070,.6):Math.min(w/1510,1.3);
  const mid=document.querySelector("h1").getBoundingClientRect();
  const y=compact?Math.max(145,mid.top-36):mid.top+mid.height*.4;
  for(const [id,cx,cy,scale] of [["beamLeft",w*.19,y,orbitScale],["beamRight",w*.81,y-13*orbitScale,.92*orbitScale]]){
    const beam=$(id);
    beam.style.left=cx+"px";
    beam.style.top=cy+"px";
    beam.style.width=326*scale+"px";
    beam.style.height=80*scale+"px";
  }
  orbits(w*.19,y,orbitScale,false);
  orbits(w*.81,y-13*orbitScale,orbitScale*.92,true);
  ctx.restore();
}
let raf;
window.onresize=()=>{
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(drawSky);
};
let light=false;
try { light=localStorage.getItem("gt-theme")==="light"; }catch{}
setTheme(light);
refresh();
window.addEventListener("pageshow",changed);
