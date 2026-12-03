import type { PDFDocumentLoadingTask } from 'pdfjs-dist';

/**
 * Leitura de PDF com o pdf.js. Só é carregado quando alguém adiciona um PDF:
 * quem só usa fotos não baixa esse código.
 */

type PdfJs = typeof import('pdfjs-dist');

let lib: Promise<PdfJs> | null = null;
const docs = new Map<string, PDFDocumentLoadingTask>();

function pdfjs(): Promise<PdfJs> {
  lib ??= (async () => {
    const [mod, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    mod.GlobalWorkerOptions.workerSrc = worker.default;
    return mod;
  })();
  return lib;
}

export class PasswordNeededError extends Error {
  override name = 'PasswordNeededError';
  constructor(readonly incorrect: boolean) {
    super(incorrect ? 'Senha incorreta.' : 'Este PDF tem senha.');
  }
}

export class InvalidPdfError extends Error {
  override name = 'InvalidPdfError';
}

/** Abre o PDF e devolve quantas páginas tem. Pede senha lançando PasswordNeededError. */
export async function openPdf(sourceId: string, bytes: Uint8Array, password?: string): Promise<number> {
  const { getDocument, PasswordResponses } = await pdfjs();
  // O pdf.js transfere (e esvazia) o buffer que recebe: passamos uma cópia.
  const task = getDocument({ data: bytes.slice(), password });
  docs.set(sourceId, task);
  try {
    const doc = await task.promise;
    return doc.numPages;
  } catch (error) {
    docs.delete(sourceId);
    const e = error as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      throw new PasswordNeededError(e.code === PasswordResponses.INCORRECT_PASSWORD);
    }
    throw new InvalidPdfError('Não consegui ler este PDF. Ele pode estar corrompido.');
  }
}

async function getPage(sourceId: string, pageIndex: number) {
  const task = docs.get(sourceId);
  if (!task) throw new Error('PDF não está aberto.');
  return (await task.promise).getPage(pageIndex + 1);
}

/** Desenha a página com o lado maior em `maxSide` pixels, sobre fundo branco. */
export async function renderPdfPage(sourceId: string, pageIndex: number, maxSide: number): Promise<ImageBitmap> {
  const page = await getPage(sourceId, pageIndex);
  const unit = page.getViewport({ scale: 1 });
  const scale = maxSide / Math.max(unit.width, unit.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport, background: 'rgb(255,255,255)' }).promise;
  const bitmap = await createImageBitmap(canvas);
  canvas.width = canvas.height = 0; // libera a memória do canvas já
  return bitmap;
}

/** Tamanho da página em pontos (1/72 pol.), já considerando o giro salvo no PDF. */
export async function pdfPageSize(sourceId: string, pageIndex: number): Promise<{ width: number; height: number }> {
  const page = await getPage(sourceId, pageIndex);
  const { width, height } = page.getViewport({ scale: 1 });
  return { width, height };
}

export async function closePdf(sourceId: string): Promise<void> {
  const task = docs.get(sourceId);
  docs.delete(sourceId);
  await task?.destroy();
}
