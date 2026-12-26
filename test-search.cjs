const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {test}=require('node:test');
const run=async(q,primary,phrase=[],refs=[])=>{
  const ctx={URL,URLSearchParams,Response,AbortController,AbortSignal,setTimeout,clearTimeout,news:[],
    fetch:async raw=>{
      const u=new URL(raw);
      if(u.hostname==='it.wikipedia.org')return Response.json({query:{pages:[{title:q,extlinks:refs.map(url=>({url}))}]}});
      return Response.json({rows:u.searchParams.get('q')===q?primary:phrase});
    }};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('pages.js','utf8'),ctx);
  const result=await ctx.staticSearch(new URLSearchParams({q,page:1}));
  return (await result.json()).rows.map(r=>r.url).join(',');
};
const wiki={title:'Roma',url:'https://it.wikipedia.org/wiki/Roma'};
test('partial index retries and keeps publisher URL once',async()=>{
 const row={title:'Meteo Roma',url:'https://meteo.it/roma'};
 assert.equal(await run('meteo roma',[wiki],[row,{...row,url:row.url+'?utm_source=x'}]),row.url+','+wiki.url);
});
test('unrelated snippets and different model numbers do not match',async()=>{
 assert.equal(await run('iphone 17 pro prezzo',[{title:'COVID-19 protection',url:'https://who.int'},{title:'iPhone 12 Pro prezzo',url:'https://example.it'}],[],['https://apple.com/iphone-17/']),'https://apple.com/iphone-17/');
});
test('reject unsafe or irrelevant links',async()=>{
 assert.equal(await run('Roma',[wiki],[],['javascript:alert("Roma")','https://roma@example.it/','https://example.it/foo','https://roma.it/']),'https://roma.it/,'+wiki.url);
});
test('shows initial rows before citations finish and reuses only fresh results',async()=>{
  let now=0, calls=0, release;
  const gate=new Promise(resolve=>{release=resolve});
  const ctx={URL,URLSearchParams,Response,AbortController,AbortSignal,setTimeout,clearTimeout,news:[],
    Date:{now:()=>now},fetch:async raw=>{
      calls++;
      if(new URL(raw).hostname==='it.wikipedia.org'){
        await gate;
        return Response.json({query:{pages:[]}});
      }
      return Response.json({rows:[{title:'Roma',url:'https://roma.it/'}]});
    }};
  vm.runInNewContext(fs.readFileSync('pages.js','utf8'),ctx);
  const data=new URLSearchParams({q:'Roma',page:1});
  let preview;
  const pending=ctx.staticSearch(data,rows=>{preview=rows});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(preview[0].url,'https://roma.it/');
  release();
  const first=await (await pending).json();
  assert.deepEqual(await (await ctx.staticSearch(data)).json(),first);
  assert.equal(calls,2);
  now=61000;
  await ctx.staticSearch(data);
  assert.equal(calls,4);
});
