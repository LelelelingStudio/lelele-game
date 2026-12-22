#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
了了了游 · 静态快照页生成器（GEO）

作用
----
详情页 game.html?id=XX 是纯 JS 渲染的，不执行 JS 的 AI 爬虫抓到的只有空壳。
本脚本从 game/data/<id>.json（详情页的同一份数据源）生成 /zh/g/<id>.html 与
/en/g/<id>.html，把完整内容直接写进静态 HTML。

- 人类访问快照页 → head 里的 JS 立即 location.replace 到详情页
- AI 爬虫不执行 JS → 留在快照页读到完整内容
- canonical 指向详情页，权重不分散

同时重建 llms.txt / llms-zh.txt 和 sitemap.xml 里的快照页条目，保证三者永远一致。

用法
----
  python3 tools/build_game_pages.py           # 全量重建
  python3 tools/build_game_pages.py --check   # 只比对不写入
"""

import json
import os
import re
import sys
import html
import glob
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://game.leleleling.site"
TODAY = date.today().isoformat()

# 第三方项目的来源与许可（人工维护，改动前请核对 LICENSE 文件）
LICENSES = {
    33: {"title": "2048", "license": "MIT", "holder": "Gabriele Cirulli", "year": "2014",
         "source": "https://github.com/gabrielecirulli/2048", "file": "game/g2048/LICENSE.txt"},
    34: {"title": "Astray", "license": "Unlicense（公有领域）", "holder": "wwwtyro", "year": "",
         "source": "https://github.com/wwwtyro/Astray", "file": "game/astray/License.md"},
    35: {"title": "Paper Minecraft", "license": "CC BY-SA 2.0", "holder": "griffpatch", "year": "",
         "source": "https://scratch.mit.edu/users/griffpatch/", "file": ""},
    36: {"title": "Clumsy Bird", "license": "GPL-3.0", "holder": "Ellison Leão", "year": "",
         "source": "https://github.com/ellisonleao/clumsy-bird", "file": "game/clumsybird/LICENSE.md"},
    37: {"title": "t-rex-runner", "license": "无明确许可声明", "holder": "wayou 等原作者", "year": "",
         "source": "https://github.com/wayou/t-rex-runner", "file": ""},
    38: {"title": "Hextris", "license": "GPL-3.0", "holder": "Hextris Team", "year": "",
         "source": "https://github.com/Hextris/hextris", "file": "game/hextris/LICENSE.md"},
    39: {"title": "t-rex-runner", "license": "BSD-3-Clause", "holder": "牛さん", "year": "2022",
         "source": "https://github.com/wayou/t-rex-runner", "file": "game/trexrunner/LICENSE"},
    40: {"title": "Tower Building", "license": "MIT", "holder": "BMQB, Inc", "year": "2018",
         "source": "https://github.com/ooooo-youwillsee/tower_game", "file": "game/towerminecraft/LICENSE"},
}

# 汉化/二次加工的项目：原作出处
DERIVED = {
    41: {"title": "SaltLine", "holder": "SaltLine 原作者", "note": "中文汉化：了了了岭工作室",
         "source": "https://claude.ai"},
}

STYLE = """
:root{--ink:#1a1a2e;--muted:#5b6178;--brand:#4f46e5;--line:#e6e6f0;--bg:#f7f7fb}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);
 font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
 line-height:1.7;-webkit-font-smoothing:antialiased}
a{color:var(--brand);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:760px;margin:0 auto;padding:0 20px 64px}
.top{display:flex;align-items:center;gap:10px;padding:16px 0;border-bottom:1px solid var(--line);margin-bottom:24px}
.top .logo{font-weight:800;font-size:1.05rem;color:var(--ink)}
.top .back{margin-left:auto;font-size:.86rem}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:26px;margin-bottom:18px}
h1{margin:0 0 6px;font-size:1.6rem;line-height:1.3;font-weight:800}
.sub{color:var(--muted);font-size:1rem;margin:0 0 16px}
.cover{width:100%;max-height:340px;object-fit:cover;border-radius:12px;border:1px solid var(--line);margin:0 0 18px;display:block;background:#eef}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.tag{font-size:.78rem;padding:3px 10px;border-radius:999px;background:#eef0ff;color:#4338ca;border:1px solid #dcdfff}
.tag.plain{background:#f3f4f8;color:var(--muted);border-color:var(--line)}
.desc p{margin:0 0 14px;font-size:1.02rem}
.play{display:inline-block;margin:6px 0 4px;padding:13px 30px;background:var(--brand);color:#fff;
 border-radius:10px;font-weight:700;font-size:1rem}
.play:hover{background:#4338ca;text-decoration:none}
.notice{background:#fff8e6;border:1px solid #f5dfa6;border-radius:12px;padding:14px 16px;margin:0 0 20px;font-size:.86rem;color:#7a5c00}
.notice p{margin:0 0 6px}
.notice p:last-child{margin:0}
.src{font-size:.86rem;color:var(--muted)}
.src b{color:var(--ink);font-weight:600}
.howto{margin:16px 0 0;padding:14px 16px;background:#f8fafc;border-left:3px solid var(--brand);border-radius:0 12px 12px 0}
.howto b{font-size:.95rem;color:var(--ink)}
.howto-list{margin:8px 0 0;padding-left:18px;color:#334155;font-size:.92rem;line-height:1.7}
.howto-list li{margin-bottom:4px}
.related{margin-top:18px}
.related b{font-size:.95rem;color:var(--ink)}
.rel{margin:10px 0 0;padding-left:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.rel li{background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:10px 14px}
.relink{font-weight:600;color:var(--ink)}
.relcat{display:block;font-size:.78rem;color:var(--muted);margin-top:2px}
.crawler{margin-top:34px;border-top:1px solid var(--line);padding-top:16px;font-size:.78rem;color:#8a8fa3;line-height:1.6}
.crawler p{margin:0 0 8px}
.foot{text-align:center;font-size:.78rem;color:#9aa0b4;margin-top:26px}
"""


def esc(s):
    return html.escape(str(s or ""), quote=True)


def load():
    main = {str(g["id"]): g for g in json.load(open(os.path.join(ROOT, "main_game_data.json"), encoding="utf-8"))}
    authors = {str(a["id"]): a for a in json.load(open(os.path.join(ROOT, "authors", "index.json"), encoding="utf-8"))}
    games = []
    for p in sorted(glob.glob(os.path.join(ROOT, "game", "data", "*.json")),
                    key=lambda x: int(re.search(r"(\d+)", os.path.basename(x)).group(1))):
        d = json.load(open(p, encoding="utf-8"))
        gid = int(d["id"])
        d.update({k: v for k, v in main.get(str(gid), {}).items() if k not in d or not d[k]})
        games.append((gid, d, authors.get(str(d.get("author", "")), {})))
    return games, authors


def host_kind(d):
    url = d.get("url") or ""
    if url.startswith("/game/") or url.startswith("game/") or "/game/" in url and "game.leleleling.site" in url:
        return "local"
    if url.startswith("http"):
        return "external"
    return "local"


def credit_block(gid, d, author):
    """返回 (中文, 英文) 的来源与许可文本（已转义）。"""
    aname_zh = author.get("name_zh") or author.get("name_en") or ""
    aname_en = author.get("name_en") or aname_zh
    official = author.get("official") or author.get("studio_special")

    if gid in DERIVED:
        info = DERIVED[gid]
        zh = f'原游戏 <b>{esc(info["title"])}</b> · {esc(info["holder"])}；{esc(info["note"])}。'
        en = f'Original game <b>{esc(info["title"])}</b> by {esc(info["holder"])}; Chinese localisation by Leleleling Studio.'
        return zh, en

    if gid in LICENSES:
        info = LICENSES[gid]
        yr = f' {info["year"]}' if info["year"] else ""
        zh = f'<b>{esc(info["title"])}</b> · {esc(info["license"])} · ©{yr} {esc(info["holder"])}。'
        en = f'<b>{esc(info["title"])}</b> · {esc(info["license"])} · ©{yr} {esc(info["holder"])}.'
        if info["file"]:
            zh += f' 许可全文见仓库内 <code>{esc(info["file"])}</code>。'
            en += f' Full licence text ships with this game at <code>{esc(info["file"])}</code>.'
        return zh, en

    if host_kind(d) == "external":
        return ("本作由外部站点提供，本站仅提供入口与介绍，版权归原站所有。",
                "Hosted by a third-party site; this entry only links to it. All rights belong to the original publisher.")

    if aname_zh:
        return (f'作者：<b>{esc(aname_zh)}</b>。',
                f'By <b>{esc(aname_en)}</b>.')

    return ("作者信息待补充。", "Author information pending.")


def build_page(gid, d, author, lang, related=None):
    zh = lang == "zh"
    name = d.get("name_zh" if zh else "name_en") or d.get("name_en") or d.get("name_zh") or f"Game {gid}"
    name_alt = d.get("name_en" if zh else "name_zh") or ""
    desc = (d.get("description_zh" if zh else "description_en")
            or d.get("description_zh") or d.get("description_en") or "").strip()
    if not desc:
        desc = ("这款游戏暂时还没有详细简介，点开即可直接游玩。" if zh
                else "No detailed description yet — open the page and play it directly.")
    flat = re.sub(r"\s*\n\s*", " ", desc).strip()
    flat = re.sub(r"\s{2,}", " ", flat)
    if len(flat) <= 150:
        desc_short = flat
    else:
        cut = flat[:150]
        m = max(cut.rfind(ch) for ch in "。！？.!?；;")
        desc_short = cut[:m + 1] if m >= 90 else cut.rstrip() + "…"
    cat = d.get("category_zh" if zh else "category_en") or d.get("category_zh") or ""
    age = d.get("ageRating_zh" if zh else "ageRating_en") or ""
    ver = d.get("version") or ""
    cover = d.get("banner") or d.get("cover") or ""
    upd = d.get("upd") or ""
    author_name = author.get("name_zh" if zh else "name_en") or author.get("name_zh") or author.get("name_en") or ""
    play_url = f"/game.html?id={gid}" + ("" if zh else "&lang=en")
    cr_zh, cr_en = credit_block(gid, d, author)

    title = f"{name}" + (f" {name_alt}" if name_alt else "") + (" · 了了了游 Lelele Game" if zh else " · Lelele Game")

    # 描述分段：玩法简介 vs 操作指南（含操作动词的句子归到操作区）
    ctrl_re = re.compile(
        r"点击|点按|按键|方向键|空格|鼠标|右键|左键|按住|拖动|滑动|触屏|WASD|方向|蓄力|释放|移动|跳跃|发射|按下|摇杆|滚轮|平移视角|换道|滑铲"
        r"|press|tap|hold|click|arrow|space|mouse|right.?click|left.?click|drag|swipe|joystick|scroll|jump|fire|shoot|release|charge|run|slide",
        re.I)
    intro_parts, ctrl_parts = [], []
    for para in re.split(r"\n\s*\n", desc):
        para = para.strip()
        if not para:
            continue
        for sent in re.split(r"(?<=[。！？\n])", para):
            sent = sent.strip()
            if not sent:
                continue
            (ctrl_parts if ctrl_re.search(sent) else intro_parts).append(sent)
    intro_html = "".join(f"<p>{esc(s)}</p>" for s in intro_parts) or f"<p>{esc(desc)}</p>"
    ctrl_html = "".join(f"<li>{esc(s)}</li>" for s in ctrl_parts)

    tags = [f'<span class="tag">{esc(cat)}</span>' if cat else ""]
    if ver:
        tags.append(f'<span class="tag plain">{esc(ver)}</span>')
    if age:
        tags.append(f'<span class="tag plain">{esc(age)}</span>')
    if author_name:
        tags.append(f'<span class="tag plain">{esc(author_name)}</span>')
    if upd:
        tags.append(f'<span class="tag plain">{"更新" if zh else "Updated"} {esc(upd)}</span>')
    tags = "".join(t for t in tags if t)

    ld = {
        "@context": "https://schema.org",
        "@type": "VideoGame",
        "name": name,
        "alternateName": name_alt or None,
        "url": f"{SITE}/game.html?id={gid}" + ("" if zh else "&lang=en"),
        "description": desc_short,
        "genre": cat or None,
        "inLanguage": "zh-CN" if zh else "en",
        "applicationCategory": "Game",
        "operatingSystem": "Web Browser",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CNY"},
    }
    if cover:
        ld["image"] = cover
    if author_name:
        ld["author"] = {"@type": "Person", "name": author_name}
    if gid in LICENSES:
        ld["creditText"] = f'{LICENSES[gid]["title"]} ({LICENSES[gid]["license"]})'
        ld["copyrightHolder"] = {"@type": "Person" if "Inc" not in LICENSES[gid]["holder"] else "Organization",
                                 "name": LICENSES[gid]["holder"]}
    ld = {k: v for k, v in ld.items() if v is not None}

    notice_zh = (f'你正在查看「了了了游」的<strong>静态存档版</strong>。正式页面（含讨论区、收藏、评分）'
                 f'需要浏览器执行脚本才能显示。<a href="{play_url}">点此进入正式页面</a>。'
                 f'如果没有自动跳转，请手动点击上面的链接。')
    notice_en = (f'You are viewing the <strong>static archive</strong> of this game page on Lelele Game. '
                 f'The interactive page (comments, favourites, ratings) requires JavaScript. '
                 f'<a href="{play_url}">Open the interactive page</a>. '
                 f'If you were not redirected automatically, use this link.')

    crawler = f'''<section class="crawler" lang="en" aria-label="Note for automated readers">
<p>This page is a <strong>static HTML rendering</strong> of a game entry on Lelele Game,
provided for readers and crawlers that do not execute JavaScript.</p>
<p>The canonical interactive version of this entry is
<a href="{SITE}/game.html?id={gid}">{SITE}/game.html?id={gid}</a> — that page is rendered
client-side and contains no readable text without JavaScript.</p>
<p>Both URLs describe the same game. This snapshot was generated on {TODAY} from the site's own game data.</p>
</section>'''

    # 同类推荐：同分类优先，补齐 4 个
    rel_items = []
    for rg in (related or []):
        if rg["id"] == gid:
            continue
        rname = rg.get("name_zh" if zh else "name_en") or rg.get("name_en") or rg.get("name_zh") or ""
        rsnap = f"/zh/g/{rg['id']}.html" if zh else f"/en/g/{rg['id']}.html"
        rcat = rg.get("category_zh" if zh else "category_en") or ""
        rel_items.append(
            f'<li><a class="relink" href="{esc(rsnap)}">{esc(rname)}</a>'
            f'<span class="relcat">{esc(rcat)}</span></li>')
        if len(rel_items) >= 4:
            break
    rel_html = ""
    if rel_items:
        rel_html = (
            f'<article class="card related"><b>{"同类推荐" if zh else "Similar games"}</b>'
            f'<ul class="rel">{"".join(rel_items)}</ul></article>')

    ctrl_block = ""
    if ctrl_html:
        ctrl_block = (
            f'<section class="howto"><b>{"操作指南" if zh else "How to play"}</b>'
            f'<ul class="howto-list">{ctrl_html}</ul></section>')

    return f'''<!DOCTYPE html>
<html lang="{'zh-CN' if zh else 'en'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc_short)}">
<link rel="canonical" href="{SITE}/game.html?id={gid}{'' if zh else '&amp;lang=en'}">
<link rel="alternate" hreflang="zh-CN" href="{SITE}/zh/g/{gid}.html">
<link rel="alternate" hreflang="en" href="{SITE}/en/g/{gid}.html">
<link rel="alternate" hreflang="x-default" href="{SITE}/zh/g/{gid}.html">
<meta property="og:type" content="website">
<meta property="og:site_name" content="了了了游 Lelele Game">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc_short)}">
<meta property="og:url" content="{SITE}/game.html?id={gid}{'' if zh else '&amp;lang=en'}">
{f'<meta property="og:image" content="{esc(cover)}">' if cover else ''}
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<script>try{{location.replace('{play_url}');}}catch(e){{try{{location.href='{play_url}';}}catch(e2){{}}}}</script>
<style>{STYLE}</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <span class="logo">了了了游 · Lelele Game</span>
    <a class="back" href="/{'?lang=en' if not zh else ''}">{'All games' if not zh else '返回全部游戏'} →</a>
  </div>

  <div class="notice">
    <p lang="zh">{notice_zh}</p>
    <p lang="en">{notice_en}</p>
  </div>

  <article class="card">
    <h1>{esc(name)}</h1>
    {f'<p class="sub">{esc(name_alt)}</p>' if name_alt else ''}
    {f'<img class="cover" src="{esc(cover)}" alt="{esc(name)}" loading="lazy">' if cover else ''}
    <div class="meta">{tags}</div>
    <div class="desc">{intro_html}</div>
    {ctrl_block}
    <a class="play" href="{play_url}">{'开始游戏' if zh else 'Play now'} →</a>
  </article>

  {rel_html}

  <article class="card src">
    <b>{'来源与许可' if zh else 'Source &amp; licence'}</b><br>
    <span lang="zh">{cr_zh}</span><br>
    <span lang="en">{cr_en}</span>
  </article>

  <div class="foot">© 了了了岭工作室 Leleleling Studio · Lelele Game</div>
  {crawler}
</div>
</body>
</html>
'''


def main():
    check = "--check" in sys.argv
    games, authors = load()
    out_dirs = [os.path.join(ROOT, "zh", "g"), os.path.join(ROOT, "en", "g")]
    for dd in out_dirs:
        os.makedirs(dd, exist_ok=True)

    # 同类推荐：按分类归组，供详情页内链
    by_cat = {}
    for gid, d, author in games:
        by_cat.setdefault(d.get("category_zh") or "", []).append(
            {"id": gid, "name_zh": d.get("name_zh"), "name_en": d.get("name_en"),
             "category_zh": d.get("category_zh"), "category_en": d.get("category_en")})

    written = 0
    for gid, d, author in games:
        cat = d.get("category_zh") or ""
        related = by_cat.get(cat, [])
        for lang in ("zh", "en"):
            p = os.path.join(ROOT, lang, "g", f"{gid}.html")
            content = build_page(gid, d, author, lang, related=related)
            if check:
                old = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
                if old != content:
                    print(f"[stale] {lang}/g/{gid}.html")
                continue
            open(p, "w", encoding="utf-8").write(content)
            written += 1

    # 清理孤儿快照（游戏已下架）
    ids = {str(g[0]) for g in games}
    removed = []
    for dd in out_dirs:
        for f in glob.glob(os.path.join(dd, "*.html")):
            if os.path.basename(f)[:-5] not in ids:
                if not check:
                    os.remove(f)
                removed.append(os.path.relpath(f, ROOT))

    print(f"games={len(games)} pages_written={written} orphans_removed={len(removed)}")
    for r in removed:
        print("  removed:", r)

    if check:
        return

    # ---- llms.txt / llms-zh.txt ----
    def line_en(gid, d, author):
        nm = d.get("name_en") or d.get("name_zh")
        zh_name = d.get("name_zh") if d.get("name_en") else ""
        label = f"{nm}" + (f" · {zh_name}" if zh_name and zh_name != nm else "")
        desc = re.sub(r"\s+", " ", (d.get("description_en") or d.get("description_zh") or ""))[:110]
        return f'- [{label}]({SITE}/en/g/{gid}.html): {desc}'

    def line_zh(gid, d, author):
        nm = d.get("name_zh") or d.get("name_en")
        desc = re.sub(r"\s+", " ", (d.get("description_zh") or d.get("description_en") or ""))[:90]
        return f'- [{nm}]({SITE}/zh/g/{gid}.html): {desc}'

    MARK_S = "<!-- GEO:CATALOGUE:START · 由 tools/build_game_pages.py 生成，勿手改 -->"
    MARK_E = "<!-- GEO:CATALOGUE:END -->"
    cat_en = f"""{MARK_S}
## Game catalogue — {len(games)} games

- [Browse all games]({SITE}/): filter by category and tag
- [Submit a game]({SITE}/dev/new.html): free, no contract

{chr(10).join(line_en(g[0], g[1], g[2]) for g in games)}

## Static snapshot pages (for crawlers that do not run JavaScript)

- Every game also has a plain-HTML page at `/zh/g/<id>.html` (Chinese) and `/en/g/<id>.html` (English),
  containing the full description, cover, category, version and author — readable without JavaScript.
- The canonical interactive page `/game.html?id=<id>` is client-side rendered and contains no
  readable text without JS; the snapshot pages carry `<link rel="canonical">` back to it.
- Copyright, third-party sources and open-source licences: {SITE}/credits.html
{MARK_E}"""

    lp = os.path.join(ROOT, "llms.txt")
    cur = open(lp, encoding="utf-8").read() if os.path.exists(lp) else ""
    if MARK_S in cur and MARK_E in cur:
        cur = re.sub(re.escape(MARK_S) + r".*?" + re.escape(MARK_E), lambda m: cat_en, cur, flags=re.S)
    else:
        cur = cur.rstrip() + "\n\n" + cat_en + "\n"
    open(lp, "w", encoding="utf-8").write(cur)
    print("llms.txt 目录段已更新")

    llms_zh = f"""# 了了了游 Lelele Game

> 免登录、免费在线小游戏聚合站，收录 {len(games)} 款独立开发者作品，中英双语界面。
> 无需注册、无需下载、无内购。

English version: {SITE}/llms.txt

## 主要页面
- [全部游戏]({SITE}/)：浏览全部 {len(games)} 款游戏，可按分类和标签筛选
- [游戏守则]({SITE}/game_rules.html)：内容规范与开发者条款
- [开发者文档]({SITE}/developer_docs.html)：投稿流程与 SDK 说明
- [投稿入口]({SITE}/dev/new.html)：免费投稿，无需签约
- [关于我们]({SITE}/about.html) · [来源与许可]({SITE}/credits.html)
- [隐私政策]({SITE}/privacy.html) · [服务条款]({SITE}/terms.html)

## 游戏列表
{chr(10).join(line_zh(g[0], g[1], g[2]) for g in games)}

## 基本信息
- 收费：完全免费，无需注册，无内购
- 平台：桌面与手机浏览器，可安装为 PWA
- 语言：简体中文与英文
- 任何人都可以投稿，所有投稿都会经过审核后上架
- 联系邮箱：team@game.leleleling.site
"""
    open(os.path.join(ROOT, "llms-zh.txt"), "w", encoding="utf-8").write(llms_zh)
    print("llms.txt / llms-zh.txt 已重建")

    # ---- sitemap：重建快照页条目 ----
    sm_path = os.path.join(ROOT, "sitemap.xml")
    sm = open(sm_path, encoding="utf-8").read()
    sm = re.sub(r"\s*<url>\s*<loc>[^<]*/(?:zh|en)/g/\d+\.html</loc>.*?</url>", "", sm, flags=re.S)

    entries = []
    for gid, d, author in games:
        lastmod = d.get("upd") or TODAY
        for lang, hreflang in (("zh", "zh-CN"), ("en", "en")):
            alt = (f'<xhtml:link rel="alternate" hreflang="zh-CN" href="{SITE}/zh/g/{gid}.html"/>'
                   f'<xhtml:link rel="alternate" hreflang="en" href="{SITE}/en/g/{gid}.html"/>'
                   f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}/zh/g/{gid}.html"/>')
            entries.append(
                f"  <url>\n    <loc>{SITE}/{lang}/g/{gid}.html</loc>\n{alt}\n"
                f"    <lastmod>{lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n"
                f"    <priority>0.6</priority>\n  </url>"
            )
    sm = sm.replace("</urlset>", "\n".join(entries) + "\n</urlset>")
    open(sm_path, "w", encoding="utf-8").write(sm)
    print(f"sitemap.xml 已追加 {len(entries)} 条快照页")


if __name__ == "__main__":
    main()