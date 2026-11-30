/* ==========================================================================
 * lelele-game · 社区讨论区
 *
 * 1) index.html  —— 全站论坛（cbox 聊天框），页面最底部一个公共讨论区。
 * 2) game.html   —— 每款游戏一个独立讨论区（Remarkbox），按游戏 id 划分话题：
 *                   thread_uri = https://game.leleleling.site/game.html?id=<id>
 *                   同一个游戏永远是同一个话题，换语言、带别的参数都不会串楼。
 *
 * 两个 iframe 都是「滚动到附近才开始加载」，不拖慢首屏；加载中/加载失败给的
 * 都是普通玩家看得懂的话，不出现任何配置、密钥、域名之类的技术提示。
 * ========================================================================== */
(function () {
    'use strict';

    var RB_OWNER_KEY = '293691f7-ea53-11f1-8000-040140774501';
    var SITE_FORUM_SRC = 'https://www3.cbox.ws/box/?boxid=3562489&boxtag=Lmijw3';
    var THREAD_ORIGIN = 'https://game.leleleling.site';
    var RESIZER_SRC = 'https://my.remarkbox.com/static/js/iframe-resizer/iframeResizer.min.js';
    var LOAD_TIMEOUT_MS = 10000;

    var resizerPromise = null;

    function isEn() {
        return document.documentElement.getAttribute('data-lang') === 'en';
    }

    function t(zh, en) {
        return isEn() ? en : zh;
    }

    /* ---------- 小工具 ---------- */

    function ready(fn) {
        // 页面自己的 onReady 有时在脚本加载前就已经跑完了，这时再注册回调
        // 永远不会触发（论坛就静默不挂载）。所以已经解析完就直接执行，
        // 只有还在加载中才交给 onReady / DOMContentLoaded 排队。
        var done = false;
        function once() {
            if (done) return;
            done = true;
            fn();
        }
        if (document.readyState !== 'loading') {
            once();
        } else if (typeof window.onReady === 'function') {
            window.onReady(once);
            document.addEventListener('DOMContentLoaded', once);
        } else {
            document.addEventListener('DOMContentLoaded', once);
        }
    }

    function hideLoading(box) {
        var loading = box.querySelector('[data-forum-loading]');
        if (loading) loading.classList.add('forum-hidden');
    }

    function showLoading(box, html) {
        var loading = box.querySelector('[data-forum-loading]');
        if (!loading) return;
        loading.classList.remove('forum-hidden');
        loading.innerHTML = html;
    }

    // 只在容器接近视口时才真正挂 iframe
    function whenNearViewport(el, callback) {
        if (!('IntersectionObserver' in window)) {
            callback();
            return;
        }
        var observer = new IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
                if (entries[i].isIntersecting) {
                    observer.disconnect();
                    callback();
                    return;
                }
            }
        }, { rootMargin: '600px 0px' });
        observer.observe(el);
    }

    function loadResizer() {
        if (typeof window.iFrameResize === 'function') return Promise.resolve();
        if (resizerPromise) return resizerPromise;
        resizerPromise = new Promise(function (resolve, reject) {
            var script = document.createElement('script');
            script.src = RESIZER_SRC;
            script.async = true;
            script.onload = function () { resolve(); };
            script.onerror = function () {
                resizerPromise = null;
                reject(new Error('resizer-unavailable'));
            };
            document.head.appendChild(script);
        });
        return resizerPromise;
    }

    // 加载失败时给玩家的兜底：一句人话 + 一个重试按钮，不暴露任何技术细节
    function showRetry(box, retry) {
        showLoading(
            box,
            '<span style="font-size:1.6rem">💬</span>' +
            '<p style="margin:0">' +
            '<span class="zh-inline">讨论区暂时没能加载出来，检查一下网络再试试。</span>' +
            '<span class="en-inline">The discussion area did not load. Please check your connection and try again.</span>' +
            '</p>' +
            '<button type="button" class="forum-retry" style="margin-top:4px;padding:8px 18px;border-radius:999px;border:1px solid rgba(79,70,229,.35);background:#4f46e5;color:#fff;font-size:.85rem;font-weight:600;cursor:pointer;">' +
            '<span class="zh-inline">重新加载</span><span class="en-inline">Reload</span>' +
            '</button>'
        );
        var btn = box.querySelector('.forum-retry');
        if (btn) btn.addEventListener('click', function () { retry(); });
    }

    /* ---------- 常驻「重新加载」按钮 ---------- */
    // 站长要求：即使讨论区已经加载成功，标题旁边也要留一个重新加载按钮。
    // 用法：点一下 → 清掉 iframe 与状态 → 重新走一遍挂载流程（loading 态回到默认）。
    function loadingHtml() {
        return '<span class="forum-spinner" aria-hidden="true"></span>' +
            '<span class="zh-inline">论坛加载中…</span><span class="en-inline">Loading the forum…</span>';
    }

    function resetLoading(box) {
        var loading = box.querySelector('[data-forum-loading]');
        if (!loading) return;
        loading.classList.remove('forum-hidden');
        loading.innerHTML = loadingHtml();
    }

    function ensureReload(section) {
        var head = section.querySelector('.forum-head');
        if (!head || head.querySelector('.forum-reload')) return;

        var actions = document.createElement('div');
        actions.className = 'forum-head-actions';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'forum-reload';
        btn.title = '重新加载讨论区 / Reload the discussion';
        btn.setAttribute('aria-label', '重新加载讨论区 / Reload the discussion');
        btn.innerHTML =
            '<span class="forum-reload-icon" aria-hidden="true">🔄</span>' +
            '<span class="zh-inline">重新加载</span><span class="en-inline">Reload</span>';
        btn.addEventListener('click', function () {
            if (btn.classList.contains('is-loading')) return;
            reloadSection(section, btn);
        });
        actions.appendChild(btn);
        head.appendChild(actions);
    }

    function reloadSection(section, btn) {
        var box = section.querySelector('[data-forum-frame]');
        if (!box) return;
        var type = section.getAttribute('data-forum-type');
        if (type === 'game' && !currentGameId()) return;

        if (btn) {
            btn.classList.add('is-loading');
            btn.setAttribute('aria-busy', 'true');
        }

        // 清掉旧 iframe 与状态，再重新挂载（attach 内部也会清理，这里先兜一层）
        var olds = box.querySelectorAll('iframe');
        for (var i = 0; i < olds.length; i++) {
            if (olds[i].parentNode) olds[i].parentNode.removeChild(olds[i]);
        }
        box.dataset.forumState = '';
        resetLoading(box);

        if (isOffline()) { offlineNotice(box); finish(); return; }

        if (type === 'site') mountSiteForum(section);
        else mountGameForum(section);

        function finish() {
            if (!btn) return;
            setTimeout(function () {
                btn.classList.remove('is-loading');
                btn.removeAttribute('aria-busy');
            }, 900);
        }

        // 挂载成功/失败都会在 10s 内 settle；兜底解锁按钮
        setTimeout(finish, 10500);
    }

    /* ---------- 通用挂载 ---------- */

    function attach(box, src, title, onReady) {
        // 保险：容器里已经挂了 iframe 就先清掉，任何情况下都只留一个
        var olds = box.querySelectorAll('iframe');
        for (var i = 0; i < olds.length; i++) {
            if (olds[i].parentNode) olds[i].parentNode.removeChild(olds[i]);
        }

        var iframe = document.createElement('iframe');
        iframe.setAttribute('title', title);
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('frameborder', '0');
        iframe.setAttribute('scrolling', 'auto');
        iframe.setAttribute('allow', 'autoplay');
        iframe.src = src;

        var settled = false;
        var timer = setTimeout(function () {
            if (!settled) showRetry(box, function () { remount(); });
        }, LOAD_TIMEOUT_MS);

        iframe.addEventListener('load', function () {
            settled = true;
            clearTimeout(timer);
            hideLoading(box);
        });

        function remount() {
            clearTimeout(timer);
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            attach(box, src, title, onReady);
        }

        box.appendChild(iframe);
        if (onReady) onReady(iframe, remount);
        return iframe;
    }

    /* ---------- 全站论坛（cbox） ---------- */

    function mountSiteForum(section) {
        var box = section.querySelector('[data-forum-frame]');
        if (!box || box.dataset.forumState === 'mounted' || box.dataset.forumState === 'pending') return;
        if (isOffline()) { offlineNotice(box); return; }
        box.dataset.forumState = 'mounted';

        var iframe = attach(box, SITE_FORUM_SRC, t('了了了游 · 全站论坛', 'lelele Game · Site forum'));
        iframe.style.height = '480px';
        iframe.style.minHeight = '380px';
        box.style.minHeight = '480px';
    }

    /* ---------- 游戏讨论区（Remarkbox） ---------- */

    function currentGameId() {
        try {
            var params = new URLSearchParams(window.location.search);
            // 参数名不区分大小写：?id=1 / ?ID=1 / ?Id=1 都认，避免直达链接失效
            var keys = ['id', 'ID', 'Id', 'iD'];
            for (var i = 0; i < keys.length; i++) {
                var v = params.get(keys[i]);
                if (v && String(v).trim()) return String(v).trim();
            }
            return '';
        } catch (e) {
            return '';
        }
    }

    // 没网的时候：直达链接/滚动到讨论区都不去拉 iframe，直接给一句人话，
    // 有缓存也不指望——第三方留言板本身就是联网内容，硬挂只会是空白框。
    function offlineNotice(box) {
        showLoading(
            box,
            '<div class="forum-offline">' +
            '<span style="font-size:1.6rem">📡</span>' +
            '<p style="margin:0">' +
            '<span class="zh-inline">当前没有网络，讨论区打不开。连上网后再刷新这一页就行。</span>' +
            '<span class="en-inline">You are offline, so the discussion cannot load. Reconnect and refresh this page.</span>' +
            '</p>' +
            '</div>'
        );
        box.dataset.forumState = 'offline';
    }

    function isOffline() {
        return typeof navigator !== 'undefined' && navigator.onLine === false;
    }

    function currentGameName() {
        var el = document.getElementById('gameTitle');
        if (el && el.textContent) {
            var name = el.textContent.trim();
            if (name) return name;
        }
        return '';
    }

    // 详情页的标题是数据拿到后才填进去的：等它出现再挂讨论区，
    // 否则话题标题会拿成站名（话题本身按 id 走，不会开错楼，但名字会难看）
    function waitForGameName(callback) {
        var name = currentGameName();
        if (name) { callback(name); return; }

        var waited = 0;
        var timer = setInterval(function () {
            waited += 200;
            var got = currentGameName();
            if (got || waited >= 10000) {
                clearInterval(timer);
                callback(got || '');
            }
        }, 200);
    }

    function mountGameForum(section) {
        var box = section.querySelector('[data-forum-frame]');
        if (!box) return;
        // 直达链接和滚动监听可能同时调用本函数：第一个就把状态占住，
        // 否则两边都等游戏名，最终会挂出两个 iframe（同一话题重复加载）
        if (box.dataset.forumState === 'mounted' || box.dataset.forumState === 'pending') return;

        var gameId = currentGameId();
        if (!gameId) {
            section.setAttribute('hidden', 'hidden');
            return;
        }
        if (isOffline()) { offlineNotice(box); return; }
        box.dataset.forumState = 'pending';

        waitForGameName(function (name) {
            box.dataset.forumState = 'mounted';
            renderGameForum(section, box, gameId, name || t('游戏 ' + gameId, 'Game ' + gameId));
        });
    }

    function renderGameForum(section, box, gameId, initialName) {
        var gameName = initialName;
        // 让标题里出现游戏名，读起来更像「这一款的讨论区」；中英各写各的，切语言不用重建
        function syncSubject() {
            var zh = section.querySelector('[data-forum-subject-zh]');
            var en = section.querySelector('[data-forum-subject-en]');
            if (zh) zh.textContent = '关于《' + gameName + '》的一切，都可以在这里聊。';
            if (en) en.textContent = 'Everything about “' + gameName + '” — talk here.';
        }
        syncSubject();

        var threadUri = THREAD_ORIGIN + '/game.html?id=' + encodeURIComponent(gameId);
        var src = 'https://my.remarkbox.com/embed' +
            '?rb_owner_key=' + encodeURIComponent(RB_OWNER_KEY) +
            '&thread_title=' + encodeURIComponent(gameName) +
            '&thread_uri=' + encodeURIComponent(threadUri) +
            '&mode=light';

        attach(
            box,
            src,
            t(gameName + ' · 游戏讨论区', gameName + ' · Game discussion'),
            function (frame) {
                frame.style.height = '460px';
                loadResizer().then(function () {
                    try {
                        window.iFrameResize({
                            checkOrigin: ['https://my.remarkbox.com'],
                            inPageLinks: true,
                            initCallback: function (e) {
                                frame.setAttribute('scrolling', 'no');
                                try { e.iFrameResizer.moveToAnchor(window.location.hash || ''); } catch (err) {}
                            }
                        }, frame);
                    } catch (err) {
                        frame.style.height = '560px';
                        frame.setAttribute('scrolling', 'auto');
                    }
                }).catch(function () {
                    // 自动高度脚本没拿到：给个固定高度，内容仍可上下滚动查看
                    frame.style.height = '560px';
                    frame.setAttribute('scrolling', 'auto');
                });
                // 切语言后重新取一次游戏名（中英文名不同），只改副标题，iframe 不重建，楼层不丢
                window.addEventListener('langChanged', function () {
                    var newName = currentGameName();
                    if (!newName) return;
                    gameName = newName;
                    syncSubject();
                });
            }
        );
    }

    /* ---------- 深链：?to=forum / #forum ---------- */

    // index.html 的「全站论坛」和 game.html 的「游戏讨论区」都支持直接跳转：
    //   index.html?to=forum    或 index.html#forum
    //   game.html?id=12&to=forum 或 game.html?id=12#game-forum
    // game.html 只有在带 id 时才有讨论区；没 id 时不做任何事，绝不额外造一个论坛。
    function wantsForum() {
        var hash = String(window.location.hash || '').replace(/^#/, '').toLowerCase();
        var to = '';
        try {
            to = String(new URLSearchParams(window.location.search).get('to') || '').toLowerCase();
        } catch (e) {}
        return to === 'forum' || hash === 'forum' || hash === 'site-forum' || hash === 'game-forum';
    }

    function sectionId(section) {
        var type = section.getAttribute('data-forum-type');
        return type === 'site' ? 'forum' : 'game-forum';
    }

    function focusSection(section) {
        if (!section) return;
        if (!section.id) section.id = sectionId(section);

        var HEADER_OFFSET = 76;

        function scrollToSection() {
            var top = Math.max(0, section.getBoundingClientRect().top + window.pageYOffset - HEADER_OFFSET);
            try {
                window.scrollTo({ top: top, behavior: 'auto' });
            } catch (e) {
                window.scrollTo(0, top);
            }
        }

        // 页面数据是异步渲染的，高度会一直变：滚到位之后内容再长高会把讨论区顶下去，
        // 所以要在 15 秒内继续盯一会。但「盯」只看讨论区在文档里的绝对位置——
        // 只有内容变高/变矮才重新落位；用户自己滚（轮子、触摸、键盘、拖滚动条）
        // 立刻停手，绝不把用户拽回来。
        var takenOver = false;
        function release() { takenOver = true; }
        ['wheel', 'touchmove', 'pointerdown', 'mousedown', 'keydown'].forEach(function (evt) {
            window.addEventListener(evt, release, { passive: true, once: true });
        });

        var lastDocTop = -1;
        var ticks = 0;

        scrollToSection();
        lastDocTop = section.getBoundingClientRect().top + window.pageYOffset;

        var timer = setInterval(function () {
            if (takenOver) { clearInterval(timer); return; }
            var docTop = section.getBoundingClientRect().top + window.pageYOffset;
            // 只对「布局变化」重新落位（阈值 24px，避免抖动的 1-2px 频繁滚动）
            if (Math.abs(docTop - lastDocTop) > 24) {
                lastDocTop = docTop;
                scrollToSection();
            }
            if (++ticks > 30) clearInterval(timer);
        }, 500);
    }

    function openForumFromLink() {
        if (!wantsForum()) return;
        var section = document.querySelector('[data-forum-type="site"]');
        var type = 'site';
        if (!section) {
            section = document.querySelector('[data-forum-type="game"]');
            type = 'game';
        }
        if (!section) return;
        if (type === 'game' && !currentGameId()) {
            // 没有 id 就没有这一款的讨论区：保持隐藏，不新增板块
            return;
        }
        if (type === 'game') mountGameForum(section);
        else mountSiteForum(section);
        focusSection(section);
    }

    /* ---------- 启动 ---------- */

    ready(function () {
        var sections = document.querySelectorAll('[data-forum-type]');
        for (var i = 0; i < sections.length; i++) {
            (function (section) {
                var type = section.getAttribute('data-forum-type');
                ensureReload(section);
                if (type !== 'site' && type !== 'game') return;
                if (!section.id) section.id = sectionId(section);
                // 详情页没带游戏 id 时这块本来就不该出现：先收起来，
                // 免得在滚动到附近之前露出一个空讨论区
                if (type === 'game' && !currentGameId()) {
                    section.setAttribute('hidden', 'hidden');
                    return;
                }
                whenNearViewport(section, function () {
                    if (type === 'site') mountSiteForum(section);
                    else mountGameForum(section);
                });
            })(sections[i]);
        }
        openForumFromLink();

        // 恢复联网后：把之前因为断网而没挂上的讨论区自己补挂一次，不用用户手动刷新
        window.addEventListener('online', function () {
            var boxes = document.querySelectorAll('[data-forum-frame][data-forum-state="offline"]');
            for (var j = 0; j < boxes.length; j++) {
                var section = boxes[j].closest('[data-forum-type]');
                if (!section) continue;
                boxes[j].dataset.forumState = '';
                if (section.getAttribute('data-forum-type') === 'site') mountSiteForum(section);
                else mountGameForum(section);
            }
        });
    });

    window.LeleleForum = Object.freeze({
        currentGameId: currentGameId,
        wantForum: wantsForum,
        openForum: openForumFromLink,
        mountGameForum: mountGameForum,
        mountSiteForum: mountSiteForum
    });
})();
