#!/usr/bin/env python3
"""扫描 media/ 目录，生成 content.json + 缩略图。
照片 / 视频 / 精选照片 / 精选视频 四个文件夹即数据源。
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
MEDIA = ROOT / "media"
OUT = ROOT / "content.json"
THUMB_DIR = MEDIA / "_thumbs"

PHOTO_DIR = MEDIA / "照片"
VIDEO_DIR = MEDIA / "视频"
FEATURED_PHOTO_DIR = MEDIA / "精选照片"
FEATURED_VIDEO_DIR = MEDIA / "精选视频"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".m4v"}
POSTER_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

THUMB_MAX = 900      # 缩略图长边
THUMB_QUALITY = 82

# 展示用分类顺序（未列出的子文件夹排在后面，按名称）
PHOTO_CAT_ORDER = ["肖像", "风景", "建筑", "静物", "街头"]
VIDEO_CAT_ORDER = ["短片", "纪录", "广告", "音乐影像", "实验"]


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def stem_key(name: str) -> str:
    """用于精选匹配：去扩展名、去常见序号后缀。"""
    p = Path(name)
    return re.sub(r"[-_ ]?\d+$", "", p.stem).lower()


def list_media(folder: Path, exts: set[str]) -> list[Path]:
    if not folder.is_dir():
        return []
    files = [
        p
        for p in sorted(folder.rglob("*"))
        if p.is_file() and p.suffix.lower() in exts and not p.name.startswith(".")
    ]
    return files


def category_of(path: Path, base: Path) -> str:
    try:
        sub = path.relative_to(base)
    except ValueError:
        return ""
    return sub.parts[0] if len(sub.parts) > 1 else ""


def make_thumb(src: Path) -> tuple[int, int, str | None]:
    """生成缩略图，返回 (宽, 高, 缩略图相对路径)。按 EXIF 自动转正。"""
    try:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            w, h = im.size
            scale = min(1.0, THUMB_MAX / max(w, h))
            tw, th = max(1, int(w * scale)), max(1, int(h * scale))
            out_rel = f"media/_thumbs/{src.stem}.jpg"
            out_path = ROOT / out_rel
            out_path.parent.mkdir(parents=True, exist_ok=True)
            if not out_path.exists() or out_path.stat().st_mtime < src.stat().st_mtime:
                im.resize((tw, th), Image.LANCZOS).save(
                    out_path, "JPEG", quality=THUMB_QUALITY, optimize=True
                )
            # 带版本号，避免浏览器用旧缓存
            ver = int(out_path.stat().st_mtime)
            return w, h, f"{out_rel}?v={ver}"
    except Exception:
        return 0, 0, None


def build_photos() -> tuple[list[dict], list[str]]:
    files = list_media(PHOTO_DIR, IMAGE_EXTS)
    # 精选照片若不在照片/里，也并入图库
    featured_files = list_media(FEATURED_PHOTO_DIR, IMAGE_EXTS)
    seen = {p.name for p in files}
    extra = [p for p in featured_files if p.name not in seen]

    items: list[dict] = []
    cats: set[str] = set()

    for p in files:
        cat = category_of(p, PHOTO_DIR)
        if cat:
            cats.add(cat)
        w, h, thumb = make_thumb(p)
        items.append(
            {
                "id": p.stem,
                "name": p.name,
                "file": rel(p),
                "thumb": thumb,
                "width": w,
                "height": h,
                "category": cat,
                "type": "image",
            }
        )

    for p in extra:
        w, h, thumb = make_thumb(p)
        items.append(
            {
                "id": p.stem,
                "name": p.name,
                "file": rel(p),
                "thumb": thumb,
                "width": w,
                "height": h,
                "category": "",
                "type": "image",
            }
        )

    items.sort(key=lambda x: x["name"])
    ordered = sorted(
        cats,
        key=lambda c: (PHOTO_CAT_ORDER.index(c) if c in PHOTO_CAT_ORDER else 999, c),
    )
    return items, ordered


def build_videos() -> tuple[list[dict], list[str]]:
    files = list_media(VIDEO_DIR, VIDEO_EXTS)
    featured_files = list_media(FEATURED_VIDEO_DIR, VIDEO_EXTS)
    seen = {p.name for p in files}
    extra = [p for p in featured_files if p.name not in seen]

    # 同目录同名封面
    poster_map: dict[str, str] = {}
    for p in list_media(VIDEO_DIR, POSTER_EXTS):
        poster_map[str(p.with_suffix("").relative_to(ROOT).as_posix())] = rel(p)

    items: list[dict] = []
    cats: set[str] = set()

    def entry(p: Path, cat: str) -> dict:
        key = str(p.with_suffix("").relative_to(ROOT).as_posix())
        poster = poster_map.get(key)
        if not poster:
            # 同目录任意同名 jpg
            for ext in POSTER_EXTS:
                cand = p.with_suffix(ext)
                if cand.is_file():
                    poster = rel(cand)
                    break
        w = h = 0
        thumb = None
        if poster:
            poster_path = ROOT / poster
            if poster_path.is_file():
                w, h, thumb = make_thumb(poster_path)
        return {
            "id": p.stem,
            "name": p.name,
            "file": rel(p),
            "poster": poster,
            "thumb": thumb,
            "width": w,
            "height": h,
            "category": cat,
            "type": "video",
        }

    for p in files:
        cat = category_of(p, VIDEO_DIR)
        if cat:
            cats.add(cat)
        items.append(entry(p, cat))

    for p in extra:
        items.append(entry(p, ""))

    items.sort(key=lambda x: x["name"])
    ordered = sorted(
        cats,
        key=lambda c: (VIDEO_CAT_ORDER.index(c) if c in VIDEO_CAT_ORDER else 999, c),
    )
    return items, ordered


def featured_names(folder: Path, exts: set[str]) -> set[str]:
    return {p.name for p in list_media(folder, exts)}


def build() -> dict:
    photos, photo_cats = build_photos()
    videos, video_cats = build_videos()

    # 精选 = 精选文件夹里的同名文件，精确匹配（不做模糊匹配）
    f_photo_names = featured_names(FEATURED_PHOTO_DIR, IMAGE_EXTS)
    f_video_names = featured_names(FEATURED_VIDEO_DIR, VIDEO_EXTS)

    for it in photos:
        it["featured"] = it["name"] in f_photo_names
    for it in videos:
        it["featured"] = it["name"] in f_video_names

    data = {
        "photoCategories": [{"id": c, "label": c} for c in photo_cats],
        "videoCategories": [{"id": c, "label": c} for c in video_cats],
        "images": photos,
        "videos": videos,
    }
    return data


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    n_img = len(data["images"])
    n_vid = len(data["videos"])
    n_fi = sum(1 for x in data["images"] if x["featured"])
    n_fv = sum(1 for x in data["videos"] if x["featured"])
    print(f"已生成 {OUT.name}")
    print(f"  照片 {n_img} 张（精选 {n_fi}）  分类: {[c['id'] for c in data['photoCategories']]}")
    print(f"  视频 {n_vid} 支（精选 {n_fv}）  分类: {[c['id'] for c in data['videoCategories']]}")


if __name__ == "__main__":
    main()
