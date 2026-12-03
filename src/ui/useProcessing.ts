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

type Inputs = { pages: State['pages']; sources: Map<string, State['sources'][string]>; settings: State['settings'] };

/** O estado guarda para quais entradas o resultado foi calculado. */
type Stored = Processing & { inputs?: Inputs };

/**
 * Refaz o arquivo final sempre que algo muda, depois de uma pequena pausa
 * (para não recomprimir a cada clique). Um pedido novo cancela o anterior.
 */
export function useProcessing(state: State): Processing {
  const [processing, setProcessing] = useState<Stored>({ status: 'empty' });
  const { pages, sources, settings } = state;
  const sourceMap = useMemo(() => new Map(Object.entries(sources)), [sources]);
  const inputs = useMemo<Inputs>(() => ({ pages, sources: sourceMap, settings }), [pages, sourceMap, settings]);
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
          sources: inputs.sources,
          pages: inputs.pages,
          settings: inputs.settings,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) {
              setProcessing((prev) => (prev.status === 'working' ? { ...prev, progress } : prev));
            }
          },
        });
        if (!controller.signal.aborted) setProcessing({ status: 'done', result, inputs });
      } catch (error) {
        if (error instanceof AbortedError || controller.signal.aborted) return;
        console.error(error);
        setProcessing({
          status: 'error',
          message: error instanceof Error ? error.message : 'Algo deu errado ao montar o arquivo.',
          inputs,
        });
      }
    }, 280);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [hasPages, inputs]);

  if (!hasPages) return { status: 'empty' };
  // Mudou algo depois do último resultado? Ele já está velho: nada de baixar o arquivo anterior.
  if (processing.inputs && processing.inputs !== inputs) {
    return { status: 'working', progress: null, previous: processing.status === 'done' ? processing.result : null };
  }
  return processing;
}
