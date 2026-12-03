import {
  convexHull,
  isConvex,
  largestInscribedQuad,
  polygonArea,
  scaleQuad,
  type Point,
  type Quad,
} from './geometry';
import { downscale, luminance, type Raster } from './raster';

/**
 * Acha a folha numa foto: papel claro sobre uma mesa mais escura (ou o
 * contrário). Trabalha numa miniatura de 256 px, então leva poucos
 * milissegundos mesmo para uma foto de 12 megapixels.
 *
 * 1. Miniatura em cinza, suavizada.
 * 2. Limiar de Otsu separa "claro" de "escuro".
 * 3. Abertura morfológica corta pontes finas (um fio, a sombra da mão).
 * 4. Maior região conectada que não seja o próprio fundo.
 * 5. Envoltória convexa e o maior quadrilátero dentro dela.
 * 6. Confiança = quanto da área do quadrilátero a região preenche.
 */

export interface Detection {
  quad: Quad;
  /** 0 a 1. Acima de ~0,9 dá para endireitar sozinho sem perguntar. */
  confidence: number;
}

const WORK_SIZE = 256;

export function detectDocument(src: Raster): Detection | null {
  const coarse = detectCoarse(src);
  if (!coarse) return null;
  // Refina na resolução de entrada: a miniatura só serve para achar a região.
  const refined = refineQuad(luminance(src), src.width, src.height, coarse.quad);
  if (!refined) return coarse;
  // A borda achada é o meio da transição papel→mesa: recua um fio para não pegar a mesa.
  return { quad: insetQuad(refined, Math.max(1, Math.max(src.width, src.height) * 0.0015)), confidence: coarse.confidence };
}

function detectCoarse(src: Raster): Detection | null {
  const small = downscale(src, WORK_SIZE);
  const { width: w, height: h } = small;
  if (w < 16 || h < 16) return null;
  const gray = boxBlur(luminance(small), w, h, 2);
  const threshold = otsu(gray);

  let best: Detection | null = null;
  for (const brightPaper of [true, false]) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = (gray[i] > threshold) === brightPaper ? 1 : 0;
    const opened = dilate(erode(mask, w, h, 2), w, h, 2);
    const candidate = bestRegionQuad(opened, w, h);
    if (candidate && (!best || candidate.confidence > best.confidence)) best = candidate;
  }
  if (!best) return null;
  return { quad: scaleQuad(insetQuad(best.quad, 1.2), src.width / w, src.height / h), confidence: best.confidence };
}

/**
 * Puxa cada canto um pouco para dentro. A borda da folha na foto é uma faixa
 * borrada; sem isso, sobra um fio da mesa na beirada do documento.
 */
export function insetQuad(quad: Quad, amount: number): Quad {
  const cx = quad.reduce((s, p) => s + p.x, 0) / 4;
  const cy = quad.reduce((s, p) => s + p.y, 0) / 4;
  return quad.map((p) => {
    const d = Math.hypot(cx - p.x, cy - p.y) || 1;
    return { x: p.x + ((cx - p.x) / d) * amount, y: p.y + ((cy - p.y) / d) * amount };
  }) as Quad;
}

function bestRegionQuad(mask: Uint8Array, w: number, h: number): Detection | null {
  const labels = new Int32Array(w * h).fill(-1);
  const stack: number[] = [];
  let bestScore = 0;
  let best: Detection | null = null;

  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start] !== -1) continue;
    // Varre a região, guardando o x mínimo e máximo de cada linha (contorno barato).
    const rowMin = new Int32Array(h).fill(w);
    const rowMax = new Int32Array(h).fill(-1);
    let area = 0;
    let touchesLeft = false;
    let touchesRight = false;
    let touchesTop = false;
    let touchesBottom = false;
    labels[start] = start;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop() as number;
      const x = p % w;
      const y = (p - x) / w;
      area++;
      if (x < rowMin[y]) rowMin[y] = x;
      if (x > rowMax[y]) rowMax[y] = x;
      if (x === 0) touchesLeft = true;
      if (x === w - 1) touchesRight = true;
      if (y === 0) touchesTop = true;
      if (y === h - 1) touchesBottom = true;
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (y > 0) visit(p - w);
      if (y < h - 1) visit(p + w);
    }
    // A região que encosta nos quatro lados é o fundo, não a folha.
    if (touchesLeft && touchesRight && touchesTop && touchesBottom) continue;
    if (area < w * h * 0.08) continue;

    const outline: Point[] = [];
    for (let y = 0; y < h; y++) {
      if (rowMax[y] < 0) continue;
      outline.push({ x: rowMin[y], y }, { x: rowMax[y] + 1, y }, { x: rowMin[y], y: y + 1 }, { x: rowMax[y] + 1, y: y + 1 });
    }
    const quad = largestInscribedQuad(convexHull(outline));
    if (!quad || !isConvex(quad)) continue;
    const quadArea = polygonArea(quad);
    const fill = Math.min(1, area / quadArea);
    const coverage = quadArea / (w * h);
    if (coverage > 0.97) continue; // a "folha" é a foto inteira: nada a recortar
    const score = fill * Math.sqrt(coverage);
    if (score > bestScore) {
      bestScore = score;
      best = { quad, confidence: fill };
    }
  }
  return best;

  function visit(q: number) {
    if (mask[q] && labels[q] === -1) {
      labels[q] = 1;
      stack.push(q);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Refinamento sub-pixel das bordas                                     */
/* ------------------------------------------------------------------ */

/**
 * Ajusta cada lado do quadrilátero à borda real da folha.
 *
 * Ao longo de cada lado, em ~48 pontos, procura na direção perpendicular onde
 * a imagem muda mais de brilho (a borda), com precisão de fração de pixel.
 * Depois passa uma reta por esses pontos (mínimos quadrados totais, descartando
 * os que fogem da reta, como um dedo segurando a folha) e os cantos viram as
 * interseções das retas. A proporção da folha depende desses cantos.
 */
export function refineQuad(gray: Uint8ClampedArray, w: number, h: number, quad: Quad): Quad | null {
  const reach = Math.max(4, Math.round(Math.max(w, h) * 0.012));
  const sample = (x: number, y: number) => {
    const cx = Math.min(w - 1.001, Math.max(0, x));
    const cy = Math.min(h - 1.001, Math.max(0, y));
    const x0 = cx | 0;
    const y0 = cy | 0;
    const fx = cx - x0;
    const fy = cy - y0;
    const i = y0 * w + x0;
    const top = gray[i] + (gray[i + 1] - gray[i]) * fx;
    const bottom = gray[i + w] + (gray[i + w + 1] - gray[i + w]) * fx;
    return top + (bottom - top) * fy;
  };

  const lines: Line[] = [];
  for (let side = 0; side < 4; side++) {
    const a = quad[side];
    const b = quad[(side + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 8) return null;
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    const nx = -dy;
    const ny = dx;
    const points: { x: number; y: number; weight: number }[] = [];
    const steps = 48;
    for (let k = 0; k <= steps; k++) {
      const t = 0.08 + (0.84 * k) / steps; // longe dos cantos, onde dois lados se misturam
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      let best = 0;
      let bestS = 0;
      const grad: number[] = [];
      for (let s = -reach; s <= reach; s++) {
        const g = Math.abs(
          sample(px + nx * (s + 1), py + ny * (s + 1)) - sample(px + nx * (s - 1), py + ny * (s - 1)),
        );
        grad.push(g);
        if (g > best) {
          best = g;
          bestS = s;
        }
      }
      if (best < 12) continue; // sem borda nítida aqui
      // Pico da parábola pelos três vizinhos: posição sub-pixel da borda.
      const i = bestS + reach;
      const g0 = grad[i - 1] ?? best;
      const g2 = grad[i + 1] ?? best;
      const denom = g0 - 2 * best + g2;
      const offset = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (g0 - g2)) / denom)) : 0;
      const s = bestS + offset;
      points.push({ x: px + nx * s, y: py + ny * s, weight: best });
    }
    if (points.length < 10) return null;
    const line = robustLine(points);
    if (!line) return null;
    lines.push(line);
  }

  const corners: Point[] = [];
  for (let i = 0; i < 4; i++) {
    const p = intersect(lines[(i + 3) % 4], lines[i]);
    if (!p) return null;
    // Um canto que andou demais é sinal de borda errada: fica com o original.
    if (Math.hypot(p.x - quad[i].x, p.y - quad[i].y) > reach * 2.5) return null;
    corners.push(p);
  }
  const refined = corners as Quad;
  return isConvex(refined) ? refined : null;
}

interface Line {
  /** Ponto da reta e direção unitária. */
  px: number;
  py: number;
  dx: number;
  dy: number;
}

function fitLine(points: { x: number; y: number; weight: number }[]): Line | null {
  let sw = 0;
  let mx = 0;
  let my = 0;
  for (const p of points) {
    sw += p.weight;
    mx += p.x * p.weight;
    my += p.y * p.weight;
  }
  if (sw === 0) return null;
  mx /= sw;
  my /= sw;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    const x = p.x - mx;
    const y = p.y - my;
    sxx += p.weight * x * x;
    syy += p.weight * y * y;
    sxy += p.weight * x * y;
  }
  // Direção principal (autovetor da maior variância).
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { px: mx, py: my, dx: Math.cos(angle), dy: Math.sin(angle) };
}

function robustLine(points: { x: number; y: number; weight: number }[]): Line | null {
  let line = fitLine(points);
  for (let round = 0; round < 2 && line; round++) {
    const l: Line = line;
    const dist = (p: Point) => Math.abs((p.x - l.px) * -l.dy + (p.y - l.py) * l.dx);
    const sorted = points.map(dist).sort((x, y) => x - y);
    const cutoff = Math.max(1.5, sorted[Math.floor(sorted.length * 0.7)] * 2.5);
    const inliers = points.filter((p) => dist(p) <= cutoff);
    if (inliers.length < 8) break;
    line = fitLine(inliers);
  }
  return line;
}

function intersect(a: Line, b: Line): Point | null {
  const det = a.dx * b.dy - a.dy * b.dx;
  if (Math.abs(det) < 1e-6) return null;
  const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / det;
  return { x: a.px + a.dx * t, y: a.py + a.dy * t };
}

/** Limiar de Otsu: o corte que melhor separa o histograma em dois grupos. */
export function otsu(gray: Uint8ClampedArray): number {
  const hist = new Float64Array(256);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sumAll = 0;
  for (let v = 0; v < 256; v++) sumAll += v * hist[v];
  let sumBack = 0;
  let weightBack = 0;
  let bestVar = -1;
  let best = 127;
  for (let t = 0; t < 256; t++) {
    weightBack += hist[t];
    if (weightBack === 0) continue;
    const weightFore = total - weightBack;
    if (weightFore === 0) break;
    sumBack += t * hist[t];
    const meanBack = sumBack / weightBack;
    const meanFore = (sumAll - sumBack) / weightFore;
    const between = weightBack * weightFore * (meanBack - meanFore) ** 2;
    if (between > bestVar) {
      bestVar = between;
      best = t;
    }
  }
  return best;
}

function boxBlur(src: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  const tmp = new Float32Array(w * h);
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx < 0 || xx >= w) continue;
        sum += src[y * w + xx];
        n++;
      }
      tmp[y * w + x] = sum / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= h) continue;
        sum += tmp[yy * w + x];
        n++;
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

function morph(mask: Uint8Array, w: number, h: number, r: number, keep: (count: number, total: number) => boolean) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let count = 0;
      let total = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          count += mask[yy * w + xx];
          total++;
        }
      }
      out[y * w + x] = keep(count, total) ? 1 : 0;
    }
  }
  return out;
}

const erode = (m: Uint8Array, w: number, h: number, r: number) => morph(m, w, h, r, (c, t) => c === t);
const dilate = (m: Uint8Array, w: number, h: number, r: number) => morph(m, w, h, r, (c) => c > 0);
