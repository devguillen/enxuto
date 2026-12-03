import { describe, expect, it } from 'vitest';
import { formatBytes, parseSize } from './bytes';

describe('formatBytes', () => {
  it.each([
    [0, '0 bytes'],
    [1, '1 byte'],
    [999, '999 bytes'],
    [1000, '1 KB'],
    [9_440, '9,4 KB'],
    [512_000, '512 KB'],
    [999_700, '1 MB'],
    [1_840_000, '1,84 MB'],
    [2_000_000, '2 MB'],
    [1_500_000, '1,5 MB'],
    [12_345_678, '12,3 MB'],
  ])('%i → %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});

describe('parseSize', () => {
  it.each([
    ['2 MB', 2_000_000],
    ['1,5mb', 1_500_000],
    ['500 kb', 500_000],
    ['500k', 500_000],
    ['2m', 2_000_000],
    ['200', 200_000],
    ['2', 2_000_000],
    ['300 bytes', 300],
  ])('"%s" → %i bytes', (text, bytes) => {
    expect(parseSize(text)).toBe(bytes);
  });

  it.each(['', 'abc', '0', '-1 MB', '2 GB'])('"%s" não é tamanho', (text) => {
    expect(parseSize(text)).toBeNull();
  });
});
