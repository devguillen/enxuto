import { describe, expect, it } from 'vitest';
import { applyColorMode, binarize, enhance, packBits } from './filters';
import { createRaster, luminance, type Raster } from './raster';

/** Folha com texto (traços escuros) sob uma luz que escurece da esquerda para a direita e puxa para o amarelo. */
function shadowedPage(w = 240, h = 320): Raster {
  const r = createRaster(w, h, 255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const light = 1 - 0.55 * (x / w); // sombra forte à direita
      const isInk = y % 20 < 3 && x % 40 < 30; // "linhas de texto"
      const base = isInk ? 30 : 235;
      const i = (y * w + x) * 4;
      r.data[i] = base * light;
      r.data[i + 1] = base * light * 0.95;
      r.data[i + 2] = base * light * 0.75; // luz amarelada
      r.data[i + 3] = 255;
    }
  }
  return r;
}

const at = (r: Raster, x: number, y: number) => [...r.data.slice((y * r.width + x) * 4, (y * r.width + x) * 4 + 3)];

describe('enhance', () => {
  it('deixa o papel branco por igual, mesmo com sombra e luz amarela', () => {
    const out = enhance(shadowedPage());
    const left = at(out, 20, 10);
    const right = at(out, 220, 10);
    for (const c of [...left, ...right]) expect(c).toBeGreaterThan(235);
  });

  it('mantém o texto escuro dos dois lados', () => {
    const out = enhance(shadowedPage());
    expect(Math.max(...at(out, 10, 1))).toBeLessThan(80);
    expect(Math.max(...at(out, 210, 1))).toBeLessThan(80);
  });
});

describe('binarize', () => {
  it('separa tinta de papel mesmo onde a sombra é forte', () => {
    const out = binarize(enhance(shadowedPage()));
    expect(at(out, 10, 1)[0]).toBe(0);
    expect(at(out, 210, 1)[0]).toBe(0);
    expect(at(out, 10, 10)[0]).toBe(255);
    expect(at(out, 210, 10)[0]).toBe(255);
    const values = new Set(luminance(out));
    expect([...values].every((v) => v === 0 || v === 255)).toBe(true);
  });
});

describe('applyColorMode', () => {
  const page = shadowedPage(80, 80);
  it('original não mexe em nada', () => {
    expect(applyColorMode(page, 'original').raster).toBe(page);
  });
  it('cinza tem os três canais iguais', () => {
    const { raster, gray } = applyColorMode(page, 'gray');
    expect(gray).toBe(true);
    const [r, g, b] = at(raster, 40, 40);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });
  it('preto e branco avisa que dá para gravar em 1 bit', () => {
    expect(applyColorMode(page, 'bw')).toMatchObject({ gray: true, bilevel: true });
  });
});

describe('packBits', () => {
  it('1 bit por pixel, linhas completadas até o byte, branco = 1', () => {
    const r = createRaster(10, 2, 0); // tudo preto
    r.data.set([255, 255, 255, 255], 0); // (0,0) branco
    r.data.set([255, 255, 255, 255], (1 * 10 + 9) * 4); // (9,1) branco
    expect([...packBits(r)]).toEqual([0b10000000, 0b00000000, 0b00000000, 0b01000000]);
  });
});
