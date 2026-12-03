import { estimateLegibility, fitToBudget, LEVELS, type Legibility } from '../core/budget';
import type { ColorMode } from '../core/filters';
import { rectifiedSizeIn } from '../core/geometry';
import { sizeForFormat } from '../core/paper';
import { PDF_OVERHEAD } from '../core/pdfOverhead';
import type { PlanItem } from './worker';
import type { Page, PageSpec, Progress, QuarterTurns, Result, Settings, SourceFile } from './types';

/**
 * Do conjunto de páginas ao arquivo final.
 *
 * 1. Se nada foi editado e o original já cabe, entrega sem recomprimir.
 * 2. Senão, procura o nível de qualidade mais alto que cabe no limite.
 *    Páginas que ficam menores sem recompressão (um PDF de texto, um JPEG
 *    já pequeno) continuam originais; só o que pesa é comprimido.
 * 3. Monta, confere o tamanho real e, se passar por bytes, desce um nível.
 */

/** Interface mínima do worker que o pipeline usa (facilita testar com um falso). */
export interface Engine {
  measure(pages: { spec: PageSpec; bilevel: boolean }[], level: number): Promise<number[]>;
  sourceSize(sourceId: string): Promise<number>;
  assemblePdf(
    plan: PlanItem[],
    layout: { page: 'a4' | 'fit'; perSheet: 1 | 2 },
    title: string,
  ): Promise<{ bytes: Uint8Array; previews: (Blob | null)[] }>;
  exportJpegs(
    pages: { spec: PageSpec; level: number }[],
    names: string[],
  ): Promise<{ files: { name: string; bytes: Uint8Array }[]; previews: Blob[] }>;
  zip(files: { name: string; bytes: Uint8Array }[]): Promise<Uint8Array>;
  preview(spec: PageSpec, maxSide: number): Promise<Blob>;
}

export class AbortedError extends Error {
  override name = 'AbortedError';
}

/**
 * Cor efetiva da página: a escolha da própria página, se houver; senão a geral.
 * Foto de documento endireitada ganha realce quando a escolha geral é "como
 * está" (uma foto de folha quase nunca deve sair com a sombra e o amarelado).
 */
export function colorOf(page: Page, settings: Settings): ColorMode {
  if (page.color) return page.color;
  if (settings.color === 'original' && page.autoCropped) return 'enhance';
  return settings.color;
}

export function cropSizeOf(page: Page): { width: number; height: number } | null {
  if (!page.crop) return null;
  const size = rectifiedSizeIn(page.crop, page.width, page.height);
  return page.physical ? sizeForFormat(size.width, size.height, page.physical) : size;
}

export function specOf(page: Page, settings: Settings): PageSpec {
  return {
    baseKey: `${page.sourceId}#${page.pageIndex}`,
    crop: page.crop,
    cropSize: cropSizeOf(page),
    turns: page.turns,
    color: colorOf(page, settings),
  };
}

/** A página pode ir para o PDF sem recompressão? */
export function losslessItem(page: Page, source: SourceFile, settings: Settings): PlanItem | null {
  if (page.crop || colorOf(page, settings) !== 'original') return null;
  if (source.kind === 'jpeg' && source.exifTurns !== null) {
    return { type: 'image', sourceId: source.id, turns: ((source.exifTurns + page.turns) % 4) as QuarterTurns };
  }
  if (source.kind === 'png') return { type: 'image', sourceId: source.id, turns: page.turns };
  if (source.kind === 'pdf' && source.copyable) {
    return { type: 'pdf-page', sourceId: source.id, pageIndex: page.pageIndex, turns: page.turns };
  }
  return null;
}

function sheetsFor(pages: number, settings: Settings): number {
  return settings.page === 'a4' && settings.perSheet === 2 ? Math.ceil(pages / 2) : pages;
}

function overhead(pages: number, settings: Settings): number {
  return PDF_OVERHEAD.base + PDF_OVERHEAD.perPage * sheetsFor(pages, settings);
}

function baseName(name: string): string {
  const clean = name.trim().replace(/\.(pdf|jpe?g|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
  return clean || 'documento';
}

export interface RunOptions {
  engine: Engine;
  sources: Map<string, SourceFile>;
  pages: Page[];
  settings: Settings;
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
}

export async function run(options: RunOptions): Promise<Result> {
  const started = performance.now();
  const { settings } = options;
  if (options.pages.length === 0) throw new Error('Adicione pelo menos uma página.');
  return settings.format === 'pdf' ? runPdf(options, started) : runJpeg(options, started);
}

function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new AbortedError('Cancelado');
}

async function runPdf({ engine, sources, pages, settings, signal, onProgress }: RunOptions, started: number): Promise<Result> {
  const layout = { page: settings.page, perSheet: settings.perSheet };
  const title = baseName(settings.fileName);
  const fileName = `${title}.pdf`;
  const limit = settings.limit;
  const specs = pages.map((p) => specOf(p, settings));
  const lossless = pages.map((p) => losslessItem(p, sources.get(p.sourceId) as SourceFile, settings));

  // 1. Tudo original? Tenta primeiro sem mexer em nada.
  onProgress?.({ stage: 'preparing', done: 0, total: 1 });
  if (lossless.every(Boolean)) {
    const out = await engine.assemblePdf(lossless as PlanItem[], layout, title);
    check(signal);
    if (out.bytes.length <= limit) {
      const original: Worst = { grade: 'otima', dpi: null, limitedBySource: false };
      return finish(out.bytes, await fillPreviews(out.previews), true, true, original, 1);
    }
  }

  // Quanto cada página ocupa sem recompressão (quando dá para não recomprimir).
  const losslessCost: (number | null)[] = [];
  for (const item of lossless) {
    if (!item) losslessCost.push(null);
    else if (item.type === 'image') losslessCost.push(await engine.sourceSize(item.sourceId));
    else {
      const single = await engine.assemblePdf([item], { page: 'a4', perSheet: 1 }, '');
      losslessCost.push(Math.max(0, single.bytes.length - PDF_OVERHEAD.base));
    }
    check(signal);
  }

  // 2. Busca o melhor nível que cabe.
  const bilevel = specs.map((s) => s.color === 'bw');
  const encodedSizes = new Map<number, number[]>();
  let attempt = 0;
  const measure = async (level: number) => {
    attempt++;
    onProgress?.({ stage: 'compressing', done: attempt, total: 2 + Math.ceil(Math.log2(LEVELS.length)) });
    const sizes = await engine.measure(
      specs.map((spec, i) => ({ spec, bilevel: bilevel[i] })),
      level,
    );
    check(signal);
    encodedSizes.set(level, sizes);
    return sizes.reduce((sum, size, i) => sum + Math.min(size, losslessCost[i] ?? Infinity), 0);
  };
  const budget = limit - overhead(pages.length, settings);
  let level = (await fitToBudget(LEVELS.length, budget, measure)).index;

  // 3. Monta e confere o tamanho de verdade.
  onProgress?.({ stage: 'assembling', done: 0, total: 1 });
  for (;;) {
    const sizes = encodedSizes.get(level) ?? (await measure(level), encodedSizes.get(level) as number[]);
    const plan: PlanItem[] = pages.map((page, i) => {
      const keep = lossless[i] && (losslessCost[i] ?? Infinity) <= sizes[i];
      return keep
        ? (lossless[i] as PlanItem)
        : { type: 'encoded', spec: specs[i], level, bilevel: bilevel[i], physical: page.physical };
    });
    const out = await engine.assemblePdf(plan, layout, title);
    check(signal);
    if (out.bytes.length <= limit || level === LEVELS.length - 1) {
      const worst = worstLegibility(pages, specs, plan, level, settings);
      const previews = await fillPreviews(out.previews);
      const untouched = plan.every((p) => p.type !== 'encoded');
      return finish(out.bytes, previews, out.bytes.length <= limit, untouched, worst, attempt);
    }
    level++;
  }

  async function fillPreviews(previews: (Blob | null)[]): Promise<Blob[]> {
    return Promise.all(previews.map((p, i) => p ?? engine.preview(specs[i], 1600)));
  }

  function finish(
    bytes: Uint8Array,
    previews: Blob[],
    fits: boolean,
    isLossless: boolean,
    worst: Worst,
    attempts: number,
  ): Result {
    return {
      bytes,
      size: bytes.length,
      fits,
      lossless: isLossless,
      mime: 'application/pdf',
      fileName,
      legibility: worst.grade,
      dpi: worst.dpi,
      limitedBySource: worst.limitedBySource,
      previews,
      elapsedMs: performance.now() - started,
      attempts,
    };
  }
}

interface Worst {
  grade: Legibility;
  dpi: number | null;
  limitedBySource: boolean;
}

function worstLegibility(pages: Page[], specs: PageSpec[], plan: PlanItem[], level: number, settings: Settings): Worst {
  const order: Legibility[] = ['otima', 'boa', 'razoavel', 'baixa'];
  let worst: Worst = { grade: 'otima', dpi: null, limitedBySource: false };
  pages.forEach((page, i) => {
    if (plan[i].type !== 'encoded') return;
    const { maxSide, quality } = LEVELS[level];
    const native = Math.max(specs[i].cropSize?.width ?? page.width, specs[i].cropSize?.height ?? page.height);
    const px = Math.min(maxSide, native);
    const limitedBySource = native <= maxSide && quality >= 0.7;
    const mm = page.physical
      ? Math.max(page.physical.widthMm, page.physical.heightMm)
      : settings.page === 'a4'
        ? 297
        : null;
    const est = estimateLegibility(px, mm, quality, specs[i].color === 'bw');
    const worse = order.indexOf(est.grade) > order.indexOf(worst.grade);
    const sameButLowerDpi = est.grade === worst.grade && (est.dpi ?? Infinity) < (worst.dpi ?? Infinity);
    if (worse || sameButLowerDpi) worst = { ...est, limitedBySource };
  });
  return worst;
}

async function runJpeg({ engine, sources, pages, settings, signal, onProgress }: RunOptions, started: number): Promise<Result> {
  const title = baseName(settings.fileName);
  const specs = pages.map((p) => specOf(p, settings));
  const levels: number[] = [];
  let fits = true;
  let attempts = 0;
  const order: Legibility[] = ['otima', 'boa', 'razoavel', 'baixa'];
  let worst: Worst = { grade: 'otima', dpi: null, limitedBySource: false };

  // Cada imagem precisa caber sozinha no limite (é assim que os sites pedem fotos).
  const originals: (Uint8Array | null)[] = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress?.({ stage: 'compressing', done: i, total: pages.length });
    const page = pages[i];
    const source = sources.get(page.sourceId) as SourceFile;
    const untouched =
      source.kind === 'jpeg' && source.exifTurns === 0 && page.turns === 0 && !page.crop && specs[i].color === 'original';
    if (untouched && source.bytes.length <= settings.limit) {
      originals.push(source.bytes);
      levels.push(0);
      continue;
    }
    originals.push(null);
    const r = await fitToBudget(LEVELS.length, settings.limit, async (level) => {
      attempts++;
      const [size] = await engine.measure([{ spec: specs[i], bilevel: false }], level);
      check(signal);
      return size;
    });
    fits &&= r.fits;
    levels.push(r.index);
    const native = Math.max(specs[i].cropSize?.width ?? page.width, specs[i].cropSize?.height ?? page.height);
    const mm = page.physical ? Math.max(page.physical.widthMm, page.physical.heightMm) : null;
    const { maxSide, quality } = LEVELS[r.index];
    const est = estimateLegibility(Math.min(maxSide, native), mm, quality, false);
    if (order.indexOf(est.grade) > order.indexOf(worst.grade)) {
      worst = { ...est, limitedBySource: native <= maxSide && quality >= 0.7 };
    }
  }

  onProgress?.({ stage: 'assembling', done: 0, total: 1 });
  const names = pages.map((_, i) => (pages.length === 1 ? `${title}.jpg` : `${title}-${i + 1}.jpg`));
  const exported = await engine.exportJpegs(
    specs.map((spec, i) => ({ spec, level: levels[i] })),
    names,
  );
  check(signal);
  const files = exported.files.map((f, i) => ({ name: f.name, bytes: originals[i] ?? f.bytes }));
  const previews = exported.previews.map((p, i) => {
    const original = originals[i];
    return original ? new Blob([original as BlobPart], { type: 'image/jpeg' }) : p;
  });
  const single = files.length === 1;
  const bytes = single ? files[0].bytes : await engine.zip(files);
  const largest = Math.max(...files.map((f) => f.bytes.length));
  return {
    bytes,
    size: single ? bytes.length : largest,
    fits: fits && largest <= settings.limit,
    lossless: originals.every(Boolean),
    mime: single ? 'image/jpeg' : 'application/zip',
    fileName: single ? names[0] : `${title}.zip`,
    legibility: worst.grade,
    dpi: worst.dpi,
    limitedBySource: worst.limitedBySource,
    previews,
    elapsedMs: performance.now() - started,
    attempts,
  };
}
