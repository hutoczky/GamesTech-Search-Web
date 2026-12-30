import {lookup} from 'node:dns/promises';
import https from 'node:https';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,mkdtemp,rm,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const agent='GamesTechSearchPreview/1.0 (+https://github.com/hutoczky/GamesTech-Search-Web)';
const hosts=new Set(['en.wikipedia.org','hu.wikipedia.org','de.wikipedia.org','fr.wikipedia.org','commons.wikimedia.org','upload.wikimedia.org']);
const licenses=new Set(['CC0','Public domain','CC BY 4.0','CC BY-SA 4.0','CC BY 3.0','CC BY-SA 3.0']);
export function publicIPv4(ip){
 const p=ip.split('.').map(Number);if(p.length!==4||p.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
 const [a,b,c]=p;
 return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);
}
export function allowedURL(raw){
 const u=new URL(raw);if(u.protocol!=='https:'||u.port||u.username||u.password||!hosts.has(u.hostname)||u.hash)throw Error('URL rejected');return u;
}
export function robotsAllows(text,path){
 // Parse user-agent groups and precedence. Treat malformed/no rules as deny if no explicit group.
 const groups=[];let group=null,fields=false;
 for(const raw of text.split(/\r?\n/)){
   const m=raw.replace(/#.*$/,'').match(/^\s*([^:]+):\s*(.*?)\s*$/);if(!m)continue;
   const field=m[1].trim().toLowerCase(),v=m[2];
   if(field==='user-agent'){
      if(!group||fields){group={agents:[],rules:[]};groups.push(group);fields=false;}
      group.agents.push(v.toLowerCase());
   }else if(group&&(field==='allow'||field==='disallow')){
      fields=true;if(v)group.rules.push([field,v]);
   }
 }
 const exact=groups.filter(g=>g.agents.some(x=>x!=='*'&&agent.toLowerCase().startsWith(x)));
 const selected=exact.length?exact:groups.filter(g=>g.agents.includes('*'));
 if(!selected.length)return false;
 let best=-1,allowed=true;
 for(const g of selected)for(const [field,rule] of g.rules){
   // Escaping regex meta, preserving robots wildcard and terminal anchor.
   const end=rule.endsWith('$');const body=end?rule.slice(0,-1):rule;
   const re=new RegExp('^'+body.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+(end?'$':''));
   const priority=body.replace(/\*/g,'').length;
   if(re.test(path)&&(priority>best||(priority===best&&field==='allow'))){best=priority;allowed=field==='allow';}
 }
 return allowed;
}
const robotCache=new Map();
async function request(raw,cap,types){
 const u=allowedURL(raw);const ips=await lookup(u.hostname,{family:4,all:true});
 if(!ips.length||ips.some(x=>!publicIPv4(x.address)))throw Error('non-public DNS');
 const ip=ips[0].address;
 return new Promise((resolve,reject)=>{
   const req=https.request(u,{method:'GET',family:4,autoSelectFamily:false,lookup:(name,opts,cb)=>cb(null,ip,4),headers:{'User-Agent':agent,'Accept':types.join(', '),'Accept-Encoding':'identity'},timeout:8000},res=>{
     const type=String(res.headers['content-type']||'').split(';')[0].trim();
     if(![200].includes(res.statusCode)||!types.includes(type)||Number(res.headers['content-length']||0)>cap){res.destroy();reject(Error('response rejected: '+res.statusCode+' '+type));return;}
     const chunks=[];let total=0;res.on('data',data=>{total+=data.length;if(total>cap){req.destroy(Error('body too big'));return;}chunks.push(data);});
     res.on('end',()=>resolve(Buffer.concat(chunks)));res.on('error',reject);
   });req.on('timeout',()=>req.destroy(Error('request timeout')));req.on('error',reject);req.end();
   const timer=setTimeout(()=>req.destroy(Error('deadline')),10000);req.on('close',()=>clearTimeout(timer));
 });
}
async function checked(raw,limit,types){
 const u=allowedURL(raw);
 if(!robotCache.has(u.origin))robotCache.set(u.origin,await request(u.origin+'/robots.txt',256000,['text/plain']).then(b=>b.toString('utf8')));
 if(!robotsAllows(robotCache.get(u.origin),u.pathname+u.search))throw Error('robots disallows request');
 return request(u,limit,types);
}
function api(origin,params){return new URL('/w/api.php?'+new URLSearchParams({format:'json',formatversion:'2',...params}),origin).href;}
function plain(x){if(typeof x!=='string')throw Error('missing attribution');return x.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').trim().slice(0,200);}
async function collect(pageURL,outdir){
 const u=allowedURL(pageURL);if(!u.hostname.endsWith('.wikipedia.org')||!u.pathname.startsWith('/wiki/')||u.search)throw Error('not supported article');
 const title=decodeURIComponent(u.pathname.slice(6));if(!title||title.length>180||title.includes(':'))throw Error('not article');
 // PageImages provides the page's actual featured image name, not a guessed image.
 const pageData=JSON.parse(await checked(api(u.origin,{action:'query',prop:'pageimages',piprop:'name',titles:title}),500000,['application/json']));
 const p=pageData?.query?.pages?.[0];if(!p||p.missing||!p.pageimage||p.title.replace(/ /g,'_')!==title.replace(/ /g,'_'))throw Error('no exact page preview');
 const fileTitle='File:'+p.pageimage;
 const info=JSON.parse(await checked(api('https://commons.wikimedia.org',{action:'query',prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:'320',titles:fileTitle}),1000000,['application/json']));
 const f=info?.query?.pages?.[0];const image=f?.imageinfo?.[0];const meta=image?.extmetadata;
 const license=meta?.LicenseShortName?.value,credit=plain(meta?.Artist?.value);
 if(!licenses.has(license)||!credit||meta?.Restrictions?.value||!image.thumburl||!['image/jpeg','image/png','image/webp'].includes(image.mime))throw Error('license/type not eligible');
 const source=new URL('/wiki/'+encodeURI(fileTitle.replace(/ /g,'_')),'https://commons.wikimedia.org').href;
 if(new URL(image.thumburl).hostname!=='upload.wikimedia.org')throw Error('unapproved CDN');
 const bytes=await checked(image.thumburl,800000,['image/jpeg','image/png','image/webp']);
 const raster=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'jpeg':bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'webp':null;
 if(!raster)throw Error('invalid raster signature');
 const hash=createHash('sha256').update(bytes).digest('hex');
 const temp=await mkdtemp(join(tmpdir(),'gtpreview-'));
 try{
   const input=join(temp,'source');const output=join(temp,'output.webp');await writeFile(input,bytes);
   // Decode only the accepted raster formats, strictly limited resources; fit without crop.
   execFileSync('convert',['-limit','memory','64MiB','-limit','map','128MiB','-limit','disk','128MiB','-limit','area','8MP',raster+':'+input+'[0]','-auto-orient','-strip','-resize','160x100>','-background','#171d26','-gravity','center','-extent','160x100','-quality','80',output],{timeout:10000});
   const clean=await readFile(output);if(clean.length>50000)throw Error('preview over budget');
   const finalHash=createHash('sha256').update(clean).digest('hex');
   await writeFile(join(outdir,'thumbs',finalHash+'.webp'),clean);
   return {path:'thumbs/'+finalHash+'.webp',width:160,height:100,credit,license,source,sourceSha256:hash};
 }finally{await rm(temp,{recursive:true,force:true});}
}
export async function main(inputfile,outdir){
 const pages=JSON.parse(await readFile(inputfile,'utf8'));if(!Array.isArray(pages)||pages.length>10)throw Error('maximum 10 explicitly supplied verified indexed pages');
 await mkdir(join(outdir,'thumbs'),{recursive:true});const manifest=Object.create(null),skips=[];
 for(const raw of [...new Set(pages)]){
   try {const u=allowedURL(raw);manifest[u.href]=await collect(u.href,outdir);}catch(e){skips.push({page:raw,error:e.message});}
 }
 const body='"use strict";window.gamesTechThumbnailManifest=Object.freeze('+JSON.stringify(manifest)+');\n';
 await writeFile(join(outdir,'thumbnail-manifest.js.tmp'),body);
 await rename(join(outdir,'thumbnail-manifest.js.tmp'),join(outdir,'thumbnail-manifest.js'));
 console.log(JSON.stringify({verified:Object.keys(manifest).length,skips},null,2));
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])await main(process.argv[2],process.argv[3]);
