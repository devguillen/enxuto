"""Gera os ícones PNG do app a partir dos SVGs (usa o Chrome pelo Playwright).

Uso: python3 scripts/render-icons.py [caminho-do-chrome]
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
jobs = [
    ("scripts/icon.svg", "public/icon-192.png", 192),
    ("scripts/icon.svg", "public/icon-512.png", 512),
    ("scripts/icon-maskable.svg", "public/icon-maskable-512.png", 512),
    ("scripts/icon.svg", "public/apple-touch-icon.png", 180),
]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else None)
    page = browser.new_page()
    for source, target, size in jobs:
        svg = (root / source).read_text()
        page.set_viewport_size({"width": size, "height": size})
        page.set_content(f"<style>html,body{{margin:0}}svg{{width:{size}px;height:{size}px;display:block}}</style>{svg}")
        page.screenshot(path=str(root / target))
        print("ok", target)
    browser.close()
