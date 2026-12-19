/* ==========================================================================
 * lelele-game i18n 核心（Phase A 骨架）
 *
 * 设计口径：obsidian 设计文档 §6.11（问卷回收定稿）。
 *
 * 暴露 window.LELELE_I18N：
 *   register(lang, dict)   注册/合并某语言字典（包为 JS 全局，见 q2）
 *   t(key, vars)            取词，占位符 {name} 插值；缺译按回退链（q8）
 *   applyAll()              刷新页面上所有 data-i18n / data-i18n-attr 节点
 *   getLang()               当前语言（读 <html data-lang>）
 *   manifest                注册表只读引用
 *
 * 元素约定：
 *   <span data-i18n="nav.home">返回首页</span>
 *   <a data-i18n="nav.home" data-i18n-attr="title:nav.home">…</a>
 *
 * 兼容性 / 安全：
 *   - 监听现有 langChanged 事件，重读 data-lang 后重刷，不与旧 .zh-inline 体系冲突；
 *   - 页面尚无 data-i18n 节点时 applyAll 空转，核心完全休眠，不影响旧页面（q4 渐进回退）；
 *   - 首屏关键文案仍内联 HTML，字典只补动态/重复短文案，避免首屏闪空（q9）。
 * ========================================================================== */
(function () {
  var MANIFEST = window.LELELE_I18N_MANIFEST || { langs: ['zh', 'en'], fallback: ['en', 'zh'] };
  var packs = {};

  function currentLang() {
    var l = document.documentElement.getAttribute('data-lang');
    return l === 'en' ? 'en' : 'zh';
  }

  function register(lang, dict) {
    if (!packs[lang]) packs[lang] = {};
    if (dict && typeof dict === 'object') {
      Object.keys(dict).forEach(function (k) { packs[lang][k] = dict[k]; });
    }
  }

  // 包为全局对象：页面按 manifest 引入后，核心启动时把 _ZH / _EN 收入注册表
  register('zh', window.LELELE_I18N_ZH);
  register('en', window.LELELE_I18N_EN);

  function raw(lang, key) {
    var p = packs[lang];
    return p && Object.prototype.hasOwnProperty.call(p, key) ? p[key] : undefined;
  }

  // 取词：当前语言 → fallback[0] → fallback[1] → key 本身（q8）
  function t(key, vars) {
    var chain = [currentLang()].concat(MANIFEST.fallback || []);
    var s;
    for (var i = 0; i < chain.length; i++) {
      s = raw(chain[i], key);
      if (s !== undefined && s !== null && s !== '') break;
    }
    if (s === undefined || s === null) return key;
    s = String(s);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return s;
  }

  function applyAll() {
    var i, el, key;
    var nodes = document.querySelectorAll('[data-i18n]');
    for (i = 0; i < nodes.length; i++) {
      el = nodes[i];
      key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    }
    var attrNodes = document.querySelectorAll('[data-i18n-attr]');
    for (i = 0; i < attrNodes.length; i++) {
      el = attrNodes[i];
      var spec = el.getAttribute('data-i18n-attr') || '';
      spec.split(';').forEach(function (pair) {
        var idx = pair.indexOf(':');
        if (idx < 0) return;
        var attr = pair.slice(0, idx).trim();
        var k = pair.slice(idx + 1).trim();
        if (attr && k) el.setAttribute(attr, t(k));
      });
    }
  }

  window.LELELE_I18N = {
    register: register,
    t: t,
    applyAll: applyAll,
    getLang: currentLang,
    manifest: MANIFEST
  };

  // 现有语言切换（common.js setLang）结束后会派发 langChanged，这里重读语言并重刷
  window.addEventListener('langChanged', applyAll);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyAll);
  } else {
    applyAll();
  }
})();
