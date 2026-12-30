const {chromium}=require('playwright');const {createServer}=require('node:http');const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const stats=JSON.parse(fs.readFileSync(__dirname+'/stats-fixture.json','utf8'));
const root=path.dirname(__dirname), mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let f=u.pathname==='/v-verified-official-r2/'?'v-verified-official-r2/index.html':u.pathname.slice(1);const full=path.resolve(root,f);if(!full.startsWith(root+'/')||!fs.existsSync(full)){res.writeHead(404);res.end();return;}res.setHeader('content-type',mime[path.extname(f)]||'text/plain');fs.createReadStream(full).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
  for(const viewport of [{width:1280,height:800},{width:393,height:873}]){
    const page=await browser.newPage({viewport});let calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://gamestech-search-api.netlify.app/api/**',async route=>{
      const req=route.request(),u=req.url();const headers={'access-control-allow-origin':'*','content-type':'application/json','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(u.endsWith('/stats'))return route.fulfill({status:200,headers,body:JSON.stringify(stats)});
      const q=JSON.parse(req.postData()||'{}');calls.push(q);
      const base={total:0,items:[],pages:0,page:1,truncated:false,total_is_lower_bound:false,elapsed_ms:.719,correction:null,server_side:true,live_status:'not_requested'};
      if(q.q==='GitHub')base.total=1,base.items=[{title:'GitHub',url:'https://github.com/',snippet:'',lang:'en',source_kind:'official',reason:'Ellenőrzött hivatalos kezdőlap'}],base.pages=1;
      if(q.live){base.live_status='provider_index';base.live_added=1;base.items.push({title:'All releases of formatx // Lib.rs',url:'https://lib.rs/crates/formatx/versions',snippet:'',lang:'und',source_kind:'mwmbl_live',reason:'Mwmbl'});}
      await route.fulfill({status:200,headers,body:JSON.stringify(base)});
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/v-verified-official-r2/');
    await page.waitForFunction(()=>document.querySelector('#connection').textContent.toLowerCase().includes('betöltve'));assert.match(await page.locator('#prompt').innerText(),/71.699/);
    await page.locator('#q').fill('FormatX');await page.locator('#q').press('Enter');await page.locator('#hits li').first().waitFor();
    assert.equal(await page.locator('#hits li').count(),6);assert.equal(await page.locator('#hits li').first().locator('h3 a').getAttribute('href'),'https://formatxsuite.com/');
    assert.match(await page.locator('#summary').innerText(),/5 ellenőrzött helyi találat/);assert.match(await page.locator('#summary').innerText(),/0 szerverindex-találat/);assert.equal(await page.locator('#empty').isVisible(),false);assert.equal(calls.at(-1).live,true);
    await page.locator('#liveResultToggle').click();await page.waitForFunction(()=>document.querySelectorAll('#hits li').length===5);assert.equal(calls.at(-1).live,false);assert.equal(await page.locator('#hits li').count(),5);
    await page.locator('#q').fill('www.formatxsuite.com');await page.locator('#q').press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#hits li').length===1);assert.equal(await page.locator('#hits li h3 a').getAttribute('href'),'https://formatxsuite.com/');
    await page.locator('#q').fill('GitHub');await page.locator('#q').press('Enter');await page.waitForFunction(()=>document.querySelector('#hits li h3 a')?.href==='https://github.com/');assert.equal(await page.locator('#hits li').count(),1);assert.doesNotMatch(await page.locator('#summary').innerText(),/helyi/);
    assert.deepEqual(errors,[]);await page.locator('#backHome').click();await page.locator('#examples').waitFor({state:'visible'});assert.equal(await page.locator('#examples button').count(),4);
    console.log('PASS',viewport,'FormatX ON/OFF, alias, GitHub unchanged, 4 demo controls, no JS errors');
    await page.close();
  }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
