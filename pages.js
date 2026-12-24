// Static provider adapter for GitHub Pages. No secrets in the browser.
async function staticSearch(data) {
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
            text: (i.author_name || []).join(", "),
          })),
      ),
    );
  await Promise.all(tasks);
  if (page === 1 && sources.includes("News")) {
    const feed = news.length ? news : await (await fetch("news.json")).json();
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
