#!/usr/bin/env python3
"""扫描 media/ 目录，生成 content.json。
照片 / 视频 / 精选照片 / 精选视频 四个文件夹即数据源。
"""
from __future__ import annotations

import json
import mimetypes
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MEDIA = ROOT / "media"
OUT = ROOT / "content.json"

PHOTO_DIR = MEDIA / "照片"
VIDEO_DIR = MEDIA / "视频"
FEATURED_PHOTO_DIR = MEDIA / "精选照片"
FEATURED_VIDEO_DIR = MEDIA / "精选视频"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".m4v"}
POSTER_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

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
        items.append(
            {
                "id": p.stem,
                "name": p.name,
                "file": rel(p),
                "category": cat,
                "type": "image",
            }
        )

    for p in extra:
        items.append(
            {
                "id": p.stem,
                "name": p.name,
                "file": rel(p),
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
        return {
            "id": p.stem,
            "name": p.name,
            "file": rel(p),
            "poster": poster,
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

    f_photo_names = featured_names(FEATURED_PHOTO_DIR, IMAGE_EXTS)
    f_video_names = featured_names(FEATURED_VIDEO_DIR, VIDEO_EXTS)
    f_photo_stems = {stem_key(n) for n in f_photo_names}
    f_video_stems = {stem_key(n) for n in f_video_names}

    for it in photos:
        it["featured"] = it["name"] in f_photo_names or stem_key(it["name"]) in f_photo_stems
    for it in videos:
        it["featured"] = it["name"] in f_video_names or stem_key(it["name"]) in f_video_stems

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
