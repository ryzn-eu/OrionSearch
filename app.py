import calendar
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

import feedparser
import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, request

app = Flask(__name__, instance_relative_config=True)
app.config.from_pyfile("preview.cfg", silent=True)
app.config["MAX_CONTENT_LENGTH"] = 4096
pool = ThreadPoolExecutor(20)
meta = os.getenv("META", "http://127.0.0.1:8900")
engines = [
    "google",
    "bing",
    "duckduckgo",
    "qwant",
    "brave",
    "wikipedia",
    "mojeek",
    "startpage",
    "yahoo",
]
feeds = {
    "RaiNews": "https://www.rainews.it/rss/tutti",
    "Focus": "https://www.focus.it/rss",
    "ANSA": "https://www.ansa.it/sito/notizie/topnews/topnews_rss.xml",
    "Wired": "https://www.wired.it/feed/rss",
}
cache = {}
lock = Lock()


@app.after_request
def secure(r):
    ancestors = "'none'"
    if (
        app.config.get("CHATGPT_PREVIEW")
        and request.environ.get("SERVER_PORT") == "3000"
    ):
        ancestors = (
            "'self' https://chatgpt.com https://*.chatgpt.com https://chatgpt.site"
        )
    r.headers.update(
        {
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": f"default-src 'self'; img-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors {ancestors}",
            "Cache-Control": "no-store",
        }
    )
    return r


@app.get("/")
def home():
    return app.send_static_file("index.html")


def fetch(url, **params):
    r = requests.get(
        url,
        params=params,
        timeout=7,
        headers={"User-Agent": "OrionSearch/1.0 (web search and RSS reader)"},
    )
    r.raise_for_status()
    return r


def clean(s):
    return BeautifulSoup(s or "", "html.parser").get_text(" ", strip=True)[:350]


def valid(url, onion=False):
    try:
        p = urlsplit(url)
        if (
            p.scheme not in ("http", "https")
            or not p.hostname
            or p.username
            or re.search(r"[\s\\]", url)
        ):
            return False
        if onion:
            return bool(
                re.fullmatch(r"(?:[a-z0-9-]+\.)*[a-z2-7]{56}\.onion", p.hostname)
            )
        return not p.hostname.endswith(".onion")
    except ValueError:
        return False


def rss(name, url, **params):
    rows = []
    for e in feedparser.parse(fetch(url, **params).content).entries[:25]:
        if not valid(e.get("link", "")):
            continue
        media = (e.get("media_thumbnail") or e.get("media_content") or [{}])[0].get(
            "url", ""
        )
        date = calendar.timegm(e.published_parsed) if e.get("published_parsed") else 0
        rows.append(
            dict(
                title=clean(e.title),
                url=e.link,
                source=name,
                text=clean(e.get("summary", "")),
                date=date,
                image=media if valid(media) else "",
            )
        )
    return rows


@app.get("/api/news")
def news():
    with lock:
        if time.time() > cache.get("until", 0):
            jobs = {n: pool.submit(rss, n, u) for n, u in feeds.items()}
            wait(jobs.values(), timeout=8)
            for n, j in jobs.items():
                if j.done() and not j.exception() and j.result():
                    cache[n] = j.result()
            cache["until"] = time.time() + (
                600 if any(cache.get(n) for n in feeds) else 60
            )
    if not any(cache.get(n) for n in feeds):
        snapshot = Path(app.root_path) / "news.json"
        if snapshot.exists():
            return jsonify(
                [dict(item, archived=True) for item in json.loads(snapshot.read_text())]
            )
    return jsonify(
        sorted(
            [
                dict(
                    r, image="/api/image/" + image_id(r["image"]) if r["image"] else ""
                )
                for n in feeds
                for r in cache.get(n, [])
            ],
            key=lambda r: -r["date"],
        )
    )


def search_meta(q, names, page):
    data = fetch(
        meta + "/search",
        q=q,
        engines=",".join(names),
        format="json",
        language="it-IT",
        pageno=page,
        safesearch=1,
    ).json()
    return (
        [
            dict(
                url=i["url"],
                title=i["title"],
                source=", ".join(i.get("engines") or [i["engine"]]),
                text=(i.get("content") or "")[:350],
            )
            for i in data["results"]
            if valid(i.get("url", ""))
        ],
        [i[0] for i in data.get("unresponsive_engines", [])],
        data.get("suggestions", [])[:6],
    )


def html_search(q, onion):
    source = "Ahmia" if onion else "Ecosia"
    url = "https://ahmia.fi/search/" if onion else "https://www.ecosia.org/search"
    doc = BeautifulSoup(fetch(url, q=q).content, "html.parser")
    rows = []
    for box in doc.select("li.result" if onion else ".result, .web-result"):
        a = box.select_one("a[href]")
        if not a:
            continue
        link = a["href"]
        if onion:
            from urllib.parse import parse_qs

            link = parse_qs(urlsplit(link).query).get("redirect_url", [link])[0]
        if valid(link, onion):
            rows.append(
                dict(
                    url=link,
                    title=a.get_text(" ", strip=True),
                    source=source,
                    text=box.get_text(" ", strip=True)[:300],
                    onion=onion,
                )
            )
    return rows


@app.post("/api/search")
def search():
    q = request.form.get("q", "").strip()
    if not 0 < len(q) <= 240:
        return jsonify(error="Query non valida"), 400
    page = max(1, min(10, request.form.get("page", 1, type=int)))
    selected = set(request.form.getlist("source"))
    names = [n for n in engines if n in selected]
    jobs = {}
    if names:
        jobs["Web"] = pool.submit(search_meta, q, names, page)
    if page == 1:
        for key in ["Ahmia", "Ecosia"]:
            if key in selected:
                jobs[key] = pool.submit(html_search, q, key == "Ahmia")
        if "News" in selected:
            jobs["Google News"] = pool.submit(
                rss,
                "Google News",
                "https://news.google.com/rss/search",
                q=q,
                hl="it",
                gl="IT",
                ceid="IT:it",
            )
    wait(jobs.values(), timeout=9)
    rows = {}
    errors = []
    suggest = []
    for name, j in jobs.items():
        if not j.done() or j.exception():
            errors.append(name)
            continue
        items = j.result()
        if name == "Web":
            items, failed, suggest = items
            errors.extend(failed)
        for i in items:
            key = i["url"].split("#")[0].rstrip("/")
            if key not in rows:
                rows[key] = i
    return jsonify(rows=list(rows.values()), errors=errors, suggest=suggest)


# Only fetch images from known publishers, never a URL supplied by the visitor.
import hashlib
from functools import lru_cache

from flask import Response, abort


def image_id(url):
    return hashlib.sha256(url.encode()).hexdigest()


@lru_cache(maxsize=24)
def thumbnail(url):
    with requests.get(url, timeout=5, allow_redirects=False, stream=True) as r:
        mime = r.headers.get("Content-Type", "").split(";")[0]
        if r.status_code != 200 or mime not in {
            "image/jpeg",
            "image/webp",
            "image/png",
            "image/avif",
        }:
            abort(404)
        data = bytearray()
        for block in r.iter_content(65536):
            data.extend(block)
            if len(data) > 2500000:
                abort(413)
        return bytes(data), mime


@app.get("/api/image/<key>")
def picture(key):
    for name in feeds:
        for i in cache.get(name, []):
            url = i["image"]
            if (
                url
                and image_id(url) == key
                and urlsplit(url).netloc
                in {"www.rainews.it", "www.focus.it", "media-assets.wired.it"}
                and url.startswith("https://")
            ):
                try:
                    data, mime = thumbnail(url)
                    return Response(data, mimetype=mime)
                except requests.RequestException:
                    abort(502)
    abort(404)


@app.before_request
def preview_feed():
    """Use the local Compose feed cache when configured for a Cloud preview."""
    if not (app.config.get("CHATGPT_PREVIEW") and app.config.get("LOCAL_FEED_SERVICE")):
        return
    if request.method != "GET" or not re.fullmatch(
        r"/api/(news|image/[0-9a-f]{64})", request.path
    ):
        return
    try:
        feed = requests.get(
            "http://127.0.0.1:8177" + request.path, timeout=10, allow_redirects=False
        )
        if feed.status_code == 200 and (request.path != "/api/news" or feed.json()):
            return Response(feed.content, content_type=feed.headers["Content-Type"])
    except (requests.RequestException, ValueError):
        pass
