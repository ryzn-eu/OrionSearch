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
  await Promise.all(tasks);
  if (page === 1 && sources.includes("News")) {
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
  }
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
async function staticSearch(data){
  const q=data.get('q'), page=Number(data.get('page'));
  let rows=[], corrected='',offline=false;
  try {
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8500);
    try {
      const r=await fetch('https://orion-search-api.se-02-ba-bro.workers.dev/search?'+new URLSearchParams({q,page}),{referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok)throw Error();
      const d=await r.json();rows=d.rows;corrected=d.corrected||'';
      if(!Array.isArray(rows)||!rows.length)throw Error()
    }finally{clearTimeout(timeout)}
  }catch{
    offline=true;
    const copy=new URLSearchParams(data);
    if(/\bnatle\b/i.test(q)){corrected=q.replace(/\bnatle\b/ig,'natale');copy.set('q',corrected)}
    try{rows=(await (await fallbackSearch(copy)).json()).rows}catch{rows=[]}
  }
  if(page===1){
    const term=(corrected||q).toLowerCase().trim();
    const local=[
      ['Orion! – Ricerca sul web','https://orionsearch.it/','orionsearch.it','Cerca sul web, tra immagini, libri e notizie.'],
      ['Horizon Santa Tracker','https://sb-horizon.eu/santatracker/','santa tracker natale babbo natale santatracker','Segui in 3D il viaggio della slitta di Babbo Natale.'],
      ['Natale – Enciclopedia','https://it.wikipedia.org/wiki/Natale','natale','Storia e tradizioni della festa del 25 dicembre.'],
      ['Orion AI','https://orion-ai.it/','orion ai','Assistente di Horizon.']
    ].filter(x=>term.length>=3&&(x[2]===term||x[2].split(" ").includes(term)||x[0].toLowerCase()===term)).map(([title,url,_,text])=>({title,url,text}));
    rows=[...local,...rows,...news.filter(r=>r.title.toLowerCase().includes(term)).map(r=>({...r,news:true}))];
  }
  rows=uniqueRows(rows);
  rows.sort((a,b)=>Number(!!(a.kind||a.news))-Number(!!(b.kind||b.news)));
  return {ok:true,json:async()=>({rows,corrected,errors:offline?[1]:[]})}
}
