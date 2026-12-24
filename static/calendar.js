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
if (typeof document !== "undefined") {
  const base = new URL(".", document.currentScript.src);
  const sky = document.querySelector(".sky"),
    back = document.createElement("img");
  back.alt = "";
  back.className = "wallpaper";
  back.fetchPriority = "high";
  document.body.prepend(back);
  let last;
  function refresh() {
    const d = new Date();
    if (d.toDateString() === last) return;
    last = d.toDateString();
    const [photo, name, icon] = scene(d);
    back.src = new URL(
      photo === "natale" ? "natale.webp" : "wall/" + photo + ".webp",
      base,
    );
    document.body.dataset.theme = icon;
    sky.title = "Orion! · " + name;
    sky.setAttribute("aria-label", sky.title + " · Apri Santa Tracker");
    if (icon === "snow") {
      const image = new Image();
      image.src = new URL("doodle.webp", base);
      image.alt = "Orion!";
      sky.replaceChildren(image);
    } else sky.innerHTML = logo(icon);
    const date = document.querySelector('[data-view="home"] .row small');
    if (date)
      date.textContent = d.toLocaleDateString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
  }
  function rollover() {
    refresh();
    const d = new Date();
    setTimeout(
      rollover,
      new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d + 100,
    );
  }
  rollover();
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
}
if (typeof module !== "undefined") module.exports = { scene, easter };
