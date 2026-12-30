// 4.0.15：统一 fetch 超时（与 boot.js 同款幂等守卫）。本文件可能被 game/ 子页
// 单独加载（不加载 boot.js），因此必须自带定义；已存在时不覆盖。
if (typeof window.leleleFetch !== 'function') {
    window.leleleFetch = function (url, opts, ms) {
        opts = opts || {};
        if (opts.signal || typeof AbortController !== 'function') return fetch(url, opts);
        var ctrl = new AbortController();
        var timer = setTimeout(function () { ctrl.abort(); }, ms || 8000);
        var merged = {};
        Object.keys(opts).forEach(function (k) { merged[k] = opts[k]; });
        merged.signal = ctrl.signal;
        return fetch(url, merged).finally(function () { clearTimeout(timer); });
    };
}

(function () {
    'use strict';

    // ----------------------------------------------------------------------
    // 4.0.15：可调日志 + 内联 onclick 提升器
    //
    // 全站曾有 100+ 处 `onclick="..."` 内联属性，结构与行为耦合且无法收紧 CSP。
    // 逐处改写成 addEventListener 会动到 20+ 个文件、风险极高，因此改为在引导层
    // 统一「提升」：直接复用浏览器已经编译好的 el.onclick 函数（含 event 形参、
    // this 绑定与 return false 语义），移除内联属性后挂到 addEventListener。
    // 行为完全等价，但 DOM 中不再存在内联事件属性。
    // 动态插入（innerHTML 模板）由 MutationObserver 增量提升，带节流。
    // ----------------------------------------------------------------------
    if (typeof window.leleleLog !== 'function') {
        window.leleleLog = function () {
            if (window.leleleDebug) {
                console.log.apply(console, arguments);
            }
        };
    }

    if (typeof window.leleleLiftInlineClicks !== 'function') {
        window.leleleLiftInlineClicks = function (root) {
            var scope = root && root.querySelectorAll ? root : document;
            var nodes = scope.querySelectorAll('[onclick]');
            for (var i = 0; i < nodes.length; i++) {
                (function (el) {
                    var fn = el.onclick;           // 浏览器编译好的处理函数
                    if (typeof fn !== 'function') { el.removeAttribute('onclick'); return; }
                    el.removeAttribute('onclick');
                    el.addEventListener('click', function (e) {
                        // 内联 return false 会阻止默认行为，addEventListener 需显式还原
                        if (fn.call(el, e) === false) e.preventDefault();
                    });
                })(nodes[i]);
            }
            // root 自身若带 onclick 也要提升
            if (root && root.nodeType === 1 && root.hasAttribute && root.hasAttribute('onclick')) {
                var selfFn = root.onclick;
                root.removeAttribute('onclick');
                if (typeof selfFn === 'function') {
                    root.addEventListener('click', function (e) {
                        if (selfFn.call(root, e) === false) e.preventDefault();
                    });
                }
            }
            return nodes.length;
        };

        var leleleLiftScheduled = false;
        function leleleScheduleLift() {
            if (leleleLiftScheduled) return;
            leleleLiftScheduled = true;
            setTimeout(function () {
                leleleLiftScheduled = false;
                window.leleleLiftInlineClicks(document);
            }, 60);
        }

        function leleleStartLiftWatcher() {
            window.leleleLiftInlineClicks(document);
            if (typeof MutationObserver === 'function') {
                new MutationObserver(function (records) {
                    for (var i = 0; i < records.length; i++) {
                        if (records[i].addedNodes && records[i].addedNodes.length) {
                            leleleScheduleLift();
                            break;
                        }
                    }
                }).observe(document.documentElement, { childList: true, subtree: true });
            }
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', leleleStartLiftWatcher, { once: true });
        } else {
            leleleStartLiftWatcher();
        }
    }

})();

// 4.0.12：初始化不再死等 DOMContentLoaded（外部 defer 脚本曾把它无限推迟）。
// defer 脚本执行时 DOM 已解析完，readyState 非 loading 即可立即初始化。
function leleleOnReady(fn) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else { fn(); }
}
(function() {
    'use strict';

    // ==================== 公共工具函数（统一出口，消除各页重复定义） ====================
    // 守卫：若页面已自行定义（如 about.html 的 escapeHtml 含 \n→<br> 专用处理），则不覆盖
    if (typeof window.escapeHtml !== 'function') {
        window.escapeHtml = function (str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };
    }

    // M7 标签同义归一：把同一概念的不同写法（中/英、近义、旧称）归到同一个规范标签。
    // 未命中别名的标签保持原样，仅做去空白与小写化作为匹配键。
    var LELELE_TAG_CONCEPTS = {
        external: { zh: '外链', en: 'External', aliases: ['外链', '外网游戏', 'external', 'external game'] },
        internal: { zh: '站内', en: 'Internal', aliases: ['站内游戏', '本站游戏', '站内', 'internal', 'local'] },
        parkour:  { zh: '跑酷', en: 'Runner', aliases: ['跑酷', 'runner', 'casual / parkour', '休闲 / 跑酷', '休闲/跑酷'] }
    };
    var LELELE_TAG_ALIAS = {};
    Object.keys(LELELE_TAG_CONCEPTS).forEach(function (key) {
        var c = LELELE_TAG_CONCEPTS[key];
        LELELE_TAG_ALIAS[String(c.zh).toLowerCase().trim()] = key;
        LELELE_TAG_ALIAS[String(c.en).toLowerCase().trim()] = key;
        c.aliases.forEach(function (a) { LELELE_TAG_ALIAS[String(a).toLowerCase().trim()] = key; });
    });
    if (typeof window.leleleTagConcept !== 'function') {
        window.leleleTagConcept = function (label) {
            var raw = String(label == null ? '' : label).trim();
            var key = LELELE_TAG_ALIAS[raw.toLowerCase()];
            if (key) return { key: key, zh: LELELE_TAG_CONCEPTS[key].zh, en: LELELE_TAG_CONCEPTS[key].en };
            return { key: raw.toLowerCase(), zh: raw, en: raw };
        };
    }
    if (typeof window.leleleTagLabel !== 'function') {
        window.leleleTagLabel = function (concept, isEn) {
            return isEn ? (concept.en || concept.zh) : (concept.zh || concept.en);
        };
    }
    if (typeof window.getFavorites !== 'function') {
        window.getFavorites = function () {
            try { return JSON.parse(localStorage.getItem('lelele_favs') || '[]'); } catch (e) { return []; }
        };
    }
    if (typeof window.saveFavorites !== 'function') {
        window.saveFavorites = function (favs) {
            try { localStorage.setItem('lelele_favs', JSON.stringify(favs)); } catch (e) {}
        };
    }
    // 收藏分组：lelele_fav_groups = { "分组名": ["id", ...] }；默认分组「默认」容纳未分配项
    window.FAV_GROUPS_KEY = 'lelele_fav_groups';
    window.getFavGroups = function () {
        try {
            const raw = JSON.parse(localStorage.getItem(window.FAV_GROUPS_KEY) || '{}');
            return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
        } catch (e) { return {}; }
    };
    window.saveFavGroups = function (groups) {
        try { localStorage.setItem(window.FAV_GROUPS_KEY, JSON.stringify(groups)); } catch (e) {}
    };
    window.getFavGroupOf = function (gameId) {
        const groups = window.getFavGroups();
        for (const name of Object.keys(groups)) {
            if (Array.isArray(groups[name]) && groups[name].map(String).includes(String(gameId))) return name;
        }
        return '默认';
    };
    window.setFavGroup = function (gameId, groupName) {
        const id = String(gameId);
        const groups = window.getFavGroups();
        Object.keys(groups).forEach(k => { groups[k] = (groups[k] || []).filter(x => String(x) !== id); });
        const name = groupName || '默认';
        if (!Array.isArray(groups[name])) groups[name] = [];
        if (!groups[name].map(String).includes(id)) groups[name].push(id);
        window.saveFavGroups(groups);
    };

    // ==================== 全局配置 ====================
    const GAME_PATH_KEY = '/game/';
    const isGamePage = window.location.pathname.includes(GAME_PATH_KEY) || window.forceGamePage === true;
    // play.html 以 ?embed=1 内嵌游戏子页：跳过页脚 / 节日装饰 / 公告弹窗，保持干净的“浏览器窗”画面
    const isEmbedMode = new URLSearchParams(window.location.search).get('embed') === '1';
    const MAIN_SITE_URL = 'https://game.leleleling.site';

    const TALLY_FEEDBACK_ID_ZH = 'EqkbqB';
    const TALLY_FEEDBACK_ID_EN = 'Eqkb54';

    // ==================== 全局埋点接口 ====================
    window.leleleTrack = function(eventName, eventData) {
        if (typeof edgemetry !== 'undefined') {
            try { edgemetry(eventName, eventData); } catch(e) {}
        } else if (typeof umami !== 'undefined') {
            try { umami.track(eventName, eventData); } catch(e) {}
        }
    };

    // ==================== 收藏数查询（供作者页 / 后台显示每个游戏收藏数） ====================
    // 净收藏 = fav-game_<id> - unfav-game_<id>，与首页/收藏榜同源同口径
    window.loadFavCounts = async function(range) {
        const API = 'https://analytics.leleleling.site/api/breakdown?site=1&cmp=1&limit=1000&dim=path,referrer,event,country,device&range=' + (range || '30d');
        try {
            const fetcher = window.leleleFetch || fetch.bind(window);
            const res = await fetcher(API, { cache: 'no-store' });
            if (!res || !res.ok) return {};
            const data = await res.json();
            const events = (data && data.breakdowns && data.breakdowns.event) || [];
            const counts = {};
            events.forEach(function(item) {
                const name = String((item && item.name) || '');
                const value = Number((item && item.value) || 0);
                let id = null, delta = 0;
                if (name.startsWith('fav-game_')) { id = name.slice(9); delta = value; }
                else if (name.startsWith('unfav-game_')) { id = name.slice(11); delta = -value; }
                if (id) counts[id] = (counts[id] || 0) + delta;
            });
            return counts;
        } catch (e) { return {}; }
    };

    // ==================== 收藏埋点（每天每游戏最多 3 轮，仅限制埋点，不影响收藏功能） ====================
    // 事件名与统计后端约定：fav-game_<id> / unfav-game_<id>（与 play-game_ 同一 event 通道）
    const FAV_ROUNDS_KEY = 'em:fav-rounds:v1';
    function utcDay() { return new Date().toISOString().slice(0, 10); }
    function favRoundState() {
        try {
            const raw = JSON.parse(localStorage.getItem(FAV_ROUNDS_KEY) || '{}');
            if (raw && raw.day === utcDay() && raw.counts && typeof raw.counts === 'object') return raw;
        } catch (e) {}
        return { day: utcDay(), counts: Object.create(null) };
    }
    window.trackFavorite = function(gameId, action) {
        const id = String(gameId == null ? '' : gameId);
        if (!id) return false;
        try {
            const state = favRoundState();
            // 每游戏每天最多 3 轮：一次收藏或取消各算半轮，6 次 toggle 封顶；超限只跳过埋点
            const count = Number(state.counts[id]) || 0;
            if (count >= 6) return false;
            state.counts[id] = count + 1;
            localStorage.setItem(FAV_ROUNDS_KEY, JSON.stringify(state));
        } catch (e) {}
        window.leleleTrack((action === 'unfav' ? 'unfav-game_' : 'fav-game_') + id);
        return true;
    };
    // 上线后一次性把当前收藏补报给 analytics：仅 2026-11-26 之前、且本机从没补报过
    window.migrateFavoritesOnce = function() {
        const DEADLINE = '2026-11-26';
        const KEY = 'lelele_favs_migrated_2026';
        try {
            if (utcDay() >= DEADLINE || localStorage.getItem(KEY)) return;
        } catch (e) { return; }
        const favs = (typeof window.getFavorites === 'function' ? window.getFavorites() : []) || [];
        if (!Array.isArray(favs) || !favs.length) return;
        favs.forEach(function(id) {
            // 存量补报同样受每游戏 3 轮限制；超限不再发
            window.trackFavorite(id, 'fav');
        });
        try { localStorage.setItem(KEY, '1'); } catch (e) {}
    };

    // ==================== 作者认证徽章体系（新增） ====================
    // 等级 1-6：普通创作者 / 制作人 / 优质制作人 / 开发者 / 金牌开发者 / 开发团队
    const LELELE_AUTHOR_LEVELS = [
        { level: 1, zh: '普通创作者', en: 'Creator',          color: '#64748b', bg: '#f1f5f9',
          reqZh: '完成开发者注册即获此等级，可发布第一款游戏。', reqEn: 'Granted upon developer registration; can publish the first game.' },
        { level: 2, zh: '制作人',     en: 'Producer',         color: '#0ea5e9', bg: '#e0f2fe',
          reqZh: '已发布 ≥1 款游戏；资料完整（头像+简介）；至少绑定一种登录方式。', reqEn: '≥1 published game; complete profile (avatar + bio); ≥1 linked sign-in method.' },
        { level: 3, zh: '优质制作人', en: 'Premium Producer', color: '#8b5cf6', bg: '#ede9fe',
          reqZh: '累计发布 ≥3 款游戏；至少 1 款上架 ≥14 天且无严重违规；或被官方编辑推荐。', reqEn: '≥3 games; ≥1 live ≥14d with no serious violations; or editor-picked.' },
        { level: 4, zh: '开发者',     en: 'Developer',        color: '#4f46e5', bg: '#e0e7ff',
          reqZh: '累计发布 ≥3 款且至少 1 款上架 ≥30 天；通过内容合规复审；收到 ≥10 条有效玩家反馈。', reqEn: '≥3 games (≥1 live ≥30d); passed content compliance review; ≥10 valid player feedback.' },
        { level: 5, zh: '金牌开发者', en: 'Gold Developer',   color: '#d97706', bg: '#fef3c7',
          reqZh: '累计发布 ≥5 款；至少 2 款评分 ≥4.7 或总游玩 ≥10 万；无违规记录；经官方评定。', reqEn: '≥5 games; ≥2 rated ≥4.7 or total plays ≥100k; clean record; official verdict.' },
        { level: 6, zh: '开发团队',   en: 'Development Team',  color: '#059669', bg: '#d1fae5',
          reqZh: '以团队名义注册并绑定组织；≥5 款游戏；官方认证的组织实体；支持多人协作。', reqEn: 'Team/org account with org binding; ≥5 games; officially recognized org; multi-member.' }
    ];
    const LELELE_AUTHOR_OFFICIAL = { zh: '官方', en: 'Official' };
    const LELELE_AUTHOR_SPECIAL = { zh: '本站原创团队', en: 'Official Studio' };

    // 根据作者对象返回徽章 HTML（作者对象需含 authorlevel / official / studio_special）
    function leleleAuthorBadges(author, opts) {
        if (!author) author = {};
        const en = !!(opts && opts.en) || document.documentElement.getAttribute('data-lang') === 'en';
        const wrap = (href, inner) => '<a href="' + href + '" class="lelele-badge-link" title="' + (en ? 'View certification details' : '查看认证详情') + '">' + inner + '</a>';
        const out = [];
        if (author.studio_special) {
            out.push(wrap('AUTHOR_CERTIFICATION.html', '<span class="lelele-badge lelele-badge-special" title="' + (en ? 'This is the site’s own studio' : '本站官方原创团队') + '">★ ' + (en ? LELELE_AUTHOR_SPECIAL.en : LELELE_AUTHOR_SPECIAL.zh) + '</span>'));
        }
        if (author.official) {
            out.push(wrap('AUTHOR_CERTIFICATION.html', '<span class="lelele-badge lelele-badge-official">【' + (en ? LELELE_AUTHOR_OFFICIAL.en : LELELE_AUTHOR_OFFICIAL.zh) + '】</span>'));
        }
        const lvl = Number(author.authorlevel) || 1;
        const def = LELELE_AUTHOR_LEVELS.find(function (x) { return x.level === lvl; }) || LELELE_AUTHOR_LEVELS[0];
        out.push(wrap('authorlevel.html?level=' + def.level, '<span class="lelele-badge lelele-badge-level" style="--badge-color:' + def.color + ';--badge-bg:' + def.bg + '">' + (en ? def.en : def.zh) + '</span>'));
        return out.join('');
    }
    window.leleleAuthorBadges = leleleAuthorBadges;
    window.LELELE_AUTHOR_LEVELS = LELELE_AUTHOR_LEVELS;
    window.LELELE_AUTHOR_OFFICIAL = LELELE_AUTHOR_OFFICIAL;
    window.LELELE_AUTHOR_SPECIAL = LELELE_AUTHOR_SPECIAL;

    // ==================== 游戏直链访问探针（新增） ====================
    function initDirectLinkTracker() {
        if (!isGamePage) return;
        
        // 排除从详情页正常跳转过来的情况
        const referrer = document.referrer;
        if (referrer && (referrer.includes('game.html') || referrer.includes(MAIN_SITE_URL))) return;

        // 防止刷新重复计数
        const sessionKey = `lelele_visited_${window.location.pathname}`;
        if (sessionStorage.getItem(sessionKey)) return;

        // 异步去匹配游戏名并统计
        window.leleleFetch(`${MAIN_SITE_URL}/main_game_data.json`)
            .then(res => res.json())
            .then(games => {
                const currentPath = window.location.pathname;
                // 模糊匹配路径
                const matchedGame = games.find(g => g.url && currentPath.includes(g.url.replace(/^\//, '')));
                
                if (matchedGame) {
                    // 游玩埋点改为按游戏数字 id（play-game_<id>），改名不影响历史归属；
                    // 排行榜侧兼容旧名事件（play-game_<name>）。
                    window.leleleTrack('play-game_' + matchedGame.id);
                    sessionStorage.setItem(sessionKey, '1');
                }
            })
            .catch(e => console.warn('Direct link tracking failed', e));
    }

    // ==================== 主站鉴权与 UI 注入（新增） ====================
    let captchaClientPromise = null;

    function loadCaptchaClient() {
        if (window.LeleleCaptcha) return Promise.resolve(window.LeleleCaptcha);
        if (captchaClientPromise) return captchaClientPromise;

        if (!document.querySelector('link[href$="recaptcha.css"]')) {
            const style = document.createElement('link');
            style.rel = 'stylesheet';
            style.href = '/recaptcha.css';
            document.head.appendChild(style);
        }

        const loadScript = (src, id) => new Promise((resolve, reject) => {
            const existing = document.getElementById(id);
            if (existing) {
                existing.addEventListener('load', resolve, { once: true });
                existing.addEventListener('error', reject, { once: true });
                return;
            }
            const script = document.createElement('script');
            script.id = id;
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });

        captchaClientPromise = loadScript('/recaptcha-config.js', 'lelele-recaptcha-config')
            .then(() => loadScript('/recaptcha.js', 'lelele-recaptcha-client'))
            .then(() => {
                if (!window.LeleleCaptcha) throw new Error('Captcha client unavailable');
                return window.LeleleCaptcha;
            })
            .catch((error) => {
                captchaClientPromise = null;
                throw error;
            });
        return captchaClientPromise;
    }

    async function initMainSiteAuth() {
        if (isGamePage) return;
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

        try {
            const { data: { session } } = await supabaseClient.auth.getSession();
            const sessionCaptchaClient = session ? loadCaptchaClient() : Promise.resolve(null);
            if (session) {
                sessionCaptchaClient
                    .then((client) => client.showReminderIfDue(session))
                    .catch(() => console.warn('Captcha reminder unavailable'));
            }
            
            // 1. 注入右上角登录/头像入口：未登录 → 玩家登录 + 开发者入口；
            //    已登录作者 → 头像/面板进后台；已登录普通玩家 → 头像进个人中心。
            const rightActions = document.querySelector('.right-actions');
            if (rightActions) {
                let isAuthor = false;
                if (session && typeof window.fetchAuthors === 'function') {
                    try {
                        const authors = await window.fetchAuthors();
                        isAuthor = Array.isArray(authors) && authors.some(a => a.uuid === session.user.id);
                    } catch (e) { isAuthor = false; }
                }

                function buildAvatarBtn(href) {
                    const userBtn = document.createElement('a');
                    userBtn.href = href;
                    userBtn.className = 'action-btn';
                    userBtn.style.padding = '4px';
                    userBtn.style.borderRadius = '50%';
                    userBtn.style.overflow = 'hidden';
                    userBtn.style.width = '40px';
                    userBtn.style.height = '40px';
                    userBtn.style.display = 'flex';
                    userBtn.style.alignItems = 'center';
                    userBtn.style.justifyContent = 'center';
                    userBtn.innerHTML = '👤';
                    userBtn.style.fontSize = '1.2rem';
                    userBtn.style.background = 'var(--card-border)';
                    rightActions.insertBefore(userBtn, rightActions.firstChild);

                    if (session) {
                        supabaseClient.from('profiles').select('avatar_url, display_name').eq('id', session.user.id).single()
                            .then(({ data: profile }) => {
                                if (!profile || !profile.avatar_url) return;
                                const avatar = document.createElement('img');
                                avatar.src = profile.avatar_url;
                                avatar.alt = '';
                                avatar.style.cssText = 'width:100%; height:100%; object-fit:cover;';
                                userBtn.replaceChildren(avatar);
                                userBtn.style.background = 'transparent';
                            })
                            .catch(() => {});
                    }
                    return userBtn;
                }

                if (!session) {
                    // 玩家登录/注册主入口
                    const loginBtn = document.createElement('a');
                    loginBtn.href = 'user-login.html';
                    loginBtn.className = 'action-btn';
                    loginBtn.style.background = 'rgba(79, 70, 229, 0.1)';
                    loginBtn.style.color = 'var(--primary)';
                    loginBtn.innerHTML = '<span class="zh-inline">登录 / 注册</span><span class="en-inline">Sign in</span>';
                    rightActions.insertBefore(loginBtn, rightActions.firstChild);

                    // 开发者入口（次要）
                    const devEntry = document.createElement('a');
                    devEntry.href = 'login.html';
                    devEntry.className = 'action-btn';
                    devEntry.innerHTML = '<span class="zh-inline">开发者</span><span class="en-inline">Dev</span>';
                    rightActions.insertBefore(devEntry, rightActions.firstChild);
                } else if (isAuthor) {
                    // 开发者面板按钮
                    const devPanelBtn = document.createElement('a');
                    devPanelBtn.href = 'dashboard.html';
                    devPanelBtn.className = 'action-btn';
                    devPanelBtn.style.background = 'rgba(79, 70, 229, 0.1)';
                    devPanelBtn.style.color = 'var(--primary)';
                    devPanelBtn.innerHTML = '<span class="zh-inline">💻 开发者面板</span><span class="en-inline">💻 Dashboard</span>';
                    rightActions.insertBefore(devPanelBtn, rightActions.firstChild);
                    buildAvatarBtn('dashboard.html');
                } else {
                    // 普通玩家：头像进个人中心
                    buildAvatarBtn('profile.html');
                }
            }

            // 2. 拦截投稿按钮
            const submitBtn = document.getElementById('openSubmitGuide');
            if (submitBtn) {
                // 移除原有的 onclick 绑定，改用自定义拦截
                const originalOnclick = submitBtn.onclick;
                submitBtn.onclick = async (e) => {
                    e.preventDefault();
                    let currentSession = null;
                    try {
                        const { data } = await supabaseClient.auth.getSession();
                        currentSession = data?.session || null;
                    } catch (error) {}

                    if (!currentSession) {
                        const isEn = getLang() === 'en';
                        // 未登录：提供两条路径 —— 登录投稿 / 直接去推荐游戏（无需登录）
                        const goRecommend = confirm(isEn
                            ? 'Publishing a game requires a developer account. You will be redirected to login.\n\nOK = Recommend a game instead (no login needed)\nCancel = Go to login'
                            : '发布游戏需要先注册/登录开发者账号，将跳转到登录页。\n\n点「确定」= 我只想推荐游戏（无需登录，直接在首页打开推荐表单）\n点「取消」= 前往登录');
                        if (goRecommend) {
                            window.location.href = 'index.html?recommend=1';
                        } else {
                            window.location.href = 'login.html';
                        }
                        return;
                    }

                    submitBtn.disabled = true;
                    try {
                        const client = await loadCaptchaClient();
                        try {
                            await client.requireCurrentVerification(currentSession);
                        } catch (error) {
                            await client.showReverificationModal(currentSession);
                        }
                        if (originalOnclick) originalOnclick.call(submitBtn, e);
                    } catch (error) {
                        console.warn('Captcha gate unavailable');
                    } finally {
                        submitBtn.disabled = false;
                    }
                };
            }
        } catch (e) {
            console.warn('Auth check failed', e);
        }
    }


    // ==================== 智能游戏存档探针 ====================
    (function initAutoSaveManager() {
        if (!isGamePage) return;

        const pathPrefix = window.location.pathname.replace(/\/[^/]*$/, '/');
        const NS = `lelele_save_${pathPrefix}`;
        const AUTO_SAVE_KEY = `lelele_autosave_${pathPrefix}`;

        const originalSetItem = Storage.prototype.setItem;
        const originalGetItem = Storage.prototype.getItem;
        const originalRemoveItem = Storage.prototype.removeItem;

        let hasNativeSave = false; 

        Storage.prototype.setItem = function(key, value) {
            if (!key.startsWith('lelele_')) {
                hasNativeSave = true;
                return originalSetItem.call(this, NS + key, value);
            }
            return originalSetItem.apply(this, arguments);
        };
        Storage.prototype.getItem = function(key) {
            if (!key.startsWith('lelele_')) return originalGetItem.call(this, NS + key);
            return originalGetItem.apply(this, arguments);
        };
        Storage.prototype.removeItem = function(key) {
            if (!key.startsWith('lelele_')) return originalRemoveItem.call(this, NS + key);
            return originalRemoveItem.apply(this, arguments);
        };

        try {
            const backup = originalGetItem.call(localStorage, AUTO_SAVE_KEY);
            if (backup) {
                const parsed = JSON.parse(backup);
                if (parsed.state) window.state = parsed.state;
                if (parsed.gameState) window.gameState = parsed.gameState;
                if (parsed.data) window.data = parsed.data;
            }
        } catch(e) {}

        const safeStringify = (obj) => JSON.stringify(obj, (k, v) => {
            if (typeof v === 'function' || (typeof v === 'object' && v !== null && v.nodeType === 1)) return undefined;
            return v;
        });

        const doAutoSave = () => {
            if (hasNativeSave) return;
            try {
                const stateToSave = {};
                let hasState = false;

                if (window.state && typeof window.state === 'object') {
                    stateToSave.state = JSON.parse(safeStringify(window.state));
                    hasState = true;
                }
                if (window.gameState && typeof window.gameState === 'object') {
                    stateToSave.gameState = JSON.parse(safeStringify(window.gameState));
                    hasState = true;
                }
                if (window.data && typeof window.data === 'object' && !Array.isArray(window.data)) {
                    stateToSave.data = JSON.parse(safeStringify(window.data));
                    hasState = true;
                }

                if (hasState) {
                    originalSetItem.call(localStorage, AUTO_SAVE_KEY, JSON.stringify(stateToSave));
                }
            } catch (e) {}
        };

        const autoSaveTimer = setInterval(() => {
            if (hasNativeSave) {
                clearInterval(autoSaveTimer);
                return;
            }
            doAutoSave();
        }, 5000);

        window.addEventListener('beforeunload', doAutoSave);
    })();


    // ==================== 工具函数 ====================
    const getStorage = (key, defaultVal) => {
        try { return JSON.parse(localStorage.getItem(key)) || defaultVal; } 
        catch (e) { return defaultVal; }
    };
    const setStorage = (key, val) => {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    };
    const escapeHtml = (str) => {
        if (str === null || str === undefined) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    };

    // YYYY-M-D 必须按本地时间解析：new Date('2026-11-11') 会被当成 UTC 00:00，
    // 在 UTC+8 是当天 08:00，导致发布日 00:00-08:00 的公告/活动被判为「未开始」。
    // 同时兼容仓库里已有的非补零写法（如 2026-11-6）。
    const parseLocalDate = (value) => {
        if (value instanceof Date) return value;
        const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(String(value || '').trim());
        if (!m) {
            const d = new Date(value);
            return isNaN(d.getTime()) ? null : d;
        }
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    };
    const endOfLocalDay = (d) => {
        if (!d) return null;
        const x = new Date(d.getTime());
        x.setHours(23, 59, 59, 999);
        return x;
    };

    // 公告正文允许少量富文本（换行、链接、视频、基础排版）。直接把 JSON 内容
    // innerHTML 拼接会把 <img onerror> / <script> 带进页面；这里用标签白名单
    // 消毒，非白名单标签只保留文字，并过滤事件属性与危险协议。
    const sanitizeAnnouncementHtml = (raw) => {
        const ALLOWED_TAGS = ['BR', 'A', 'DIV', 'P', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'VIDEO', 'IMG'];
        const ALLOWED_ATTRS = ['href', 'src', 'target', 'rel', 'controls', 'playsinline',
                               'muted', 'loop', 'poster', 'style', 'class', 'width', 'height', 'alt'];
        const outDoc = new DOMParser().parseFromString('<div></div>', 'text/html');
        const root = outDoc.body.firstElementChild;
        const inDoc = new DOMParser().parseFromString(String(raw || ''), 'text/html');
        const walk = (from, to) => {
            Array.from(from.childNodes).forEach((child) => {
                if (child.nodeType === 3) {
                    to.appendChild(outDoc.createTextNode(child.nodeValue));
                    return;
                }
                if (child.nodeType !== 1) return;
                const tag = child.tagName.toUpperCase();
                if (!ALLOWED_TAGS.includes(tag)) {
                    to.appendChild(outDoc.createTextNode(child.textContent || ''));
                    return;
                }
                const el = outDoc.createElement(tag.toLowerCase());
                Array.from(child.attributes).forEach((attr) => {
                    const name = attr.name.toLowerCase();
                    const value = attr.value || '';
                    if (!ALLOWED_ATTRS.includes(name)) return;
                    if ((name === 'href' || name === 'src') &&
                        !/^(https:\/\/|mailto:|\/|#)/i.test(value.trim())) return;
                    if (name === 'style' && /(javascript\s*:|expression\s*\(|@import)/i.test(value)) return;
                    el.setAttribute(name, value);
                });
                if (el.hasAttribute('target')) el.setAttribute('rel', 'noopener noreferrer');
                walk(child, el);
                to.appendChild(el);
            });
        };
        walk(inDoc.body, root);
        return root.innerHTML;
    };
    // 公告正文里的 .lsfp 图片需交给 LSFP 适配层水合（<img src> 浏览器无法直解）。
    // 把消毒后仍带 src 的 .lsfp 图片抬升为适配层约定的 data-lsfp-src 并移除原 src，
    // 避免浏览器直取 .lsfp 产生破图；普通图片不受此函数影响。
    const promoteLsfpImages = (container) => {
        if (!container || !container.querySelectorAll) return;
        Array.from(container.querySelectorAll('img[src]')).forEach((img) => {
            const src = (img.getAttribute('src') || '').trim();
            if (!/\.lsfp(?=[?#]|$)/i.test(src)) return;
            img.setAttribute('data-lsfp-src', src);
            const fb = (window.LeleleLsfp && window.LeleleLsfp.fallbackOf) ? window.LeleleLsfp.fallbackOf(src) : '';
            if (fb) img.setAttribute('data-lsfp-fallback', fb);
            img.removeAttribute('src');
        });
    };
    const getLang = () => document.documentElement.getAttribute('data-lang') || 'zh';

    // ==================== 全局多语言切换 ====================
    // 标题跟随语言：页面用 <html data-title-zh="…" data-title-en="…"> 声明，
    // 没声明的页面保持原来的中文标题不动。
    function applyLangTitle(lang) {
        try {
            const html = document.documentElement;
            const t = lang === 'en' ? html.getAttribute('data-title-en') : html.getAttribute('data-title-zh');
            if (t) document.title = t;
        } catch (e) {}
    }
    // 首屏按当前语言套一次标题（页面自身可能已带 ?lang=en）
    (function () {
        const run = () => applyLangTitle(getLang());
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
        else run();
    })();

    window.setLang = function(lang) {
        document.documentElement.setAttribute('data-lang', lang);
        document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-CN' : 'en');
        
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.langBtn === lang);
        });
        
        try { localStorage.setItem('lelele_lang', lang); } catch (e) {}

        applyLangTitle(lang);
        injectFooter();
        updateFloatingTooltips();
        
        if (typeof allValidAnnouncements !== 'undefined') {
            renderIndexAnnouncements();
        }

        window.dispatchEvent(new Event('langChanged'));
    };

    // play.html 外壳通过 postMessage 同步语言（游戏子页被内嵌时顶部按钮点不到）
    window.addEventListener('message', function (e) {
        if (e && e.data && e.data.type === 'lelele:setLang' &&
            (e.data.lang === 'zh' || e.data.lang === 'en')) {
            window.setLang(e.data.lang);
        }
    });

    // ==================== 深色模式逻辑 ====================
    function initTheme() {
        const savedTheme = localStorage.getItem('lelele_theme');
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        
        if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
            document.documentElement.classList.add('dark-mode');
        }

        window.toggleTheme = function() {
            const isDark = document.documentElement.classList.toggle('dark-mode');
            localStorage.setItem('lelele_theme', isDark ? 'dark' : 'light');
        };
    }

    // ==================== 滑动提示浮窗逻辑 ====================
    function initSlideHint() {
        if (isGamePage) return;

        const pagePath = window.location.pathname;
        const storageKey = `lelele_slide_hint_${pagePath}`;
        const lastShowTime = getStorage(storageKey, 0);
        const now = Date.now();
        const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

        if (now - lastShowTime < THIRTY_DAYS) return;
        if (document.documentElement.scrollHeight <= window.innerHeight + 200) return;

        const hint = document.createElement('div');
        hint.className = 'common-slide-hint';
        hint.innerHTML = `
            <span class="zh-inline">👇 向下滑动可以查看更多</span>
            <span class="en-inline">👇 Scroll down to see more</span>
            <button id="slideHintBtn">
                <span class="zh-inline">知道了</span>
                <span class="en-inline">Got it</span>
            </button>
        `;
        document.body.appendChild(hint);

        setTimeout(() => hint.classList.add('show'), 100);

        let closeTimer = setTimeout(closeHint, 15000);

        function closeHint() {
            clearTimeout(closeTimer);
            hint.classList.remove('show');
            setStorage(storageKey, now);
            setTimeout(() => hint.remove(), 400);
        }

        document.getElementById('slideHintBtn').onclick = closeHint;
    }

    // ==================== 活动核心逻辑 ====================
    async function initActivityTheme() {
        if (isEmbedMode) return; // play.html 内嵌：不要雪人 / 圣诞树 / 飘雪 / 活动背景
        try {
            let skipEffects = false;
            try {
                const specRes = await window.leleleFetch(`${MAIN_SITE_URL}/special_common.json?t=${Date.now()}`);
                if (specRes.ok) {
                    const specData = await specRes.json();
                    const host = window.location.hostname;
                    const path = window.location.pathname;
                    if (specData.skip_effects_domains && specData.skip_effects_domains.includes(host)) skipEffects = true;
                    if (specData.skip_effects_paths && specData.skip_effects_paths.some(p => path.includes(p))) skipEffects = true;
                }
            } catch (err) {}

            const res = await window.leleleFetch(`${MAIN_SITE_URL}/activity_whole.json?t=${Date.now()}`);
            if (!res.ok) return;
            const config = await res.json();

            const now = new Date();
            let isActive = config.forceEnable || false;

            if (!isActive && config.specialPeriod) {
                const start = parseLocalDate(config.specialPeriod.start);
                const end = endOfLocalDay(parseLocalDate(config.specialPeriod.end));
                if (start && end && now >= start && now <= end) isActive = true;
            }

            if (!isActive && config.yearlyPeriod) {
                const currentYear = now.getFullYear();
                const startStr = `${currentYear}-${config.yearlyPeriod.start}`;
                let endStr = `${currentYear}-${config.yearlyPeriod.end}`;
                const start = parseLocalDate(startStr);
                let end = endOfLocalDay(parseLocalDate(endStr));
                if (start && end && end < start) {
                    end = endOfLocalDay(parseLocalDate(`${currentYear + 1}-${config.yearlyPeriod.end}`));
                }
                if (start && end && now >= start && now <= end) isActive = true;
            }

            if (!isActive) return;

            document.documentElement.classList.add('activity-mode');

            let hasFavicon = false;
            document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach(favicon => {
                favicon.href = config.assets.favicon;
                hasFavicon = true;
            });
            if (!hasFavicon) {
                const link = document.createElement('link');
                link.rel = 'icon';
                link.href = config.assets.favicon;
                document.head.appendChild(link);
            }

            setTimeout(() => {
                document.querySelectorAll('img').forEach(img => {
                    if (img.src.includes('lelelegame') && !img.src.includes('-winter')) {
                        const original = img.src;
                        img.addEventListener('error', () => { img.src = original; });
                        img.src = config.assets.logo;
                    }
                });
            }, 100);

            if (skipEffects) return; 

            if (!isGamePage) {
                const style = document.createElement('style');
                const bgUrl = config.assets.background;
                style.innerHTML = `
                    html.activity-mode body {
                        background: linear-gradient(rgba(255,255,255,0.04), rgba(255,255,255,0.04)), url('${bgUrl}') no-repeat center center fixed !important;
                        background-size: cover !important;
                    }
                    html.dark-mode.activity-mode body {
                        background: linear-gradient(rgba(15,23,42,0.8), rgba(15,23,42,0.8)), url('${bgUrl}') no-repeat center center fixed !important;
                        background-size: cover !important;
                    }
                `;
                document.head.appendChild(style);
            }

            const controlsBar = document.querySelector('.controls-inline, .controls');
            if (document.getElementById('gamesGrid') && controlsBar && !document.querySelector('.activity-banner-container')) {
                const bannerDiv = document.createElement('div');
                bannerDiv.className = 'activity-banner-container';

                const placeholder = document.createElement('div');
                placeholder.className = 'activity-banner-placeholder';
                placeholder.textContent = tr('您的地区有点偏远，冬日气氛正在赶来的路上', 'You seem a little remote — the winter vibe is on its way.');

                const bannerImg = document.createElement('img');
                bannerImg.src = config.assets.banner;
                bannerImg.alt = tr('冬日活动 Banner', 'Winter activity banner');
                // 不用 loading=lazy：隐藏元素上懒加载可能不触发下载，一直卡在占位态；
                // 保留 fetchPriority=low 让它低优先级、不抢占首屏关键资源。
                bannerImg.fetchPriority = 'low';
                // 注意：不能用 display:none 隐藏——隐藏图浏览器不发起请求，onload 永不触发，会卡死在占位态。
                // 用 visibility:hidden：保留布局且仍会下载图片，加载成功后再显示。
                bannerImg.style.visibility = 'hidden';
                bannerImg.addEventListener('load', () => {
                    placeholder.style.display = 'none';
                    bannerImg.style.visibility = 'visible';
                });
                bannerImg.addEventListener('error', () => { bannerImg.remove(); });

                bannerDiv.appendChild(placeholder);
                bannerDiv.appendChild(bannerImg);
                controlsBar.parentNode.insertBefore(bannerDiv, controlsBar.nextSibling);
            }

            if (!document.querySelector('.activity-sticker')) {
                const makeSticker = (src, cls) => {
                    const img = document.createElement('img');
                    img.src = src;
                    img.className = 'activity-sticker ' + cls;
                    img.alt = '';
                    // 不用 loading=lazy：隐藏元素上懒加载可能不触发下载；保留低优先级。
                    img.fetchPriority = 'low';
                    img.addEventListener('error', () => { img.remove(); });
                    return img;
                };
                document.body.appendChild(makeSticker(config.assets.snowman, 'snowman'));
                document.body.appendChild(makeSticker(config.assets.tree, 'tree'));
            }

            if (config.enableSnowfall) initSnowfall();

        } catch (e) {}
    }

    // 雪花：改用 CSS 合成层动画。
    // 旧实现是整屏 fixed canvas，每帧 clearRect 全屏重绘再画点；在低端机 / 集成显卡上
    // 持续占满合成带宽，表现为整页持续微闪（2017 款 MacBook Air 上尤其明显）。
    // 现在只挂一层 pointer-events:none 的容器，每片雪花是纯 transform 动画，
    // 由合成器在 GPU 上跑，不占主线程，也没有逐帧全屏清屏。
    function initSnowfall() {
        if (document.getElementById('snowfall-layer')) return;
        // 系统开了「减少动效」就不画
        try {
            if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        } catch (e) {}
        // 兜底：SW 缓存里可能还留着旧版 canvas 节点，一并清掉
        var staleCanvas = document.getElementById('snowfall-canvas');
        if (staleCanvas) staleCanvas.remove();

        var layer = document.createElement('div');
        layer.id = 'snowfall-layer';
        layer.setAttribute('aria-hidden', 'true');
        var count = window.innerWidth < 768 ? 24 : 48;
        var frag = document.createDocumentFragment();
        for (var i = 0; i < count; i++) {
            var f = document.createElement('i');
            f.className = 'snowflake';
            var size = (1.8 + Math.random() * 3).toFixed(1);
            f.style.width = size + 'px';
            f.style.height = size + 'px';
            f.style.left = (Math.random() * 100).toFixed(2) + '%';
            f.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
            f.style.animationDuration = (9 + Math.random() * 9).toFixed(1) + 's';
            f.style.animationDelay = '-' + (Math.random() * 18).toFixed(1) + 's';
            f.style.setProperty('--drift', ((Math.random() * 2 - 1) * 30).toFixed(0) + 'px');
            frag.appendChild(f);
        }
        layer.appendChild(frag);
        document.body.appendChild(layer);
    }

    // ==================== Footer 注入逻辑 ====================
    function injectFooter() {
        if (isEmbedMode) return; // play.html 内嵌：不要站点页脚（截图里底部那条版权栏）
        const existingFooter = document.querySelector('.common-footer');
        if (existingFooter) existingFooter.remove();
        
        const lang = getLang();
        const suffix = lang === 'en' ? '?lang=en' : '';
        // 合集页英文为独立静态文件（-en.html），其余页面走 ?lang=en
        const col = (slug) => MAIN_SITE_URL + `/collections/${slug}${lang === 'en' ? '-en' : ''}.html`;

        const footer = document.createElement('footer');
        footer.className = 'common-footer';
        footer.innerHTML = `
            © 2026 <span class="${lang === 'zh' ? 'zh-inline' : 'en-inline'}">了了了岭工作室 · 了了了游</span><span class="${lang === 'zh' ? 'en-inline' : 'zh-inline'}">Leleleling Studio · lelele Game</span> ｜
            <a href="${MAIN_SITE_URL}/game_rules.html${suffix}">${lang === 'zh' ? '游戏守则' : 'Rules'}</a> ｜
            <a href="${MAIN_SITE_URL}/user_agreement.html${suffix}">${lang === 'zh' ? '用户协议' : 'User Agreement'}</a> ｜
            <a href="${MAIN_SITE_URL}/privacy.html${suffix}">${lang === 'zh' ? '隐私政策' : 'Privacy'}</a> ｜
            <a href="${MAIN_SITE_URL}/terms.html${suffix}">${lang === 'zh' ? '服务条款' : 'Terms'}</a> ｜
            <a href="${MAIN_SITE_URL}/copyright.html${suffix}">${lang === 'zh' ? '版权投诉' : 'Copyright'}</a> ｜
            <a href="${col('casual')}">${lang === 'zh' ? '休闲合集' : 'Casual'}</a> ｜
            <a href="${col('puzzle')}">${lang === 'zh' ? '益智合集' : 'Puzzle'}</a> ｜
            <a href="${col('action')}">${lang === 'zh' ? '动作合集' : 'Action'}</a> ｜            <a href="https://pages.leleleling.site/?ref=lelele-game" target="_blank" rel="noopener">${lang === 'zh' ? '作品想发到网上？试试 LelelePages' : 'Put your page online with LelelePages'}</a>
        `;
        
        const oldFooter = document.querySelector('footer:not(.common-footer)');
        if (oldFooter) oldFooter.replaceWith(footer);
        else document.body.appendChild(footer);
    }

    // ==================== 悬浮工具注入 ====================
    function injectFloatingTools() {
        if (isGamePage) return;
        if (document.querySelector('.common-float-tools')) return;
        
        const container = document.createElement('div');
        container.className = 'common-float-tools';
        container.innerHTML = `
            <button class="common-float-btn" id="commonBtnFeedback" data-tooltip="意见反馈">💬</button>
            <button class="common-float-btn" id="commonBtnTop" data-tooltip="回到顶部">⬆️</button>
        `;
        document.body.appendChild(container);

        const btnTop = document.getElementById('commonBtnTop');
        const btnFeedback = document.getElementById('commonBtnFeedback');
        btnFeedback.classList.add('show');

        window.addEventListener('scroll', () => {
            if (window.scrollY > 300) btnTop.classList.add('show');
            else btnTop.classList.remove('show');
        });
        btnTop.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });

        btnFeedback.onclick = () => {
            const lang = getLang();
            const tallyId = lang === 'en' ? TALLY_FEEDBACK_ID_EN : TALLY_FEEDBACK_ID_ZH;
            if (typeof Tally !== 'undefined') {
                Tally.openPopup(tallyId);
            } else {
                const script = document.createElement('script');
                script.src = 'https://tally.so/widgets/embed.js';
                script.onload = () => { if (typeof Tally !== 'undefined') Tally.openPopup(tallyId); };
                script.onerror = () => { alert(lang === 'en' ? 'Failed to load feedback form.' : '反馈表单加载失败，请检查网络。'); };
                document.body.appendChild(script);
            }
        };

        updateFloatingTooltips();
    }

    function updateFloatingTooltips() {
        const lang = getLang();
        const fbBtn = document.getElementById('commonBtnFeedback');
        const topBtn = document.getElementById('commonBtnTop');
        if (fbBtn) fbBtn.setAttribute('data-tooltip', lang === 'en' ? 'Feedback' : '意见反馈');
        if (topBtn) topBtn.setAttribute('data-tooltip', lang === 'en' ? 'Back to Top' : '回到顶部');
    }

    // ==================== PWA 安装提示 ====================
    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        setTimeout(() => {
            if (!deferredPrompt) return;
            if (localStorage.getItem('lelele_pwa_dismissed') === 'true') return;
            const isEn = getLang() === 'en';
            const pwaBanner = document.createElement('div');
            pwaBanner.className = 'common-pwa-banner';
            pwaBanner.style.cssText = `position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); background: var(--card-bg); backdrop-filter: blur(10px); border: 1px solid var(--card-border); border-radius: 16px; padding: 16px 24px; display: flex; align-items: center; gap: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.1); z-index: 9999; animation: slideUp 0.4s ease; max-width: 90%; width: 400px;`;
            pwaBanner.innerHTML = `
                <div style="font-size: 1.8rem;">📱</div>
                <div style="flex: 1; text-align: left;">
                    <div style="font-weight: 700; color: var(--text-main); font-size: 1rem; margin-bottom: 4px;">${isEn ? 'Install lelele Game' : '安装了了了游'}</div>
                    <div style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.4;">${isEn ? 'Add to home screen for a better experience.' : '添加到主屏幕，享受更沉浸的体验。'}</div>
                </div>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <button id="pwaInstallBtn" style="background: var(--primary); color: #fff; border: none; padding: 6px 12px; border-radius: 20px; font-weight: 600; cursor: pointer; font-size: 0.85rem;">${isEn ? 'Install' : '立即安装'}</button>
                    <button id="pwaCloseBtn" style="background: transparent; color: var(--text-muted); border: none; padding: 4px; cursor: pointer; font-size: 0.8rem;">${isEn ? 'Dismiss' : '下次再说'}</button>
                </div>
            `;
            document.body.appendChild(pwaBanner);
            document.getElementById('pwaInstallBtn').addEventListener('click', () => {
                pwaBanner.remove();
                if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.then(() => { deferredPrompt = null; }); }
            });
            document.getElementById('pwaCloseBtn').addEventListener('click', () => {
                pwaBanner.remove();
                localStorage.setItem('lelele_pwa_dismissed', 'true');
            });
        }, 60000);
    });

// ==================== 公告核心逻辑 ====================
    // 2026-12-04 重构（旧版反复提示的根因：只有点「前往首页查看」才写已读、
    // 已读状态还被两套 key 分裂成 lelele_read_announcements / leleleAnnounceRead，
    // 加上关闭只保 24 小时，等于每天都会重新判定「有未读」）：
    //   1) 状态统一收敛到一个 localStorage key（lelele_ann_state_v2）；
    //   2) 「关闭」按剩余有效期给冷却：剩余 ≥4 天关 3 天，≤3 天关 1 天，过期不再提；
    //   3) 右上角小提示条只挂最新一条未读公告，正文 3 行渐隐 + 模糊；
    //   4) 大弹窗改成「当前公告 / 历史公告」双标签 + 左列表右正文，打开即清空未读。
    let allValidAnnouncements = [];
    let allExpiredAnnouncements = [];

    const ANN_STATE_KEY = 'lelele_ann_state_v2';
    const ANN_COOL_LONG = 3 * 24 * 60 * 60 * 1000;   // 剩余 ≥4 天：关掉 3 天后再提
    const ANN_COOL_SHORT = 1 * 24 * 60 * 60 * 1000;  // 剩余 ≤3 天：关掉 1 天后再提
    const ANN_NEW_WINDOW = 14 * 24 * 60 * 60 * 1000; // 发布 14 天内才算「新公告」
    const ANN_SESSION_KEY = 'lelele_ann_toast_session';

    function getAnnState() {
        let st = null;
        try { st = JSON.parse(localStorage.getItem(ANN_STATE_KEY) || 'null'); } catch (e) { st = null; }
        if (!st || typeof st !== 'object') st = {};
        if (!Array.isArray(st.read)) st.read = [];
        if (!st.dismissed || typeof st.dismissed !== 'object') st.dismissed = {};
        return st;
    }
    function setAnnState(st) {
        try { localStorage.setItem(ANN_STATE_KEY, JSON.stringify(st)); } catch (e) {}
    }
    function annMarkRead(ids) {
        const st = getAnnState();
        let changed = false;
        (ids || []).forEach(id => {
            if (id && st.read.indexOf(id) < 0) { st.read.push(id); changed = true; }
        });
        if (changed) setAnnState(st);
        return st;
    }
    function annDismiss(id) {
        if (!id) return;
        const st = getAnnState();
        st.dismissed[id] = Date.now();
        setAnnState(st);
    }
    function annCooling(item, st) {
        const t = (st || getAnnState()).dismissed[item.id];
        if (!t) return false;
        const exp = parseLocalDate(item.expireDate);
        const left = exp ? exp.getTime() - Date.now() : 0;
        return (Date.now() - t) < (left >= 4 * 86400000 ? ANN_COOL_LONG : ANN_COOL_SHORT);
    }
    function pickAnnTitle(item) {
        const isEn = getLang() === 'en';
        return (isEn ? (item.title_en || item.title_zh) : (item.title_zh || item.title_en)) || item.title || '';
    }
    function pickAnnContent(item) {
        const isEn = getLang() === 'en';
        return (isEn ? (item.content_en || item.content_zh) : (item.content_zh || item.content_en)) || item.content || '';
    }
    function annByPublishDesc(a, b) {
        const pa = parseLocalDate(a.publishDate), pb = parseLocalDate(b.publishDate);
        return (pb ? pb.getTime() : 0) - (pa ? pa.getTime() : 0);
    }

    async function initAnnouncements() {
        if (isEmbedMode) return; // play.html 内嵌：公告不要盖住游戏
        try {
            const res = await window.leleleFetch(`${MAIN_SITE_URL}/announcements.json`);
            if (!res.ok) return;
            const allData = await res.json();
            const today = new Date().setHours(0, 0, 0, 0);

            const valid = [], expired = [];
            allData.forEach(item => {
                const pub = parseLocalDate(item.publishDate);
                const exp = parseLocalDate(item.expireDate);
                if (!pub || !exp) return;
                if (pub.getTime() > today) return; // 还没到发布日
                (exp.getTime() >= today ? valid : expired).push(item);
            });
            allValidAnnouncements = valid.sort(annByPublishDesc);
            allExpiredAnnouncements = expired.sort(annByPublishDesc);

            // 冷启动 / 老版本迁移：只把「最新一条」留作未读，其余静默标已读。
            // 避免升级后一次性把 15 条长期有效的制度公告全当成新消息轰炸用户。
            let st = getAnnState();
            if (!st.seeded) {
                const legacy = getStorage('lelele_read_announcements', []);
                const base = Array.isArray(legacy) ? legacy.slice() : [];
                allValidAnnouncements.forEach((a, i) => {
                    if (i > 0 && base.indexOf(a.id) < 0) base.push(a.id);
                });
                st.read = base;
                st.seeded = true;
                setAnnState(st);
                // 清理旧版散落的 key，避免以后又被它们影响判断
                try {
                    localStorage.removeItem('lelele_read_announcements');
                    localStorage.removeItem('lelele_ann_modal_cache');
                    localStorage.removeItem('leleleAnnounceRead');
                } catch (e) {}
            }

            renderIndexAnnouncements();
            maybeShowAnnToast();

            // 只在页面重新可见时重绘首页卡片，不在后台轮询
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState !== 'visible') return;
                renderIndexAnnouncements();
            });
        } catch (e) {}
    }

    // ---------- 首页公告卡片 ----------
    function renderIndexAnnouncements() {
        const listEl = document.getElementById('announcementsList');
        if (!listEl) return;
        const container = document.getElementById('announcementsContainer');
        if (container) container.style.display = 'block';

        const st = getAnnState();
        const shown = allValidAnnouncements.filter(item => !annCooling(item, st)).slice(0, 3);
        const lang = getLang();

        if (shown.length) {
            listEl.innerHTML = shown.map(item => {
                // id 会进内联 onclick 的字符串字面量，只保留安全字符
                const safeId = String(item.id || '').replace(/[^A-Za-z0-9_-]/g, '');
                return `
                    <div class="announce-card" data-id="${escapeHtml(String(item.id))}">
                        <button class="announce-close" aria-label="${lang === 'en' ? 'Close' : '关闭'}" onclick="window.closeGlobalAnnounce('${safeId}', this)">×</button>
                        <div class="announce-top">
                            <div class="announce-name">${escapeHtml(pickAnnTitle(item))}</div>
                            <div class="announce-date">${escapeHtml(item.publishDate)}</div>
                        </div>
                        <button class="announce-detail-btn" onclick="window.openAnnounceDetail('${safeId}')">${lang === 'en' ? 'View Details ➔' : '查看详情 ➔'}</button>
                    </div>
                `;
            }).join('');
        } else {
            listEl.innerHTML = `<div class="empty-announce-box"><span class="zh-inline">暂时没有新公告，或者公告已经被您全部关上啦。</span><span class="en-inline">No new announcements, or you have closed all of them.</span></div>`;
        }

        let viewAllBtn = document.getElementById('commonViewAllBtn');
        if (allValidAnnouncements.length || allExpiredAnnouncements.length) {
            if (!viewAllBtn) {
                viewAllBtn = document.createElement('button');
                viewAllBtn.id = 'commonViewAllBtn';
                viewAllBtn.className = 'common-btn-view-all';
                viewAllBtn.onclick = () => openAllAnnounceModal();
                listEl.parentNode.appendChild(viewAllBtn);
            }
            viewAllBtn.innerHTML = lang === 'en' ? 'View All Announcements ➔' : '查看全部公告 ➔';
            viewAllBtn.style.display = 'inline-flex';
        } else if (viewAllBtn) {
            viewAllBtn.style.display = 'none';
        }
    }

    window.closeGlobalAnnounce = function (id, btnEl) {
        const card = btnEl && btnEl.closest ? btnEl.closest('.announce-card') : null;
        if (card) card.style.display = 'none';
        annDismiss(id);
    };

    // 首页卡片「查看详情」：统一进大弹窗并定位到这一条
    window.openAnnounceDetail = function (id) {
        openAllAnnounceModal(id);
    };

    // ---------- 右上角小提示条 ----------
    function hideAnnToast() {
        const el = document.getElementById('llAnnToast');
        if (!el) return;
        el.classList.remove('show');
        setTimeout(() => el.remove(), 220);
    }

    function maybeShowAnnToast() {
        if (isEmbedMode) return;
        if (document.getElementById('llAnnToast')) return;
        try { if (sessionStorage.getItem(ANN_SESSION_KEY) === '1') return; } catch (e) {}

        const st = getAnnState();
        const now = Date.now();
        const cand = allValidAnnouncements.find(item => {
            if (st.read.indexOf(item.id) >= 0) return false;
            if (annCooling(item, st)) return false;
            const pub = parseLocalDate(item.publishDate);
            if (!pub || now - pub.getTime() > ANN_NEW_WINDOW) return false;
            return true;
        });
        if (!cand) return;
        try { sessionStorage.setItem(ANN_SESSION_KEY, '1'); } catch (e) {}
        setTimeout(() => showAnnToast(cand), 1200);
    }

    function showAnnToast(item) {
        if (document.getElementById('llAnnToast')) return;
        if (document.getElementById('commonAllAnnounceModal')) return;
        const isEn = getLang() === 'en';
        const el = document.createElement('div');
        el.className = 'll-ann-toast';
        el.id = 'llAnnToast';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-live', 'polite');
        el.innerHTML = `
            <div class="ll-ann-toast-head">
                <span class="ll-ann-toast-badge">📢 ${isEn ? 'New announcement' : '有新公告'}</span>
                <button type="button" class="ll-ann-toast-x" aria-label="${isEn ? 'Close' : '关闭'}">×</button>
            </div>
            <div class="ll-ann-toast-title">${escapeHtml(pickAnnTitle(item))}</div>
            <div class="ll-ann-toast-preview">${escapeHtml(pickAnnContent(item))}</div>
            <div class="ll-ann-toast-actions">
                <button type="button" class="ll-ann-btn primary">${isEn ? 'Read full announcement' : '查看完整公告'}</button>
                <button type="button" class="ll-ann-btn ghost">${isEn ? 'Close' : '关闭'}</button>
            </div>
        `;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));

        const closeIt = (dismiss) => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 220);
            if (dismiss) annDismiss(item.id);
        };
        el.querySelector('.ll-ann-toast-x').onclick = () => closeIt(true);
        el.querySelector('.ll-ann-btn.ghost').onclick = () => closeIt(true);
        el.querySelector('.ll-ann-btn.primary').onclick = () => {
            annMarkRead([item.id]);
            closeIt(false);
            setTimeout(() => openAllAnnounceModal(item.id), 140);
        };
    }

    // ---------- 大弹窗：当前公告 / 历史公告 + 左列表右正文 ----------
    function openAllAnnounceModal(focusId) {
        hideAnnToast();
        const old = document.getElementById('commonAllAnnounceModal');
        if (old) old.remove();

        // 打开即清空未读；本次实例内用打开瞬间的快照支撑「未读」筛选，
        // 这样用户还能回头看看刚才是哪几条是新的。
        const stBefore = getAnnState();
        const unreadSnapshot = allValidAnnouncements.filter(a => stBefore.read.indexOf(a.id) < 0).map(a => a.id);
        annMarkRead(allValidAnnouncements.map(a => a.id));

        const isEn = getLang() === 'en';
        let tab = 'current';
        let filter = 'all';

        const overlay = document.createElement('div');
        overlay.className = 'common-modal-overlay active';
        overlay.id = 'commonAllAnnounceModal';
        overlay.innerHTML = `
            <div class="common-modal ll-ann-modal">
                <button class="common-modal-close" aria-label="${isEn ? 'Close' : '关闭'}">×</button>
                <div class="ll-ann-modal-head">
                    <div class="ll-ann-modal-title">📢 ${isEn ? 'Announcements' : '公告'}</div>
                    <div class="ll-ann-tabs">
                        <button type="button" class="ll-ann-tab active" data-tab="current">${isEn ? 'Current' : '当前公告'}<span class="ll-ann-count">${allValidAnnouncements.length}</span></button>
                        <button type="button" class="ll-ann-tab" data-tab="history">${isEn ? 'Archive' : '历史公告'}<span class="ll-ann-count">${allExpiredAnnouncements.length}</span></button>
                    </div>
                    <div class="ll-ann-filters">
                        <button type="button" class="announce-filter-btn active" data-af="all">${isEn ? 'All' : '全部'}</button>
                        <button type="button" class="announce-filter-btn" data-af="unread">${isEn ? 'Unread' : '未读'}</button>
                    </div>
                </div>
                <div class="common-announce-all-box">
                    <div class="common-announce-sidebar" id="commonAnnounceSidebar"></div>
                    <div class="common-announce-detail-area" id="commonAnnounceDetail"></div>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        const sidebar = overlay.querySelector('#commonAnnounceSidebar');
        const detail = overlay.querySelector('#commonAnnounceDetail');
        const filters = overlay.querySelector('.ll-ann-filters');
        let listData = [];
        let activeIndex = -1;

        const currentSource = () => {
            let arr = allValidAnnouncements.slice();
            if (filter === 'unread') arr = arr.filter(a => unreadSnapshot.indexOf(a.id) >= 0);
            return arr;
        };

        const renderDetail = (index) => {
            activeIndex = index;
            const item = listData[index];
            if (!item) { detail.innerHTML = ''; return; }
            // 正文允许少量 HTML（a/b/p 等，由 sanitize 白名单把关），所以这里不能先整体转义
            const content = String(pickAnnContent(item) || '').replace(/\n/g, '<br>');
            const meta = isEn
                ? `${escapeHtml(item.publishDate || '')}${item.expireDate ? ' · until ' + escapeHtml(item.expireDate) : ''}`
                : `${escapeHtml(item.publishDate || '')}${item.expireDate ? ' · 有效至 ' + escapeHtml(item.expireDate) : ''}`;
            const ended = tab === 'history' ? `<span class="ll-ann-ended">${isEn ? 'Ended' : '已结束'}</span>` : '';
            detail.innerHTML = `
                <h3 class="ll-ann-detail-title">${escapeHtml(pickAnnTitle(item))}</h3>
                <div class="ll-ann-detail-meta">${meta}${ended}</div>
                <div class="common-announce-detail-content">${sanitizeAnnouncementHtml(content)}</div>
            `;
            promoteLsfpImages(detail);
            if (window.LeleleLsfp) window.LeleleLsfp.hydrate(detail);
            detail.scrollTop = 0;
        };

        const renderList = (preferId) => {
            listData = tab === 'current' ? currentSource() : allExpiredAnnouncements.slice();
            const showDot = tab === 'current';
            if (!listData.length) {
                sidebar.innerHTML = `<div class="ll-ann-empty">${isEn ? 'Nothing here.' : '这里暂无公告。'}</div>`;
                detail.innerHTML = `<div class="ll-ann-empty">${isEn ? 'Nothing here.' : '这里暂无公告。'}</div>`;
                activeIndex = -1;
                return;
            }
            const target = preferId ? listData.findIndex(a => a.id === preferId) : 0;
            const sel = target >= 0 ? target : 0;
            sidebar.innerHTML = listData.map((item, i) => `
                <div class="common-announce-menu-item${i === sel ? ' active' : ''}" data-index="${i}">
                    <div class="common-announce-menu-title">${showDot && unreadSnapshot.indexOf(item.id) >= 0 ? '<span class="ll-ann-dot" aria-hidden="true"></span>' : ''}${escapeHtml(pickAnnTitle(item))}</div>
                    <div class="common-announce-menu-date">${escapeHtml(item.publishDate || '')}${tab === 'history' ? (isEn ? ' · Ended' : ' · 已结束') : ''}</div>
                </div>
            `).join('');
            renderDetail(sel);
            sidebar.scrollTop = 0;
        };

        overlay.querySelectorAll('.ll-ann-tab').forEach(btn => {
            btn.onclick = () => {
                if (btn.classList.contains('active')) return;
                overlay.querySelectorAll('.ll-ann-tab').forEach(b => b.classList.toggle('active', b === btn));
                tab = btn.getAttribute('data-tab');
                // 「未读」只对当前公告有意义，切到历史时禁用
                filters.style.display = tab === 'current' ? '' : 'none';
                renderList();
            };
        });

        filters.addEventListener('click', (e) => {
            const b = e.target.closest('[data-af]');
            if (!b) return;
            filter = b.getAttribute('data-af');
            filters.querySelectorAll('[data-af]').forEach(x => x.classList.toggle('active', x === b));
            renderList();
        });

        sidebar.addEventListener('click', (e) => {
            const item = e.target.closest('.common-announce-menu-item');
            if (!item) return;
            const idx = parseInt(item.getAttribute('data-index'), 10);
            if (isNaN(idx)) return;
            sidebar.querySelectorAll('.common-announce-menu-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            renderDetail(idx);
        });

        const close = () => {
            overlay.classList.remove('active');
            setTimeout(() => overlay.remove(), 180);
            document.removeEventListener('keydown', onKey);
        };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        overlay.querySelector('.common-modal-close').onclick = close;
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
        document.addEventListener('keydown', onKey);

        renderList(focusId);
    }

    // ==================== 浮动灵动岛（2026-11-30） ====================
    // 设计要点（对齐 Apple 官网观感，同时修掉旧版的两个硬伤）：
    //  1) position:fixed，永不参与文档流 → 无论展开/收起/出现/消失，都不会让内容跳动；
    //  2) 迟滞阈值 + 冷却，避免来回抽；出现时上滑淡入，消失时上滑淡出；
    //  3) 实时高斯模糊：按滚动速度动态调 --lg-blur（14→26px），静止回归 18px；
    //  4) 液态玻璃：多层渐变 + 边缘高光 + saturate，明暗主题各自一套底色；
    //  5) 展开按钮把岛变成两行，第二行放「第二重要」按钮（文档/工作室/设置/关于/支持/推荐/随机/语言）。
    function initFloatingIsland() {
        if (!(document.body && document.querySelector('.top-bar'))) return;
        if (document.getElementById('lgIsland')) return;

        var zh = (typeof getLang === 'function' ? getLang() !== 'en' : true);
        var island = document.createElement('div');
        island.id = 'lgIsland';
        island.className = 'lg-island';
        island.setAttribute('role', 'navigation');
        island.setAttribute('aria-label', zh ? '快捷导航' : 'Quick navigation');
        island.innerHTML = [
            '<div class="lg-island-row">',
            '  <a class="lg-island-logo" href="/index.html" aria-label="' + (zh ? '回到首页' : 'Home') + '"><img src="/lelelegame.svg" alt=""></a>',
            '  <a class="lg-island-title" href="/index.html"><span class="zh-inline">了了了游</span><span class="en-inline">lelele Game</span></a>',
            '  <button type="button" class="lg-island-btn lg-island-search" aria-label="' + (zh ? '搜索' : 'Search') + '">🔍</button>',
            '  <button type="button" class="lg-island-btn lg-island-submit" aria-label="' + (zh ? '投稿' : 'Submit') + '">✉️</button>',
            '  <button type="button" class="lg-island-btn lg-island-expand" aria-expanded="false" aria-controls="lgIslandMore" aria-label="' + (zh ? '展开更多' : 'More') + '"><span class="lg-island-chev">⌄</span></button>',
            '</div>',
            '<div class="lg-island-more" id="lgIslandMore">',
            '  <a class="lg-chip" href="/docs.html"><span class="zh-inline">📖 文档</span><span class="en-inline">📖 Docs</span></a>',
            '  <a class="lg-chip" href="https://leleleling.site/index.html" target="_blank" rel="noopener noreferrer"><span class="zh-inline">🏠 工作室</span><span class="en-inline">🏠 Studio</span></a>',
            '  <button type="button" class="lg-chip lg-chip-settings"><span class="zh-inline">⚙️ 设置</span><span class="en-inline">⚙️ Settings</span></button>',
            '  <button type="button" class="lg-chip lg-chip-recommend"><span class="zh-inline">🎯 推荐游戏</span><span class="en-inline">🎯 Recommend</span></button>',
            '  <button type="button" class="lg-chip lg-chip-random"><span class="zh-inline">🎲 随机游玩</span><span class="en-inline">🎲 Random</span></button>',
            '  <a class="lg-chip" href="/about.html"><span class="zh-inline">ℹ️ 关于</span><span class="en-inline">ℹ️ About</span></a>',
            '  <a class="lg-chip" href="https://leleleling.site/support.html" target="_blank" rel="noopener noreferrer"><span class="zh-inline">❤️ 支持我们</span><span class="en-inline">❤️ Support</span></a>',
            '  <button type="button" class="lg-chip lg-chip-lang"><span class="zh-inline">🌐 English</span><span class="en-inline">🌐 中文</span></button>',
            '</div>'
        ].join('');
        document.body.appendChild(island);

        var more = island.querySelector('#lgIslandMore');
        var expandBtn = island.querySelector('.lg-island-expand');
        var searching = false;
        var inlineInput = null;

        function setExpanded(on) {
            island.classList.toggle('is-expanded', on);
            expandBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
            island.querySelector('.lg-island-chev').textContent = on ? '⌃' : '⌄';
        }
        expandBtn.addEventListener('click', function () {
            setExpanded(!island.classList.contains('is-expanded'));
        });

        // 搜索：岛内就地出现输入框（不跳回页面顶部，避免「岛消失 + 页面跳」）
        island.querySelector('.lg-island-search').addEventListener('click', function () {
            if (searching) { closeSearch(); return; }
            searching = true;
            setExpanded(false);
            inlineInput = document.createElement('input');
            inlineInput.type = 'search';
            inlineInput.className = 'lg-island-input';
            inlineInput.placeholder = zh ? '搜索游戏名 / 分类 / 作者' : 'Search games / category / author';
            inlineInput.setAttribute('aria-label', zh ? '站内搜索' : 'Search the site');
            var title = island.querySelector('.lg-island-title');
            title.style.display = 'none';
            island.querySelector('.lg-island-row').insertBefore(inlineInput, island.querySelector('.lg-island-search'));
            setTimeout(function () { inlineInput.focus(); }, 260);
            this.textContent = '×';
            this.setAttribute('aria-label', zh ? '关闭搜索' : 'Close search');
            var self = this;
            inlineInput.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') { e.preventDefault(); closeSearch(); return; }
                if (e.key !== 'Enter') return;
                e.preventDefault();
                var q = inlineInput.value.trim();
                if (!q) return;
                // 已经在首页：交回页面内的搜索逻辑，绝不整页刷新
                if (typeof window.__leleleSetSearch === 'function') {
                    window.__leleleSetSearch(q);
                    try {
                        var u = new URL(location.href);
                        u.searchParams.set('q', q);
                        history.replaceState(null, '', u.pathname + u.search + u.hash);
                    } catch (err) {}
                    closeSearch();
                    return;
                }
                window.location.href = '/index.html?q=' + encodeURIComponent(q) + (zh ? '' : '&lang=en');
            });
            function closeSearch() {
                searching = false;
                if (inlineInput) { inlineInput.remove(); inlineInput = null; }
                title.style.display = '';
                self.textContent = '🔍';
                self.setAttribute('aria-label', zh ? '搜索' : 'Search');
            }
            island._lgCloseSearch = closeSearch;
        });

        // 转发到页面原有按钮，避免重复实现业务逻辑
        function clickOriginal(id) {
            var el = document.getElementById(id);
            if (el) { el.click(); return true; }
            return false;
        }
        island.querySelector('.lg-island-submit').addEventListener('click', function () {
            if (!clickOriginal('openSubmitGuide')) window.location.href = '/index.html';
        });
        island.querySelector('.lg-chip-settings').addEventListener('click', function () { clickOriginal('openSettingsBtn'); });
        island.querySelector('.lg-chip-recommend').addEventListener('click', function () { clickOriginal('openRecommendGame'); });
        island.querySelector('.lg-chip-random').addEventListener('click', function () { clickOriginal('randomPlayBtn'); });
        island.querySelector('.lg-chip-lang').addEventListener('click', function () {
            if (typeof setLang === 'function') setLang(zh ? 'en' : 'zh');
        });

        // 明暗主题跟随
        function syncTheme() {
            island.classList.toggle('is-dark', document.documentElement.classList.contains('dark-mode'));
        }
        syncTheme();
        new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        // 出现/消失：迟滞（无冷却，避免快速回滚时卡在岛状态）
        // 渐进morph：从原顶栏高度之后开始淡入，边滚边变透明/变糊/缩小成岛
        var bar = document.querySelector('.top-bar');
        var barH = bar ? bar.getBoundingClientRect().height : 240;
        function recalc() {
            barH = bar ? bar.getBoundingClientRect().height : 240;
            SHOW_AT = Math.max(90, barH - 30);
            HIDE_AT = Math.max(40, SHOW_AT - 90);
        }
        var SHOW_AT = Math.max(90, barH - 30), HIDE_AT = Math.max(40, SHOW_AT - 90);
        var shown = false, lastY = Math.max(0, window.scrollY), ticking = false, morph = 0;

        function applyOn(on) {
            if (on === shown) return;
            shown = on;
            island.classList.toggle('is-on', shown);
            document.body.classList.toggle('lg-island-on', shown);
            if (!shown) {
                setExpanded(false);
                if (island._lgCloseSearch) island._lgCloseSearch();
                island.style.setProperty('--lg-morph', '0');
            }
        }

        function frame() {
            ticking = false;
            var y = Math.max(0, window.scrollY);
            var dy = Math.abs(y - lastY);
            lastY = y;

            // 回到最顶端：无条件复位（这就是「拉到顶还是岛」的修复）
            if (y <= 2) {
                applyOn(false);
                island.style.setProperty('--lg-blur', '10px');
                island.style.setProperty('--lg-morph', '0');
                island.style.setProperty('--lg-a1', '.92');
                island.style.setProperty('--lg-a2', '.78');
                island.style.setProperty('--lg-a3', '.70');
                return;
            }

            if (!shown && y > SHOW_AT) applyOn(true);
            else if (shown && y < HIDE_AT) applyOn(false);

            // 0 → 1：从「刚出现」到「完全收缩成小岛」
            var span = 220;
            morph = Math.max(0, Math.min(1, (y - SHOW_AT) / span));
            island.style.setProperty('--lg-morph', morph.toFixed(3));

            // 越滚越糊：静态 10→22px，快速滚动再叠加速度项（上限 30px）
            var speed = dy > 2 ? Math.min(8, dy / 14) : 0;
            island.style.setProperty('--lg-blur', (10 + 12 * morph + speed).toFixed(1) + 'px');

            // 越滚越透明：白底 alpha 从 .92 收到 .42（糊 + 透 = 玻璃感）
            island.style.setProperty('--lg-a1', (0.92 - 0.50 * morph).toFixed(3));
            island.style.setProperty('--lg-a2', (0.78 - 0.42 * morph).toFixed(3));
            island.style.setProperty('--lg-a3', (0.70 - 0.36 * morph).toFixed(3));
        }
        window.addEventListener('scroll', function () {
            if (!ticking) { ticking = true; requestAnimationFrame(frame); }
        }, { passive: true });
        window.addEventListener('resize', function () { recalc(); frame(); }, { passive: true });
        // 滚动结束后再兜一次：防止某些浏览器（尤其触控板回弹）不发最后一帧
        window.addEventListener('scrollend', function () { frame(); }, { passive: true });

        // 兜底：不支持 backdrop-filter 时用实色，保证可读性
        var supports = CSS.supports && (CSS.supports('backdrop-filter', 'blur(10px)') || CSS.supports('-webkit-backdrop-filter', 'blur(10px)'));
        island.classList.toggle('no-blur', !supports);
        frame();
    }

    // ==================== 灵动岛导航（旧版，4.0.1，已停用） ====================
    // 停用原因：它用「sticky + 高度收缩」做 morph，收缩时元素自己在文档流里让出空间，
    // 内容会被顶上去（用户反馈「一下子收上去，游戏跑到最上面」）。现由 initFloatingIsland()
    // 的固定定位浮层接管：浮层不占文档流，滚动时内容连续，不可能发生跳动。
    function initIslandNav() {
        return; // 见 initFloatingIsland()
        const bar = document.querySelector('.top-bar');
        const actions = document.getElementById('topRightActions');
        if (!bar || !actions) return;
        if (bar.dataset.islandBound) return;
        bar.dataset.islandBound = '1';

        // 复位搜索岛按钮图标
        function resetSearchBtn() {
            const b = actions.querySelector('.island-search-btn');
            if (b) { b.textContent = '🔍'; b.setAttribute('aria-label', getLang() === 'en' ? 'Search' : '搜索'); }
        }

        // 岛模式下的搜索按钮（平时隐藏）：点击在岛内就地展开「搜索岛」，不再跳回页面顶部
        if (!actions.querySelector('.island-search-btn')) {
            const sBtn = document.createElement('button');
            sBtn.type = 'button';
            sBtn.className = 'island-search-btn';
            sBtn.setAttribute('aria-label', getLang() === 'en' ? 'Search' : '搜索');
            sBtn.textContent = '🔍';
            sBtn.addEventListener('click', () => {
                const on = bar.classList.toggle('island-search-mode');
                if (on) {
                    sBtn.textContent = '×';
                    sBtn.setAttribute('aria-label', getLang() === 'en' ? 'Close search' : '关闭搜索');
                    // 等 morph 过渡稳定后再聚焦输入框
                    setTimeout(() => {
                        const si = document.getElementById('searchInput');
                        if (si) { si.focus(); si.scrollIntoView({ block: 'nearest' }); }
                    }, 220);
                } else {
                    resetSearchBtn();
                }
            });
            actions.appendChild(sBtn);
        }

        // Esc 退出搜索岛
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && bar.classList.contains('island-search-mode')) {
                bar.classList.remove('island-search-mode');
                resetSearchBtn();
            }
        });

        // 迟滞阈值 + 冷却，杜绝「滑到某个区间一阵一阵抽」
        const ENTER_THRESHOLD = 220;   // 滚过此高度「以上」才变岛
        const EXIT_THRESHOLD  = 140;   // 滚回此高度「以下」才还原（与进入形成迟滞带）
        const TOGGLE_COOLDOWN = 500;   // 两次切换之间至少间隔 0.5s
        let lastToggle = 0;

        let ticking = false;
        let islandOn = bar.classList.contains('island-mode');
        const update = () => {
            ticking = false;
            const y = window.scrollY;
            let target = islandOn;
            if (!islandOn && y > ENTER_THRESHOLD) target = true;
            else if (islandOn && y < EXIT_THRESHOLD) target = false;
            if (target !== islandOn) {
                const now = Date.now();
                if (now - lastToggle < TOGGLE_COOLDOWN) return; // 冷却期内忽略
                lastToggle = now;
                islandOn = target;
                bar.classList.toggle('island-mode', islandOn);
                // 退出灵动岛时同步收起搜索岛
                if (!islandOn) { bar.classList.remove('island-search-mode'); resetSearchBtn(); }
            }
        };
        window.addEventListener('scroll', () => {
            if (!ticking) { ticking = true; requestAnimationFrame(update); }
        }, { passive: true });
        update();
    }

    // ==================== 「申请认证」按钮门控（仅登录作者可见） ====================
    // 仅已登录且拥有创作者身份（authorlevel>0）的用户可见，文案改为「为自己申请」；
    // 已登录但非创作者显示「成为创作者」引导；未登录则隐藏。普通访客无需看到该入口。
    function initApplyCertGating() {
        const targets = () => document.querySelectorAll('a[href="apply-certification.html"], #lvApplyBtn');
        // 鉴权结果：null=尚未决定；hide=隐藏；show=按标签展示
        let decided = null;
        // 幂等写入：下方 MutationObserver 监听 childList，而 textContent 赋值会替换
        // 全部子节点并产生新的 mutation。若值相同仍无条件重写，回调会不断触发自身，
        // microtask 队列永不排空，页面 CPU 100% 卡死。
        const setText = (node, value) => {
            if (node && value && node.textContent !== value) node.textContent = value;
        };
        const setDisplay = (el, value) => {
            if (el.style.display !== value) el.style.display = value;
        };
        const apply = () => {
            if (!decided) return;
            targets().forEach((el) => {
                if (decided.mode === 'hide') { setDisplay(el, 'none'); return; }
                setDisplay(el, '');
                setText(el.querySelector('.zh-inline'), decided.zh);
                setText(el.querySelector('.en-inline'), decided.en);
            });
        };
        // 先隐藏当前已有入口，避免未登录/非作者看到
        targets().forEach((el) => { el.style.display = 'none'; });
        // 监听动态插入（如 dashboard 的「未认证」提示由 JS 注入）
        if (typeof MutationObserver !== 'undefined') {
            const mo = new MutationObserver(() => apply());
            mo.observe(document.body, { childList: true, subtree: true });
        }
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        supabaseClient.auth.getSession().then(({ data }) => {
            const session = data && data.session;
            if (!session) { decided = { mode: 'hide' }; apply(); return; } // 未登录 → 隐藏
            // 统一身份标准：与登录页/后台/个人中心一致，用 Supabase user.id 对
            // authors/index.json 的 uuid 判断；不再用 profiles.authorlevel/is_author
            // （该字段在 authors.json 不存在，会造成首页和认证入口判定不一致）。
            const decideByAuthors = (authors) => {
                const isAuthor = Array.isArray(authors) && authors.some(a => a.uuid === session.user.id);
                decided = { mode: 'show', zh: isAuthor ? '🏅 为自己申请' : '🏅 成为创作者', en: isAuthor ? '🏅 For Myself' : '🏅 Become Creator' };
                apply();
            };
            if (typeof window.fetchAuthors === 'function') {
                window.fetchAuthors().then(decideByAuthors).catch(() => { decided = { mode: 'hide' }; apply(); });
            } else {
                fetch('authors/index.json', { cache: 'no-store' })
                    .then(r => r.ok ? r.json() : null)
                    .then(decideByAuthors)
                    .catch(() => { decided = { mode: 'hide' }; apply(); });
            }
        }).catch(() => { decided = { mode: 'hide' }; apply(); });
    }

    // ==================== 设置面板 / 自定义背景 / 自定义排版（4.0.1） ====================
    function tr(zh, en) { return getLang() === 'en' ? en : zh; }
    function readJSON(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
    function toast(message, ms) {
        ms = ms || 3200;
        let el = document.getElementById('leleleToast');
        if (!el) { el = document.createElement('div'); el.id = 'leleleToast'; el.className = 'lelele-toast'; document.body.appendChild(el); }
        el.textContent = message; el.classList.add('active');
        clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('active'), ms);
    }

    const ACCENT_PRESETS = ['#4f46e5', '#0071e3', '#0a84ff', '#10b981', '#f59e0b', '#ff375f'];
    const BG_KEY = 'lelele_custom_bg';
    const BG_EXPIRY_DAYS = 14;
    const FONT_KEY = 'lelele_font_scale';
    const THEME_KEY = 'lelele_accent';

    // 作者数据：唯一定义处已移到 boot.js（head 同步加载，dashboard 等页也能用）。
    // 这里只在 boot.js 缺席时提供兼容实现——game/ 子目录页面通过绝对 URL 直接加载
    // common.js、不加载 boot.js，必须保证它们仍能拿到 fetchAuthors。
    // 契约不变：2026-11-14 起唯一权威源是本仓库 /authors/index.json（admin 控制台写入，surge 已退役）。
    // 用同源根绝对路径，保证 game/ 子目录页面也解析正确。以下均为 boot.js 缺席时的等价兼容实现。
    if (typeof window.fetchAuthors !== 'function') {
        window.fetchAuthors = async function () {
            try {
                const r = await window.leleleFetch('/authors/index.json');
                if (r.ok) return await r.json();
            } catch (e) {}
            return null;
        };
    }
    // 首屏即时渲染 / 异步校正接口：同样只在缺席时补一份等价实现
    if (typeof window.fetchAuthorsLocal !== 'function') {
        window.fetchAuthorsLocal = async function () {
            try {
                const r = await window.leleleFetch('/authors/index.json');
                return r.ok ? await r.json() : null;
            } catch (e) { return null; }
        };
    }
    if (typeof window.fetchAuthorsFresh !== 'function') {
        window.fetchAuthorsFresh = async function () {
            try {
                const r = await window.leleleFetch('/authors/index.json?t=' + Date.now());
                return r.ok ? await r.json() : null;
            } catch (e) { return null; }
        };
    }

    // 换色：同时驱动 --primary 与 --accent（站内两类令牌都在用，只改一个会"看起来没用"）
    function applyAccent(color) {
        if (!color) return;
        document.documentElement.style.setProperty('--primary', color);
        document.documentElement.style.setProperty('--accent', color);
    }
    function initAccent() { applyAccent(localStorage.getItem(THEME_KEY)); }

    // 字号：--ui-scale 令牌 + body zoom（站内文本多为 px 定值，zoom 保证立即生效）
    function getFontScale() { const v = parseFloat(localStorage.getItem(FONT_KEY)); return Number.isFinite(v) && v >= 0.85 && v <= 1.3 ? v : 1; }
    function applyFontScale(scale) {
        document.documentElement.style.setProperty('--ui-scale', String(scale));
        if (document.body) document.body.style.zoom = scale === 1 ? '' : String(scale);
    }
    function initFontScale() { applyFontScale(getFontScale()); }

    function removeBgLayer() { const el = document.getElementById('customBgLayer'); if (el) el.remove(); }
    function applyBgLayer(cfg) {
        removeBgLayer();
        const el = document.createElement('div'); el.id = 'customBgLayer';
        const dim = (typeof cfg.dim === 'number') ? cfg.dim : 0.45;
        const dark = document.documentElement.classList.contains('dark-mode');
        el.style.cssText = 'position:fixed;inset:0;z-index:-2;background:#0f172a url(\'' + cfg.dataUrl + '\') center/cover no-repeat;pointer-events:none;';
        if (!cfg.hasBorder) el.style.boxShadow = 'inset 0 0 0 1px rgba(148,163,184,0.22)';
        const overlay = document.createElement('div');
        const rgb = dark ? '15,23,42' : '245,245,247';
        const top = dark ? dim : Math.min(0.9, dim + 0.18);
        const bottom = dark ? Math.min(0.96, dim + 0.2) : 0.94;
        overlay.style.cssText = 'position:absolute;inset:0;background:linear-gradient(180deg, rgba(' + rgb + ',' + top + ') 0%, rgba(' + rgb + ',' + bottom + ') 100%);';
        el.appendChild(overlay); document.body.appendChild(el);
    }
    function analyzeImage(img) {
        const maxW = 1600;
        let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxW / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const s = document.createElement('canvas'); s.width = 64; s.height = 64;
        const sx = s.getContext('2d'); sx.drawImage(c, 0, 0, 64, 64);
        const d = sx.getImageData(0, 0, 64, 64).data;
        const lum = new Float64Array(4096); let sum = 0;
        for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; lum[i >> 2] = l; sum += l; }
        const mean = sum / 4096; let varSum = 0;
        for (let i = 0; i < 4096; i++) varSum += (lum[i] - mean) * (lum[i] - mean);
        const variance = varSum / 4096; let edge = 0;
        for (let y = 1; y < 63; y++) for (let x = 1; x < 63; x++) { const idx = y * 64 + x; const g = Math.abs(lum[idx - 1] - lum[idx + 1]) + Math.abs(lum[idx - 64] - lum[idx + 64]); if (g > 55) edge++; }
        const busy = Math.min(1, (variance / 120) * 1.6 + (edge / 3844) * 2.4);
        const dim = 0.22 + busy * 0.5;
        const get = (x, y) => lum[y * 64 + x];
        const ring = [], inner = [];
        for (let x = 0; x < 64; x++) { ring.push(get(x, 2), get(x, 61)); }
        for (let y = 0; y < 64; y++) { ring.push(get(2, y), get(61, y)); }
        for (let y = 10; y < 54; y++) for (let x = 10; x < 54; x++) inner.push(get(x, y));
        const avg = (a) => a.reduce((s2, v) => s2 + v, 0) / a.length;
        const sd = (a, m) => { let s2 = 0; for (const v of a) s2 += (v - m) * (v - m); return Math.sqrt(s2 / a.length); };
        const rAvg = avg(ring), iAvg = avg(inner);
        const hasBorder = Math.abs(rAvg - iAvg) > 22 && sd(ring, rAvg) < sd(inner, iAvg) * 1.4;
        return { dim, hasBorder, canvas: c };
    }
    function processCustomBg(file) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type || file.type.indexOf('image/') !== 0) return reject(new Error(tr('请上传图片文件', 'Please upload an image')));
            const reader = new FileReader();
            reader.onerror = () => reject(new Error(tr('读取失败', 'Failed to read file')));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error(tr('图片解析失败', 'Failed to decode image')));
                img.onload = () => {
                    try {
                        const r = analyzeImage(img);
                        const maxE = 1600; const sc = Math.min(1, maxE / Math.max(r.canvas.width, r.canvas.height));
                        const out = document.createElement('canvas'); out.width = Math.round(r.canvas.width * sc); out.height = Math.round(r.canvas.height * sc);
                        out.getContext('2d').drawImage(r.canvas, 0, 0, out.width, out.height);
                        const dataUrl = out.toDataURL('image/jpeg', 0.82);
                        const cfg = { dataUrl, hasBorder: r.hasBorder, dim: r.dim, setAt: Date.now() };
                        try { localStorage.setItem(BG_KEY, JSON.stringify(cfg)); } catch (e2) { reject(new Error(tr('本地存储空间不足', 'Local storage is full'))); return; }
                        applyBgLayer(cfg); resolve(cfg);
                    } catch (e3) { reject(e3); }
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }
    function initCustomBg() {
        const cfg = readJSON(BG_KEY);
        if (!cfg || !cfg.dataUrl) return;
        if (Date.now() - cfg.setAt > BG_EXPIRY_DAYS * 864e5) {
            try { localStorage.removeItem(BG_KEY); } catch (e) {}
            removeBgLayer();
            toast(tr('自定义背景已 14 天到期，已恢复默认背景', 'Your custom background expired (14 days) and was reset'));
            return;
        }
        applyBgLayer(cfg);
    }
    function clearCustomBg() { try { localStorage.removeItem(BG_KEY); } catch (e) {} removeBgLayer(); toast(tr('已恢复默认背景', 'Default background restored')); }

    // ==================== 外观模式：跟随系统 / 浅色 / 深色 ====================
    const THEME_MODE_KEY = 'lelele_theme_mode';
    function getThemeMode() {
        try {
            const v = localStorage.getItem(THEME_MODE_KEY);
            return v === 'dark' || v === 'light' ? v : 'auto';
        } catch (e) { return 'auto'; }
    }
    function applyThemeMode(mode) {
        let dark = false;
        if (mode === 'dark') dark = true;
        else if (mode === 'auto') {
            dark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        }
        document.documentElement.classList.toggle('dark-mode', dark);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', dark ? '#0b0d14' : '#4f46e5');
        const btns = document.querySelectorAll('.lelele-theme-btn');
        btns.forEach((b) => b.classList.toggle('active', b.dataset.themeMode === mode));
    }
    function initThemeMode() {
        applyThemeMode(getThemeMode());
        if (window.matchMedia) {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            const onChange = () => { if (getThemeMode() === 'auto') applyThemeMode('auto'); };
            if (mq.addEventListener) mq.addEventListener('change', onChange);
            else if (mq.addListener) mq.addListener(onChange);
        }
    }

    // ==================== 动画偏好（跟随系统 / 减弱 / 正常）====================
    // 键：lelele_motion = auto|reduce|full。reduce 或 auto+系统减弱 → html.reduced-motion
    function getMotionMode() {
        let v = 'auto';
        try { v = localStorage.getItem('lelele_motion') || 'auto'; } catch (e) {}
        return (v === 'reduce' || v === 'full') ? v : 'auto';
    }
    function applyMotion(mode) {
        const prefersReduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const reduce = mode === 'reduce' || (mode === 'auto' && prefersReduce);
        document.documentElement.classList.toggle('reduced-motion', reduce);
        document.querySelectorAll('.lelele-motion-btn').forEach((b) => b.classList.toggle('active', b.dataset.motion === mode));
        return reduce;
    }
    function initMotion() {
        applyMotion(getMotionMode());
        if (window.matchMedia) {
            const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
            const onChange = () => { if (getMotionMode() === 'auto') applyMotion('auto'); };
            if (mq.addEventListener) mq.addEventListener('change', onChange);
            else if (mq.addListener) mq.addListener(onChange);
        }
    }

    // ==================== 本地存储清理向导 ====================
    // 三组，各自显示估算体积；清除后立即刷新数字，不整页重载
    const CLEAN_GROUPS = [
        {
            id: 'history',
            label: () => tr('浏览历史', 'Browsing history'),
            hint: () => tr('最近游玩记录、讨论区阅读位置', 'Recent plays, forum reading positions'),
            match: (k) => k === 'lelele_recent' || k === 'lelele_played' || k.indexOf('lelele_forum_scroll_') === 0
        },
        {
            id: 'stats',
            label: () => tr('收藏与统计', 'Favorites & stats'),
            hint: () => tr('收藏、收藏分组、游玩时长、徽章等本地数据', 'Favorites, groups, playtime, badges and other local data'),
            match: (k) => k === 'lelele_favs' || k === 'lelele_fav_groups' || k === 'em:fav-rounds:v1' ||
                k === 'lelele_playtime' || k.indexOf('lelele_autosave_') === 0 || k.indexOf('lelele_badge') === 0 ||
                k === 'lelele_share_card_theme' || k === 'lelele_search_history'
        },
        {
            id: 'offline',
            label: () => tr('离线游戏', 'Offline games'),
            hint: () => tr('CacheStorage 里的离线包（不影响账号）', 'Offline packs in CacheStorage (account untouched)'),
            match: (k) => k.indexOf('lelele_lgstore') === 0
        }
    ];
    function bytesOf(str) { try { return new Blob([str]).size; } catch (e) { return str.length; } }
    function groupSize(g) {
        let total = 0;
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && g.match(k)) total += bytesOf(localStorage.getItem(k) || '');
            }
        } catch (e) {}
        return total;
    }
    function fmtSize(n) {
        if (n < 1024) return n + ' B';
        if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
        return (n / 1048576).toFixed(2) + ' MB';
    }
    function clearGroup(g) {
        try {
            const keys = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && g.match(k)) keys.push(k);
            }
            keys.forEach((k) => localStorage.removeItem(k));
        } catch (e) {}
        if (g.id === 'offline') {
            try {
                if (window.caches && caches.keys) {
                    caches.keys().then((ks) => ks.forEach((k) => {
                        if (/lgstore/.test(k)) caches.delete(k);
                    })).catch(() => {});
                }
            } catch (e) {}
        }
    }
    function renderCleanupSizes(root) {
        if (!root) return;
        CLEAN_GROUPS.forEach((g) => {
            const el = root.querySelector('[data-clean-size="' + g.id + '"]');
            if (el) el.textContent = fmtSize(groupSize(g));
        });
        const totalEl = root.querySelector('[data-clean-total]');
        if (totalEl) totalEl.textContent = fmtSize(CLEAN_GROUPS.reduce((s, g) => s + groupSize(g), 0));
    }
    function bindCleanup(root) {
        CLEAN_GROUPS.forEach((g) => {
            const btn = root.querySelector('[data-clean="' + g.id + '"]');
            if (!btn) return;
            btn.addEventListener('click', () => {
                const size = fmtSize(groupSize(g));
                const ok = window.confirm(tr(
                    '确定清除「' + g.label() + '」吗？约 ' + size + '，清掉后无法恢复。',
                    'Clear “' + g.label() + '”? About ' + size + ', this cannot be undone.'
                ));
                if (!ok) return;
                clearGroup(g);
                renderCleanupSizes(root);
                toast(tr('已清除：' + g.label(), 'Cleared: ' + g.label()));
            });
        });
    }

    // ==================== 离线提示条 ====================
    function initOfflineBanner() {
        let bar = document.getElementById('leleleOfflineBar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'leleleOfflineBar';
            bar.className = 'lelele-offline-bar';
            bar.setAttribute('role', 'status');
            document.body.appendChild(bar);
        }
        let hideTimer = null;
        function setBar(mode) {
            clearTimeout(hideTimer);
            if (mode === 'offline') {
                bar.innerHTML = '<span class="zh-inline">📡 当前没有网络，先看看已经加载出来的内容</span><span class="en-inline">📡 You are offline — showing what is already loaded</span>';
                bar.classList.add('active', 'is-offline');
            } else {
                bar.innerHTML = '<span class="zh-inline">✅ 网络已恢复</span><span class="en-inline">✅ Back online</span>';
                bar.classList.add('active');
                bar.classList.remove('is-offline');
                hideTimer = setTimeout(() => bar.classList.remove('active'), 2600);
            }
        }
        if (navigator.onLine === false) setBar('offline');
        window.addEventListener('offline', () => setBar('offline'));
        window.addEventListener('online', () => setBar('online'));
    }

    // ==================== Ctrl+K 命令面板 ====================
    let paletteGames = null;
    let palettePinyinPromise = null;
    let paletteEls = null;

    function loadPinyinLazy() {
        if (window.pinyinPro) return Promise.resolve(window.pinyinPro);
        if (palettePinyinPromise) return palettePinyinPromise;
        palettePinyinPromise = new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = '/vendor/pinyin-pro.js';
            s.async = true;
            s.onload = () => resolve(window.pinyinPro || null);
            s.onerror = () => { palettePinyinPromise = null; resolve(null); };
            document.head.appendChild(s);
        });
        return palettePinyinPromise;
    }

    function loadGamesForPalette() {
        if (paletteGames) return Promise.resolve(paletteGames);
        return window.leleleFetch('/main_game_data.json', {}, 6000)
            .then((r) => (r.ok ? r.json() : []))
            .then((d) => {
                paletteGames = Array.isArray(d) ? d : (d.games || []);
                return paletteGames;
            })
            .catch(() => { paletteGames = []; return []; });
    }

    function buildPalette() {
        if (paletteEls) return paletteEls;
        const wrap = document.createElement('div');
        wrap.className = 'lelele-cmdk';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-label', tr('快速查找', 'Quick find'));
        wrap.innerHTML =
            '<div class="lelele-cmdk-backdrop"></div>' +
            '<div class="lelele-cmdk-card">' +
                '<input type="search" class="lelele-cmdk-input" autocomplete="off" ' +
                    'placeholder="' + tr('搜游戏名、拼音、分类、作者…', 'Search games, pinyin, category, author…') + '">' +
                '<ul class="lelele-cmdk-list" role="listbox"></ul>' +
                '<div class="lelele-cmdk-foot">' +
                    '<span>' + tr('↑↓ 选择 · 回车打开 · Esc 关闭', '↑↓ move · Enter open · Esc close') + '</span>' +
                '</div>' +
            '</div>';
        document.body.appendChild(wrap);
        paletteEls = {
            wrap,
            input: wrap.querySelector('.lelele-cmdk-input'),
            list: wrap.querySelector('.lelele-cmdk-list')
        };
        wrap.querySelector('.lelele-cmdk-backdrop').addEventListener('click', closePalette);
        paletteEls.input.addEventListener('input', () => renderPaletteResults());
        paletteEls.input.addEventListener('keydown', onPaletteKey);
        return paletteEls;
    }

    let paletteItems = [];
    let paletteIndex = 0;

    function renderPaletteResults() {
        const { input, list } = paletteEls;
        const q = input.value.trim().toLowerCase();
        const isEn = getLang() === 'en';
        let items = paletteGames || [];
        if (q) {
            items = items.filter((g) => {
                const name = ((isEn ? (g.name_en || g.name_zh) : (g.name_zh || g.name_en)) || '').toLowerCase();
                const py = (g._py || g._pyq || '').toLowerCase();
                const cat = ((isEn ? g.category_en : g.category_zh) || '').toLowerCase();
                const au = String(g.author || '').toLowerCase();
                return name.includes(q) || py.includes(q) || cat.includes(q) || au.includes(q);
            }).slice(0, 30);
        } else {
            items = items.slice(0, 12);
        }
        paletteItems = items;
        paletteIndex = 0;
        if (!items.length) {
            list.innerHTML = '<li class="lelele-cmdk-empty">' + tr('没找到，换个说法试试', 'Nothing found — try another word') + '</li>';
            return;
        }
        list.innerHTML = items.map((g, i) => {
            const name = isEn ? (g.name_en || g.name_zh) : (g.name_zh || g.name_en);
            const cat = isEn ? (g.category_en || '') : (g.category_zh || '');
            const icon = g.icon || '🎮';
            return '<li class="lelele-cmdk-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '" role="option">' +
                '<span class="cmdk-icon">' + escapeHtml(icon) + '</span>' +
                '<span class="cmdk-name">' + escapeHtml(name) + '</span>' +
                '<span class="cmdk-cat">' + escapeHtml(cat) + '</span>' +
                '</li>';
        }).join('');
        list.querySelectorAll('.lelele-cmdk-item').forEach((el) => {
            el.addEventListener('mouseenter', () => setPaletteIndex(parseInt(el.dataset.i, 10)));
            el.addEventListener('click', () => goPaletteItem(parseInt(el.dataset.i, 10)));
        });
    }

    function setPaletteIndex(i) {
        if (!paletteEls) return;
        paletteIndex = i;
        paletteEls.list.querySelectorAll('.lelele-cmdk-item').forEach((el, idx) => {
            el.classList.toggle('active', idx === i);
        });
    }

    function goPaletteItem(i, toForum) {
        const g = paletteItems[i];
        if (!g) return;
        closePalette();
        const base = '/game.html?id=' + encodeURIComponent(g.id);
        window.location.href = base + (toForum ? '&to=forum' : '');
    }

    function onPaletteKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); closePalette(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!paletteItems.length) return;
            const next = e.key === 'ArrowDown'
                ? (paletteIndex + 1) % paletteItems.length
                : (paletteIndex - 1 + paletteItems.length) % paletteItems.length;
            setPaletteIndex(next);
            const el = paletteEls.list.querySelector('.lelele-cmdk-item.active');
            if (el) el.scrollIntoView({ block: 'nearest' });
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            goPaletteItem(paletteIndex, e.shiftKey);
        }
    }

    function openPalette() {
        buildPalette();
        paletteEls.wrap.classList.add('active');
        paletteEls.input.value = '';
        paletteEls.input.focus();
        if (!paletteGames) {
            paletteEls.list.innerHTML = '<li class="lelele-cmdk-empty">' + tr('加载中…', 'Loading…') + '</li>';
            loadGamesForPalette().then(() => {
                if (!paletteEls.wrap.classList.contains('active')) return;
                renderPaletteResults();
            });
        } else {
            renderPaletteResults();
        }
        // 拼音只在真正开面板时才下载，平时全站不加载
        loadPinyinLazy().then((pp) => {
            if (!pp || !paletteGames) return;
            paletteGames.forEach((g) => {
                if (g._py) return;
                const zh = g.name_zh || '';
                try {
                    g._py = pp.pinyin(zh, { toneType: 'none', type: 'array' }).join('');
                    g._pyq = pp.pinyin(zh, { pattern: 'first', toneType: 'none', type: 'array' }).join('');
                } catch (err) { g._py = ''; g._pyq = ''; }
            });
            if (paletteEls.wrap.classList.contains('active')) renderPaletteResults();
        });
    }

    function closePalette() {
        if (!paletteEls) return;
        paletteEls.wrap.classList.remove('active');
    }

    function initCommandPalette() {
        document.addEventListener('keydown', (e) => {
            const key = e.key && e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && key === 'k') {
                e.preventDefault();
                openPalette();
            }
        });
    }

    function buildSettingsPanel() {
        let panel = document.getElementById('leleleSettings');
        if (panel) return panel;
        panel = document.createElement('div'); panel.id = 'leleleSettings'; panel.className = 'lelele-settings-panel';
        panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', tr('设置', 'Settings'));
        const scale = getFontScale();
        const sizeSlider = (k, label) => {
            let v = 1; try { v = parseFloat(localStorage.getItem('lelele_sz_' + k)); } catch (e) {}
            if (!Number.isFinite(v) || v < 0.8 || v > 1.4) v = 1;
            return '<div class="lelele-size-row"><span>' + label + '</span><input type="range" class="lelele-size-range" data-key="' + k + '" min="0.8" max="1.4" step="0.05" value="' + v + '"><span class="lelele-size-val">' + Math.round(v * 100) + '%</span></div>';
        };
        panel.innerHTML =
            '<div class="lelele-settings-backdrop"></div>' +
            '<div class="lelele-settings-card">' +
                '<div class="lelele-settings-head"><h3>' + tr('设置', 'Settings') + '</h3><button class="lelele-settings-close" aria-label="close">×</button></div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label">' + tr('外观模式', 'Appearance') + '</div>' +
                    '<div class="lelele-theme-row">' +
                        '<button class="lelele-theme-btn' + (getThemeMode() === 'auto' ? ' active' : '') + '" data-theme-mode="auto">' + tr('跟随系统', 'System') + '</button>' +
                        '<button class="lelele-theme-btn' + (getThemeMode() === 'light' ? ' active' : '') + '" data-theme-mode="light">' + tr('浅色', 'Light') + '</button>' +
                        '<button class="lelele-theme-btn' + (getThemeMode() === 'dark' ? ' active' : '') + '" data-theme-mode="dark">' + tr('深色', 'Dark') + '</button>' +
                    '</div>' +
                '</div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label">' + tr('主题色', 'Accent color') + '</div>' +
                    '<div class="lelele-accent-row">' + ACCENT_PRESETS.map((c) => '<button class="lelele-accent-dot" data-accent="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div>' +
                '</div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label"><span>' + tr('字号', 'Font size') + '</span><span class="lelele-font-val">' + Math.round(scale * 100) + '%</span></div>' +
                    '<div class="lelele-font-row">' +
                        '<button class="lelele-font-btn" data-step="-1">A−</button>' +
                        '<input type="range" class="lelele-font-range" min="0.85" max="1.3" step="0.05" value="' + scale + '">' +
                        '<button class="lelele-font-btn" data-step="1">A+</button>' +
                    '</div>' +
                '</div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label">' + tr('自定义背景', 'Custom background') + '</div>' +
                    '<p class="lelele-settings-hint">' + tr('每 14 天需重新上传一次，过期自动恢复默认', 'Re-upload every 14 days; resets automatically after expiry') + '</p>' +
                    '<div class="lelele-bg-row">' +
                        '<label class="lelele-bg-upload">' + tr('上传图片', 'Upload image') + '<input type="file" accept="image/*" class="lelele-bg-input" hidden></label>' +
                        '<button class="lelele-bg-clear">' + tr('恢复默认', 'Reset') + '</button>' +
                    '</div>' +
                '</div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label">' + tr('游戏方块大小', 'Game card size') + '</div>' +
                    sizeSlider('card', tr('游戏方块', 'Game cards')) +
                '</div>' +
                '<div class="lelele-settings-section">' +
                    '<div class="lelele-settings-label">' + tr('动画', 'Motion') + '</div>' +
                    '<p class="lelele-settings-hint">' + tr('容易晕动的话可以减弱界面动画', 'Reduce interface animation if motion makes you uncomfortable') + '</p>' +
                    '<div class="lelele-motion-row">' +
                        '<button class="lelele-motion-btn' + (getMotionMode() === 'auto' ? ' active' : '') + '" data-motion="auto">' + tr('跟随系统', 'System') + '</button>' +
                        '<button class="lelele-motion-btn' + (getMotionMode() === 'reduce' ? ' active' : '') + '" data-motion="reduce">' + tr('减弱', 'Reduced') + '</button>' +
                        '<button class="lelele-motion-btn' + (getMotionMode() === 'full' ? ' active' : '') + '" data-motion="full">' + tr('正常', 'Full') + '</button>' +
                    '</div>' +
                '</div>' +
                '<div class="lelele-settings-section" id="leleleCleanupSection">' +
                    '<div class="lelele-settings-label">' + tr('清理本地数据 · 共 ', 'Clear local data · ') + '<span data-clean-total>0 B</span></div>' +
                    '<p class="lelele-settings-hint">' + tr('只清这台设备上的记录，不动账号与云端数据', 'Only clears records on this device — account and cloud data untouched') + '</p>' +
                    CLEAN_GROUPS.map((g) =>
                        '<div class="lelele-clean-row">' +
                            '<div class="lelele-clean-text"><strong>' + g.label() + '</strong><span>' + g.hint() + '</span></div>' +
                            '<span class="lelele-clean-size" data-clean-size="' + g.id + '">—</span>' +
                            '<button type="button" class="lelele-clean-btn" data-clean="' + g.id + '">' + tr('清除', 'Clear') + '</button>' +
                        '</div>'
                    ).join('') +
                '</div>' +
                '<div class="lelele-settings-section" id="leleleCaptchaSection">' +
                    '<div class="lelele-settings-label">' + tr('账号安全', 'Account security') + '</div>' +
                    '<div class="lelele-captcha-row">' +
                        '<button type="button" class="lelele-captcha-btn" id="leleleCaptchaBtn">' + tr('我现在有时间，主动验证 reCAPTCHA', 'I have time now — verify reCAPTCHA') + '</button>' +
                        '<span class="lelele-captcha-state" id="leleleCaptchaState"></span>' +
                    '</div>' +
                '</div>' +
            '</div>';
        document.body.appendChild(panel);
        panel.querySelector('.lelele-settings-backdrop').addEventListener('click', closeSettings);
        panel.querySelector('.lelele-settings-close').addEventListener('click', closeSettings);
        panel.querySelectorAll('.lelele-theme-btn').forEach((b) => b.addEventListener('click', () => {
            const mode = b.dataset.themeMode;
            try { localStorage.setItem(THEME_MODE_KEY, mode); } catch (e) {}
            applyThemeMode(mode);
        }));
        panel.querySelectorAll('.lelele-accent-dot').forEach((dot) => dot.addEventListener('click', () => {
            applyAccent(dot.dataset.accent); localStorage.setItem(THEME_KEY, dot.dataset.accent);
            panel.querySelectorAll('.lelele-accent-dot').forEach((d) => d.classList.toggle('active', d === dot));
        }));
        const range = panel.querySelector('.lelele-font-range'); const val = panel.querySelector('.lelele-font-val');
        const setScale = (v) => {
            v = Math.min(1.3, Math.max(0.85, Math.round(v * 20) / 20));
            applyFontScale(v); localStorage.setItem(FONT_KEY, String(v));
            range.value = v; val.textContent = Math.round(v * 100) + '%';
        };
        range.addEventListener('input', () => setScale(parseFloat(range.value)));
        panel.querySelectorAll('.lelele-font-btn').forEach((b) => b.addEventListener('click', () => setScale(getFontScale() + (b.dataset.step === '1' ? 0.05 : -0.05))));
        panel.querySelector('.lelele-bg-input').addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0]; if (!file) return;
            try { await processCustomBg(file); toast(tr('背景已更新', 'Background updated')); }
            catch (err) { toast(err.message || tr('上传失败', 'Upload failed')); }
        });
        panel.querySelector('.lelele-bg-clear').addEventListener('click', clearCustomBg);
        bindManualCaptcha(panel);
        // 动画偏好
        panel.querySelectorAll('.lelele-motion-btn').forEach((b) => b.addEventListener('click', () => {
            const mode = b.dataset.motion;
            try { localStorage.setItem('lelele_motion', mode); } catch (e) {}
            applyMotion(mode);
        }));
        // 清理向导：先渲染体积，再绑定按钮
        const cleanRoot = panel.querySelector('#leleleCleanupSection');
        if (cleanRoot) { renderCleanupSizes(cleanRoot); bindCleanup(cleanRoot); }
        panel.querySelectorAll('.lelele-size-range').forEach((r) => {
            r.addEventListener('input', () => {
                const key = r.dataset.key, v = parseFloat(r.value);
                document.documentElement.style.setProperty(SIZE_KEYS[key], String(v));
                try { localStorage.setItem('lelele_sz_' + key, String(v)); } catch (e) {}
                const lab = r.parentElement.querySelector('.lelele-size-val'); if (lab) lab.textContent = Math.round(v * 100) + '%';
            });
        });
        const cur = localStorage.getItem(THEME_KEY);
        if (cur) panel.querySelectorAll('.lelele-accent-dot').forEach((d) => d.classList.toggle('active', d.dataset.accent === cur));
        return panel;
    }
    // 主动复验：未登录时隐藏入口；已登录点击后走与投稿相同的验证链路，通过后刷新 7 天倒计时
    function renderCaptchaState(stateEl, status) {
        if (!stateEl) return;
        if (!status) { stateEl.textContent = ''; return; }
        if (status.locallyVerified) {
            const due = status.nextDueAt ? new Date(status.nextDueAt) : null;
            if (due && Number.isFinite(due.getTime())) {
                const days = Math.max(0, Math.ceil((due.getTime() - Date.now()) / 864e5));
                stateEl.textContent = tr('已验证，剩余约 ' + days + ' 天', 'Verified · ~' + days + ' days left');
            } else {
                stateEl.textContent = tr('已验证', 'Verified');
            }
        } else if (status.required && status.due) {
            stateEl.textContent = tr('验证已到期', 'Verification due');
        } else {
            stateEl.textContent = tr('当前无需验证', 'No verification required');
        }
    }

    async function refreshCaptchaState(btn, stateEl) {
        try {
            if (typeof supabaseClient === 'undefined' || !supabaseClient) throw new Error('no session');
            const { data } = await supabaseClient.auth.getSession();
            const session = data && data.session;
            if (!session) {
                if (btn) btn.style.display = 'none';
                if (stateEl) stateEl.textContent = '';
                return null;
            }
            const client = await loadCaptchaClient();
            const status = await client.getStatus(session, { force: true });
            renderCaptchaState(stateEl, status);
            return { client, session, status };
        } catch (e) {
            if (stateEl) stateEl.textContent = '';
            return null;
        }
    }

    function bindManualCaptcha(panel) {
        const btn = panel.querySelector('#leleleCaptchaBtn');
        const stateEl = panel.querySelector('#leleleCaptchaState');
        if (!btn) return;

        refreshCaptchaState(btn, stateEl).then((ctx) => {
            if (!ctx) return;
            btn.addEventListener('click', async () => {
                if (btn.disabled) return;
                btn.disabled = true;
                const prev = btn.textContent;
                btn.textContent = tr('正在验证…', 'Verifying…');
                try {
                    let status;
                    try {
                        status = await ctx.client.requireCurrentVerification(ctx.session);
                    } catch (error) {
                        await ctx.client.showReverificationModal(ctx.session, 'manual_reverify');
                        status = await ctx.client.getStatus(ctx.session, { force: true });
                    }
                    renderCaptchaState(stateEl, status);
                    toast(tr('验证通过，7 天倒计时已刷新', 'Verified — the 7-day timer has been refreshed'));
                } catch (error) {
                    toast((error && error.message) || tr('验证失败，请重试', 'Verification failed. Please retry.'));
                } finally {
                    btn.disabled = false;
                    btn.textContent = prev;
                }
            });
        });
    }

    function openSettings() {
        const p = buildSettingsPanel();
        p.classList.add('active');
        const cr = p.querySelector('#leleleCleanupSection');
        if (cr) renderCleanupSizes(cr); // 每次打开刷新体积，避免显示过期数字
    }
    function closeSettings() { const p = document.getElementById('leleleSettings'); if (p) p.classList.remove('active'); }
    function initSettings() {
        const btn = document.getElementById('openSettingsBtn'); if (btn) btn.addEventListener('click', openSettings);
        initAccent(); initFontScale();
        applySizes();
    }

    // ===== 板块大小（仅保留「游戏方块」可调，CSS 变量驱动）=====
    const SIZE_KEYS = { card: '--sz-card' };
    function applySizes() {
        Object.keys(SIZE_KEYS).forEach((k) => {
            let v = 1; try { v = parseFloat(localStorage.getItem('lelele_sz_' + k)); } catch (e) {}
            if (!Number.isFinite(v) || v < 0.8 || v > 1.4) v = 1;
            document.documentElement.style.setProperty(SIZE_KEYS[k], String(v));
        });
    }

    // ==================== 初始化调用 ====================
    leleleOnReady( () => {
        if (isGamePage) {
            document.body.classList.add('is-game-page');
        }
        initTheme();
        initActivityTheme();
        initSlideHint();
        injectFooter();
        injectFloatingTools();
        initAnnouncements();
        
        // 启动新增功能
        initDirectLinkTracker();
        // 一次性补报存量收藏（上线后至 2026-11-26，每机仅一次，带 localStorage 标记）
        if (typeof window.migrateFavoritesOnce === 'function') window.migrateFavoritesOnce();
        initMainSiteAuth();
        initApplyCertGating();
        initIslandNav();
        initFloatingIsland();
        initCustomBg();
        initSettings();
        initOfflineBanner();
        initCommandPalette();

        const currentLang = getLang();
        document.querySelectorAll('.lang-btn').forEach(btn => { btn.classList.toggle('active', btn.dataset.langBtn === currentLang); });
    });

    // 外观模式尽早生效，避免先亮一下白屏再变深色
    initThemeMode();
    initMotion();

    // ==================== 注册 PWA Service Worker ====================
    // 4.0.12：不再挂在 window.load（外部脚本曾把它无限推迟，导致 SW 迟迟注册不上、
    // 旧缓存清不掉），改为 DOM 就绪即注册；并移除自动 location.reload() ——
    // 升版时反复刷新正是"刷新后页面卡住"的元凶之一。新 SW 用 skipWaiting +
    // clients.claim 立即接管，配合 stale-while-revalidate，无需刷新即可用上新缓存。
    if ('serviceWorker' in navigator && window.location.hostname === 'game.leleleling.site') {
        leleleOnReady(function () {
            navigator.serviceWorker.register('/sw.js').catch(function () {});
        });
    }

    // ==================== 鼠标跟随聚光（Spotlight，React Bits 风格） ====================
    (function initSpotlight() {
        document.addEventListener('pointermove', function (e) {
            const el = e.target && e.target.closest ? e.target.closest('.action-btn, .btn-primary, .fx-spotlight') : null;
            if (!el) return;
            const r = el.getBoundingClientRect();
            el.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
            el.style.setProperty('--my', ((e.clientY - r.top) / r.height) * 100 + '%');
        }, { passive: true });
    })();

})();

/* ==================== 小了 AI 助手（了了了游） ====================
   一号接入点：所有页面都在这里挂，页面本身不用写 script。
   规则（2026-12-04）：
   - play.html（游戏播放器）不挂 —— 玩家进游戏后不应该有小了
   - 嵌在 iframe 里（同源游戏包以 ?embed=1 被 play.html 载入）不挂，避免重复
   - 后台 /github/* 不挂（本来也没引用本文件，这里再兜一层）
   - 其余页面全挂，左下角，桌面 150px，手机由 SDK 自己缩到 110px
   - 语言跟随站点 <html data-lang>，站点切英文时小了也回英文
*/
(function injectXiaole() {
    try {
        if (window.__xlInjected) return;
        if (window.self !== window.top) return;              // 游戏 iframe 内
        var path = location.pathname || '/';
        if (/\/play\.html$/i.test(path)) return;             // 播放器页
        if (/^\/github\//i.test(path)) return;               // 后台
        window.__xlInjected = true;

        var lang = (document.documentElement.getAttribute('data-lang') || 'zh').toLowerCase();
        var s = document.createElement('script');
        s.src = 'https://xiaole.leleleling.site/sdk/xiaole.js';
        s.async = true;
        s.setAttribute('data-preset', 'game');
        s.setAttribute('data-anchor', 'left');
        s.setAttribute('data-size', '150');
        s.setAttribute('data-lang', /^en/.test(lang) ? 'en' : 'zh');
        s.setAttribute('data-xiaole-perceive', 'summary');
        (document.body || document.documentElement).appendChild(s);
    } catch (e) { /* 接入失败不影响页面本身 */ }
})();

/* ===== 无效 id 兜底（plan 第六节）：提示 + 7 秒倒计时 + 随机跳转 =====
 * 数据里找不到这个 id，或该条目已下架时调用：
 *   LeleleNotFound.show({ container, currentId, mode: 'detail' | 'play' })
 * 目标从主列表现场随机取（排除当前 id、排除没有 url 的条目），语言跟随当前界面。
 * 同一会话连续两次兜底说明目标页本身有问题，直接降到静态详情页，避免来回跳。
 */
(function () {
    'use strict';
    if (window.LeleleNotFound) return;

    var WAIT_SECONDS = 7;
    var TRIES_KEY = 'lelele:nf-tries';

    function isEnPage() {
        return (document.documentElement.getAttribute('data-lang') || 'zh') === 'en';
    }

    function candidates(list, excludeId, needUrl) {
        return (list || []).filter(function (g) {
            if (!g || g.id === undefined || g.id === null || String(g.id) === '') return false;
            if (String(g.id) === String(excludeId)) return false;
            if (needUrl && !(typeof g.url === 'string' && g.url.trim())) return false;
            return true;
        });
    }

    function targetUrl(game, mode, en) {
        var id = encodeURIComponent(String(game.id));
        if (mode === 'snapshot') return '/' + (en ? 'en' : 'zh') + '/g/' + id + '.html';
        if (mode === 'play') return '/play.html?id=' + id + (en ? '&lang=en' : '');
        return '/game.html?id=' + id + (en ? '&lang=en' : '');
    }

    function loadList() {
        if (typeof window.leleleFetch === 'function') {
            return window.leleleFetch('main_game_data.json', {}, 6000)
                .then(function (r) { return r.ok ? r.json() : []; })
                .catch(function () { return []; });
        }
        return fetch('main_game_data.json?t=' + Date.now())
            .then(function (r) { return r.ok ? r.json() : []; })
            .catch(function () { return []; });
    }

    function make(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
    }

    window.LeleleNotFound = {
        show: function (opts) {
            opts = opts || {};
            var en = isEnPage();
            var box = opts.container || document.getElementById('errorState') || document.body;
            var mode = opts.mode === 'play' ? 'play' : 'detail';

            var tries = 0;
            try {
                tries = Number(sessionStorage.getItem(TRIES_KEY)) || 0;
                sessionStorage.setItem(TRIES_KEY, String(tries + 1));
            } catch (e) { /* 隐私模式：不计数 */ }
            if (tries >= 2) mode = 'snapshot';

            loadList().then(function (list) {
                var pool = candidates(list, opts.currentId, mode === 'play');
                if (!pool.length && mode === 'play') pool = candidates(list, opts.currentId, false);
                var game = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
                var goUrl = game ? targetUrl(game, mode, en) : '/index.html';

                box.className = 'error-state';
                box.style.display = 'block';
                box.innerHTML = '';
                box.setAttribute('role', 'status');

                var wrap = make('div', 'nf-wrap');
                var card = make('div', 'nf-card');

                card.appendChild(make('div', 'nf-emoji', '🎲'));
                card.appendChild(make('h2', 'nf-title', en
                    ? 'This game does not exist or has been removed.'
                    : '这个游戏不存在或已下架'));
                card.appendChild(make('p', 'nf-desc', game
                    ? (en ? 'Let the dice decide — another one is on the way.' : '让骰子决定吧，带你去下一款。')
                    : (en ? 'Taking you back to the home page.' : '正在带你回到首页。')));

                // 圆环倒计时：一秒退一格，不剧透会落到哪一款
                var ring = make('div', 'nf-ring');
                var num = make('span', 'nf-num', String(WAIT_SECONDS));
                ring.appendChild(num);
                ring.style.setProperty('--p', '100');
                card.appendChild(ring);
                card.appendChild(make('div', 'nf-count', en
                    ? 'Counting down, then a random game — no spoilers.'
                    : '倒计时结束后，随机带你去玩一款游戏'));

                var actions = make('div', 'nf-actions');
                var goBtn = make('button', 'nf-go', en ? 'Go now' : '立即前往');
                goBtn.type = 'button';
                var homeLink = make('a', 'nf-home', en ? 'Back to home' : '返回首页');
                homeLink.href = '/index.html';
                actions.appendChild(goBtn);
                actions.appendChild(homeLink);
                card.appendChild(actions);

                wrap.appendChild(card);
                box.appendChild(wrap);

                document.title = (en ? 'Game not found' : '游戏不存在') + ' · ' + (en ? 'Lelele Game' : '了了了游');

                var left = WAIT_SECONDS;
                var timer = setInterval(function () {
                    left -= 1;
                    if (left <= 0) {
                        clearInterval(timer);
                        window.location.replace(goUrl);
                        return;
                    }
                    num.textContent = String(left);
                    ring.style.setProperty('--p', String(Math.round(left / WAIT_SECONDS * 100)));
                }, 1000);

                goBtn.addEventListener('click', function () {
                    clearInterval(timer);
                    window.location.replace(goUrl);
                });
            });
        }
    };
})();
