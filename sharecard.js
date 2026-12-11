/* ==========================================================================
 * lelele-game · 分享卡图（纯前端 canvas）+ 分享渠道面板
 *
 * 为什么不是「动态 og:image」：
 *   爬虫抓的是静态 HTML，不会执行页面 JS，所以动态预览图必须由服务端/构建时生成。
 *   这里给玩家一张可以保存 / 发群里的 1200x630 卡图（纯前端 canvas 实时绘制，不依赖任何预生成文件）；
 *   分享落地页统一为 /share.html?id=<id>，链接预览用站点级 og-default.png 兜底。
 *
 * 2026-11-30 改版：
 *   1) 左下品牌名统一 `LeleleGame`，域名补 `https://`；
 *   2) 作者按语言分别取 name_zh / name_en（英文卡不再出现中文名）；
 *   3) 英文卡右下印章 = logo + `LeleleGame`（中文卡 = logo + 了了了游），牌宽按文字自适应；
 *   4) 作者是官方（authors/index.json `official: true`）时，卡上带 ⭐ 官方角标；
 *   5) **公测游戏（trial.status === 'trial'）卡图强制像素化 + 马赛克**，且带 🧪 角标——
 *      中签玩家也一样，避免把未公开内容截出去；
 *   6) 分享渠道：主区恒定 5 个（按语言/时区智能判断，判不出用默认组），另有「更多」二级面板。
 * ========================================================================== */
(function () {
    'use strict';

    var W = 1200, H = 630;

    var logoImg = null;
    try {
        logoImg = new Image();
        logoImg.onload = function () { if (window.__scRepaint) window.__scRepaint(); };
        logoImg.src = '/lelelegame.svg';
    } catch (e) { logoImg = null; }

    /* 配色 */
    var THEMES = [
        { id: 'midnight', zh: '紫夜', en: 'Midnight', from: '#4f46e5', to: '#0b1020', ink: '#ffffff', sub: 'rgba(199,210,254,0.95)', faint: 'rgba(148,163,184,0.85)', badge: 'rgba(255,255,255,0.14)', badgeInk: '#ffffff' },
        { id: 'ocean', zh: '深海', en: 'Ocean', from: '#0ea5e9', to: '#08243f', ink: '#ffffff', sub: 'rgba(186,230,253,0.95)', faint: 'rgba(186,230,253,0.8)', badge: 'rgba(255,255,255,0.14)', badgeInk: '#ffffff' },
        { id: 'jade', zh: '青玉', en: 'Jade', from: '#0d9488', to: '#042f2e', ink: '#ffffff', sub: 'rgba(153,246,228,0.95)', faint: 'rgba(153,246,228,0.8)', badge: 'rgba(255,255,255,0.14)', badgeInk: '#ffffff' },
        { id: 'forest', zh: '森野', en: 'Forest', from: '#22c55e', to: '#0b2e1a', ink: '#ffffff', sub: 'rgba(187,247,208,0.95)', faint: 'rgba(187,247,208,0.8)', badge: 'rgba(255,255,255,0.14)', badgeInk: '#ffffff' },
        { id: 'sunset', zh: '落日', en: 'Sunset', from: '#f97316', to: '#5c1a05', ink: '#ffffff', sub: 'rgba(254,215,170,0.95)', faint: 'rgba(254,215,170,0.8)', badge: 'rgba(255,255,255,0.16)', badgeInk: '#ffffff' },
        { id: 'paper', zh: '纸白', en: 'Paper', from: '#f8fafc', to: '#dbeafe', ink: '#0f172a', sub: '#3b4b6b', faint: 'rgba(71,85,105,0.75)', badge: 'rgba(79,70,229,0.12)', badgeInk: '#4338ca' }
    ];
    var DEFAULT_THEME = 'midnight';

    function isEn() { return document.documentElement.getAttribute('data-lang') === 'en'; }
    function t(zh, en) { return isEn() ? en : zh; }
    function themeLabel(th) { return isEn() ? th.en : th.zh; }
    function findTheme(id) {
        for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
        return THEMES[0];
    }
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function wrapText(ctx, text, maxWidth) {
        var lines = [], line = '';
        var hasSpace = /\s/.test(text);
        var units = hasSpace ? text.split(/(\s+)/) : Array.from(text);
        for (var i = 0; i < units.length; i++) {
            var test = line + units[i];
            if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = units[i].replace(/^\s+/, ''); }
            else { line = test; }
        }
        if (line) lines.push(line);
        return lines;
    }

    var FONT = '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';

    // 静态站没有后端更新 trial.status，按 until 自己算截止；过期后不再打码
    function isBeta(game) {
        if (!game || !game.trial || game.trial.status !== 'trial') return false;
        if (!game.trial.until) return true;
        var u = new Date(String(game.trial.until) + 'T23:59:59');
        return isNaN(u.getTime()) ? true : Date.now() <= u.getTime();
    }

    /* ---------- 画游戏图标：公测时做像素化 + 马赛克 ---------- */
    function drawIcon(ctx, game, th, x, y, size) {
        var beta = isBeta(game);
        var icon = game.icon || '🎮';
        roundRect(ctx, x - 28, y - 28, size + 56, size + 56, 36);
        ctx.fillStyle = th.id === 'paper' ? 'rgba(79,70,229,0.10)' : 'rgba(255,255,255,0.14)';
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (!beta) {
            ctx.font = (size * 0.62) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
            ctx.fillStyle = th.id === 'paper' ? th.ink : '#ffffff';
            ctx.fillText(icon, x + size / 2, y + size / 2 + 4);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            return;
        }

        // 公测：先画到一个极小画布再放大（最近邻），得到马赛克像素块
        var tiny = document.createElement('canvas');
        var px = 6;                      // 每边 6 个像素块
        tiny.width = px; tiny.height = px;
        var tctx = tiny.getContext('2d');
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        tctx.font = '10px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        tctx.fillStyle = th.id === 'paper' ? th.ink : '#ffffff';
        tctx.fillText(icon, px / 2, px / 2 + 1);

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, x, y, size, size);
        // 再叠一层高斯模糊，确保只剩色块轮廓（不支持 filter 的浏览器仍有上面的马赛克兜底）
        try {
            ctx.filter = 'blur(26px)';
            ctx.drawImage(tiny, x, y, size, size);
            ctx.filter = 'none';
        } catch (e) {}
        ctx.restore();

        // 再叠一层方格网格，确保"糊且成块"，截图也看不出原图
        var step = size / px;
        ctx.strokeStyle = th.id === 'paper' ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        for (var i = 0; i <= px; i++) {
            ctx.beginPath(); ctx.moveTo(x + i * step, y); ctx.lineTo(x + i * step, y + size); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x, y + i * step); ctx.lineTo(x + size, y + i * step); ctx.stroke();
        }
        // 磨砂罩：把剩余色块再压一层，避免能看出图形轮廓
        roundRect(ctx, x, y, size, size, 20);
        ctx.fillStyle = th.id === 'paper' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
    }

    /* ---------- 角标（胶囊）：自动宽 ---------- */
    function drawChip(ctx, text, x, y, th, opts) {
        opts = opts || {};
        var padX = 16, h = 46, fs = 24;
        ctx.font = '700 ' + fs + 'px ' + FONT;
        var tw = ctx.measureText(text).width;
        var w = tw + padX * 2;
        roundRect(ctx, x, y, w, h, h / 2);
        ctx.fillStyle = opts.bg || (th.id === 'paper' ? 'rgba(79,70,229,0.14)' : 'rgba(255,255,255,0.18)');
        ctx.fill();
        ctx.fillStyle = opts.ink || th.badgeInk;
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + padX, y + h / 2 + 1);
        ctx.textBaseline = 'top';
        return w;
    }

    function drawCard(game, theme) {
        var th = theme || findTheme(DEFAULT_THEME);
        var canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        var ctx = canvas.getContext('2d');
        var en = isEn();

        // 背景渐变
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, th.from); g.addColorStop(1, th.to);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

        // 装饰圆
        var deco = th.id === 'paper' ? 'rgba(79,70,229,0.10)' : 'rgba(255,255,255,0.06)';
        ctx.fillStyle = deco;
        ctx.beginPath(); ctx.arc(1010, 90, 240, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(1140, 560, 200, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = th.id === 'paper' ? 'rgba(79,70,229,0.06)' : 'rgba(255,255,255,0.04)';
        ctx.beginPath(); ctx.arc(90, 590, 170, 0, Math.PI * 2); ctx.fill();

        // 图标（公测像素化）
        drawIcon(ctx, game, th, 92, 94, 128);

        // 游戏名
        var name = en ? (game.name_en || game.name_zh || '') : (game.name_zh || game.name_en || '');
        var size = name.length > 12 ? 72 : 92;
        ctx.fillStyle = th.ink;
        ctx.font = '700 ' + size + 'px ' + FONT;
        var lines = wrapText(ctx, name, W - 340);
        lines.slice(0, 2).forEach(function (line, i) { ctx.fillText(line, 280, 84 + i * (size + 12)); });

        // 副标题：分类 · 作者（按语言取名字）
        var cat = en ? (game.category_en || '') : (game.category_zh || '');
        var author = game.__author ? (en ? (game.__author.en || game.__author.zh) : (game.__author.zh || game.__author.en)) : '';
        var parts = [];
        if (cat) parts.push(cat);
        if (author) parts.push((en ? 'by ' : '作者 ') + author);
        var sub = parts.join(' · ');
        var subY = 84 + Math.min(lines.length, 2) * (size + 12) + 8;
        ctx.font = '500 40px ' + FONT;
        ctx.fillStyle = th.sub;
        if (sub) ctx.fillText(sub, 280, subY);

        // 官方角标（画在副标题右侧）
        if (game.__author && game.__author.official) {
            var wSub = sub ? ctx.measureText(sub).width : 0;
            drawChip(ctx, en ? '⭐ OFFICIAL' : '⭐ 官方', 280 + wSub + 18, subY - 12, th,
                { bg: th.id === 'paper' ? 'rgba(245,158,11,0.18)' : 'rgba(251,191,36,0.28)', ink: th.id === 'paper' ? '#92400e' : '#fff7d6' });
        }

        // 公测角标（右上）
        if (isBeta(game)) {
            ctx.font = '700 24px ' + FONT;
            var txt = en ? '🧪 Closed beta' : '🧪 公测中';
            var w = ctx.measureText(txt).width + 32;
            drawChip(ctx, txt, W - w - 64, 64, th, { bg: th.id === 'paper' ? 'rgba(245,158,11,0.18)' : 'rgba(245,158,11,0.26)', ink: th.id === 'paper' ? '#92400e' : '#fde68a' });
        }

        // 标语
        ctx.font = '600 46px ' + FONT;
        ctx.fillStyle = th.ink;
        ctx.fillText(t('点开就能玩，不用注册', 'Play right away — no sign-up'), 80, 396);

        // 域名（带 https://）
        ctx.font = '600 32px ' + FONT;
        ctx.fillStyle = th.faint;
        ctx.fillText('https://game.leleleling.site', 80, 462);
        // 品牌名：统一 LeleleGame（不再有空格）
        ctx.font = '700 30px ' + FONT;
        ctx.fillStyle = th.sub;
        ctx.fillText('LeleleGame', 80, 516);

        // 右下印章：logo + 品牌名（中英同一套版式，宽度按文字自适应）
        var badgeText = en ? 'LeleleGame' : '了了了游';
        var badgeH = 78;
        ctx.font = '700 29px ' + FONT;
        var textW = ctx.measureText(badgeText).width;
        var badgeW = 20 + 40 + 14 + textW + 24;
        var bx = W - badgeW - 62, by = H - badgeH - 56;
        roundRect(ctx, bx, by, badgeW, badgeH, 18);
        ctx.fillStyle = th.badge; ctx.fill();

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        if (logoImg && logoImg.complete && logoImg.naturalWidth) {
            roundRect(ctx, bx + 20, by + 19, 40, 40, 10);
            ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
            ctx.drawImage(logoImg, bx + 22, by + 21, 36, 36);
        } else {
            roundRect(ctx, bx + 22, by + 21, 36, 36, 9);
            ctx.strokeStyle = th.badgeInk; ctx.lineWidth = 2; ctx.stroke();
            ctx.font = '700 23px ' + FONT; ctx.fillStyle = th.badgeInk;
            ctx.fillText('L', bx + 40, by + badgeH / 2 + 1);
        }
        ctx.textAlign = 'left';
        ctx.font = '700 29px ' + FONT;
        ctx.fillStyle = th.badgeInk;
        ctx.fillText(badgeText, bx + 74, by + badgeH / 2 + 1);
        ctx.textBaseline = 'top';

        return canvas;
    }

    /* ---------- 作者：中英名 + 官方标记 ---------- */
    function resolveAuthor(game) {
        var raw = game.author;
        if (!raw) return Promise.resolve({ zh: '', en: '', official: false });
        var isNumeric = typeof raw === 'number' || /^\d+$/.test(String(raw));
        if (!isNumeric) return Promise.resolve({ zh: String(raw), en: String(raw), official: false });
        return fetch('/authors/index.json', { cache: 'force-cache' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (list) {
                if (!Array.isArray(list)) return { zh: '', en: '', official: false };
                for (var i = 0; i < list.length; i++) {
                    if (String(list[i].id) === String(raw)) {
                        return {
                            zh: list[i].name_zh || list[i].name_en || '',
                            en: list[i].name_en || list[i].name_zh || '',
                            official: !!list[i].official
                        };
                    }
                }
                return { zh: '', en: '', official: false };
            })
            .catch(function () { return { zh: '', en: '', official: false }; });
    }

    /* ---------- 渠道 ---------- */
    // 统一走 share.html?id=：一款游戏一个动态页，新增游戏不需要额外生成任何文件
    function gameShareUrl(game) {
        var nm = isEn() ? (game.name_en || game.name_zh || '') : (game.name_zh || game.name_en || '');
        return window.location.origin + '/share.html?id=' + encodeURIComponent(game.id || '') +
            '&game=' + encodeURIComponent(nm) + '&lang=' + (isEn() ? 'en' : 'zh');
    }
    function markOwnShare(game) {
        try { localStorage.setItem('lg_share_own_' + game.id, String(Date.now())); } catch (e) {}
    }

    function shareText(game) {
        var name = isEn() ? (game.name_en || game.name_zh || '') : (game.name_zh || game.name_en || '');
        return (isEn() ? 'Check out ' + name + ' on LeleleGame: ' : '我在了了了游发现一款游戏：' + name + ' ');
    }

    // 国内时区/中文界面 → cn 组；其它 → intl；判不出 → default
    function localeGroup() {
        var lang = (navigator.language || '').toLowerCase();
        var tz = '';
        try { tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || ''; } catch (e) {}
        var cnTz = /^Asia\/(Shanghai|Chongqing|Urumqi|Harbin)$/i.test(tz);
        if (lang.indexOf('zh') === 0 || cnTz) return 'cn';
        if (!lang && !tz) return 'default';
        return 'intl';
    }

    function isTouchDevice() {
        try {
            return (window.matchMedia && matchMedia('(pointer: coarse)').matches) ||
                /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
                window.innerWidth <= 820;
        }
        catch (e) { return false; }
    }

    function channelUrl(key, game) {
        var url = gameShareUrl(game);
        var text = shareText(game);
        var u = encodeURIComponent(url), tx = encodeURIComponent(text);
        switch (key) {
            case 'x': return 'https://twitter.com/intent/tweet?text=' + tx + '&url=' + u;
            case 'weibo': return 'https://service.weibo.com/share/share.php?url=' + u + '&title=' + tx;
            case 'qzone': return 'https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=' + u + '&title=' + tx;
            case 'telegram': return 'https://t.me/share/url?url=' + u + '&text=' + tx;
            case 'whatsapp': return 'https://api.whatsapp.com/send?text=' + encodeURIComponent(text + ' ' + url);
            case 'facebook': return 'https://www.facebook.com/sharer/sharer.php?u=' + u;
            case 'reddit': return 'https://www.reddit.com/submit?url=' + u + '&title=' + tx;
            case 'linkedin': return 'https://www.linkedin.com/sharing/share-offsite/?url=' + u;
            case 'pinterest': return 'https://pinterest.com/pin/create/button/?url=' + u + '&description=' + tx;
            case 'tumblr': return 'https://www.tumblr.com/widgets/share/tool?canonicalUrl=' + u + '&caption=' + tx;
            case 'bluesky': return 'https://bsky.app/intent/compose?text=' + encodeURIComponent(text + ' ' + url);
            case 'mastodon': return 'https://mastodon.social/share?text=' + encodeURIComponent(text + ' ' + url);
            case 'line': return 'https://social-plugins.line.me/lineit/share?url=' + u;
            case 'vk': return 'https://vk.com/share.php?url=' + u + '&title=' + tx;
            case 'mail': return 'mailto:?subject=' + encodeURIComponent(game.name_zh || game.name_en || '') + '&body=' + encodeURIComponent(text + ' ' + url);
            case 'sms': return 'sms:?&body=' + encodeURIComponent(text + ' ' + url);
            default: return url;
        }
    }

    function intent(key, game) {
        var href = channelUrl(key, game);
        if (key === 'mail' || key === 'sms') { window.location.href = href; return; }
        window.open(href, '_blank', 'noopener,noreferrer');
    }

    /* ---------- 保存 / 系统分享 / 复制 ---------- */
    function fileSafeName(s) {
        return String(s || 'game').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
    }

    function canvasBlob(canvas, type, quality) {
        return new Promise(function (resolve) {
            if (!canvas.toBlob) { resolve(null); return; }
            canvas.toBlob(function (b) { resolve(b); }, type || 'image/jpeg', quality);
        });
    }

    function download(game, theme) {
        var th = theme || findTheme(DEFAULT_THEME);
        return canvasBlob(drawCard(game, th), 'image/jpeg', 0.92).then(function (blob) {
            if (!blob) return false;
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = fileSafeName(game.name_zh || game.name_en || game.id) + t('-分享图-', '-share-') + th.id + '.jpg';
            document.body.appendChild(a); a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
            if (window.toast) window.toast(t('分享图已保存，可以直接发群里', 'Share card saved — post it anywhere'));
            return true;
        });
    }

    function copyImageToClipboard(game, theme) {
        var th = theme || findTheme(DEFAULT_THEME);
        return new Promise(function (resolve) {
            if (!navigator.clipboard || typeof ClipboardItem === 'undefined' || !navigator.clipboard.write || !HTMLCanvasElement.prototype.toBlob) { resolve(false); return; }
            canvasBlob(drawCard(game, th), 'image/png').then(function (blob) {
                if (!blob) { resolve(false); return; }
                try {
                    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
                        .then(function () { resolve(true); }).catch(function () { resolve(false); });
                } catch (e) { resolve(false); }
            });
        });
    }

    function systemShare(game, theme) {
        var th = theme || findTheme(DEFAULT_THEME);
        var payload = { title: t('分享图', 'Share card'), text: shareText(game), url: gameShareUrl(game) };
        return canvasBlob(drawCard(game, th), 'image/jpeg', 0.92).then(function (blob) {
            if (!blob || !navigator.share) return false;
            var file = null;
            try { file = new File([blob], fileSafeName(game.name_en || game.name_zh) + '.jpg', { type: 'image/jpeg' }); } catch (e) { file = null; }
            var withFile = file && navigator.canShare && navigator.canShare({ files: [file] });
            var data = withFile ? { files: [file], title: payload.title, text: payload.text } : payload;
            return navigator.share(data).then(function () { return true; }).catch(function () { return false; });
        });
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; });
        }
        try {
            var ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            var ok = document.execCommand('copy'); ta.remove();
            return Promise.resolve(ok);
        } catch (e) { return Promise.resolve(false); }
    }

    /* ---------- 面板样式 ---------- */
    var STYLE_ID = 'lelele-sharecard-style';
    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = [
            '.sc-mask{position:fixed;inset:0;z-index:99998;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);}',
            '.sc-panel{width:min(680px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:18px;padding:18px 18px 14px;box-sizing:border-box;box-shadow:0 20px 60px rgba(15,23,42,.35);font-family:' + FONT + ';color:#0f172a;}',
            '.sc-panel h3{margin:0 0 4px;font-size:1rem;font-weight:800;}',
            '.sc-panel p{margin:0 0 12px;font-size:.8rem;color:#64748b;}',
            '.sc-preview{width:100%;border-radius:12px;display:block;background:#0b1020;border:1px solid rgba(148,163,184,.25);}',
            '.sc-swatches{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 10px;}',
            '.sc-sw{border:2px solid transparent;border-radius:10px;padding:0;cursor:pointer;width:74px;height:44px;display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.45);box-shadow:0 2px 8px rgba(15,23,42,.12);}',
            '.sc-sw[data-on="1"]{border-color:#4338ca;box-shadow:0 0 0 3px rgba(67,56,202,.18);}',
            '.sc-share-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:14px 0 0;}',
            '.sc-share-row[data-n="6"]{grid-template-columns:repeat(6,minmax(0,1fr));}',
            '.sc-more-link{display:block;width:100%;margin:10px 0 0;padding:8px 0;border:0;background:transparent;color:#4338ca;font:inherit;font-size:.8rem;font-weight:700;cursor:pointer;text-align:center;}',
            'html.dark-mode .sc-more-link{color:#a5b4fc;}',
            '.sc-share{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:64px;padding:8px 4px;border-radius:12px;border:1px solid #e2e8f0;background:#f8fafc;color:#0f172a;font-size:.76rem;font-weight:700;cursor:pointer;text-align:center;text-decoration:none;}',
            '.sc-share:hover{background:#eef2ff;border-color:#c7d2fe;}',
            '.sc-share span.ico{font-size:1.15rem;line-height:1;}',
            '.sc-more{border:1px dashed #cbd5e1;background:#fff;}',
            '.sc-more-panel{display:none;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px;padding-top:10px;border-top:1px dashed #e2e8f0;}',
            '.sc-more-panel[data-open="1"]{display:grid;}',
            '.sc-more-panel .sc-share{min-height:52px;font-size:.72rem;background:#fff;}',
            '.sc-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:14px;}',
            '.sc-btn{font:inherit;font-size:.86rem;font-weight:700;border-radius:10px;padding:9px 14px;border:1px solid transparent;cursor:pointer;}',
            '.sc-btn--ghost{background:#f1f5f9;color:#334155;border-color:#e2e8f0;}',
            'html.dark-mode .sc-panel{background:#111827;color:#e2e8f0;}',
            'html.dark-mode .sc-panel p{color:#94a3b8;}',
            'html.dark-mode .sc-share{background:#1f2937;border-color:#374151;color:#e2e8f0;}',
            'html.dark-mode .sc-share:hover{background:#312e81;border-color:#4338ca;}',
            'html.dark-mode .sc-more-panel{border-color:#374151;}',
            'html.dark-mode .sc-btn--ghost{background:#1f2937;color:#e2e8f0;border-color:#374151;}',
            '@media (max-width:560px){.sc-share-row,.sc-share-row[data-n="6"]{grid-template-columns:repeat(3,minmax(0,1fr));}.sc-more-panel{grid-template-columns:repeat(3,minmax(0,1fr));}.sc-sw{width:58px;height:38px;font-size:.66rem;}}'
        ].join('\n');
        document.head.appendChild(st);
    }

    var currentThemeId = DEFAULT_THEME;
    try { currentThemeId = localStorage.getItem('lelele_share_card_theme') || DEFAULT_THEME; } catch (e) {}

    function shareActionsForGroup(group) {
        var save = isTouchDevice() ? t('💾|保存到相册', '💾|Save to Photos') : t('💾|下载图片', '💾|Download image');
        var sys = t('📤|系统分享', '📤|Share…');
        var copyImg = t('📋|复制图片', '📋|Copy image');
        var copyLink = t('🔗|复制链接', '🔗|Copy link');
        var x = '𝕏|X';
        if (group === 'cn') {
            return [
                { key: 'save', icon: save },
                { key: 'copyimg', icon: copyImg },
                { key: 'system', icon: sys },
                { key: 'copylink', icon: copyLink },
                { key: 'weibo', icon: '🟠|' + t('微博', 'Weibo') },
                { key: 'qzone', icon: '💠|' + t('QQ空间', 'QZone') }
            ];
        }
        if (group === 'intl') {
            return [
                { key: 'save', icon: save },
                { key: 'system', icon: sys },
                { key: 'copyimg', icon: copyImg },
                { key: 'x', icon: x },
                { key: 'copylink', icon: copyLink }
            ];
        }
        return [
            { key: 'save', icon: save },
            { key: 'copyimg', icon: copyImg },
            { key: 'copylink', icon: copyLink },
            { key: 'x', icon: x },
            { key: 'mail', icon: '✉️|' + t('邮箱', 'Email') }
        ];
    }

    var MORE_CHANNELS = [
        { key: 'x', icon: '𝕏|X / Twitter' },
        { key: 'weibo', icon: '🟠|' + '微博' },
        { key: 'qzone', icon: '💠|' + 'QQ空间' },
        { key: 'telegram', icon: '✈️|Telegram' },
        { key: 'whatsapp', icon: '🟢|WhatsApp' },
        { key: 'facebook', icon: 'f|Facebook' },
        { key: 'reddit', icon: '🟥|Reddit' },
        { key: 'linkedin', icon: 'in|LinkedIn' },
        { key: 'pinterest', icon: '📌|Pinterest' },
        { key: 'tumblr', icon: 't|Tumblr' },
        { key: 'bluesky', icon: '🦋|Bluesky' },
        { key: 'mastodon', icon: '🐘|Mastodon' },
        { key: 'line', icon: '💚|LINE' },
        { key: 'vk', icon: 'VK|VK' },
        { key: 'mail', icon: '✉️|Email' },
        { key: 'sms', icon: '💬|SMS' },
        { key: 'text', icon: '📝|' + '文案 / Text' }
    ];

    function openPanel(game) {
        injectStyle();
        var group = localeGroup();
        var mask = document.createElement('div');
        mask.className = 'sc-mask';
        mask.innerHTML =
            '<div class="sc-panel" role="dialog" aria-modal="true" aria-label="' + t('分享图', 'Share card') + '">' +
            '<h3>' + t('分享图', 'Share card') + '</h3>' +
            '<p>' + t('选个配色；公测游戏的卡图会自动打码，中签玩家也一样。', 'Pick a palette — beta games are pixelated on the card, even for selected players.') + '</p>' +
            '<canvas class="sc-preview" width="1200" height="630"></canvas>' +
            '<div class="sc-swatches" role="radiogroup"></div>' +
            '<div class="sc-share-row" id="scShareRow"></div>' +
            '<div class="sc-more-panel" id="scMorePanel" data-open="0"></div>' +
            '<div class="sc-actions">' +
            '<button type="button" class="sc-btn sc-btn--ghost" data-act="close">' + t('关闭', 'Close') + '</button>' +
            '</div></div>';

        var preview = mask.querySelector('.sc-preview');
        var pctx = preview.getContext('2d');
        var swWrap = mask.querySelector('.sc-swatches');

        function paint(id) {
            currentThemeId = id;
            try { localStorage.setItem('lelele_share_card_theme', id); } catch (e) {}
            pctx.clearRect(0, 0, W, H);
            pctx.drawImage(drawCard(game, findTheme(id)), 0, 0);
            Array.prototype.forEach.call(swWrap.children, function (b) {
                b.setAttribute('data-on', b.getAttribute('data-theme') === id ? '1' : '0');
            });
        }
        window.__scRepaint = function () { paint(currentThemeId); };

        THEMES.forEach(function (theme) {
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'sc-sw'; b.setAttribute('data-theme', theme.id);
            b.title = themeLabel(theme);
            b.style.background = 'linear-gradient(135deg,' + theme.from + ',' + theme.to + ')';
            if (theme.id === 'paper') b.style.color = '#4338ca';
            b.textContent = themeLabel(theme);
            b.addEventListener('click', function () { paint(theme.id); });
            swWrap.appendChild(b);
        });

        function close() {
            document.removeEventListener('keydown', onKey);
            if (window.__scRepaint) window.__scRepaint = null;
            if (mask.parentNode) mask.parentNode.removeChild(mask);
        }
        function onKey(e) { if (e.key === 'Escape') close(); }

        function label(icon) {
            var p = String(icon).split('|');
            return { ico: p[0], txt: p[1] || '' };
        }

        function runAction(key) {
            if (key === 'save') { download(game, findTheme(currentThemeId)); return; }
            if (key === 'system') {
                markOwnShare(game);
                systemShare(game, findTheme(currentThemeId)).then(function (ok) {
                    if (!ok) download(game, findTheme(currentThemeId));
                });
                return;
            }
            if (key === 'copyimg') {
                copyImageToClipboard(game, findTheme(currentThemeId)).then(function (ok) {
                    if (window.toast) window.toast(ok ? t('图片已复制，可直接粘贴', 'Image copied — paste it anywhere')
                        : t('此浏览器不支持复制图片，请用下载', 'Copy unsupported — use Download'));
                    if (!ok) download(game, findTheme(currentThemeId));
                });
                return;
            }
            if (key === 'copylink') {
                markOwnShare(game);
                copyText(gameShareUrl(game)).then(function (ok) {
                    if (window.toast) window.toast(ok ? t('链接已复制', 'Link copied') : t('复制失败，请手动选择链接', 'Copy failed'));
                });
                return;
            }
            if (key === 'text') {
                markOwnShare(game);
                copyText(shareText(game) + ' ' + gameShareUrl(game)).then(function (ok) {
                    if (window.toast) window.toast(ok ? t('分享文案已复制', 'Share text copied') : t('复制失败', 'Copy failed'));
                });
                return;
            }
            intent(key, game);
        }

        function makeBtn(item) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'sc-share';
            var l = label(item.icon);
            b.innerHTML = '<span class="ico">' + l.ico + '</span><span>' + l.txt + '</span>';
            b.addEventListener('click', function () { runAction(item.key); });
            return b;
        }

        var row = mask.querySelector('#scShareRow');
        var more = mask.querySelector('#scMorePanel');
        var rowItems = shareActionsForGroup(group);
        row.setAttribute('data-n', String(rowItems.length));
        rowItems.forEach(function (it) { row.appendChild(makeBtn(it)); });

        // 「更多」是文字链，单独一行，绝不挤进主区 5 个格子
        var moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'sc-more-link';
        moreBtn.textContent = t('更多分享方式 ⌄', 'More options ⌄');
        moreBtn.addEventListener('click', function () {
            var open = more.getAttribute('data-open') === '1';
            more.setAttribute('data-open', open ? '0' : '1');
            moreBtn.textContent = open ? t('更多分享方式 ⌄', 'More options ⌄') : t('收起 ⌃', 'Less ⌃');
        });
        mask.querySelector('.sc-panel').insertBefore(moreBtn, more);

        MORE_CHANNELS.forEach(function (it) {
            // 已经在主区的渠道不重复出现在更多里
            if (shareActionsForGroup(group).some(function (x) { return x.key === it.key; })) return;
            more.appendChild(makeBtn(it));
        });

        mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
        mask.querySelector('[data-act="close"]').addEventListener('click', close);
        document.addEventListener('keydown', onKey);
        document.body.appendChild(mask);
        paint(currentThemeId);
    }

    function mount() {
        if (document.body.getAttribute('data-sharecard-bound') === '1') return;
        var actions = document.querySelector('.action-buttons');
        if (!actions) return;
        document.body.setAttribute('data-sharecard-bound', '1');

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sharecard';
        btn.id = 'shareCardBtn';
        btn.title = t('生成一张 1200x630 的分享图', 'Make a 1200x630 share card');
        btn.innerHTML = '<span class="zh-inline">🖼️ 分享图</span><span class="en-inline">🖼️ Share card</span>';
        btn.style.display = 'none';
        actions.appendChild(btn);

        var id = '';
        try { id = (new URLSearchParams(window.location.search).get('id') || '').trim(); } catch (e) {}
        // 数据 Promise 只发一次；按钮可以立刻显示，点的时候若没就绪就等它
        var gamePromise = window.leleleFetch('/main_game_data.json', {}, 4000)
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (list) {
                var game = (Array.isArray(list) ? list : []).find(function (g) { return String(g.id) === id; });
                if (!game) return null;
                return resolveAuthor(game).then(function (info) {
                    game.__author = info || { zh: '', en: '', official: false };
                    return game;
                });
            })
            .catch(function () { return null; });

        btn.addEventListener('click', function () {
            if (btn.__game) { openPanel(btn.__game); return; }
            if (window.toast) window.toast(t('正在准备分享图…', 'Preparing share card…'));
            gamePromise.then(function (game) {
                if (game) openPanel(game);
                else if (window.toast) window.toast(t('分享图暂不可用，请刷新重试', 'Share card unavailable — please refresh'));
            });
        });

        gamePromise.then(function (game) {
            if (!game) return;
            btn.__game = game;
            btn.style.display = '';
        });
    }

    function onReady(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
        else fn();
    }
    onReady(mount);
})();
