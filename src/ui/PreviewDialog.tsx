import { useEffect, useId, useRef, useState } from 'react';
import { formatBytes } from '../core/bytes';
import { closePdf, openPdf, renderPdfPage } from '../engine/pdfjs';
import type { Result } from '../engine/types';
import { Dialog } from './Dialog';

/**
 * Mostra o arquivo final de verdade: o PDF que vai ser baixado é aberto de
 * novo com o pdf.js e desenhado página por página. O que se vê aqui é
 * exatamente o que o site vai receber. Toque numa página para ver de perto.
 */
export function PreviewDialog({ result, fileName, onClose }: { result: Result; fileName: string; onClose: () => void }) {
  const headingId = useId();
  const [pages, setPages] = useState<string[] | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    (async () => {
      if (result.mime === 'application/pdf') {
        const id = `resultado-${result.size}-${Date.now()}`;
        const count = await openPdf(id, result.bytes);
        for (let i = 0; i < count && alive; i++) {
          const bitmap = await renderPdfPage(id, i, 2000);
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          (canvas.getContext('2d') as OffscreenCanvasRenderingContext2D).drawImage(bitmap, 0, 0);
          bitmap.close();
          urls.push(URL.createObjectURL(await canvas.convertToBlob({ type: 'image/png' })));
          if (alive) setPages([...urls]);
        }
        await closePdf(id);
      } else {
        for (const blob of result.previews) urls.push(URL.createObjectURL(blob));
        if (alive) setPages([...urls]);
      }
    })();
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [result]);

  return (
    <Dialog title="Como ficou" labelledBy={headingId} size="full" onClose={onClose}>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-linha px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id={headingId} className="truncate text-lg font-extrabold">
              {fileName}
            </h2>
            <p className="text-sm text-suave">
              {formatBytes(result.size)}, {pages ? `${pages.length} ${pages.length === 1 ? 'página' : 'páginas'}` : 'abrindo'}.{' '}
              {zoomed ? 'Toque para ver a página inteira.' : 'Toque numa página para ver de perto.'}
            </p>
          </div>
          <button type="button" className="btn btn-primario" onClick={onClose}>
            Fechar
          </button>
        </header>
        <div className="flex-1 overflow-auto bg-mesa px-3 py-6 sm:px-8">
          <ol className={`mx-auto space-y-6 ${zoomed ? 'w-max' : 'max-w-[56rem]'}`} aria-label="Páginas do arquivo final">
            {(pages ?? []).map((url, i) => (
              <PreviewPage key={url} url={url} index={i} zoomed={zoomed} onToggle={() => setZoomed((z) => !z)} />
            ))}
          </ol>
          {!pages && <p className="py-20 text-center text-suave">Abrindo o arquivo final…</p>}
        </div>
      </div>
    </Dialog>
  );
}

function PreviewPage({ url, index, zoomed, onToggle }: { url: string; index: number; zoomed: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <li>
      <button
        ref={ref}
        type="button"
        onClick={onToggle}
        aria-label={`Página ${index + 1}. ${zoomed ? 'Diminuir' : 'Ampliar'}`}
        className={`block bg-papel shadow-folha ${zoomed ? 'cursor-zoom-out' : 'w-full cursor-zoom-in'}`}
      >
        <img src={url} alt="" className={zoomed ? 'max-w-none' : 'w-full'} />
      </button>
      <p className="mt-2 text-center text-sm text-suave">Página {index + 1}</p>
    </li>
  );
}
