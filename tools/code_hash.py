#!/usr/bin/env python3
"""
了了了游 投稿源码哈希脚本（判重用）

对解包后的投稿目录，只取源码逻辑文件（.html / .js / .css）计算一个稳定指纹，
用于在审核时判定「重复提交」与「真更新」：
  - 与台账 / 线上记录的 code_hash 一致  → 源码本体未改，判重复提交（duplicate）；
  - 不一致                            → 进入更新审查流程。

口径（与主理人确认）：
  - 只算源码，不含封面 / 横幅 / 截图 / 音频 / 字体等素材，也不算 README / 说明文本；
  - 指纹取 SHA-256 前 16 位十六进制（64 bit），碰撞概率在本项目量级下可忽略；
  - 外链提交包内无源码，纳入文件数为 0，输出空串（code_hash 留空）；
  - 哈希只用来快速剔除重复件，不替代更新内容的人工审查。

纯标准库，无第三方依赖。只读，不修改输入目录。

用法：
    python3 tools/code_hash.py <解包目录>
    python3 tools/code_hash.py <解包目录> --json
    python3 tools/code_hash.py <解包目录> --quiet   # 只打印指纹，不列文件

退出码：0 = 计算成功（可能为空指纹）；1 = 目录不存在 / 读取失败。
"""

import argparse
import hashlib
import json
import os
import sys

# 纳入指纹的源码扩展名
CODE_EXTS = {".html", ".js", ".css"}

# 路径段命中即视为素材目录，跳过（避免素材变动扰动指纹）
ASSET_DIR_PARTS = {
    "assets", "images", "image", "img", "audio", "audios", "sounds", "sound",
    "screenshots", "shots", "cover", "banner", "banners", "icons", "icon",
    "fonts", "font", "media", "res", "resources",
}

# 文件名命中即跳过（说明 / 清单文本，非逻辑代码）
SKIP_FILE_STARTS = ("readme", "说明", "manifest")


def _is_code_file(rel_path):
    """判断相对路径是否属于纳入指纹的源码文件。"""
    name = os.path.basename(rel_path).lower()
    if name.startswith(SKIP_FILE_STARTS):
        return False
    ext = os.path.splitext(name)[1].lower()
    if ext not in CODE_EXTS:
        return False
    parts = {p.lower() for p in rel_path.split(os.sep)}
    if parts & ASSET_DIR_PARTS:
        return False
    return True


def compute_code_hash(root):
    """返回 (code_hash, files)：code_hash 为前 16 位 hex，无源码时为空串；files 为纳入清单。"""
    files = []
    for dirpath, dirnames, filenames in os.walk(root):
        # 不遍历素材目录，省掉无用读取
        dirnames[:] = [d for d in dirnames if d.lower() not in ASSET_DIR_PARTS]
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root)
            if _is_code_file(rel):
                files.append(rel)

    files.sort()
    if not files:
        return "", []

    digest = hashlib.sha256()
    for rel in files:
        with open(os.path.join(root, rel), "rb") as f:
            data = f.read()
        # 把相对路径与长度一并纳入，避免不同目录下同名文件互相混淆
        digest.update(rel.replace(os.sep, "/").encode("utf-8"))
        digest.update(len(data).to_bytes(4, "little"))
        digest.update(data)

    return digest.hexdigest()[:16], files


def main():
    ap = argparse.ArgumentParser(description="投稿源码哈希（判重指纹）")
    ap.add_argument("directory", help="解包后的投稿目录")
    ap.add_argument("--json", action="store_true", help="以 JSON 输出结果")
    ap.add_argument("--quiet", action="store_true", help="只打印指纹，不列文件清单")
    args = ap.parse_args()

    if not os.path.isdir(args.directory):
        print(f"错误：目录不存在或不可读：{args.directory}", file=sys.stderr)
        sys.exit(1)

    try:
        code_hash, files = compute_code_hash(args.directory)
    except OSError as e:
        print(f"错误：读取源码失败：{e}", file=sys.stderr)
        sys.exit(1)

    if args.json:
        print(json.dumps({
            "code_hash": code_hash,
            "file_count": len(files),
            "files": files,
        }, ensure_ascii=False, indent=2))
        return

    if args.quiet:
        print(code_hash or "(empty)")
        return

    print(f"code_hash: {code_hash or '(empty)'}")
    print(f"纳入源码文件 {len(files)} 个：")
    for rel in files:
        print(f"  - {rel}")
    if not code_hash:
        print("（包内无源码，视为外链提交，指纹留空）")


if __name__ == "__main__":
    main()
