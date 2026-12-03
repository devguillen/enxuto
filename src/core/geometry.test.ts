import { describe, expect, it } from 'vitest';
import {
  applyHomography,
  convexHull,
  fullQuad,
  isConvex,
  largestInscribedQuad,
  orderQuad,
  polygonArea,
  rectifiedSize,
  rectifiedSizeIn,
  estimateAspect,
  solveHomography,
  type Point,
  type Quad,
} from './geometry';

const close = (a: Point, b: Point, tol = 1e-6) => {
  expect(a.x).toBeCloseTo(b.x, -Math.log10(tol));
  expect(a.y).toBeCloseTo(b.y, -Math.log10(tol));
};

describe('orderQuad', () => {
  it('ordena cantos embaralhados em TL, TR, BR, BL', () => {
    const tl = { x: 10, y: 12 };
    const tr = { x: 90, y: 8 };
    const br = { x: 95, y: 70 };
    const bl = { x: 5, y: 80 };
    expect(orderQuad([br, tl, bl, tr])).toEqual([tl, tr, br, bl]);
  });

  it('funciona com o documento bem girado', () => {
    const q = orderQuad([
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 },
    ]);
    expect(isConvex(q)).toBe(true);
    expect(polygonArea(q)).toBe(5000);
  });
});

describe('solveHomography', () => {
  const photo: Quad = [
    { x: 120, y: 80 },
    { x: 860, y: 140 },
    { x: 900, y: 1180 },
    { x: 60, y: 1100 },
  ];
  const page = fullQuad(800, 1100);

  it('leva cada canto da foto ao canto da página', () => {
    const h = solveHomography(photo, page);
    photo.forEach((p, i) => close(applyHomography(h, p), page[i]));
  });

  it('a inversa leva de volta', () => {
    const forward = solveHomography(photo, page);
    const back = solveHomography(page, photo);
    const p = { x: 400, y: 600 };
    close(applyHomography(back, applyHomography(forward, p)), p, 1e-4);
  });

  it('identidade quando origem e destino são iguais', () => {
    const h = solveHomography(page, page);
    close(applyHomography(h, { x: 123, y: 456 }), { x: 123, y: 456 });
  });

  it('recusa pontos degenerados', () => {
    const line: Quad = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(() => solveHomography(line, page)).toThrow('degenerados');
  });
});

describe('rectifiedSize', () => {
  it('usa o maior de cada par de lados', () => {
    const q: Quad = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 110, y: 200 },
      { x: -10, y: 200 },
    ];
    const { width, height } = rectifiedSize(q);
    expect(width).toBe(120);
    expect(height).toBeCloseTo(Math.hypot(10, 200));
  });
});

describe('convexHull + largestInscribedQuad', () => {
  it('acha os 4 cantos de um retângulo girado a partir de pontos internos', () => {
    const corners: Point[] = [
      { x: 30, y: 10 },
      { x: 190, y: 40 },
      { x: 170, y: 150 },
      { x: 10, y: 120 },
    ];
    const pts: Point[] = [...corners];
    for (let i = 0; i < 500; i++) {
      // pontos aleatórios dentro do quadrilátero (combinação convexa)
      const w = [Math.random(), Math.random(), Math.random(), Math.random()];
      const s = w.reduce((a, b) => a + b, 0);
      pts.push({
        x: corners.reduce((acc, c, k) => acc + (c.x * w[k]) / s, 0),
        y: corners.reduce((acc, c, k) => acc + (c.y * w[k]) / s, 0),
      });
    }
    const quad = largestInscribedQuad(convexHull(pts));
    expect(quad).toEqual(orderQuad(corners));
  });

  it('com menos de 4 pontos não há quadrilátero', () => {
    expect(largestInscribedQuad([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toBeNull();
  });
});

describe('estimateAspect (perspectiva de verdade)', () => {
  /** Fotografa um retângulo de largura w e altura h com uma câmera girada e afastada. */
  function photograph(w: number, h: number, tiltX: number, tiltY: number, f = 3000, W = 4000, H = 3000): Quad {
    const corners = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ];
    const [cx, sx] = [Math.cos(tiltX), Math.sin(tiltX)];
    const [cy, sy] = [Math.cos(tiltY), Math.sin(tiltY)];
    return corners.map(([x, y]) => {
      // gira em torno de X, depois de Y, e afasta da câmera
      const y1 = y * cx;
      const z1 = y * sx;
      const x2 = x * cy + z1 * sy;
      const z2 = -x * sy + z1 * cy + 2.2 * Math.max(w, h);
      return { x: W / 2 + (f * x2) / z2, y: H / 2 + (f * y1) / z2 };
    }) as Quad;
  }

  it.each([
    ['A4 em pé, câmera inclinada para frente', 210, 297, 0.6, 0],
    ['A4 inclinada nos dois eixos', 210, 297, 0.5, 0.35],
    ['cartão deitado, bem inclinado', 85.6, 54, 0.7, -0.3],
    ['folha reta, sem perspectiva', 210, 297, 0, 0],
  ])('%s', (_, w, h, tx, ty) => {
    const quad = photograph(w, h, tx, ty);
    const aspect = estimateAspect(orderQuad(quad), 4000, 3000);
    expect(Math.abs(aspect - w / h) / (w / h)).toBeLessThan(0.02);
  });

  it('mede a focal da própria foto quando a perspectiva é nos dois eixos (lente diferente da típica)', () => {
    const quad = orderQuad(photograph(210, 297, 0.55, 0.4, 2100));
    expect(estimateAspect(quad, 4000, 3000)).toBeCloseTo(210 / 297, 2);
  });

  it('o método ingênuo erraria feio no mesmo caso', () => {
    const quad = orderQuad(photograph(210, 297, 0.75, 0));
    const naive = rectifiedSize(quad);
    expect(Math.abs(naive.width / naive.height - 210 / 297) / (210 / 297)).toBeGreaterThan(0.1);
    const fixed = rectifiedSizeIn(quad, 4000, 3000);
    expect(fixed.width / fixed.height).toBeCloseTo(210 / 297, 1);
  });
});
