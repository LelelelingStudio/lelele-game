/* ==========================================================================
 * dev/store.js —— 编辑器草稿存储
 * 文本字段存 localStorage，图片与代码包（二进制）存 IndexedDB。
 * 目的：刷新、误关标签页、换设备（导入包）都不丢改动。
 * ========================================================================== */
(function () {
    'use strict';

    var DB_NAME = 'lgdev';
    var STORE = 'files';
    var dbPromise = null;

    function openDb() {
        if (dbPromise) return dbPromise;
        dbPromise = new Promise(function (resolve, reject) {
            if (!('indexedDB' in window)) return reject(new Error('浏览器不支持 IndexedDB'));
            var req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = function () {
                var db = req.result;
                if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
        });
        return dbPromise;
    }

    function tx(mode, fn) {
        return openDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                var t = db.transaction(STORE, mode);
                var store = t.objectStore(STORE);
                var out = fn(store);
                t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
                t.onerror = function () { reject(t.error); };
                t.onabort = function () { reject(t.error); };
            });
        });
    }

    var PREFIX = 'lgdev:draft:';

    window.LgDevStore = {
        /* ---- 文本草稿 ---- */
        saveText: function (key, obj) {
            try {
                localStorage.setItem(PREFIX + key, JSON.stringify({
                    at: Date.now(),
                    data: obj
                }));
                return true;
            } catch (e) {
                // 超配额时不阻断编辑，只是没有草稿
                console.warn('[lgdev] 草稿写入失败', e);
                return false;
            }
        },
        loadText: function (key) {
            try {
                var raw = localStorage.getItem(PREFIX + key);
                if (!raw) return null;
                var o = JSON.parse(raw);
                return o && o.data ? o : null;
            } catch (e) {
                return null;
            }
        },
        clearText: function (key) {
            try { localStorage.removeItem(PREFIX + key); } catch (e) {}
        },

        /* ---- 二进制（Blob / File / dataURL） ---- */
        saveBin: function (key, blob) {
            return tx('readwrite', function (store) { store.put(blob, key); });
        },
        loadBin: function (key) {
            return tx('readonly', function (store) { return store.get(key); });
        },
        clearBin: function (key) {
            return tx('readwrite', function (store) { store.delete(key); });
        },
        clearAll: function (keys) {
            var list = keys || [];
            return tx('readwrite', function (store) {
                list.forEach(function (k) { store.delete(k); });
            });
        }
    };
})();