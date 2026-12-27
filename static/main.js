const $ = (s) => document.querySelector(s),
  out = $("#content"),
  input = $("#q"),
  dialog = $("dialog");
const lite = typeof staticSearch === "function";
const sources = lite
  ? { wikipedia: "Wikipedia", books: "Open Library", images: "Wikimedia Commons", News: "Notizie locali" }
  : {
      google: "Google",
      bing: "Bing",
      duckduckgo: "DuckDuckGo",
      Ecosia: "Ecosia",
      qwant: "Qwant",
      brave: "Brave",
      wikipedia: "Wikipedia",
      mojeek: "Mojeek",
      startpage: "Startpage",
      yahoo: "Yahoo",
      News: "Google News",
      Ahmia: "Ahmia · Onion",
    };
function read(k, d) {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
}
function write(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    alert("Salvataggio locale non disponibile");
  }
}
let enabled=Object.keys(sources);
let correction="";
let historyItems = read("orionHistory", []), remember = read("orionRemember", true), reduced = read("orionReduced", false), nextFilter = "Tutti";
let saved = read("stars", []),
  serial = 0,
  news = [],
  current = "",
  page = 1,
  results = [],
  filter = "Tutti",
  errors = [],
  related = [];
function el(type, text, cls) {
  const e = document.createElement(type);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function btn(label, fn, cls) {
  const b = el("button", label, cls);
  b.onclick = fn;
  return b;
}
for (const [id, title] of Object.entries(sources)) {
  const l = el("label"),
    c = el("input");
  c.type = "checkbox";
  c.checked = enabled.includes(id);
  c.value = id;
  l.append(c, title);
  $("#sources").append(l);
}
$("#prefs").onclick = () => dialog.showModal();
$("#privacy").onclick = () => dialog.showModal();
$("#remember").checked = remember;
$("#motion").checked = reduced;
document.body.classList.toggle("reduced",reduced);
$("#close").onclick = () => dialog.close();
dialog.onclose = () =>
  document
    .querySelectorAll("#sources input")
    .forEach((c) => (c.checked = enabled.includes(c.value)));
$("#apply").onclick = () => {
  const next = Array.from(
    document.querySelectorAll("#sources :checked"),
    (i) => i.value,
  );
  if (!next.length) return alert("Scegli almeno una fonte");
  enabled = next;
  remember = $("#remember").checked;
  reduced = $("#motion").checked;
  write("orionRemember", remember); write("orionReduced", reduced);
  document.body.classList.toggle("reduced", reduced);
  if (!remember) { historyItems=[]; write("orionHistory", historyItems); }
  write(lite ? "pagesSources" : "engines", enabled);
  dialog.close();
  if (current) search(current);
};
function heading(title, sub) {
  const row = el("div", null, "row");
  row.append(el("h2", title), el("small", sub));
  out.append(row);
}
function tabs(names, active, fn) {
  const d = el("div", null, "filters");
  for (const n of names)
    d.append(btn(n, () => fn(n), active === n ? "active" : ""));
  out.append(d);
}
function card(r, feed) {
  const box = el("article"),
    a = el(r.onion ? "div" : "a");
  if (!r.onion) {
    if (!/^https?:\/\//i.test(r.url)) return box;
    a.href = r.url;
    a.rel = "noopener noreferrer";
    a.target = "_blank";
  }
  if (feed) box.dataset.publisher = r.source;
  if ((feed || r.kind === "Immagini" || r.kind === "Libri") && r.image) {
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.onerror = () => img.remove();
    if (/^https:\/\//i.test(r.image)) { img.referrerPolicy = "no-referrer"; img.src = r.image; a.append(img); }
  }
  const date = r.date
    ? new Date(r.date * 1000).toLocaleString("it-IT", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
  let domain = r.source || "Fonte";
  try { domain = new URL(r.url).hostname; } catch {}
  const meta=el("small",feed?[r.source,date].filter(Boolean).join(" · "):[domain.replace(/^www\./,""),date].filter(Boolean).join(" · "));
  if(!feed&&!r.onion){
    const icon=el("span",domain.replace(/^www\./,"").slice(0,1).toUpperCase(),"site-icon");
    icon.setAttribute("aria-hidden","true");
    const logo=el("img");logo.alt="";logo.referrerPolicy="no-referrer";logo.loading="lazy";
    logo.onload=()=>icon.classList.add("ready");logo.onerror=()=>{logo.onerror=()=>logo.remove();logo.src="https://icons.duckduckgo.com/ip3/"+encodeURIComponent(domain)+".ico"};
    logo.src="https://www.google.com/s2/favicons?sz=64&domain="+encodeURIComponent(domain);
    icon.append(logo);meta.prepend(icon);
  }
  a.append(
    meta,
    el("h3", r.title || domain),
  );
  if (!feed && r.text) a.append(el("p", r.text));
  if (r.onion) {
    const link = el("code", r.url);
    a.append(
      link,
      btn(
        "Copia per Tor Browser",
        async (e) => {
          const b = e.currentTarget;
          try {
            await navigator.clipboard.writeText(r.url);
            b.textContent = "Copiato";
          } catch {
            prompt("Copia indirizzo", r.url);
          }
        },
        "tag",
      ),
    );
  }
  const starred = () => saved.some((i) => i.url === r.url);
  const star = btn(
    starred() ? "★" : "☆",
    () => {
      saved = starred() ? saved.filter((i) => i.url !== r.url) : [r, ...saved];
      write("stars", saved);
      star.textContent = starred() ? "★" : "☆";
      star.setAttribute("aria-pressed", starred());
      if (out.dataset.view === "saved") showSaved();
    },
    "save",
  );
  star.setAttribute("aria-label", "Salva tra i preferiti");
  star.setAttribute("aria-pressed", starred());
  box.append(a, star);
  return box;
}
function list(rows, feed = false) {
  const wrap = el("div", null, feed ? "grid" : filter === "Immagini" ? "image-grid" : "results");
  if (!rows.length) wrap.append(el("p", "Nessun risultato in questa sezione. Prova con meno parole o cambia categoria.", "msg"));
  for (const r of rows) { const item=card(r, feed); if (item.childElementCount) wrap.append(item); }
  out.append(wrap);
}
function reset(view) {
  out.dataset.view = view;
  out.replaceChildren();
  document.body.classList.toggle("compact", view !== "home");
}
function showSaved() {
  serial++;
  current = "";
  reset("saved");
  heading("Salvati", "Su questo dispositivo · " + saved.length);
  if(saved.length) out.append(btn("Svuota salvati",()=>{ if(confirm("Rimuovere tutti gli elementi salvati?")) { saved=[]; write("stars",saved); showSaved(); } },"tag"));
  list(saved);
}
$("#saved").onclick = showSaved;
function showHistory(){ serial++; current=""; reset("history"); heading("Cronologia", "Solo su questo dispositivo"); if(!historyItems.length) out.append(el("p","Nessuna ricerca recente.","msg")); else { const list=el("div",null,"history-list"); for(const q of historyItems){const row=el("div",null,"history-row"); row.append(btn(q,()=>search(q)),btn("×",()=>{historyItems=historyItems.filter(x=>x!==q);write("orionHistory",historyItems);showHistory();})); list.append(row);} out.append(list,btn("Cancella cronologia",()=>{historyItems=[];write("orionHistory",historyItems);showHistory();},"tag")); }}
$("#history").onclick=showHistory;
const suggestions=$("#suggestions");
function suggestLocal(){ const query=input.value.trim().toLowerCase(); suggestions.replaceChildren(); const matches=historyItems.filter(q=>!query || q.toLowerCase().includes(query)).slice(0,5); suggestions.hidden=!matches.length || document.activeElement!==input; for(const q of matches){ const b=btn("◷  "+q,()=>{suggestions.hidden=true;search(q);}); b.type="button"; suggestions.append(b); } }
input.addEventListener("input",()=>{$("#clear").hidden=!input.value;suggestLocal();});
input.addEventListener("focus",suggestLocal);
input.addEventListener("blur",()=>setTimeout(()=>{if(!suggestions.contains(document.activeElement))suggestions.hidden=true;},150));
$("#clear").onclick=()=>{input.value="";input.focus();$("#clear").hidden=true;suggestLocal();};
$("#browse-news").onclick=()=>{if(input.value.trim()){nextFilter="Notizie";search(input.value);} else {home();document.querySelector("main").scrollIntoView({behavior:reduced?"instant":"smooth"});}};
for(const [id,kind] of [["#browse-books","Libri"],["#browse-images","Immagini"]]) $(id).onclick=()=>{ if(!lite){ const q=input.value.trim();if(q) window.open(kind==="Libri"?"https://openlibrary.org/search?q="+encodeURIComponent(q):"https://commons.wikimedia.org/w/index.php?search="+encodeURIComponent(q),"_blank","noopener");else input.focus();return;} nextFilter=kind;if(input.value.trim())search(input.value);else{input.placeholder=kind==="Libri"?"Cerca un libro…":"Cerca un’immagine…";input.focus();} };
async function home() {
  const id = ++serial;
  current = "";
  reset("home");
  out.append(el("p", "Carico le notizie…"));
  try {
    news = await (await fetch(lite ? "news.json" : "/api/news")).json();
    if (!news.length) throw Error();
    if (id === serial) renderFeed();
  } catch {
    if (id === serial)
      out.replaceChildren(btn("Notizie non disponibili · Riprova", home));
  }
}
function kind(r) {
  return r.kind || (r.onion
    ? "Onion"
    : r.news || r.source === "Google News"
      ? "Notizie"
      : "Web");
}
function render() {
  reset("results");
  const rows = results.filter((r) => filter === "Tutti" || kind(r) === filter);
  heading(correction||current, rows.length + (rows.length===1?" risultato":" risultati"));
  if(correction)out.append(el("p","Ricerca corretta per “"+current+"”","corrected"));
  const share=btn("Condividi ricerca",async()=>{try{await navigator.clipboard.writeText(location.href);share.textContent="Link copiato";}catch{prompt("Copia il link",location.href);}},"tag"); out.querySelector(".row").append(share);
  tabs(
    lite ? ["Tutti", "Web", "Immagini", "Libri", "Notizie"] : ["Tutti", "Web", "Notizie", "Onion"],
    filter,
    (n) => {
      if (n === "Onion" && !enabled.includes("Ahmia")) {
        dialog.showModal();
        return;
      }
      filter = n;
      render();
    },
  );
  if(errors.length)out.append(btn("Ricerca parziale · Riprova",()=>search(current),"tag"));
  if (related.length) tabs(related, null, (n) => search(n));
  list(rows);
  if (
    page < 10 &&
    results.some((r) => ["Web","Libri","Immagini"].includes(kind(r))) &&
    ["Tutti", "Web", "Libri", "Immagini"].includes(filter)
  )
    out.append(
      btn(
        "Altri risultati",
        () => search(current, false, page + 1),
        "more",
      ),
    );
}
async function search(q, lucky = false, n = 1) {
  q = q.trim();
  if (!q) {
    input.focus();
    return;
  }
  const id = ++serial;
  input.value = current = q;
  $("#clear").hidden=false; suggestions.hidden=true;
  if(n===1){const url=new URL(location.href);url.searchParams.set("q",q);if(url.href!==location.href)history.pushState(null,"",url); if(remember){historyItems=[q,...historyItems.filter(x=>x!==q)].slice(0,30);write("orionHistory",historyItems);} }
  if (n === 1) {
    window.scrollTo(0,0); results = [];
    filter = nextFilter;
    nextFilter = "Tutti";
    related = [];
  }
  reset("results");
  const status = el("p", "Ricerca in corso…", "msg");
  status.classList.add("waiting");out.append(status);
  const data = new URLSearchParams({ q, page: n });
  for (const k of enabled) data.append("source", k);
  if(lite && filter==="Libri" && !enabled.includes("books"))data.append("source","books");
  if(lite && filter==="Immagini" && !enabled.includes("images"))data.append("source","images");
  try {
    const res = lite
      ? await staticSearch(data, partial => {
          if (id !== serial || lucky || n !== 1) return;
          const visible = partial.filter(r => filter === "Tutti" || kind(r) === filter);
          if (!visible.length) return;
          status.textContent = "Cerco altri risultati…";
          list(visible);
        })
      : await fetch("/api/search", { method: "POST", body: data });
    if (!res.ok) throw Error();
    const d = await res.json();
    if (id !== serial) return;
    correction=d.corrected||""; errors = d.errors || [];
    related = d.suggest || [];
    page = n;
    if (lucky) {
      const first = d.rows.find(
        (r) => !r.onion && !r.supplementary && r.url.startsWith("https://"),
      );
      if (first) {
        location.assign(first.url);
        return;
      }
    }
    const old = results.length;
    results=lite?uniqueRows([...results,...d.rows]):[...results,...d.rows];
    render();
    if (n > 1) {
      if (results.length === old) {
        out.querySelector(".more")?.remove();
        out.append(el("p", "Nessun altro risultato."));
      } else out.querySelectorAll("article")[old]?.scrollIntoView();
    }
  } catch {
    if (id === serial)
      out.replaceChildren(
        btn("Ricerca non disponibile · Riprova", () => search(q)),
      );
  }
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  search(input.value);
};
$("#lucky").onclick = () =>
  search(input.value || news.find((r) => r.title)?.title || "Natale", true);
document.onkeydown = (e) => {
  if (e.key === "/" && !dialog.open && document.activeElement !== input) {
    e.preventDefault();
    input.focus();
  }
};
const initialQuery=new URL(location.href).searchParams.get("q");
if(initialQuery) search(initialQuery); else home();
window.addEventListener("popstate",()=>{const q=new URL(location.href).searchParams.get("q"); if(q) search(q); else {input.value="";$("#clear").hidden=true;home();}});


const sections = [
  ["Sport",/sport|calcio|serie [ab]\b|tennis|sci\b|motogp|formula 1|olimpi|inter\b|juve|milan\b|pallavolo|basket|sinner|campionato/i],
  ["Tecnologia",/wired|tech|tecnolog|\bia\b|intelligenza artificiale|smartphone|digitale|computer|robot|internet|chip\b|apple|google|informatica|droni/i],
  ["Scienza",/focus|scienz|spazio|astronom|medicina|ricerca|studio|clima|nasa|satellit|pianeta|salute/i],
  ["Mondo",/mondo|esteri|ucrain|kiev|russia|putin|trump|stati uniti|\busa\b|gaza|israel|cisgiordania|francia|germania|londra|cina|iran|siria|spagna|europa|ester[oia]|africa|asia|mosca|parigi|new york|regno unito/i],
  ["Cultura",/cinema|arte\b|film|musica|spettacoli|libri|cultura|teatro|concerto|museo/i],
  ["Italia",/italia|cronaca|politica|regioni|roma\b|milan[o]|napoli|torino|bologna|venezia|palermo|meloni|quirinale|governo|manovra|carabinieri|polizia|sanremo/i]
];
function topic(row) {
  const field=row.title+" "+row.url.split("/").slice(3).join(" ").replace(/[-_]/g," ");
  return sections.find(([,re])=>re.test(field))?.[0] || ({Wired:"Tecnologia",Focus:"Scienza"})[row.source] || "Attualità";
}
let favorites=read("orionTopics",[]);
const choices=$("#choices");
for (const name of [...sections.map(s=>s[0]),"Attualità"]){
  const l=el("label"),c=el("input");
  c.type="checkbox";c.value=name;l.append(c,name);choices.append(l);
}
$("#confirm").onclick=()=>{
  favorites=Array.from(choices.querySelectorAll(":checked"),c=>c.value);
  write("orionTopics",favorites);$("#topics").close();renderFeed();
};
function renderFeed(tab="Per te"){
  reset("home");
  const bar=el("div",null,"headlines"),types=el("div",null,"subjects");
  const items=new Map();
  for(const row of news) if(/^https?:\/\//i.test(row.url)&&row.title&&!items.has(row.title)) items.set(row.title,{...row,topic:topic(row)});
  const all=Array.from(items.values());
  for(const name of ["Per te","Italia","Mondo","Tecnologia","Sport","Scienza","Cultura","Attualità"]){
    if(name!=="Per te"&&!all.some(r=>r.topic===name))continue;
    const b=btn(name,()=>{renderFeed(name);const current=$(".subjects .chosen");current.focus({preventScroll:true});current.parentNode.scrollLeft=current.offsetLeft-30},name===tab?"chosen":"");
    b.setAttribute("aria-pressed",String(name===tab));types.append(b);
  }
  const prefs=btn("☷  Personalizza",()=>{
    for(const c of choices.querySelectorAll("input"))c.checked=favorites.includes(c.value);
    $("#topics").showModal();
  },"customize");
  bar.append(el("h2",news[0]?.archived?"Notizie salvate":"In primo piano"),types,prefs);out.append(bar);
  const score=r=>(r.date||0)+(favorites.includes(r.topic)?86400:0)+(r.image?21600:0);
  let rows=all.filter(r=>tab==="Per te"||r.topic===tab).sort((a,b)=>score(b)-score(a));
  const lead=[];
  for(const r of rows){
    if(r.image&&!lead.some(l=>l.source===r.source)&&lead.length<2)lead.push(r);
  }
  rows=[...lead,...rows.filter(r=>!lead.includes(r))];
  list(rows.slice(0,24),true);
  const grid=out.querySelector(".grid");
  if(rows.length>=4)grid.classList.add("magazine");
  if(rows.length>24)out.append(btn("Altre notizie",e=>{
    for(const row of rows.slice(24))grid.append(card(row,true));
    e.currentTarget.remove();
  },"more"));
}
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
if(Speech){
  $("#voice").hidden=false;
  $("#voice").onclick=()=>{
    const mic=new Speech(),status=$("#speechStatus");
    mic.lang="it-IT";
    mic.onstart=()=>status.textContent="Ti ascolto…";
    mic.onresult=e=>{input.value=e.results[0][0].transcript;input.dispatchEvent(new Event("input"));input.focus()};
    mic.onerror=()=>status.textContent="Microfono non disponibile. Puoi digitare la ricerca.";
    mic.onend=()=>{if(status.textContent==="Ti ascolto…")status.textContent=""};
    try{mic.start()}catch{mic.onerror()}
  };
}
