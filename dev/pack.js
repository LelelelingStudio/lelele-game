/* ==========================================================================
 * dev/pack.js —— .lgpkg（lelelegamepackage）编解码
 *
 * 字节布局（全部小端）：
 *   0   4  魔数 "LGPK"
 *   4   1  格式版本 = 1
 *   5   1  标志位：bit0 已压缩，bit1 图片已优化
 *   6   4  CRC32（校验解压后的原始数据）
 *   10  4  原始数据长度
 *   14  N  数据体（可能被 deflate-raw 压缩）
 *
 * 数据体解开后：
 *   4         headerLength
 *   headerLen header JSON（manifest + files 索引）
 *   剩余      payload（各文件按索引顺序拼接）
 *
 * 压缩用浏览器原生 CompressionStream('deflate-raw')，不引第三方库；
 * 不支持的浏览器自动降级为不压缩（标志位 bit0=0），解码端两种都能读。
 * ========================================================================== */
(function () {
    'use strict';

    var MAGIC = [0x4C, 0x47, 0x50, 0x4B]; // L G P K
    var FMT = 1;
    var F_COMPRESSED = 1;
    var F_IMG_OPT = 2;

    var CRC_TABLE = null;
    function crcTable() {
        if (CRC_TABLE) return CRC_TABLE;
        CRC_TABLE = new Uint32Array(256);
        for (var i = 0; i < 256; i++) {
            var c = i;
            for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            CRC_TABLE[i] = c >>> 0;
        }
        return CRC_TABLE;
    }
    function crc32(u8) {
        var t = crcTable(), c = 0xFFFFFFFF;
        for (var i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function le32(n) {
        return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
    }
    function rd32(u8, o) {
        return (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
    }

    function canCompress() {
        return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
    }

    function deflateRaw(u8) {
        if (!canCompress()) return Promise.resolve(null);
        try {
            var cs = new CompressionStream('deflate-raw');
            var stream = new Blob([u8]).stream().pipeThrough(cs);
            return new Response(stream).arrayBuffer().then(function (ab) {
                return new Uint8Array(ab);
            }).catch(function () { return null; });
        } catch (e) {
            return Promise.resolve(null);
        }
    }

    function inflateRaw(u8) {
        if (!canCompress()) return Promise.reject(new Error('当前浏览器不支持解压该投稿包，请使用较新的 Chrome / Safari / Edge'));
        try {
            var ds = new DecompressionStream('deflate-raw');
            var stream = new Blob([u8]).stream().pipeThrough(ds);
            return new Response(stream).arrayBuffer().then(function (ab) {
                return new Uint8Array(ab);
            });
        } catch (e) {
            return Promise.reject(new Error('投稿包解压失败：' + e.message));
        }
    }

    /* pkg = { manifest: {...}, files: [{ path, mime, data: Uint8Array }], imageOptimized: bool } */
    function encode(pkg) {
        var files = pkg.files || [];
        var offset = 0;
        var index = files.map(function (f) {
            var item = {
                path: f.path,
                mime: f.mime || 'application/octet-stream',
                offset: offset,
                size: f.data.length,
                crc32: crc32(f.data).toString(16)
            };
            offset += f.data.length;
            return item;
        });

        var header = Object.assign({}, pkg.manifest || {}, {
            format: 'lgpkg',
            formatVersion: FMT,
            files: index
        });
        var hb = new TextEncoder().encode(JSON.stringify(header));

        var raw = new Uint8Array(4 + hb.length + offset);
        raw.set(le32(hb.length), 0);
        raw.set(hb, 4);
        var p = 4 + hb.length;
        for (var i = 0; i < files.length; i++) {
            raw.set(files[i].data, p);
            p += files[i].data.length;
        }

        return deflateRaw(raw).then(function (comp) {
            var body = comp || raw;
            var flags = comp ? F_COMPRESSED : 0;
            if (pkg.imageOptimized) flags |= F_IMG_OPT;

            var out = new Uint8Array(14 + body.length);
            out.set(MAGIC, 0);
            out[4] = FMT;
            out[5] = flags;
            out.set(le32(crc32(raw)), 6);
            out.set(le32(raw.length), 10);
            out.set(body, 14);
            return {
                bytes: out,
                compressed: !!comp,
                rawSize: raw.length,
                size: out.length
            };
        });
    }

    /* 返回 Promise<{ manifest, files, header, compressed }> */
    function decode(buffer) {
        var u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
        if (u8.length < 15) return Promise.reject(new Error('文件太小，不是有效的 .lgpkg 投稿包'));
        for (var i = 0; i < 4; i++) {
            if (u8[i] !== MAGIC[i]) return Promise.reject(new Error('魔数不匹配：这不是 .lgpkg 投稿包（可能被改过扩展名）'));
        }
        var ver = u8[4];
        if (ver !== FMT) return Promise.reject(new Error('投稿包格式版本 ' + ver + ' 比当前工具新，请更新页面后重试'));
        var flags = u8[5];
        var wantCrc = rd32(u8, 6);
        var wantLen = rd32(u8, 10);
        var body = u8.slice(14);

        var step = (flags & F_COMPRESSED) ? inflateRaw(body) : Promise.resolve(body);
        return step.then(function (raw) {
            if (raw.length !== wantLen) throw new Error('长度校验失败（文件可能损坏或被截断）');
            if (crc32(raw) !== wantCrc) throw new Error('CRC 校验失败（文件内容已损坏）');

            var hl = rd32(raw, 0);
            if (4 + hl > raw.length) throw new Error('头部长度越界，文件已损坏');
            var header;
            try {
                header = JSON.parse(new TextDecoder().decode(raw.slice(4, 4 + hl)));
            } catch (e) {
                throw new Error('头部 JSON 解析失败：' + e.message);
            }
            var payload = raw.slice(4 + hl);
            var files = (header.files || []).map(function (f) {
                var data = payload.slice(f.offset, f.offset + f.size);
                if (crc32(data) !== parseInt(f.crc32, 16)) throw new Error('文件校验失败：' + f.path);
                return { path: f.path, mime: f.mime, data: data };
            });
            var manifest = Object.assign({}, header);
            delete manifest.files;
            return {
                manifest: manifest,
                files: files,
                header: header,
                compressed: !!(flags & F_COMPRESSED),
                imageOptimized: !!(flags & F_IMG_OPT)
            };
        });
    }

    function toBlob(result) {
        return new Blob([result.bytes], { type: 'application/octet-stream' });
    }

    function download(result, filename) {
        var url = URL.createObjectURL(toBlob(result));
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    window.LgPkg = {
        encode: encode,
        decode: decode,
        download: download,
        crc32: crc32,
        MAGIC: MAGIC,
        FMT: FMT,
        canCompress: canCompress
    };
})();