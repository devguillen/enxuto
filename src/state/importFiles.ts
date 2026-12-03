import { rectifiedSizeIn } from '../core/geometry';
import { snapToKnownFormat } from '../core/paper';
import { jpegOrientation, orientationToQuarterTurns, sniff, type FileKind } from '../core/sniff';
import { getEngine } from '../engine/client';
import { AUTO_SCAN_CONFIDENCE, MAX_BASE } from '../engine/constants';
import { openPdf, PasswordNeededError, pdfPageSize } from '../engine/pdfjs';
import type { Page, SourceFile } from '../engine/types';

export interface ImportResult {
  sources: SourceFile[];
  pages: Page[];
  errors: string[];
}

export interface ImportOptions {
  /** Encontra a folha nas fotos e endireita sozinho. */
  autoScan: boolean;
  /** Pede a senha de um PDF protegido. null = a pessoa desistiu. */
  askPassword: (fileName: string, incorrect: boolean) => Promise<string | null>;
  onProgress?: (done: number, total: number) => void;
}

const MAX_FILE = 200 * 1024 * 1024;

const MIME: Partial<Record<FileKind, string>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
};

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

export async function importFiles(files: File[], options: ImportOptions): Promise<ImportResult> {
  const result: ImportResult = { sources: [], pages: [], errors: [] };
  let done = 0;
  for (const file of files) {
    options.onProgress?.(done, files.length);
    try {
      await importOne(file, options, result);
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : `Não consegui abrir “${file.name}”.`);
    }
    done++;
  }
  options.onProgress?.(done, files.length);
  return result;
}

async function importOne(file: File, options: ImportOptions, result: ImportResult) {
  if (file.size > MAX_FILE) throw new Error(`“${file.name}” passa de 200 MB.`);
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  let kind = sniff(bytes);
  const id = uid();

  if (kind === 'heic') {
    bytes = await heicToJpeg(bytes, file.name);
    kind = 'jpeg';
  }

  if (kind === 'pdf') {
    await importPdf(id, file.name, bytes, options, result);
    return;
  }

  const mime = MIME[kind];
  if (!mime) throw new Error(`“${file.name}” não é uma imagem nem um PDF.`);

  const engine = getEngine();
  const { width, height } = await engine.addImage(id, bytes, mime).catch(() => {
    throw new Error(`Não consegui abrir a imagem “${file.name}”. Ela pode estar corrompida.`);
  });
  const exifTurns = kind === 'jpeg' ? orientationToQuarterTurns(jpegOrientation(bytes)) : 0;
  const source: SourceFile = { id, name: file.name, kind, bytes, pageCount: 1, exifTurns: exifTurns as SourceFile['exifTurns'], copyable: true };
  const page: Page = {
    id: uid(),
    sourceId: id,
    pageIndex: 0,
    width,
    height,
    turns: 0,
    crop: null,
    autoCropped: false,
    physical: null,
    color: null,
  };

  // Foto de câmera: procura a folha e endireita, como um scanner faria.
  if (options.autoScan && (kind === 'jpeg' || kind === 'webp')) {
    const found = await engine.detect(`${id}#0`).catch(() => null);
    if (found && found.confidence >= AUTO_SCAN_CONFIDENCE) {
      const size = rectifiedSizeIn(found.quad, width, height);
      page.crop = found.quad;
      page.physical = snapToKnownFormat(size.width, size.height);
      page.autoCropped = true;
      page.color = 'enhance';
    }
  }

  result.sources.push(source);
  result.pages.push(page);
}

async function importPdf(id: string, name: string, bytes: Uint8Array, options: ImportOptions, result: ImportResult) {
  let password: string | undefined;
  let pageCount: number | null = null;
  while (pageCount === null) {
    try {
      pageCount = await openPdf(id, bytes, password);
    } catch (error) {
      if (!(error instanceof PasswordNeededError)) throw error;
      const answer = await options.askPassword(name, error.incorrect);
      if (answer === null) throw new Error(`“${name}” tem senha e ficou de fora.`, { cause: error });
      password = answer;
    }
  }
  const { copyable } = await getEngine().addPdf(id, bytes);
  result.sources.push({
    id,
    name,
    kind: 'pdf',
    bytes,
    pageCount,
    exifTurns: 0,
    password,
    copyable: copyable && !password,
  });
  for (let i = 0; i < pageCount; i++) {
    const size = await pdfPageSize(id, i);
    const scale = MAX_BASE / Math.max(size.width, size.height);
    result.pages.push({
      id: uid(),
      sourceId: id,
      pageIndex: i,
      width: Math.round(size.width * scale),
      height: Math.round(size.height * scale),
      turns: 0,
      crop: null,
      autoCropped: false,
      physical: null,
      color: null,
    });
  }
}

/** Fotos de iPhone (HEIC). O Safari abre sozinho; nos outros, um decodificador é baixado só nessa hora. */
async function heicToJpeg(bytes: Uint8Array, name: string): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/heic' });
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    (canvas.getContext('2d') as OffscreenCanvasRenderingContext2D).drawImage(bitmap, 0, 0);
    bitmap.close();
    const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
    return new Uint8Array(await jpeg.arrayBuffer());
  } catch {
    try {
      const { default: heic2any } = await import('heic2any');
      const converted = (await heic2any({ blob, toType: 'image/jpeg', quality: 0.95 })) as Blob;
      return new Uint8Array(await converted.arrayBuffer());
    } catch (error) {
      throw new Error(`Não consegui abrir a foto do iPhone “${name}”. Tente exportar como JPEG.`, { cause: error });
    }
  }
}
