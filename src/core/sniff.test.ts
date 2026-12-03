import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { jpegOrientation, orientationToQuarterTurns, sniff } from './sniff';

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

/** JPEG mínimo com um bloco EXIF de orientação. */
function jpegWithOrientation(orientation: number, littleEndian: boolean): Uint8Array {
  const raw = jpeg.encode({ width: 4, height: 2, data: Buffer.alloc(4 * 2 * 4, 255) }, 90).data;
  const u16 = (v: number) => (littleEndian ? [v & 0xff, v >> 8] : [v >> 8, v & 0xff]);
  const u32 = (v: number) => (littleEndian ? [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24] : [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
  const tiff = [
    ...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]),
    ...u16(42),
    ...u32(8),
    ...u16(1), // uma entrada
    ...u16(0x0112),
    ...u16(3),
    ...u32(1),
    ...u16(orientation),
    0,
    0,
    ...u32(0),
  ];
  const payload = [...'Exif'].map((c) => c.charCodeAt(0)).concat([0, 0], tiff);
  const app1 = [0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload];
  return new Uint8Array([0xff, 0xd8, ...app1, ...raw.subarray(2)]);
}

describe('sniff', () => {
  it.each([
    [bytes([0xff, 0xd8, 0xff, 0xe0]), 'jpeg'],
    [bytes([0x89], 'PNG', [0x0d, 0x0a]), 'png'],
    [bytes('RIFF', [0, 0, 0, 0], 'WEBP'), 'webp'],
    [bytes([0, 0, 0, 0x18], 'ftypheic'), 'heic'],
    [bytes('%PDF-1.7'), 'pdf'],
    [bytes([0xef, 0xbb, 0xbf], '%PDF-1.4'), 'pdf'],
    [bytes('olá mundo'), 'unknown'],
  ] as const)('%#: %s', (data, kind) => {
    expect(sniff(data)).toBe(kind);
  });
});

describe('jpegOrientation', () => {
  it.each([1, 3, 6, 8])('lê a orientação %i (little e big endian)', (o) => {
    expect(jpegOrientation(jpegWithOrientation(o, true))).toBe(o);
    expect(jpegOrientation(jpegWithOrientation(o, false))).toBe(o);
  });

  it('sem EXIF é 1, e lixo não quebra', () => {
    const plain = jpeg.encode({ width: 2, height: 2, data: Buffer.alloc(16, 0) }, 80).data;
    expect(jpegOrientation(new Uint8Array(plain))).toBe(1);
    expect(jpegOrientation(bytes([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]))).toBe(1);
    expect(jpegOrientation(new Uint8Array(0))).toBe(1);
  });
});

describe('orientationToQuarterTurns', () => {
  it('giros simples viram quartos de volta; espelhados pedem redesenho', () => {
    expect([1, 6, 3, 8].map(orientationToQuarterTurns)).toEqual([0, 1, 2, 3]);
    expect([2, 4, 5, 7].map(orientationToQuarterTurns)).toEqual([null, null, null, null]);
  });
});
