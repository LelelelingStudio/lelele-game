#!/usr/bin/env python3
"""
了了了游 数据体检脚本

检查首页索引、详情数据、作者表、静态快照页、sitemap 之间是否自洽。
纯标准库，无第三方依赖。只读，不改任何文件。

用法：
    python3 tools/check_data.py
    python3 tools/check_data.py --quiet     只打印问题，不打印 OK 项

退出码：0 = 全部通过（可能有警告）；1 = 存在 ERROR。
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ERRORS = []
WARNS = []
OKS = []


def err(msg):
    ERRORS.append(msg)


def warn(msg):
    WARNS.append(msg)


def ok(msg):
    OKS.append(msg)


def load_json(rel):
    path = os.path.join(ROOT, rel)
    if not os.path.exists(path):
        err("文件缺失：%s" % rel)
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        err("JSON 解析失败：%s —— %s" % (rel, e))
        return None


def is_https(url):
    return isinstance(url, str) and re.match(r"^https?://", url.strip()) is not None


def is_playable_url(url):
    """游戏地址允许两种形态：外部 http(s) 链接，或站内相对路径（/game/xxx/index.html）。"""
    if not isinstance(url, str):
        return False
    u = url.strip()
    if not u:
        return False
    if is_https(u):
        return True
    if u.startswith("/") and not u.startswith("//") and ".." not in u:
        return True
    return False


def check_main_and_details():
    main = load_json("main_game_data.json")
    if main is None:
        return
    if isinstance(main, dict):
        main = main.get("games", list(main.values()))
    if not isinstance(main, list):
        err("main_game_data.json 顶层不是数组")
        return

    ok("首页索引读取成功：%d 条" % len(main))

    seen = {}
    main_ids = set()
    for g in main:
        gid = str(g.get("id", "")).strip()
        if not gid:
            err("main_game_data.json 存在无 id 的条目：%r" % (g.get("name_zh"),))
            continue
        if gid in seen:
            err("main_game_data.json 重复 id：%s" % gid)
        seen[gid] = True
        main_ids.add(gid)

        required = ["name_zh", "name_en", "icon", "category_zh", "category_en", "type", "author", "url"]
        missing = [k for k in required if not str(g.get(k, "")).strip()]
        if missing:
            err("id=%s 首页索引缺少字段：%s" % (gid, ", ".join(missing)))

        if not is_playable_url(g.get("url")):
            err("id=%s url 既不是 http(s) 也不是站内相对路径：%s" % (gid, g.get("url")))

        for k in ("cover", "coverFallback"):
            v = g.get(k)
            if isinstance(v, str) and v.startswith("http") and not is_https(v):
                warn("id=%s 字段 %s 非 https：%s" % (gid, k, v))

    detail_dir = os.path.join(ROOT, "game", "data")
    detail_files = sorted(
        f for f in os.listdir(detail_dir) if f.endswith(".json") and f[:-5].isdigit()
    ) if os.path.isdir(detail_dir) else []
    detail_ids = set(f[:-5] for f in detail_files)

    if not detail_files:
        err("game/data/ 下没有任何详情 JSON")
        return
    ok("详情数据读取成功：%d 条" % len(detail_ids))

    only_main = sorted(main_ids - detail_ids, key=lambda x: int(x))
    only_detail = sorted(detail_ids - main_ids, key=lambda x: int(x))

    if only_main:
        err("有首页索引但没有详情页（详情页会 404）：%s" % ", ".join(only_main))
    if only_detail:
        err("有详情页但未进首页索引（首页看不到）：%s" % ", ".join(only_detail))
    if not only_main and not only_detail:
        ok("首页索引与详情页 id 完全对齐")

    main_by_id = {str(g.get("id", "")).strip(): g for g in main if str(g.get("id", "")).strip()}

    for gid in sorted(detail_ids, key=lambda x: int(x)):
        d = load_json("game/data/%s.json" % gid)
        if d is None:
            continue
        main_rec = main_by_id.get(gid)
        if d.get("mobileReady") is True and main_rec and main_rec.get("mobileReady") is not True:
            warn("id=%s 详情声明 mobileReady=true，但主表未镜像（首页筛选/角标会漏判），请跑 scripts/sync-beta-field.mjs" % gid)
        required = ["name_zh", "name_en", "url", "author", "description_zh", "description_en"]
        missing = [k for k in required if not str(d.get(k, "")).strip()]
        if missing:
            err("game/data/%s.json 缺少字段：%s" % (gid, ", ".join(missing)))

        if not is_playable_url(d.get("url")):
            err("game/data/%s.json url 既不是 http(s) 也不是站内相对路径：%s" % (gid, d.get("url")))

        for lang in ("zh", "en"):
            desc = str(d.get("description_%s" % lang, "")).strip()
            if len(desc) < 10:
                warn("game/data/%s.json description_%s 过短（%d 字）" % (gid, lang, len(desc)))

        ou = d.get("origin_url")
        if ou is not None and str(ou).strip() and not is_https(ou):
            warn("game/data/%s.json origin_url 非 http(s)：%s" % (gid, ou))
        if ou and not str(d.get("origin_name", "")).strip():
            warn("game/data/%s.json 有 origin_url 但没有 origin_name" % gid)

        ch = str(d.get("code_hash", "")).strip()
        if ch and not re.fullmatch(r"[0-9a-f]{16}", ch):
            warn("game/data/%s.json code_hash 应为 16 位十六进制小写：%s" % (gid, ch))

    return main, detail_ids


def check_authors(main):
    authors = load_json("authors/index.json")
    if authors is None:
        return
    if not isinstance(authors, list):
        err("authors/index.json 顶层不是数组")
        return

    ok("作者表读取成功：%d 位" % len(authors))
    by_id = {}
    for a in authors:
        aid = str(a.get("id", "")).strip()
        if not aid:
            err("authors/index.json 存在无 id 的条目")
            continue
        if aid in by_id:
            err("authors/index.json 重复 id：%s" % aid)
        by_id[aid] = a
        if not str(a.get("name_zh", "")).strip():
            err("作者 id=%s 缺少 name_zh" % aid)

    used = {}
    for g in main:
        if not isinstance(g, dict):
            continue
        gid = str(g.get("id", ""))
        author = str(g.get("author", "")).strip()
        if not author:
            continue
        if author.isdigit():
            if author not in by_id:
                err("id=%s 的 author=%s 在 authors/index.json 里不存在" % (gid, author))
            used[author] = used.get(author, 0) + 1
        else:
            used["name:" + author] = used.get("name:" + author, 0) + 1

    for aid, a in by_id.items():
        if aid not in used:
            warn("作者 id=%s（%s）名下没有任何游戏" % (aid, a.get("name_zh", "?")))

    orphan_names = sorted(k[5:] for k in used if k.startswith("name:"))
    if orphan_names:
        warn("以下 author 是自由文本而非作者 id（不会出现在作者页）：%s" % "、".join(orphan_names))


def check_snapshots(detail_ids):
    missing = []
    for gid in sorted(detail_ids, key=lambda x: int(x)):
        for lang in ("zh", "en"):
            rel = "%s/g/%s.html" % (lang, gid)
            if not os.path.exists(os.path.join(ROOT, rel)):
                missing.append(rel)
    if missing:
        err("静态快照页缺失 %d 个（跑 tools/build_game_pages.py 重建）：%s"
            % (len(missing), ", ".join(missing[:8]) + (" …" if len(missing) > 8 else "")))
    else:
        ok("静态快照页齐全：%d × 2 = %d 个" % (len(detail_ids), len(detail_ids) * 2))

    sm_path = os.path.join(ROOT, "sitemap.xml")
    if not os.path.exists(sm_path):
        err("sitemap.xml 缺失")
        return
    with open(sm_path, encoding="utf-8") as f:
        sm = f.read()
    locs = re.findall(r"<loc>(.*?)</loc>", sm)
    dup = len(locs) - len(set(locs))
    if dup:
        err("sitemap.xml 有 %d 条重复 loc" % dup)
    absent = []
    for gid in sorted(detail_ids, key=lambda x: int(x)):
        for lang in ("zh", "en"):
            if ("/%s/g/%s.html" % (lang, gid)) not in sm:
                absent.append("%s/g/%s.html" % (lang, gid))
    if absent:
        warn("sitemap.xml 缺少 %d 条快照页 loc：%s"
             % (len(absent), ", ".join(absent[:6]) + (" …" if len(absent) > 6 else "")))
    else:
        ok("sitemap.xml 含全部快照页：共 %d 条 loc" % len(locs))


def check_assets(main):
    """封面类资源只查是否为空串，不做网络请求。"""
    empty = []
    for g in main:
        if not isinstance(g, dict):
            continue
        if not str(g.get("cover", "")).strip():
            empty.append("id=%s cover 为空" % g.get("id"))
    if empty:
        warn("封面为空：%s" % "；".join(empty[:6]))


def main():
    quiet = "--quiet" in sys.argv
    result = check_main_and_details()
    if result:
        main_data, detail_ids = result
        check_authors(main_data)
        check_snapshots(detail_ids)
        check_assets(main_data)

    if not quiet:
        for line in OKS:
            print("  OK   " + line)
    for line in WARNS:
        print("  WARN " + line)
    for line in ERRORS:
        print("  ERR  " + line)

    print("-" * 60)
    print("通过 %d 项，警告 %d 项，错误 %d 项" % (len(OKS), len(WARNS), len(ERRORS)))
    return 1 if ERRORS else 0


if __name__ == "__main__":
    sys.exit(main())