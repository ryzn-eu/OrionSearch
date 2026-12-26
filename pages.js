// Static provider adapter for GitHub Pages. No secrets in the browser.
async function fallbackSearch(data) {
  const q = data.get("q"),
    page = Number(data.get("page")),
    errors = [],
    rows = [];
  const sources = data.getAll("source");
  const tasks = [];
  async function read(name, url, parse) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!r.ok) throw Error();
      rows.push(...parse(await r.json()));
    } catch {
      errors.push(name);
    }
  }
  if (sources.includes("wikipedia"))
    tasks.push(
      read(
        "Wikipedia",
        "https://it.wikipedia.org/w/api.php?" +
          new URLSearchParams({
            action: "query",
            list: "search",
            srsearch: q,
            sroffset: (page - 1) * 10,
            origin: "*",
            format: "json",
          }),
        (d) =>
          d.query.search.map((i) => ({
            title: i.title,
            url: "https://it.wikipedia.org/?curid=" + Number(i.pageid),
            source: "Wikipedia",
            text: i.snippet.replace(/<[^>]+>/g, ""),
          })),
      ),
    );
  if (sources.includes("books"))
    tasks.push(
      read(
        "Open Library",
        "https://openlibrary.org/search.json?" +
          new URLSearchParams({ q, page, limit: 10 }),
        (d) =>
          d.docs.map((i) => ({
            title: i.title,
            url: "https://openlibrary.org" + i.key,
            source: "Open Library",
            kind: "Libri",
            image: i.cover_i ? "https://covers.openlibrary.org/b/id/" + Number(i.cover_i) + "-M.jpg" : "",
            text: (i.author_name || []).join(", "),
          })),
      ),
    );
  if (sources.includes("images"))
    tasks.push(read("Wikimedia Commons", "https://commons.wikimedia.org/w/api.php?" +
      new URLSearchParams({action:"query", generator:"search", gsrsearch:q, gsrnamespace:6,
        gsrlimit:12, gsroffset:(page-1)*12, prop:"imageinfo", iiprop:"url|mime", iiurlwidth:480,
        origin:"*", format:"json"}),
      d=>Object.values(d.query?.pages || {}).flatMap(i=>{
        const info=i.imageinfo?.[0];
        if(!info?.mime?.startsWith("image/") || !info.thumburl) return [];
        return [{title:i.title.replace(/^File:/,""),url:info.descriptionurl,
          image:info.thumburl,source:"Wikimedia Commons",kind:"Immagini",text:"Apri la pagina del file per consultare autore e licenza."}];
      })));
  if (page === 1 && sources.includes("News")) tasks.push((async () => {
    let feed = news;
    if (!feed.length) try { const r=await fetch("news.json",{signal:AbortSignal.timeout(7000)}); if(r.ok) feed=await r.json(); } catch { errors.push("News"); }
    rows.push(
      ...feed
        .filter((r) =>
          q
            .toLowerCase()
            .split(/\s+/)
            .every((t) => r.title.toLowerCase().includes(t)),
        )
        .map((r) => ({ ...r, news: true })),
    );
  })());
  await Promise.all(tasks);
  return Response.json({ rows, errors, suggest: [] });
}


function canonical(raw) {
  try {
    const u=new URL(raw);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password)return '';
    for(const k of [...u.searchParams.keys()])if(/^(utm_.*|fbclid|gclid|msclkid|mc_cid|mc_eid|yclid)$/i.test(k))u.searchParams.delete(k);
    u.searchParams.sort();
    return u.host.replace(/^www\./,'')+u.pathname.replace(/\/(index\.html?)?$/i,'')+u.search;
  }catch{return ''}
}
function uniqueRows(items){
  const urls=new Set(),titles=new Set(),rows=[];
  for(const item of items){
    const key=canonical(item.url);
    if(!key||urls.has(key)||!item.title)continue;
    const title=key.split('/')[0]+' '+item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(item.title.length>22&&titles.has(title)&&!item.kind)continue;
    urls.add(key);titles.add(title);rows.push(item)
  }
  return rows
}
// Treat a response containing only media or encyclopedia entries as partial.
function searchTerms(value) {
  return [...new Set(String(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [])];
}
function isWeb(row) {
  return !row.kind && !row.news && !/(^|\.)wikipedia\.org\//i.test(canonical(row.url));
}
function relevance(row, words) {
  const tokens=new Set(searchTerms([row.title,row.text,canonical(row.url).split('?')[0]].join(' ')));
  return words.filter(w=>tokens.has(w)).length;
}
function importantTerms(q) {
  return searchTerms(q).filter(w=>(w.length>=3 || /^\d+$/.test(w))&&!['per','con','del','della','che','una','gli','dei','the','www','com'].includes(w));
}
function rankedWeb(rows,q) {
  const words=importantTerms(q);
  const score=row=>relevance(row,words);
  const external=rows.filter(isWeb).filter(r=>{
    if(!words.length)return true;
    const tokens=searchTerms([r.title,r.text,r.url].join(' '));
    return words.every(w=>!/^\d+$/.test(w)||tokens.includes(w)) &&
      score(r)>=Math.ceil(words.length/2);
  });
  external.sort((a,b)=>score(b)-score(a));
  return [...external,...rows.filter(r=>!isWeb(r))];
}
// Retrieve directly cited HTTPS destinations only when the web index is sparse.
// Never use these supplementary links for automatic navigation.
async function citedSites(q,page) {
  const words=importantTerms(q);
  if(!words.length)return [];
  const params=new URLSearchParams({action:'query',generator:'search',gsrsearch:q,gsrlimit:3,
    gsroffset:(page-1)*3,prop:'extlinks',ellimit:150,format:'json',formatversion:2,origin:'*'});
  const r=await fetch('https://it.wikipedia.org/w/api.php?'+params,{signal:AbortSignal.timeout(3500),referrerPolicy:'no-referrer'});
  if(!r.ok)return [];
  const links=[];
  for(const entry of (await r.json()).query?.pages||[]) {
    for(const ref of entry.extlinks||[]) {
      try {
        const u=new URL(ref.url),host=u.hostname.replace(/^www\./,'');
        if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||!host.includes('.')||
          /(^|\.)(archive\.org|wikipedia\.org|wikimedia\.org|bing\.com|duckduckgo\.com|google\.com|yahoo\.com|t\.co|bit\.ly)$/i.test(host))continue;
        const path=decodeURIComponent(u.pathname).replace(/\.[a-z]{2,5}$/i,'').replace(/[/_-]+/g,' ').trim();
        if(relevance({url:u.href},words)<Math.min(2,words.length))continue;
        const heading=path.split(' ').filter(x=>x.length>1&&!/^\d+$/.test(x)).join(' ');
        links.push({url:u.href,title:heading.length>14?heading.charAt(0).toUpperCase()+heading.slice(1,110):host,
          text:'Approfondimento su '+entry.title, supplementary:true});
      }catch{continue}
    }
  }
  const seen=new Set();
  return links.sort((a,b)=>a.url.length-b.url.length).filter(r=>{
    const host=new URL(r.url).hostname.replace(/^www\./,'');
    if(seen.has(host))return false;
    seen.add(host);return true;
  }).slice(0,6);
}

async function webIndex(q,page,ms) {
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),ms);
  try {
    const r=await fetch('https://orion-search-api.se-02-ba-bro.workers.dev/search?'+new URLSearchParams({q,page}),{referrerPolicy:'no-referrer',signal:controller.signal});
    if(!r.ok)throw Error();
    const d=await r.json();
    if(!Array.isArray(d.rows))throw Error();
    return {rows:uniqueRows(d.rows.filter(r=>r && typeof r.title==='string')),corrected:typeof d.corrected==='string'?d.corrected:''};
  }finally{clearTimeout(timeout)}
}
// Keep successful searches in this tab only. Never cache fallback responses.
const recentSearches = new Map();
async function staticSearch(data, onPartial){
  const key = data.toString();
  const cached = recentSearches.get(key);
  if (cached && Date.now() < cached.expires) return Response.json(cached.result);
  recentSearches.delete(key);
  const q=data.get('q'), page=Number(data.get('page'));
  let rows=[], corrected='',offline=false;
  try {
    ({rows,corrected}=await webIndex(q,page,8500));
    if(!rows.length)throw Error();
  }catch{
    offline=true;
    const copy=new URLSearchParams(data);
    if(/\bnatle\b/i.test(q)){corrected=q.replace(/\bnatle\b/ig,'natale');copy.set('q',corrected)}
    try{rows=(await (await fallbackSearch(copy)).json()).rows}catch{rows=[]}
  }
  rows=rankedWeb(uniqueRows(rows.filter(r=>r && typeof r.title==='string')),corrected||q);
  if(rows.filter(isWeb).length<3){
    const term=corrected||q;
    const phrase=!offline && term.length<=238 && /^[\p{L}\p{N} ]+$/u.test(term) && term.includes(' ');
    if(rows.length) onPartial?.(rows);
    const [more,cited]=await Promise.all([
      phrase?webIndex('"'+term+'"',page,4800).then(d=>d.rows.filter(isWeb)).catch(()=>[]):[],
      citedSites(term,page).catch(()=>[])
    ]);
    rows=rankedWeb(uniqueRows([...rows,...more,...cited]),term);
    if(!rows.some(isWeb))offline=true;
  }
  if(page===1){
    const term=(corrected||q).toLowerCase().trim();
    const local=[
      ['Orion! – Ricerca sul web','https://orionsearch.it/','orionsearch.it','Cerca sul web, tra immagini, libri e notizie.'],
      ['Horizon Santa Tracker','https://sb-horizon.eu/santatracker/','santa tracker natale babbo natale santatracker','Segui in 3D il viaggio della slitta di Babbo Natale.'],
      ['Natale – Enciclopedia','https://it.wikipedia.org/wiki/Natale','natale','Storia e tradizioni della festa del 25 dicembre.'],
      ['Orion AI','https://orion-ai.it/','orion ai','Assistente di Horizon.']
    ].filter(x=>term.length>=3&&(x[2]===term||(term==='orion search'&&x[2]==='orionsearch.it')||x[2].split(" ").includes(term)||x[0].toLowerCase()===term)).map(([title,url,_,text])=>({title,url,text}));
    rows=[...local,...rows,...news.filter(r=>r.title.toLowerCase().includes(term)).map(r=>({...r,news:true}))];
  }
  rows=uniqueRows(rows);
  rows.sort((a,b)=>Number(!!(a.kind||a.news))-Number(!!(b.kind||b.news)));
  const result={rows,corrected,errors:offline?[1]:[]};
  if(!offline && rows.length){
    recentSearches.set(key,{result,expires:Date.now()+60000});
    if(recentSearches.size>20) recentSearches.delete(recentSearches.keys().next().value);
  }
  return Response.json(result);
}
