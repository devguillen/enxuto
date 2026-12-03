import {
  concatTransformationMatrix,
  degrees,
  drawObject,
  PDFDocument,
  PDFPage,
  PDFRawStream,
  popGraphicsState,
  pushGraphicsState,
  type PDFRef,
} from 'pdf-lib';
import { zlibSync } from 'fflate';
import { fitInside, MM_TO_PT, type Physical, type Rect } from './paper';

/**
 * Monta o PDF final.
 *
 * - JPEG entra como está (DCTDecode): o tamanho no PDF é o tamanho do JPEG.
 * - Preto e branco entra como imagem de 1 bit compactada (FlateDecode): uma
 *   página de texto a 200 dpi fica com algumas dezenas de KB e letras nítidas.
 * - Página de PDF de origem é copiada sem recomprimir quando possível.
 * - Giros são feitos na hora de desenhar, sem tocar nos pixels.
 */

export type QuarterTurns = 0 | 1 | 2 | 3;

export type PageContent =
  | { kind: 'jpeg'; bytes: Uint8Array; width: number; height: number; turns?: QuarterTurns }
  | { kind: 'png'; bytes: Uint8Array; width: number; height: number; turns?: QuarterTurns }
  | { kind: 'bilevel'; bits: Uint8Array; width: number; height: number; deflated?: Uint8Array }
  | { kind: 'pdf'; source: Uint8Array; pageIndex: number; turns?: QuarterTurns };

export interface OutputItem {
  content: PageContent;
  /** Tamanho real (A4, cartão). Sem ele, o conteúdo ocupa o espaço disponível. */
  physical?: Physical | null;
}

export interface Layout {
  /** "a4": folhas A4. "fit": cada página do tamanho do próprio conteúdo. */
  page: 'a4' | 'fit';
  /** Duas imagens por folha (frente e verso do RG numa página só). */
  perSheet: 1 | 2;
}

export const A4_PT = { width: 595.28, height: 841.89 };
const MARGIN = 28.35; // 1 cm
const FIT_DPI = 150;

export interface BuildOptions {
  title?: string;
}

export async function buildPdf(items: OutputItem[], layout: Layout, options: BuildOptions = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(options.title ?? 'Documento');
  doc.setProducer('Enxuto');
  doc.setCreator('Enxuto');

  const sources = new Map<Uint8Array, PDFDocument>();
  const loadSource = async (bytes: Uint8Array) => {
    let src = sources.get(bytes);
    if (!src) {
      src = await PDFDocument.load(bytes, { ignoreEncryption: false });
      sources.set(bytes, src);
    }
    return src;
  };

  const perSheet = layout.page === 'a4' ? layout.perSheet : 1;
  for (let i = 0; i < items.length; i += perSheet) {
    const sheet = items.slice(i, i + perSheet);

    // Uma página de PDF sozinha na folha: copia inteira, sem perda.
    const only = sheet[0].content;
    if (sheet.length === 1 && only.kind === 'pdf') {
      const src = await loadSource(only.source);
      const [copied] = await doc.copyPages(src, [only.pageIndex]);
      const turns = only.turns ?? 0;
      if (turns) copied.setRotation(degrees((copied.getRotation().angle + turns * 90) % 360));
      doc.addPage(copied);
      continue;
    }

    const size = layout.page === 'a4' ? A4_PT : naturalSize(sheet[0]);
    const page = doc.addPage([size.width, size.height]);
    const slots = slotsFor(size, sheet.length, layout.page === 'fit' || isFullPage(sheet[0]));
    for (let k = 0; k < sheet.length; k++) {
      await drawItem(doc, page, sheet[k], slots[k], loadSource);
    }
  }

  return doc.save({ useObjectStreams: true });
}

function isFullPage(item: OutputItem): boolean {
  const p = item.physical;
  return !!p && Math.max(p.widthMm, p.heightMm) >= 290;
}

function slotsFor(size: { width: number; height: number }, count: number, edgeToEdge: boolean): Rect[] {
  const m = edgeToEdge ? 0 : MARGIN;
  if (count === 1) return [{ x: m, y: m, width: size.width - 2 * m, height: size.height - 2 * m }];
  const half = (size.height - 3 * MARGIN) / 2;
  return [
    { x: MARGIN, y: MARGIN * 2 + half, width: size.width - 2 * MARGIN, height: half }, // de cima
    { x: MARGIN, y: MARGIN, width: size.width - 2 * MARGIN, height: half }, // de baixo
  ];
}

/** Tamanho em pontos do conteúdo como aparece (depois de girado). */
function displayedPixels(content: PageContent): { width: number; height: number } | null {
  if (content.kind === 'pdf') return null;
  const turns = 'turns' in content ? (content.turns ?? 0) : 0;
  return turns % 2 === 1 ? { width: content.height, height: content.width } : { width: content.width, height: content.height };
}

function naturalSize(item: OutputItem): { width: number; height: number } {
  if (item.physical) return { width: item.physical.widthMm * MM_TO_PT, height: item.physical.heightMm * MM_TO_PT };
  const px = displayedPixels(item.content);
  if (!px) return A4_PT;
  return { width: (px.width * 72) / FIT_DPI, height: (px.height * 72) / FIT_DPI };
}

async function drawItem(
  doc: PDFDocument,
  page: PDFPage,
  item: OutputItem,
  slot: Rect,
  loadSource: (bytes: Uint8Array) => Promise<PDFDocument>,
) {
  const { content } = item;

  if (content.kind === 'pdf') {
    const src = await loadSource(content.source);
    const srcPage = src.getPage(content.pageIndex);
    if (!srcPage.node.Contents()) return; // página sem conteúdo nenhum: fica em branco, como no original
    const [embedded] = await doc.embedPages([srcPage]);
    const turns = (((srcPage.getRotation().angle / 90) | 0) + (content.turns ?? 0)) % 4;
    const w = turns % 2 ? embedded.height : embedded.width;
    const h = turns % 2 ? embedded.width : embedded.height;
    const rect = fitInside(w, h, slot);
    const origin = rotatedOrigin(rect, turns);
    page.drawPage(embedded, {
      x: origin.x,
      y: origin.y,
      width: turns % 2 ? rect.height : rect.width,
      height: turns % 2 ? rect.width : rect.height,
      rotate: degrees(-turns * 90),
    });
    return;
  }

  const px = displayedPixels(content) as { width: number; height: number };
  const phys = item.physical;
  const physW = phys ? phys.widthMm * MM_TO_PT : 0;
  const physH = phys ? phys.heightMm * MM_TO_PT : 0;
  // Tamanho real quando cabe no espaço (um cartão numa A4); senão, ocupa o espaço todo.
  const rect: Rect =
    phys && physW <= slot.width + 0.5 && physH <= slot.height + 0.5
      ? { x: slot.x + (slot.width - physW) / 2, y: slot.y + (slot.height - physH) / 2, width: physW, height: physH }
      : fitInside(px.width, px.height, slot);

  let ref: PDFRef;
  let turns: QuarterTurns = 0;
  if (content.kind === 'jpeg') {
    ref = (await doc.embedJpg(content.bytes)).ref;
    turns = content.turns ?? 0;
  } else if (content.kind === 'png') {
    ref = (await doc.embedPng(content.bytes)).ref;
    turns = content.turns ?? 0;
  } else {
    ref = embedBilevel(doc, content.deflated ?? zlibSync(content.bits, { level: 9 }), content.width, content.height);
  }
  const name = page.node.newXObject('Im', ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...unitSquareMatrix(rect, turns)), drawObject(name), popGraphicsState());
}

/**
 * Matriz que leva o quadrado unitário da imagem ao retângulo `r`, girando
 * `turns` quartos de volta no sentido horário (como a pessoa vê na tela).
 */
export function unitSquareMatrix(r: Rect, turns: number): [number, number, number, number, number, number] {
  switch (((turns % 4) + 4) % 4) {
    case 1:
      return [0, -r.height, r.width, 0, r.x, r.y + r.height];
    case 2:
      return [-r.width, 0, 0, -r.height, r.x + r.width, r.y + r.height];
    case 3:
      return [0, r.height, -r.width, 0, r.x + r.width, r.y];
    default:
      return [r.width, 0, 0, r.height, r.x, r.y];
  }
}

/** Ponto de apoio para o drawPage do pdf-lib, que gira no sentido anti-horário em volta do canto. */
function rotatedOrigin(r: Rect, turns: number): { x: number; y: number } {
  switch (turns % 4) {
    case 1:
      return { x: r.x, y: r.y + r.height };
    case 2:
      return { x: r.x + r.width, y: r.y + r.height };
    case 3:
      return { x: r.x + r.width, y: r.y };
    default:
      return { x: r.x, y: r.y };
  }
}

function embedBilevel(doc: PDFDocument, compressed: Uint8Array, width: number, height: number): PDFRef {
  const dict = doc.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: width,
    Height: height,
    ColorSpace: 'DeviceGray',
    BitsPerComponent: 1,
    Filter: 'FlateDecode',
    Length: compressed.length,
  });
  return doc.context.register(PDFRawStream.of(dict, compressed));
}

/** Tamanho que um conteúdo vai ocupar dentro do PDF, para a busca não precisar montar o PDF a cada tentativa. */
export function contentBytes(content: PageContent): number {
  switch (content.kind) {
    case 'jpeg':
    case 'png':
      return content.bytes.length;
    case 'bilevel':
      return (content.deflated ?? zlibSync(content.bits, { level: 9 })).length;
    case 'pdf':
      return 0;
  }
}

/** Estrutura do PDF além das imagens (catálogo, páginas, dicionários). Medido nos testes, com folga. */
export const PDF_OVERHEAD = { base: 1600, perPage: 700 };
