import { useEffect, useState } from 'react';
import { getEngine } from '../engine/client';
import { renderPdfPage } from '../engine/pdfjs';
import type { PageSpec, SourceFile } from '../engine/types';

/**
 * Miniatura de uma página processada (recorte e cores), sem o giro: o giro é
 * feito com CSS, então girar uma página é instantâneo e animado.
 *
 * Páginas de PDF sem edição são desenhadas direto pequenas, sem passar pela
 * imagem de 300 dpi; um PDF de 40 páginas abre em segundos.
 */

const THUMB = 420;
const cache = new Map<string, Promise<string>>();

async function makeThumb(spec: PageSpec, source: SourceFile, pageIndex: number): Promise<string> {
  let blob: Blob;
  if (source.kind === 'pdf' && !spec.crop && spec.color === 'original') {
    const bitmap = await renderPdfPage(source.id, pageIndex, THUMB);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    (canvas.getContext('2d') as OffscreenCanvasRenderingContext2D).drawImage(bitmap, 0, 0);
    bitmap.close();
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  } else {
    blob = await getEngine().preview({ ...spec, turns: 0 }, THUMB);
  }
  return URL.createObjectURL(blob);
}

export function useThumbnail(spec: PageSpec, source: SourceFile | undefined, pageIndex: number): string | null {
  const key = JSON.stringify({ ...spec, turns: 0 });
  const [state, setState] = useState<{ key: string; url: string } | null>(null);

  useEffect(() => {
    if (!source) return;
    let alive = true;
    let promise = cache.get(key);
    if (!promise) {
      promise = makeThumb(spec, source, pageIndex);
      cache.set(key, promise);
      promise.catch(() => cache.delete(key));
    }
    promise.then(
      (url) => alive && setState({ key, url }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
    // spec é derivado de key; source e pageIndex não mudam para a mesma página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, source]);

  // Enquanto a nova miniatura não chega, mostra a anterior (sem piscar).
  return state?.url ?? null;
}
