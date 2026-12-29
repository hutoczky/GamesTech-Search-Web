// Both SQLite and the Rust query planner run in the visitor's browser.
// Only this fixed, attributed FTS5 snapshot is opened. No URL or SQL input.
export async function openIndex(sqlite, compiled, bytes) {
  const {instance:{exports:planner}} = await WebAssembly.instantiate(compiled,{});
  const {capi, wasm} = sqlite;
  const db=new sqlite.oo1.DB(":memory:","c");
  const p=wasm.allocFromTypedArray(new Uint8Array(bytes));
  const rc=capi.sqlite3_deserialize(db.pointer,"main",p,bytes.byteLength,bytes.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE|capi.SQLITE_DESERIALIZE_READONLY);
  if(rc)throw Error("SQLite "+rc);
  db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY");
  if(db.selectValue("PRAGMA quick_check")!=="ok")throw Error("Sérült index");
  const dictionary=db.selectValues("SELECT term FROM dictionary ORDER BY term");
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  function plan(query,repair=false){
    const input=encoder.encode(JSON.stringify({query,dictionary:repair?dictionary:undefined}));
    const location=planner.reserve(input.length);
    if(!location)throw Error("400");
    new Uint8Array(planner.memory.buffer,location,input.length).set(input);
    const out=planner.evaluate();
    if(!out)throw Error("400");
    return JSON.parse(decoder.decode(new Uint8Array(planner.memory.buffer,out,planner.length())));
  }
  const sourceRef=db.selectArrays("PRAGMA table_info(attribution)").some(row=>row[1]==="source_ref")?"a.source_ref":"NULL AS source_ref";
  function stats(){
    const per_host=Object.fromEntries(db.selectArrays("SELECT host,count(*) FROM docs GROUP BY host ORDER BY host"));
    const languages=db.selectValues("SELECT DISTINCT lang FROM docs ORDER BY lang");
    const [documents,collected]=db.selectArray("SELECT count(*),max(indexed) FROM docs");
    const source_kinds=Object.fromEntries(db.selectArrays("SELECT source_kind,count(*) FROM attribution GROUP BY source_kind"));
    const translated=db.selectValue("SELECT count(*) FROM attribution WHERE hu_title IS NOT NULL");
    const translation_languages=db.selectValues("SELECT DISTINCT lang FROM docs JOIN attribution ON doc=id WHERE hu_title IS NOT NULL ORDER BY lang");
    const examples=db.selectValues("SELECT title FROM docs WHERE lang='hu' AND title IN ('Budapest','Naprendszer','Hegedű','Adatbázis') ORDER BY id");
    return {documents,collected,translated,source_kinds,hosts:Object.keys(per_host),per_host,languages,examples,translation:translated>0,translation_languages,edition:true};
  }
  function search(query){
    const start=performance.now();
    let q=plan(query);
    const lang=["hu","en"].includes(query.mode)?query.mode:query.lang||"";
    const filter=" AND (?2='' OR d.host=?2) AND (?3='' OR d.lang=?3)";
    const browse=!q.expression;
    let fts="idx";
    const from=()=> (browse?"docs d JOIN attribution a ON a.doc=d.id WHERE ?1=''":
      fts+" JOIN docs d ON d.id="+fts+".rowid JOIN attribution a ON a.doc=d.id WHERE "+fts+" MATCH ?1")+filter;
    const count=expression=>db.selectValue("SELECT count(*) FROM "+from(),[expression,q.host,lang]);
    if(!browse && !q.title.includes(" ") && [...q.title].length===4 && q.expression!==q.exact_expression && count(q.exact_expression)){
      q.expression=q.exact_expression;
    }
    let total=count(q.expression);
    if(!total && !browse){
      if(!q.host && !lang && query.mode==="all" && !query.q.includes('"')){
        fts="translated";
        total=count(q.expression);
        if(!total)fts="idx";
      }
      if(!total){
        const alternative=plan(query,true);
        if(alternative && (total=count(alternative.expression)))q=alternative;
      }
    }
    const pages=Math.ceil(total/5),page=Math.min(Math.max(query.page||1,1),pages||1);
    const order=query.mode==="recent"?"d.indexed DESC,d.id DESC":browse?"d.title_key":
      "d.spam ASC,(d.title_key=?4) DESC,(d.title_key<>'' AND d.title_key IN (?8,?9)) DESC,"+
      "(d.id IN (SELECT rowid FROM "+fts+" WHERE "+fts+" MATCH ?7)) DESC,"+
      "(instr(' '||d.title_key||' ',' '||?4||' ')>0) DESC,bm25("+fts+",6.0,1.0)";
    const rows=db.selectObjects(
      "SELECT d.url,d.title,d.body AS snippet,d.lang,d.indexed,a.revision,a.source_kind,"+sourceRef+",a.hu_title,a.hu_text,d.spam,"+
      "d.title_key=?4 AS exact,?7 AS expr,d.title_key<>'' AND d.title_key IN (?8,?9) AS stem FROM "+
      from()+" ORDER BY "+order+",d.url LIMIT ?5 OFFSET ?6",
      [q.expression,q.host,lang,q.title,5,(page-1)*5,q.exact_expression,...q.title_stems]);
    const items=rows.map(({url,title,snippet,lang,indexed,revision,source_kind,source_ref,hu_title,hu_text,spam,exact,stem})=>({
      url,title,snippet,lang,indexed,revision,source_kind,source_ref,
      translation:hu_title?{title:hu_title,snippet:hu_text,edited:true}:null,
      reason:query.mode==="recent"?"Gyűjtési idő":browse?"Cím szerinti sorrend":
        fts==="translated"?"Egyezés a magyar fordításban":spam?"Ismétlődő kulcsszavak":
        exact?"Pontos cím":stem?"Szótő egyezik a címmel":"Szöveges egyezés"
    }));
    return {total,items,page,pages,elapsed_ms:performance.now()-start,correction:q.correction};
  }
  return {stats,search,close:()=>db.close()};
}
