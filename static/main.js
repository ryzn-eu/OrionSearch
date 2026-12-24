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
let enabled = read(
  lite ? "pagesSources" : "engines",
  Object.keys(sources).filter(
    (k) => !["Ahmia", "mojeek", "startpage", "yahoo"].includes(k),
  ),
);
if (lite && !read("orionSourcesV2", false)) { if (!enabled.includes("images")) enabled.push("images"); write("orionSourcesV2", true); write("pagesSources", enabled); }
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
  a.append(
    el("small", [r.source, date || domain].join(" · ")),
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
  if (!rows.length) wrap.append(el("p", "Nessun elemento da mostrare.", "msg"));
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
function renderFeed(tab = "In primo piano") {
  reset("home");
  heading(
    news[0]?.archived ? "Notizie salvate" : "Notizie",
    new Date().toLocaleDateString("it-IT", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }),
  );
  const groups = [...new Set(news.map((r) => r.source))];
  tabs(["In primo piano", ...groups], tab, renderFeed);
  let rows = news.filter((r) => r.source === tab);
  if (tab === "In primo piano") {
    const recent = news.filter((r) => news[0].date - r.date < 172800);
    const first = groups
      .map((s) => recent.find((r) => r.source === s && r.image))
      .filter(Boolean);
    rows = [...first, ...recent.filter((r) => !first.includes(r))].slice(0, 18);
  }
  list(rows, true);
}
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
  heading("Risultati per “"+current+"”", rows.length + " risultati");
  const share=btn("Condividi ricerca",async()=>{try{await navigator.clipboard.writeText(location.href);share.textContent="Link copiato";}catch{prompt("Copia il link",location.href);}},"tag"); out.append(share);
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
  if (errors.length)
    out.append(
      el(
        "p",
        "Fonti non disponibili: " +
          errors.map((n) => sources[n] || n).join(", "),
        "msg",
      ),
    );
  if (lite) {
    const links = el("div", null, "filters");
    links.append("Cerca anche su");
    for (const [name, url] of Object.entries({
      Google: "https://www.google.com/search?q=",
      Bing: "https://www.bing.com/search?q=",
      DuckDuckGo: "https://duckduckgo.com/?q=",
      Ecosia: "https://www.ecosia.org/search?q=",
      Qwant: "https://www.qwant.com/?q=",
      Ahmia: "https://ahmia.fi/search/?q=",
    })) {
      const a = el("a", name + " ↗", "tag");
      a.href = url + encodeURIComponent(current);
      a.rel = "noreferrer";
      a.target = "_blank";
      links.append(a);
    }
    out.append(links);
  }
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
    results = [];
    filter = nextFilter;
    nextFilter = "Tutti";
    related = [];
  }
  reset("results");
  const status = el("p", "Ricerca in corso…", "msg");
  out.append(status);
  const data = new URLSearchParams({ q, page: n });
  for (const k of enabled) data.append("source", k);
  if(lite && filter==="Libri" && !enabled.includes("books"))data.append("source","books");
  if(lite && filter==="Immagini" && !enabled.includes("images"))data.append("source","images");
  try {
    const res = lite
      ? await staticSearch(data)
      : await fetch("/api/search", { method: "POST", body: data });
    if (!res.ok) throw Error();
    const d = await res.json();
    if (id !== serial) return;
    errors = d.errors || [];
    related = d.suggest || [];
    page = n;
    if (lucky) {
      const first = d.rows.find(
        (r) => !r.onion && r.url.startsWith("https://"),
      );
      if (first) {
        location.assign(first.url);
        return;
      }
    }
    const old = results.length;
    for (const r of d.rows)
      if (!results.some((i) => i.url === r.url)) results.push(r);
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

function promoCalendar() {
  const today = new Date();
  document.querySelector(".promo").hidden =
    today.getMonth() === 11 && today.getDate() >= 26 && today.getDate() <= 30;
}
promoCalendar();
setInterval(promoCalendar, 15000);
