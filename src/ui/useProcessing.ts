import { useEffect, useMemo, useState } from 'react';
import { getEngine } from '../engine/client';
import { AbortedError, run } from '../engine/pipeline';
import type { Progress, Result } from '../engine/types';
import type { State } from '../state/store';

export type Processing =
  | { status: 'empty' }
  | { status: 'working'; progress: Progress | null; previous: Result | null }
  | { status: 'done'; result: Result }
  | { status: 'error'; message: string };

/**
 * Refaz o arquivo final sempre que algo muda, depois de uma pequena pausa
 * (para não recomprimir a cada clique). Um pedido novo cancela o anterior.
 */
export function useProcessing(state: State): Processing {
  const [processing, setProcessing] = useState<Processing>({ status: 'empty' });
  const { pages, sources, settings } = state;
  const sourceMap = useMemo(() => new Map(Object.entries(sources)), [sources]);
  const hasPages = pages.length > 0;

  useEffect(() => {
    if (!hasPages) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setProcessing((prev) => ({
        status: 'working',
        progress: null,
        previous: prev.status === 'done' ? prev.result : prev.status === 'working' ? prev.previous : null,
      }));
      try {
        const result = await run({
          engine: getEngine(),
          sources: sourceMap,
          pages,
          settings,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) {
              setProcessing((prev) => (prev.status === 'working' ? { ...prev, progress } : prev));
            }
          },
        });
        if (!controller.signal.aborted) setProcessing({ status: 'done', result });
      } catch (error) {
        if (error instanceof AbortedError || controller.signal.aborted) return;
        console.error(error);
        setProcessing({
          status: 'error',
          message: error instanceof Error ? error.message : 'Algo deu errado ao montar o arquivo.',
        });
      }
    }, 280);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [hasPages, pages, sourceMap, settings]);

  return hasPages ? processing : { status: 'empty' };
}
