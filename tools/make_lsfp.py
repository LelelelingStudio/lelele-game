#!/usr/bin/env python3
"""
把 PNG/JPG 转成 LSFP v3（了了了岭工作室自定义图片格式）。

完全对齐 lsfp.js 里的 LSFP.encode：
  魔数 "LSFP" + 0x03 0x00 → u32 宽 → u32 高 → u16 调色板长度 → 调色板(RGB)
  → 0x01 块(RLE: colorId u16 + runLength u16) → 0xFF + u32 0 → 整体 gzip

用法：
    python3 tools/make_lsfp.py 输入.png 输出.lsfp
    python3 tools/make_lsfp.py 输入.png 输出.lsfp --max-side 480
    python3 tools/make_lsfp.py --decode 输出.lsfp 回读.png     # 自检用
"""

import gzip
import struct
import sys

try:
    from PIL import Image
except ImportError:
    print("需要 Pillow：python3 -m pip install --user Pillow")
    sys.exit(2)


def build_palette(pixels):
    """pixels: [(r,g,b,a), ...]，返回 (palette, lookup)。

    palette 是 [(r,g,b), ...]，lookup 把 RGB 元组映射到调色板下标。
    算法与 lsfp.js 一致：≤256 色直接用；否则 4-bit 分桶取前 256。
    """
    counts = {}
    for r, g, b, a in pixels:
        if a == 0:
            continue
        if a < 255:
            r = (r * a + 255 * (255 - a)) // 255
            g = (g * a + 255 * (255 - a)) // 255
            b = (b * a + 255 * (255 - a)) // 255
        key = (r, g, b)
        counts[key] = counts.get(key, 0) + 1

    ordered = sorted(counts.items(), key=lambda kv: -kv[1])

    if len(ordered) <= 256:
        palette = [k for k, _ in ordered]
        lookup = {c: i for i, c in enumerate(palette)}
        return palette, lookup

    buckets = {}
    for (r, g, b), n in ordered:
        bk = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
        acc = buckets.get(bk)
        if acc is None:
            acc = [0, 0, 0, 0]
            buckets[bk] = acc
        acc[0] += r * n
        acc[1] += g * n
        acc[2] += b * n
        acc[3] += n

    top = sorted(buckets.values(), key=lambda a: -a[3])[:256]
    palette = [
        (round(a[0] / a[3]), round(a[1] / a[3]), round(a[2] / a[3]))
        for a in top
    ]
    if not palette:
        palette = [(0, 0, 0)]

    by_bucket = {}
    for bk, acc in buckets.items():
        cr, cg, cb = acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]
        best_i, best_d = 0, None
        for i, (pr, pg, pb) in enumerate(palette):
            d = (cr - pr) ** 2 + (cg - pg) ** 2 + (cb - pb) ** 2
            if best_d is None or d < best_d:
                best_d, best_i = d, i
        by_bucket[bk] = best_i

    lookup = {}
    for (r, g, b), _n in ordered:
        bk = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
        lookup[(r, g, b)] = by_bucket[bk]
    return palette, lookup


def encode(src_path, dst_path, max_side=None):
    im = Image.open(src_path).convert("RGBA")
    if max_side and max(im.size) > max_side:
        ratio = max_side / float(max(im.size))
        im = im.resize((max(1, int(im.width * ratio)), max(1, int(im.height * ratio))), Image.LANCZOS)

    width, height = im.size
    pixels = list(im.getdata())
    palette, lookup = build_palette(pixels)

    index = bytearray(width * height)
    for i, (r, g, b, a) in enumerate(pixels):
        if a == 0:
            index[i] = 0
            continue
        if a < 255:
            r = (r * a + 255 * (255 - a)) // 255
            g = (g * a + 255 * (255 - a)) // 255
            b = (b * a + 255 * (255 - a)) // 255
        index[i] = lookup.get((r, g, b), 0)

    rle = bytearray()
    total = width * height
    i = 0
    while i < total:
        cid = index[i]
        run = 1
        while i + run < total and index[i + run] == cid and run < 65535:
            run += 1
        rle += struct.pack("<HH", cid, run)
        i += run

    buf = bytearray()
    buf += b"LSFP"
    buf += bytes([0x03, 0x00])
    buf += struct.pack("<II", width, height)
    buf += struct.pack("<H", len(palette))
    for r, g, b in palette:
        buf += bytes([r & 0xFF, g & 0xFF, b & 0xFF])
    buf += bytes([0x01])
    buf += struct.pack("<I", len(rle))
    buf += rle
    buf += bytes([0xFF])
    buf += struct.pack("<I", 0)

    payload = gzip.compress(bytes(buf), 6, mtime=0)
    with open(dst_path, "wb") as f:
        f.write(payload)
    return {"width": width, "height": height, "colors": len(palette), "bytes": len(payload)}


def decode(src_path, dst_path):
    with open(src_path, "rb") as f:
        raw = f.read()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    if raw[:4] != b"LSFP":
        raise ValueError("不是 LSFP 文件")
    off = 6
    width, height = struct.unpack_from("<II", raw, off)
    off += 8
    (cnt,) = struct.unpack_from("<H", raw, off)
    off += 2
    palette = []
    for _ in range(cnt):
        palette.append((raw[off], raw[off + 1], raw[off + 2]))
        off += 3
    im = Image.new("RGBA", (width, height), (0, 0, 0, 255))
    px = []
    while off < len(raw):
        bt = raw[off]
        off += 1
        (blen,) = struct.unpack_from("<I", raw, off)
        off += 4
        if bt == 0xFF:
            break
        if bt == 0x01:
            end = off + blen
            while off < end:
                cid, run = struct.unpack_from("<HH", raw, off)
                off += 4
                c = palette[cid] if cid < len(palette) else (0, 0, 0)
                px.extend([c + (255,)] * run)
        else:
            off += blen
    im.putdata(px[: width * height])
    im.save(dst_path)
    return {"width": width, "height": height, "pixels": len(px)}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = [a for a in sys.argv[1:] if a.startswith("--")]

    if "--decode" in flags:
        if len(args) != 2:
            print(__doc__)
            return 2
        print(decode(args[0], args[1]))
        return 0

    if len(args) < 2:
        print(__doc__)
        return 2

    max_side = None
    for i, f in enumerate(flags):
        if f == "--max-side":
            idx = sys.argv.index(f)
            max_side = int(sys.argv[idx + 1])

    info = encode(args[0], args[1], max_side)
    print("%s → %s  %dx%d  %d 色  %d 字节"
          % (args[0], args[1], info["width"], info["height"], info["colors"], info["bytes"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())