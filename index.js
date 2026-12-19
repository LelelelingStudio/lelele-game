// 4.0.12：初始化不再死等 DOMContentLoaded（外部 defer 脚本曾把它无限推迟）。
// defer 脚本执行时 DOM 已解析完，readyState 非 loading 即可立即初始化。
function leleleOnReady(fn) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else { fn(); }
}
// ==================== 全局工具函数 ====================
// 转义统一走 common.js 的 window.escapeHtml（唯一实现）。
// 注意：index.js 是普通 <script>，顶层的 function 声明会覆盖 window.escapeHtml，
// 所以这里不能再写 function escapeHtml() 去调 window.escapeHtml —— 那会变成
// 自己调自己的死递归（真实踩过）。改成「取现成的实现，没有才用本地兜底」。
(function () {
    function localEscape(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
    window.leleleEscapeHtml = (typeof window.escapeHtml === 'function') ? window.escapeHtml : localEscape;
})();
// 全局名指向同一实现（common.js 已定义就是它，没有则用本地兜底）
var escapeHtml = window.leleleEscapeHtml;

function getFavorites() {
    try { return JSON.parse(localStorage.getItem('lelele_favs') || '[]'); } catch (e) { return []; }
}

function saveFavorites(favs) {
    try { localStorage.setItem('lelele_favs', JSON.stringify(favs)); } catch (e) {}
}

// ===== 本地功能：最近游玩 / 想玩清单 / 游玩记录（纯前端，不入库）=====
function _readIds(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; }
}
function _writeIds(key, ids) {
    try { localStorage.setItem(key, JSON.stringify(ids.slice(0, 60))); } catch (e) {}
}
function getRecentPlays() { return _readIds('lelele_recent'); }
function getWatchlist() { return _readIds('lelele_watchlist'); }
function isWatchlisted(id) { return getWatchlist().includes(String(id)); }
function toggleWatchlist(id) {
    const idStr = String(id), cur = getWatchlist();
    const next = cur.includes(idStr) ? cur.filter(x => x !== idStr) : [idStr].concat(cur);
    _writeIds('lelele_watchlist', next);
    return next.includes(idStr);
}

window.openModal = function(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('active');
};

window.closeModal = function(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('active');
};

// ==================== 收藏夹逻辑 ====================
// getFavorites / saveFavorites 见 common.js（window.getFavorites / window.saveFavorites）

window.removeFavorite = function(id, event) {
    if (event) event.stopPropagation();
    let favs = getFavorites();
    favs = favs.filter(f => f !== String(id));
    saveFavorites(favs);
    if (typeof window.getFavGroups === 'function') {
        const groups = window.getFavGroups();
        Object.keys(groups).forEach(k => { groups[k] = (groups[k] || []).filter(x => String(x) !== String(id)); });
        window.saveFavGroups(groups);
    }
    renderFavoritesList();
    if (typeof window.trackFavorite === 'function') window.trackFavorite(id, 'unfav');
};

document.getElementById('openFavBtn').addEventListener('click', () => {
    renderFavoritesList();
    openModal('favoritesModal');
});

let _activeFavGroup = '全部';
function renderFavoritesList() {
    const container = document.getElementById('favListContainer');
    const tabsEl = document.getElementById('favGroupTabs');
    const favs = getFavorites();
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    const langSuffix = isEn ? '&lang=en' : '';

    if (favs.length === 0) {
        if (tabsEl) tabsEl.innerHTML = '';
        container.innerHTML = `<div class="status-message"><span class="zh-inline">你还没有收藏任何游戏哦，快去逛逛吧！</span><span class="en-inline">You have no favorites yet.</span></div>`;
        return;
    }

    // 分组 tab：全部 + 已建分组 + 默认
    const groups = (typeof window.getFavGroups === 'function' ? window.getFavGroups() : {});
    const groupNames = ['全部', '默认', ...Object.keys(groups).filter(n => n !== '默认')];
    if (groupNames.indexOf(_activeFavGroup) < 0) _activeFavGroup = '全部';
    if (tabsEl) {
        tabsEl.innerHTML = groupNames.map(n => `<button type="button" class="fav-group-tab${n === _activeFavGroup ? ' active' : ''}" data-fav-group="${escapeHtml(n)}">${n === '全部' ? (isEn ? 'All' : '全部') : escapeHtml(n)}</button>`).join('') +
            `<button type="button" class="fav-group-add" id="favGroupAdd" title="${isEn ? 'New group' : '新建分组'}">＋${isEn ? 'Group' : '分组'}</button>`;
        tabsEl.querySelectorAll('[data-fav-group]').forEach(btn => btn.addEventListener('click', () => { _activeFavGroup = btn.getAttribute('data-fav-group'); renderFavoritesList(); }));
        const addBtn = document.getElementById('favGroupAdd');
        if (addBtn) addBtn.addEventListener('click', () => {
            const name = (window.prompt(isEn ? 'New group name:' : '新分组名称：') || '').trim();
            if (!name || name === '全部') return;
            const g = (typeof window.getFavGroups === 'function' ? window.getFavGroups() : {});
            if (!Array.isArray(g[name])) g[name] = [];
            if (typeof window.saveFavGroups === 'function') window.saveFavGroups(g);
            _activeFavGroup = name; renderFavoritesList();
        });
    }

    // 按当前分组过滤 id（保持 lelele_favs 的既有顺序 = 用户拖动后的顺序）
    let visibleIds = favs.slice();
    if (_activeFavGroup !== '全部' && typeof window.getFavGroupOf === 'function') {
        visibleIds = favs.filter(id => window.getFavGroupOf(id) === _activeFavGroup);
    }
    const favGames = gameData.filter(g => visibleIds.includes(String(g.id)));

    if (favGames.length === 0) {
        container.innerHTML = `<div class="status-message"><span class="zh-inline">该分组还没有收藏。</span><span class="en-inline">No favorites in this group.</span></div>`;
        return;
    }

    container.innerHTML = `<div class="fav-list" id="favSortable">
        ${favGames.map((game, idx) => {
            const gameName = isEn ? (game.name_en || game.name_zh || game.name) : (game.name_zh || game.name_en || game.name);
            const gameCat = isEn ? (game.category_en || game.category_zh || game.category || 'Uncategorized') : (game.category_zh || game.category_en || game.category || '未分类');
            const grp = (typeof window.getFavGroupOf === 'function' ? window.getFavGroupOf(game.id) : '默认');
            return `
            <div class="fav-item" draggable="true" data-fav-id="${game.id}" data-drag-index="${idx}" onclick="window.location.href='game.html?id=${game.id}${langSuffix}'">
                <span class="fav-drag" title="${isEn ? 'Drag to reorder' : '拖动排序'}">⋮⋮</span>
                <div class="fav-item-icon">${game.icon || '🎮'}</div>
                <div class="fav-item-info">
                    <div class="fav-item-name">${escapeHtml(gameName)}</div>
                    <div class="fav-item-cat">${escapeHtml(gameCat)}</div>
                </div>
                <select class="fav-group-select" data-fav-group-select="${game.id}" onclick="event.stopPropagation()" title="${isEn ? 'Move to group' : '移动到分组'}">
                    ${groupNames.filter(n => n !== '全部').map(n => `<option value="${escapeHtml(n)}"${n === grp ? ' selected' : ''}>${escapeHtml(n)}</option>`).join('')}
                </select>
                <button class="fav-item-remove" onclick="removeFavorite('${game.id}', event)" title="取消收藏">×</button>
            </div>
        `}).join('')}
    </div>`;
    // 分组下拉
    container.querySelectorAll('[data-fav-group-select]').forEach(sel => sel.addEventListener('change', () => {
        if (typeof window.setFavGroup === 'function') window.setFavGroup(sel.getAttribute('data-fav-group-select'), sel.value);
        renderFavoritesList();
    }));
    // 拖动排序：只重排 lelele_favs 顺序（可见子集的相对顺序写回全局列表）
    initFavDragSort(container);
}

function initFavDragSort(container) {
    const list = container.querySelector('#favSortable');
    if (!list) return;
    let dragId = null;
    list.querySelectorAll('.fav-item[draggable]').forEach(item => {
        item.addEventListener('dragstart', e => { dragId = item.getAttribute('data-fav-id'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (err) {} });
        item.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
        item.addEventListener('drop', e => {
            e.preventDefault();
            const targetId = item.getAttribute('data-fav-id');
            if (!dragId || dragId === targetId) return;
            const favs = getFavorites().slice();
            const from = favs.indexOf(dragId), to = favs.indexOf(targetId);
            if (from < 0 || to < 0) return;
            favs.splice(to, 0, favs.splice(from, 1)[0]);
            saveFavorites(favs);
            dragId = null;
            renderFavoritesList();
        });
        item.addEventListener('dragend', () => { dragId = null; });
    });
}

// ==================== 游戏数据与渲染 ====================
let gameData = [];
let authorsData = [];
let currentType = 'all';
let currentCategory = 'all';
let searchKeyword = '';
let searchTimer = null;
let searchScope = 'all';
let searchPage = 1;

// ==================== 推荐系统（加权随机 + 猜你喜欢）====================
// 每次页面加载算一次 rankedGames，之后筛选/搜索/分页都基于它，不再洗牌。
let rankedGames = [];

// 作者权重：命中即停。author 已被 loadGames 映射为名字字符串，但保留 authorId/_authorLevel。
function _authorWeight(g, authors) {
    if (String(g.authorId || g.author) === '1') return 5.0;
    const lvl = g._authorLevel != null ? g._authorLevel
        : (authors.find(a => String(a.id) === String(g.authorId || g.author)) || {}).authorlevel;
    if (lvl === 6) return 4.0;
    if (lvl === 5) return 3.5;
    if (lvl === 4) return 3.0;
    if (lvl === 3) return 2.5;
    if (lvl === 2) return 2.0;
    if (lvl === 1) return 1.5;
    const aid = g.authorId || g.author;
    if (aid != null && /^\d+$/.test(String(aid)) && authors.some(a => String(a.id) === String(aid))) return 1.2;
    return 0.5;
}

// 来源权重
const _TYPE_WEIGHT = { local: 1.0, internal: 0.9, external: 0.7 };

// 日期字段缺失时返回 0（跳过新游加成，不报错、不阻塞）
function _addedDaysAgo(g) {
    const raw = g.addedAt || g.date || g.createdAt;
    if (!raw) return null;
    const t = new Date(raw).getTime();
    if (!isFinite(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

function computeWeight(g, authors, topIds) {
    const base = _authorWeight(g, authors) * (_TYPE_WEIGHT[g.type] || 0.7);
    const rank = Array.isArray(topIds) ? topIds.indexOf(String(g.id)) : -1;
    const rankMul = rank === 0 ? 1.5 : rank === 1 ? 1.3 : rank === 2 ? 1.15 : 1.0;
    const days = _addedDaysAgo(g);
    const fresh = days == null ? 0 : Math.max(0, 7 - days);
    return base * rankMul + fresh;
}

// Efraimidis–Spirakis 加权随机：key = u^(1/w)，按 key 降序
function orderByWeight(games, authors) {
    const topIds = window.__leleleTopIds || [];
    return games.map(g => {
        const w = computeWeight(g, authors || [], topIds);
        const u = Math.random() || 1e-9;
        return { g, key: Math.pow(u, 1 / Math.max(w, 1e-6)) };
    }).sort((a, b) => b.key - a.key).map(x => x.g);
}

// 猜你喜欢：读 localStorage 收藏 + 想玩清单，累加 tags/category 偏好，给未收藏游戏打分取前 8
function computeForYou(list, limit) {
    const favs = getFavorites().map(String);
    const favSet = new Set(favs);
    const excluded = new Set(favs.concat(getWatchlist())); // 已收藏或已想玩的不出现在推荐里
    const pref = new Map();
    const bump = k => { if (k) pref.set(k, (pref.get(k) || 0) + 1); };
    const signal = getFavorites().concat(getWatchlist()); // 收藏权重更高：收藏算 2 次，想玩算 1 次
    const favWeighted = favs.concat(favs);
    (list || []).forEach(g => {
        if (!signal.includes(String(g.id))) return;
        const times = favWeighted.includes(String(g.id)) ? 2 : 1;
        for (let i = 0; i < times; i++) {
            bump(g.category_zh); bump(g.category_en);
            [].concat((g.tags && g.tags.zh) || [], (g.tags && g.tags.en) || []).forEach(bump);
        }
    });
    const scored = (list || []).filter(g => !excluded.has(String(g.id))).map(g => {
        let s = 0;
        if (pref.get(g.category_zh)) s += pref.get(g.category_zh);
        if (pref.get(g.category_en)) s += pref.get(g.category_en);
        [].concat((g.tags && g.tags.zh) || [], (g.tags && g.tags.en) || []).forEach(t => { if (pref.get(t)) s += pref.get(t); });
        return { g, s };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    return scored.slice(0, limit || 8).map(x => x.g);
}

// 共享目录数据缓存：首页 loadGames 与排行榜共用同一份 main_game_data.json，避免重复请求
let _catalogPromise = null;
function getCatalog() {
    if (!_catalogPromise) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        _catalogPromise = fetch('main_game_data.json', { signal: ctrl.signal })
            .then(r => { clearTimeout(timer); return r.ok ? r.json() : []; })
            .catch(() => { clearTimeout(timer); return []; });
    }
    return _catalogPromise;
}

async function loadGames() {
    const grid = document.getElementById('gamesGrid');
    const status = document.getElementById('statusMessage');
    
    grid.innerHTML = Array.from({ length: 8 }).map(() => `
        <div class="skeleton-card">
            <div class="skeleton-icon"></div>
            <div class="skeleton-line"></div>
        </div>
    `).join('');
    status.style.display = 'none';

    try {
        // 游戏主数据走共享缓存（与排行榜复用同一次 fetch），仅作者映射表单独请求
        const [gamesJson, resAuthors] = await Promise.all([
            getCatalog(),
            window.fetchAuthors().catch(() => null)
        ]);

        gameData = Array.isArray(gamesJson) ? gamesJson : [];
        if (!gameData.length) throw new Error('empty catalog');

        if (resAuthors) {
            authorsData = resAuthors;
        }

        // 将作者 ID 转换为真实名字，便于后续搜索和展示
        gameData = gameData.map(g => {
            if (typeof g.author === 'number' || /^\d+$/.test(g.author)) {
                const authorObj = authorsData.find(a => String(a.id) === String(g.author));
                if (authorObj) {
                    return { 
                        ...g, 
                        authorId: g.author, 
                        _authorLevel: authorObj.authorlevel,
                        author: authorObj.name_zh || authorObj.name_en || 'Unknown',
                        author_en: authorObj.name_en || authorObj.name_zh || 'Unknown'
                    };
                }
            }
            return g;
        });

        // 推荐系统：加权随机排序（每次加载算一次，后续筛选/搜索/分页不重排）
        rankedGames = orderByWeight(gameData, authorsData || []);

    } catch (e) {
        grid.innerHTML = '';
        status.style.display = 'block';
        status.innerHTML = `<span class="zh-inline">数据加载失败，请刷新重试。</span><span class="en-inline">Failed to load data.</span>`;
        return;
    }
    
    renderCategories();
    renderGames();
    // 猜你喜欢：基于本地收藏（冷启动用排行榜 TOP8），不阻塞
    renderForYou();
    // 本地横排：继续玩 / 想玩清单
    renderContinue();
    renderWatchlist();
    // 本周更新轮播异步加载（不阻塞游戏列表）
    loadWeeklyCarousel().catch(() => {});
    // 冷门宝藏榜：复用排行榜 IIFE 已缓存的 analytics 数据，无新请求
    if (typeof window.renderGems === 'function') window.renderGems();
}

// ===== 游戏封面（可选字段 cover；lsfp 解不出就露 emoji，不回退旧图）=====
// 生成"<容器>: emoji 兜底 + 可选 img"，img 加载/解码失败时 onerror 隐藏自己露出 emoji。
function coverMediaHtml(g, cls) {
    const icon = escapeHtml(g.icon || '🎮');
    const cover = (typeof g.cover === 'string' && /^https?:\/\//i.test(g.cover.trim())) ? g.cover.trim() : '';
    if (!cover) return `<span class="${cls}"><span class="cover-emoji">${icon}</span></span>`;
    const isLsfp = /\.lsfp(?=[?#]|$)/i.test(cover);
    const allowFb = g.coverFallback ? ' data-cover-fallback="1"' : '';
    // lsfp：先透明占位，交给适配层解码（默认失败露 emoji，coverFallback 时允许回退旧图）；普通图：原生 onerror
    const attr = isLsfp
        ? `data-cover-lsfp="${escapeHtml(cover)}"${allowFb} src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"`
        : `src="${escapeHtml(cover)}"`;
    return `<span class="${cls}"><span class="cover-emoji">${icon}</span><img class="cover-img" ${attr} alt="" loading="lazy" onerror="this.style.display='none'"></span>`;
}
// 统一走适配层：解码成功显示；太慢/失败露 emoji；仅 coverFallback 允许回退旧图
function hydrateCovers(root) {
    if (window.LeleleLsfp && typeof window.LeleleLsfp.hydrateGameCovers === 'function') {
        window.LeleleLsfp.hydrateGameCovers(root || document);
    }
}

// 横排卡片通用 HTML（继续玩/想玩/冷门宝藏/猜你喜欢共用一套视觉）
function stripCardHtml(g, isEn, badge) {
    const name = escapeHtml(isEn ? (g.name_en || g.name_zh) : (g.name_zh || g.name_en));
    const author = escapeHtml(g.author || '');
    const tags = (g.tags && Array.isArray(g.tags[isEn ? 'en' : 'zh']) ? g.tags[isEn ? 'en' : 'zh'] : []).slice(0, 2);
    const tagHtml = tags.map(t => `<span class="for-you-tag">${escapeHtml(t)}</span>`).join('');
    return `<a class="for-you-card" href="game.html?id=${encodeURIComponent(g.id)}">
        ${badge ? `<span class="strip-badge">${escapeHtml(badge)}</span>` : ''}
        ${trialBadgeHtml(g)}${updateBetaBadgeHtml(g)}${touchBadgeHtml(g)}
        ${coverMediaHtml(g, 'cover-media')}
        <span class="for-you-name">${name}</span>
        <span class="for-you-author">${author}</span>
        <span class="for-you-tags">${tagHtml}</span>
    </a>`;
}
function renderStrip(rowId, trackId, items, limit) {
    const row = document.getElementById(rowId), track = document.getElementById(trackId);
    if (!row || !track) return;
    if (!items || !items.length) { row.hidden = true; return; }
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    track.innerHTML = items.slice(0, limit || 8).map(g => stripCardHtml(g, isEn)).join('');
    hydrateCovers(track);
    row.hidden = false;
}
// 猜你喜欢固定位：人工约定的展示承诺，到 until 自动失效（不写死、不需要改代码下线）
// 当前：Ant Games 四款，2026-12-03 起固定一周
const FORYOU_PINNED = { ids: ['46', '47', '48', '49'], until: '2026-12-10T23:59:59+08:00' };

function pinnedForYou(list) {
    const pin = FORYOU_PINNED;
    if (!pin || !Array.isArray(pin.ids) || !pin.ids.length) return [];
    if (pin.until && Date.now() > new Date(pin.until).getTime()) return [];
    const byId = new Map(list.map(g => [String(g.id), g]));
    const seen = new Set();
    const out = [];
    pin.ids.forEach(id => {
        const g = byId.get(String(id));
        if (g && !seen.has(String(g.id))) { seen.add(String(g.id)); out.push(g); }
    });
    return out;
}

window.renderForYou = function renderForYou() {
    const list = rankedGames.length ? rankedGames : gameData;
    if (!list.length) { const r = document.getElementById('forYouRow'); if (r) r.hidden = true; return; }
    let items = computeForYou(list, 8);
    // 冷启动（无收藏无想玩）：用排行榜 TOP8 兜底，无额外请求
    if (!items.length && Array.isArray(window.__leleleTopIds) && window.__leleleTopIds.length) {
        const byId = new Map(list.map(g => [String(g.id), g]));
        items = window.__leleleTopIds.map(id => byId.get(String(id))).filter(Boolean).slice(0, 8);
    }
    // 固定位置顶（含冷启动之后），其余由算法补齐，总数仍为 8
    const pinned = pinnedForYou(list);
    if (pinned.length) {
        const pinIds = new Set(pinned.map(g => String(g.id)));
        items = pinned.concat(items.filter(g => !pinIds.has(String(g.id)))).slice(0, 8);
    }
    // 触屏筛选下，推荐条只出触屏适配款
    if (touchOnly) items = items.filter(isTouchReady);
    renderStrip('forYouRow', 'forYouTrack', items, 8);
};
// 继续玩：按最近游玩顺序（新→旧）从主列表取回游戏对象
window.renderContinue = function renderContinue() {
    const recent = getRecentPlays();
    if (!recent.length) { const r = document.getElementById('continueRow'); if (r) r.hidden = true; return; }
    const byId = new Map(gameData.map(g => [String(g.id), g]));
    const items = recent.map(id => byId.get(String(id))).filter(Boolean);
    renderStrip('continueRow', 'continueTrack', items, 12);
};
// 想玩清单：按写入顺序从主列表取回游戏对象
window.renderWatchlist = function renderWatchlist() {
    const watch = getWatchlist();
    if (!watch.length) { const r = document.getElementById('watchlistRow'); if (r) r.hidden = true; return; }
    const byId = new Map(gameData.map(g => [String(g.id), g]));
    const items = watch.map(id => byId.get(String(id))).filter(Boolean);
    renderStrip('watchlistRow', 'watchlistTrack', items, 12);
};

// 冷门宝藏榜：玩得少但收藏率高（可调阈值）。mapped 来自排行榜已缓存的 analytics 结果，零新增请求。
const GEMS_CONFIG = { minPlay: 2, maxPlay: 40, minFav: 2, minRatio: 0.25, limit: 6 };
window.renderGems = function renderGems(mapped) {
    const row = document.getElementById('gemsRow'), track = document.getElementById('gemsTrack');
    if (!row || !track) return;
    const data = Array.isArray(mapped) ? mapped : (window.__leleleRankMapped || []);
    const byId = new Map(gameData.map(g => [String(g.id), g]));
    const cfg = GEMS_CONFIG;
    const gems = data.map(m => {
        const g = byId.get(String(m.id));
        const play = Number(m.play) || 0, fav = Number(m.fav) || 0;
        const ratio = play > 0 ? fav / play : 0;
        return { g, play, fav, ratio };
    }).filter(x => x.g && x.play >= cfg.minPlay && x.play <= cfg.maxPlay && x.fav >= cfg.minFav && x.ratio >= cfg.minRatio)
      .sort((a, b) => b.ratio - a.ratio || b.fav - a.fav)
      .slice(0, cfg.limit);
    if (!gems.length) { row.hidden = true; return; }
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    track.innerHTML = gems.map(x => stripCardHtml(x.g, isEn, isEn ? (Math.round(x.ratio * 100) + '% liked') : (Math.round(x.ratio * 100) + '% 收藏'))).join('');
    row.hidden = false;
};

function renderCategories() {
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    const catSet = new Set();
    
    gameData.forEach(g => {
        const cat = isEn ? g.category_en : g.category_zh;
        if (cat) catSet.add(cat);
    });

    const categoryNav = document.getElementById('categoryNav');
    const wrapper = document.getElementById('categoryNavWrapper');
    
    if (catSet.size === 0) {
        wrapper.style.display = 'none';
        return;
    }
    wrapper.style.display = 'block';

    let html = `<button class="category-btn ${currentCategory === 'all' ? 'active' : ''}" data-cat="all">
        <span class="zh-inline">全部分类</span><span class="en-inline">All Categories</span>
    </button>`;
    
    Array.from(catSet).forEach(cat => {
        html += `<button class="category-btn ${currentCategory === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
    });
    
    categoryNav.innerHTML = html;
    renderTagNav();
}

// 本周新游/更新轮播（#4）：从 game/data/<id>.json 的 updateLog 取近 7 天有更新的游戏
let _weeklyItems = null, _weeklyOffset = 0;
function normalizeDay(s) { return String(s || '').replace(/[.\/]/g, '-').slice(0, 10); }
async function loadWeeklyCarousel() {
    const wrap = document.getElementById('weeklyCarousel');
    if (!wrap || !gameData.length) return;
    if (_weeklyItems) { renderWeekly(); return; }
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    const items = [];
    // 并发上限 6，避免一次 32 个请求打爆
    const queue = gameData.slice();
    async function worker() {
        while (queue.length) {
            const g = queue.shift();
            try {
                const res = await fetch('game/data/' + encodeURIComponent(g.id) + '.json', { cache: 'no-store' });
                if (!res.ok) continue;
                const d = await res.json();
                const logs = [].concat(d.updateLog_zh || [], d.updateLog_en || []);
                const latest = logs.map(x => normalizeDay(x.date)).filter(Boolean).sort().pop();
                if (latest && new Date(latest + 'T00:00:00').getTime() >= cutoff) {
                    items.push({ ...g, updateDate: latest, updateText: (d.updateLog_zh || d.updateLog_en || [])[0]?.content || '' });
                }
            } catch (e) {}
        }
    }
    await Promise.all(Array.from({ length: 6 }, worker));
    items.sort((a, b) => String(b.updateDate).localeCompare(String(a.updateDate)));
    _weeklyItems = items;
    renderWeekly();
}
function renderWeekly() {
    const wrap = document.getElementById('weeklyCarousel');
    const track = document.getElementById('weeklyTrack');
    if (!wrap || !track) return;
    let weeklyItems = _weeklyItems || [];
    if (touchOnly) weeklyItems = weeklyItems.filter(isTouchReady);
    if (!weeklyItems.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    const perPage = 4;
    const start = ((_weeklyOffset % weeklyItems.length) + weeklyItems.length) % weeklyItems.length;
    const shown = Array.from({ length: Math.min(perPage, weeklyItems.length) }, (_, i) => weeklyItems[(start + i) % weeklyItems.length]);
    track.innerHTML = shown.map(g => {
        const name = isEn ? (g.name_en || g.name_zh) : (g.name_zh || g.name_en);
        return `<a class="weekly-card" href="game.html?id=${encodeURIComponent(g.id)}${isEn ? '&lang=en' : ''}">
            <span class="weekly-icon">${g.icon || '🎮'}</span>
            <span class="weekly-name">${escapeHtml(name)}</span>
            <span class="weekly-date">${escapeHtml(g.updateDate)}</span>
        </a>`;
    }).join('');
}
function bindWeeklyNav() {
    const p = document.getElementById('weeklyPrev'), n = document.getElementById('weeklyNext');
    if (p) p.addEventListener('click', () => { _weeklyOffset -= 4; renderWeekly(); });
    if (n) n.addEventListener('click', () => { _weeklyOffset += 4; renderWeekly(); });
}

// 标签多选筛选（#5）
let selectedTags = [];
// F4 触屏可玩筛选：仅保留主表/详情记录声明 mobileReady === true 的游戏
let touchOnly = false;
function isTouchReady(g) { return !!(g && g.mobileReady === true); }
// 触屏筛选空态文案：与普通分类空态区分，避免玩家以为站点出错
function touchEmptyMsg(isEn) {
    return isEn
        ? 'No touch-ready games here yet. Check other games for now 👇'
        : '暂无已适配触屏的游戏，先看看其他玩法吧 👇';
}
function renderTagNav() {
    const wrap = document.getElementById('tagNavWrapper');
    const nav = document.getElementById('tagNav');
    if (!wrap || !nav) return;
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    const tagMap = new Map();
    gameData.forEach(g => {
        const arr = (g.tags && Array.isArray(g.tags[isEn ? 'en' : 'zh'])) ? g.tags[isEn ? 'en' : 'zh'] : [];
        arr.forEach(t => { const c = window.leleleTagConcept(t); tagMap.set(c.key, c); });
    });
    if (!tagMap.size) { wrap.hidden = true; return; }
    wrap.hidden = false;
    let html = '';
    if (selectedTags.length) html += `<button type="button" class="tag-chip clear" data-tag="__clear__">${isEn ? '✕ Clear tags' : '✕ 清除标签'}</button>`;
    Array.from(tagMap.values()).forEach(concept => {
        const label = window.leleleTagLabel(concept, isEn);
        const active = selectedTags.includes(concept.key);
        html += `<button type="button" class="tag-chip${active ? ' active' : ''}" data-tag="${escapeHtml(concept.key)}">#${escapeHtml(label)}</button>`;
    });
    nav.innerHTML = html;
    nav.querySelectorAll('[data-tag]').forEach(btn => btn.addEventListener('click', () => {
        const tag = btn.getAttribute('data-tag');
        if (tag === '__clear__') selectedTags = [];
        else {
            const i = selectedTags.indexOf(tag);
            if (i >= 0) selectedTags.splice(i, 1); else selectedTags.push(tag);
        }
        searchPage = 1;
        renderTagNav();
        renderGames();
    }));
}

window.renderGames = function() {
    const grid = document.getElementById('gamesGrid');
    const status = document.getElementById('statusMessage');
    const scopeBar = document.getElementById('searchScopeBar');
    const pagination = document.getElementById('searchPagination');
    if (!grid) return;
    grid.innerHTML = '';
    if (scopeBar) scopeBar.style.display = 'none';
    if (pagination) pagination.style.display = 'none';

    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    const isSearch = searchKeyword.trim() !== '';
    let filtered = [];
    // 推荐系统：所有筛选/搜索都在已排好序的 rankedGames 上做，不再重新洗牌
    const sourceList = (rankedGames && rankedGames.length) ? rankedGames : gameData;

    if (isSearch) {
        if (searchScope === 'author') {
            let authorResults = window.leleleSearchAuthors(searchKeyword, authorsData, gameData);
            // 触屏筛选下：只保留名下至少有一款触屏适配作品的作者
            if (touchOnly) {
                authorResults = authorResults.filter(a => Array.isArray(a.games) && a.games.some(isTouchReady));
            }
            status.style.display = 'none';
            if (authorResults.length === 0) {
                status.style.display = 'block';
                status.innerHTML = touchOnly
                    ? `<span class="zh-inline">${touchEmptyMsg(false)}</span><span class="en-inline">${touchEmptyMsg(true)}</span>`
                    : `<span class="zh-inline">没有找到匹配的作者</span><span class="en-inline">No matching authors found</span>`;
                return;
            }
            if (scopeBar) renderSearchScopeBar(authorResults.length, true);
            authorResults.forEach(a => renderAuthorCard(a, isEn));
            return;
        }

        filtered = window.leleleSearch(searchKeyword, sourceList, isEn, searchScope);
        if (touchOnly) filtered = filtered.filter(isTouchReady);

        if (filtered.length === 0) {
            status.style.display = 'block';
            status.innerHTML = touchOnly
                ? `<span class="zh-inline">${touchEmptyMsg(false)}</span><span class="en-inline">${touchEmptyMsg(true)}</span>`
                : `<span class="zh-inline">没有找到匹配的游戏，看看下面的热门推荐 👇</span><span class="en-inline">No match found — check these popular games 👇</span>`;
            // M6：空结果兜底，用按热度排好的榜单前 6 款推荐，不让页面变成死胡同
            let recList = (rankedGames.length ? rankedGames : gameData).slice(0, 6);
            if (touchOnly) {
                const touchRec = recList.filter(isTouchReady);
                if (touchRec.length) recList = touchRec; // 触屏兜底若无适配款，再退回全量推荐
            }
            recList.forEach(item => renderGameCard(item, isEn, true));
            return;
        }

        const pageSize = 25;
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        if (searchPage > totalPages) searchPage = totalPages;
        if (searchPage < 1) searchPage = 1;
        const pageItems = filtered.slice((searchPage - 1) * pageSize, searchPage * pageSize);

        status.style.display = 'none';
        if (scopeBar) renderSearchScopeBar(filtered.length, false);
        if (pagination) renderSearchPagination(totalPages);
        pageItems.forEach(item => renderGameCard(item, isEn, true));
        return;
    }

    filtered = sourceList.filter(g => {
        const matchType = (currentType === 'all') || (g.type === currentType);
        const cat = isEn ? g.category_en : g.category_zh;
        const matchCat = (currentCategory === 'all') || (cat === currentCategory);
        const gTags = (g.tags && Array.isArray(g.tags[isEn ? 'en' : 'zh'])) ? g.tags[isEn ? 'en' : 'zh'] : [];
        const gTagKeys = gTags.map(t => window.leleleTagConcept(t).key);
        const matchTags = !selectedTags.length || selectedTags.every(k => gTagKeys.includes(k));
        const matchTouch = !touchOnly || isTouchReady(g);
        return matchType && matchCat && matchTags && matchTouch;
    });

    if (filtered.length === 0) {
        status.style.display = 'block';
        if (touchOnly) {
            status.innerHTML = `<span class="zh-inline">${touchEmptyMsg(false)}</span><span class="en-inline">${touchEmptyMsg(true)}</span>`;
        } else {
            status.innerHTML = `<span class="zh-inline">该分类下暂无游戏，敬请期待 ✨</span><span class="en-inline">No games in this category yet ✨</span>`;
        }
        return;
    }

    status.style.display = 'none';
    filtered.forEach(item => renderGameCard(item, isEn, false));
};

// 站点是纯静态托管，没有后端会来更新 trial.status。旧实现只认这个死字段，
// 导致到期后角标永远摘不掉（Ant Games 五款超期 4~6 天仍显示「公测中」）。
// 现在改用 until 自己算截止时间；改系统时间最多让角标早停几小时，不涉及任何权限。
function trialUntilTs(until) {
    if (!until) return null;
    var u = new Date(String(until) + 'T23:59:59');
    return isNaN(u.getTime()) ? null : u.getTime();
}

// trial 是否仍在有效期内。status 不是 trial 一律 false；没有 until 时按 status 走。
function trialAlive(t) {
    if (!t || t.status !== 'trial') return false;
    var end = trialUntilTs(t.until);
    return end === null ? true : Date.now() <= end;
}

// 剩余天数：从 until 算，取代静态 JSON 里根本不存在的 trial.daysLeft
function trialDaysLeft(t) {
    var end = t && trialUntilTs(t.until);
    if (end === null) return null;
    return Math.max(0, Math.ceil((end - Date.now()) / 86400000));
}

// 试用期角标
function trialBadgeHtml(g) {
    var t = g && g.trial;
    if (!t || (t.status !== 'trial' && t.status !== 'expired')) {
        // 主表为瘦身只带 beta:1 开关 + beta_until 截止日（完整 trial 在 game/data/<id>.json）
        if (g && g.beta) {
            var bend = trialUntilTs(g.beta_until);
            if (bend !== null && Date.now() > bend) return '';   // 已过期：不再显示角标
            var en0 = document.documentElement.getAttribute('data-lang') === 'en';
            return `<span class="trial-badge" title="${en0 ? 'In trial period' : '试用阶段，规则与功能可能调整'}">🧪 ${en0 ? 'Closed beta' : '公测中'}</span>`;
        }
        return '';
    }
    var isEn = document.documentElement.getAttribute('data-lang') === 'en';
    // 已到期：按普通游戏处理，不挂任何角标
    if (!trialAlive(t)) return '';
    var d = trialDaysLeft(t);
    var label = (d !== null && d > 0)
        ? (isEn ? 'Closed beta · ' + d + 'd left' : '公测中 · 还剩 ' + d + ' 天')
        : (isEn ? 'Closed beta' : '公测中');
    return `<span class="trial-badge" title="${isEn ? 'In trial period' : '试用阶段，规则与功能可能调整'}">🧪 ${label}</span>`;
}

// 更新公测角标：本体更新后 3 天内显示（守则 1.11）。只是提示，不禁任何功能
function updateBetaBadgeHtml(g) {
    if (!g || !g.upd) return '';
    // 发布公测期内：只挂公测角标，不再挂更新测试角标（守则 1.11）
    if (g.trial && trialAlive(g.trial)) return '';
    if (g.beta) {
        var bend = trialUntilTs(g.beta_until);
        if (bend === null || Date.now() <= bend) return '';
    }
    var p = String(g.upd).split('-');
    if (p.length !== 3) return '';
    var d0 = new Date(+p[0], +p[1] - 1, +p[2]);
    if (isNaN(d0.getTime())) return '';
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((today - d0) / 86400000);
    if (!(diff >= 0 && diff < 3)) return '';
    var en = document.documentElement.getAttribute('data-lang') === 'en';
    return `<span class="trial-badge update-beta" title="${en ? 'Updated within the last 3 days; old saves may not carry over' : '3 天内刚更新，旧存档可能不兼容'}">🆕 ${en ? 'Update in testing' : '更新测试中'}</span>`;
}

// 触屏可玩角标：仅在数据明确声明 mobileReady 时显示（不凭猜测置 true）
function touchBadgeHtml(g) {
    if (!isTouchReady(g)) return '';
    var en = document.documentElement.getAttribute('data-lang') === 'en';
    return `<span class="trial-badge touch-badge" title="${en ? 'Optimized for touch devices' : '已针对触屏设备适配'}">📱 ${en ? 'Touch-ready' : '触屏可玩'}</span>`;
}

function renderGameCard(item, isEn, showAuthor) {
    const grid = document.getElementById('gamesGrid');
    const g = item.game || item;
    const finalHtmlName = item.matchHtml || escapeHtml(isEn ? (g.name_en || g.name_zh || g.name) : (g.name_zh || g.name_en || g.name));
    let authorHtml = '';
    if (showAuthor && g.author) {
        authorHtml = `<div class="game-author">${escapeHtml(g.author)}</div>`;
    }
    // 分类 emoji 兜底（#32）
    const CAT_EMOJI = { '射击': '🔫', 'Shooter': '🔫', '益智': '🧩', 'Puzzle': '🧩', '冒险': '🗺️', 'Adventure': '🗺️', '动作': '⚔️', 'Action': '⚔️', '模拟经营': '🏗️', 'Simulation': '🏗️', '休闲': '🎯', 'Casual': '🎯', '策略': '♟️', 'Strategy': '♟️', '休闲 / 跑酷': '🏃', 'Casual / Parkour': '🏃' };
    const fallbackIcon = CAT_EMOJI[g.category_zh] || CAT_EMOJI[g.category_en] || '🎮';
    const card = document.createElement('div');
    card.className = 'game-card';
    card.setAttribute('tabindex', '0');
    const marked = isWatchlisted(g.id);
    // 分类 emoji 兜底放进临时字段，供 coverMediaHtml 无封面时使用
    const iconG = Object.assign({}, g, { icon: g.icon || fallbackIcon });
    // 真实 <a href>：不执行 JS 的爬虫沿它走到 /zh/g、/en/g 的静态快照页；
    // 人类点击时由 card.onclick 的 preventDefault 拦下，仍然打开预览弹窗。
    const langIsEn = document.documentElement.getAttribute('data-lang') === 'en';
    const langPrefix = langIsEn ? '/en/g/' : '/zh/g/';
    card.innerHTML = `
        <a class="card-static-link" href="${langPrefix}${encodeURIComponent(g.id)}.html" tabindex="-1" aria-hidden="true"></a>
        <button type="button" class="card-watch${marked ? ' marked' : ''}" data-watch-id="${escapeHtml(g.id)}" aria-label="${marked ? '移出想玩清单' : '加入想玩清单'}" title="${marked ? '移出想玩清单' : '加入想玩清单'}">${marked ? '🔖' : '📌'}</button>
        <a class="card-discuss" href="game.html?id=${encodeURIComponent(g.id)}&to=forum" aria-label="去讨论这款游戏" title="去讨论这款游戏">💬</a>
        <a class="card-play" href="/play.html?id=${encodeURIComponent(g.id)}&lang=${langIsEn ? 'en' : 'zh'}" aria-label="直接开始游戏" title="直接开始游戏">▶</a>
        ${coverMediaHtml(iconG, 'game-icon game-icon-cover')}
        ${trialBadgeHtml(g)}${updateBetaBadgeHtml(g)}${touchBadgeHtml(g)}
        <div class="game-name">${finalHtmlName}</div>
        ${authorHtml}
    `;
    // 💬 直接进这款游戏的讨论区：不要触发卡片本身的预览弹窗
    const discussEntry = card.querySelector('.card-discuss');
    if (discussEntry) {
        discussEntry.addEventListener('click', (e) => { e.stopPropagation(); });
        discussEntry.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    // ▶ 直接开始：绕过详情页一步进游戏容器；同样不能触发卡片的预览弹窗
    const playEntry = card.querySelector('.card-play');
    if (playEntry) {
        playEntry.addEventListener('click', (e) => { e.stopPropagation(); });
        playEntry.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
    }
    const watchBtn = card.querySelector('.card-watch');
    watchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const now = toggleWatchlist(g.id);
        watchBtn.classList.toggle('marked', now);
        watchBtn.textContent = now ? '🔖' : '📌';
        if (window.toast) window.toast(now ? '已加入想玩清单' : '已移出想玩清单');
        // 同步想玩横排与猜你喜欢（想玩偏好会影响推荐）
        if (typeof window.renderWatchlist === 'function') window.renderWatchlist();
        if (typeof window.renderForYou === 'function') window.renderForYou();
    });
    card.onclick = (e) => { e.preventDefault(); showPreview(g); };
    card.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPreview(g); }
    };
    grid.appendChild(card);
    hydrateCovers(card);
}

function renderAuthorCard(authorResult, isEn) {
    const grid = document.getElementById('gamesGrid');
    const a = authorResult.author;
    const name = authorResult.matchHtml || escapeHtml(isEn ? (a.name_en || a.name_zh) : (a.name_zh || a.name_en));
    const count = authorResult.games.length;
    const avatar = a.avatar ? `<img class="author-avatar lazy-img" src="${escapeHtml(a.avatar)}" alt="" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div class="author-avatar author-avatar-fallback" style="display:none">🧑‍💻</div>` : '<div class="author-avatar author-avatar-fallback">🧑‍💻</div>';
    const card = document.createElement('div');
    card.className = 'author-card';
    card.setAttribute('tabindex', '0');
    card.innerHTML = `
        ${avatar}
        <div class="author-meta">
            <div class="author-name">${name}</div>
            <div class="author-count">${count} ${isEn ? 'games' : '个作品'}</div>
        </div>
    `;
    const go = () => { window.location.href = `author.html?id=${encodeURIComponent(a.id)}`; };
    card.onclick = go;
    card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    grid.appendChild(card);
}

function renderSearchScopeBar(total, isAuthorView) {
    const bar = document.getElementById('searchScopeBar');
    if (!bar) return;
    bar.style.display = 'flex';
    const countEl = bar.querySelector('.scope-count');
    if (countEl) countEl.textContent = `(${total})`;
}

function renderSearchPagination(totalPages) {
    const p = document.getElementById('searchPagination');
    if (!p) return;
    if (totalPages <= 1) { p.style.display = 'none'; return; }
    p.style.display = 'flex';
    let html = `<button class="page-btn" data-page="${searchPage - 1}" ${searchPage <= 1 ? 'disabled' : ''} aria-label="上一页">‹</button>`;
    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || Math.abs(i - searchPage) <= 1) {
            html += `<button class="page-btn ${i === searchPage ? 'active' : ''}" data-page="${i}">${i}</button>`;
        } else if (Math.abs(i - searchPage) === 2) {
            html += `<span class="page-ellipsis">…</span>`;
        }
    }
    html += `<button class="page-btn" data-page="${searchPage + 1}" ${searchPage >= totalPages ? 'disabled' : ''} aria-label="下一页">›</button>`;
    p.innerHTML = html;
}

const renderGames = window.renderGames;

const searchInput = document.getElementById('searchInput');
const searchClearBtn = document.getElementById('searchClearBtn');

const SEARCH_HISTORY_KEY = 'lelele_search_history';
function getSearchHistory() { try { const v = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function pushSearchHistory(kw) {
    const k = String(kw || '').trim();
    if (!k) return;
    const list = getSearchHistory().filter(x => x !== k);
    list.unshift(k);
    try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) {}
}
function renderSearchHistory() {
    const box = document.getElementById('searchHistory');
    if (!box) return;
    const list = getSearchHistory();
    if (!list.length || document.activeElement !== searchInput) { box.hidden = true; return; }
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    box.innerHTML = `<div class="search-history-head"><span>${isEn ? 'Recent searches' : '搜索历史'}</span><button type="button" id="clearSearchHistory">${isEn ? 'Clear' : '清空'}</button></div>` +
        list.map(k => `<button type="button" class="search-history-item" data-kw="${escapeHtml(k)}">🔍 ${escapeHtml(k)}</button>`).join('');
    box.hidden = false;
    box.querySelectorAll('[data-kw]').forEach(b => b.addEventListener('mousedown', e => {
        e.preventDefault(); searchInput.value = b.getAttribute('data-kw'); searchKeyword = searchInput.value; searchPage = 1; box.hidden = true; renderGames();
    }));
    const clr = document.getElementById('clearSearchHistory');
    if (clr) clr.addEventListener('mousedown', e => { e.preventDefault(); try { localStorage.removeItem(SEARCH_HISTORY_KEY); } catch (err) {} box.hidden = true; });
}
searchInput.addEventListener('focus', renderSearchHistory);
searchInput.addEventListener('blur', () => { const box = document.getElementById('searchHistory'); if (box) setTimeout(() => { box.hidden = true; }, 150); });
searchInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (val.trim().length > 0) {
        searchClearBtn.classList.add('show');
    } else {
        searchClearBtn.classList.remove('show');
    }

    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchKeyword = val;
        searchPage = 1;
        renderGames();
        if (val.trim()) pushSearchHistory(val.trim());
    }, 200);
});

// 外部入口（灵动岛搜索等）可调用：把关键词灌进搜索框并立即筛选，不刷新页面
window.__leleleSetSearch = function (q) {
    const val = String(q == null ? '' : q);
    searchInput.value = val;
    searchKeyword = val;
    searchPage = 1;
    if (val.trim()) { searchClearBtn.classList.add('show'); pushSearchHistory(val.trim()); }
    else { searchClearBtn.classList.remove('show'); }
    renderGames();
    // 让地址栏跟关键词保持一致：刷新/复制链接都能复现同一次搜索
    try {
        const u = new URL(location.href);
        if (val.trim()) u.searchParams.set('q', val); else u.searchParams.delete('q');
        history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) {}
};

// /index.html?q=关键词 —— 从别的页面搜索跳过来时回填关键词并直接出结果
(function applyUrlQuery() {
    let q = '';
    try { q = new URLSearchParams(location.search).get('q') || ''; } catch (e) { return; }
    if (!q.trim()) return;
    window.__leleleSetSearch(q);
    // 游戏数据可能稍后才就绪，下一帧再补一次
    requestAnimationFrame(function () { window.__leleleSetSearch(q); });
})();

// 拼音库按需下载完成后：用户还在同一个关键词上就重跑一次，这次带上拼音匹配
window.leleleOnPinyinReady = function () {
    if (searchKeyword.trim()) { searchPage = 1; renderGames(); }
};

searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchKeyword = '';
    searchPage = 1;
    searchClearBtn.classList.remove('show');
    renderGames();
});

document.getElementById('typeNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.type-btn');
    if (!btn || btn.classList.contains('touch-toggle')) return;
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentType = btn.dataset.type;
    renderGames();
});

// F4：触屏可玩筛选开关（与类型导航互不复用，避免改写 currentType）
const touchFilterBtn = document.getElementById('touchFilterBtn');
if (touchFilterBtn) {
    touchFilterBtn.addEventListener('click', () => {
        touchOnly = !touchOnly;
        touchFilterBtn.classList.toggle('active', touchOnly);
        touchFilterBtn.setAttribute('aria-pressed', String(touchOnly));
        searchPage = 1;
        renderGames();
    });
}

document.getElementById('categoryNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.category-btn');
    if (!btn) return;
    document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.cat;
    renderGames();
});

// 搜索范围切换（全部 / 游戏 / 作者）
const searchScopeBar = document.getElementById('searchScopeBar');
if (searchScopeBar) {
    searchScopeBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.scope-btn');
        if (!btn) return;
        searchScopeBar.querySelectorAll('.scope-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        searchScope = btn.dataset.scope;
        searchPage = 1;
        renderGames();
    });
}

// 搜索分页
const searchPaginationEl = document.getElementById('searchPagination');
if (searchPaginationEl) {
    searchPaginationEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.page-btn');
        if (!btn || btn.disabled) return;
        const p = parseInt(btn.dataset.page, 10);
        if (!isNaN(p)) { searchPage = p; renderGames(); }
    });
}

// 搜索框占位符跟随语言（原先硬编码中文，切英文后仍是中文）
function updateSearchPlaceholder() {
    const el = document.getElementById('searchInput');
    if (!el) return;
    el.placeholder = document.documentElement.getAttribute('data-lang') === 'en'
        ? 'Search by name / category / author / pinyin…'
        : '搜索游戏名 / 分类 / 作者 / 拼音...';
}
updateSearchPlaceholder();

window.addEventListener('langChanged', () => {
    updateSearchPlaceholder();
    renderCategories();
    renderGames();
    // 各横排推荐条/周更轮播的卡片文案需随语言刷新
    if (typeof window.renderForYou === 'function') window.renderForYou();
    if (typeof window.renderContinue === 'function') window.renderContinue();
    if (typeof window.renderWatchlist === 'function') window.renderWatchlist();
    if (typeof renderWeekly === 'function') renderWeekly();
});

// ==================== 游戏快捷预览与收藏 ====================
let currentPreviewGame = null;

function showPreview(game) {
    currentPreviewGame = game;
    const isEn = document.documentElement.getAttribute('data-lang') === 'en';
    
    const gameName = isEn ? (game.name_en || game.name_zh || game.name) : (game.name_zh || game.name_en || game.name);
    const gameCat = isEn ? (game.category_en || game.category_zh || game.category) : (game.category_zh || game.category_en || game.category);
    const gameAge = isEn ? (game.ageRating_en || game.ageRating_zh || game.ageRating) : (game.ageRating_zh || game.ageRating_en || game.ageRating);
    
    document.getElementById('prevIcon').textContent = game.icon || '🎮';
    document.getElementById('prevName').textContent = gameName;
    
    let tagsHtml = '';
    if (gameCat) tagsHtml += `<span class="preview-tag">${escapeHtml(gameCat)}</span>`;
    if (gameAge) tagsHtml += `<span class="preview-tag age">${escapeHtml(gameAge)}</span>`;
    document.getElementById('prevTags').innerHTML = tagsHtml;

    // 主表为了瘦身不再存 ageRating（只存详情文件）。预览打开后按需拉一次详情补年龄标签，
    // 拉回来的结果按 id 记忆，重复打开预览不再请求。
    if (!gameAge) {
        const previewId = game.id;
        const cacheKey = 'lgDetail-' + previewId;
        const paintAge = (detail) => {
            if (!detail || !currentPreviewGame || currentPreviewGame.id !== previewId) return;
            const zh = document.documentElement.getAttribute('data-lang') !== 'en';
            const age = zh ? (detail.ageRating_zh || detail.ageRating_en) : (detail.ageRating_en || detail.ageRating_zh);
            if (!age) return;
            const prevTags = document.getElementById('prevTags');
            if (!prevTags || prevTags.querySelector('.preview-tag.age')) return;
            const span = document.createElement('span');
            span.className = 'preview-tag age';
            span.textContent = age;
            prevTags.appendChild(span);
        };
        try {
            const cached = sessionStorage.getItem(cacheKey);
            if (cached) { paintAge(JSON.parse(cached)); }
            else {
                fetch(`/game/data/${previewId}.json`, { cache: 'no-cache' })
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        if (!d) return;
                        try { sessionStorage.setItem(cacheKey, JSON.stringify({ ageRating_zh: d.ageRating_zh, ageRating_en: d.ageRating_en })); } catch (_) {}
                        paintAge(d);
                    })
                    .catch(() => {});
            }
        } catch (_) {}
    }
    
    document.getElementById('btnDetail').onclick = () => {
        const langSuffix = isEn ? '&lang=en' : '';
        window.location.href = `game.html?id=${game.id}${langSuffix}`;
    };
    
    document.getElementById('btnPlay').onclick = () => {
        if (window.leleleTrack) {
            window.leleleTrack('play-game_' + game.id);
        }
        // 统一走独立播放器 play.html（与详情页「开始游戏」一致），不再 window.open 直链
        window.location.href = `play.html?id=${game.id}${isEn ? '&lang=en' : '&lang=zh'}`;
    };
    
    updateFavUI(game.id);
    openModal('gamePreview');
}

function updateFavUI(gameId) {
    const favs = getFavorites();
    const isFav = favs.includes(String(gameId));
    const btn = document.getElementById('btnFav');
    
    if (isFav) {
        btn.innerHTML = '<span class="zh-inline">🌟 已收藏</span><span class="en-inline">🌟 Favorited</span>';
        btn.classList.add('fav-active');
    } else {
        btn.innerHTML = '<span class="zh-inline">⭐ 收藏</span><span class="en-inline">⭐ Favorite</span>';
        btn.classList.remove('fav-active');
    }
}

window.toggleFavFromPreview = function() {
    if (!currentPreviewGame) return;
    
    const gameId = String(currentPreviewGame.id);
    let favs = getFavorites();
    
    const wasFav = favs.includes(gameId);
    if (wasFav) {
        favs = favs.filter(id => id !== gameId);
    } else {
        favs.push(gameId);
    }
    
    saveFavorites(favs);
    updateFavUI(gameId);
    if (typeof window.trackFavorite === 'function') window.trackFavorite(gameId, wasFav ? 'unfav' : 'fav');
};

// 排行榜卡片/弹窗的收藏按钮：按 id 切换，并就地更新所有同 id 按钮（独立于预览弹窗状态）
window.toggleRankFav = function(gameId) {
    const id = String(gameId == null ? '' : gameId);
    if (!id) return;
    let favs = getFavorites();
    const wasFav = favs.includes(id);
    favs = wasFav ? favs.filter(f => f !== id) : favs.concat([id]);
    saveFavorites(favs);
    // 同步预览弹窗按钮（若正打开同一游戏）
    if (currentPreviewGame && String(currentPreviewGame.id) === id) updateFavUI(id);
    // 就地更新排行榜里所有该 id 的收藏按钮
    document.querySelectorAll('[data-rank-fav="' + id + '"]').forEach(btn => {
        const nowFav = favs.includes(id);
        btn.classList.toggle('is-fav', nowFav);
        btn.setAttribute('aria-pressed', nowFav ? 'true' : 'false');
        btn.innerHTML = nowFav
            ? '<span class="zh-inline">🌟 已收藏</span><span class="en-inline">🌟 Favorited</span>'
            : '<span class="zh-inline">⭐ 收藏</span><span class="en-inline">⭐ Favorite</span>';
    });
    if (typeof window.trackFavorite === 'function') window.trackFavorite(id, wasFav ? 'unfav' : 'fav');
};

// ==================== 投稿流程逻辑 ====================
function initSubmitFlow() {
    document.getElementById('openSubmitGuide').onclick = async () => {
        if (window.supabaseClient) {
            const { data: { session } } = await window.supabaseClient.auth.getSession();
            if (!session) {
                alert('发布游戏需要先注册成为开发者哦～\nPublishing games requires an account. Redirecting to login...');
                window.location.href = 'login.html';
                return;
            }
        } else {
            alert('无法连接到服务器，请稍后重试。\nCannot connect to server, please try again later.');
            return;
        }

        document.getElementById('chkGuide').checked = false;
        document.getElementById('chkGuideEn').checked = false;
        document.getElementById('btnToStep2').disabled = true;
        openModal('stepGuide');
    };
    
    document.getElementById('chkGuide').onchange = document.getElementById('chkGuideEn').onchange = (e) => {
        document.getElementById('btnToStep2').disabled = !e.target.checked;
    };
    
    document.getElementById('btnToStep2').onclick = () => {
        closeModal('stepGuide');
        document.getElementById('chkAuth').checked = false;
        document.getElementById('chkAuthEn').checked = false;
        document.getElementById('btnToTally').disabled = true;
        openModal('stepAuth');
    };

    document.getElementById('chkAuth').onchange = document.getElementById('chkAuthEn').onchange = (e) => {
        document.getElementById('btnToTally').disabled = !e.target.checked;
    };
    
    document.getElementById('btnToTally').onclick = () => {
        if (document.getElementById('btnToTally').disabled) return;
        
        const isEn = document.documentElement.getAttribute('data-lang') === 'en';
        const baseUrl = isEn ? 'https://tally.so/embed/xVx8XG' : 'https://tally.so/embed/7XlY69';
        const finalUrl = `${baseUrl}?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1`;
        
        // 4.0.14：直接把表单页赋给 iframe.src（原来只有 data-tally-src，
        // 且仅靠 Tally.loadEmbeds() 赋值，境外脚本挂起时弹窗永远纯白）
        const container = document.getElementById('tallyContainer');
        if (typeof window.mountTallyIframe === 'function') {
            window.mountTallyIframe(container, finalUrl, {
                title: isEn ? 'Lelele Game · Game Submission Form' : '了了了游 · 投稿表单',
                height: 1120
            });
        } else {
            container.innerHTML = `<iframe src="${finalUrl}" loading="eager" width="100%" height="1120" frameborder="0" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
        }
        closeModal('stepAuth');
        openModal('stepTally');
    };
}

// 仅校验 origin 不够：另一个标签页可以拿到本站 window 引用并伪造消息。
// 必须确认消息来自本页实际嵌入的 Tally iframe。
function isOurTallyEmbedSource(source) {
    if (!source) return false;
    var frames = document.querySelectorAll('iframe[src*="tally.so/embed/"]');
    for (var i = 0; i < frames.length; i++) {
        if (frames[i].contentWindow === source) return true;
    }
    return false;
}

window.addEventListener("message", function(event) {
    var origin = event.origin || '';
    var host = '';
    try { host = new URL(origin).hostname.toLowerCase(); } catch (e) { return; }
    // 精确域：tally.so 或其子域；tally.so.evil.com 之类不算命中
    if (host !== 'tally.so' && host.slice(-9) !== '.tally.so') return;
    if (!isOurTallyEmbedSource(event.source)) return;
    var d = event.data;
    if (d && (d === 'tally-form-submitted' || (typeof d === 'object' && d.type === 'tally-form-submitted'))) {
        document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
        alert('提交成功！我们将尽快审核.\nSubmitted successfully! We will review it soon.');
        window.location.href = window.location.pathname + "?submitted=1";
    }
});

// ==================== 排行榜逻辑 ====================
(function() {
    const rankLang = {
        zh: { title: '游戏排名', subtitle: '近 30 天 · 月度热度榜', more: '查看更多', modalTitle: '前 25 名排行 · 近 30 天', noData: '暂无数据', played: '次', favUnit: '收藏', points: '排行点', view: '查看详情', tabTotal: '总榜', tabFav: '收藏榜', tabPlay: '游玩榜' },
        en: { title: 'Top Games', subtitle: 'Last 30 days · monthly ranking', more: 'View More', modalTitle: 'Top 25 · last 30 days', noData: 'No data available', played: 'plays', favUnit: 'favorites', points: 'rank points', view: 'Details', tabTotal: 'Overall', tabFav: 'Favorites', tabPlay: 'Plays' }
    };
    const ANALYTICS_API = 'https://analytics.leleleling.site/api/breakdown?site=1&cmp=1&limit=1000&dim=path,referrer,event,country,device&range=30d';
    let catalogCache = []; 

    function getCurrentLang() { return document.documentElement.getAttribute('data-lang') || 'zh'; }
    function t(key) { const lang = getCurrentLang(); return (rankLang[lang] && rankLang[lang][key]) || rankLang.zh[key]; }
    function normalizeName(value) {
        if (!value) return '';
        return String(value).replace(/^play-game[_\s-]*/i, '').replace(/[_-]+/g, ' ').trim().toLowerCase();
    }

    async function fetchCatalog() { return getCatalog(); }

    function getGameDetailUrl(id) {
        const lang = getCurrentLang();
        return `game.html?id=${encodeURIComponent(id)}&lang=${lang}`;
    }

    function renderEmpty() {
        const top3 = document.getElementById('top3RankContainer');
        if (top3) top3.innerHTML = `<div class="rank-empty">${t('noData')}</div>`;
    }

    // 排行榜卡片的收藏按钮（复用 getFavorites，data-rank-fav 供 toggleRankFav 就地刷新）
    function rankFavBtn(item) {
        if (!item.id) return '';
        const favs = getFavorites();
        const isFav = favs.includes(String(item.id));
        const id = String(item.id);
        return `<button type="button" class="rank-fav-btn${isFav ? ' is-fav' : ''}" data-rank-fav="${id}" aria-pressed="${isFav ? 'true' : 'false'}" aria-label="${escapeHtml(item.name || '')} - ${t('favUnit')}" title="${t('favUnit')}" onclick="event.stopPropagation(); window.toggleRankFav('${id}');"><span class="zh-inline">${isFav ? '🌟 已收藏' : '⭐ 收藏'}</span><span class="en-inline">${isFav ? '🌟 Favorited' : '⭐ Favorite'}</span></button>`;
    }
    // 可点击作者名（跳作者主页）
    function rankAuthor(item) {
        if (!item.authorName) return '';
        const label = '<span class="zh-inline">作者：</span><span class="en-inline">By </span>' + escapeHtml(item.authorName);
        // 外部原作者（字符串名）无作者主页：显示纯文本，不给死链
        if (!item.authorUrl) return `<span class="rank-author rank-author-plain">${label}</span>`;
        return `<a class="rank-author" href="${item.authorUrl}" onclick="event.stopPropagation();">${label}</a>`;
    }

    function renderTop3(items) {
        const container = document.getElementById('top3RankContainer');
        if (!container) return;
        if (!items || !items.length) { renderEmpty(); return; }

        const top3 = items.slice(0, 3);
        const medals = ['🥇', '🥈', '🥉'];
        
        container.innerHTML = top3.map((item, index) => {
            const medal = medals[index] || '🏅';
            const rankLevel = index + 1;
            const detailUrl = item.url || '#';
            const name = item.name || 'Unknown';
            return `
                <div class="rank-card rank-${rankLevel}" role="link" tabindex="0" onclick="window.location.href='${detailUrl}'" onkeydown="if(event.key==='Enter'){window.location.href='${detailUrl}'}">
                    <div class="rank-card-header"><div class="rank-medal">${medal}</div><div class="rank-tag">No.${rankLevel}</div></div>
                    <div class="rank-main"><div class="rank-icon">${item.icon || '🎮'}</div><div class="rank-name">${escapeHtml(name)}</div></div>
                    <div class="rank-author-row">${rankAuthor(item)}</div>
                    <div class="rank-meta"><div class="rank-count">${Number(item.count).toLocaleString()} <small>${t('points')}</small></div><div class="rank-actions">${rankFavBtn(item)}<a href="${detailUrl}" class="rank-link" onclick="event.stopPropagation();">${t('view')}</a></div></div>
                </div>
            `;
        }).join('');
    }

    function renderModal(items, unitKey) {
        const list = document.getElementById('rankModalList');
        if (!list) return;
        const unit = unitKey ? t(unitKey) : t('played');
        const top25 = items.slice(0, 25);
        list.innerHTML = top25.map((item, index) => {
            const detailUrl = item.url || '#';
            return `
                <li class="rank-modal-row">
                    <div class="rank-modal-index">${index + 1}</div>
                    <div class="rank-modal-game">
                        <div class="rank-modal-name">${escapeHtml(item.name || 'Unknown')}</div>
                        <div class="rank-modal-author">${rankAuthor(item)}</div>
                    </div>
                    <div class="rank-modal-count">${Number(item.count).toLocaleString()} <small>${unit}</small></div>
                    <div class="rank-modal-actions">${rankFavBtn(item)}<a href="${detailUrl}" class="rank-modal-link" onclick="event.stopPropagation();">${t('view')}</a></div>
                </li>
            `;
        }).join('');
    }

    function syncTexts() {
        const nodes = document.querySelectorAll('[data-i18n]');
        const map = { rankTitle: t('title'), rankSubtitle: t('subtitle'), rankMore: t('more'), rankModalTitle: t('modalTitle') };
        ['total', 'fav', 'play'].forEach(k => {
            const btn = document.querySelector('[data-rank-tab="' + k + '"]');
            if (btn) btn.textContent = t('tab' + k.charAt(0).toUpperCase() + k.slice(1));
        });
        nodes.forEach(node => { const key = node.getAttribute('data-i18n'); if (map[key]) node.textContent = map[key]; });
    }

    let _rankMapped = [];
    let _activeRankTab = 'total';
    function renderActiveRankModal() {
        const list = _activeRankTab === 'fav' ? _rankMapped.filter(x => x.fav > 0).map(x => ({ ...x, count: x.fav })).sort((a, b) => b.count - a.count)
            : _activeRankTab === 'play' ? _rankMapped.filter(x => x.play > 0).map(x => ({ ...x, count: x.play })).sort((a, b) => b.count - a.count)
            : _rankMapped;
        renderModal(list, _activeRankTab === 'fav' ? 'favUnit' : (_activeRankTab === 'play' ? 'played' : 'points'));
    }

    function bindModal() {
        // 刷新按钮：清掉本地 analytics 缓存后重新拉一次（接口固定 range=30d）
        const refreshBtn = document.getElementById('rankRefreshBtn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', async function () {
                if (refreshBtn.classList.contains('is-loading')) return;
                refreshBtn.classList.add('is-loading');
                refreshBtn.setAttribute('aria-busy', 'true');
                _analyticsCache = null;
                _analyticsTime = 0;
                try {
                    await refreshRankings();
                    if (window.toast) window.toast(getCurrentLang() === 'en' ? 'Ranking refreshed (last 30 days)' : '排行榜已刷新（近 30 天数据）');
                } catch (e) {
                    if (window.toast) window.toast(getCurrentLang() === 'en' ? 'Refresh failed, try again' : '刷新失败，请稍后再试');
                } finally {
                    refreshBtn.classList.remove('is-loading');
                    refreshBtn.removeAttribute('aria-busy');
                }
            });
        }

        const openBtn = document.getElementById('openRankModalBtn');
        const modal = document.getElementById('rankModalOverlay');
        const closeBtn = document.getElementById('rankModalCloseBtn');
        if (!openBtn || !modal || !closeBtn) return;

        // 弹窗右上角：常驻「重新加载」按钮（加载成功后也不消失）
        const header = modal.querySelector('.modal-header');
        if (header && !header.querySelector('.rank-modal-refresh')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'rank-refresh-btn rank-modal-refresh';
            btn.title = '重新加载排行榜 / Reload ranking';
            btn.setAttribute('aria-label', '重新加载排行榜 / Reload ranking');
            btn.innerHTML = '<span class="rank-refresh-icon" aria-hidden="true">🔄</span>';
            btn.style.marginLeft = 'auto';
            btn.addEventListener('click', async function () {
                if (btn.classList.contains('is-loading')) return;
                btn.classList.add('is-loading');
                btn.setAttribute('aria-busy', 'true');
                _analyticsCache = null;
                _analyticsTime = 0;
                try {
                    await refreshRankings();
                    renderActiveRankModal();
                    if (window.toast) window.toast(getCurrentLang() === 'en' ? 'Ranking reloaded' : '排行榜已重新加载');
                } catch (e) {
                    if (window.toast) window.toast(getCurrentLang() === 'en' ? 'Reload failed, try again' : '重新加载失败，请稍后再试');
                } finally {
                    setTimeout(function () {
                        btn.classList.remove('is-loading');
                        btn.removeAttribute('aria-busy');
                    }, 400);
                }
            });
            header.style.display = 'flex';
            header.style.alignItems = 'center';
            header.style.gap = '8px';
            header.appendChild(btn);
        }

        openBtn.addEventListener('click', () => modal.classList.add('active'));
        closeBtn.addEventListener('click', () => modal.classList.remove('active'));
        modal.addEventListener('click', (event) => { if (event.target === modal) modal.classList.remove('active'); });
        document.querySelectorAll('[data-rank-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                _activeRankTab = btn.getAttribute('data-rank-tab');
                document.querySelectorAll('[data-rank-tab]').forEach(b => b.classList.toggle('active', b === btn));
                renderActiveRankModal();
            });
        });
    }

    // analytics 结果内存缓存：10 分钟内切语言只重渲染、不重拉接口；轮询周期同步放宽
    let _analyticsCache = null;
    let _analyticsTime = 0;
    const ANALYTICS_TTL = 10 * 60 * 1000;

    async function refreshRankings() {
        const now = Date.now();
        try {
            let rawList = _analyticsCache;
            if (!rawList || now - _analyticsTime > ANALYTICS_TTL) {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 8000);
                const res = await fetch(ANALYTICS_API, { signal: ctrl.signal, cache: 'no-store' });
                clearTimeout(timer);
                if (!res.ok) throw new Error('fetch failed');
                const json = await res.json();
                // 缓存原始事件：id→名称映射依赖游戏目录，必须在目录加载后统一归一化再合并
                _analyticsCache = json.breakdowns?.event || [];
                _analyticsTime = now;
            }

            if (!_analyticsCache.length) { _rankMapped = []; renderEmpty(); return; }

            if (!catalogCache.length) catalogCache = await fetchCatalog();
            // 作者名兜底：排行榜可能与 loadGames 并行启动，authorsData 尚未填充时单独拉一次
            if ((!authorsData || !authorsData.length) && typeof window.fetchAuthors === 'function') {
                try { authorsData = await window.fetchAuthors() || []; } catch (e) {}
            }

            const lookup = new Map();
            catalogCache.forEach(game => {
                // 注册当前名 + 历史旧名（previousNames）→ 游戏；旧名事件（play-game_<旧名>）
                // 与新 id 事件（play-game_<id>）都能归一到同一 id，改名不再丢失历史游玩数。
                const names = [game.name_zh, game.name_en, game.name, game.title]
                    .concat(Array.isArray(game.previousNames) ? game.previousNames : [])
                    .filter(Boolean);
                names.forEach(n => lookup.set(normalizeName(n), game));
                if (game.id) lookup.set(String(game.id), game);
            });

            // 核心修复：收藏事件用游戏 id，游玩事件用游戏名 —— 先都归一到同一「游戏 id」，再合并计数
            const playCounts = new Map(), favCounts = new Map();
            const keyOf = (raw) => {
                const g = lookup.get(String(raw)) || lookup.get(normalizeName(raw));
                return g ? String(g.id) : String(raw);
            };
            _analyticsCache.forEach(item => {
                const name = String(item?.name || '');
                const value = Number(item?.value || 0);
                if (/^play-game[_\s-]/i.test(name)) {
                    const raw = name.replace(/^play-game[_\s-]*/i, '').trim();
                    if (raw) { const k = keyOf(raw); playCounts.set(k, (playCounts.get(k) || 0) + value); }
                } else if (/^fav-game_/i.test(name)) {
                    const raw = name.slice(9);
                    if (raw) { const k = keyOf(raw); favCounts.set(k, (favCounts.get(k) || 0) + value); }
                } else if (/^unfav-game_/i.test(name)) {
                    const raw = name.slice(11);
                    if (raw) { const k = keyOf(raw); favCounts.set(k, (favCounts.get(k) || 0) - value); }
                }
            });
            const allKeys = new Set([...playCounts.keys(), ...favCounts.keys()]);
            const isEn = getCurrentLang() === 'en';
            const mapped = Array.from(allKeys).map(key => {
                const g = lookup.get(key);
                const fav = Math.max(0, favCounts.get(key) || 0);
                const play = Math.max(0, playCounts.get(key) || 0);
                const authorId = g ? (g.authorId || g.author) : null;
                const authorObj = authorId != null ? authorsData.find(a => String(a.id) === String(authorId)) : null;
                return {
                    id: g ? g.id : null,
                    name: g ? (isEn ? (g.name_en || g.name_zh || g.name) : (g.name_zh || g.name_en || g.name)) : key,
                    icon: g ? (g.icon || '🎮') : '🎮',
                    count: fav * 5 + play,
                    play, fav,
                    url: g ? getGameDetailUrl(g.id) : null,
                    authorId: authorId != null ? String(authorId) : null,
                    authorName: authorObj ? (isEn ? (authorObj.name_en || authorObj.name_zh) : (authorObj.name_zh || authorObj.name_en)) : (authorId != null ? String(authorId) : null),
                    // 外部原作者（字符串名，无平台作者档案）不生成死链，只显示纯文本
                    authorUrl: authorObj ? `author.html?id=${encodeURIComponent(authorObj.id)}${isEn ? '&lang=en' : ''}` : null
                };
            }).filter(item => item.name && item.url).sort((a, b) => b.count - a.count);

            _rankMapped = mapped;
            // 推荐系统：把总榜前 3 的游戏 id 暴露给加权排序（复用同一份数据，不新增请求）
            window.__leleleTopIds = mapped.slice().sort((a, b) => b.count - a.count).slice(0, 3).map(x => String(x.id)).filter(Boolean);
            // 冷门宝藏榜：复用同一份 analytics 映射结果，不新增请求
            window.__leleleRankMapped = mapped;
            renderTop3(mapped);
            // 排行榜数据到位后刷新猜你喜欢的冷启动兜底（若首屏时还没算出）
            if (typeof window.renderForYou === 'function') window.renderForYou();
            if (typeof window.renderGems === 'function') window.renderGems(mapped);
            renderActiveRankModal();
        } catch (e) {
            console.warn('rank fetch failed', e);
            renderEmpty();
        }
    }

    function initRanking() {
        bindModal(); syncTexts(); refreshRankings();
        setInterval(refreshRankings, 10 * 60 * 1000);
    }

    leleleOnReady( initRanking);
    window.addEventListener('langChanged', () => { syncTexts(); refreshRankings(); });
})();

// ==================== 页面初始化 ====================
leleleOnReady( () => {
    // S27：点进游玩页前记下列表滚动位置，返回时还原
    document.addEventListener('click', function (e) {
        const a = e.target.closest && e.target.closest('a[href*="play.html"]');
        if (!a) return;
        try { localStorage.setItem('lelele_play_scroll', String(Math.max(0, window.scrollY))); } catch (err) {}
    }, true);

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('submitted') === '1') {
        window.history.replaceState({}, document.title, window.location.pathname);
        // Tally 提交后跳回首页，此前只清了参数、没有反馈，投稿者无法确认是否成功。
        // 这里补一条明确结果提示（7 个工作日 + 邮件通知，与守则 4.4 一致）。
        const isEnSubmitted = document.documentElement.getAttribute('data-lang') === 'en';
        const submittedMsg = isEnSubmitted
            ? '✅ Submission received. We will email you the result within 7 business days.'
            : '✅ 已收到你的投稿。我们会在 7 个工作日内通过邮件告知审核结果，请留意查收邮件。';
        setTimeout(() => { if (window.toast) window.toast(submittedMsg, 7000); }, 400);
    }
    
    loadGames().then(() => {
        // S27：从游玩页返回时，还原离开前的列表滚动位置
        let saved = null;
        try { saved = Number(localStorage.getItem('lelele_play_scroll')); } catch (err) {}
        if (saved && saved > 0) {
            setTimeout(() => window.scrollTo(0, saved), 120);
            try { localStorage.removeItem('lelele_play_scroll'); } catch (err) {}
        }
    });
    initSubmitFlow();

    const aboutBtn = document.getElementById('linkAbout');
    if (aboutBtn) {
        aboutBtn.addEventListener('click', function(e) {
            const currentLang = document.documentElement.getAttribute('data-lang');
            if (currentLang === 'en') this.href = 'about.html?lang=en';
            else this.href = 'about.html';
        });
    }

    bindWeeklyNav();

    // 随机游玩：从已加载的游戏数据中随机挑一个跳转到详情页
    const randomBtn = document.getElementById('randomPlayBtn');
    if (randomBtn) {
        randomBtn.addEventListener('click', () => {
            if (!gameData || !gameData.length) { if (window.toast) window.toast('数据加载中…'); return; }
            const isEn = document.documentElement.getAttribute('data-lang') === 'en';
            const scope = (document.getElementById('randomFilter') || {}).value || 'all';
            let pool = scope === 'all' ? gameData : gameData.filter(g => g.type === scope);
            if (touchOnly) pool = pool.filter(isTouchReady);
            if (!pool.length) { if (window.toast) window.toast(isEn ? 'No games in this filter' : '该范围内暂无游戏'); return; }
            const item = pool[Math.floor(Math.random() * pool.length)];
            window.location.href = 'game.html?id=' + encodeURIComponent(item.id) + (isEn ? '&lang=en' : '');
        });
    }

    // 手气不错：从当前筛选/搜索结果里随机跳一款（跟随玩家眼前的范围）
    const luckyBtn = document.getElementById('luckyBtn');
    if (luckyBtn) {
        luckyBtn.addEventListener('click', () => {
            const isEn = document.documentElement.getAttribute('data-lang') === 'en';
            const base = (rankedGames.length ? rankedGames : gameData);
            let pool = base;
            if (searchKeyword.trim()) {
                pool = window.leleleSearch(searchKeyword, base, isEn, searchScope);
                if (touchOnly) pool = pool.filter(isTouchReady);
            } else {
                pool = base.filter(g => {
                    const cat = isEn ? g.category_en : g.category_zh;
                    const gTags = (g.tags && Array.isArray(g.tags[isEn ? 'en' : 'zh'])) ? g.tags[isEn ? 'en' : 'zh'] : [];
                    const gTagKeys = gTags.map(t => window.leleleTagConcept(t).key);
                    return (currentType === 'all' || g.type === currentType)
                        && (currentCategory === 'all' || cat === currentCategory)
                        && (!selectedTags.length || selectedTags.every(k => gTagKeys.includes(k)))
                        && (!touchOnly || isTouchReady(g));
                });
            }
            if (!pool || !pool.length) { if (window.toast) window.toast(isEn ? 'No games in this filter' : '该范围内暂无游戏'); return; }
            const item = pool[Math.floor(Math.random() * pool.length)];
            window.location.href = 'game.html?id=' + encodeURIComponent(item.id) + (isEn ? '&lang=en' : '');
        });
    }

});

// 返回顶部按钮（#33）
(function initBackToTop() {
    const btn = document.getElementById('backToTop');
    if (!btn) return;
    const sync = () => btn.classList.toggle('show', window.scrollY > 400);
    window.addEventListener('scroll', sync, { passive: true });
    sync();
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();
