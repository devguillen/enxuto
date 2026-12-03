import { describe, expect, it } from 'vitest';
import { LEVELS } from '../core/budget';
import { PDF_OVERHEAD } from '../core/pdf';
import { colorOf, losslessItem, run, type Engine } from './pipeline';
import type { Page, PageSpec, Settings, SourceFile } from './types';
import type { PlanItem } from './worker';

const settings = (over: Partial<Settings> = {}): Settings => ({
  limit: 2_000_000,
  format: 'pdf',
  color: 'original',
  page: 'a4',
  perSheet: 1,
  fileName: 'rg frente e verso',
  ...over,
});

const source = (id: string, kind: SourceFile['kind'], size: number, over: Partial<SourceFile> = {}): SourceFile => ({
  id,
  name: `${id}.${kind}`,
  kind,
  bytes: new Uint8Array(size),
  pageCount: 1,
  exifTurns: 0,
  copyable: true,
  ...over,
});

const page = (sourceId: string, over: Partial<Page> = {}): Page => ({
  id: `p-${sourceId}`,
  sourceId,
  pageIndex: 0,
  width: 3000,
  height: 4000,
  turns: 0,
  crop: null,
  autoCropped: false,
  physical: null,
  color: null,
  ...over,
});

/**
 * Worker falso: cada página comprimida custa `perPage(level)` bytes, e o PDF
 * montado tem exatamente a soma do conteúdo mais uma estrutura de `structure` bytes.
 */
function fakeEngine(sources: SourceFile[], perPage: (level: number) => number, structure = 1500) {
  const calls = { measure: [] as number[], assemble: 0 };
  const sizeOfItem = (item: PlanItem): number => {
    if (item.type === 'encoded') return perPage(item.level);
    const s = sources.find((x) => x.id === item.sourceId) as SourceFile;
    return item.type === 'image' ? s.bytes.length : 30_000;
  };
  const engine: Engine = {
    async measure(pages, level) {
      calls.measure.push(level);
      return pages.map(() => perPage(level));
    },
    async sourceSize(id) {
      return (sources.find((s) => s.id === id) as SourceFile).bytes.length;
    },
    async assemblePdf(plan) {
      calls.assemble++;
      const total = plan.reduce((sum, item) => sum + sizeOfItem(item), structure);
      return { bytes: new Uint8Array(total), previews: plan.map(() => new Blob(['x'])) };
    },
    async exportJpegs(pages: { spec: PageSpec; level: number }[], names: string[]) {
      return {
        files: pages.map((p, i) => ({ name: names[i], bytes: new Uint8Array(perPage(p.level)) })),
        previews: pages.map(() => new Blob(['x'])),
      };
    },
    async zip(files) {
      return new Uint8Array(files.reduce((s, f) => s + f.bytes.length, 0));
    },
    async preview() {
      return new Blob(['p']);
    },
  };
  return { engine, calls };
}

const decreasing = (level: number) => Math.round(3_000_000 / (1 + level * 0.6));

describe('run (PDF)', () => {
  it('se as fotos originais já cabem, entrega sem recomprimir nada', async () => {
    const sources = [source('a', 'jpeg', 400_000), source('b', 'jpeg', 500_000)];
    const { engine, calls } = fakeEngine(sources, decreasing);
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('a'), page('b')],
      settings: settings(),
    });
    expect(r).toMatchObject({ fits: true, lossless: true, fileName: 'rg frente e verso.pdf', mime: 'application/pdf' });
    expect(calls.measure).toEqual([]);
  });

  it('se não cabem, acha o nível mais alto que cabe no limite', async () => {
    const sources = [source('a', 'jpeg', 4_000_000), source('b', 'jpeg', 4_000_000)];
    const { engine } = fakeEngine(sources, decreasing);
    const limit = 1_000_000;
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('a'), page('b')],
      settings: settings({ limit }),
    });
    expect(r.fits).toBe(true);
    expect(r.size).toBeLessThanOrEqual(limit);
    expect(r.lossless).toBe(false);
    // O nível escolhido é o primeiro que cabe: o anterior estouraria.
    const level = LEVELS.findIndex((_, i) => 2 * decreasing(i) + PDF_OVERHEAD.base + 2 * PDF_OVERHEAD.perPage <= limit);
    expect(r.size).toBe(2 * decreasing(level) + 1500);
  });

  it('se a montagem real passar do limite por alguns bytes, desce um nível', async () => {
    const sources = [source('a', 'jpeg', 4_000_000)];
    // Estrutura bem maior que a estimada: a primeira montagem estoura.
    const { engine, calls } = fakeEngine(sources, decreasing, PDF_OVERHEAD.base + PDF_OVERHEAD.perPage + 60_000);
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('a')],
      settings: settings({ limit: 900_000 }),
    });
    expect(r.fits).toBe(true);
    expect(r.size).toBeLessThanOrEqual(900_000);
    expect(calls.assemble).toBeGreaterThanOrEqual(3); // original + 1ª tentativa + nível de baixo
  });

  it('avisa quando nem a menor qualidade cabe', async () => {
    const sources = [source('a', 'jpeg', 4_000_000)];
    const { engine } = fakeEngine(sources, () => 500_000);
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('a')],
      settings: settings({ limit: 100_000 }),
    });
    expect(r.fits).toBe(false);
  });

  it('página de PDF leve continua original enquanto a foto pesada é comprimida', async () => {
    const sources = [source('doc', 'pdf', 200_000), source('foto', 'jpeg', 6_000_000)];
    const { engine } = fakeEngine(sources, decreasing);
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('doc'), page('foto')],
      settings: settings({ limit: 1_500_000 }),
    });
    expect(r.fits).toBe(true);
    expect(r.lossless).toBe(false);
  });
});

describe('run (JPG)', () => {
  it('foto que já cabe e não foi editada sai idêntica', async () => {
    const original = source('a', 'jpeg', 150_000);
    const { engine } = fakeEngine([original], decreasing);
    const r = await run({
      engine,
      sources: new Map([[original.id, original]]),
      pages: [page('a')],
      settings: settings({ format: 'jpg', limit: 200_000 }),
    });
    expect(r.bytes).toBe(original.bytes);
    expect(r).toMatchObject({ lossless: true, mime: 'image/jpeg', fileName: 'rg frente e verso.jpg' });
  });

  it('várias fotos viram um .zip e cada uma respeita o limite sozinha', async () => {
    const sources = [source('a', 'jpeg', 5_000_000), source('b', 'jpeg', 5_000_000)];
    const { engine } = fakeEngine(sources, decreasing);
    const r = await run({
      engine,
      sources: new Map(sources.map((s) => [s.id, s])),
      pages: [page('a'), page('b')],
      settings: settings({ format: 'jpg', limit: 300_000 }),
    });
    expect(r.mime).toBe('application/zip');
    expect(r.fileName).toBe('rg frente e verso.zip');
    expect(r.size).toBeLessThanOrEqual(300_000);
    expect(r.fits).toBe(true);
  });
});

describe('colorOf', () => {
  it('a escolha da página vence; senão vale a geral', () => {
    expect(colorOf(page('a', { color: 'gray' }), settings({ color: 'bw' }))).toBe('gray');
    expect(colorOf(page('a'), settings({ color: 'bw' }))).toBe('bw');
  });

  it('foto endireitada automaticamente ganha realce quando a escolha geral é "como está"', () => {
    expect(colorOf(page('a', { autoCropped: true }), settings({ color: 'original' }))).toBe('enhance');
    expect(colorOf(page('a', { autoCropped: true }), settings({ color: 'bw' }))).toBe('bw');
    expect(colorOf(page('a', { autoCropped: true, color: 'original' }), settings())).toBe('original');
  });
});

describe('losslessItem', () => {
  it('soma o giro do EXIF ao giro pedido', () => {
    const s = source('a', 'jpeg', 10, { exifTurns: 1 });
    expect(losslessItem(page('a', { turns: 2 }), s, settings())).toEqual({ type: 'image', sourceId: 'a', turns: 3 });
  });

  it('recorte, filtro, EXIF espelhado ou PDF com senha impedem a cópia sem perda', () => {
    const jpg = source('a', 'jpeg', 10);
    const quad = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ] as Page['crop'];
    expect(losslessItem(page('a', { crop: quad }), jpg, settings())).toBeNull();
    expect(losslessItem(page('a'), jpg, settings({ color: 'bw' }))).toBeNull();
    expect(losslessItem(page('a'), source('a', 'jpeg', 10, { exifTurns: null }), settings())).toBeNull();
    expect(losslessItem(page('a'), source('a', 'pdf', 10, { copyable: false }), settings())).toBeNull();
    expect(losslessItem(page('a'), source('a', 'webp', 10), settings())).toBeNull();
  });
});
