/* ==========================================================================
 * lelele-game · 公测抽签（L1 灰度）
 *
 * 规则（站长 2026-11-30 定稿）：
 *   1) 只有 trial.status === 'trial' 的游戏参与抽签；active/expired 全员放行。
 *   2) 比例取 game/data/<id>.json 的 beta.percent，缺省 25；0 关闭，100 公开公测。
 *   3) 判定必须是「确定性」的：seed = 指纹哈希 + 游戏 id + trial.start。
 *      清缓存不会重抽（否则 25% 会变成「抽到中为止」）。缓存只用来省算力。
 *   4) 隐私模式 / 指纹拿不全 / localStorage 不可用 → degraded，一律按未中签处理，且不写缓存。
 *   5) IP 只存哈希、只存本地，24 小时缓存；拿不到不影响判定。
 *   6) ?beta=1 / ?beta=0 只在 localhost 生效，给开发者自测，线上玩家改不了。
 *
 * 定位：这是体验层的抽签，不是安全机制——静态游戏地址仍可被直接打开。
 * ========================================================================== */
(function () {
  'use strict';

  var ID_KEY = 'lg_identity_v1';
  var BETA_KEY = 'lg_beta_v1';
  var DEFAULT_PERCENT = 25;

  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function readObj(k) {
    try { var raw = lsGet(k); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  /* ---------------- 指纹（全部免请求） ---------------- */
  function canvasSig() {
    try {
      var c = document.createElement('canvas');
      c.width = 220; c.height = 60;
      var x = c.getContext('2d');
      if (!x) return '';
      x.textBaseline = 'top';
      x.font = '16px "Arial"';
      x.fillStyle = '#f60';
      x.fillRect(0, 0, 120, 30);
      x.fillStyle = '#069';
      x.fillText('lelele🎮公测', 4, 6);
      x.fillStyle = 'rgba(102,204,0,0.7)';
      x.fillText('lelele🎮公测', 8, 12);
      var d = c.toDataURL();
      // 部分隐私浏览器会把 canvas 涂成纯白/blank，视作指纹不完整
      return (d && d.length > 40) ? d.slice(-96) : '';
    } catch (e) { return ''; }
  }

  function webglSig() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return '';
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : '';
      var renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      return String(vendor || '') + '|' + String(renderer || '');
    } catch (e) { return ''; }
  }

  function geoGuess() {
    var tz = '';
    try { tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || ''; } catch (e) {}
    var lang = (navigator.language || '') + ',' + ((navigator.languages || []).slice(0, 3).join(','));
    var region = '';
    // 只做粗推断，不精确到城市：国内时区一律记为 CN
    if (/^Asia\/(Shanghai|Chongqing|Urumqi|Harbin|Macau|Hong_Kong)$/i.test(tz)) region = 'CN';
    else if (/^Asia\/(Taipei)$/i.test(tz)) region = 'TW';
    else if (/^Asia\/(Tokyo)$/i.test(tz)) region = 'JP';
    else if (/^Asia\/(Seoul)$/i.test(tz)) region = 'KR';
    else if (/^Asia\//i.test(tz)) region = 'ASIA';
    else if (/^Europe\//i.test(tz)) region = 'EU';
    else if (/^America\//i.test(tz)) region = 'AM';
    else if (/^Australia\//i.test(tz) || /^Pacific\//i.test(tz)) region = 'OC';
    return { tz: tz, lang: lang, regionGuess: region };
  }

  function rawFingerprint() {
    var n = navigator;
    var s = n.userAgent || '';
    var parts = [
      s,
      n.platform || '',
      n.hardwareConcurrency || 0,
      n.deviceMemory || 0,
      screen.width + 'x' + screen.height + 'x' + (screen.colorDepth || 0) + 'x' + (window.devicePixelRatio || 1),
      geoGuess().tz + '|' + geoGuess().lang,
      canvasSig(),
      webglSig()
    ];
    return parts.join('~');
  }

  function hashHex(str) {
    // 优先 SHA-256（HTTPS 下可用）；不可用则退回 FNV-1a（只用于兼容老内核）
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str))
        .then(function (buf) {
          var arr = new Uint8Array(buf), out = '';
          for (var i = 0; i < arr.length; i++) out += (arr[i] < 16 ? '0' : '') + arr[i].toString(16);
          return out;
        })
        .catch(function () { return fnv(str); });
    }
    return Promise.resolve(fnv(str));
  }

  function fnv(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function uuid() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    var d = Date.now().toString(16) + Math.random().toString(16).slice(2);
    return d + '-' + Math.random().toString(16).slice(2, 10);
  }

  /* ---------------- 身份（异步收集一次，之后走缓存） ---------------- */
  var identityPromise = null;

  // 隐私模式探针：Safari/Firefox 无痕下 IndexedDB 打开会失败或抛错；Chrome 无痕则放行（见文件头注释）
  function idbProbe() {
    return new Promise(function (resolve) {
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      try {
        var req = indexedDB.open('lg_probe_db', 1);
        req.onupgradeneeded = function () { try { req.result.createObjectStore('t'); } catch (e) {} };
        req.onsuccess = function () { try { req.result.close(); } catch (e) {} fin(true); };
        req.onerror = function () { fin(false); };
        req.onblocked = function () { fin(false); };
        setTimeout(function () { fin(false); }, 1200);
      } catch (e) { fin(false); }
    });
  }

  function identity() {
    if (identityPromise) return identityPromise;
    identityPromise = new Promise(function (resolve) {
      var degraded = false;
      var reason = '';

      // localStorage 可用性（隐私模式下 setItem 会抛）
      if (!lsSet('lg_probe', '1') || lsGet('lg_probe') !== '1') { degraded = true; reason = 'storage'; }
      try { localStorage.removeItem('lg_probe'); } catch (e) {}

      // Cookie 被禁用（部分隐私设置/无痕策略）
      if (navigator.cookieEnabled === false) { degraded = true; reason = reason || 'cookies'; }

      var canvasOk = !!canvasSig();
      if (!canvasOk) { degraded = true; reason = reason || 'canvas'; }
      if (!(window.crypto && crypto.subtle)) { degraded = true; reason = reason || 'crypto'; }

      idbProbe().then(function (ok) {
        if (!ok) { degraded = true; reason = reason || 'idb'; }
        var cached = readObj(ID_KEY);
        if (cached && cached.fpHash && !degraded && (Date.now() - (cached.at || 0) < 30 * 864e5)) {
          resolve(cached);
          return;
        }

        var raw = rawFingerprint();
        // 指纹过短（<120 字符）也按不完整处理
        if (!raw || raw.length < 120) { degraded = true; reason = reason || 'fp-short'; }

        hashHex(raw).then(function (fpHash) {
          var id = {
            uid: (cached && cached.uid) || uuid(),
            fpHash: fpHash,
            fpBits: raw.length,
            geo: geoGuess(),
            ipHash: (cached && cached.ipHash) || '',
            at: Date.now(),
            degraded: degraded,
            reason: reason
          };
          if (degraded) {
            // 降级不写身份缓存：避免留下「假指纹」被后续复用
            resolve(id);
            return;
          }
          lsSet(ID_KEY, JSON.stringify(id));
          resolve(id);
          fetchIpHash(id);
        });
      });
    });
    return identityPromise;
  }

  var detailCache = {};

  // 同步读取游戏自身的 beta.percent（缺失或非法时回落到 DEFAULT_PERCENT）
  function percentOf(game) {
    var raw = game && game.beta ? game.beta.percent : undefined;
    var v = typeof raw === 'number' ? raw : parseInt(raw, 10);
    if (!isFinite(v)) return DEFAULT_PERCENT;
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  function percentFromDetail(game) {
    if (game && game.beta && typeof game.beta.percent === 'number') return Promise.resolve(percentOf(game));
    var id = game && game.id;
    if (!id) return Promise.resolve(DEFAULT_PERCENT);
    if (detailCache[id] !== undefined) return Promise.resolve(detailCache[id]);
    var key = 'lg_beta_detail_' + id;
    var cached = lsGet(key);
    if (cached !== null) {
      // {p, at}：24h 过期，否则站长改了 beta.percent 老用户永远读不到新值
      var v = NaN, at = 0;
      try { var o = JSON.parse(cached); if (o && typeof o.p !== 'undefined') { v = parseInt(o.p, 10); at = o.at || 0; } }
      catch (e) { v = parseInt(cached, 10); }
      if (isFinite(v) && (Date.now() - (at || 0)) < 24 * 3600e3) { detailCache[id] = v; return Promise.resolve(v); }
    }
    // 注意带时间戳：force-cache 下 URL 不变会拿旧文件，靠本地 TTL 兜底过期
    return fetch('/game/data/' + encodeURIComponent(id) + '.json', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var p = (d && d.beta && typeof d.beta.percent === 'number') ? Math.max(0, Math.min(100, Math.round(d.beta.percent))) : DEFAULT_PERCENT;
        detailCache[id] = p;
        lsSet(key, JSON.stringify({ p: p, at: Date.now() }));
        return p;
      })
      .catch(function () { detailCache[id] = DEFAULT_PERCENT; return DEFAULT_PERCENT; });
  }

  /**
   * evaluate(game) → Promise<{
   *   state: 'open' | 'in' | 'out',
   *   status: trial.status,
   *   percent, bucket, degraded, reason, trial
   * }>
   */
  function evaluate(game) {
    var trial = (game && game.trial) || null;
    var status = trial && trial.status ? String(trial.status) : '';
    var forced = devOverride();

    // 静态站没有后端更新 trial.status：按 until 自行过期，避免过期后仍走抽签流程
    if (status === 'trial' && trial.until) {
      var _raw = String(trial.until);
      var _end = Date.parse(_raw.length === 10 ? _raw + 'T23:59:59+08:00' : _raw);
      if (isFinite(_end) && Date.now() > _end) status = 'expired';
    }

    if (status !== 'trial') {
      return Promise.resolve({ state: 'open', status: status || 'none', percent: 100, bucket: null, degraded: false, reason: '', trial: trial });
    }

    return percentFromDetail(game).then(function (percent) {
      if (percent >= 100) {
        return { state: forced || 'in', status: status, percent: percent, bucket: null, degraded: false, reason: '', trial: trial };
      }
      if (forced) {
        return { state: forced, status: status, percent: percent, bucket: null, degraded: false, reason: 'dev', trial: trial };
      }

      var betaStore = readObj(BETA_KEY) || {};
      var rec = betaStore[String(game.id)];
      if (rec && rec.trialStart === (trial && trial.start || '') && rec.percent === percent &&
          (Date.now() - (rec.at || 0)) < 90 * 864e5) {
        return { state: rec.cohort, status: status, percent: percent, bucket: rec.bucket, degraded: false, reason: 'cache', trial: trial };
      }

      return identity().then(function (id) {
        if (id.degraded) {
          return { state: 'out', status: status, percent: percent, bucket: null, degraded: true, reason: id.reason || 'degraded', trial: trial };
        }
        var seed = id.fpHash + '|' + String(game.id) + '|' + ((trial && trial.start) || '');
        return hashHex(seed).then(function (h) {
          var bucket = parseInt(h.slice(0, 8), 16) % 100;
          var cohort = bucket < percent ? 'in' : 'out';
          betaStore[String(game.id)] = {
            cohort: cohort, bucket: bucket, percent: percent,
            trialStart: (trial && trial.start) || '', at: Date.now()
          };
          lsSet(BETA_KEY, JSON.stringify(betaStore));
          return { state: cohort, status: status, percent: percent, bucket: bucket, degraded: false, reason: 'roll', trial: trial };
        });
      });
    });
  }

  /* ---------------- 对外 ---------------- */
  window.LgBeta = {
    evaluate: evaluate,
    identity: identity,
    percentOf: percentOf,
    clear: function () {
      try {
        localStorage.removeItem(ID_KEY); localStorage.removeItem(BETA_KEY);
        // 一并清掉按游戏缓存的 beta.percent，避免改比例后读旧值
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (k && k.indexOf('lg_beta_detail_') === 0) localStorage.removeItem(k);
        }
      } catch (e) {}
      identityPromise = null;
      detailCache = {};
    },
    KEYS: { ID_KEY: ID_KEY, BETA_KEY: BETA_KEY }
  };
})();
