"""Gera os arquivos de teste ponta a ponta em e2e/fixtures.

As fotos simulam uma câmera de celular de verdade (projeção pinhole), com
mesa de madeira, luz desigual e ruído: é com esse tipo de foto que a
detecção e a correção de perspectiva precisam funcionar.

Uso: python3 scripts/make-fixtures.py   (precisa de Pillow, numpy e qpdf)
"""
import math
import pathlib
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = pathlib.Path(__file__).resolve().parent.parent / "e2e" / "fixtures"
OUT.mkdir(parents=True, exist_ok=True)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def project(w, h, tilt_x, tilt_y, roll, f, W, H, distance=1.8):
    """Cantos de um retângulo w×h fotografado por uma câmera pinhole de focal f (px)."""
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    cx, sx = math.cos(tilt_x), math.sin(tilt_x)
    cy, sy = math.cos(tilt_y), math.sin(tilt_y)
    cr, sr = math.cos(roll), math.sin(roll)
    d = distance * max(w, h)
    out = []
    for x, y in corners:
        x, y = x * cr - y * sr, x * sr + y * cr
        y1, z1 = y * cx, y * sx
        x2, z2 = x * cy + z1 * sy, -x * sy + z1 * cy + d
        out.append((W / 2 + f * x2 / z2, H / 2 + f * y1 / z2))
    return out


def homography(dst, src):
    rows = []
    for (x, y), (u, v) in zip(dst, src):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    return np.linalg.solve(np.array(rows, float), np.array(src, float).reshape(8))


def place(photo, doc, corners):
    c = homography(corners, [(0, 0), (doc.width, 0), (doc.width, doc.height), (0, doc.height)])
    warped = doc.transform(photo.size, Image.PERSPECTIVE, c, Image.BICUBIC)
    mask = Image.new("L", doc.size, 255).transform(photo.size, Image.PERSPECTIVE, c, Image.BICUBIC)
    photo.paste(warped, (0, 0), mask)


def wood(W, H):
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(0, H, 3):
        c = int(10 * math.sin(y * 0.05) + 8 * math.sin(y * 0.013))
        d.line([(0, y), (W, y)], fill=(118 + c, 84 + c, 52 + c // 2), width=3)
    return img


def camera_finish(img, shadow=0.45):
    W, H = img.size
    shade = Image.new("L", (W, H))
    d = ImageDraw.Draw(shade)
    for x in range(0, W, 8):
        d.rectangle((x, 0, x + 8, H), fill=int(255 - 90 * (x / W)))
    img = Image.composite(img, Image.blend(img, Image.new("RGB", (W, H)), shadow), shade)
    img = Image.blend(img, Image.effect_noise((W, H), 18).convert("RGB"), 0.06)
    return img.filter(ImageFilter.GaussianBlur(0.6))


def comprovante():
    f, b = ImageFont.truetype(FONT, 44), ImageFont.truetype(BOLD, 64)
    doc = Image.new("RGB", (1654, 2339), (246, 244, 236))
    d = ImageDraw.Draw(doc)
    d.text((140, 160), "COMPROVANTE DE RESIDÊNCIA", font=b, fill=(20, 20, 30))
    lines = [
        "Nome: Maria Aparecida da Silva", "CPF: 529.982.247-25",
        "Endereço: Rua das Laranjeiras, 1234, apto 52", "Bairro: Centro   CEP: 01001-000",
        "Cidade: São Paulo - SP", "", "Declaro, para os devidos fins, que resido no endereço",
        "acima informado, conforme fatura de energia elétrica", "referente ao mês de novembro de 2026.",
        "", "Valor da fatura: R$ 187,43", "Vencimento: 15/12/2026",
    ]
    for i, line in enumerate(lines):
        d.text((140, 320 + i * 78), line, font=f, fill=(30, 30, 40))
    for i in range(30):
        d.rectangle((140 + i * 45, 1600, 140 + i * 45 + (10 if i % 3 else 25), 1780), fill=(10, 10, 10))
    return doc


def rg():
    f, b = ImageFont.truetype(FONT, 44), ImageFont.truetype(BOLD, 64)
    card = Image.new("RGB", (1712, 1080), (200, 225, 205))
    d = ImageDraw.Draw(card)
    d.text((60, 50), "REPÚBLICA FEDERATIVA DO BRASIL", font=b, fill=(20, 60, 30))
    d.rectangle((60, 200, 560, 840), fill=(150, 160, 170))
    for i, line in enumerate(["NOME: MARIA A. DA SILVA", "RG: 12.345.678-9", "NASC: 01/02/1990", "CPF: 529.982.247-25"]):
        d.text((620, 240 + i * 110), line, font=f, fill=(20, 20, 20))
    return card


W, H = 3264, 2448  # 8 MP
photo = wood(W, H)
place(photo, comprovante(), project(210, 297, 0.5, 0.15, 0.06, 0.6 * math.hypot(W, H), W, H, 1.7))
camera_finish(photo).save(OUT / "foto-comprovante.jpg", quality=92)

for name, tilt in [("foto-rg-frente.jpg", (0.45, -0.2, -0.05)), ("foto-rg-verso.jpg", (0.35, 0.25, 0.08))]:
    table = Image.blend(Image.new("RGB", (W, H), (45, 48, 55)), Image.effect_noise((W, H), 25).convert("RGB"), 0.08)
    place(table, rg(), project(85.6, 53.98, *tilt, 0.6 * math.hypot(W, H), W, H, 1.6))
    table.filter(ImageFilter.GaussianBlur(0.5)).save(OUT / name, quality=92)

shot = Image.new("RGB", (1600, 900), (250, 250, 252))
d = ImageDraw.Draw(shot)
d.rectangle((0, 0, 1600, 80), fill=(36, 72, 216))
d.text((40, 14), "Extrato da conta", font=ImageFont.truetype(BOLD, 44), fill=(255, 255, 255))
for i in range(12):
    d.text((60, 130 + i * 58), f"0{i % 9 + 1}/11   PIX RECEBIDO   R$ {100 + i * 37},90", font=ImageFont.truetype(FONT, 34), fill=(30, 30, 40))
shot.save(OUT / "print-extrato.png")

subprocess.run(["node", str(pathlib.Path(__file__).with_name("make-pdf.mjs")), str(OUT / "contrato.pdf")], check=True)
subprocess.run(["qpdf", "--encrypt", "52998224725", "52998224725", "256", "--", str(OUT / "contrato.pdf"), str(OUT / "holerite-com-senha.pdf")], check=True)
print("ok", sorted(p.name for p in OUT.iterdir()))
