import { describe, expect, it } from 'vitest';
import { detectDocument, otsu, refineQuad } from './detect';
import { luminance } from './raster';
import { applyHomography, fullQuad, solveHomography, type Quad } from './geometry';
import { createRaster, type Raster } from './raster';

/** Pseudoaleatório com semente, para o teste ser sempre igual. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Simula a foto de uma folha (com linhas de texto) sobre uma mesa de madeira, com ruído de câmera. */
function photo(quad: Quad, w = 800, h = 600, seed = 1, background = [120, 85, 55], paper = [232, 228, 215]): Raster {
  const rand = rng(seed);
  const img = createRaster(w, h);
  const toDoc = solveHomography(quad, fullQuad(210, 297));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = applyHomography(toDoc, { x: x + 0.5, y: y + 0.5 });
      const inside = d.x >= 0 && d.x < 210 && d.y >= 0 && d.y < 297;
      const grain = Math.sin(y * 0.15 + Math.sin(x * 0.02) * 3) * 12; // veios da madeira
      const noise = (rand() - 0.5) * 18;
      let rgb = inside ? paper : background.map((c) => c + grain);
      if (inside && d.y > 30 && d.y < 270 && d.x > 20 && d.x < 190 && Math.floor(d.y) % 9 < 2) rgb = [40, 40, 45];
      const i = (y * w + x) * 4;
      img.data[i] = rgb[0] + noise;
      img.data[i + 1] = rgb[1] + noise;
      img.data[i + 2] = rgb[2] + noise;
      img.data[i + 3] = 255;
    }
  }
  return img;
}

function expectCornersNear(found: Quad, expected: Quad, tolerance: number) {
  found.forEach((p, i) => {
    expect(Math.hypot(p.x - expected[i].x, p.y - expected[i].y)).toBeLessThan(tolerance);
  });
}

describe('detectDocument', () => {
  it('acha uma folha reta no meio da mesa', () => {
    const quad: Quad = [
      { x: 250, y: 60 },
      { x: 550, y: 60 },
      { x: 550, y: 540 },
      { x: 250, y: 540 },
    ];
    const found = detectDocument(photo(quad));
    expect(found).not.toBeNull();
    expect(found!.confidence).toBeGreaterThan(0.9);
    expectCornersNear(found!.quad, quad, 3);
  });

  it('acha uma folha fotografada de lado (em perspectiva) e girada', () => {
    const quad: Quad = [
      { x: 230, y: 90 },
      { x: 560, y: 40 },
      { x: 610, y: 520 },
      { x: 170, y: 560 },
    ];
    const found = detectDocument(photo(quad, 800, 600, 7));
    expect(found).not.toBeNull();
    expect(found!.confidence).toBeGreaterThan(0.9);
    expectCornersNear(found!.quad, quad, 3);
  });

  it('acha um documento escuro sobre fundo claro', () => {
    const quad: Quad = [
      { x: 100, y: 100 },
      { x: 500, y: 120 },
      { x: 480, y: 380 },
      { x: 90, y: 360 },
    ];
    const found = detectDocument(photo(quad, 600, 480, 3, [235, 235, 238], [60, 70, 110]));
    expect(found).not.toBeNull();
    expectCornersNear(found!.quad, quad, 3);
  });

  it('não inventa folha numa imagem sem documento (só a mesa)', () => {
    const empty = photo(
      [
        { x: -10, y: -10 },
        { x: -9, y: -10 },
        { x: -9, y: -9 },
        { x: -10, y: -9 },
      ],
      400,
      300,
    );
    const found = detectDocument(empty);
    expect(found === null || found.confidence < 0.9).toBe(true);
  });

  it('não recorta quando a folha já ocupa a foto inteira (um print, um PDF)', () => {
    const page = createRaster(300, 400, 250);
    for (let y = 40; y < 360; y += 12) page.data.fill(20, (y * 300 + 30) * 4, (y * 300 + 270) * 4);
    const found = detectDocument(page);
    expect(found === null || found.confidence < 0.9).toBe(true);
  });
});

describe('refineQuad', () => {
  const truth: Quad = [
    { x: 230, y: 90 },
    { x: 560, y: 40 },
    { x: 610, y: 520 },
    { x: 170, y: 560 },
  ];
  const img = photo(truth, 800, 600, 11);

  it('leva cantos aproximados (6 px de erro) para a borda real, com precisão de fração de pixel', () => {
    const rough = truth.map((p, i) => ({ x: p.x + [6, -5, 4, -6][i], y: p.y + [-5, 6, 5, -4][i] })) as Quad;
    const refined = refineQuad(luminance(img), 800, 600, rough);
    expect(refined).not.toBeNull();
    expectCornersNear(refined!, truth, 1.5);
  });

  it('ignora um dedo segurando a folha na borda', () => {
    const withFinger = photo(truth, 800, 600, 11);
    // "Dedo": mancha escura atravessando a borda de baixo.
    for (let y = 520; y < 600; y++) {
      for (let x = 360; x < 420; x++) withFinger.data.set([150, 110, 90, 255], (y * 800 + x) * 4);
    }
    const refined = refineQuad(luminance(withFinger), 800, 600, truth);
    expect(refined).not.toBeNull();
    expectCornersNear(refined!, truth, 2);
  });
});

describe('otsu', () => {
  it('separa dois grupos bem definidos', () => {
    const gray = new Uint8ClampedArray([...Array(100).fill(40), ...Array(100).fill(200)]);
    const t = otsu(gray);
    expect(t).toBeGreaterThanOrEqual(40);
    expect(t).toBeLessThan(200);
  });
});
