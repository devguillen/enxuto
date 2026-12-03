import * as Comlink from 'comlink';
import { zipSync, zlibSync } from 'fflate';
import { LEVELS } from '../core/budget';
import { detectDocument, type Detection } from '../core/detect';
import { binarize, enhance, packBits, toGrayRaster } from '../core/filters';
import { PDFDocument } from 'pdf-lib';
import { buildPdf, type Layout, type OutputItem, type PageContent, type QuarterTurns } from '../core/pdf';
import type { Physical } from '../core/paper';
import { luminance, rotateRaster, type Raster } from '../core/raster';
import { warpPerspective } from '../core/warp';
import { Lru } from './lru';
import type { PageSpec } from './types';

/**
 * Todo o trabalho pesado acontece aqui, fora da thread da interface:
 * decodificar fotos, endireitar, filtrar, comprimir e montar o PDF.
 * A tela continua respondendo enquanto uma foto de 12 MP é processada.
 */

/** Lado maior da imagem de base: uma A4 a 300 dpi. */
export const MAX_BASE = 3508;

type PdfPageProvider = (sourceId: string, pageIndex: number, maxSide: number) => Promise<ImageBitmap>;

interface StoredSource {
  kind: 'image' | 'pdf';
  bytes: Uint8Array;
  mime: string;
  /** Dimensões do arquivo como está gravado (antes do EXIF), para embutir sem recomprimir. */
  rawWidth?: number;
  rawHeight?: number;
}

export type Encoded =
  | { kind: 'jpeg'; bytes: Uint8Array; width: number; height: number; size: number }
  | { kind: 'bilevel'; bits: Uint8Array; deflated: Uint8Array; width: number; height: number; size: number };

export type PlanItem =
  | { type: 'encoded'; spec: PageSpec; level: number; bilevel: boolean; physical: Physical | null }
  | { type: 'image'; sourceId: string; turns: QuarterTurns }
  | { type: 'pdf-page'; sourceId: string; pageIndex: number; turns: QuarterTurns };

const sources = new Map<string, StoredSource>();
let pdfProvider: PdfPageProvider | null = null;

const bases = new Lru<string, ImageBitmap>(4, (b) => b.close());
const masters = new Lru<string, OffscreenCanvas>(6);
const encoded = new Lru<string, Encoded>(400);

const specKey = (spec: PageSpec) => JSON.stringify(spec);
const encodedKey = (spec: PageSpec, level: number, bilevel: boolean) => `${specKey(spec)}|${level}|${bilevel ? 'b' : 'j'}`;

/* ------------------------------------------------------------------ */
/* Imagens de base                                                     */
/* ------------------------------------------------------------------ */

async function decodeCapped(blob: Blob, maxSide: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(full.width, full.height));
  if (scale >= 1) return full;
  const resized = await createImageBitmap(full, {
    resizeWidth: Math.round(full.width * scale),
    resizeHeight: Math.round(full.height * scale),
    resizeQuality: 'high',
  });
  full.close();
  return resized;
}

async function getBase(baseKey: string): Promise<ImageBitmap> {
  const hit = bases.get(baseKey);
  if (hit) return hit;
  const [sourceId, index] = baseKey.split('#');
  const source = sources.get(sourceId);
  if (!source) throw new Error('Arquivo não encontrado.');
  let bitmap: ImageBitmap;
  if (source.kind === 'image') {
    bitmap = await decodeCapped(new Blob([source.bytes as BlobPart], { type: source.mime }), MAX_BASE);
  } else {
    if (!pdfProvider) throw new Error('Leitor de PDF indisponível.');
    bitmap = await pdfProvider(sourceId, Number(index), MAX_BASE);
  }
  bases.set(baseKey, bitmap);
  return bitmap;
}

function fitSize(source: { width: number; height: number }, maxSide: number): [number, number] {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  return [Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale))];
}

function canvasOf(width: number, height: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: false }) as OffscreenCanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

function toRaster(source: CanvasImageSource & { width: number; height: number }): Raster {
  const [, ctx] = canvasOf(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, source.width, source.height);
  return { width: img.width, height: img.height, data: img.data };
}

function fromRaster(raster: Raster): OffscreenCanvas {
  const [canvas, ctx] = canvasOf(raster.width, raster.height);
  ctx.putImageData(new ImageData(raster.data as ImageDataArray, raster.width, raster.height), 0, 0);
  return canvas;
}

/** Desenha girando com o próprio canvas (rápido, sem passar pixel a pixel). */
function rotatedCanvas(source: CanvasImageSource & { width: number; height: number }, turns: number): OffscreenCanvas {
  const swap = turns % 2 === 1;
  const [canvas, ctx] = canvasOf(swap ? source.height : source.width, swap ? source.width : source.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Página processada (recorte, giro, cores)                            */
/* ------------------------------------------------------------------ */

async function getMaster(spec: PageSpec): Promise<OffscreenCanvas> {
  const key = specKey(spec);
  const hit = masters.get(key);
  if (hit) return hit;
  const base = await getBase(spec.baseKey);
  let canvas: OffscreenCanvas;
  if (!spec.crop && spec.color === 'original') {
    canvas = rotatedCanvas(base, spec.turns);
  } else {
    let raster = toRaster(base);
    if (spec.crop && spec.cropSize) raster = warpPerspective(raster, spec.crop, spec.cropSize.width, spec.cropSize.height);
    raster = rotateRaster(raster, spec.turns);
    if (spec.color === 'enhance') raster = enhance(raster);
    else if (spec.color === 'gray' || spec.color === 'bw') {
      // Preto e branco guarda o cinza realçado; o limiar é aplicado já na resolução final,
      // para as letras saírem nítidas em qualquer tamanho.
      raster = toGrayRaster(luminance(enhance(raster)), raster.width, raster.height);
    }
    canvas = fromRaster(raster);
  }
  masters.set(key, canvas);
  return canvas;
}

type Drawable = CanvasImageSource & { width: number; height: number };

function scaledCanvas(master: OffscreenCanvas, maxSide: number): OffscreenCanvas;
function scaledCanvas(master: Drawable, maxSide: number): OffscreenCanvas | Drawable;
function scaledCanvas(master: Drawable, maxSide: number): OffscreenCanvas | Drawable {
  const scale = Math.min(1, maxSide / Math.max(master.width, master.height));
  if (scale >= 1) return master;
  const [canvas, ctx] = canvasOf(Math.max(1, Math.round(master.width * scale)), Math.max(1, Math.round(master.height * scale)));
  ctx.drawImage(master, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function encode(spec: PageSpec, level: number, bilevel: boolean): Promise<Encoded> {
  const key = encodedKey(spec, level, bilevel);
  const hit = encoded.get(key);
  if (hit) return hit;
  const master = await getMaster(spec);
  const { maxSide, quality } = LEVELS[level];
  let canvas = scaledCanvas(master, maxSide);
  let result: Encoded;
  if (spec.color === 'bw') {
    const bw = binarize(toRaster(canvas));
    if (bilevel) {
      const bits = packBits(bw);
      const deflated = zlibSync(bits, { level: 9 });
      result = { kind: 'bilevel', bits, deflated, width: bw.width, height: bw.height, size: deflated.length };
      encoded.set(key, result);
      return result;
    }
    canvas = fromRaster(bw);
  }
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  result = { kind: 'jpeg', bytes, width: canvas.width, height: canvas.height, size: bytes.length };
  encoded.set(key, result);
  return result;
}

function toContent(e: Encoded): PageContent {
  return e.kind === 'jpeg'
    ? { kind: 'jpeg', bytes: e.bytes, width: e.width, height: e.height }
    : { kind: 'bilevel', bits: e.bits, deflated: e.deflated, width: e.width, height: e.height };
}

async function previewOf(e: Encoded): Promise<Blob> {
  if (e.kind === 'jpeg') return new Blob([e.bytes as BlobPart], { type: 'image/jpeg' });
  const raster: Raster = { width: e.width, height: e.height, data: new Uint8ClampedArray(e.width * e.height * 4) };
  const rowBytes = Math.ceil(e.width / 8);
  for (let y = 0; y < e.height; y++) {
    for (let x = 0; x < e.width; x++) {
      const white = e.bits[y * rowBytes + (x >> 3)] & (0x80 >> (x & 7));
      const i = (y * e.width + x) * 4;
      raster.data[i] = raster.data[i + 1] = raster.data[i + 2] = white ? 255 : 0;
      raster.data[i + 3] = 255;
    }
  }
  return fromRaster(raster).convertToBlob({ type: 'image/png' });
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

const api = {
  setPdfProvider(provider: PdfPageProvider) {
    pdfProvider = provider;
  },

  async addImage(sourceId: string, bytes: Uint8Array, mime: string): Promise<{ width: number; height: number }> {
    const blob = new Blob([bytes as BlobPart], { type: mime });
    const raw = await createImageBitmap(blob, { imageOrientation: 'none' }).catch(() => null);
    sources.set(sourceId, { kind: 'image', bytes, mime, rawWidth: raw?.width, rawHeight: raw?.height });
    raw?.close();
    const base = await getBase(`${sourceId}#0`);
    return { width: base.width, height: base.height };
  },

  /** Guarda o PDF e diz se as páginas podem ser copiadas sem perda (não pode se tiver senha). */
  async addPdf(sourceId: string, bytes: Uint8Array): Promise<{ copyable: boolean }> {
    sources.set(sourceId, { kind: 'pdf', bytes, mime: 'application/pdf' });
    try {
      await PDFDocument.load(bytes, { updateMetadata: false });
      return { copyable: true };
    } catch {
      return { copyable: false };
    }
  },

  forget(sourceId: string) {
    sources.delete(sourceId);
    bases.deleteWhere((k) => k.startsWith(`${sourceId}#`));
    masters.deleteWhere((k) => k.includes(`"${sourceId}#`));
    encoded.deleteWhere((k) => k.includes(`"${sourceId}#`));
  },

  async detect(baseKey: string): Promise<Detection | null> {
    const base = await getBase(baseKey);
    // A detecção trabalha numa miniatura de 256 px; reduzir antes economiza memória.
    const small = scaledCanvas(base, 768);
    const found = detectDocument(toRaster(small));
    if (!found) return null;
    const k = base.width / small.width;
    return { confidence: found.confidence, quad: found.quad.map((p) => ({ x: p.x * k, y: p.y * k })) as Detection['quad'] };
  },

  /** A imagem de base (de pé), reduzida, para o editor de recorte. */
  async baseImage(baseKey: string, maxSide: number): Promise<Blob> {
    const base = await getBase(baseKey);
    const [canvas, ctx] = canvasOf(...fitSize(base, maxSide));
    ctx.drawImage(base, 0, 0, canvas.width, canvas.height);
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  },

  /** Miniatura da página já processada. */
  async preview(spec: PageSpec, maxSide: number): Promise<Blob> {
    const master = await getMaster(spec);
    let canvas = scaledCanvas(master, maxSide);
    if (spec.color === 'bw') canvas = fromRaster(binarize(toRaster(canvas)));
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  },

  /** Tamanho de cada página comprimida num nível. Fica em cache para a montagem final. */
  async measure(
    pages: { spec: PageSpec; bilevel: boolean }[],
    level: number,
    onPage?: (done: number) => void,
  ): Promise<number[]> {
    const sizes: number[] = [];
    for (const page of pages) {
      sizes.push((await encode(page.spec, level, page.bilevel)).size);
      onPage?.(sizes.length);
    }
    return sizes;
  },

  /** Tamanho que uma imagem de origem ocupa no PDF sem recompressão. */
  sourceSize(sourceId: string): number {
    return sources.get(sourceId)?.bytes.length ?? 0;
  },

  /** Monta o PDF. As prévias vêm só das páginas recomprimidas; as outras são iguais à miniatura. */
  async assemblePdf(
    plan: PlanItem[],
    layout: Layout,
    title: string,
  ): Promise<{ bytes: Uint8Array; previews: (Blob | null)[] }> {
    const items: OutputItem[] = [];
    const previews: (Blob | null)[] = [];
    for (const item of plan) {
      if (item.type === 'encoded') {
        const e = await encode(item.spec, item.level, item.bilevel);
        items.push({ content: toContent(e), physical: item.physical });
        previews.push(await previewOf(e));
      } else if (item.type === 'image') {
        const s = sources.get(item.sourceId) as StoredSource;
        const kind = s.mime === 'image/png' ? 'png' : 'jpeg';
        items.push({
          content: { kind, bytes: s.bytes, width: s.rawWidth ?? 1, height: s.rawHeight ?? 1, turns: item.turns },
        });
        previews.push(null);
      } else {
        const s = sources.get(item.sourceId) as StoredSource;
        items.push({ content: { kind: 'pdf', source: s.bytes, pageIndex: item.pageIndex, turns: item.turns } });
        previews.push(null);
      }
    }
    const bytes = await buildPdf(items, layout, { title });
    return Comlink.transfer({ bytes, previews }, [bytes.buffer]);
  },

  /** JPEGs finais: um arquivo, ou um .zip quando há várias páginas. */
  async exportJpegs(
    pages: { spec: PageSpec; level: number }[],
    names: string[],
  ): Promise<{ files: { name: string; bytes: Uint8Array }[]; previews: Blob[] }> {
    const files: { name: string; bytes: Uint8Array }[] = [];
    const previews: Blob[] = [];
    for (let i = 0; i < pages.length; i++) {
      const e = await encode(pages[i].spec, pages[i].level, false);
      if (e.kind !== 'jpeg') throw new Error('JPEG esperado.');
      files.push({ name: names[i], bytes: e.bytes });
      previews.push(await previewOf(e));
    }
    return { files, previews };
  },

  zip(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
    const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const f of files) entries[f.name] = [f.bytes, { level: 0 }]; // JPEG já é comprimido
    const bytes = zipSync(entries);
    return Comlink.transfer(bytes, [bytes.buffer]);
  },
};

export type EngineApi = typeof api;

Comlink.expose(api);
