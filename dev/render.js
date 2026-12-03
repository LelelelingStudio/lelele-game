/* ==========================================================================
 * dev/render.js —— 编辑器左侧的游戏详情预览
 * 用 game.html 同一套 class 名 + dev/detail.css（从 game.html 复制而来），
 * 所以外观与线上详情页一致；但不加载推荐、论坛、评论等与编辑无关的模块。
 *
 * .lsfp 不是浏览器原生图片：这里只输出 data-lsfp-src，由 lsfp-adapter.js
 * 解码成 blob 后填进 src；解码失败时适配层会自动回退到同名普通图。
 * ========================================================================== */
(function () {
    'use strict';

    // 1x1 透明 GIF：解码前占位，避免破图与布局跳动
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

    // 统一生成图片标签：.lsfp 走适配层，其余直接给 src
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

    function mount(el, data) {
        if (!el) return;
        var v = pick(data);
        var name = v.name || (isEn() ? 'Untitled game' : '未命名游戏');
        var icon = data.icon || '🎮';
        var banner = safeUrl(data.banner);
        var cover = safeUrl(data.cover) || banner;
        var shots = (data.screenshots || []).map(safeUrl).filter(Boolean);
        var logs = (data.updateLog_zh || data.updateLog_en || []).filter(Boolean);

        var html = '';
        html += '<div class="dev-preview-inner">';

        // 横幅
        html += '<div class="banner-area">';
        if (banner) {
            html += imgTag(banner, 'game-banner', 'banner');
        } else {
            html += '<div class="game-banner dev-banner-empty">' +
                (cover ? imgTag(cover, '', '') : '<span>' + esc(icon) + '</span>') +
                '</div>';
        }
        html += '</div>';

        // 顶部信息
        html += '<div class="dev-meta">';
        html += '<div class="dev-meta-icon">' + (cover
            ? imgTag(cover, '', '')
            : '<span>' + esc(icon) + '</span>') + '</div>';
        html += '<div class="dev-meta-main">';
        html += '<div class="meta-tags">';
        if (v.cat) html += '<span class="tag tag-cat">' + esc(v.cat) + '</span>';
        if (v.age) html += '<span class="tag">' + esc(v.age) + '</span>';
        if (data.version) html += '<span class="tag">' + esc(data.version) + '</span>';
        html += tagsHtml(data.tags);
        html += '</div>';
        html += '<div class="author-bar">' + (isEn() ? 'by ' : '作者：') + esc(data.authorName || data.author || '—') + '</div>';
        html += '</div></div>';

        // 标题
        html += '<div class="title-frame"><h1 class="game-title">' + esc(name) + '</h1></div>';

        // 简介
        html += '<div class="section-title">' + (isEn() ? '📖 Description' : '📖 游戏简介') + '</div>';
        html += '<div class="game-description">' + (v.desc ? esc(v.desc).replace(/\n/g, '<br>') : '<span class="dev-empty">' + (isEn() ? 'No description yet' : '还没有填写简介') + '</span>') + '</div>';

        // 截图
        html += '<div class="section-title">' + (isEn() ? '🖼️ Screenshots' : '🖼️ 游戏截图') + '</div>';
        if (shots.length) {
            html += '<div class="screenshots-grid">' + shots.map(function (s) {
                return imgTag(s, 'screenshot-img', 'screenshot');
            }).join('') + '</div>';
        } else {
            html += '<div class="dev-empty dev-empty-box">' + (isEn() ? 'No screenshots yet (at least one is required)' : '还没有截图（至少需要 1 张）') + '</div>';
        }

        // 更新日志
        html += '<div class="section-title">' + (isEn() ? '📝 Update Log' : '📝 更新日志') + '</div>';
        if (logs.length) {
            html += '<div class="dev-timeline">' + logs.map(function (lg) {
                return '<div class="timeline-item">' +
                    '<div class="timeline-header">' +
                    '<span class="timeline-version">' + esc(lg.version || '') + '</span>' +
                    '<span class="timeline-date">' + esc(lg.date || '') + '</span>' +
                    '</div>' +
                    '<div class="timeline-content">' + esc(lg.content || '').replace(/\n/g, '<br>') + '</div>' +
                    '</div>';
            }).join('') + '</div>';
        } else {
            html += '<div class="dev-empty dev-empty-box">' + (isEn() ? 'No entries yet' : '还没有更新记录') + '</div>';
        }

        html += '</div>';
        el.innerHTML = html;

        // 交给站内适配层：解码成功显示图，失败自动回退同名 png/jpg
        if (window.LeleleLsfp && typeof window.LeleleLsfp.hydrate === 'function') {
            window.LeleleLsfp.hydrate(el);
        }
    }

    window.LgDevRender = { mount: mount, escape: esc, isLsfp: isLsfp };
})();