#!/usr/bin/env python3
"""本地预览服务器：访问 content.json 时实时扫描 media/，放入文件刷新即见。
分类 = media/照片、media/视频 下的子文件夹，直接增删改文件夹即可。
用法:  python3 serve.py  [端口, 默认 8765]
"""
from __future__ import annotations

import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import build as media_build  # noqa: E402


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        if "content.json" in (args[0] if args else ""):
            return
        super().log_message(fmt, *args)

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])
        if path in ("/content.json", "/api/content"):
            data = media_build.build()
            body = json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    host = "127.0.0.1"
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"DarkSen 预览:  http://{host}:{port}/")
    print("分类 = media/照片、media/视频 下的子文件夹，直接改文件夹即可。")
    print("将作品放入 media/照片、media/视频、media/精选照片、media/精选视频 后刷新页面即可。")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()
