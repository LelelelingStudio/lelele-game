/* ==========================================================================
 * dev/core.js —— 开发者编辑器（新建 / 更新）共用逻辑
 *
 * 纯前端：不发任何写请求，不在服务器留下任何东西。
 * 左侧预览用 dev/render.js + dev/detail.css，右侧表单由本文件动态生成。
 * 导出 .lgpkg 交给 dev/pack.js；草稿交给 dev/store.js。
 * ========================================================================== */
(function () {
    'use strict';

    var CATS = [
        { zh: '休闲', en: 'Casual' },
        { zh: '益智', en: 'Puzzle' },
        { zh: '射击', en: 'Shooter' },
        { zh: '冒险', en: 'Adventure' },
        { zh: '休闲 / 跑酷', en: 'Casual / Parkour' },
        { zh: '其他', en: 'Other' }
    ];
    var AGES = [
        { zh: '全年龄', en: 'All Ages' },
        { zh: '6+', en: '6+' },
        { zh: '12+', en: '12+' },
        { zh: '16+', en: '16+' },
        { zh: '18+', en: '18+' }
    ];
    var MAX_BYTES = 10 * 1024 * 1024;
    var MAX_SHOTS = 8;

    var state = null;
    var els = {};

    function isEn() { return document.documentElement.getAttribute('data-lang') === 'en'; }
    function T(zh, en) { return isEn() ? en : zh; }
    function $(sel) { return document.querySelector(sel); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function today() {
        var d = new Date();
        var m = String(d.getMonth() + 1).padStart(2, '0');
        var day = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + m + '-' + day;
    }
    function bumpPatch(v) {
        var m = /^v?(\d+)\.(\d+)\.(\d+)$/i.exec(String(v || '').trim());
        if (!m) return '';
        return 'v' + m[1] + '.' + m[2] + '.' + (parseInt(m[3], 10) + 1);
    }

    /* ---------------- 鉴权 ---------------- */
    function resolveAuthor() {
        if (!window.supabaseClient) return Promise.reject(new Error('Supabase 未加载'));
        return window.supabaseClient.auth.getSession().then(function (res) {
            var session = res && res.data && res.data.session;
            if (!session || !session.user) return { user: null, devId: null, authorName: '' };
            var user = session.user;
            return fetch('/authors/index.json', { cache: 'no-store' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (list) {
                    var me = Array.isArray(list) ? list.find(function (a) {
                        return String(a.uuid) === String(user.id);
                    }) : null;
                    return {
                        user: user,
                        devId: me ? String(me.id) : null,
                        authorName: me ? (me.name_zh || me.name_en || '') : ''
                    };
                });
        });
    }

    /* ---------------- 状态 ---------------- */
    function blankState(mode, id) {
        return {
            mode: mode,
            id: id || null,
            type: 'local',
            name_zh: '', name_en: '', icon: '', version: mode === 'new' ? 'v1.0.0' : '',
            category_zh: '休闲', category_en: 'Casual',
            ageRating_zh: '全年龄', ageRating_en: 'All Ages',
            tags: [], description_zh: '', description_en: '', url: '',
            images: { cover: '', banner: '', screenshots: [] },
            legal: { eula: '', privacy: '', terms: '' },
            updateLog: [],
            code: [],
            dirty: {},
            devId: null,
            authorName: '',
            userId: null,
            original: null
        };
    }

    function draftKey() {
        return state.mode + ':' + (state.id || 'new');
    }

    function saveDraft() {
        if (!state) return;
        var text = Object.assign({}, state);
        delete text.dirty;
        text.images = { cover: state.images.cover && state.images.cover.slice(0, 20) === 'data:' ? '' : state.images.cover,
            banner: state.images.banner && state.images.banner.slice(0, 20) === 'data:' ? '' : state.images.banner,
            screenshots: [] };
        window.LgDevStore.saveText(draftKey(), text);
    }

    /* ---------------- 表单 ---------------- */
    function fieldHtml(opts) {
        var req = opts.req ? ' <span class="req">*</span>' : '';
        return '<div class="dev-field' + (opts.id ? '" data-f="' + opts.id : '') + '">' +
            '<label for="' + opts.inputId + '">' + opts.label + req + '</label>' +
            opts.control +
            (opts.hint ? '<div class="hint">' + opts.hint + '</div>' : '') +
            '</div>';
    }

    function buildForm() {
        var en = isEn();
        var catOpts = CATS.map(function (c) {
            return '<option value="' + esc(c.en) + '">' + esc(en ? c.en : c.zh) + '</option>';
        }).join('');
        var ageOpts = AGES.map(function (a) {
            return '<option value="' + esc(a.en) + '">' + esc(en ? a.en : a.zh) + '</option>';
        }).join('');
        var typeOpts = [
            { v: 'local', zh: '代码提交（本站托管）', en: 'Code (hosted here)' },
            { v: 'external', zh: '外链提交（自有网址）', en: 'External link' }
        ].map(function (t) {
            return '<option value="' + t.v + '">' + esc(en ? t.en : t.zh) + '</option>';
        }).join('');

        var h = '';

        // LelelePages 推广（2026-12-05）：外链部署的推荐入口，只做介绍，不改变审核判定
        h += '<div class="lp-promo">' +
            '<div class="lp-promo-icon">🌐</div>' +
            '<div class="lp-promo-main">' +
                '<p class="lp-promo-title">' + T('想把自己的游戏发到公网上？试试 LelelePages', 'Want your game online? Try LelelePages') + '</p>' +
                '<p class="lp-promo-desc">' + T(
                    '整个网页项目拖进去就上线，不用注册、不用服务器。用 LelelePages 部署的页面地址稳定、手机能玩，平台核验时也省事——不过这类游戏会按「外链」收录，存档和更新由你自己维护。',
                    'Drag a whole web project in and it goes live — no signup, no server. Pages hosted there have stable URLs and work on mobile, which makes verification easier. Such games are listed as external links, so saves and updates stay in your hands.'
                ) + '</p>' +
            '</div>' +
            '<a class="lp-promo-link" href="https://pages.leleleling.site/?ref=lelele-game-submit" target="_blank" rel="noopener">' + T('了解 LelelePages →', 'Explore LelelePages →') + '</a>' +
            '</div>';

        // 基础信息
        h += '<section class="dev-section" data-sec="basic">';
        h += '<h2><span class="dot"></span>' + T('基本信息', 'Basics') + '</h2>';

        h += '<div class="dev-row">';
        h += '<div class="dev-field" data-f="name_zh"><label>' + T('中文名称', 'Chinese name') + ' <span class="req">*</span></label>' +
            '<input type="text" id="f-name-zh" maxlength="40" placeholder="' + T('例如：爱种地的农民', 'e.g. Happy Farmer') + '"></div>';
        h += '<div class="dev-field" data-f="name_en"><label>' + T('英文名称', 'English name') + '</label>' +
            '<input type="text" id="f-name-en" maxlength="60" placeholder="Happy Farmer">' +
            '<div class="hint">' + T('可留空，留空时英文站显示中文名。', 'Optional — the English site falls back to the Chinese name.') + '</div></div>';
        h += '</div>';

        h += '<div class="dev-row">';
        h += '<div class="dev-field" data-f="icon"><label>' + T('图标（一个 emoji）', 'Icon (one emoji)') + ' <span class="req">*</span></label>' +
            '<input type="text" id="f-icon" maxlength="8" placeholder="🌾">' +
            '<div class="dev-emoji-row">' + ['🎮', '🌾', '🔥', '💰', '🏃', '😈', '🧩', '🚀', '🐱', '⭐', '🎯', '🧪']
                .map(function (e) { return '<button type="button" data-emoji="' + e + '">' + e + '</button>'; }).join('') +
            '</div></div>';
        h += '<div class="dev-field" data-f="version"><label>' + T('版本号', 'Version') + ' <span class="req">*</span></label>' +
            '<input type="text" id="f-version" maxlength="20" placeholder="v1.0.0">' +
            '<div class="hint">' + T('格式 v主.次.修订，例如 v1.0.11', 'Format vX.Y.Z, e.g. v1.0.11') + '</div></div>';
        h += '</div>';

        h += '<div class="dev-row">';
        h += '<div class="dev-field" data-f="category"><label>' + T('分类', 'Category') + ' <span class="req">*</span></label>' +
            '<select id="f-cat">' + catOpts + '</select></div>';
        h += '<div class="dev-field" data-f="age"><label>' + T('适龄分级', 'Age rating') + ' <span class="req">*</span></label>' +
            '<select id="f-age">' + ageOpts + '</select></div>';
        h += '</div>';

        h += '<div class="dev-field" data-f="categoryCustom" id="wrap-cat-custom" hidden>' +
            '<label>' + T('拟用的新分类名', 'Proposed category name') + ' <span class="req">*</span></label>' +
            '<input type="text" id="f-cat-custom" maxlength="20" placeholder="' + T('例如：解谜冒险', 'e.g. Puzzle Adventure') + '">' +
            '<div class="hint">' + T('平台会评估是否单列；未单列前按最接近的现行分类收录，自拟名只做展示。', 'The Platform decides whether to add it; until then the game is filed under the closest existing category.') + '</div>' +
            '</div>';

        h += '<div class="dev-field" data-f="tags"><label>' + T('标签', 'Tags') + '</label>' +
            '<input type="text" id="f-tags" maxlength="80" placeholder="' + T('用逗号分隔，最多 5 个', 'Comma separated, up to 5') + '">' +
            '<div class="hint">' + T('每个不超过 8 个字，会显示在卡片与详情页。', 'Up to 8 characters each; shown on the card and detail page.') + '</div></div>';

        if (state.mode === 'new') {
            h += '<div class="dev-field" data-f="type"><label>' + T('提交方式', 'Submission type') + ' <span class="req">*</span></label>' +
                '<div class="dev-radio-row" id="f-type-radio">' +
                '<label class="dev-radio"><input type="radio" name="f-type" value="local" id="f-type-local"> <span>' + T('代码提交（本站托管）', 'Code submission (hosted here)') + '</span></label>' +
                '<label class="dev-radio"><input type="radio" name="f-type" value="external" id="f-type-external"> <span>' + T('外链提交（自有网址）', 'External link (your own URL)') + '</span></label>' +
                '</div>' +
                '<div class="hint">' + T('代码提交：把游戏代码打进投稿包；外链提交：只填外网网址，包里不放源码。', 'Code: package your game code in the package; External: only fill in the URL, no source code in the package.') + '</div></div>';
            h += '<div class="dev-field" data-f="url" id="wrap-url" hidden><label>' + T('游戏链接', 'Game link') + '</label>' +
                '<input type="url" id="f-url" placeholder="https://...">' +
                '<div class="hint">' + T('外链必填；须为 https 可公开访问、允许被嵌入。', 'Required for external links; must be a public https URL that allows embedding.') + '</div></div>';
            h += '<div class="lp-type-note" id="wrap-type-note">' + T(
                '<strong>外链是什么意思：</strong>玩家在「了了了游」的游戏页里直接打开你的网址，代码不在我们服务器上。准备走外链的话，建议先用 LelelePages 部署——HTTPS 现成、手机能玩、地址不会变，审核时不用为「页面打不开」返工；内容、存档与版本更新仍由你自己维护。',
                '<strong>What "external" means:</strong> players open your URL inside the game page; the code is not on our servers. If you go external, deploying on LelelePages is the low-friction route — HTTPS included, mobile friendly, stable URL, so review rarely stalls on an unreachable page. You remain responsible for content, saves and updates.'
            ) + '</div>';
        } else {
            h += '<div class="dev-field" data-f="storage"><label>' + T('存储形态变更', 'Storage tier change') + '</label>' +
                '<select id="f-storage">' +
                '<option value="keep">' + T('保持不变', 'Keep unchanged') + '</option>' +
                typeOpts +
                '</select>' +
                '<div class="hint">' + T('只允许向下调整（本站托管 → 外链）。向上调整会显著降低通过率，通常按重新投稿处理。', 'Downward only (hosted here → external). Upward changes sharply reduce approval odds and are usually treated as a fresh submission.') + '</div></div>';
        }
        h += '</section>';

        // 图片
        h += '<section class="dev-section" data-sec="media">';
        h += '<h2><span class="dot"></span>' + T('图片', 'Images') + '</h2>';
        h += '<div class="dev-field" data-f="cover"><label>' + T('封面', 'Cover') + '</label>' +
            '<label class="dev-upload">' + T('点击选择图片（留空则用图标）', 'Click to choose an image (falls back to the icon)') +
            '<input type="file" id="f-cover" accept="image/*"></label>' +
            '<div class="dev-thumbs" id="thumb-cover"></div></div>';
        h += '<div class="dev-field" data-f="banner"><label>' + T('横幅（Banner）', 'Banner') + '</label>' +
            '<label class="dev-upload">' + T('点击选择图片，建议 16:9 横图', 'Click to choose an image, 16:9 recommended') +
            '<input type="file" id="f-banner" accept="image/*"></label>' +
            '<div class="dev-thumbs" id="thumb-banner"></div></div>';
        h += '<div class="dev-field" data-f="shots"><label>' + T('游戏截图', 'Screenshots') + '</label>' +
            '<label class="dev-upload">' + T('点击选择（可多选，最多 8 张）', 'Click to choose (multiple, up to 8)') +
            '<input type="file" id="f-shots" accept="image/*" multiple></label>' +
            '<div class="dev-thumbs" id="thumb-shots"></div>' +
            '<div class="hint">' + T('可留空，留空时详情页用封面兜底。更新游戏时，上传的截图会整体替换现有截图；想保留旧图请一并重新选择。', 'Optional — the detail page falls back to the cover. When updating, uploaded screenshots replace the existing set; re-select old ones you want to keep.') + '</div></div>';
        h += '</section>';

        // 简介
        h += '<section class="dev-section" data-sec="desc">';
        h += '<h2><span class="dot"></span>' + T('简介', 'Description') + '</h2>';
        h += '<div class="dev-field" data-f="description_zh"><label>' + T('中文简介', 'Chinese description') + ' <span class="req">*</span></label>' +
            '<textarea id="f-desc-zh" maxlength="600" rows="4"></textarea><div class="hint"><span id="cnt-zh">0</span> / 600</div></div>';
        h += '<div class="dev-field" data-f="description_en"><label>' + T('英文简介', 'English description') + '</label>' +
            '<textarea id="f-desc-en" maxlength="1200" rows="4"></textarea><div class="hint"><span id="cnt-en">0</span> / 1200 · ' + T('可留空，留空时英文站显示中文简介。', 'Optional — the English site falls back to the Chinese description.') + '</div></div>';
        h += '</section>';

        // 代码包
        h += '<section class="dev-section" data-sec="code" id="sec-code">';
        h += '<h2><span class="dot"></span>' + T('代码文件', 'Code files') + '</h2>';
        h += '<div class="dev-field" data-f="code"><label>' + T('游戏代码（HTML / JS / CSS / 素材等）', 'Game code (HTML / JS / CSS / assets)') + '</label>' +
            '<label class="dev-upload">' + T('点击选择代码文件，或直接选择游戏文件夹内的文件', 'Click to choose code files, or files from the game folder') +
            '<input type="file" id="f-code" accept=".html,.js,.css,.json,.png,.jpg,.jpeg,.webp,.svg,.gif,.mp3,.wav,.ogg" multiple></label>' +
            '<div class="hint" id="code-info">' + T('这些文件会一起打进投稿包；单个投稿包不超过 10 MB。外链提交不需要上传代码。', 'These files are bundled into the package; the package must stay under 10 MB. External submissions do not need code files.') + '</div></div>';
        h += '<div class="hint" style="margin-top:8px;">' + T('不接受 .zip / .rar / .7z 等源码压缩包；请在本编辑器内整理好代码与素材后导出 .lgpkg。', 'Source archives (.zip / .rar / .7z) are not accepted; organize code and assets here, then export a .lgpkg.') + '</div>';
        h += '</section>';

        // 法律协议
        h += '<section class="dev-section" data-sec="legal">';
        h += '<h2><span class="dot"></span>' + T('法律协议（选填）', 'Legal agreements (optional)') + '</h2>';
        h += '<div class="dev-field" data-f="eula"><label>EULA</label><input type="url" id="f-eula" placeholder="https://..."></div>';
        h += '<div class="dev-field" data-f="privacy"><label>' + T('隐私政策', 'Privacy policy') + '</label><input type="url" id="f-privacy-url" placeholder="https://..."></div>';
        h += '<div class="dev-field" data-f="terms"><label>' + T('服务条款', 'Terms of service') + '</label><input type="url" id="f-terms" placeholder="https://..."></div>';
        h += '<div class="hint">' + T('代码提交可不填，平台会自动挂载万能协议；外链提交请补齐。', 'Not required for code submissions (a generic agreement is mounted); required for external links.') + '</div>';
        h += '</section>';

        // 更新日志
        h += '<section class="dev-section" data-sec="log">';
        h += '<h2><span class="dot"></span>' + T('更新日志', 'Update log') + '</h2>';
        h += '<div id="log-list"></div>';
        h += '<button type="button" class="dev-btn" id="btn-add-log">＋ ' + T('新增更新版本', 'Add a new version') + '</button>';
        h += '<div class="hint" style="margin-top:8px;">' + T('新增的条目会放在时间线最上方，并触发 3 天「🆕 更新测试中」提示。', 'New entries go to the top of the timeline and trigger the 3-day "🆕 Update in testing" notice.') + '</div>';
        h += '</section>';

        // 操作
        h += '<div class="dev-actions">';
        h += '<span class="dev-count" id="dirty-count">' + T('尚未导出', 'Not exported yet') + '</span>';
        h += '<span class="dev-top-spacer"></span>';
        h += '<button type="button" class="dev-btn ghost" id="btn-reset">' + T('重置', 'Reset') + '</button>';
        h += '<button type="button" class="dev-btn" id="btn-import">📥 ' + T('导入 .lgpkg', 'Import .lgpkg') + '</button>';
        // SDK Lab 自测：新游强制（导出前需确认已测），更新游戏显眼但不强制。
        h += '<a class="dev-btn" id="btn-lab" href="/sdk-lab.html" target="_blank" rel="noopener noreferrer" title="' + T('在 SDK Lab 用链接或本地 HTML 自测 SDK 接入与运行情况', 'Test SDK integration and playability in the SDK Lab via link or local HTML') + '">🧪 ' + T('SDK Lab 自测', 'SDK Lab test') + (state.mode === 'new' ? ' *' : '') + '</a>';
        h += '<button type="button" class="dev-btn primary" id="btn-export">📦 ' + T('导出投稿包', 'Export package') + '</button>';
        h += '</div>';

        return h;
    }

    /* ---------------- 绑定 ---------------- */
    function bind() {
        function on(id, ev, fn) {
            var el = document.getElementById(id);
            if (el) el.addEventListener(ev, fn);
        }

        function sync(field, value) {
            state[field] = value;
            state.dirty[field] = true;
            schedulePreview();
            saveDraft();
        }

        on('f-name-zh', 'input', function () { sync('name_zh', this.value); });
        on('f-name-en', 'input', function () { sync('name_en', this.value); });
        on('f-icon', 'input', function () { sync('icon', this.value); });
        on('f-version', 'input', function () { sync('version', this.value); });
        on('f-tags', 'input', function () {
            var list = this.value.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 5);
            sync('tags', list);
        });
        on('f-cat', 'change', function () {
            var opt = CATS.find(function (c) { return c.en === this.value; }.bind(this)) || CATS[0];
            state.category_zh = opt.zh;
            state.category_en = opt.en;
            state.dirty.category = true;
            var wrap = document.getElementById('wrap-cat-custom');
            if (wrap) wrap.hidden = opt.en !== 'Other';
            schedulePreview(); saveDraft();
        });
        on('f-cat-custom', 'input', function () { sync('categoryCustom', this.value); });
        on('f-age', 'change', function () {
            var opt = AGES.find(function (a) { return a.en === this.value; }.bind(this)) || AGES[0];
            state.ageRating_zh = opt.zh;
            state.ageRating_en = opt.en;
            state.dirty.age = true;
            schedulePreview(); saveDraft();
        });
        on('f-desc-zh', 'input', function () {
            sync('description_zh', this.value);
            document.getElementById('cnt-zh').textContent = this.value.length;
        });
        on('f-desc-en', 'input', function () {
            sync('description_en', this.value);
            document.getElementById('cnt-en').textContent = this.value.length;
        });
        on('f-url', 'input', function () { sync('url', this.value.trim()); });
        // 提交方式联动：代码 / 外链
        var typeRadios = document.querySelectorAll('input[name="f-type"]');
        typeRadios.forEach(function (r) {
            r.addEventListener('change', function () {
                sync('type', this.value);
                syncTypeVisibility();
            });
        });

        on('f-eula', 'input', function () { state.legal.eula = this.value.trim(); state.dirty.legal = true; saveDraft(); });
        on('f-privacy-url', 'input', function () { state.legal.privacy = this.value.trim(); state.dirty.legal = true; saveDraft(); });
        on('f-terms', 'input', function () { state.legal.terms = this.value.trim(); state.dirty.legal = true; saveDraft(); });

        // emoji
        document.querySelectorAll('[data-emoji]').forEach(function (b) {
            b.addEventListener('click', function () {
                var i = document.getElementById('f-icon');
                i.value = this.getAttribute('data-emoji');
                sync('icon', i.value);
            });
        });

        // 图片
        function readImage(file) {
            return new Promise(function (resolve) {
                var fr = new FileReader();
                fr.onload = function () { resolve(fr.result); };
                fr.readAsDataURL(file);
            });
        }
        on('f-cover', 'change', function () {
            var f = this.files && this.files[0];
            if (!f) return;
            readImage(f).then(function (d) {
                state.images.cover = d; state.dirty.media = true;
                renderThumbs(); schedulePreview(); saveDraft();
            });
        });
        on('f-banner', 'change', function () {
            var f = this.files && this.files[0];
            if (!f) return;
            readImage(f).then(function (d) {
                state.images.banner = d; state.dirty.media = true;
                renderThumbs(); schedulePreview(); saveDraft();
            });
        });
        on('f-shots', 'change', function () {
            var files = Array.prototype.slice.call(this.files || []);
            if (!files.length) return;
            Promise.all(files.map(readImage)).then(function (list) {
                state.images.screenshots = list.slice(0, MAX_SHOTS);
                state.dirty.media = true;
                renderThumbs(); schedulePreview(); saveDraft();
            });
        });
        on('f-code', 'change', function () {
            var files = Array.prototype.slice.call(this.files || []);
            if (!files.length) return;
            var blocked = files.filter(function (f) {
                return /\.(zip|rar|7z|tar|gz|bz2)$/i.test(f.name);
            });
            if (blocked.length) {
                modal(T('不接受源码压缩包', 'Source archives are not accepted'),
                    '<p>' + esc(T('检测到压缩包：', 'Detected archive: ') + blocked.map(function (f) { return f.name; }).join(', ')) + '</p>' +
                    '<p>' + T('请把游戏的 HTML / JS / CSS / 素材等文件直接选择后打包，不要上传 .zip / .rar / .7z。', 'Select the game HTML / JS / CSS / asset files directly for packaging; do not upload .zip / .rar / .7z.') + '</p>',
                    '<div class="dev-modal-foot"><button type="button" class="dev-btn primary" data-close="1">' + T('知道了', 'Got it') + '</button></div>');
                this.value = '';
                state.code = [];
                var ci = document.getElementById('code-info');
                if (ci) ci.textContent = T('未选择代码文件', 'No code files selected');
                state.dirty.code = true; saveDraft();
                return;
            }
            state.code = files;
            var total = files.reduce(function (s, f) { return s + f.size; }, 0);
            var ci2 = document.getElementById('code-info');
            if (ci2) ci2.textContent = T('已选择 ', files.length + T(' 个文件', ' file(s)')) + ' · ' + (total / 1024 / 1024).toFixed(2) + ' MB';
            state.dirty.code = true; saveDraft();
        });

        on('btn-add-log', 'click', function () { addLogRow(true); });

        on('btn-export', 'click', doExport);
        on('btn-import', 'click', function () {
            pickFile('.lgpkg').then(importPackage);
        });
        on('btn-reset', 'click', function () {
            if (!confirm(T('确定清空当前所有修改？', 'Clear all current changes?'))) return;
            window.LgDevStore.clearText(draftKey());
            location.reload();
        });

        // 拖拽导入
        document.addEventListener('dragover', function (e) { e.preventDefault(); });
        document.addEventListener('drop', function (e) {
            e.preventDefault();
            var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (f) importPackage(f);
        });
    }

    /* 按提交方式显隐 URL / 代码区 */
    function syncTypeVisibility() {
        var isExternal = state.type === 'external';
        var wrapUrl = document.getElementById('wrap-url');
        var wrapNote = document.getElementById('wrap-type-note');
        var secCode = document.getElementById('sec-code');
        if (wrapUrl) wrapUrl.hidden = !isExternal;
        if (wrapNote) wrapNote.hidden = !isExternal;
        if (secCode) secCode.hidden = isExternal;
        typeRadiosSetChecked();
    }

    function typeRadiosSetChecked() {
        var radios = document.querySelectorAll('input[name="f-type"]');
        radios.forEach(function (r) { r.checked = (r.value === state.type); });
    }

    function renderThumbs() {        function one(sel, url, key) {
            var box = document.querySelector(sel);
            if (!box) return;
            box.innerHTML = url ? '<div class="dev-thumb"><img src="' + esc(url) + '" alt=""><button type="button" data-del="' + key + '">×</button></div>' : '';
        }
        one('#thumb-cover', state.images.cover, 'cover');
        one('#thumb-banner', state.images.banner, 'banner');
        var box = document.querySelector('#thumb-shots');
        if (box) {
            box.innerHTML = state.images.screenshots.map(function (u, i) {
                return '<div class="dev-thumb"><img src="' + esc(u) + '" alt=""><button type="button" data-del="shot:' + i + '">×</button></div>';
            }).join('');
        }
        document.querySelectorAll('[data-del]').forEach(function (b) {
            b.addEventListener('click', function () {
                var k = this.getAttribute('data-del');
                if (k === 'cover') state.images.cover = '';
                else if (k === 'banner') state.images.banner = '';
                else if (k.indexOf('shot:') === 0) state.images.screenshots.splice(parseInt(k.slice(5), 10), 1);
                state.dirty.media = true;
                renderThumbs(); schedulePreview(); saveDraft();
            });
        });
    }

    /* ---------------- 更新日志 ---------------- */
    function logRowHtml(item, index, isNew) {
        return '<div class="dev-log-row' + (isNew ? ' new' : '') + '" data-log="' + index + '">' +
            '<div class="dev-log-head">' +
            '<strong>' + (isNew ? T('新版本', 'New version') : esc(item.version || '')) + '</strong>' +
            '<span class="spacer"></span>' +
            (isNew ? '<button type="button" class="dev-btn ghost" data-log-del="' + index + '">' + T('删除', 'Remove') + '</button>' : '') +
            '</div>' +
            '<div class="dev-row">' +
            '<div class="dev-field"><label>' + T('版本号', 'Version') + '</label>' +
            '<input type="text" data-log-field="version" data-i="' + index + '" value="' + esc(item.version || '') + '"' + (isNew ? '' : ' readonly') + '></div>' +
            '<div class="dev-field"><label>' + T('日期', 'Date') + '</label>' +
            '<input type="text" data-log-field="date" data-i="' + index + '" value="' + esc(item.date || '') + '"' + (isNew ? '' : ' readonly') + '></div>' +
            '</div>' +
            '<div class="dev-field"><label>' + T('中文说明', 'Chinese note') + '</label>' +
            '<textarea rows="2" data-log-field="content_zh" data-i="' + index + '"' + (isNew ? '' : ' readonly') + '>' + esc(item.content_zh || item.content || '') + '</textarea></div>' +
            '<div class="dev-field"><label>' + T('英文说明', 'English note') + '</label>' +
            '<textarea rows="2" data-log-field="content_en" data-i="' + index + '"' + (isNew ? '' : ' readonly') + '>' + esc(item.content_en || '') + '</textarea></div>' +
            '</div>';
    }

    function renderLogs() {
        var box = document.getElementById('log-list');
        if (!box) return;
        box.innerHTML = state.updateLog.map(function (item, i) {
            return logRowHtml(item, i, !!item.__new);
        }).join('') || '<div class="hint">' + T('还没有更新记录。', 'No entries yet.') + '</div>';

        box.querySelectorAll('[data-log-field]').forEach(function (el) {
            el.addEventListener('input', function () {
                var i = parseInt(this.getAttribute('data-i'), 10);
                var f = this.getAttribute('data-log-field');
                if (!state.updateLog[i]) return;
                state.updateLog[i][f] = this.value;
                state.dirty.log = true;
                saveDraft();
                if (f === 'version') refreshLogHead(i);
            });
        });
        box.querySelectorAll('[data-log-del]').forEach(function (b) {
            b.addEventListener('click', function () {
                var i = parseInt(this.getAttribute('data-log-del'), 10);
                state.updateLog.splice(i, 1);
                renderLogs(); saveDraft();
            });
        });
    }

    function refreshLogHead(i) {
        var row = document.querySelector('[data-log="' + i + '"] .dev-log-head strong');
        if (row && state.updateLog[i]) row.textContent = state.updateLog[i].version || T('新版本', 'New version');
    }

    function addLogRow(autoVersion) {
        var latest = '';
        for (var i = 0; i < state.updateLog.length; i++) {
            if (state.updateLog[i].version && state.updateLog[i].version > latest) latest = state.updateLog[i].version;
        }
        var v = autoVersion ? bumpPatch(latest || state.version) : '';
        state.updateLog.unshift({
            version: v, date: today(), content_zh: '', content_en: '', __new: true
        });
        state.dirty.log = true;
        renderLogs();
        saveDraft();
        var first = document.querySelector('[data-log="0"] textarea');
        if (first) first.focus();
    }

    /* ---------------- 预览 ---------------- */
    var previewTimer = null;
    function schedulePreview() {
        if (previewTimer) clearTimeout(previewTimer);
        previewTimer = setTimeout(renderPreview, 220);
    }

    function previewData() {
        var logs = state.updateLog.filter(function (l) { return !l.__new || l.content_zh || l.content_en; })
            .map(function (l) {
                return {
                    version: l.version,
                    date: l.date,
                    content: isEn() ? (l.content_en || l.content_zh) : (l.content_zh || l.content_en)
                };
            });
        return {
            name_zh: state.name_zh, name_en: state.name_en,
            icon: state.icon || '🎮',
            cover: state.images.cover,
            banner: state.images.banner,
            screenshots: state.images.screenshots,
            description_zh: state.description_zh, description_en: state.description_en,
            category_zh: state.categoryCustom && state.category_en === 'Other' ? '其他 · ' + state.categoryCustom : state.category_zh,
            category_en: state.categoryCustom && state.category_en === 'Other' ? 'Other · ' + state.categoryCustom : state.category_en,
            ageRating_zh: state.ageRating_zh, ageRating_en: state.ageRating_en,
            tags: state.tags, version: state.version,
            author: state.devId || '', authorName: state.authorName || state.devId || '',
            updateLog_zh: logs, updateLog_en: logs
        };
    }

    function renderPreview() {
        if (!window.LgDevRender || !els.preview) return;
        var scrollTop = els.preview.scrollTop;
        window.LgDevRender.mount(els.preview, previewData());
        els.preview.scrollTop = scrollTop;
        updateDirtyCount();
    }

    function updateDirtyCount() {
        var el = document.getElementById('dirty-count');
        if (!el) return;
        var n = Object.keys(state.dirty).filter(function (k) { return state.dirty[k]; }).length;
        el.textContent = n ? T('已改动 ' + n + ' 项', n + ' field(s) changed') : T('尚未改动', 'No changes yet');
        document.querySelectorAll('.dev-section').forEach(function (sec) {
            sec.classList.remove('dirty');
        });
        if (state.dirty.basic || state.dirty.name_zh || state.dirty.name_en || state.dirty.icon || state.dirty.version || state.dirty.category || state.dirty.age || state.dirty.tags || state.dirty.categoryCustom) mark('basic');
        if (state.dirty.media) mark('media');
        if (state.dirty.description_zh || state.dirty.description_en) mark('desc');
        if (state.dirty.code) mark('code');
        if (state.dirty.legal) mark('legal');
        if (state.dirty.log) mark('log');
        function mark(k) {
            var s = document.querySelector('[data-sec="' + k + '"]');
            if (s) s.classList.add('dirty');
        }
    }

    /* ---------------- 图片优化 ---------------- */
    function toWebp(dataUrl, maxSide) {
        return new Promise(function (resolve) {
            var img = new Image();
            img.onload = function () {
                var w = img.width, h = img.height;
                var scale = Math.min(1, (maxSide || 2000) / Math.max(w, h));
                var cw = Math.round(w * scale), ch = Math.round(h * scale);
                var cv = document.createElement('canvas');
                cv.width = cw; cv.height = ch;
                cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
                try {
                    resolve(cv.toDataURL('image/webp', 0.88));
                } catch (e) {
                    resolve(dataUrl);
                }
            };
            img.onerror = function () { resolve(dataUrl); };
            img.src = dataUrl;
        });
    }

    function dataUrlToBytes(dataUrl) {
        var base = dataUrl.split(',')[1] || '';
        var bin = atob(base);
        var u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return u8;
    }

    /* ---------------- 校验 ---------------- */
    // errs：硬性问题，不补齐不能导出；warns：软提示，列出来让作者自行决定，可继续导出。
    function validate() {
        var errs = [], warns = [];
        function need(cond, msg, field) {
            if (!cond) errs.push({ msg: msg, field: field });
        }
        // 只拦「没有它页面就没法看」的字段；英文名/英文简介在更新场景常常拿不到，
        // 一律非必填，缺了由详情页回退中文兜底，别把作者卡死在导出那一步。
        need(state.name_zh.trim(), T('中文名称必填', 'Chinese name is required'), 'name_zh');
        need(state.icon.trim(), T('图标必填（一个 emoji）', 'Icon is required (one emoji)'), 'icon');
        need(/^v?\d+\.\d+\.\d+$/i.test(state.version.trim()), T('版本号格式应为 v1.0.0', 'Version should look like v1.0.0'), 'version');
        need(state.description_zh.trim(), T('中文简介必填', 'Chinese description is required'), 'description_zh');
        if (state.category_en === 'Other') {
            need((state.categoryCustom || '').trim(), T('选了「其他」就要填写拟用的分类名', 'A proposed category name is required when choosing "Other"'), 'categoryCustom');
        }
        if (state.mode === 'new' && state.type === 'external') {
            need(/^https:\/\//i.test(state.url), T('外链游戏的游戏链接必填且须为 https', 'External games need an https link'), 'url');
        } else if (state.mode === 'new' && state.type !== 'external') {
            // 代码提交：至少要有一个代码文件
            var codeFiles = Array.isArray(state.code) ? state.code : (state.code ? [state.code] : []);
            need(codeFiles.length, T('代码提交请至少选择一个代码文件（HTML / JS / CSS 等）', 'Code submissions: choose at least one code file (HTML / JS / CSS, etc.)'), 'code');
        }

        // 软提示：截图数量
        var shots = state.images.screenshots || [];
        if (shots.length < 1) {
            warns.push({ msg: T('还没有游戏截图，建议补 1–8 张实机画面，详情页会更有吸引力。', 'No screenshots yet — 1–8 real screenshots make the detail page look better.') });
        }
        // 软提示：重复图片（封面/截图之间、截图互相之间）
        var dup = findDuplicateImages();
        if (dup.length) {
            warns.push({ msg: T('检测到重复图片：', 'Duplicate images detected: ') + dup.join('、') });
        }
        return { errs: errs, warns: warns };
    }

    // 用 dataURL 前缀 + 字节长度做轻量去重；同一张图重复选择会命中。
    function imageFingerprint(u) {
        if (!u || u.slice(0, 5) !== 'data:') return null;
        var m = /^data:([^;]+);base64,(.*)$/.exec(u);
        if (!m) return null;
        return m[1] + '|' + m[2].length;
    }

    function findDuplicateImages() {
        var bags = [];
        if (state.images.cover) bags.push([T('封面', 'Cover'), state.images.cover]);
        if (state.images.banner) bags.push([T('横幅', 'Banner'), state.images.banner]);
        state.images.screenshots.forEach(function (u, i) {
            bags.push([T('截图 ', 'Screenshot ') + (i + 1), u]);
        });
        var seen = {}, dup = [];
        bags.forEach(function (b) {
            var fp = imageFingerprint(b[1]);
            if (!fp) return;
            if (seen[fp]) dup.push(seen[fp] + ' ↔ ' + b[0]);
            else seen[fp] = b[0];
        });
        return dup;
    }

    function markInvalid(errs) {
        document.querySelectorAll('.dev-field.invalid').forEach(function (e) { e.classList.remove('invalid'); });
        errs.forEach(function (e) {
            var f = document.querySelector('[data-f="' + e.field + '"]');
            if (f) f.classList.add('invalid');
        });
        var first = document.querySelector('.dev-field.invalid');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    /* ---------------- 导出 ---------------- */
    function slugify(s) {
        return String(s || 'game').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
    }

    function doExport() {
        var result = validate();
        var errs = result.errs, warns = result.warns;
        if (errs.length) {
            markInvalid(errs);
            modal(T('还不能导出', 'Not ready to export'),
                '<ul class="dev-modal-list">' + errs.map(function (e) { return '<li>' + esc(e.msg) + '</li>'; }).join('') + '</ul>' +
                '<p>' + T('补齐后左边的红框会消失。', 'The red fields will clear once fixed.') + '</p>');
            return;
        }

        // 软提示：有建议项时先确认，作者可选择继续导出。
        function proceed() { packExport(); }
        if (warns.length) {
            modal(T('还有一些建议项', 'Suggestions before export'),
                '<ul class="dev-modal-list">' + warns.map(function (w) { return '<li>' + esc(w.msg) + '</li>'; }).join('') + '</ul>' +
                '<p>' + T('这些不影响导出，您可以选择继续。', 'These do not block export; you can continue.') + '</p>',
                '<div class="dev-modal-foot">' +
                '<button type="button" class="dev-btn" data-close="1">' + T('先去补充', 'Go back') + '</button>' +
                '<button type="button" class="dev-btn primary" id="btn-export-anyway">' + T('仍然导出', 'Export anyway') + '</button></div>')
                .then(function () {
                    var b = document.getElementById('btn-export-anyway');
                    if (b) b.addEventListener('click', proceed);
                });
            return;
        }
        // 新游戏强制：导出前确认已在 SDK Lab 自测；更新游戏只做显眼提示，不拦。
        if (state.mode === 'new') {
            modal(T('发布前请先在 SDK Lab 自测', 'Test in the SDK Lab before exporting'),
                '<p>' + T('新游戏导出前，请先打开 <a href="/sdk-lab.html" target="_blank" rel="noopener">SDK Lab</a>，用线上链接或本地 HTML 跑一遍，确认 SDK 分数上报正常、游戏能正常打开游玩，没有控制台报错。',
                          'Before exporting a new game, open the <a href="/sdk-lab.html" target="_blank" rel="noopener">SDK Lab</a> and run it via link or local HTML: confirm score reporting works, the game opens and plays, and there are no console errors.') + '</p>' +
                '<p>' + T('Lab 只在你自己的浏览器里检测，不会上传或留存代码。', 'The Lab only checks in your own browser; it does not upload or store your code.') + '</p>',
                '<div class="dev-modal-foot">' +
                '<a class="dev-btn" href="/sdk-lab.html" target="_blank" rel="noopener noreferrer">🧪 ' + T('打开 SDK Lab', 'Open SDK Lab') + '</a>' +
                '<button type="button" class="dev-btn" data-close="1">' + T('再想想', 'Not yet') + '</button>' +
                '<button type="button" class="dev-btn primary" id="btn-lab-confirmed">' + T('我已测过，继续导出', 'I tested it, continue') + '</button></div>')
                .then(function () {
                    var b = document.getElementById('btn-lab-confirmed');
                    if (b) b.addEventListener('click', proceed);
                });
            return;
        }
        proceed();
    }

    function packExport() {
        var btn = document.getElementById('btn-export');
        btn.disabled = true;
        btn.textContent = T('打包中…', 'Packing…');

        var jobs = [];
        var files = [];
        var imgOpt = false;

        function addImage(path, dataUrl, maxSide) {
            if (!dataUrl) return;
            if (dataUrl.slice(0, 5) !== 'data:') return; // 外链图片不打包
            imgOpt = true;
            jobs.push(toWebp(dataUrl, maxSide).then(function (out) {
                var bytes = dataUrlToBytes(out);
                files.push({ path: path, mime: 'image/webp', data: bytes });
            }));
        }

        addImage('files/cover.webp', state.images.cover, 1600);
        addImage('files/banner.webp', state.images.banner, 2000);
        state.images.screenshots.forEach(function (u, i) {
            addImage('files/screenshots/' + String(i + 1).padStart(2, '0') + '.webp', u, 2000);
        });

        // 代码文件（多文件）；外链提交不打包源码
        var codeFiles = Array.isArray(state.code) ? state.code : (state.code ? [state.code] : []);
        var codeMeta = null;
        if (state.type !== 'external' && codeFiles.length) {
            var usedNames = {};
            jobs.push(Promise.all(codeFiles.map(function (f, idx) {
                return f.arrayBuffer().then(function (ab) {
                    var base = f.name || ('file-' + (idx + 1));
                    var safe = base.replace(/[\\/]/g, '_');
                    if (usedNames[safe]) safe = (idx + 1) + '-' + safe;
                    usedNames[safe] = true;
                    files.push({ path: 'code/' + safe, mime: f.type || 'application/octet-stream', data: new Uint8Array(ab) });
                });
            })).then(function () {
                codeMeta = { count: codeFiles.length, totalSize: codeFiles.reduce(function (s, f) { return s + f.size; }, 0) };
            }));
        }

        Promise.all(jobs).then(function () {
            var manifest = {
                type: state.mode === 'new' ? 'create' : 'update',
                gameId: state.id || null,
                exportedAt: new Date().toISOString(),
                author: { devId: state.devId || null, name: state.authorName || '', userId: state.userId || null },
                version: state.version.trim(),
                meta: {
                    name_zh: state.name_zh.trim(), name_en: state.name_en.trim(),
                    icon: state.icon.trim(),
                    category_zh: state.category_zh, category_en: state.category_en,
                    categoryCustom_zh: state.category_en === 'Other' ? (state.categoryCustom || '').trim() : '',
                    categoryCustom_en: state.category_en === 'Other' ? (state.categoryCustom || '').trim() : '',
                    tags: state.tags,
                    ageRating_zh: state.ageRating_zh, ageRating_en: state.ageRating_en,
                    description_zh: state.description_zh.trim(), description_en: state.description_en.trim(),
                    type: state.type, url: state.url || '',
                    legal_urls: state.legal,
                    images: {
                        cover: state.images.cover && state.images.cover.slice(0, 5) === 'data:' ? 'files/cover.webp' : state.images.cover,
                        banner: state.images.banner && state.images.banner.slice(0, 5) === 'data:' ? 'files/banner.webp' : state.images.banner,
                        screenshots: state.images.screenshots.map(function (u, i) {
                            return u.slice(0, 5) === 'data:' ? 'files/screenshots/' + String(i + 1).padStart(2, '0') + '.webp' : u;
                        })
                    }
                },
                updateLog: state.updateLog.map(function (l) {
                    return {
                        version: l.version, date: l.date,
                        content_zh: l.content_zh, content_en: l.content_en
                    };
                }),
                code: codeMeta,
                changeTypes: Object.keys(state.dirty)
            };

            var readme = buildReadme(manifest);
            files.push({ path: 'README.txt', mime: 'text/plain', data: new TextEncoder().encode(readme) });

            return window.LgPkg.encode({ manifest: manifest, files: files, imageOptimized: imgOpt });
        }).then(function (pkg) {
            btn.disabled = false;
            btn.textContent = '📦 ' + T('导出投稿包', 'Export package');

            if (pkg.size > MAX_BYTES) {
                showTooBig(pkg.size);
                return;
            }

            var name = (state.mode === 'new' ? 'create_' : 'update_') +
                slugify(state.name_zh || state.name_en) +
                (state.mode === 'update' ? '-' + state.version.trim() : '') +
                '_' + today().replace(/-/g, '') + '.lgpkg';
            window.LgPkg.download(pkg, name);

            var isEnExport = document.documentElement.getAttribute('data-lang') === 'en';
            // 去表单时带上身份与游戏参数：审核拿到链接就能对上号（Tally 用 query 预填同名字段）
            var submitFormUrl = isEnExport ? 'https://tally.so/r/xVx8XG' : 'https://tally.so/r/7XlY69';
            var qs = ['mode=' + (state.mode === 'update' ? 'update' : 'create')];
            if (state.id) qs.push('game_id=' + encodeURIComponent(state.id));
            if (state.devId) qs.push('author_id=' + encodeURIComponent(state.devId));
            else if (state.userId) qs.push('author_uuid=' + encodeURIComponent(state.userId));
            if (state.authorName) qs.push('author_name=' + encodeURIComponent(state.authorName));
            if (state.version && String(state.version).trim()) qs.push('version=' + encodeURIComponent(String(state.version).trim()));
            if (isEnExport) qs.push('lang=en');
            submitFormUrl += '?' + qs.join('&');
            modal(T('导出完成', 'Export complete'),
                '<p>' + esc(name) + '</p>' +
                '<p>' + T('体积 ', 'Size ') + (pkg.size / 1024 / 1024).toFixed(2) + ' MB' +
                (pkg.compressed ? T('（已压缩）', ' (compressed)') : '') + '</p>' +
                '<p>' + T('下一步：打开投稿表单，把刚导出的 .lgpkg 文件上传到第一项即可；其余信息已在包内。',
                          'Next: open the submission form and upload this .lgpkg file to the first item; the rest of the information is already in the package.') + '</p>' +
                '<div class="dev-modal-foot">' +
                '<a class="dev-btn" href="' + submitFormUrl + '" target="_blank" rel="noopener noreferrer">' +
                T('去投稿表单', 'Open submission form') + '</a>' +
                '<a class="dev-btn" href="/sdk-lab.html" target="_blank" rel="noopener noreferrer">🧪 ' + T('SDK Lab 自测', 'SDK Lab test') + '</a>' +
                '<a class="dev-btn" href="/game_rules.html#submission-forms">' +
                T('看投稿要求', 'See requirements') + '</a>' +
                '<button type="button" class="dev-btn primary" data-close="1">' + T('好', 'OK') + '</button>' +
                '</div>');
        }).catch(function (e) {
            btn.disabled = false;
            btn.textContent = '📦 ' + T('导出投稿包', 'Export package');
            modal(T('导出失败', 'Export failed'), '<p>' + esc(e.message || e) + '</p>');
        });
    }

    function buildReadme(m) {
        var lines = [];
        lines.push('l e l e l e  Game · Submission Package');
        lines.push('=====================================');
        lines.push('');
        lines.push('Type: ' + (m.type === 'create' ? 'NEW GAME' : 'UPDATE'));
        if (m.gameId) lines.push('Game ID: ' + m.gameId);
        lines.push('Game: ' + m.meta.name_zh + ' / ' + m.meta.name_en);
        lines.push('Version: ' + m.version);
        lines.push('Author devId: ' + (m.author.devId || '-') + ' (' + (m.author.name || '-') + ')');
        if (!m.author.devId && m.author.userId) lines.push('Account UUID: ' + m.author.userId);
        lines.push('Exported: ' + m.exportedAt);
        lines.push('');
        lines.push('Category: ' + m.meta.category_zh + ' / ' + m.meta.category_en +
            (m.meta.categoryCustom_zh ? ' (proposed: ' + m.meta.categoryCustom_zh + ')' : ''));
        lines.push('Age rating: ' + m.meta.ageRating_zh + ' / ' + m.meta.ageRating_en);
        lines.push('Storage tier: ' + m.meta.type);
        lines.push('Tags: ' + (m.meta.tags || []).join(', '));
        lines.push('');
        lines.push('Description (zh): ' + m.meta.description_zh);
        lines.push('Description (en): ' + m.meta.description_en);
        lines.push('');
        lines.push('Update log entries:');
        if (!m.updateLog.length) lines.push('  (none)');
        m.updateLog.forEach(function (l) {
            lines.push('  ' + (l.version || '-') + '  ' + (l.date || '-'));
            if (l.content_zh) lines.push('    zh: ' + l.content_zh);
            if (l.content_en) lines.push('    en: ' + l.content_en);
        });
        if (m.code) {
            lines.push('');
            lines.push('Code files: ' + m.code.count + ' (' + (m.code.totalSize / 1024 / 1024).toFixed(2) + ' MB)');
        }
        return lines.join('\n');
    }

    function showTooBig(size) {
        var mb = (size / 1024 / 1024).toFixed(1);
        modal(T('投稿包超过 10 MB', 'Package exceeds 10 MB'),
            '<p>' + T('这个包是 ', 'This package is ') + mb + ' MB' + T('，超过了上传上限。', ', over the upload limit.') + '</p>' +
            '<p>' + T('请把代码包和这份说明直接发到 <b>team@game.leleleling.site</b>，标题写「[更新] 游戏名 版本号」。', 'Email the code archive and this note to <b>team@game.leleleling.site</b> with the subject "[Update] Game name version".') + '</p>' +
            '<div class="dev-modal-foot">' +
            '<button type="button" class="dev-btn" id="btn-copy-mail">' + T('复制邮件内容', 'Copy email text') + '</button>' +
            '<button type="button" class="dev-btn primary" data-close="1">' + T('知道了', 'Got it') + '</button>' +
            '</div>');
        var cp = document.getElementById('btn-copy-mail');
        if (cp) cp.addEventListener('click', function () {
            var text = '[更新] ' + (state.name_zh || '') + ' ' + (state.version || '') + '\n' +
                '游戏 ID: ' + (state.id || '-') + '\n' +
                '开发者 ID: ' + (state.devId || '-') + '\n' +
                '包体积: ' + mb + ' MB\n' +
                '变更: ' + Object.keys(state.dirty).join(', ');
            navigator.clipboard.writeText(text).then(function () {
                cp.textContent = T('已复制', 'Copied');
            });
        });
    }

    /* ---------------- 导入 ---------------- */
    function pickFile(accept) {
        return new Promise(function (resolve) {
            var input = document.createElement('input');
            input.type = 'file';
            input.accept = accept || '';
            input.onchange = function () { resolve(this.files && this.files[0]); };
            input.click();
        });
    }

    function importPackage(file) {
        if (!file) return;
        file.arrayBuffer().then(function (buf) {
            return window.LgPkg.decode(buf);
        }).then(function (pkg) {
            var m = pkg.manifest || {};
            var meta = m.meta || {};
            if (m.type === 'update' && state.mode === 'new') {
                return modal(T('这是一个更新包', 'This is an update package'),
                    '<p>' + T('它对应游戏 ID ', 'It belongs to game ID ') + esc(m.gameId || '-') + T('，要转到更新编辑器继续吗？', '. Open the update editor instead?') + '</p>',
                    '<div class="dev-modal-foot"><button type="button" class="dev-btn" data-close="1">' + T('取消', 'Cancel') + '</button>' +
                    '<button type="button" class="dev-btn primary" id="btn-go-update">' + T('去更新编辑器', 'Open update editor') + '</button></div>')
                    .then(function () {
                        var b = document.getElementById('btn-go-update');
                        if (b) b.addEventListener('click', function () {
                            location.href = '/dev/update.html?id=' + encodeURIComponent(m.gameId);
                        });
                    });
            }

            state.name_zh = meta.name_zh || '';
            state.name_en = meta.name_en || '';
            state.icon = meta.icon || '';
            state.version = m.version || state.version;
            state.category_zh = meta.category_zh || state.category_zh;
            state.category_en = meta.category_en || state.category_en;
            state.categoryCustom = meta.categoryCustom_zh || '';
            state.ageRating_zh = meta.ageRating_zh || state.ageRating_zh;
            state.ageRating_en = meta.ageRating_en || state.ageRating_en;
            state.tags = meta.tags || [];
            state.description_zh = meta.description_zh || '';
            state.description_en = meta.description_en || '';
            state.type = (meta.type === 'external') ? 'external' : 'local';
            state.url = meta.url || '';
            state.legal = meta.legal_urls || state.legal;
            state.updateLog = (m.updateLog || []).map(function (l) {
                return { version: l.version, date: l.date, content_zh: l.content_zh, content_en: l.content_en };
            });

            // 回填图片
            var imgMap = {};
            pkg.files.forEach(function (f) {
                if (f.path.indexOf('files/') === 0) imgMap[f.path] = f;
            });
            function blobToDataUrl(blob) {
                return new Promise(function (resolve) {
                    var fr = new FileReader();
                    fr.onload = function () { resolve(fr.result); };
                    fr.readAsDataURL(blob);
                });
            }
            var jobs = [];
            if (imgMap['files/cover.webp'] && meta.images && meta.images.cover === 'files/cover.webp') {
                jobs.push(blobToDataUrl(new Blob([imgMap['files/cover.webp'].data], { type: 'image/webp' }))
                    .then(function (d) { state.images.cover = d; }));
            } else if (meta.images && meta.images.cover && meta.images.cover.indexOf('files/') !== 0) {
                state.images.cover = meta.images.cover;
            }
            if (imgMap['files/banner.webp'] && meta.images && meta.images.banner === 'files/banner.webp') {
                jobs.push(blobToDataUrl(new Blob([imgMap['files/banner.webp'].data], { type: 'image/webp' }))
                    .then(function (d) { state.images.banner = d; }));
            } else if (meta.images && meta.images.banner && meta.images.banner.indexOf('files/') !== 0) {
                state.images.banner = meta.images.banner;
            }
            state.images.screenshots = [];
            Object.keys(imgMap).filter(function (p) { return p.indexOf('files/screenshots/') === 0; })
                .sort().forEach(function (p) {
                    jobs.push(blobToDataUrl(new Blob([imgMap[p].data], { type: 'image/webp' }))
                        .then(function (d) { state.images.screenshots.push(d); }));
                });

            return Promise.all(jobs).then(function () {
                fillForm();
                renderLogs();
                renderThumbs();
                renderPreview();
                saveDraft();
                return modal(T('已导入', 'Imported'),
                    '<p>' + T('已把投稿包内容载入编辑器，可以继续修改后重新导出。', 'The package has been loaded into the editor; keep editing and export again when ready.') + '</p>',
                    '<div class="dev-modal-foot"><button type="button" class="dev-btn primary" data-close="1">' + T('好', 'OK') + '</button></div>');
            });
        }).catch(function (e) {
            modal(T('导入失败', 'Import failed'), '<p>' + esc(e.message || e) + '</p>');
        });
    }

    /* ---------------- 回填 ---------------- */
    function fillForm() {
        function v(id, val) { var el = document.getElementById(id); if (el) el.value = val == null ? '' : val; }
        v('f-name-zh', state.name_zh);
        v('f-name-en', state.name_en);
        v('f-icon', state.icon);
        v('f-version', state.version);
        v('f-cat', state.category_en);
        v('f-age', state.ageRating_en);
        v('f-cat-custom', state.categoryCustom || '');
        var wrap = document.getElementById('wrap-cat-custom');
        if (wrap) wrap.hidden = state.category_en !== 'Other';
        v('f-tags', (state.tags || []).join(', '));
        v('f-desc-zh', state.description_zh);
        v('f-desc-en', state.description_en);
        v('f-url', state.url);
        if (document.getElementById('f-type')) v('f-type', state.type);
        typeRadiosSetChecked();
        syncTypeVisibility();
        if (document.getElementById('f-eula')) v('f-eula', state.legal.eula || '');
        if (document.getElementById('f-privacy-url')) v('f-privacy-url', state.legal.privacy || '');
        if (document.getElementById('f-terms')) v('f-terms', state.legal.terms || '');
        var cz = document.getElementById('cnt-zh');
        if (cz) cz.textContent = String(state.description_zh || '').length;
        var ce = document.getElementById('cnt-en');
        if (ce) ce.textContent = String(state.description_en || '').length;
    }

    /* ---------------- 弹层 ---------------- */
    var modalResolve = null;
    function modal(title, bodyHtml, footHtml) {
        return new Promise(function (resolve) {
            modalResolve = resolve;
            var mask = document.createElement('div');
            mask.className = 'dev-modal-mask';
            mask.innerHTML = '<div class="dev-modal"><h3>' + esc(title) + '</h3>' + bodyHtml +
                (footHtml || '<div class="dev-modal-foot"><button type="button" class="dev-btn primary" data-close="1">' + T('好', 'OK') + '</button></div>') +
                '</div>';
            document.body.appendChild(mask);
            function close() {
                mask.remove();
                document.removeEventListener('keydown', onKey);
                if (modalResolve) { modalResolve(); modalResolve = null; }
            }
            function onKey(e) { if (e.key === 'Escape') close(); }
            mask.addEventListener('click', function (e) {
                if (e.target === mask) return close();
                if (e.target.closest('[data-close]')) close();
            });
            document.addEventListener('keydown', onKey);
        });
    }

    /* ---------------- 状态页 ---------------- */
    function showStatus(icon, title, text, extraHtml) {
        els.root.innerHTML = '<div class="dev-status"><div class="icon">' + icon + '</div>' +
            '<h2>' + esc(title) + '</h2><p>' + (text || '') + '</p>' + (extraHtml || '') + '</div>';
    }

    /* ---------------- 载入游戏 ---------------- */
    function loadGame(id) {
        return fetch('/main_game_data.json', { cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (list) {
                return (list || []).find(function (g) { return String(g.id) === String(id); }) || null;
            })
            .then(function (item) {
                if (!item) return null;
                return fetch('/game/data/' + id + '.json', { cache: 'no-store' })
                    .then(function (r) { return r.ok ? r.json() : null; })
                    .then(function (detail) {
                        return Object.assign({}, item, detail || {});
                    });
            });
    }

    function hydrateFromGame(g) {
        state.id = g.id;
        state.type = (g.type === 'external') ? 'external' : 'local';
        state.name_zh = g.name_zh || '';
        state.name_en = g.name_en || '';
        state.icon = g.icon || '';
        state.version = g.version || '';
        state.category_zh = g.category_zh || '休闲';
        state.category_en = g.category_en || 'Casual';
        state.categoryCustom = g.categoryCustom_zh || g.categoryCustom_en || '';
        state.ageRating_zh = g.ageRating_zh || '全年龄';
        state.ageRating_en = g.ageRating_en || 'All Ages';
        state.tags = Array.isArray(g.tags) ? g.tags : (g.tags && (g.tags.zh || g.tags.en)) || [];
        state.description_zh = g.description_zh || '';
        state.description_en = g.description_en || '';
        state.url = g.url || '';
        state.legal = g.legal_urls || { eula: '', privacy: '', terms: '' };
        state.images.cover = g.cover || '';
        state.images.banner = g.banner || '';
        state.images.screenshots = (g.screenshots || []).slice();
        var logs = g.updateLog_zh || g.updateLog_en || [];
        state.updateLog = logs.map(function (l, i) {
            var en = (g.updateLog_en || [])[i] || {};
            return {
                version: l.version || '',
                date: l.date || '',
                content_zh: l.content || '',
                content_en: en.content || l.content || ''
            };
        });
        state.authorName = g.authorName || g.author || '';
        state.original = JSON.parse(JSON.stringify(state));
    }

    /* ---------------- 启动 ---------------- */
    function start(mode, params) {
        els.root = document.getElementById('devRoot');
        if (!els.root) return;

        els.root.innerHTML = '<div class="dev-status"><div class="icon">⏳</div><h2>' +
            T('正在检查登录状态…', 'Checking your session…') + '</h2></div>';

        resolveAuthor().then(function (auth) {
            if (!auth.user) {
                return showStatus('🔐', T('需要登录开发者账号', 'Developer sign-in required'),
                    T('这个页面只对已登录的开发者开放。登录后会回到这里。', 'This page is for signed-in developers only. You will return here after signing in.'),
                    '<a class="dev-btn primary" href="/login.html?next=' + encodeURIComponent(location.pathname + location.search) + '">' +
                    T('去登录', 'Sign in') + '</a>');
            }
            // 不再拦未绑定开发者 ID 的账号：编辑器只做本地打包，不写线上数据，
            // 让所有人都能用；没有 devId 时顶部给一条提示，导出包里带上 Supabase UUID
            // 供审核对上账号。只有「编辑别人的游戏」仍然拒绝。
            state = blankState(mode, params.id);
            state.devId = auth.devId || null;
            state.authorName = auth.authorName || '';
            state.userId = (auth.user && auth.user.id) || null;

            if (params.id) {
                return loadGame(params.id).then(function (g) {
                    if (!g) return showStatus('🔍', T('找不到这个游戏', 'Game not found'), T('链接里的游戏 ID 可能不对。', 'The game ID in the link may be wrong.'));
                    if (!auth.devId || String(g.author) !== String(auth.devId)) {
                        return showStatus('🙅', T('你不是这个游戏的作者', 'You are not the author of this game'),
                            T('这个游戏属于其他开发者，无法在这里编辑。', 'This game belongs to another developer and cannot be edited here.'));
                    }
                    hydrateFromGame(g);
                    render(mode);
                });
            }
            render(mode);
        }).catch(function (e) {
            showStatus('⚠️', T('加载失败', 'Failed to load'), esc(e.message || e));
        });
    }

    function render(mode) {
        els.root.innerHTML = '<div class="dev-shell">' +
            '<div class="dev-top">' +
            '<a class="dev-btn ghost" href="/dev/update.html" title="' + T('回到我的游戏列表', 'Back to my games') + '">← ' + T('我的游戏', 'My games') + '</a>' +
            '<h1>' + (mode === 'new' ? '🆕 ' + T('新建游戏', 'New game') : '✏️ ' + T('更新游戏', 'Update game')) + '</h1>' +
            '<span class="dev-badge">' + T('本地预览 · 不改线上', 'Local preview · live data untouched') + '</span>' +
            (state.id ? '<span class="dev-badge">ID ' + esc(state.id) + '</span>' : '') +
            '<span class="dev-top-spacer"></span>' +
            '<a class="dev-btn ghost" href="' + (mode === 'new' ? '/dev/update.html' : '/dev/new.html') + '">' +
            (mode === 'new' ? '🔄 ' + T('想更新已有游戏？', 'Updating an existing game?') : '➕ ' + T('想新建游戏？', 'Creating a new game?')) + '</a>' +
            '<a class="dev-btn ghost" href="/dev-guide.html" target="_blank" rel="noopener" title="' + T('投稿/更新流程一步步引导', 'Step-by-step submission & update guide') + '">❓ ' + T('不会弄？流程引导', 'How to do it · Guide') + '</a>' +
            '<a class="dev-btn ghost" href="/game_rules.html#developers" target="_blank" rel="noopener">📜 ' + T('开发者指南', 'Developer guide') + '</a>' +
            '</div>' +
            (state.devId ? '' :
                '<div class="dev-guestbar" style="margin:0 0 14px;padding:12px 16px;border-radius:14px;' +
                'background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);color:var(--text-main,#1e293b);' +
                'font-size:13.5px;line-height:1.7;">' +
                '<b>🧑‍💻 ' + T('这里是游戏开发者才会来的页面。', 'This page is for game developers.') + '</b> ' +
                T('你的账号还没有开通开发者身份。可以先编辑、导出投稿包——账号标识会在导出时自动带上，审核通过后就自动开通，之后就能更新自己发布的游戏。',
                  'Your developer profile is not activated yet. You can edit and export a package now — your account is attached automatically on export, and the profile activates once reviewed. After that you can update your own published games.') +
                ' <a href="/apply-certification.html" style="color:#b45309;font-weight:700;">' +
                T('了解认证', 'About certification') + '</a>' +
                T('。', '.') +
                '</div>') +
            '<div class="dev-body">' +
            '<div class="dev-pane dev-pane--preview" id="devPreview"></div>' +
            '<div class="dev-splitter" id="devSplitter"></div>' +
            '<div class="dev-pane dev-pane--edit" id="devEdit">' + buildForm() + '</div>' +
            '</div></div>';

        els.preview = document.getElementById('devPreview');
        bind();
        fillForm();
        renderLogs();
        renderThumbs();
        renderPreview();
        initSplitter();

        // 恢复草稿
        var draft = window.LgDevStore.loadText(draftKey());
        if (draft && draft.data && !state.id) {
            modal(T('发现未导出的修改', 'Unsaved changes found'),
                '<p>' + T('上次在 ', 'You last edited this on ') + new Date(draft.at).toLocaleString() +
                T(' 编辑过这个游戏，要恢复吗？', '. Restore it?') + '</p>',
                '<div class="dev-modal-foot"><button type="button" class="dev-btn" data-close="1">' + T('不用了', 'No') + '</button>' +
                '<button type="button" class="dev-btn primary" id="btn-restore">' + T('恢复', 'Restore') + '</button></div>')
                .then(function () {
                    var b = document.getElementById('btn-restore');
                    if (!b) return;
                    b.addEventListener('click', function () {
                        Object.assign(state, draft.data);
                        state.dirty = {};
                        fillForm(); renderLogs(); renderThumbs(); renderPreview();
                    });
                });
        }
    }

    function initSplitter() {
        var splitter = document.getElementById('devSplitter');
        var preview = document.getElementById('devPreview');
        if (!splitter || !preview) return;
        var dragging = false;
        splitter.addEventListener('mousedown', function (e) {
            dragging = true;
            e.preventDefault();
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
        });
        document.addEventListener('mousemove', function (e) {
            if (!dragging) return;
            var pct = Math.min(75, Math.max(25, (e.clientX / window.innerWidth) * 100));
            preview.style.flex = '0 0 ' + pct + '%';
        });
        document.addEventListener('mouseup', function () {
            if (!dragging) return;
            dragging = false;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        });
        splitter.addEventListener('dblclick', function () {
            preview.style.flex = '0 0 50%';
        });
    }

    window.LgDev = {
        start: start,
        state: function () { return state; }
    };
})();