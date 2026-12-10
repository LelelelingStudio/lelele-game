#!/usr/bin/env bash
# 了了了游 · GEO 自检
# 用法：bash tools/check_geo.sh          本地文件检查
#       bash tools/check_geo.sh --online 连线上一起查（需要网络）
set -u
cd "$(dirname "$0")/.." || exit 1

SITE="https://game.leleleling.site"
fail=0
ok()   { printf "  \033[32m✓\033[0m %s\n" "$1"; }
bad()  { printf "  \033[31m✗\033[0m %s\n" "$1"; fail=$((fail+1)); }

echo "== 1. 快照页数量 =="
zh=$(ls zh/g/*.html 2>/dev/null | wc -l | tr -d ' ')
en=$(ls en/g/*.html 2>/dev/null | wc -l | tr -d ' ')
[ "$zh" -gt 0 ] && ok "zh/g: $zh 页" || bad "zh/g 为空"
[ "$zh" = "$en" ] && ok "en/g: $en 页（与中文一致）" || bad "中英页数不一致 zh=$zh en=$en"

echo "== 2. 每页必要标记 =="
missing=0
for f in zh/g/*.html en/g/*.html; do
  for pat in 'rel="canonical"' 'hreflang="zh-CN"' 'hreflang="en"' 'application/ld+json' "location.replace(" 'class="crawler"'; do
    grep -qF "$pat" "$f" || { echo "    缺 $pat → $f"; missing=$((missing+1)); }
  done
done
[ "$missing" -eq 0 ] && ok "98 页标记齐全" || bad "$missing 处缺失"

echo "== 3. 快照页正文长度 =="
short=0
for f in zh/g/*.html; do
  n=$(wc -c < "$f" | tr -d ' ')
  [ "$n" -lt 6000 ] && { echo "    偏短($n B) → $f"; short=$((short+1)); }
done
[ "$short" -eq 0 ] && ok "所有中文页 > 6KB" || bad "$short 页偏短"

echo "== 4. sitemap 合法性 =="
python3 - <<'PY'
import xml.etree.ElementTree as ET, sys
try:
    t = ET.parse('sitemap.xml')
    locs = [e.text for e in t.iter() if e.tag.endswith('loc')]
    print(f"  \033[32m✓\033[0m XML 合法，共 {len(locs)} 条")
    print(f"    /zh/g: {sum(1 for u in locs if '/zh/g/' in u)}  /en/g: {sum(1 for u in locs if '/en/g/' in u)}")
except Exception as e:
    print(f"  \033[31m✗\033[0m sitemap 解析失败: {e}"); sys.exit(1)
PY
[ $? -ne 0 ] && fail=$((fail+1))

echo "== 5. llms.txt 链接可达（本地文件） =="
python3 - <<'PY'
import re, os
bad = 0
for f in ('llms.txt', 'llms-zh.txt'):
    s = open(f, encoding='utf-8').read()
    urls = re.findall(r'\]\((https://game\.leleleling\.site/[^)]*)\)', s)
    for u in urls:
        path = u.replace('https://game.leleleling.site/', '').split('?')[0].split('#')[0]
        if not path:
            continue
        if path.startswith(('zh/g/', 'en/g/')):
            p = path
        else:
            p = path
        if not os.path.exists(p) and not os.path.isdir(p):
            print(f"    ✗ {f}: {u} 无对应本地文件"); bad += 1
    print(f"  {f}: {len(urls)} 个链接")
print("  全部可达" if bad == 0 else f"  {bad} 个可疑")
PY

echo "== 6. 首页静态索引 =="
n=$(grep -o 'href="/zh/g/[0-9]*\.html"' index.html | wc -l | tr -d ' ')
[ "$n" -ge 40 ] && ok "index.html 含 $n 条静态游戏链接" || bad "静态索引仅 $n 条"

echo "== 7. robots.txt AI 段 =="
for b in GPTBot OAI-SearchBot ClaudeBot PerplexityBot Google-Extended; do
  grep -q "User-agent: $b" robots.txt && ok "$b 已声明" || bad "$b 缺失"
done

echo "== 8. 缓存版本 =="
# 不再写死版本号：从 sw.js 现读，线上模式再和线上比一次。
# 写死会让「升了版本反而报错、退回旧版才通过」，这种自检比没有更坏。
LOCAL_SW=$(grep -o "lelele-pwa-v[0-9][0-9.]*" sw.js | head -1)
if [ -z "$LOCAL_SW" ]; then
  bad "sw.js 里找不到 CACHE_NAME 版本号"
elif [ "${1:-}" = "--online" ]; then
  REMOTE_SW=$(curl -s --max-time 15 "$SITE/sw.js" | grep -o "lelele-pwa-v[0-9][0-9.]*" | head -1)
  if [ -n "$REMOTE_SW" ] && [ "$LOCAL_SW" = "$REMOTE_SW" ]; then
    ok "sw.js 本地与线上一致 $LOCAL_SW"
  else
    bad "sw.js 本地 ${LOCAL_SW:-空} ≠ 线上 ${REMOTE_SW:-空}，可能还没生效"
  fi
else
  ok "sw.js 当前 ${LOCAL_SW}（上线后跑 --online 比对线上）"
fi

if [ "${1:-}" = "--online" ]; then
  echo "== 9. 线上抓取对比（模拟 AI 爬虫） =="
  for u in "/llms.txt" "/zh/g/50.html" "/en/g/50.html" "/credits.html" "/game.html?id=50"; do
    n=$(curl -sL -A "GPTBot" -o /dev/null -w '%{http_code} %{size_download}' "$SITE$u")
    printf "  %-24s %s\n" "$u" "$n"
  done
fi

echo
if [ "$fail" -eq 0 ]; then echo "全部通过 ✓"; else echo "有 $fail 项未通过 ✗"; exit 1; fi