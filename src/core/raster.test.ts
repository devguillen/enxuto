import { describe, expect, it } from 'vitest';
import { createRaster, downscale, luminance, rotateRaster, type Raster } from './raster';
import { warpPerspective } from './warp';
import { applyHomography, fullQuad, solveHomography, type Quad } from './geometry';

function pixel(r: Raster, x: number, y: number) {
  const i = (y * r.width + x) * 4;
  return [...r.data.slice(i, i + 4)];
}

function paint(r: Raster, x: number, y: number, rgba: number[]) {
  r.data.set(rgba, (y * r.width + x) * 4);
}

describe('rotateRaster', () => {
  const src = createRaster(3, 2, 0);
  paint(src, 0, 0, [255, 0, 0, 255]); // canto superior esquerdo vermelho

  it('90° leva o canto superior esquerdo para o superior direito', () => {
    const r = rotateRaster(src, 1);
    expect([r.width, r.height]).toEqual([2, 3]);
    expect(pixel(r, 1, 0)).toEqual([255, 0, 0, 255]);
  });

  it('180° leva para o inferior direito', () => {
    expect(pixel(rotateRaster(src, 2), 2, 1)).toEqual([255, 0, 0, 255]);
  });

  it('270° leva para o inferior esquerdo', () => {
    const r = rotateRaster(src, 3);
    expect(pixel(r, 0, 2)).toEqual([255, 0, 0, 255]);
  });

  it('4 voltas é a identidade', () => {
    expect(rotateRaster(src, 4)).toBe(src);
  });
});

describe('downscale', () => {
  it('faz a média da área (xadrez vira cinza, sem serrilhado)', () => {
    const src = createRaster(4, 4, 0);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) paint(src, x, y, [255, 255, 255, 255]);
    const out = downscale(src, 2);
    expect([out.width, out.height]).toEqual([2, 2]);
    expect(pixel(out, 0, 0)[0]).toBeCloseTo(127, -1);
  });

  it('não aumenta imagens pequenas', () => {
    const src = createRaster(10, 5);
    expect(downscale(src, 100)).toBe(src);
  });
});

describe('luminance', () => {
  it('branco é 255, preto é 0, verde pesa mais que azul', () => {
    const src = createRaster(3, 1, 0);
    paint(src, 0, 0, [255, 255, 255, 255]);
    paint(src, 1, 0, [0, 255, 0, 255]);
    paint(src, 2, 0, [0, 0, 255, 255]);
    const l = luminance(src);
    expect(l[0]).toBe(255);
    expect(l[1]).toBeGreaterThan(l[2]);
  });
});

describe('warpPerspective', () => {
  it('endireita um documento fotografado torto', () => {
    // "Fotografa" um documento 100×100 (metade esquerda preta, direita branca)
    // dentro de um quadrilátero torto, e depois endireita.
    const quad: Quad = [
      { x: 30, y: 20 },
      { x: 170, y: 40 },
      { x: 180, y: 180 },
      { x: 20, y: 160 },
    ];
    const toDoc = solveHomography(quad, fullQuad(100, 100));
    const photo = createRaster(200, 200, 90);
    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 200; x++) {
        const d = applyHomography(toDoc, { x: x + 0.5, y: y + 0.5 });
        if (d.x >= 0 && d.x < 100 && d.y >= 0 && d.y < 100) {
          const v = d.x < 50 ? 0 : 255;
          paint(photo, x, y, [v, v, v, 255]);
        }
      }
    }
    const out = warpPerspective(photo, quad, 100, 100);
    expect([out.width, out.height]).toEqual([100, 100]);
    for (const y of [10, 50, 90]) {
      expect(pixel(out, 20, y)[0]).toBeLessThan(20);
      expect(pixel(out, 80, y)[0]).toBeGreaterThan(235);
    }
  });

  it('com o retângulo inteiro, é uma cópia (a menos de arredondamento)', () => {
    const src = createRaster(50, 30, 0);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 50; x++) paint(src, x, y, [x * 5, y * 8, 100, 255]);
    const quad: Quad = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 30 },
      { x: 0, y: 30 },
    ];
    const out = warpPerspective(src, quad, 50, 30);
    for (const [x, y] of [
      [0, 0],
      [25, 15],
      [49, 29],
    ]) {
      const a = pixel(src, x, y);
      const b = pixel(out, x, y);
      a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThanOrEqual(1));
    }
  });
});
