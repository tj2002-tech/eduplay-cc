#!/usr/bin/env python3
"""Regenerate llms-full.txt from sitemap.xml + each page's <title>/meta description.

EduPlay is hand-written static HTML with no build step, so run this manually
whenever pages are added/removed (after updating sitemap.xml), then commit
llms-full.txt together with the new pages:

    python3 scripts/gen_llms_full.py
"""
import html
import re
from html.parser import HTMLParser
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://eduplay.cc"
GAMES = {
    "word-match", "memory-flip", "math-blitz", "word-family", "word-pop",
    "quiet-garden", "idiom-chain", "spelling-bee", "word-scramble", "sentence-builder",
    "odd-one-out", "times-table-race",
}


def clean(text):
    return re.sub(r"\s+", " ", html.unescape(text or "")).strip()


def page_meta(url):
    path = url[len(SITE):].strip("/")
    f = ROOT / path / "index.html" if path else ROOT / "index.html"
    if not f.exists():
        sys.exit(f"sitemap URL has no file: {url} -> {f}")
    h = f.read_text(encoding="utf-8", errors="ignore")
    t = re.search(r"<title[^>]*>(.*?)</title>", h, re.S | re.I)
    metas = {}
    class P(HTMLParser):
        def handle_starttag(self, tag, attrs):
            if tag == "meta":
                a = dict(attrs)
                key = a.get("name") or a.get("property")
                if key and a.get("content"):
                    metas.setdefault(key.lower(), a["content"])
    P().feed(h)
    title = clean(t.group(1)) if t else path or "EduPlay"
    desc = clean(metas.get("description") or metas.get("og:description") or "")
    return title, desc


def section(url):
    path = url[len(SITE):].strip("/")
    zh = path == "zh" or path.startswith("zh/")
    rest = path[3:] if zh else path
    first = rest.split("/")[0] if rest else ""
    if not rest:
        kind = "Home"
    elif first in GAMES:
        kind = "Games"
    elif first == "blog":
        kind = "Blog"
    else:
        kind = "Other pages"
    return ("Chinese mirror (zh-CN) — " + kind) if zh else kind


def main():
    locs = re.findall(r"<loc>([^<]+)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
    if not locs:
        sys.exit("no <loc> entries in sitemap.xml")
    order = ["Home", "Games", "Blog", "Other pages",
             "Chinese mirror (zh-CN) — Home", "Chinese mirror (zh-CN) — Games",
             "Chinese mirror (zh-CN) — Blog", "Chinese mirror (zh-CN) — Other pages"]
    groups = {k: [] for k in order}
    for url in locs:
        title, desc = page_meta(url)
        line = f"- [{title}]({url})" + (f": {desc}" if desc else "")
        groups[section(url)].append(line)
    out = [
        "# EduPlay — full index",
        "",
        "> Free online English learning games for students in grades 3-9. English word games are based on PEP textbook vocabulary for grades 3-9; math, memory and Chinese idiom games cover their own ranges. All games run in the browser, free, with no sign-up. Every page below is listed with its title and summary; the Chinese mirror under /zh/ covers the same pages (hreflang zh-CN). Short index: https://eduplay.cc/llms.txt",
        "",
    ]
    for k in order:
        if groups[k]:
            out += [f"## {k}", ""] + groups[k] + [""]
    text = "\n".join(out).rstrip() + "\n"
    (ROOT / "llms-full.txt").write_text(text, encoding="utf-8")
    print(f"llms-full.txt: {len(locs)} pages, {len(text.encode())} bytes")


if __name__ == "__main__":
    main()
