/* ==========================================================================
 * lelele-sdk.js — 了了了游开发者 SDK（零构建 / 零依赖 / 纯前端版）
 *
 * 在你的游戏里引入（游戏在平台播放器打开时生效）：
 *   <script src="https://game.leleleling.site/lelele-sdk.js"></script>
 *   <script>
 *     window.LeleleSDK.submitScore(1234, { name: '小明' }); // 上报分数
 *     window.LeleleSDK.submitRating(4.5);                    // 上报评分
 *     window.LeleleSDK.shareScore(1234).then(url => {});    // 生成成绩分享链接
 *   </script>
 *
 * 版本说明（frontend-proto）：
 * - 当前没有后端：上报分数/评分只 postMessage 通知播放器（父页面），
 *   由宿主处理；SDK 本身不做存储、不做榜单、不存昵称。
 * - shareScore 先问宿主拿游戏 id/名，拼成 /share.html?id=&name=&game=&score=
 *   的带参链接；宿主 1.5s 没回话就返回占位链接，Promise 不会挂起。
 * ========================================================================== */
(function () {
    'use strict';

    var seq = 0;
    var pending = Object.create(null);

    // S35：调试开关。默认关；置位后 SDK 事件/回话在控制台打详细日志。
    var debug = false;
    try { debug = localStorage.getItem('lelele_sdk_debug') === '1'; } catch (e) {}
    function setDebug(on) {
        debug = !!on;
        try { localStorage.setItem('lelele_sdk_debug', debug ? '1' : '0'); } catch (e) {}
    }
    function debugLog() {
        if (debug && typeof console !== 'undefined' && console.log) {
            var args = Array.prototype.slice.call(arguments);
            console.log.apply(console, ['[LeleleSDK]'].concat(args));
        }
    }

    function inPlatform() { return window.parent !== window; }
    function post(msg) { if (inPlatform()) { try { window.parent.postMessage(msg, '*'); } catch (e) {} } }

    // ---------- 请求宿主回话：1.5s 无响应降级为 fallback ----------
    function request(action, payload, fallback) {
        return new Promise(function (resolve) {
            if (!inPlatform()) { resolve(fallback); return; }
            var id = 'r' + (++seq);
            pending[id] = { resolve: resolve, fallback: fallback };
            debugLog('request', action, payload || {});
            post({ type: 'lelele:sdk:req', id: id, action: action, payload: payload || {} });
            setTimeout(function () {
                var p = pending[id];
                if (p) { delete pending[id]; resolve(p.fallback); }
            }, 1500);
        });
    }
    // 宿主 → 子游戏事件订阅（pause / resume / fullscreenchange …）
    var listeners = Object.create(null);
    function on(event, cb) {
        if (typeof event !== 'string' || typeof cb !== 'function') return;
        (listeners[event] = listeners[event] || []).push(cb);
    }
    function off(event, cb) {
        if (!listeners[event]) return;
        listeners[event] = listeners[event].filter(function (f) { return f !== cb; });
    }
    function emit(event, data) {
        (listeners[event] || []).forEach(function (cb) { try { cb(data); } catch (e) {} });
    }

    window.addEventListener('message', function (e) {
        var d = e.data;
        if (!d || typeof d !== 'object') return;
        if (e.source !== window.parent) return;
        if (d.type === 'lelele:sdk:res') {
            var cb = pending[d.id];
            if (cb) { delete pending[d.id]; cb.resolve(d.data); }
        } else if (d.type === 'lelele:event') {
            debugLog('host-event', d.event, d.data || null);
            if (d.event) emit(d.event, d.data || null);
        }
    });

    // ---------- 对外 API ----------

    // 上报分数：校验 → 通知宿主。返回 true/false（是否受理）。
    function submitScore(score, options) {
        var n = Number(score);
        if (!isFinite(n) || n < 0) { warn('score 必须是非负数字', score); return false; }
        var opts = options || {};
        var name = (typeof opts.name === 'string' && opts.name.trim()) ? opts.name.trim().slice(0, 24) : null;
        post({ type: 'lelele:score', score: Math.floor(n), playerName: name });
        return true;
    }

    // 上报评分：校验 0.5–5 → 通知宿主。返回 true/false。
    function submitRating(rating) {
        var n = Number(rating);
        if (!isFinite(n) || n < 0.5 || n > 5) { warn('rating 需在 0.5–5 之间', rating); return false; }
        post({ type: 'lelele:rating', rating: Math.round(n * 10) / 10 });
        return true;
    }

    // 下一局：通知宿主挑同类游戏跳转，宿主不处理就留在原地。
    function nextGame(options) {
        var opts = options || {};
        var category = (typeof opts.category === 'string') ? opts.category.slice(0, 30) : null;
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        post({ type: 'lelele:nextgame', category: category });
        return true;
    }

    // 成绩分享链接：先问宿主拿游戏 id/名，拼 /share.html 带参链接；
    // 宿主无回话时返回占位链接。
    function shareScore(score, text) {
        var n = Number(score);
        if (!isFinite(n) || n < 0) { warn('score 必须是非负数字', score); return Promise.resolve(null); }
        return request('shareInfo', {}, null).then(function (info) {
            var base = (info && info.origin) || 'https://game.leleleling.site';
            var q = 'score=' + encodeURIComponent(Math.floor(n));
            if (info && info.id) q += '&id=' + encodeURIComponent(info.id);
            if (info && info.name) q += '&name=' + encodeURIComponent(info.name);
            if (info && info.gameName) q += '&game=' + encodeURIComponent(info.gameName);
            if (typeof text === 'string' && text.trim()) q += '&text=' + encodeURIComponent(text.trim().slice(0, 80));
            return base + '/share.html?' + q;
        });
    }

    // 回游戏详情页：通知宿主跳转。
    function openDetail() {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        post({ type: 'lelele:opendetail' });
        return true;
    }

    // 触屏控件声明：告诉宿主本游戏需要哪些按键、偏好哪种虚拟布局。
    // options: { keys: ['KeyW','KeyA','KeyS','KeyD'], layout: 'dpad'|'joystick'|'hybrid', title: '移动' }
    // keys 用 KeyboardEvent.code（KeyW / ArrowUp / Space / ShiftLeft …）；宿主在触屏设备上
    // 据此弹出虚拟键盘 / 摇杆。未声明时宿主按通用键位兜底。
    function setControls(options) {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        var opts = options || {};
        var keys = Array.isArray(opts.keys)
            ? opts.keys.map(function (k) { return String(k); }).slice(0, 16)
            : [];
        var layout = ['dpad', 'joystick', 'hybrid'].indexOf(opts.layout) >= 0 ? opts.layout : 'dpad';
        var title = (typeof opts.title === 'string' && opts.title.trim()) ? opts.title.trim().slice(0, 20) : '';
        post({ type: 'lelele:controls', keys: keys, layout: layout, title: title });
        return true;
    }

    // 游戏资源加载完成：通知宿主关闭加载层、刷新虚拟控件显隐。
    // 适合在首帧渲染 / 关键资源就绪后调用一次。
    function ready() {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        post({ type: 'lelele:ready' });
        return true;
    }

    // 宿主弹一条短时提示（toast）。文本会被截断到 80 字。
    function toast(message) {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        var text = (typeof message === 'string' && message.trim()) ? message.trim().slice(0, 80) : '';
        if (!text) return false;
        post({ type: 'lelele:toast', text: text });
        return true;
    }

    // 声明本游戏已做触屏适配：宿主据此压制「移动端可能不适配」提示。
    // options: { ready: true }（默认 true）
    function declareMobile(options) {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        var opts = options || {};
        var ready = opts.ready !== false;
        post({ type: 'lelele:mobile', ready: ready });
        return true;
    }

    // 生成当前游戏的分享链接（复用 /share.html 带参页）。
    // options: { score?: number, text?: string }；返回 Promise<url|null>。
    function getShareURL(options) {
        var opts = options || {};
        return request('share', opts, null).then(function (info) {
            if (!info || !info.origin) return null;
            var q = 'id=' + encodeURIComponent(info.id || '');
            if (info.name) q += '&name=' + encodeURIComponent(info.name);
            if (info.gameName) q += '&game=' + encodeURIComponent(info.gameName);
            var score = Number(opts.score);
            if (isFinite(score) && score >= 0) q += '&score=' + encodeURIComponent(Math.floor(score));
            if (typeof opts.text === 'string' && opts.text.trim()) q += '&text=' + encodeURIComponent(opts.text.trim().slice(0, 80));
            return info.origin + '/share.html?' + q;
        });
    }

    // 生成分享链接并在新标签打开。返回 Promise<url|null>。
    function share(options) {
        return getShareURL(options).then(function (url) {
            if (url) { try { window.open(url, '_blank', 'noopener'); } catch (e) {} }
            return url;
        });
    }

    // 请求宿主截取当前游戏画面（同源可导出时返回 dataURL，跨域污染/无画布返回 null）。
    function screenshot() {
        return request('screenshot', {}, null).then(function (res) {
            return (res && typeof res.data === 'string') ? res.data : null;
        });
    }

    // ---------- F3：本地最高分 / 成就（纯前端 localStorage，预留全站榜接口） ----------
    // 游戏 id 由宿主回话给出；取不到时落到 'default' 桶。不上传后端、不做跨设备同步。
    function gameBucket() {
        return request('shareInfo', {}, null).then(function (info) {
            return (info && info.id) ? String(info.id) : 'default';
        });
    }

    // 记录最高分：返回 { score: 历史最高, submitted: 本次分数, isNewBest: 是否破纪录 }。
    function recordHighscore(score) {
        var n = Number(score);
        if (!isFinite(n) || n < 0) { warn('score 必须是非负数字', score); return Promise.resolve(null); }
        return gameBucket().then(function (key) {
            var k = 'lelele_best_' + key;
            var prev = 0;
            try { prev = Number(localStorage.getItem(k)) || 0; } catch (e) {}
            var sub = Math.floor(n);
            var best = Math.max(prev, sub);
            var isNew = sub > prev;
            try { localStorage.setItem(k, String(best)); } catch (e) {}
            return { score: best, submitted: sub, isNewBest: isNew };
        });
    }

    // 读取本机历史最高分（无记录返回 0）。
    function getHighscore() {
        return gameBucket().then(function (key) {
            var v = 0;
            try { v = Number(localStorage.getItem('lelele_best_' + key)) || 0; } catch (e) {}
            return v;
        });
    }

    // 解锁成就：key 为成就标识（≤40 字符）；已解锁返回 false，新解锁返回 true。
    function unlockAchievement(aKey) {
        var k = (typeof aKey === 'string' && aKey.trim()) ? aKey.trim().slice(0, 40) : '';
        if (!k) { warn('achievement key 不能为空', aKey); return Promise.resolve(false); }
        return gameBucket().then(function (gkey) {
            var listKey = 'lelele_achieve_' + gkey;
            var list = [];
            try { list = JSON.parse(localStorage.getItem(listKey) || '[]'); } catch (e) {}
            if (list.indexOf(k) >= 0) return false;
            list.push(k);
            try { localStorage.setItem(listKey, JSON.stringify(list.slice(0, 50))); } catch (e) {}
            return true;
        });
    }

    // 读取本机已解锁成就 key 列表。
    function getAchievements() {
        return gameBucket().then(function (gkey) {
            try { return JSON.parse(localStorage.getItem('lelele_achieve_' + gkey) || '[]'); } catch (e) { return []; }
        });
    }


    function isInPlatformApi() { return inPlatform(); }

    function warn(msg, val) {
        if (typeof console !== 'undefined' && console.warn) console.warn('[LeleleSDK] ' + msg, val === undefined ? '' : val);
    }

    window.LeleleSDK = {
        submitScore: submitScore,
        submitRating: submitRating,
        isInPlatform: isInPlatformApi,
        nextGame: nextGame,
        shareScore: shareScore,
        openDetail: openDetail,
        setControls: setControls,
        ready: ready,
        toast: toast,
        declareMobile: declareMobile,
        getShareURL: getShareURL,
        share: share,
        screenshot: screenshot,
        recordHighscore: recordHighscore,
        getHighscore: getHighscore,
        unlockAchievement: unlockAchievement,
        getAchievements: getAchievements,
        on: on,
        off: off,
        setDebug: setDebug,
        getDebug: function () { return debug; },
        version: '1.5.0-frontend'
    };
})();
