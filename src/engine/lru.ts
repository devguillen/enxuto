/** Cache que guarda só os N usados mais recentemente. Fotos de 12 MP ocupam ~50 MB cada na memória. */
export class Lru<K, V> {
  private map = new Map<K, V>();

  constructor(
    private readonly max: number,
    private readonly onEvict?: (value: V) => void,
  ) {}

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) {
      const [oldestKey, oldest] = this.map.entries().next().value as [K, V];
      this.map.delete(oldestKey);
      this.onEvict?.(oldest);
    }
  }

  deleteWhere(test: (key: K) => boolean): void {
    for (const [key, value] of [...this.map]) {
      if (test(key)) {
        this.map.delete(key);
        this.onEvict?.(value);
      }
    }
  }

  get size(): number {
    return this.map.size;
  }
}
