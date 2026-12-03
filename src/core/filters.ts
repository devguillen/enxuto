import { luminance, type Raster } from './raster';

/**
 * Filtros de "scanner".
 *
 * - original: a foto como está.
 * - enhance: tira a sombra e o amarelado da luz (o papel fica branco por igual)
 *   e dá contraste ao texto, preservando as cores.
 * - gray: o mesmo, em tons de cinza.
 * - bw: preto e branco puro, com limiar adaptativo. É o que deixa o texto mais
 *   nítido e o arquivo menor, porque cada pixel cabe em 1 bit.
 */
export type ColorMode = 'original' | 'enhance' | 'gray' | 'bw';

export interface Filtered {
  raster: Raster;
  /** Só tons de cinza (os três canais iguais). */
  gray: boolean;
  /** Só preto (0) e branco (255): pode ser gravado com 1 bit por pixel. */
  bilevel: boolean;
}

export function applyColorMode(src: Raster, mode: ColorMode): Filtered {
  switch (mode) {
    case 'original':
      return { raster: src, gray: false, bilevel: false };
    case 'enhance':
      return { raster: enhance(src), gray: false, bilevel: false };
    case 'gray':
      return { raster: toGrayRaster(luminance(enhance(src)), src.width, src.height), gray: true, bilevel: false };
    case 'bw':
      return { raster: binarize(enhance(src)), gray: true, bilevel: true };
  }
}

/* ------------------------------------------------------------------ */
/* Correção de iluminação                                              */
/* ------------------------------------------------------------------ */

/**
 * Estima a cor do papel em cada região (uma grade grossa), suaviza essa
 * estimativa e divide a foto por ela. Uma sombra num canto, ou a luz amarela
 * da sala, deixam de existir: o papel vira 255 em todo lugar.
 */
export function enhance(src: Raster): Raster {
  const { width: w, height: h, data } = src;
  const cell = Math.max(8, Math.ceil(Math.max(w, h) / 40));
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);

  // Para cada célula e canal: valor alto robusto (percentil ~90 via amostragem).
  const grid = new Float32Array(gw * gh * 3);
  const samples: number[][] = [[], [], []];
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      samples[0].length = samples[1].length = samples[2].length = 0;
      const y1 = Math.min(h, (gy + 1) * cell);
      const x1 = Math.min(w, (gx + 1) * cell);
      const step = Math.max(1, Math.floor(cell / 8));
      for (let y = gy * cell; y < y1; y += step) {
        for (let x = gx * cell; x < x1; x += step) {
          const i = (y * w + x) * 4;
          samples[0].push(data[i]);
          samples[1].push(data[i + 1]);
          samples[2].push(data[i + 2]);
        }
      }
      for (let c = 0; c < 3; c++) {
        const s = samples[c].sort((a, b) => a - b);
        grid[(gy * gw + gx) * 3 + c] = s[Math.floor((s.length - 1) * 0.9)] ?? 255;
      }
    }
  }

  // Células cobertas por texto ou foto ficam escuras: herdam o papel dos vizinhos.
  // Só elas: as demais mantêm o próprio valor, para a sombra gradual ser seguida de perto.
  const filled = fillDarkCells(fillDarkCells(grid, gw, gh), gw, gh);
  const smooth = blurGrid(filled, gw, gh);

  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    const gyf = Math.min(gh - 1, Math.max(0, (y + 0.5) / cell - 0.5));
    const gy0 = Math.floor(gyf);
    const gy1 = Math.min(gh - 1, gy0 + 1);
    const ty = gyf - gy0;
    for (let x = 0; x < w; x++) {
      const gxf = Math.min(gw - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const gx0 = Math.floor(gxf);
      const gx1 = Math.min(gw - 1, gx0 + 1);
      const tx = gxf - gx0;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = smooth[(gy0 * gw + gx0) * 3 + c];
        const b = smooth[(gy0 * gw + gx1) * 3 + c];
        const d = smooth[(gy1 * gw + gx0) * 3 + c];
        const e = smooth[(gy1 * gw + gx1) * 3 + c];
        const paper = (a + (b - a) * tx) * (1 - ty) + (d + (e - d) * tx) * ty;
        // Ganho limitado: não estoura fotos escuras de verdade.
        const gain = Math.min(3.5, 255 / Math.max(paper, 24));
        out[i + c] = data[i + c] * gain;
      }
      out[i + 3] = data[i + 3];
    }
  }
  return stretchContrast({ width: w, height: h, data: out });
}

function fillDarkCells(grid: Float32Array, gw: number, gh: number): Float32Array {
  const out = new Float32Array(grid);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      for (let c = 0; c < 3; c++) {
        let max = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            max = Math.max(max, grid[(ny * gw + nx) * 3 + c]);
          }
        }
        const k = (y * gw + x) * 3 + c;
        if (grid[k] < max * 0.85) out[k] = max;
      }
    }
  }
  return out;
}

function blurGrid(grid: Float32Array, gw: number, gh: number): Float32Array {
  const out = new Float32Array(grid.length);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            sum += grid[(ny * gw + nx) * 3 + c];
            n++;
          }
        }
        out[(y * gw + x) * 3 + c] = sum / n;
      }
    }
  }
  return out;
}

/** Leva o 1% mais escuro para o preto, mantendo o branco. Escurece a tinta da caneta. */
function stretchContrast(src: Raster): Raster {
  const lum = luminance(src);
  const hist = new Uint32Array(256);
  for (const v of lum) hist[v]++;
  const black = percentileOf(hist, lum.length, 0.01);
  if (black <= 0 || black > 160) return src;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = ((v - black) / (255 - black)) * 255;
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
  return src;
}

export function percentileOf(hist: Uint32Array, total: number, p: number): number {
  const target = total * p;
  let acc = 0;
  for (let v = 0; v < hist.length; v++) {
    acc += hist[v];
    if (acc >= target) return v;
  }
  return hist.length - 1;
}

/* ------------------------------------------------------------------ */
/* Cinza e preto e branco                                              */
/* ------------------------------------------------------------------ */

export function toGrayRaster(lum: Uint8ClampedArray, width: number, height: number): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let j = 0, i = 0; j < lum.length; j++, i += 4) {
    data[i] = data[i + 1] = data[i + 2] = lum[j];
    data[i + 3] = 255;
  }
  return { width, height, data };
}

/**
 * Limiar adaptativo de Bradley–Roth: um pixel é tinta se for 15% mais escuro
 * que a média da vizinhança. Funciona com sombra e luz desigual, onde um
 * limiar único apagaria metade da página. A média de qualquer janela sai em
 * O(1) com a imagem integral.
 */
export function binarize(src: Raster, sensitivity = 0.15): Raster {
  const { width: w, height: h } = src;
  const lum = luminance(src);
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += lum[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const half = Math.max(7, Math.round(Math.max(w, h) / 32));
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const sum =
        integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      const area = (x1 - x0) * (y1 - y0);
      out[y * w + x] = lum[y * w + x] * area < sum * (1 - sensitivity) ? 0 : 255;
    }
  }
  return toGrayRaster(out, w, h);
}

/**
 * Empacota uma imagem preto e branco em 1 bit por pixel, linhas completadas
 * até o byte, bit mais significativo primeiro: o formato de imagem de 1 bit
 * do PDF (DeviceGray, 0 = preto, 1 = branco).
 */
export function packBits(src: Raster): Uint8Array {
  const rowBytes = Math.ceil(src.width / 8);
  const out = new Uint8Array(rowBytes * src.height);
  const d = src.data;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if (d[(y * src.width + x) * 4] >= 128) out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}
