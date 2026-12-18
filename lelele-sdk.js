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

    function inPlatform() { return window.parent !== window; }
    function post(msg) { if (inPlatform()) { try { window.parent.postMessage(msg, '*'); } catch (e) {} } }

    // ---------- 请求宿主回话：1.5s 无响应降级为 fallback ----------
    function request(action, payload, fallback) {
        return new Promise(function (resolve) {
            if (!inPlatform()) { resolve(fallback); return; }
            var id = 'r' + (++seq);
            pending[id] = { resolve: resolve, fallback: fallback };
            post({ type: 'lelele:sdk:req', id: id, action: action, payload: payload || {} });
            setTimeout(function () {
                var p = pending[id];
                if (p) { delete pending[id]; resolve(p.fallback); }
            }, 1500);
        });
    }
    window.addEventListener('message', function (e) {
        var d = e.data;
        if (!d || d.type !== 'lelele:sdk:res') return;
        if (e.source !== window.parent) return;
        var cb = pending[d.id];
        if (cb) { delete pending[id]; cb.resolve(d.data); }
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
        version: '1.4.0-frontend'
    };
})();
