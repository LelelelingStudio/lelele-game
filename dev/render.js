/* ==========================================================================
 * dev/render.js —— 编辑器左侧的游戏详情预览
 *
 * 为什么用 iframe：
 * dev/detail.css 是从 game.html 的 <style> 整段复制的，里面除了组件样式，还带
 * 页面级规则（* 全局重置、body 的 flex 居中、.main-container 宽度、.top-bar 等）。
 * 这些规则一旦直接注入编辑器页面，就会把编辑器的 body 变成 flex 列居中布局，
 * 页面上到处是"样式丢了"的错觉。放不讲道理地改 detail.css 又会失去和线上一致的外观，
 * 所以这里用 iframe + srcdoc 做隔离：预览文档自己引一份 common.css + detail.css，
 * 编辑器页面完全不受影响，预览外观也和线上详情页一模一样。
 *
 * .lsfp 不是浏览器原生图片：预览文档里同样引 lsfp.js + lsfp-adapter.js，
 * 由适配层把 data-lsfp-src 解码成 blob 再填 src；失败自动回退同名普通图。
 * ========================================================================== */
(function () {
    'use strict';

    var TRANSPARENT = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    var LSFP_RE = /\.lsfp(?=[?#]|$)/i;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function safeUrl(u) {
        var s = String(u || '').trim();
        if (!s) return '';
        if (/^data:image\//i.test(s)) return s;
        if (/^https:\/\//i.test(s) || s.charAt(0) === '/') return s;
        return '';
    }

    function isEn() {
        return document.documentElement.getAttribute('data-lang') === 'en';
    }

    function isLsfp(url) {
        return LSFP_RE.test(String(url || ''));
    }

    function imgTag(url, cls, alt) {
        var u = safeUrl(url);
        if (!u) return '';
        var c = cls ? ' class="' + cls + '"' : '';
        var a = ' alt="' + esc(alt || '') + '"';
        if (isLsfp(u)) {
            return '<img' + c + a + ' data-lsfp-src="' + esc(u) + '" src="' + TRANSPARENT +
                '" data-lsfp-loading="1">';
        }
        return '<img' + c + a + ' src="' + esc(u) + '">';
    }

    function pick(data) {
        var en = isEn();
        return {
            name: en ? (data.name_en || data.name_zh) : (data.name_zh || data.name_en),
            desc: en ? (data.description_en || data.description_zh) : (data.description_zh || data.description_en),
            cat: en ? (data.category_en || data.category_zh) : (data.category_zh || data.category_en),
            age: en ? (data.ageRating_en || data.ageRating_zh) : (data.ageRating_zh || data.ageRating_en)
        };
    }

    function tagsHtml(tags) {
        if (!tags) return '';
        var list = Array.isArray(tags) ? tags : (tags[isEn() ? 'en' : 'zh'] || tags.zh || tags.en || []);
        if (!Array.isArray(list)) return '';
        return list.filter(Boolean).map(function (t) {
            return '<span class="tag">' + esc(t) + '</span>';
        }).join('');
    }

    // 详情卡本体：结构与 class 与 game.html 的详情卡逐层对应
    function cardHtml(data) {
        var en = isEn();
        var v = pick(data);
        var name = v.name || (en ? 'Untitled game' : '未命名游戏');
        var icon = data.icon || '🎮';
        var banner = safeUrl(data.banner) || safeUrl(data.cover);
        var shots = (data.screenshots || []).map(safeUrl).filter(Boolean);
        var logs = (data.updateLog_zh || data.updateLog_en || []).filter(Boolean);

        var h = '';
        h += '<div class="game-detail-card" style="display:block;">';

        // 横幅：有图时 .banner-area 用 background 铺底（和 game.html 一致）
        h += '<div class="banner-area' + (banner ? '' : ' no-image') + '"' +
            (banner ? ' style="background-image:url(&quot;' + esc(banner) + '&quot;);"' : '') + '>';
        if (banner) {
            // .lsfp 无法直接当 background-image，用绝对定位的 img 覆盖在上面
            if (isLsfp(banner)) {
                h += '<img data-lsfp-src="' + esc(banner) + '" src="' + TRANSPARENT +
                    '" data-lsfp-loading="1" ' +
                    'style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;">';
            }
            h += '<div class="banner-icon" style="display:none;">' + esc(icon) + '</div>';
        } else {
            h += '<div class="banner-icon">' + esc(icon) + '</div>';
        }
        h += '</div>';

        h += '<div class="content-area">';

        h += '<div class="header-info"><div class="title-group">';
        h += '<div class="meta-tags">';
        if (v.cat) h += '<span class="tag">' + esc(v.cat) + '</span>';
        if (v.age) h += '<span class="tag">' + esc(v.age) + '</span>';
        if (data.version) h += '<span class="tag">' + esc(data.version) + '</span>';
        h += tagsHtml(data.tags);
        h += '</div>';
        h += '<div class="author-bar">' + (en ? 'by ' : '作者：') +
            esc(data.authorName || data.author || '—') + '</div>';
        h += '</div>';

        // 预览里的按钮只用于看排版
        h += '<div class="action-buttons">';
        h += '<button type="button" class="btn btn-fav" disabled>⭐ ' + (en ? 'Favourite' : '收藏') + '</button>';
        h += '<button type="button" class="btn btn-share" disabled>🔗 ' + (en ? 'Share' : '分享') + '</button>';
        h += '<button type="button" class="btn btn-play" disabled>🎮 ' + (en ? 'Play Game' : '开始游戏') + '</button>';
        h += '</div></div>';

        h += '<div class="title-frame"><h1 class="game-title">' + esc(name) + '</h1></div>';

        h += '<div class="section-title">' + (en ? '📖 Description' : '📖 游戏简介') + '</div>';
        h += '<div class="game-description">' +
            (v.desc ? esc(v.desc).replace(/\n/g, '<br>')
                : '<span style="opacity:.6">' + (en ? 'No description yet' : '还没有填写简介') + '</span>') + '</div>';

        h += '<div class="section-title">' + (en ? '🖼️ Screenshots' : '🖼️ 游戏截图') + '</div>';
        if (shots.length) {
            h += '<div class="screenshots-grid">' + shots.map(function (s) {
                return imgTag(s, 'screenshot-img', 'screenshot');
            }).join('') + '</div>';
        } else {
            h += '<div style="padding:14px;border-radius:10px;background:rgba(120,120,140,.08);' +
                'color:#888;font-size:13px;">' +
                (en ? 'No screenshots yet (at least one is required)' : '还没有截图（至少需要 1 张）') + '</div>';
        }

        h += '<details class="update-log-details" open>';
        h += '<summary class="section-title update-log-summary">' +
            (en ? '📝 Update Log' : '📝 更新日志') + '</summary>';
        if (logs.length) {
            h += '<div class="timeline">' + logs.map(function (lg) {
                return '<div class="timeline-item">' +
                    '<div class="timeline-header">' +
                    '<span class="timeline-version">' + esc(lg.version || (en ? 'Update' : '更新')) + '</span>' +
                    '<span class="timeline-date">' + esc(lg.date || '') + '</span>' +
                    '</div>' +
                    '<div class="timeline-content">' + esc(lg.content || '').replace(/\n/g, '<br>') + '</div>' +
                    '</div>';
            }).join('') + '</div>';
        } else {
            h += '<div style="padding:14px;border-radius:10px;background:rgba(120,120,140,.08);' +
                'color:#888;font-size:13px;">' +
                (en ? 'No entries yet' : '还没有更新记录') + '</div>';
        }
        h += '</details>';

        h += '</div></div>';
        return h;
    }

    // 预览文档：自己带上详情页那套 CSS，与编辑器页面完全隔离
    function buildDoc(data) {
        var lang = isEn() ? 'en' : 'zh';
        var doc = '<!DOCTYPE html><html lang="' + (isEn() ? 'en' : 'zh-CN') +
            '" data-lang="' + lang + '"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<link rel="stylesheet" href="/common.css">' +
            '<link rel="stylesheet" href="/dev/detail.css">' +
            '<style>' +
            /* 预览里去掉页面级的 100vh 与上下留白，让卡片紧贴内容高度 */
            'html,body{min-height:0!important;height:auto!important;}' +
            'body{padding:0!important;overflow:hidden;}' +
            '.main-container{margin:0!important;padding:0!important;max-width:none!important;}' +
            '.banner-area{height:200px;}' +
            '</style></head><body>' +
            '<div class="main-container">' + cardHtml(data) + '</div>' +
            '<script src="/lsfp.js"><\/script>' +
            '<script src="/lsfp-adapter.js"><\/script>' +
            '<script>window.addEventListener("load",function(){try{if(window.LeleleLsfp)window.LeleleLsfp.hydrate(document.body);}catch(e){}});<\/script>' +
            '</body></html>';
        return doc;
    }

    // 预览按桌面宽度渲染再等比缩小：详情页有 768px 的移动端断点，
    // 如果直接按面板宽度铺，窄面板会走移动端样式（按钮竖排成一列），和电脑上看到的不一样。
    // 用 transform: scale 而不是 zoom —— 前者不影响 iframe 的布局宽度，
    // iframe 内部视口始终是 900px，媒体查询才会稳定命中桌面样式。
    var BASE_W = 900;

    function apply(frame, el) {
        var card = frame.parentElement;
        // 用卡片自身宽度算缩放：面板带 18px 内边距，用面板宽度会把预览放大 36px 撑出裁切
        var w = (card && card.clientWidth) || (el && el.clientWidth) || 600;
        var z = Math.min(1, Math.max(0.3, w / BASE_W));
        var h = frame.__docH || 600;
        frame.style.width = BASE_W + 'px';
        frame.style.height = h + 'px';
        frame.style.transform = 'scale(' + z + ')';
        if (card) card.style.height = Math.round(h * z) + 'px';
    }

    function measure(frame, el) {
        try {
            var d = frame.contentDocument;
            var h = Math.max(
                d.body ? d.body.scrollHeight : 0,
                d.documentElement ? d.documentElement.scrollHeight : 0
            );
            if (h > 0) frame.__docH = Math.min(h + 2, 12000);
        } catch (e) { /* 跨域时忽略 */ }
        apply(frame, el);
    }

    function mount(el, data) {
        if (!el) return;

        // 同一个容器重复 mount 时复用 iframe，避免每次输入都重建文档造成闪烁
        var frame = el.querySelector('iframe.dev-preview-iframe');
        if (!frame) {
            el.innerHTML = '<div class="dev-preview-card"><iframe class="dev-preview-iframe" ' +
                'title="game preview" scrolling="no"></iframe></div>';
            frame = el.querySelector('iframe.dev-preview-iframe');
            frame.addEventListener('load', function () { measure(frame, el); });
            // 分隔条拖动 / 窗口缩放时重新算缩放比
            if (window.ResizeObserver) {
                new ResizeObserver(function () { apply(frame, el); }).observe(el);
            } else {
                window.addEventListener('resize', function () { apply(frame, el); });
            }
        }
        frame.srcdoc = buildDoc(data);
    }

    window.LgDevRender = { mount: mount, escape: esc, isLsfp: isLsfp };
})();