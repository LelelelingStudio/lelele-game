/* ==========================================================================
 * lelele-game · .lgstore 离线包
 *
 * 目标：
 *   1) 只有 PWA（已安装到桌面/独立窗口）才提供「下载到本地」——普通网页点按钮
 *      只给一句很小的提示，不真的给文件。
 *   2) 存下来的东西是我们自己的格式 .lgstore：一个 JSON，里面是 base64 后的
 *      HTML（资源已经内联进去）。普通人用记事本打开只看到一坨 base64，
 *      不能直接拷走源码；真要还原得知道格式，门槛足够。
 *   3) 在 PWA 里点一下，除了给文件，还会自动存进本机的 CacheStorage，
 *      离线页（lgstore.html）能直接列出来玩，用户不用自己导入。
 *
 * 不做的事：不联网校验、不上传、不碰后端、不需要登录。
 * ========================================================================== */
(function () {
    'use strict';

    var CACHE_NAME = 'lelele-lgstore-v1';
    var KEY_PREFIX = '/__lgstore/';
    var MAX_BYTES = 24 * 1024 * 1024; // 24MB 上限，超了就老实说不支持
    var EXT = '.lgstore';

    function isEn() { return document.documentElement.getAttribute('data-lang') === 'en'; }
    function t(zh, en) { return isEn() ? en : zh; }

    function isPwa() {
        try {
            if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
            if (window.navigator.standalone === true) return true;
        } catch (e) {}
        return false;
    }

    // 只有「本站自托管」的游戏能打包（外站 iframe 拿不到源码）
    function isPackable(game) {
        return !!(game && typeof game.url === 'string' && /^\/game\//.test(game.url));
    }

    function u8ToB64(bytes) {
        var bin = '';
        var chunk = 0x8000;
        for (var i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
    }
    function b64ToU8(b64) {
        var bin = atob(b64);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }
    function textToB64(text) { return u8ToB64(new TextEncoder().encode(text)); }
    function b64ToText(b64) { return new TextDecoder().decode(b64ToU8(b64)); }

    function mimeOf(path) {
        var ext = (path.split('?')[0].match(/\.([a-z0-9]+)$/i) || [])[1];
        ext = (ext || '').toLowerCase();
        var map = {
            png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
            webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
            css: 'text/css', js: 'text/javascript', json: 'application/json',
            mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4',
            woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf'
        };
        return map[ext] || 'application/octet-stream';
    }

    function resolveUrl(ref, baseUrl) {
        try { return new URL(ref, new URL(baseUrl, window.location.origin)).href; } catch (e) { return ''; }
    }

    // 把同一站点内的资源抓下来内联成 data URI。抓不到的保持原样（联网时仍能显示）
    async function inlineAssets(html, entryUrl) {
        var refs = [];
        var re = /(\s(?:src|href)=)(["'])([^"']+)\2/g;
        var m;
        while ((m = re.exec(html)) !== null) {
            var raw = m[3];
            if (/^(data:|blob:|#|mailto:|javascript:)/i.test(raw)) continue;
            var abs = resolveUrl(raw, entryUrl);
            if (!abs) continue;
            if (!abs.startsWith(window.location.origin)) continue; // 外站资源不内联
            if (refs.indexOf(abs) === -1) refs.push(abs);
        }
        // 去重后逐个抓，最多 40 个，避免极端页面卡死
        refs = refs.slice(0, 40);
        var map = {};
        for (var i = 0; i < refs.length; i++) {
            try {
                var res = await fetch(refs[i], { credentials: 'same-origin' });
                if (!res.ok) continue;
                var buf = new Uint8Array(await res.arrayBuffer());
                map[refs[i]] = 'data:' + mimeOf(refs[i]) + ';base64,' + u8ToB64(buf);
            } catch (e) { /* 单个失败不影响整体 */ }
        }
        if (!Object.keys(map).length) return html;
        return html.replace(re, function (full, attr, q, ref) {
            var abs = resolveUrl(ref, entryUrl);
            if (abs && map[abs]) return attr + q + map[abs] + q;
            return full;
        });
    }

    async function pack(game) {
        var entryUrl = game.url;
        var res = await fetch(entryUrl, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(t('这个游戏的文件没拿到', 'Could not fetch this game'));
        var html = await res.text();
        html = await inlineAssets(html, entryUrl);
        var payload = textToB64(html);
        if (payload.length > MAX_BYTES) throw new Error(t('这个游戏太大了，暂不支持存到本地', 'This game is too large to save'));
        return {
            v: 1,
            app: 'lelele-game',
            kind: 'lgstore',
            id: String(game.id),
            name_zh: game.name_zh || '',
            name_en: game.name_en || '',
            icon: game.icon || '🎮',
            entry: entryUrl,
            savedAt: new Date().toISOString(),
            // 代码本身就在 payload 里，外面只放元数据，方便列表页读取
            size: payload.length,
            payload: payload
        };
    }

    async function saveToCache(packObj) {
        if (!('caches' in window)) return false;
        var cache = await caches.open(CACHE_NAME);
        var meta = Object.assign({}, packObj);
        delete meta.payload; // 元数据与正文分两份存，列表页不用解 base64
        await cache.put(KEY_PREFIX + packObj.id, new Response(JSON.stringify(packObj), {
            headers: { 'Content-Type': 'application/json' }
        }));
        await cache.put(KEY_PREFIX + packObj.id + '.meta', new Response(JSON.stringify(meta), {
            headers: { 'Content-Type': 'application/json' }
        }));
        return true;
    }

    async function listSaved() {
        if (!('caches' in window)) return [];
        var cache = await caches.open(CACHE_NAME);
        var keys = await cache.keys();
        var out = [];
        for (var i = 0; i < keys.length; i++) {
            var url = keys[i].url;
            if (!url.includes(KEY_PREFIX) || url.endsWith('.meta')) continue;
            try {
                var r = await cache.match(keys[i]);
                var meta = await r.json();
                delete meta.payload;
                out.push(meta);
            } catch (e) {}
        }
        return out.sort(function (a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
    }

    async function getSaved(id) {
        if (!('caches' in window)) return null;
        var cache = await caches.open(CACHE_NAME);
        var r = await cache.match(KEY_PREFIX + id);
        if (!r) return null;
        try { return await r.json(); } catch (e) { return null; }
    }

    async function removeSaved(id) {
        if (!('caches' in window)) return false;
        var cache = await caches.open(CACHE_NAME);
        await cache.delete(KEY_PREFIX + id);
        await cache.delete(KEY_PREFIX + id + '.meta');
        return true;
    }

    function downloadBlob(packObj) {
        var blob = new Blob([JSON.stringify(packObj)], { type: 'application/octet-stream' });
        var a = document.createElement('a');
        var name = (packObj.name_zh || packObj.id).replace(/[\\/:*?"<>|]/g, '_');
        a.href = URL.createObjectURL(blob);
        a.download = name + EXT;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }


    /* ---------------- 导入校验 + 全量备份（2026-11-29 新增） ---------------- */
    var MAX_IMPORT_BYTES = 80 * 1024 * 1024;   // 单个 .lgstore 上限
    var MAX_BACKUP_ITEMS = 300;                // 备份最多 300 款
    var MAX_BACKUP_BYTES = 200 * 1024 * 1024;  // 备份总上限

    // 返回 {ok:true} 或 {ok:false, code}；code 用于给用户一句人话
    function validatePack(obj) {
        if (!obj || typeof obj !== 'object') return { ok: false, code: 'not-pack' };
        if (obj.app !== 'lelele-game' || obj.kind !== 'lgstore') return { ok: false, code: 'not-pack' };
        if (Number(obj.v) > 1) return { ok: false, code: 'too-new' };     // 版本比现在新：别硬着头皮读
        if (!obj.id || typeof obj.id !== 'string') return { ok: false, code: 'no-id' };
        if (!obj.payload || typeof obj.payload !== 'string') return { ok: false, code: 'no-payload' };
        if (obj.payload.length > MAX_IMPORT_BYTES) return { ok: false, code: 'too-big' };
        // 完整性：payload 必须真能解出 HTML，否则就是被截断/篡改的包
        try {
            var txt = b64ToText(obj.payload);
            if (!txt || txt.length < 200) return { ok: false, code: 'corrupt' };
            if (!/<html|<HTML|<!DOCTYPE|<!doctype/.test(txt)) return { ok: false, code: 'corrupt' };
        } catch (e) { return { ok: false, code: 'corrupt' }; }
        return { ok: true, code: 'ok' };
    }

    function packErrorText(code) {
        var zh = {
            'not-pack': '这个文件不是了了了游的离线包',
            'too-new': '这个离线包版本过新，请先刷新页面更新站点',
            'no-id': '离线包缺少游戏信息，文件可能损坏',
            'no-payload': '离线包里没有游戏内容，文件可能损坏',
            'too-big': '离线包超过 80MB，暂不支持导入',
            'corrupt': '离线包内容不完整或被修改过，无法导入',
            'no-space': '本机存储空间不够了，先删掉一些离线游戏再试'
        };
        var en = {
            'not-pack': 'This file is not a Lelele Game offline pack',
            'too-new': 'This pack is newer than this site build — refresh and try again',
            'no-id': 'The pack is missing game info and may be damaged',
            'no-payload': 'The pack has no game content and may be damaged',
            'too-big': 'Packs over 80MB are not supported',
            'corrupt': 'The pack is incomplete or modified and cannot be imported',
            'no-space': 'Not enough storage left — remove some offline games first'
        };
        return t(zh[code] || '导入失败', en[code] || 'Import failed');
    }

    async function importFile(file) {
        if (file.size > MAX_IMPORT_BYTES) throw new Error('too-big');
        var text;
        try { text = await file.text(); } catch (e) { throw new Error('corrupt'); }
        var obj;
        try { obj = JSON.parse(text); } catch (e) { throw new Error('not-pack'); }
        var v = validatePack(obj);
        if (!v.ok) throw new Error(v.code);
        // 空间预检：留 1.5 倍余量，别把浏览器存储塞爆
        try {
            if (navigator.storage && navigator.storage.estimate) {
                var est = await navigator.storage.estimate();
                var free = (est.quota || 0) - (est.usage || 0);
                if (free > 0 && free < obj.payload.length * 1.5) throw new Error('no-space');
            }
        } catch (e) { if (e && e.message === 'no-space') throw e; }
        await saveToCache(obj);
        return obj;
    }

    // ---- 全量备份：把所有离线包打成一个 JSON（base64，不用 zip，零依赖）----
    async function exportAll() {
        var metas = await listSaved();
        var items = [];
        var total = 0;
        for (var i = 0; i < metas.length; i++) {
            var full = await getSaved(metas[i].id);
            if (!full) continue;
            items.push(full);
            total += (full.payload || '').length;
            if (items.length >= MAX_BACKUP_ITEMS) break;
            if (total >= MAX_BACKUP_BYTES) break;
        }
        return {
            format: 'lelele-backup',
            version: 1,
            app: 'lelele-game',
            created: new Date().toISOString(),
            count: items.length,
            totalPayload: total,
            items: items
        };
    }

    function downloadBackup(obj) {
        var blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
        var d = new Date();
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var name = '了了了游离线备份-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.lelele-backup.json';
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        var revoke = a.href;
        setTimeout(function () { URL.revokeObjectURL(revoke); a.remove(); }, 3000);
        return name;
    }

    // ---- 恢复：默认「只补缺失」，可选覆盖 ----
    async function importBackup(file, opts) {
        opts = opts || {};
        if (file.size > MAX_BACKUP_BYTES) throw new Error('too-big');
        var text;
        try { text = await file.text(); } catch (e) { throw new Error('corrupt'); }
        var obj;
        try { obj = JSON.parse(text); } catch (e) { throw new Error('not-pack'); }
        if (!obj || obj.format !== 'lelele-backup' || !Array.isArray(obj.items)) throw new Error('not-pack');
        if (Number(obj.version) > 1) throw new Error('too-new');
        if (obj.items.length > MAX_BACKUP_ITEMS) throw new Error('too-big');
        var existing = {};
        var have = await listSaved();
        for (var i = 0; i < have.length; i++) existing[String(have[i].id)] = true;
        var added = 0, skipped = 0, failed = 0, over = 0, lastCode = '';
        for (var j = 0; j < obj.items.length; j++) {
            var item = obj.items[j];
            var v = validatePack(item);
            if (!v.ok) { failed++; lastCode = v.code; continue; }
            if (existing[String(item.id)] && !opts.overwrite) { skipped++; continue; }
            try {
                var est = (navigator.storage && navigator.storage.estimate) ? await navigator.storage.estimate() : null;
                if (est && (est.quota || 0) - (est.usage || 0) > 0 &&
                    (est.quota - est.usage) < (item.payload || '').length * 1.5) { over++; continue; }
                await saveToCache(item);
                added++;
            } catch (e) { failed++; }
        }
        return { added: added, skipped: skipped, failed: failed, over: over, total: obj.items.length, code: lastCode };
    }

    function toastSmall(msg) {
        if (typeof window.toast === 'function') { window.toast(msg, 2600); return; }
        var el = document.createElement('div');
        el.className = 'lgstore-tip';
        el.textContent = msg;
        document.body.appendChild(el);
        requestAnimationFrame(function () { el.classList.add('show'); });
        setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 2600);
    }

    /* ---------------- 游戏页按钮 ---------------- */

    function mountButton() {
        if (document.body.getAttribute('data-lgstore-bound') === '1') return;
        document.body.setAttribute('data-lgstore-bound', '1');

        var actions = document.querySelector('.action-buttons');
        if (!actions) return;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-lgstore';
        btn.id = 'lgstoreBtn';
        btn.innerHTML = '<span class="zh-inline">📦 存到本地玩</span><span class="en-inline">📦 Save offline</span>';
        btn.style.display = 'none';
        actions.appendChild(btn);

        // 异步拿游戏信息：只对本站自托管的游戏显示按钮
        window.leleleFetch('/main_game_data.json', {}, 6000)
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (list) {
                var id = '';
                try { id = (new URLSearchParams(window.location.search).get('id') || '').trim(); } catch (e) {}
                var game = (Array.isArray(list) ? list : []).find(function (g) { return String(g.id) === id; });
                if (!game || !isPackable(game)) return; // 不支持的游戏：连按钮都不出现
                btn.style.display = '';
                btn.addEventListener('click', async function () {
                    if (!isPwa()) {
                        // 不是 PWA：只给一句很短的话，不给文件
                        toastSmall(t('存到本地要先安装成 App（浏览器菜单 → 安装 / 添加到主屏幕）', 'Install the app first (browser menu → Install / Add to Home Screen)'));
                        return;
                    }
                    if (btn.disabled) return;
                    var old = btn.innerHTML;
                    btn.disabled = true;
                    btn.textContent = t('打包中…', 'Packing…');
                    try {
                        var obj = await pack(game);
                        await saveToCache(obj);
                        downloadBlob(obj);
                        btn.innerHTML = '<span class="zh-inline">✅ 已存到本地</span><span class="en-inline">✅ Saved</span>';
                        toastSmall(t('已存进 App 的离线包，断网也能玩', 'Saved into the app — playable offline'));
                        setTimeout(function () { btn.innerHTML = old; btn.disabled = false; }, 2600);
                    } catch (err) {
                        btn.innerHTML = old;
                        btn.disabled = false;
                        toastSmall((err && err.message) || t('打包失败，稍后再试', 'Packing failed, try again later'));
                    }
                });
            })
            .catch(function () {});
    }

    window.LeleleStore = {
        isPwa: isPwa,
        isPackable: isPackable,
        pack: pack,
        saveToCache: saveToCache,
        listSaved: listSaved,
        getSaved: getSaved,
        removeSaved: removeSaved,
        importFile: importFile,
        validatePack: validatePack,
        packErrorText: packErrorText,
        exportAll: exportAll,
        downloadBackup: downloadBackup,
        importBackup: importBackup,
        downloadBlob: downloadBlob,
        b64ToText: b64ToText
    };

    function onReady(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
        else fn();
    }
    onReady(function () {
        if (document.querySelector('.action-buttons')) mountButton();
    });
})();
