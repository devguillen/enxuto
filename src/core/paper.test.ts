import { describe, expect, it } from 'vitest';
import { fitInside, sizeForFormat, snapToKnownFormat } from './paper';

describe('snapToKnownFormat', () => {
  it('reconhece uma folha A4 em pé e deitada', () => {
    expect(snapToKnownFormat(2100, 2970)).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(snapToKnownFormat(2970, 2100)).toMatchObject({ widthMm: 297, heightMm: 210 });
  });

  it('reconhece um cartão (CNH, RG novo) mesmo com a proporção um pouco torta', () => {
    expect(snapToKnownFormat(1000, 640)).toMatchObject({ label: 'Cartão (RG, CNH)', widthMm: 85.6 });
  });

  it('não força formato em proporções que não são nem A4 nem cartão', () => {
    expect(snapToKnownFormat(1000, 1000)).toBeNull();
    expect(snapToKnownFormat(1600, 900)).toBeNull();
  });
});

describe('sizeForFormat', () => {
  it('acerta a proporção mantendo a área', () => {
    const { width, height } = sizeForFormat(1000, 1430, { widthMm: 210, heightMm: 297, label: '' });
    expect(width / height).toBeCloseTo(210 / 297, 2);
    expect(Math.abs(width * height - 1000 * 1430) / (1000 * 1430)).toBeLessThan(0.002);
  });
});

describe('fitInside', () => {
  it('encaixa e centraliza sem distorcer', () => {
    expect(fitInside(200, 100, { x: 0, y: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 25, width: 100, height: 50 });
  });
});
