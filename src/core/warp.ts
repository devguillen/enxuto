import { fullQuad, solveHomography, type Quad } from './geometry';
import type { Raster } from './raster';

/**
 * Endireita a região `quad` da imagem para um retângulo de width × height.
 *
 * Para cada pixel de saída calcula de onde ele vem na foto (homografia
 * inversa) e interpola os 4 vizinhos (bilinear). Assim não sobram buracos,
 * o que aconteceria mapeando no sentido contrário.
 */
export function warpPerspective(src: Raster, quad: Quad, width: number, height: number): Raster {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const m = solveHomography(fullQuad(w, h), quad);
  const out = new Uint8ClampedArray(w * h * 4);
  const sd = src.data;
  const sw = src.width;
  const maxX = src.width - 1;
  const maxY = src.height - 1;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    // Termos que só dependem da linha: calculados uma vez por linha.
    const ax = m[1] * py + m[2];
    const ay = m[4] * py + m[5];
    const aw = m[7] * py + m[8];
    let o = y * w * 4;
    for (let x = 0; x < w; x++, o += 4) {
      const px = x + 0.5;
      const iw = 1 / (m[6] * px + aw);
      let sx = (m[0] * px + ax) * iw - 0.5;
      let sy = (m[3] * px + ay) * iw - 0.5;
      if (sx < 0) sx = 0;
      else if (sx > maxX) sx = maxX;
      if (sy < 0) sy = 0;
      else if (sy > maxY) sy = maxY;
      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 < maxX ? x0 + 1 : x0;
      const y1 = y0 < maxY ? y0 + 1 : y0;
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      for (let c = 0; c < 4; c++) {
        const top = sd[i00 + c] + (sd[i10 + c] - sd[i00 + c]) * fx;
        const bottom = sd[i01 + c] + (sd[i11 + c] - sd[i01 + c]) * fx;
        out[o + c] = top + (bottom - top) * fy;
      }
    }
  }
  return { width: w, height: h, data: out };
}
