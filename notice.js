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

/* ==========================================================================
 * 开发者定向告示弹窗  notice.js
 * 数据源：/noticetodeveloper.json
 * 仅当「已登录」且「登录账号对应的作者 ID」与告示的 author 匹配时才显示。
 * 作者 ID 映射：Supabase session.user.id (uuid) -> 本仓库 /authors/index.json 的 id
 * 支持内容：标题 / 正文 / 图片 / 视频（直链或 B站、YouTube、Vimeo 链接）/ 按钮
 * ========================================================================== */
(function () {
    'use strict';

    const NOTICE_URL = 'noticetodeveloper.json';
    // 2026-11-14：作者权威源迁回本仓库（admin 控制台维护），surge 退役；同源根绝对路径。
    const AUTHORS_URL = '/authors/index.json';
    const AUTHORS_FALLBACK_URL = '/authors/index.json';
    const SEEN_PREFIX = 'lelele_notice_seen_';
    const AUTO_OPEN_DELAY = 800;

    const VIDEO_FILE_RE = /\.(mp4|webm|ogv|ogg|mov|m4v|m3u8)(?:$|[?#])/i;

    function getLang() {
        if (typeof window.getLang === 'function') { try { return window.getLang(); } catch (e) {} }
        const attr = document.documentElement.getAttribute('data-lang');
        if (attr) return attr;
        try {
            const saved = localStorage.getItem('lelele_lang');
            if (saved) return saved;
        } catch (e) {}
        return (navigator.language || 'zh').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }

    function esc(str) {
        if (str === null || str === undefined) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function pick(obj, base) {
        const en = getLang() === 'en';
        if (en) return obj[base + '_en'] || obj[base + '_zh'] || obj[base] || '';
        return obj[base + '_zh'] || obj[base + '_en'] || obj[base] || '';
    }

    function isDirectVideo(url) {
        return !!url && typeof url === 'string' && VIDEO_FILE_RE.test(url.trim());
    }

    // 把平台链接转成可内嵌的地址
    function toEmbedUrl(url) {
        if (!url) return '';
        let u;
        try { u = new URL(url, location.href); } catch (e) { return ''; }
        const host = u.hostname.replace(/^www\./, '').toLowerCase();
        if (host === 'player.bilibili.com') return u.href;
        if (host === 'bilibili.com' || host === 'm.bilibili.com' || host === 'b23.tv') {
            const bv = u.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/);
            const av = u.pathname.match(/\/video\/av(\d+)/i);
            const bvid = bv ? bv[1] : (u.searchParams.get('bvid') || '');
            const aid = av ? av[1] : (u.searchParams.get('aid') || '');
            if (bvid) return '//player.bilibili.com/player.html?bvid=' + bvid + '&high_quality=1&autoplay=0';
            if (aid) return '//player.bilibili.com/player.html?aid=' + aid + '&high_quality=1&autoplay=0';
            return '';
        }
        if (host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
            let id = '';
            if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
            else if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
            else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([0-9A-Za-z_-]+)/); id = m ? m[1] : ''; }
            return id ? 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?rel=0' : '';
        }
        if (host === 'vimeo.com' || host === 'player.vimeo.com') {
            const m = u.pathname.match(/(\d+)/);
            return m ? 'https://player.vimeo.com/video/' + m[1] : '';
        }
        return '';
    }

    // ---------- 作者身份解析 ----------
    async function resolveAuthorId(session) {
        try {
            let list = null;
            // 唯一权威源：本仓库 /authors/index.json（同源，admin 控制台维护），5s 超时
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 5000);
            try {
                const res = await fetch(AUTHORS_URL, { signal: ctrl.signal });
                if (res.ok) list = await res.json();
            } catch (e) {} finally { clearTimeout(timer); }
            // 兜底：同源清单经 leleleFetch（离线 / SW 缓存）
            if (!list) {
                try {
                    const res = await window.leleleFetch(AUTHORS_FALLBACK_URL);
                    if (res.ok) list = await res.json();
                } catch (e) {}
            }
            if (!list) return null;
            const me = list.find(a => a.uuid && String(a.uuid) === String(session.user.id));
            return me ? String(me.id) : null;
        } catch (e) {
            console.warn('[notice] authors 映射拉取失败', e);
            return null;
        }
    }

    // ---------- 匹配规则 ----------
    function matchAuthor(noticeAuthor, myId) {
        if (noticeAuthor === undefined || noticeAuthor === null || noticeAuthor === '') return false;
        const targets = Array.isArray(noticeAuthor) ? noticeAuthor : [noticeAuthor];
        return targets.some(t => {
            const s = String(t);
            return s === '*' || s.toLowerCase() === 'all' || s === String(myId);
        });
    }

    function inTimeWindow(n) {
        const now = Date.now();
        if (n.startAt) {
            const t = Date.parse(n.startAt);
            if (!isNaN(t) && now < t) return false;
        }
        if (n.endAt) {
            const t = Date.parse(n.endAt);
            // 过期（含解析成功但已过去）一律过滤；无 endAt 视为不过期（兼容老数据）
            if (!isNaN(t) && now > t) return false;
        }
        return true;
    }

    function alreadySeen(n) {
        if (n.oncePerUser === false) return false;
        try { return localStorage.getItem(SEEN_PREFIX + n.id) === '1'; } catch (e) { return false; }
    }

    function markSeen(n) {
        try { localStorage.setItem(SEEN_PREFIX + n.id, '1'); } catch (e) {}
    }

    // ---------- 样式 ----------
    function injectStyles() {
        if (document.getElementById('lelele-notice-style')) return;
        const s = document.createElement('style');
        s.id = 'lelele-notice-style';
        s.textContent = `
        .llnotice-mask{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(6px);
            -webkit-backdrop-filter:blur(6px);z-index:99990;display:flex;align-items:center;justify-content:center;
            padding:20px;opacity:0;transition:opacity .25s;}
        .llnotice-mask.show{opacity:1;}
        .llnotice{width:100%;max-width:560px;max-height:88vh;overflow-y:auto;background:var(--card-bg,#fff);
            color:var(--text-main,#1f2937);border:1px solid var(--card-border,rgba(148,163,184,.25));
            border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.28);padding:26px 24px;position:relative;
            transform:translateY(14px) scale(.98);transition:transform .25s;font-family:inherit;}
        .llnotice-mask.show .llnotice{transform:none;}
        .llnotice h3{margin:0 0 4px;font-size:1.28rem;line-height:1.35;padding-right:34px;}
        .llnotice .llnotice-badge{display:inline-block;font-size:.72rem;font-weight:700;letter-spacing:.04em;
            color:#4f46e5;background:rgba(79,70,229,.1);padding:3px 9px;border-radius:20px;margin-bottom:10px;}
        .llnotice .llnotice-body{font-size:.95rem;line-height:1.75;color:var(--text-muted,#475569);
            white-space:pre-wrap;margin:12px 0 0;}
        .llnotice .llnotice-media{margin-top:16px;display:flex;flex-direction:column;gap:12px;}
        .llnotice .llnotice-media img,.llnotice .llnotice-media video{width:100%;border-radius:12px;display:block;
            background:#000;max-height:300px;object-fit:contain;}
        .llnotice .llnotice-media iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:12px;background:#000;}
        .llnotice .llnotice-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px;}
        .llnotice .llnotice-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;
            padding:11px 22px;border-radius:28px;font-size:.94rem;font-weight:700;text-decoration:none;
            cursor:pointer;border:none;font-family:inherit;transition:transform .15s,opacity .15s;}
        .llnotice .llnotice-btn:hover{transform:translateY(-1px);opacity:.92;}
        .llnotice .llnotice-btn.primary{background:#4f46e5;color:#fff;box-shadow:0 6px 16px rgba(79,70,229,.3);}
        .llnotice .llnotice-btn.ghost{background:rgba(148,163,184,.16);color:var(--text-main,#1f2937);}
        .llnotice .llnotice-close{position:absolute;top:12px;right:14px;background:none;border:none;
            font-size:1.6rem;line-height:1;color:var(--text-muted,#94a3b8);cursor:pointer;padding:4px 8px;
            border-radius:8px;font-family:inherit;}
        .llnotice .llnotice-close:hover{background:rgba(148,163,184,.15);color:var(--text-main,#1f2937);}
        .llnotice .llnotice-progress{font-size:.8rem;color:var(--text-muted,#94a3b8);margin-top:14px;text-align:right;}
        @media(max-width:520px){
            .llnotice-mask{align-items:flex-end;padding:0;}
            .llnotice{max-width:100%;max-height:74vh;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px));
                border-radius:20px 20px 0 0;border-bottom:none;transform:translateY(28px);}
            .llnotice-mask.show .llnotice{transform:none;}
            .llnotice h3{font-size:1.08rem;padding-right:30px;}
            .llnotice .llnotice-body{font-size:.9rem;line-height:1.68;margin-top:10px;}
            .llnotice .llnotice-actions{gap:8px;margin-top:16px;}
            .llnotice .llnotice-btn{flex:1 1 auto;padding:10px 16px;font-size:.9rem;min-width:118px;}
            .llnotice .llnotice-media img,.llnotice .llnotice-media video{max-height:180px;}
            .llnotice .llnotice-close{top:8px;right:8px;}
        }
        `;
        document.head.appendChild(s);
    }

    // ---------- 渲染 ----------
    function renderMedia(media) {
        if (!Array.isArray(media)) return '';
        return media.map(m => {
            if (!m || !m.src) return '';
            const src = esc(m.src);
            if (m.type === 'video') {
                if (isDirectVideo(m.src)) {
                    return '<video controls playsinline preload="metadata"' + (m.poster ? ' poster="' + esc(m.poster) + '"' : '') + ' src="' + src + '"></video>';
                }
                const emb = toEmbedUrl(m.src);
                return emb ? '<iframe src="' + esc(emb) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' : '';
            }
            if (m.type === 'embed') {
                const emb = toEmbedUrl(m.src) || m.src;
                return '<iframe src="' + esc(emb) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
            }
            // 默认视为图片：LSFP 走适配层（含失败回退），普通图片保持原样
            const isLsfp = /\.lsfp(?=[?#]|$)/i.test(m.src);
            if (isLsfp && window.LeleleLsfp) {
                const fb = window.LeleleLsfp.fallbackOf(m.src) || '';
                return '<img data-lsfp-src="' + src + '"' +
                    (fb ? ' data-lsfp-fallback="' + esc(fb) + '"' : '') +
                    ' alt="' + esc(m.alt || '') + '" loading="lazy">';
            }
            const fallbackSrc = isLsfp ? m.src.replace(/\.lsfp(?=[?#]|$)/i, '') : m.src;
            return '<img src="' + esc(fallbackSrc) + '" alt="' + esc(m.alt || '') + '" loading="lazy">';
        }).join('');
    }

    function showNotice(notice, queue, index) {
        injectStyles();
        const en = getLang() === 'en';
        const mask = document.createElement('div');
        mask.className = 'llnotice-mask';
        const dismissible = notice.dismissible !== false;

        const buttons = (Array.isArray(notice.buttons) ? notice.buttons : []).filter(b => b && b.url).map(b => {
            const style = b.style === 'ghost' ? 'ghost' : 'primary';
            const target = b.target || '_blank';
            const rel = target === '_blank' ? ' rel="noopener noreferrer"' : '';
            return '<a class="llnotice-btn ' + style + '" href="' + esc(b.url) + '" target="' + esc(target) + '"' + rel + '>' + esc(pick(b, 'text')) + '</a>';
        }).join('');

        const total = queue.length;
        const progress = total > 1 ? '<div class="llnotice-progress">' + (index + 1) + ' / ' + total + '</div>' : '';

        mask.innerHTML =
            '<div class="llnotice" role="dialog" aria-modal="true" aria-label="' + esc(pick(notice, 'title')) + '">' +
            (dismissible ? '<button class="llnotice-close" type="button" aria-label="Close">&times;</button>' : '') +
            '<div class="llnotice-badge">' + (en ? 'NOTICE FOR YOU' : '开发者专属告示') + '</div>' +
            '<h3>' + esc(pick(notice, 'title')) + '</h3>' +
            '<div class="llnotice-body">' + esc(pick(notice, 'body')) + '</div>' +
            (notice.media && notice.media.length ? '<div class="llnotice-media">' + renderMedia(notice.media) + '</div>' : '') +
            (buttons ? '<div class="llnotice-actions">' + buttons + '</div>' : '') +
            progress +
            '</div>';

        document.body.appendChild(mask);
        if (window.LeleleLsfp) window.LeleleLsfp.hydrate(mask);
        requestAnimationFrame(() => mask.classList.add('show'));

        // 只要展示过就算已读：点操作按钮（跳后台/收藏榜）会导航离开，原逻辑只在 close()
        // 里 markSeen，导致这些路径从不写标记、每次登录都重新弹。
        markSeen(notice);
        mask.querySelectorAll('.llnotice-btn').forEach(a => a.addEventListener('click', markSeen.bind(null, notice)));

        let closed = false;
        let onKey = null;
        const close = () => {
            if (closed) return;  // 幂等：Esc 与按钮/遮罩可能在同一轮内同时触发
            closed = true;
            // 任何关闭路径都要解绑，否则队列里多条告示会累积 keydown 监听。
            if (onKey) document.removeEventListener('keydown', onKey);
            markSeen(notice);
            mask.classList.remove('show');
            setTimeout(() => {
                mask.remove();
                // 一次登录只弹优先级最高的一条，不再自动连播整条队列（用户反馈"全给我来一遍"）
            }, 240);
        };

        if (dismissible) {
            mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
            const btn = mask.querySelector('.llnotice-close');
            if (btn) btn.addEventListener('click', close);
            onKey = (e) => { if (e.key === 'Escape') close(); };
            document.addEventListener('keydown', onKey);
        }
    }

    // ---------- 入口 ----------
    async function init() {
        // 游戏 iframe 页面（/game/xxx/）不注入，避免干扰游戏本体
        if (location.pathname.indexOf('/game/') === 0) return;
        if (!window.supabaseClient) return;

        let session = null;
        try {
            const { data } = await window.supabaseClient.auth.getSession();
            session = data ? data.session : null;
        } catch (e) { return; }
        if (!session) return; // 未登录：整站不显示任何告示

        const myId = await resolveAuthorId(session);
        if (!myId) return;

        let payload = null;
        try {
            const res = await window.leleleFetch(NOTICE_URL + '?t=' + Date.now(), { cache: 'no-store' });
            if (!res.ok) return;
            payload = await res.json();
        } catch (e) { return; }

        const list = Array.isArray(payload) ? payload : (payload.notices || []);
        const mine = list
            .filter(n => n && n.enabled !== false)
            .filter(n => matchAuthor(n.author, myId))
            .filter(inTimeWindow)
            .filter(n => !alreadySeen(n))
            .sort((a, b) => (b.priority || 0) - (a.priority || 0));

        if (!mine.length) return;

        window.leleleShowNotices = () => { if (mine[0]) showNotice(mine[0], mine, 0); };
        setTimeout(() => window.leleleShowNotices(), AUTO_OPEN_DELAY);
    }

    // 4.0.13：优先复用 boot.js 的 onReady；game/ 子页面不加载 boot.js 时保留原有 readyState 兜底
    if (typeof window.onReady === 'function') {
        window.onReady(init);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
