/* ==========================================================================
 * lelele-sdk.js — 了了了游开发者 SDK（零构建 / 零依赖 / 纯前端版）
 *
 * 在你的游戏里引入（游戏在平台播放器打开时生效）：
 *   <script src="https://game.leleleling.site/lelele-sdk.js"></script>
 *   <script>
 *     window.LeleleSDK.submitScore(1234, { name: '小明' }); // 上报分数
 *     window.LeleleSDK.submitRating(4.5);                    // 上报评分
 *     window.LeleleSDK.getLeaderboard().then(rows => {});   // 本游戏 Top10
 *     window.LeleleSDK.getPlayerName().then(name => {});    // 当前玩家昵称
 *     window.LeleleSDK.shareScore(1234).then(url => {});    // 生成成绩分享链接
 *   </script>
 *
 * 版本说明（frontend-proto）：
 * - 当前没有后端：分数/评分/昵称只存本机 localStorage 作降级存档，
 *   同时 postMessage 通知播放器（父页面），宿主在线时由宿主回话。
 * - getLeaderboard / getPlayerName / shareScore 先发请求给宿主，
 *   1.5 秒没回话就用本机降级数据解析，Promise 永远不会挂起。
 * - 榜单与评分为荣誉展示（客户端上报、不防作弊）。
 * ========================================================================== */
(function () {
    'use strict';

    var seq = 0;
    var pending = Object.create(null);

    function inPlatform() { return window.parent !== window; }
    function post(msg) { if (inPlatform()) { try { window.parent.postMessage(msg, '*'); } catch (e) {} } }

    // ---------- 本机降级存档（无后端，仅本机有效，不防作弊） ----------
    var LS = 'll-sdk:local';
    function store() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
    function saveStore(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
    // SDK 不知道游戏 id，用「来源站点 + 路径」当作用域键
    function scopeKey() { return location.hostname + location.pathname; }
    function localName() {
        var st = store();
        return (st['player_name'] && String(st['player_name'])) || null;
    }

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

    // 上报分数：校验 → 存本机最佳分 → 通知宿主。返回 true/false（是否受理）。
    function submitScore(score, options) {
        var n = Number(score);
        if (!isFinite(n) || n < 0) { warn('score 必须是非负数字', score); return false; }
        var opts = options || {};
        var name = (typeof opts.name === 'string' && opts.name.trim()) ? opts.name.trim().slice(0, 24) : null;

        // 本机最佳分降级存档
        var st = store();
        var k = 'score:' + scopeKey();
        var best = st[k];
        if (!best || n > best.score) {
            st[k] = { score: Math.floor(n), name: name || (best && best.name) || '', at: Date.now() };
            saveStore(st);
        }

        post({ type: 'lelele:score', score: Math.floor(n), playerName: name });
        return true;
    }

    // 上报评分：校验 0.5–5 → 存本机 → 通知宿主。返回 true/false。
    function submitRating(rating) {
        var n = Number(rating);
        if (!isFinite(n) || n < 0.5 || n > 5) { warn('rating 需在 0.5–5 之间', rating); return false; }
        var st = store();
        st['rating:' + scopeKey()] = { rating: Math.round(n * 10) / 10, at: Date.now() };
        saveStore(st);
        post({ type: 'lelele:rating', rating: Math.round(n * 10) / 10 });
        return true;
    }

    // 本游戏 Top10：先问宿主，无回话返回本机记录（占位空数组）。
    function getLeaderboard() {
        return request('leaderboard', {}, null).then(function (d) {
            if (d && Array.isArray(d.rows)) return d.rows;
            // 降级：本机最佳分占位
            var st = store();
            var best = st['score:' + scopeKey()];
            return best && best.score ? [{ name: best.name || '玩家', score: best.score, mine: true }] : [];
        });
    }

    // 当前玩家昵称：先问宿主，无回话返回本机昵称或 null。
    function getPlayerName() {
        return request('playerName', {}, null).then(function (d) {
            return (d && d.name) ? d.name : localName();
        });
    }

    // 下一局：通知宿主挑同类游戏跳转，宿主不处理就留在原地。
    function nextGame(options) {
        var opts = options || {};
        var category = (typeof opts.category === 'string') ? opts.category.slice(0, 30) : null;
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        post({ type: 'lelele:nextgame', category: category });
        return true;
    }

    // 成绩分享链接：先问宿主拿分享参数；无回话用本机拼一个占位链接。
    function shareScore(score, text) {
        var n = Number(score);
        if (!isFinite(n) || n < 0) { warn('score 必须是非负数字', score); return Promise.resolve(null); }
        return request('shareInfo', {}, null).then(function (info) {
            if (info && info.id) {
                var base = (info.origin || 'https://game.leleleling.site') + '/share.html';
                var q = 'id=' + encodeURIComponent(info.id)
                    + '&name=' + encodeURIComponent(info.name || '玩家')
                    + '&score=' + encodeURIComponent(Math.floor(n))
                    + '&game=' + encodeURIComponent(info.gameName || '')
                    + '&ts=' + Date.now();
                if (typeof text === 'string' && text.trim()) q += '&text=' + encodeURIComponent(text.trim().slice(0, 80));
                return base + '?' + q;
            }
            // 降级：本机占位链接
            var origin = (typeof location !== 'undefined' && location.origin) || 'https://game.leleleling.site';
            return origin + '/share.html?s=' + Math.floor(n) + '&ts=' + Date.now();
        });
    }

    // 回游戏详情页：通知宿主跳转。
    function openDetail() {
        if (!inPlatform()) { warn('未在播放器内运行'); return false; }
        post({ type: 'lelele:opendetail' });
        return true;
    }

    function isInPlatformApi() { return inPlatform(); }

    function warn(msg, val) {
        if (typeof console !== 'undefined' && console.warn) console.warn('[LeleleSDK] ' + msg, val === undefined ? '' : val);
    }

    window.LeleleSDK = {
        submitScore: submitScore,
        submitRating: submitRating,
        getLeaderboard: getLeaderboard,
        getPlayerName: getPlayerName,
        isInPlatform: isInPlatformApi,
        nextGame: nextGame,
        shareScore: shareScore,
        openDetail: openDetail,
        version: '1.2.0-frontend'
    };
})();
