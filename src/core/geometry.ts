/**
 * Geometria do "scanner": quadriláteros, homografia e o maior quadrilátero
 * dentro de um contorno. Tudo puro, sem DOM, para rodar no worker e nos testes.
 */

export interface Point {
  x: number;
  y: number;
}

/** Cantos na ordem: superior esquerdo, superior direito, inferior direito, inferior esquerdo. */
export type Quad = [Point, Point, Point, Point];

/** Matriz 3×3 em ordem de linhas, com h[8] = 1. */
export type Homography = [number, number, number, number, number, number, number, number, number];

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Área de um polígono simples (fórmula do laço), sempre positiva. */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function isConvex(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const c = cross(quad[i], quad[(i + 1) % 4], quad[(i + 2) % 4]);
    if (Math.abs(c) < 1e-9) return false;
    const s = Math.sign(c);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Coloca quatro pontos quaisquer na ordem TL, TR, BR, BL (sentido horário na tela). */
export function orderQuad(points: readonly Point[]): Quad {
  if (points.length !== 4) throw new Error('Um quadrilátero precisa de 4 pontos.');
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const byAngle = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );
  // Começa pelo canto com menor x + y (o superior esquerdo).
  let start = 0;
  for (let i = 1; i < 4; i++) {
    if (byAngle[i].x + byAngle[i].y < byAngle[start].x + byAngle[start].y) start = i;
  }
  return [0, 1, 2, 3].map((k) => byAngle[(start + k) % 4]) as Quad;
}

/** Resolve A·x = b por eliminação de Gauss com pivoteamento parcial. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) throw new Error('Pontos degenerados: não há transformação.');
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Homografia que leva cada ponto de `from` ao ponto correspondente de `to`. */
export function solveHomography(from: Quad, to: Quad): Homography {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinear(a, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(h: Homography, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

/**
 * Largura e altura do documento endireitado. Usa o maior de cada par de
 * lados opostos: o lado mais longe da câmera aparece encurtado na foto.
 */
export function rectifiedSize(quad: Quad): { width: number; height: number } {
  const [tl, tr, br, bl] = quad;
  return {
    width: Math.max(distance(tl, tr), distance(bl, br)),
    height: Math.max(distance(tl, bl), distance(tr, br)),
  };
}

/** Envoltória convexa (cadeia monótona de Andrew), sentido anti-horário. */
export function convexHull(points: readonly Point[]): Point[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts;
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Remove vértices quase colineares até sobrarem no máximo `max` (para a busca exaustiva ser rápida). */
export function reducePolygon(polygon: readonly Point[], max: number): Point[] {
  const poly = [...polygon];
  while (poly.length > max) {
    let weakest = 0;
    let weakestArea = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const area = Math.abs(cross(poly[(i - 1 + poly.length) % poly.length], poly[i], poly[(i + 1) % poly.length]));
      if (area < weakestArea) {
        weakestArea = area;
        weakest = i;
      }
    }
    poly.splice(weakest, 1);
  }
  return poly;
}

/**
 * Maior quadrilátero com vértices num polígono convexo. Busca exaustiva:
 * com até 32 vértices são ~36 mil combinações, nada para um computador.
 */
export function largestInscribedQuad(hull: readonly Point[]): Quad | null {
  const poly = reducePolygon(hull, 32);
  const n = poly.length;
  if (n < 4) return null;
  let best: Point[] | null = null;
  let bestArea = -1;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++) {
          const q = [poly[a], poly[b], poly[c], poly[d]];
          const area = polygonArea(q);
          if (area > bestArea) {
            bestArea = area;
            best = q;
          }
        }
  return best ? orderQuad(best) : null;
}

export function scaleQuad(quad: Quad, sx: number, sy = sx): Quad {
  return quad.map((p) => ({ x: p.x * sx, y: p.y * sy })) as Quad;
}

export function fullQuad(width: number, height: number): Quad {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}
