import json
from pathlib import Path
from app import app, cache, feeds

with app.test_client() as client:
    client.get("/api/news")
    items = [
        dict(title=i["title"], source=n, url=i["url"], image=i["image"], date=i["date"])
        for n in feeds
        for i in cache.get(n, [])
        if i["date"]
    ]
    if items:
        Path("news.json").write_text(
            json.dumps(sorted(items, key=lambda i: -i["date"]), ensure_ascii=False)
        )
