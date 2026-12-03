import { describe, expect, it } from 'vitest';
import { estimateLegibility, fitToBudget, LEVELS } from './budget';

describe('LEVELS', () => {
  it('vai do melhor para o pior: resolução e qualidade nunca sobem', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].maxSide).toBeLessThanOrEqual(LEVELS[i - 1].maxSide);
      expect(LEVELS[i].quality).toBeLessThanOrEqual(LEVELS[i - 1].quality);
      expect(LEVELS[i].maxSide < LEVELS[i - 1].maxSide || LEVELS[i].quality < LEVELS[i - 1].quality).toBe(true);
    }
  });

  it('chega a 150 dpi numa A4 antes de baixar a qualidade de verdade', () => {
    const first150 = LEVELS.findIndex((l) => l.maxSide <= 1754);
    expect(LEVELS[first150].quality).toBeGreaterThanOrEqual(0.68);
  });
});

describe('fitToBudget', () => {
  // Tamanho cai de forma monótona: nível i custa 1000 − 20·i.
  const sizes = Array.from({ length: 40 }, (_, i) => 1000 - 20 * i);

  it('acha o primeiro nível que cabe (a melhor qualidade possível)', async () => {
    const r = await fitToBudget(sizes.length, 700, async (i) => sizes[i]);
    expect(r).toMatchObject({ index: 15, size: 700, fits: true });
  });

  it('não comprime à toa: se o melhor nível cabe, para na primeira tentativa', async () => {
    const r = await fitToBudget(sizes.length, 5000, async (i) => sizes[i]);
    expect(r).toEqual({ index: 0, size: 1000, fits: true, attempts: 1 });
  });

  it('avisa quando nem o pior nível cabe', async () => {
    const r = await fitToBudget(sizes.length, 10, async (i) => sizes[i]);
    expect(r).toMatchObject({ index: 39, fits: false });
  });

  it('usa busca binária: poucas compressões mesmo com muitos níveis', async () => {
    let calls = 0;
    const r = await fitToBudget(sizes.length, 333, async (i) => {
      calls++;
      return sizes[i];
    });
    expect(sizes[r.index]).toBeLessThanOrEqual(333);
    expect(sizes[r.index - 1]).toBeGreaterThan(333);
    expect(calls).toBeLessThanOrEqual(2 + Math.ceil(Math.log2(sizes.length)));
    expect(r.attempts).toBe(calls);
  });
});

describe('estimateLegibility', () => {
  it('A4 a 200 dpi é ótima, a 150 é boa, a 100 é razoável', () => {
    expect(estimateLegibility(2339, 297, 0.8, false)).toEqual({ grade: 'otima', dpi: 200 });
    expect(estimateLegibility(1754, 297, 0.8, false).grade).toBe('boa');
    expect(estimateLegibility(1170, 297, 0.8, false).grade).toBe('razoavel');
    expect(estimateLegibility(700, 297, 0.8, false).grade).toBe('baixa');
  });

  it('JPEG muito comprimido perde um grau; preto e branco de 1 bit não', () => {
    expect(estimateLegibility(1754, 297, 0.35, false).grade).toBe('razoavel');
    expect(estimateLegibility(1754, 297, 0.35, true).grade).toBe('boa');
  });

  it('sem tamanho físico, usa a resolução', () => {
    expect(estimateLegibility(2400, null, 0.8, false)).toEqual({ grade: 'otima', dpi: null });
  });
});
