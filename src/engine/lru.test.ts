import { describe, expect, it } from 'vitest';
import { Lru } from './lru';

describe('Lru', () => {
  it('descarta o usado há mais tempo e avisa', () => {
    const evicted: string[] = [];
    const cache = new Lru<string, string>(2, (v) => evicted.push(v));
    cache.set('a', 'A');
    cache.set('b', 'B');
    cache.get('a'); // "a" passa a ser o mais recente
    cache.set('c', 'C');
    expect(evicted).toEqual(['B']);
    expect(cache.get('a')).toBe('A');
    expect(cache.get('b')).toBeUndefined();
  });

  it('remove por filtro', () => {
    const cache = new Lru<string, number>(10);
    cache.set('x:1', 1);
    cache.set('x:2', 2);
    cache.set('y:1', 3);
    cache.deleteWhere((k) => k.startsWith('x:'));
    expect(cache.size).toBe(1);
  });
});
