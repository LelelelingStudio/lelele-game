// admin-apply.mjs —— 由 admin.html 经 repository_dispatch 触发，在远端校验并生成站点数据。
// 信任前端不可信：所有写入前必须过校验；校验不通过直接抛错，绝不写盘。
// 本文件不依赖任何第三方包，仅用 Node 内置模块。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CATEGORIES = new Set(['Casual', 'Adventure', 'Shooter', 'Action', 'Puzzle', 'Simulation', 'Casual / Parkour', 'Other']);
const AGES = new Set(['All Ages', '12+', '6+', '16+', '18+']);
const TYPES = new Set(['local', 'external', 'internal']);
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const DANGER_RE = /<script|onerror\s*=|javascript:/i;

function fail(msg) { throw new Error('校验失败：' + msg); }
function isHttpsOrLocal(u) { return !u || /^https:\/\//i.test(u) || u.startsWith('/') || u.startsWith('#'); }

function loadAuthors() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'authors/index.json'), 'utf8')); }
  catch { return []; }
}
function authorIds() { return new Set(loadAuthors().map(a => String(a.id))); }

function checkPrivacy(obj, p) {
  for (const [k, v] of Object.entries(obj)) {
    const key = p ? p + '.' + k : k;
    if (typeof v === 'string') {
      if (EMAIL_RE.test(v)) fail('字段 ' + key + ' 含邮箱，禁止写入公开仓库');
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => { if (x && typeof x === 'object') checkPrivacy(x, key + '[' + i + ']'); });
    } else if (v && typeof v === 'object') {
      checkPrivacy(v, key);
    }
  }
}

function writeJson(rel, obj) {
  fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj, null, 2) + '\n');
}
// 主表专用：一款一行（45 款 21KB → 约 16KB），且每次改动只影响一行，diff 不整文件重排
function writeGameList(rel, arr) {
  const body = '[' + '\n' + arr.map(g => '  ' + JSON.stringify(g)).join(',\n') + '\n]' + '\n';
  fs.writeFileSync(path.join(ROOT, rel), body);
}
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); }

/* ---------------- 游戏 ---------------- */
function validateGameCommon(data) {
  if (!data.name_zh || !data.name_en) fail('名称中英文必填');
  if (!data.url) fail('游戏地址必填');
  if (!CATEGORIES.has(data.category_en)) fail('分类非法: ' + data.category_en);
  if (!AGES.has(data.ageRating_en)) fail('适龄非法: ' + data.ageRating_en);
  if (!TYPES.has(data.type)) fail('类型非法: ' + data.type);
  if (!authorIds().has(String(data.author))) fail('作者 id 不存在: ' + data.author);
  if (!isHttpsOrLocal(data.url)) fail('地址需 https 或站内路径');
  if (data.banner && !isHttpsOrLocal(data.banner)) fail('横幅地址非法');
  if (data.cover && !/^https:\/\//i.test(data.cover)) fail('封面地址需 https');
  (data.screenshots || []).forEach(s => { if (!isHttpsOrLocal(s)) fail('截图地址非法: ' + s); });
  (data.videos || []).forEach(s => { if (!/^https:\/\//i.test(s)) fail('视频需 https 直链: ' + s); });
  ['eula', 'privacy', 'terms'].forEach(k => {
    if (data.legal_urls && data.legal_urls[k] && !/^https:\/\//i.test(data.legal_urls[k])) fail('协议地址需 https: ' + k);
  });
  checkPrivacy(data, 'data');
}

function gameListItem(data, existing) {
  const item = {
    id: data.id, name_zh: data.name_zh, name_en: data.name_en, icon: data.icon || '🎮',
    category_zh: data.category_zh, category_en: data.category_en, type: data.type,
    // ageRating 只存详情文件：卡片不显示年龄，预览弹窗按需拉详情
    author: String(data.author), url: data.url
  };
  // 标签是卡片筛选依赖的数据：data 没带时必须沿用旧值，否则整行重写会把 tags 抹掉
  const tags = data.tags || (existing && existing.tags);
  if (tags) item.tags = tags;
  // 分类选「其他」时，自由填写的名称单独存，避免污染 category_zh/en 的动态筛选项
  const ccZh = data.categoryCustom_zh || (existing && existing.categoryCustom_zh);
  const ccEn = data.categoryCustom_en || (existing && existing.categoryCustom_en);
  if (ccZh) item.categoryCustom_zh = ccZh;
  if (ccEn) item.categoryCustom_en = ccEn;
  const cover = data.cover || (existing && existing.cover);
  if (cover) item.cover = cover;
  // 内部特例：id 1/2 的封面允许 lsfp 失败回退旧图（不暴露到投稿表单，更新时保留）
  if (data.id === 1 || data.id === 2 || (existing && existing.coverFallback)) item.coverFallback = true;
  return item;
}
function gameDetail(data, existing) {
  const a = loadAuthors().find(x => String(x.id) === String(data.author));
  return Object.assign({}, existing, {
    id: data.id, name_zh: data.name_zh, name_en: data.name_en, icon: data.icon || '🎮',
    category_zh: data.category_zh, category_en: data.category_en, type: data.type,
    ageRating_zh: data.ageRating_zh, ageRating_en: data.ageRating_en,
    version: data.version || (existing && existing.version) || 'v1.0.0',
    author: String(data.author), url: data.url,
    cover: data.cover || (existing && existing.cover) || '',
    ...((data.id === 1 || data.id === 2 || (existing && existing.coverFallback)) ? { coverFallback: true } : {}),
    banner: data.banner || '', screenshots: data.screenshots || [],
    videos: data.videos || [], description_zh: data.description_zh || '',
    description_en: data.description_en || '', updateLog_zh: data.updateLog_zh || [],
    updateLog_en: data.updateLog_en || [], summary: data.summary || '', summary_en: data.summary_en || '',
    authorName: a ? (a.name_zh || a.name_en) : (existing && existing.authorName) || String(data.author),
    tags: data.tags || (existing && existing.tags),
    categoryCustom_zh: data.categoryCustom_zh || (existing && existing.categoryCustom_zh),
    categoryCustom_en: data.categoryCustom_en || (existing && existing.categoryCustom_en),
    legal_urls: data.legal_urls || { eula: '', privacy: '', terms: '' }
  });
}

export function genAddGame(data) {
  validateGameCommon(data);
  const p = 'main_game_data.json';
  const arr = readJson(p);
  if (arr.some(g => g.id === data.id)) fail('主列表已存在 id ' + data.id);
  arr.push(gameListItem(data));
  writeGameList(p, arr);
  const dp = path.join('game', 'data', data.id + '.json');
  fs.writeFileSync(path.join(ROOT, dp), JSON.stringify(gameDetail(data, {}), null, 2) + '\n');
  return { files: [p, dp], summary: `新增游戏 id=${data.id}《${data.name_zh}》` };
}

export function genUpdateGame(data) {
  if (!data.id) fail('缺少 id');
  validateGameCommon(data);
  const dp = path.join('game', 'data', data.id + '.json');
  let existing = {};
  try { existing = readJson(dp); } catch { fail('详情文件不存在 id ' + data.id); }
  const p = 'main_game_data.json';
  const arr = readJson(p);
  const idx = arr.findIndex(g => g.id === data.id);
  if (idx < 0) fail('主列表无 id ' + data.id);
  arr[idx] = gameListItem(data, arr[idx]);
  writeGameList(p, arr);
  writeJson(dp, gameDetail(data, existing));
  return { files: [p, dp], summary: `更新游戏 id=${data.id}《${data.name_zh}》` };
}

/* ---------------- 全站公告 ---------------- */
export function genAddAnnouncement(data) {
  if (!data.id) fail('公告 id 必填');
  if (!data.title_zh || !data.title_en) fail('标题双语必填');
  if (!data.content_zh || !data.content_en) fail('正文双语必填');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.publishDate || '')) fail('发布日期格式 YYYY-MM-DD');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.expireDate || '')) fail('过期日期格式 YYYY-MM-DD');
  ['title_zh', 'title_en', 'content_zh', 'content_en'].forEach(k => {
    if ((data[k] || '').includes('**')) fail('正文/标题禁止用 ** ，请用工具条加粗');
    if (DANGER_RE.test(data[k] || '')) fail('检测到危险标签: ' + k);
  });
  checkPrivacy(data, 'data');
  const p = 'announcements.json';
  const arr = readJson(p);
  if (arr.some(a => a.id === data.id)) fail('公告 id 重复: ' + data.id);
  arr.push({
    id: data.id, title_zh: data.title_zh, title_en: data.title_en,
    content_zh: data.content_zh, content_en: data.content_en,
    publishDate: data.publishDate, expireDate: data.expireDate
  });
  writeJson(p, arr);
  return { files: [p], summary: `发全站公告 id=${data.id}` };
}

/* ---------------- 开发者专用告示 ---------------- */
export function genAddNotice(data) {
  if (!data.id) fail('告示 id 必填');
  if (!data.title_zh || !data.title_en) fail('标题双语必填');
  if (!data.body_zh || !data.body_en) fail('正文双语必填');
  if (typeof data.priority !== 'number' || !isFinite(data.priority)) fail('优先级需数字');
  const av = data.author;
  if (av !== 'all' && av !== '*') {
    const list = Array.isArray(av) ? av : [av];
    list.forEach(id => { if (!authorIds().has(String(id))) fail('告示对象作者 id 不存在: ' + id); });
  }
  if (data.startAt && isNaN(Date.parse(data.startAt))) fail('开始时间非法: ' + data.startAt);
  if (data.endAt && isNaN(Date.parse(data.endAt))) fail('结束时间非法: ' + data.endAt);
  if ((data.body_zh || '').includes('**')) fail('告示正文禁止 ** ，纯文本');
  if (DANGER_RE.test(data.body_zh || '') || DANGER_RE.test(data.body_en || '')) fail('告示正文含危险标签');
  (data.media || []).forEach(m => { if (!m || !m.src) fail('媒体缺 src'); if (!isHttpsOrLocal(m.src)) fail('媒体 src 非法: ' + m.src); });
  (data.buttons || []).forEach(b => { if (!/^(\/|https:\/\/game\.leleleling\.site)/i.test(b.url || '')) fail('按钮链接须站内可达: ' + b.url); });
  checkPrivacy(data, 'data');
  const p = 'noticetodeveloper.json';
  const obj = readJson(p);
  if (obj.notices.some(n => n.id === data.id)) fail('告示 id 重复: ' + data.id);
  obj.notices.push({
    id: data.id, enabled: true, author: av, priority: data.priority,
    startAt: data.startAt || null, endAt: data.endAt || null,
    title_zh: data.title_zh, title_en: data.title_en,
    body_zh: data.body_zh, body_en: data.body_en,
    media: data.media || [], buttons: data.buttons || [],
    dismissible: !!data.dismissible, oncePerUser: !!data.oncePerUser
  });
  obj.version = (obj.version || 0) + 1;
  obj.updatedAt = new Date().toISOString();
  writeJson(p, obj);
  return { files: [p], summary: `发开发者告示 id=${data.id}（version→${obj.version}）` };
}

/* ---------------- 作者（权威源已迁回本仓库） ---------------- */
// 原 sync-authors.yml 负责的 games_count 统计，改由本脚本在每次 Action 末尾重算。
export function recomputeAuthorCounts() {
  let games = [];
  try { games = readJson('main_game_data.json'); } catch { games = []; }
  const counts = new Map();
  for (const g of games) {
    if (g && g.author !== undefined && g.author !== null) {
      const k = String(g.author);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  const dir = path.join('authors', 'data');
  const absDir = path.join(ROOT, dir);
  fs.mkdirSync(absDir, { recursive: true });
  const authors = loadAuthors();
  const liveIds = new Set(authors.map(a => String(a.id)));
  const changed = [];
  for (const a of authors) {
    const rel = path.join(dir, String(a.id) + '.json');
    let current = null;
    try { current = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch {}
    const next = Object.assign({}, current || {}, { games_count: counts.get(String(a.id)) || 0 });
    if (!current || JSON.stringify(current) !== JSON.stringify(next)) {
      writeJson(rel, next);
      changed.push(rel);
    }
  }
  // 删除已不存在作者的 data 文件
  for (const f of fs.readdirSync(absDir)) {
    const m = f.match(/^(\d+)\.json$/);
    if (m && !liveIds.has(m[1])) {
      fs.unlinkSync(path.join(absDir, f));
      changed.push(path.join(dir, f));
    }
  }
  return changed;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateAuthorCommon(data) {
  const id = Number(data.id);
  if (!Number.isInteger(id) || id <= 0) fail('作者 id 需正整数');
  if (!data.name_zh || !data.name_en) fail('作者名称中英文必填');
  if (data.uuid && !UUID_RE.test(data.uuid)) fail('uuid 格式非法');
  const lv = (data.authorlevel === undefined || data.authorlevel === '') ? 1 : Number(data.authorlevel);
  if (!Number.isInteger(lv) || lv < 1 || lv > 6) fail('作者等级需 1–6 整数');
  ['official', 'studio_special'].forEach(k => {
    if (data[k] !== undefined && typeof data[k] !== 'boolean') fail(k + ' 需布尔值');
  });
  ['name_zh', 'name_en'].forEach(k => {
    if (DANGER_RE.test(data[k] || '')) fail('作者名称含危险标签: ' + k);
  });
  checkPrivacy(data, 'data');
  return { id, lv };
}

function authorEntry(data, lv) {
  const e = { id: Number(data.id) };
  if (data.uuid) e.uuid = data.uuid;
  e.name_zh = data.name_zh;
  e.name_en = data.name_en;
  if (lv !== 1) e.authorlevel = lv;
  if (data.official) e.official = true;
  if (data.studio_special) e.studio_special = true;
  return e;
}

export function genAddAuthor(data) {
  const { id, lv } = validateAuthorCommon(data);
  const arr = loadAuthors();
  if (arr.some(a => Number(a.id) === id)) fail('作者 id 已存在: ' + id);
  arr.push(authorEntry(data, lv));
  arr.sort((a, b) => Number(a.id) - Number(b.id));
  const p = 'authors/index.json';
  writeJson(p, arr);
  return { files: [p], summary: `新增作者 id=${id}《${data.name_zh}》` };
}

export function genEditAuthor(data) {
  const { id, lv } = validateAuthorCommon(data);
  const arr = loadAuthors();
  const i = arr.findIndex(a => Number(a.id) === id);
  if (i < 0) fail('作者 id 不存在: ' + id);
  const entry = authorEntry(data, lv);
  if (!entry.uuid && arr[i].uuid) entry.uuid = arr[i].uuid; // 未填 uuid 时保留旧值，避免解绑 Supabase 登录
  arr[i] = entry;
  const p = 'authors/index.json';
  writeJson(p, arr);
  return { files: [p], summary: `修改作者 id=${id}《${data.name_zh}》` };
}

/* ---------------- 入口 ---------------- */
function main() {
  const raw = process.env.PAYLOAD;
  if (!raw) fail('缺少 PAYLOAD 环境变量');
  let payload;
  try { payload = JSON.parse(raw); } catch { fail('PAYLOAD 不是合法 JSON'); }
  const { action, data } = payload;
  if (!action || !data) fail('payload 缺 action/data');
  let res;
  if (action === 'add-game') res = genAddGame(data);
  else if (action === 'update-game') res = genUpdateGame(data);
  else if (action === 'add-announcement') res = genAddAnnouncement(data);
  else if (action === 'add-notice') res = genAddNotice(data);
  else if (action === 'add-author') res = genAddAuthor(data);
  else if (action === 'edit-author') res = genEditAuthor(data);
  else fail('未知 action: ' + action);
  // 任何游戏/作者改动后都重算作者作品数（原 sync-authors.yml 的职责，现由本脚本承担）
  const counts = recomputeAuthorCounts();
  res.files = [...new Set([...res.files, ...counts])];
  console.log('CHANGED_FILES=' + JSON.stringify(res.files));
  console.log('SUMMARY=' + res.summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## ' + res.summary + '\n\n- ' + res.files.join('\n- ') + '\n');
  }
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'summary=' + res.summary.replace(/\n/g, ' ') + '\n');
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'files=' + JSON.stringify(res.files) + '\n');
  }
}

export { loadAuthors, authorIds };
if (process.env.ADMIN_NO_MAIN !== '1') main();
