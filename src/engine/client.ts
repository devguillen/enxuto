import * as Comlink from 'comlink';
import { renderPdfPage } from './pdfjs';
import type { EngineApi } from './worker';

let engine: Comlink.Remote<EngineApi> | null = null;

/** O worker de processamento, criado na primeira vez que alguém precisa dele. */
export function getEngine(): Comlink.Remote<EngineApi> {
  if (!engine) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'enxuto-engine' });
    engine = Comlink.wrap<EngineApi>(worker);
    // O worker pede as páginas de PDF para cá, onde o pdf.js desenha.
    void engine.setPdfProvider(
      Comlink.proxy(async (sourceId: string, pageIndex: number, maxSide: number) => {
        const bitmap = await renderPdfPage(sourceId, pageIndex, maxSide);
        return Comlink.transfer(bitmap, [bitmap]);
      }),
    );
  }
  return engine;
}
