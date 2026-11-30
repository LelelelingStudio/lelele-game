// 生成分享卡的「静态预览资源」：og/<id>.png（1200x630）+ s/<id>.html（带 OG meta 的落地页）
// 依赖：本机 Chrome（headless 截图）。没有 Chrome 时脚本会跳过 PNG，但 s/<id>.html 仍会生成。
// 用法：node scripts/gen-og.mjs [--only=1,2,3]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://game.leleleling.site';
const dataPath = path.join(ROOT, 'main_game_data.json');
const authorsPath = path.join(ROOT, 'authors', 'index.json');

const games = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
let authors = [];
try { authors = JSON.parse(fs.readFileSync(authorsPath, 'utf8')); } catch { /* 无作者库也能跑 */ }

const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.split('=')[1].split(',').map(s => s.trim()) : null;

const ogDir = path.join(ROOT, 'og');
const sDir = path.join(ROOT, 's');
fs.mkdirSync(ogDir, { recursive: true });
fs.mkdirSync(sDir, { recursive: true });

/* ---------- Chrome 定位 ---------- */
function findChrome() {
  const cands = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  return null;
}
const CHROME = findChrome();

const THEMES = [
  ['#4f46e5', '#0b1020'], ['#0ea5e9', '#08243f'], ['#0d9488', '#042f2e'],
  ['#22c55e', '#0b2e1a'], ['#f97316', '#5c1a05'], ['#7c3aed', '#11103a']
];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function authorOf(g) {
  const a = authors.find(x => String(x.id) === String(g.author));
  if (!a) return { zh: '', en: '', official: false };
  return { zh: a.name_zh || a.name_en || '', en: a.name_en || a.name_zh || '', official: !!a.official };
}

/* ---------- 预览图 HTML（1200x630，纯 CSS/emoji，无外部依赖） ---------- */
function ogHtml(g) {
  const th = THEMES[Number(g.id) % THEMES.length];
  const au = authorOf(g);
  const beta = !!(g.trial && g.trial.status === 'trial');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1200px;height:630px;overflow:hidden;font-family:-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
  .card{position:relative;width:1200px;height:630px;padding:64px 80px;color:#fff;
    background:linear-gradient(135deg,${th[0]},${th[1]});display:flex;flex-direction:column;justify-content:space-between}
  .card::before{content:"";position:absolute;width:480px;height:480px;border-radius:50%;right:-60px;top:-120px;background:rgba(255,255,255,.07)}
  .card::after{content:"";position:absolute;width:400px;height:400px;border-radius:50%;right:60px;bottom:-180px;background:rgba(255,255,255,.05)}
  .top{display:flex;gap:28px;align-items:flex-start;z-index:2}
  .icon{width:128px;height:128px;border-radius:32px;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;font-size:78px;position:relative;overflow:hidden;flex:0 0 128px}
  ${beta ? `.icon{filter:blur(4px)} .icon::after{content:"";position:absolute;inset:0;background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.4) 0 6px,transparent 6px 16px),repeating-linear-gradient(90deg,rgba(0,0,0,.2) 0 6px,transparent 6px 16px);mix-blend-mode:overlay}` : ''}
  .name{font-size:84px;font-weight:800;line-height:1.15;letter-spacing:-.01em}
  .meta{margin-top:14px;font-size:34px;color:rgba(255,255,255,.86);display:flex;gap:14px;align-items:center;flex-wrap:wrap}
  .chip{padding:6px 18px;border-radius:999px;background:rgba(255,255,255,.2);font-weight:700;font-size:26px}
  ${au.official ? `.chip.official{background:rgba(251,191,36,.34)}` : ''}
  ${beta ? `.chip.beta{background:rgba(245,158,11,.34)}` : ''}
  .bottom{z-index:2}
  .line{font-size:52px;font-weight:700}
  .url{margin-top:14px;font-size:32px;color:rgba(255,255,255,.72)}
  .brand{margin-top:16px;font-size:30px;font-weight:800;color:rgba(255,255,255,.9)}
  .stamp{position:absolute;right:56px;bottom:56px;display:flex;align-items:center;gap:16px;padding:20px 26px;border-radius:20px;background:rgba(255,255,255,.16);font-size:32px;font-weight:800;z-index:3}
  .stamp .dot{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.92);color:#312e81;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900}
  </style></head><body>
  <div class="card">
    <div class="top">
      <div class="icon">${esc(g.icon || '🎮')}</div>
      <div>
        <div class="name">${esc(g.name_zh || g.name_en)}</div>
        <div class="meta"><span>${esc(g.category_zh || '')}</span>${au.zh ? `<span>· 作者 ${esc(au.zh)}</span>` : ''}${au.official ? '<span class="chip official">⭐ 官方</span>' : ''}${beta ? '<span class="chip beta">🧪 公测中</span>' : ''}</div>
      </div>
    </div>
    <div class="bottom">
      <div class="line">点开就能玩，不用注册</div>
      <div class="url">${SITE}</div>
      <div class="brand">LeleleGame</div>
    </div>
    <div class="stamp"><span class="dot">L</span><span>了了了游</span></div>
  </div></body></html>`;
}

/* ---------- s/<id>.html：给爬虫看 OG，人来了一秒进详情页 ---------- */
function sharePage(g) {
  const th = THEMES[Number(g.id) % THEMES.length];
  const au = authorOf(g);
  const beta = !!(g.trial && g.trial.status === 'trial');
  const title = `${g.name_zh} · ${g.name_en} | LeleleGame`;
  const desc = `${g.name_zh}（${g.name_en}）— ${g.category_zh || ''}游戏，点开就能玩，不用注册。`;
  const img = `${SITE}/og/${g.id}.jpg`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/game.html?id=${g.id}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="LeleleGame">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}/s/${g.id}.html">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${img}">
${beta ? '<meta name="robots" content="noindex">' : ''}
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,${th[0]},${th[1]});color:#fff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:20px}
.box{max-width:520px;text-align:center}
.icon{width:96px;height:96px;margin:0 auto 16px;border-radius:26px;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;font-size:52px}
.name{font-size:26px;font-weight:800;line-height:1.25}
.meta{margin-top:10px;font-size:14px;color:rgba(255,255,255,.85)}
.btn{display:inline-flex;margin-top:26px;padding:14px 30px;border-radius:14px;background:#fff;color:#0f172a;font-weight:800;text-decoration:none}
.url{margin-top:22px;font-size:12px;color:rgba(255,255,255,.7)}
</style>
<script>location.replace('/game.html?id=${g.id}&utm_source=share');</script>
</head>
<body>
<div class="box">
  <div class="icon">${esc(g.icon || '🎮')}</div>
  <div class="name">${esc(g.name_zh)} · ${esc(g.name_en)}</div>
  <div class="meta">${esc(g.category_zh || '')}${au.zh ? ' · 作者 ' + esc(au.zh) : ''}${au.official ? ' · ⭐ 官方' : ''}${beta ? ' · 🧪 公测中' : ''}</div>
  <a class="btn" href="/game.html?id=${g.id}">进入游戏详情</a>
  <div class="url">${SITE}</div>
</div>
</body>
</html>`;
}

/* ---------- 渲染 PNG ---------- */
function renderPng(html, outFile) {
  if (!CHROME) return false;
  const tmp = path.join(os.tmpdir(), `lg-og-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  try {
    execFileSync(CHROME, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--window-size=1200,630', '--force-device-scale-factor=1',
      `--screenshot=${outFile}`, 'file://' + tmp
    ], { stdio: 'ignore', timeout: 30000 });
    return fs.existsSync(outFile);
  } catch (e) {
    return false;
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* noop */ }
  }
}

/* ---------- 主流程 ---------- */
let made = 0, skipped = 0, png = 0;
for (const g of games) {
  if (!g || g.id == null) continue;
  if (only && !only.includes(String(g.id))) continue;
  fs.writeFileSync(path.join(sDir, `${g.id}.html`), sharePage(g), 'utf8');
  made++;
  if (CHROME) {
    if (renderPng(ogHtml(g), path.join(ogDir, `${g.id}.jpg`))) png++;
  } else skipped++;
}
console.log(`[gen-og] 落地页 ${made} 个；PNG ${png} 张；跳过 ${skipped}（Chrome: ${CHROME || '未找到'}）`);
