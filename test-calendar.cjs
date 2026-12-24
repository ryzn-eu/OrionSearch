const assert = require("node:assert/strict");
const { scene } = require("./static/calendar");
const fs = require("node:fs");
for (const [date, name] of Object.entries({
  "2026-04-05": "Pasqua",
  "2027-03-28": "Pasqua",
  "2026-04-06": "Pasquetta",
  "2026-12-24": "Vigilia di Natale",
  "2026-12-25": "Natale",
  "2027-01-01": "Capodanno",
  "2027-01-06": "Epifania",
})) {
  assert.equal(scene(new Date(date + "T12:00:00"))[1], name);
}
let last;
for (
  let d = new Date(2026, 0, 1);
  d.getFullYear() < 2050;
  d.setDate(d.getDate() + 1)
) {
  const [photo] = scene(d);
  assert.notEqual(photo, last, d.toDateString());
  assert(
    fs.existsSync(
      "static/" + (photo === "natale" ? "" : "wall/") + photo + ".webp",
    ),
  );
  last = photo;
}
