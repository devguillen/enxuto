"""Gera as imagens e o GIF do README a partir do build rodando em http://localhost:4173.

Uso: npm run build && npm run preview -- --port 4173 &   depois   python3 scripts/screenshots.py [chrome]
"""
import pathlib
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
docs = root / "docs"
fx = root / "e2e" / "fixtures"
url = "http://localhost:4173/"
chrome = sys.argv[1] if len(sys.argv) > 1 else None


def ready(page):
    page.get_by_test_id("result-size").wait_for(timeout=60000)
    page.wait_for_function("() => !document.querySelector('[aria-busy=true]')", timeout=60000)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=chrome)

    # Tela inicial e tela com páginas (desktop)
    page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page.goto(url)
    page.wait_for_timeout(600)
    page.screenshot(path=str(docs / "inicio.png"))
    t = time.time()
    page.get_by_test_id("file-input").first.set_input_files([str(fx / n) for n in ["foto-comprovante.jpg", "foto-rg-frente.jpg", "contrato.pdf"]])
    ready(page)
    print(f"3 arquivos prontos em {time.time() - t:.1f}s")
    page.get_by_role("complementary", name="Envio").get_by_role("radio", name="1 MB", exact=True).click()
    page.wait_for_timeout(400)
    ready(page)
    page.mouse.move(0, 0)
    page.wait_for_timeout(3600)  # o aviso some
    page.screenshot(path=str(docs / "paginas.png"))

    # Editor com a lupa
    page.get_by_role("button", name="Recortar e ajustar a página 1").click()
    page.wait_for_timeout(1800)
    handle = page.get_by_role("slider", name="Canto inferior direito").bounding_box()
    cx, cy = handle["x"] + handle["width"] / 2, handle["y"] + handle["height"] / 2
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx + 2, cy + 1, steps=3)
    page.wait_for_timeout(1200)
    page.screenshot(path=str(docs / "editor.png"))
    page.mouse.up()
    page.close()

    # Celular
    phone = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    phone.goto(url)
    phone.get_by_test_id("file-input").first.set_input_files([str(fx / n) for n in ["foto-comprovante.jpg", "foto-rg-frente.jpg"]])
    ready(phone)
    phone.wait_for_timeout(3600)
    phone.screenshot(path=str(docs / "celular.png"))
    phone.close()

    # GIF: do envelope ao "CABE"
    video_dir = root / "test-results" / "video"
    shutil.rmtree(video_dir, ignore_errors=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1000}, record_video_dir=str(video_dir), record_video_size={"width": 1280, "height": 1000})
    page = ctx.new_page()
    page.goto(url)
    page.wait_for_timeout(1400)
    page.get_by_test_id("file-input").first.set_input_files([str(fx / n) for n in ["foto-comprovante.jpg", "foto-rg-frente.jpg", "foto-rg-verso.jpg"]])
    ready(page)
    page.wait_for_timeout(1500)
    page.get_by_role("complementary", name="Envio").get_by_role("radio", name="500 KB", exact=True).click()
    page.wait_for_timeout(300)
    ready(page)
    page.wait_for_timeout(1600)
    page.get_by_role("complementary", name="Envio").get_by_label("Duas imagens por folha (frente e verso)").check()
    ready(page)
    page.wait_for_timeout(1800)
    page.get_by_role("complementary", name="Envio").get_by_role("button", name="Conferir como ficou").click()
    page.wait_for_timeout(3200)
    ctx.close()
    video = next(video_dir.glob("*.webm"))
    palette = video_dir / "palette.png"
    filters = "fps=8,scale=880:-1:flags=lanczos"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", f"{filters},palettegen=stats_mode=diff", str(palette)], check=True)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-i", str(palette), "-lavfi", f"{filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", str(docs / "demo.gif")],
        check=True,
    )
    browser.close()
print("ok", sorted(f.name for f in docs.iterdir()))
