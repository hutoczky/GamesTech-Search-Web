import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import https from 'node:https';
import net from 'node:net';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

export const SEED_SHA='053460fc7190c309e988909d9970c1b720cd91ee1f5840fa71680b9a088f4a6c';
export const SOURCE='cc-main-2026-oct-nov-dec';
export const BOT='GamesTechSearchBot';
export const UA=BOT+'/0.1 (+https://hutoczky.github.io/GamesTech-Search-Web/)';
const MAX_HTML=2097152,MAX_ROBOTS=65536,DOMAIN_DEADLINE=12000,REQUEST_DEADLINE=4500,DNS_DEADLINE=2000;
const DENY_TLD=/\.(?:local|internal|onion|test|invalid|example|localhost|arpa|lan|home|alt)$/i;
const DENY_WORD=/(?:^|[.-])(?:adult|porn|porno|xxx|sex|casino|gambling|betting|malware|phishing|darknet|exploit|leak|private|internal|localhost)(?:[.-]|$)/i;
export function publicDomain(s){return typeof s==='string'&&s.length<=253&&s===s.toLowerCase()&&/^[a-z0-9.-]+$/.test(s)&&s.includes('.')&&/[a-z]$/.test(s)&&!net.isIP(s)&&!/(?:^|\.)(?:example\.com|example\.net|example\.org)$/.test(s)&&!DENY_TLD.test(s)&&!DENY_WORD.test(s)&&!/(?:pornhub|xvideos|xnxx|redtube|onlyfans|chaturbate|xhamster|youjizz|stakecasino)/i.test(s)&&s.split('.').every(p=>p.length>0&&p.length<=63&&!p.startsWith('-')&&!p.endsWith('-'));}
export function publicIP(s){
 const family=net.isIP(s);if(family===4){const [a,b,c]=s.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);}
 // Public global-unicast only; conservatively reject all special-purpose 2001:* and transitional 2002.
 return family===6&&/^[23][0-9a-f]{3}:/i.test(s)&&!/^200[12]:/i.test(s)&&!/^3fff:/i.test(s);
}
function fail(reason){const e=new Error(reason);e.code=reason;throw e}
function remaining(deadline,max){const ms=Math.min(deadline-Date.now(),max);if(ms<=0)fail('domain_timeout');return ms}
async function timed(promise,ms){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('dns_timeout'),{code:'dns_timeout'})),ms)})])}finally{clearTimeout(timer)}}
export async function resolvePinned(host,deadline,{resolver=lookup}={}){
 if(!publicDomain(host))fail('unsafe_domain');let rows;try{rows=await timed(resolver(host,{all:true,verbatim:true}),remaining(deadline,DNS_DEADLINE))}catch(e){if(e.code==='dns_timeout'||e.code==='domain_timeout')throw e;fail('dns_unavailable')}if(!Array.isArray(rows)||!rows.length||rows.length>32||rows.some(r=>!publicIP(r.address)||net.isIP(r.address)!==r.family))fail('unsafe_dns');
 // Exact DNS result is pinned to one validated address, no second resolution/fallback.
 return rows.find(r=>r.family===4)||rows[0];
}
const ALLOWED_PATHS=new Set(['/', '/scifi-ui','/scifi-ui/','/scifi-ui/index.html','/scifi-ui/verification.html','/scifi-ui/technical-report.html','/scifi-ui/security.html','/scifi-ui/downloads/']);
function route(url,seed,kind){if(!(url instanceof URL)||url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash||!publicDomain(url.hostname)||![seed,'www.'+seed].includes(url.hostname)||!(kind==='robots'?url.pathname==='/robots.txt':ALLOWED_PATHS.has(url.pathname)))fail('unsafe_redirect');return url}
export async function fetchPinned(url,seed,kind,deadline,{resolver=lookup,request=https.request}={}){
 route(url,seed,kind);const ip=await resolvePinned(url.hostname,deadline,{resolver});const cap=kind==='robots'?MAX_ROBOTS:MAX_HTML;
 return new Promise((resolve,reject)=>{
  let settled=false,timer,req;const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};
  const err=code=>Object.assign(Error(code),{code});const abort=code=>{finish(err(code));req?.destroy()};
  const options={protocol:'https:',hostname:url.hostname,servername:url.hostname,port:443,path:url.pathname,method:'GET',family:ip.family,autoSelectFamily:false,agent:false,rejectUnauthorized:true,headers:{'User-Agent':UA,'Accept':kind==='robots'?'text/plain':'text/html,application/xhtml+xml','Accept-Encoding':'identity','Connection':'close'},lookup:(host,opts,cb)=>{if(host!==url.hostname)return cb(err('unsafe_dns'));if(opts?.all)return cb(null,[ip]);return cb(null,ip.address,ip.family)}};
  try{req=request(options,res=>{
   const peer=res.socket?.remoteAddress;if(!peer||peer!==ip.address&&peer.toLowerCase()!==ip.address.toLowerCase()||!publicIP(peer)){res.destroy();return abort('peer_mismatch')}
   const status=res.statusCode,headers=res.headers;
   if(status!==200){res.destroy();return finish(null,{status,headers,body:''})}
   const enc=String(headers['content-encoding']||'identity').toLowerCase();if(enc!=='identity'){res.destroy();return abort('unsupported_encoding')}
   const len=headers['content-length'];if(len!==undefined&&(!/^\d+$/.test(String(len))||Number(len)>cap)){res.destroy();return abort('body_limit')}
   let size=0;const chunks=[];res.on('data',c=>{size+=c.length;if(size>cap){res.destroy();return abort('body_limit')}chunks.push(c)});
   res.on('end',()=>{try{const body=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));finish(null,{status,headers,body})}catch{finish(err('unsupported_charset'))}});
   res.on('error',()=>finish(err('response_error')));res.on('aborted',()=>finish(err('response_error')));
  });req.on('error',e=>finish(err(e.code==='unsafe_dns'?'unsafe_dns':'network_error')));timer=setTimeout(()=>abort('request_timeout'),remaining(deadline,REQUEST_DEADLINE));req.end();}
  catch(e){finish(err(e.code||'network_error'));req?.destroy()}
 });
}
function robotPattern(pattern){let terminal=pattern.endsWith('$');if(terminal)pattern=pattern.slice(0,-1);const escaped=pattern.split('*').map(x=>x.replace(/[|\\{}()[\]^$+?.]/g,'\\$&')).join('.*');return new RegExp('^'+escaped+(terminal?'$':''));}
export function robotsAllowed(robots,target='/'){
 if(typeof robots!=='string'||robots.includes('\0')||robots.length>MAX_ROBOTS||/^\s*</.test(robots))return false;
 const groups=[];let agents=[],rules=[],seenRule=false;const flush=()=>{if(agents.length)groups.push({agents,rules});agents=[];rules=[];seenRule=false;};
 for(let raw of robots.split(/\r?\n/)){const line=raw.split('#')[0].trim();if(!line)continue;const i=line.indexOf(':');if(i<0)continue;const k=line.slice(0,i).trim().toLowerCase(),v=line.slice(i+1).trim();if(k==='user-agent'){if(seenRule)flush();agents.push(v.toLowerCase());}else if(agents.length){seenRule=true;if(k==='crawl-delay'&&v&&Number(v)>0)return false; // Conservative: do not exercise sites with declared crawl delay.
 if(k==='allow'||k==='disallow'){if(v&&v.length<=2048)rules.push({allow:k==='allow',pattern:v});else if(v)return false;}}}
 flush();const exact=groups.filter(g=>g.agents.includes(BOT.toLowerCase()));const relevant=exact.length?exact:groups.filter(g=>g.agents.includes('*'));
 let best=-1,allowed=true;for(const g of relevant)for(const r of g.rules){let matches;try{matches=robotPattern(r.pattern).test(target)}catch{return false}if(matches){const n=r.pattern.replace(/[*$]/g,'').length;if(n>best||n===best&&r.allow){best=n;allowed=r.allow}}}return allowed;
}
function noIndex(s){return /(?:^|[\s,:;])(?:noindex|none|nosnippet)(?=$|[\s,:;])/i.test(String(s||''));}
function plain(s,limit){const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};s=s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,k)=>{if(k[0]==='#'){const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' '}return named[k.toLowerCase()]??' '}).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim();if(!s||/[<>]/.test(s))return '';return [...s].length<=limit?s:'';}
function attrs(tag){const result={};for(const m of tag.matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g)){const k=m[1].toLowerCase(),v=m[2]??m[3]??m[4]??'';if(k in result)fail('ambiguous_metadata');result[k]=v}return result}
export function metadata(body,headers){
 if(noIndex(headers['x-robots-tag']))fail('noindex');
 if(!/^text\/html(?:\s*;|$)|^application\/xhtml\+xml(?:\s*;|$)/i.test(String(headers['content-type']||'')))fail('non_html');
 const charset=/charset\s*=\s*["']?([^;"'\s]+)/i.exec(String(headers['content-type']||''));if(charset&&!/^utf-8$|^us-ascii$/i.test(charset[1]))fail('unsupported_charset');
 // Reject malformed head, don't execute JS, ignore inert raw-text and comments.
 let clean=body.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 const h=clean.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i);if(!h)fail('missing_head');const head=h[1];if(/<(?:script|style|template|noscript)\b|<!--/i.test(clean))fail('ambiguous_metadata');
 for(const m of clean.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){const a=attrs(m[0].slice(5,-1)),name=plain(a.name||'',128).toLowerCase();if((name==='robots'||name===BOT.toLowerCase()||name.endsWith('bot'))&&(String(a.content||'').length>2048||noIndex(plain(a.content||'',2048)||a.content)))fail('noindex');if(a['http-equiv']?.toLowerCase()==='refresh')fail('meta_redirect');}
 let description='';for(const m of head.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){const a=attrs(m[0].slice(5,-1));if((a.name||'').trim().toLowerCase()==='description'&&!description)description=plain(a.content||'',100);}
 const titles=[...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)];if(titles.length!==1)fail('missing_title');const title=plain(titles[0][1],160);if(!title||title.length<3||/^(?:index of|access denied|forbidden|not found|error|just a moment|attention required|checking your browser|coming soon|domain for sale|sign in|log in|redirecting|parked domain)\b/i.test(title)||/\b(?:pornography|pornhub|casino|gambling|malware|phishing|exploit)\b/i.test(title))fail('low_quality');return {title,description};
}
async function checkRobots(host,seed,deadline,fetcher,target='/'){const u=new URL('https://'+host+'/robots.txt');const r=await fetcher(u,seed,'robots',deadline);if(r.status===404||r.status===410)return true;if(r.status!==200)return false;if(!/^text\/plain(?:\s*;|$)/i.test(String(r.headers['content-type']||'')))return false;return robotsAllowed(r.body,target);}
export async function verifySeed(seed,{fetcher=fetchPinned}={}){
 const domain=seed.domain,deadline=Date.now()+DOMAIN_DEADLINE;try{
 if(!publicDomain(domain))fail('unsafe_domain');let url=new URL(seed.url||'https://'+domain+'/'),redirected=false; if(domain!=='formatxsuite.com')fail('unsafe_domain');route(url,domain,'homepage');
 for(;;){if(!await checkRobots(url.hostname,domain,deadline,fetcher,url.pathname))fail('robots_denied_or_unavailable');const r=await fetcher(url,domain,'homepage',deadline);
 if([301,302,303,307,308].includes(r.status)){if(redirected||typeof r.headers.location!=='string')fail('redirect_limit');const advertised=new URL(r.headers.location,url);if(advertised.origin==='https://formatxsuite.com'&&advertised.pathname==='/'&&advertised.search==='?_fx_redirect_recovery=1'&&!advertised.hash){advertised.search='';}const next=route(advertised,domain,'homepage');if(next.href===url.href)fail('redirect_loop');url=next;redirected=true;continue}
 if(r.status!==200)fail('http_non_200');const data=metadata(r.body,r.headers);return {status:'verified',record:{domain,url:url.href,title:data.title,description:data.description,checked_at:new Date().toISOString(),source_kind:'verified_homepage_metadata',source_ref:url.href,discovered_via:'Owner-authorized public official site and linked proof pages',discovery_release:'formatx-official-20261230',discovery_rank:seed.harmonicRank,robots_checked:true,https_verified:true,license_note:'Factual title and URL; short site-provided meta description when available, original owner rights retained'}};
 }
 }catch(e){return {status:'skipped',reason:/^[a-z_]+$/.test(e.code||'')?e.code:'invalid_response',domain};}
}
export async function readSeeds(file){const bytes=await fs.readFile(file);if(createHash('sha256').update(bytes).digest('hex')!==SEED_SHA)fail('seed_digest_mismatch');const rows=bytes.toString('utf8').trim().split('\n').map(JSON.parse);if(rows.length!==50000||new Set(rows.map(r=>r.domain)).size!==rows.length||rows.some((r,i)=>r.sourceRelease!==SOURCE||r.kind!=='historical-discovery-seed-not-verified-page'||!Number.isSafeInteger(r.harmonicRank)||i&&r.harmonicRank<=rows[i-1].harmonicRank))fail('seed_schema');return rows;}
export async function batch(rows,cursor,size,options={}){
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>=rows.length||!Number.isSafeInteger(size)||size<1||size>100)fail('batch_bounds');
 const selected=rows.slice(cursor,cursor+size),result=new Array(selected.length);let next=0;
 await Promise.all(Array.from({length:Math.min(4,selected.length)},async()=>{while(next<selected.length){const i=next++;result[i]=await verifySeed(selected[i],options)}}));
 return {records:result.filter(r=>r.status==='verified').map(r=>r.record),skips:result.filter(r=>r.status==='skipped'),summary:{source:SOURCE,seed_sha256:SEED_SHA,seed_total:rows.length,cursor,next_cursor:cursor+selected.length,attempted:result.length,verified_homepages:result.filter(r=>r.status==='verified').length,not_verified:result.filter(r=>r.status==='skipped').length,max_concurrency:4,domain_deadline_ms:DOMAIN_DEADLINE,robots_cap_bytes:MAX_ROBOTS,html_cap_bytes:MAX_HTML,checked_at:new Date().toISOString(),warning:'Historical seed counts are not verified pages. Only verified_homepages may be considered for review, not automatic publication.'}};
}

export const urls=['https://formatxsuite.com/','https://www.formatxsuite.com/','https://formatxsuite.com/scifi-ui','https://formatxsuite.com/scifi-ui/','https://formatxsuite.com/scifi-ui/verification.html','https://formatxsuite.com/scifi-ui/technical-report.html','https://formatxsuite.com/scifi-ui/security.html','https://formatxsuite.com/scifi-ui/downloads/'];
export async function collect(out, options={}){
 const byURL=new Map(),skip=[],alias=[];
 for(let i=0;i<urls.length;i++){
    const r=await verifySeed({domain:'formatxsuite.com',url:urls[i],harmonicRank:i+1},options);
    if(r.status==='verified'){
       const rec=r.record;if(urls[i]!==rec.url)alias.push({from:urls[i],to:rec.url,checked_at:rec.checked_at});
       byURL.set(rec.url,rec);
    }else skip.push({url:urls[i],reason:r.reason});
    if(i+1<urls.length&&!options.fetcher)await new Promise(r=>setTimeout(r,5000));
 }
 const recs=[...byURL.values()];await fs.mkdir(out,{recursive:true});
 const files={'verified-homepages.jsonl':recs.map(x=>JSON.stringify(x)).join('\n')+(recs.length?'\n':''),'skipped-seeds.jsonl':skip.map(x=>JSON.stringify(x)).join('\n')+(skip.length?'\n':''),'aliases.json':JSON.stringify(alias,null,2)+'\n','summary.json':JSON.stringify({attempted:urls.length,verified_homepages:recs.length,verified_aliases:alias.length,not_verified:skip.length,source:'formatx-official-20261230',checked_at:new Date().toISOString()},null,2)+'\n'};
 for(const [name,v] of Object.entries(files))await fs.writeFile(path.join(out,name),v,{flag:'wx'});
 await fs.writeFile(path.join(out,'SHA256SUMS'),Object.entries(files).map(([k,v])=>createHash('sha256').update(v).digest('hex')+'  '+k).join('\n')+'\n',{flag:'wx'});console.log(files['summary.json']);return {recs,alias,skip};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){await collect(process.argv[2]||'formatx-output');}
