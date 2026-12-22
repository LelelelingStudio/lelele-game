#!/usr/bin/env python3
"""生成专题合集榜单页（静态、中英两套）。

单一数据来源：main_game_data.json、game/data/<id>.json。
产出：
  /collections/<slug>.html          中文版
  /collections/<slug>-en.html       英文版
入选规则按分类/标签在脚本 COLLECTIONS 里声明，避免手工挑游戏导致遗漏。

跑：
    python3 tools/build_collections.py
校验：
    python3 tools/build_collections.py --check
"""
import argparse
import glob
import json
import os
import re
import sys
import html as _html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://game.leleleling.site"

# 专题定义：slug / 标题 / 描述 / 入选判定
COLLECTIONS = [
    {
        "slug": "casual",
        "title_zh": "摸鱼解压 · 休闲小游戏合集",
        "title_en": "Chill & Relax · Casual Games",
        "desc_zh": "无需紧张操作、点开就能放松的休闲小品：种地、点击、跑酷、消除与模拟经营，适合碎片时间摸鱼解压，手机和电脑浏览器均可即玩。",
        "desc_en": "Low-pressure casual picks for short breaks: farming, clickers, runners, match-style puzzles and tycoons. Play instantly on mobile or desktop browsers.",
        "pick": lambda g, tags: g.get("category_zh") in ("休闲", "模拟经营", "休闲 / 跑酷")
        or "休闲" in tags or "跑酷" in tags or "建造" in tags,
    },
    {
        "slug": "puzzle",
        "title_zh": "益智动脑 · 逻辑与棋类合集",
        "title_en": "Brain Teasers · Puzzles & Board Games",
        "desc_zh": "考验观察力、记忆力与逻辑推理的益智游戏：扫雷、2048、六边形消除、数独、国际象棋与物理解谜，边玩边锻炼思路。",
        "desc_en": "Observation, memory and logic games: Minesweeper, 2048, Hextris, Sudoku, chess and physics puzzles that sharpen your thinking.",
        "pick": lambda g, tags: g.get("category_zh") == "益智" or "益智" in tags or "棋类" in tags or "数独" in tags,
    },
    {
        "slug": "action",
        "title_zh": "动作冒险 · 射击与生存合集",
        "title_en": "Action & Adventure · Shooters & Survival",
        "desc_zh": "节奏更快、需要反应与操作的动作、射击与冒险生存游戏：3D 射击、肉鸽生存、塔防与闯关，挑战你的最高分。",
        "desc_en": "Faster-paced action, shooters and adventure-survival games: 3D shooters, roguelikes, tower defense and platformers that test your high score.",
        "pick": lambda g, tags: g.get("category_zh") in ("动作", "射击", "冒险", "策略")
        or "动作" in tags or "射击" in tags or "冒险" in tags or "塔防" in tags,
    },
]


def esc(s):
    return _html.escape(str(s or ""), quote=True)


def load():
    main = {str(g["id"]): g for g in json.load(open(os.path.join(ROOT, "main_game_data.json"), encoding="utf-8"))}
    detail = {}
    for p in glob.glob(os.path.join(ROOT, "game", "data", "*.json")):
        d = json.load(open(p, encoding="utf-8"))
        detail[str(d["id"])] = d
    games = []
    for gid, g in main.items():
        d = detail.get(gid, {})
        merged = dict(g)
        merged.update({k: v for k, v in d.items() if k not in merged or not merged[k]})
        games.append(merged)
    return games


def pick_games(games, col):
    out = []
    for g in games:
        tags = set(g.get("tags", {}).get("zh", []))
        if col["pick"](g, tags):
            out.append(g)
    # 按 id 稳定排序
    out.sort(key=lambda x: x["id"])
    return out


def desc_of(g, zh):
    d = g.get("description_zh" if zh else "description_en") or g.get("description_zh") or g.get("description_en") or ""
    d = re.sub(r"\s*\n\s*", " ", d).strip()
    if len(d) > 120:
        d = d[:120].rstrip() + "…"
    return d


def build_page(col, games, zh):
    name = lambda g: g.get("name_zh" if zh else "name_en") or g.get("name_en") or g.get("name_zh") or f"Game {g['id']}"
    cat = lambda g: g.get("category_zh" if zh else "category_en") or g.get("category_zh") or ""
    title = col["title_zh"] if zh else col["title_en"]
    desc = col["desc_zh"] if zh else col["desc_en"]
    alt = col["title_en"] if zh else col["title_zh"]
    path = f"/collections/{col['slug']}.html" if zh else f"/collections/{col['slug']}-en.html"
    canonical = f"{SITE}{path}"

    rows = []
    for i, g in enumerate(games, 1):
        gid = g["id"]
        snap = f"/zh/g/{gid}.html" if zh else f"/en/g/{gid}.html"
        play = f"/game.html?id={gid}" + ("" if zh else "&lang=en")
        cover = g.get("cover") or ""
        gd = desc_of(g, zh)
        tags = g.get("tags", {}).get("zh" if zh else "en", [])
        tag_html = "".join(f'<span class="ctag">{esc(t)}</span>' for t in tags[:4])
        rows.append(f"""
    <tr class="crow">
      <td class="cnum">{i}</td>
      <td class="cgame">
        <a class="clink" href="{esc(snap)}">{esc(name(g))}</a>
        <span class="calt">{esc(alt and g.get('name_en' if zh else 'name_zh') or '')}</span>
        <p class="cdesc">{esc(gd)}</p>
        <div class="ctags">{tag_html}</div>
      </td>
      <td class="ccat">{esc(cat(g))}</td>
      <td class="cact"><a class="cplay" href="{esc(play)}">{'开始游戏' if zh else 'Play'} →</a></td>
    </tr>""")

    table = f"""
  <div class="ctable-wrap">
    <table class="ctable">
      <thead>
        <tr>
          <th class="cnum">#</th>
          <th>{'游戏' if zh else 'Game'}</th>
          <th class="ccat">{'类型' if zh else 'Genre'}</th>
          <th class="cact"></th>
        </tr>
      </thead>
      <tbody>{''.join(rows)}
      </tbody>
    </table>
  </div>"""

    # 合集结构化数据
    ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": title,
        "description": desc,
        "url": canonical,
        "inLanguage": "zh-CN" if zh else "en",
        "isPartOf": {"@type": "WebSite", "name": "了了了游", "url": f"{SITE}/"},
        "about": [{"@type": "VideoGame", "name": name(g)} for g in games[:12]],
    }

    return f"""<!DOCTYPE html>
<html lang="{'zh-CN' if zh else 'en'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<title>{esc(title)} | 了了了游 Lelele Game</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{esc(canonical)}">
<link rel="alternate" hreflang="zh-CN" href="{SITE}/collections/{col['slug']}.html">
<link rel="alternate" hreflang="en" href="{SITE}/collections/{col['slug']}-en.html">
<link rel="alternate" hreflang="x-default" href="{SITE}/collections/{col['slug']}.html">
<meta property="og:type" content="website">
<meta property="og:site_name" content="了了了游 Lelele Game">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{esc(canonical)}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>
:root{{--bg:#f4f7fc;--card:#fff;--text:#0f172a;--muted:#64748b;--border:#e2e8f0;--primary:#4f46e5;--chip:#f1f5f9;}}
*{{box-sizing:border-box;}}
body{{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;}}
.wrap{{max-width:1000px;margin:0 auto;padding:28px 18px 60px;}}
.back{{display:inline-flex;gap:6px;color:var(--muted);text-decoration:none;font-size:.9rem;font-weight:600;margin-bottom:18px;padding:6px 10px;border-radius:10px;}}
.back:hover{{background:var(--chip);color:var(--text);}}
.hero{{border-radius:24px;padding:32px 28px;margin-bottom:26px;background:linear-gradient(135deg,rgba(79,70,229,.12),rgba(16,185,129,.08));border:1px solid var(--border);}}
.hero h1{{font-size:1.8rem;margin:0 0 8px;letter-spacing:-.02em;}}
.hero p{{margin:0;color:var(--muted);font-size:.95rem;max-width:640px;}}
.count{{display:inline-block;margin-top:14px;font-size:.8rem;font-weight:700;color:var(--primary);background:rgba(79,70,229,.1);padding:5px 12px;border-radius:999px;}}
.ctable-wrap{{background:var(--card);border:1px solid var(--border);border-radius:20px;overflow:hidden;}}
.ctable{{width:100%;border-collapse:collapse;}}
.ctable th{{text-align:left;font-size:.78rem;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;padding:14px 16px;border-bottom:1px solid var(--border);}}
.ctable td{{padding:16px;border-bottom:1px solid var(--border);vertical-align:top;}}
.ctbody tr:last-child td{{border-bottom:none;}}
.cnum{{width:42px;color:var(--muted);font-weight:700;}}
.ccat{{white-space:nowrap;color:var(--muted);font-size:.85rem;width:110px;}}
.cgame{{min-width:220px;}}
.clink{{font-weight:700;color:var(--text);text-decoration:none;}}
.clink:hover{{color:var(--primary);}}
.calt{{color:var(--muted);font-size:.8rem;margin-left:6px;}}
.cdesc{{margin:6px 0 0;color:var(--muted);font-size:.86rem;}}
.ctags{{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;}}
.ctag{{font-size:.72rem;color:var(--muted);background:var(--chip);padding:3px 9px;border-radius:999px;}}
.cact{{text-align:right;width:120px;}}
.cplay{{display:inline-block;color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed);text-decoration:none;font-size:.85rem;font-weight:600;padding:8px 18px;border-radius:24px;}}
.foot{{margin-top:30px;text-align:center;color:var(--muted);font-size:.8rem;}}
@media(max-width:640px){{.ccat{{display:none;}} .hero h1{{font-size:1.4rem;}}}}
</style>
</head>
<body>
<div class="wrap">
  <a class="back" href="/{'?lang=en' if not zh else ''}">{'← 返回全部游戏' if zh else '← All games'}</a>
  <section class="hero">
    <h1>{esc(title)}</h1>
    <p>{esc(desc)}</p>
    <span class="count">{len(games)} {'款游戏' if zh else 'games'}</span>
  </section>
  {table}
  <div class="foot">© 了了了岭工作室 Leleleling Studio · Lelele Game</div>
</div>
</body>
</html>"""


def main():
    check = "--check" in sys.argv
    games = load()
    out_dir = os.path.join(ROOT, "collections")
    os.makedirs(out_dir, exist_ok=True)
    written = 0
    for col in COLLECTIONS:
        picked = pick_games(games, col)
        for zh, suffix in ((True, ""), (False, "-en")):
            page = build_page(col, picked, zh)
            path = os.path.join(out_dir, f"{col['slug']}{suffix}.html")
            if check:
                old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
                if old != page:
                    print(f"[stale] collections/{os.path.basename(path)}")
                continue
            open(path, "w", encoding="utf-8").write(page)
            written += 1
    if not check:
        print(f"collections written: {written}")
    # 覆盖完整性提示：三类应覆盖全部游戏
    covered = {g["id"] for c in COLLECTIONS for g in pick_games(games, c)}
    allids = {g["id"] for g in games}
    missing = allids - covered
    if missing:
        print(f"[warn] 未入选任何合集: {sorted(missing)}")


if __name__ == "__main__":
    main()
