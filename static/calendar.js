// Calendario gregoriano, data locale del visitatore.
function easter(year) {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100,
    f = Math.floor((b + 8) / 25);
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - f + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}
function scene(d) {
  const y = d.getFullYear(),
    m = d.getMonth(),
    day = d.getDate(),
    key = 100 * (m + 1) + day;
  const sunday = easter(y),
    monday = new Date(y, sunday.getMonth(), sunday.getDate() + 1);
  const events = {
    101: [37, "Capodanno", "party"],
    106: [48, "Epifania", "comet"],
    214: [6, "San Valentino", "heart"],
    425: [2, "Festa della Liberazione", "flag"],
    501: [41, "Festa dei lavoratori", "flower"],
    602: [35, "Festa della Repubblica", "flag"],
    815: [13, "Ferragosto", "sun"],
    1031: [39, "Halloween", "moon"],
    1208: [28, "Immacolata", "snow"],
    1224: ["eve", "Vigilia di Natale", "snow"],
    1225: ["natale", "Natale", "snow"],
    1226: [28, "Santo Stefano", "snow"],
    1231: [24, "San Silvestro", "party"],
  };
  if (d.toDateString() === sunday.toDateString()) return [4, "Pasqua", "egg"];
  if (d.toDateString() === monday.toDateString())
    return [6, "Pasquetta", "flower"];
  if (events[key]) return events[key];
  const [album, name, icon] = [
    [[19, 20, 21, 22, 23], "Inverno", "ice"],
    [[1, 7, 3, 14, 36], "Primavera", "flower"],
    [[9, 10, 11, 33, 2], "Estate", "sun"],
    [[15, 17, 45, 41, 36], "Autunno", "leaf"],
  ][Math.floor(((m + 1) % 12) / 3)];
  return [album[(Date.UTC(y, m, day) / 86400000) % album.length], name, icon];
}
function logo(icon) {
  const motifs = {
    ice: '<path d="M0 -34V34M-29 -17L29 17M-29 17L29 -17M-10 -25L0 -16L10 -25M-10 25L0 16L10 25" stroke="#bceaff" stroke-width="6" stroke-linecap="round"/>',
    flower:
      Array.from(
        { length: 6 },
        (_, i) =>
          '<ellipse rx="11" ry="19" cy="-16" fill="#ffc9d9" transform="rotate(' +
          60 * i +
          ')"/>',
      ).join("") + '<circle r="12" fill="#ffb535"/>',
    sun: '<circle r="22"/><circle r="33" fill="none" stroke="#ffdb7d" stroke-width="10" stroke-dasharray="5 8"/>',
    leaf: '<path fill="#ffa056" d="M-25 29Q-43 -15 29 -33Q40 36 -25 29L15 -19Z"/>',
    egg: '<ellipse cy="1" rx="25" ry="34" fill="#ffd7dd"/><path stroke="#ad80dd" stroke-width="7" fill="none" d="M-22 -8l11 9 11 -9 11 9 11 -9M-23 13h46"/>',
    comet:
      '<path d="M-39 24L3 -7L9 -32L17 -10L39 -9L21 5L28 25L9 12L-11 27L-4 8Z"/>',
    moon: '<path d="M12 -32A34 34 0 1 0 32 12A32 32 0 0 1 12 -32"/>',
    heart:
      '<path fill="#ff7797" d="M0 30C-71 -18 -14 -45 0 -18C14 -45 71 -18 0 30"/>',
    flag: '<path fill="#36ce99" d="M-30 -20h20v40h-20z"/><path fill="white" d="M-10 -20h20v40h-20z"/><path fill="#f35b66" d="M10 -20h20v40h-20z"/>',
    party: Array.from(
      { length: 14 },
      (_, i) =>
        '<path d="M0 -12V-33" stroke="' +
        (i % 2 ? "#ff96ac" : "#ffdc89") +
        '" stroke-linecap="round" stroke-width="5" transform="rotate(' +
        (360 * i) / 14 +
        ')"/>',
    ).join(""),
  };
  return (
    '<svg viewBox="0 0 410 144" aria-hidden="true"><circle cx="70" cy="76" r="52" stroke="white" stroke-width="17" fill="#10244288"/><g transform="translate(70 76)" fill="#ffda81">' +
    motifs[icon] +
    '</g><text x="129" y="130" fill="white" font-family="Georgia,serif" font-size="136" font-style="italic" letter-spacing="-7">rion<tspan fill="#ffda81">!</tspan></text></svg>'
  );
}
function design(day) {
  const key = (day.getMonth()+1)*100 + day.getDate();
  const [photo, season, motif] = scene(day);
  const number = Date.UTC(day.getFullYear(),day.getMonth(),day.getDate())/86400000;
  const special = {
    1225:0,1226:1,1227:0,1228:1,1229:2,1230:0,1231:3,
    101:0,102:1,103:2,104:0,105:1,106:2
  }[key];
  const title = ["La Natività a Betlemme","I pastori di Betlemme","Il viaggio dei Magi","San Silvestro a Venezia"][special] || season;
  return {photo, title, motif, number, special, key};
}
if (typeof document !== "undefined") {
  const base = new URL(".",document.currentScript.src);
  const find = id => document.getElementById(id);
  const sky = document.querySelector(".sky"), journey = document.querySelector(".journey");
  const date = find("day"), archive = find("archive");
  function paint(node, day) {
    const {photo,title,motif,number,special} = design(day);
    const art = special===0 ? "betlemme.webp" : special ? "feste.webp" : "wall/"+photo+".webp";
    node.style.backgroundImage = 'url("'+new URL(art,base)+'")';
    node.style.backgroundSize = special ? "100% 301%" : "cover";
    node.style.backgroundPosition = special ? "center "+((special-1)*50)+"%" : "center";
    node.innerHTML = special===undefined ? logo(motif) : "";
    node.classList.toggle("lettered",special===undefined);
    // A deterministic constellation for every local calendar date.
    let seed = Math.abs(number)+1;
    const random = () => (seed=seed*16807%2147483647)/2147483647;
    const points = Array.from({length:7},(_,i)=>[25+i*21,12+random()*54]);
    const dots = points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.2"/>').join("");
    node.insertAdjacentHTML("beforeend",'<svg class="stars" aria-hidden="true" viewBox="0 0 180 85"><polyline stroke="#ffe8b5" opacity=".7" fill="none" points="'+points.join(" ")+'"/>'+dots+'</svg>');
    node.style.setProperty("--side",number%2 ? "7%" : "77%");
    return title;
  }
  function preview(){
    const d = new Date(date.value+"T12:00:00");
    if(!isNaN(d)) find("caption").textContent=paint(find("preview"),d);
  }
  function today(){
    const now=new Date();
    date.value=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    preview();
  }
  date.oninput=preview;
  find("today").onclick=today;
  find("dates").onclick=()=>{today();archive.showModal()};
  document.querySelectorAll(".dismiss").forEach(b=>b.onclick=()=>b.closest("dialog").close());
  let last;
  function refresh(){
    const d=new Date();
    if(last===d.toDateString())return;
    last=d.toDateString();
    const {key,special}=design(d);
    const title=paint(sky,d);
    document.body.dataset.art=special ?? "daily";
    journey.hidden=key<1201 && key>115;
    sky.title="Orion! · "+title;
    if(journey.hidden){
      sky.href="#archive";
      sky.onclick=e=>{e.preventDefault();find("dates").click()};
    }else{
      sky.href=journey.href;sky.onclick=null;
      journey.querySelector("b").textContent=key>=1201&&key<1225?"Maria e Giuseppe verso Betlemme":"La Natività a Betlemme";
      journey.querySelector("strong").firstChild.textContent=key>=1201&&key<1225?"Segui il viaggio ":"Rivivi il viaggio ";
    }
    sky.setAttribute("aria-label",sky.title+(journey.hidden?" · Calendario":" · Viaggio di Maria e Giuseppe"));
  }
  refresh();setInterval(refresh,30000);
  document.addEventListener("visibilitychange",refresh);
}
if(typeof module!=="undefined") module.exports={scene,easter,design};
