/**
 * Imagem crua em RGBA, compatível com ImageData. Usada no worker e nos testes
 * (no Node não existe canvas, então tudo aqui é JavaScript puro).
 */
export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export function createRaster(width: number, height: number, fill = 255): Raster {
  const data = new Uint8ClampedArray(width * height * 4).fill(fill);
  return { width, height, data };
}

/** Luminância (Rec. 601), um byte por pixel. */
export function luminance(src: Raster): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.width * src.height);
  const d = src.data;
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  }
  return out;
}

/** Gira em múltiplos de 90° no sentido horário. */
export function rotateRaster(src: Raster, quarterTurns: number): Raster {
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 0) return src;
  const { width: w, height: h, data } = src;
  const ow = turns % 2 === 0 ? w : h;
  const oh = turns % 2 === 0 ? h : w;
  const out = new Uint8ClampedArray(ow * oh * 4);
  const u32in = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const u32out = new Uint32Array(out.buffer, 0, ow * oh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nx: number;
      let ny: number;
      if (turns === 1) {
        nx = h - 1 - y;
        ny = x;
      } else if (turns === 2) {
        nx = w - 1 - x;
        ny = h - 1 - y;
      } else {
        nx = y;
        ny = w - 1 - x;
      }
      u32out[ny * ow + nx] = u32in[y * w + x];
    }
  }
  return { width: ow, height: oh, data: out };
}

/**
 * Reduz por média de área (box filter). Sem serrilhado, ao contrário de pegar
 * um pixel a cada N. Só reduz: se o alvo for maior, devolve a original.
 */
export function downscale(src: Raster, maxSide: number): Raster {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  if (scale >= 1) return src;
  const ow = Math.max(1, Math.round(src.width * scale));
  const oh = Math.max(1, Math.round(src.height * scale));
  const out = new Uint8ClampedArray(ow * oh * 4);
  const fx = src.width / ow;
  const fy = src.height / oh;
  const d = src.data;
  for (let oy = 0; oy < oh; oy++) {
    const y0 = Math.floor(oy * fy);
    const y1 = Math.max(y0 + 1, Math.floor((oy + 1) * fy));
    for (let ox = 0; ox < ow; ox++) {
      const x0 = Math.floor(ox * fx);
      const x1 = Math.max(x0 + 1, Math.floor((ox + 1) * fx));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let y = y0; y < y1; y++) {
        let i = (y * src.width + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          r += d[i];
          g += d[i + 1];
          b += d[i + 2];
          a += d[i + 3];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (oy * ow + ox) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = a / n;
    }
  }
  return { width: ow, height: oh, data: out };
}
