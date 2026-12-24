const origins=['https://orionsearch.it','https://www.orionsearch.it','https://ryzn-eu.github.io'];
const clean=s=>(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ').replace(/&(#x?[\da-f]+|amp|quot|apos|lt|gt|nbsp);/gi,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '})[k]||String.fromCodePoint(Math.min(1114111,Number(k.slice(1).replace(/^x/i,'0x'))||32))).replace(/\s+/g,' ').trim().slice(0,480);
function link(url){
 try{let u=new URL(url,'https://duckduckgo.com');
 if(u.hostname.endsWith('duckduckgo.com')&&u.searchParams.has('uddg'))u=new URL(u.searchParams.get('uddg'));
 if(u.hostname.endsWith('bing.com')&&u.pathname==='/ck/a'){const v=u.searchParams.get('u');if(v?.startsWith('a1'))u=new URL(atob(v.slice(2).replace(/-/g,'+').replace(/_/g,'/')))}
 if(!/^https?:$/.test(u.protocol)||u.username||u.password||/^(.*\.)?(bing|duckduckgo)\.com$/.test(u.hostname))return '';
 return u.href}catch{return ''}
}
function rss(t){return [...t.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(([,s])=>{
 const field=k=>clean(s.split('<'+k+'>')[1]?.split('</'+k+'>')[0]);
 return {title:field('title'),url:link(field('link')),text:field('description')}
})}
async function ddg(r){
 const a=[];let item;
 const parser=new HTMLRewriter().on('.result', {element(){item={title:'',text:''};a.push(item)}})
 .on('.result__a',{element(e){if(item)item.url=link(e.getAttribute('href'))},text(t){if(item)item.title+=t.text}})
 .on('.result__snippet',{text(t){if(item)item.text+=t.text}});
 await parser.transform(r).text();return a.map(i=>({...i,title:clean(i.title),text:clean(i.text)}))
}
export default {async fetch(req,env,ctx){
 const u=new URL(req.url),q=(u.searchParams.get('q')||'').trim(),p=Number(u.searchParams.get('page')||1),o=req.headers.get('Origin');
 const headers={'Access-Control-Allow-Origin':origins.includes(o)?o:origins[0],'Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(req.method!=='GET'||u.pathname!='/search'||!q||q.length>240||!Number.isInteger(p)||p<1||p>10||o&&!origins.includes(o))return new Response('Bad request',{status:400,headers});
 const key=new Request(u.origin+'/v5?'+new URLSearchParams({q,page:p}));
 const cached=await caches.default.match(key);
 if(cached)return Response.json(await cached.json(),{headers});
 const common='natale natalizio capodanno cioccolato milano firenze torino napoli venezia bologna palermo italia europa ristorante ristoranti oroscopo ricette dolci immagini telefono cinema notizie tecnologia computer internet calcio musica orionsearch automobile viaggio viaggi vacanze wikipedia meteo previsioni giochi università diretta regali bambini'.split(' ');
 const corrected=q.replace(/\p{L}{5,}/gu,word=>{
 const a=word.toLowerCase();if(common.includes(a))return word;
 const candidates=common.filter(b=>{
 if(b.length!==a.length+1&&b.length!==a.length)return false;
 let i=0;while(i<a.length&&a[i]===b[i])i++;
 return b.length>a.length?b.slice(i+1)===a.slice(i):b[i]===a[i+1]&&a[i]===b[i+1]&&b.slice(i+2)===a.slice(i+2)
 });
 return candidates.length===1?candidates[0]:word
 });const query=encodeURIComponent(corrected),off=(p-1)*10;
 const wiki='https://it.wikipedia.org/w/api.php?action=query&list=search&format=json&sroffset='+off+'&srsearch='+query;
 const sources=[
 ['https://www.bing.com/search?format=rss&setlang=it&cc=IT&first='+(off+1)+'&q='+query,async r=>rss(await r.text())],
 ['https://html.duckduckgo.com/html/?kl=it-it&q='+query+'&s='+off,ddg],
 [wiki,async r=>(await r.json()).query.search.map(i=>({title:i.title,url:'https://it.wikipedia.org/wiki/'+encodeURIComponent(i.title.replaceAll(' ','_')),text:clean(i.snippet)}))],
 ['https://openlibrary.org/search.json?limit=8&page='+p+'&q='+query,async r=>(await r.json()).docs.map(i=>({title:i.title,url:'https://openlibrary.org'+i.key,kind:'Libri',text:(i.author_name||[]).join(', '),image:i.cover_i?'https://covers.openlibrary.org/b/id/'+Number(i.cover_i)+'-M.jpg':''}))],
 ['https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrwhat=text&gsrlimit=12&prop=imageinfo&iiprop=url%7Cmime&iiurlheight=360&iiurlwidth=480&gsroffset='+((p-1)*12)+'&gsrsearch='+query,async r=>Object.values((await r.json()).query?.pages||{}).flatMap(i=>{let f=i.imageinfo?.[0];return f?.thumburl&&f.mime.startsWith('image/')?[{title:i.title.slice(5),url:f.descriptionurl,image:f.thumburl,kind:'Immagini'}]:[]})],
 ['https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q='+query,async r=>{let d=await r.json();return p===1&&d.AbstractURL?[{url:d.AbstractURL,title:d.Heading,text:d.AbstractText}]:[]}],
 ['https://www.bing.com/news/search?format=rss&setlang=it&cc=it&q='+query,async r=>p===1?rss((await r.text()).replace(/<link>([^<]+)<\/link>/g,(_,s)=>{try{return '<link>'+new URL(clean(s)).searchParams.get('url')+'</link>'}catch{return ''}})).map(i=>({...i,kind:'Notizie'})):[]]
 ];
 sources.push(['https://api.openverse.org/v1/images/?page_size=10&page='+p+'&q='+query,async r=>(await r.json()).results.map(i=>({title:i.title,url:i.foreign_landing_url,image:i.thumbnail,kind:'Immagini',text:i.creator}))]);
 sources.push(['https://it.search.yahoo.com/search?p='+query+'&b='+(off+1),async r=>{
 let items=[],item;
 await new HTMLRewriter().on('div.algo',{element(){item={title:'',text:''};items.push(item)}}).on('div.algo h3 a',{element(e){let href=e.getAttribute('href')||'';let m=href.match(/\/RU=([^/]+)/);if(item)item.url=link(m?decodeURIComponent(m[1]):href)},text(t){if(item)item.title+=t.text}}).on('div.algo .compText',{text(t){if(item)item.text+=t.text}}).transform(r).text();
 return items.map(i=>({...i,title:clean(i.title),text:clean(i.text)}))}]);
 sources.push(['https://it.wikipedia.org/w/api.php?action=query&generator=search&gsrnamespace=0&gsrsearch='+query+'&gsroffset='+off+'&gsrlimit=10&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=480&format=json',async r=>Object.values((await r.json()).query?.pages||{}).flatMap(i=>i.thumbnail&&i.pageimage?[{title:i.title,kind:'Immagini',url:'https://it.wikipedia.org/wiki/File:'+encodeURIComponent(i.pageimage),image:i.thumbnail.source}]:[])]);
 const counts=[];
 const groups=await Promise.all(sources.map(async ([url,parse],i)=>{
 try{const r=await fetch(url,{headers:{'User-Agent':'OrionSearch/1.0 (+https://orionsearch.it/)','Accept-Language':'it-IT,it;q=0.9'},signal:AbortSignal.timeout(4200)});
 counts[i]=r.status;if(!r.ok)return [];let rows=(await parse(r)).filter(x=>x.title&&/^https?:\/\//i.test(x.url)).slice(0,12);counts[i]+=':'+rows.length;return rows}catch{counts[i]='error';return []}
 }));
 const rows=[];for(let i=0;i<12;i++)for(let g of groups)if(g[i])rows.push(g[i]);
 const words=corrected.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>=3);
 const filtered=rows.filter(i=>i.kind==='Immagini'||!words.length||words.some(w=>(i.title+' '+i.text+' '+i.url).toLowerCase().includes(w)));
 const seen=new Set();
 const unique=filtered.filter(r=>{try{
 const url=new URL(r.url);if(url.username||url.password)return false;
 for(const k of [...url.searchParams.keys()])if(/^(utm_.*|fbclid|gclid|msclkid)$/i.test(k))url.searchParams.delete(k);
 url.searchParams.sort();const id=url.host.replace(/^www\./,'')+url.pathname.replace(/\/$/,'')+url.search;
 if(seen.has(id))return false;seen.add(id);return true}catch{return false}});
 const data={rows:unique,corrected:corrected===q?'':corrected};
 if(rows.length)ctx.waitUntil(caches.default.put(key,Response.json(data,{headers:{'Cache-Control':'public,max-age=300'}})));
 return Response.json(data,{headers})
}}
