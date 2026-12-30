import test from 'node:test';
import assert from 'node:assert/strict';
import {verifySeed,robotsAllowed,publicIP,metadata} from './verify-formatx.mjs';
const seed={domain:'formatxsuite.com',url:'https://formatxsuite.com/scifi-ui/security.html',harmonicRank:1};
const html='<html><head><title>Biztonsági modell | FormatX</title><meta name="description" content="Biztonsági modell."></head><body></body></html>';
const robots={status:200,headers:{'content-type':'text/plain'},body:'User-agent: *\nAllow: /'};
const page={status:200,headers:{'content-type':'text/html; charset=utf-8'},body:html};
test('real page URL is preserved with exact factual title',async()=>{
 const requested=[];
 const result=await verifySeed(seed,{fetcher:async(url,_,kind)=>{requested.push(url.href);return kind==='robots'?robots:page;}});
 assert.equal(result.status,'verified');assert.equal(result.record.url,seed.url);assert.equal(result.record.title,'Biztonsági modell | FormatX');assert.deepEqual(requested,['https://formatxsuite.com/robots.txt',seed.url]);
});
test('robots disallows specific proof page, no page request',async()=>{
 const r=await verifySeed(seed,{fetcher:async(url,_,kind)=>{assert.equal(kind,'robots');return {...robots,body:'User-agent: *\nDisallow: /scifi-ui/'};}});
 assert.equal(r.status,'skipped');assert.equal(r.reason,'robots_denied_or_unavailable');
});
test('reject offsite or private redirect and non-allowlisted routes',async()=>{
 for(const location of ['https://evil.com/','https://127.0.0.1/','https://formatxsuite.com/login','http://formatxsuite.com/']){
  const r=await verifySeed(seed,{fetcher:async(url,_,kind)=>kind==='robots'?robots:{status:301,headers:{location}}});
  assert.equal(r.status,'skipped');assert.equal(r.reason,'unsafe_redirect');
 }
});
test('verify www redirect to same canonical page, standalone aliases not duplicated',async()=>{
 let seen=[];
 const r=await verifySeed({...seed,url:'https://www.formatxsuite.com/'},{fetcher:async(url,_,kind)=>{seen.push(url.href);return kind==='robots'?robots:url.hostname.startsWith('www.')?{status:301,headers:{location:'https://formatxsuite.com/'}}:page}});
 assert.equal(r.status,'verified');assert.equal(r.record.url,'https://formatxsuite.com/');assert.equal(seen.length,4);
});
test('unverified noindex/unsafe title and private DNS rejected',()=>{
 assert.throws(()=>metadata(html,{'content-type':'text/html','x-robots-tag':'noindex'}));
 assert.equal(publicIP('169.254.169.254'),false);
 assert.equal(robotsAllowed('User-agent: *\nDisallow: /private','/private'),false);
});

test('specific known first-party recovery redirect is canonicalized; no arbitrary query',async()=>{const r=await verifySeed({...seed,url:'https://www.formatxsuite.com/'},{fetcher:async(url,_,kind)=>kind==='robots'?robots:url.hostname.startsWith('www.')?{status:302,headers:{location:'https://formatxsuite.com/?_fx_redirect_recovery=1'}}:page});assert.equal(r.status,'verified');assert.equal(r.record.url,'https://formatxsuite.com/');const e=await verifySeed(seed,{fetcher:async(url,_,kind)=>kind==='robots'?robots:{status:302,headers:{location:'https://formatxsuite.com/?arbitrary=1'}}});assert.equal(e.status,'skipped');});
