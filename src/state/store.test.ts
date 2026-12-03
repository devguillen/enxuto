import { describe, expect, it } from 'vitest';
import type { Page, SourceFile } from '../engine/types';
import { initialState, reducer, suggestName, type State } from './store';

const page = (id: string): Page => ({
  id,
  sourceId: 's',
  pageIndex: 0,
  width: 100,
  height: 100,
  turns: 0,
  crop: null,
  autoCropped: false,
  physical: null,
  color: null,
});

const source: SourceFile = {
  id: 's',
  name: 'Comprovante de residência.pdf',
  kind: 'pdf',
  bytes: new Uint8Array(1),
  pageCount: 3,
  exifTurns: 0,
  copyable: true,
};

function withPages(...ids: string[]): State {
  return reducer(initialState(), { type: 'add', sources: [source], pages: ids.map(page) });
}

describe('reducer', () => {
  it('adicionar sugere o nome do arquivo a partir do primeiro documento', () => {
    expect(withPages('a').settings.fileName).toBe('Comprovante de residência');
  });

  it('reordena páginas', () => {
    const s = reducer(withPages('a', 'b', 'c'), { type: 'move', from: 0, to: 2 });
    expect(s.pages.map((p) => p.id)).toEqual(['b', 'c', 'a']);
  });

  it('gira nos dois sentidos dando a volta', () => {
    let s = reducer(withPages('a'), { type: 'rotate', id: 'a', by: -1 });
    expect(s.pages[0].turns).toBe(3);
    s = reducer(s, { type: 'rotate', id: 'a', by: 1 });
    expect(s.pages[0].turns).toBe(0);
  });

  it('remover e desfazer devolve a página ao mesmo lugar', () => {
    const before = withPages('a', 'b', 'c');
    const removed = reducer(before, { type: 'remove', id: 'b' });
    const restored = reducer(removed, { type: 'restore', page: before.pages[1], index: 1 });
    expect(restored.pages.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('recorte guarda o formato físico e pode mudar a cor da página', () => {
    const quad = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ] as Page['crop'];
    const s = reducer(withPages('a'), {
      type: 'crop',
      id: 'a',
      crop: quad,
      physical: { widthMm: 85.6, heightMm: 53.98, label: 'Cartão' },
      auto: true,
      color: 'enhance',
    });
    expect(s.pages[0]).toMatchObject({ crop: quad, autoCropped: true, color: 'enhance' });
  });
});

describe('suggestName', () => {
  it.each([
    ['IMG_20261203_141522.jpg', 'documento'],
    ['WhatsApp Image 2026-12-01 at 10.22.31.jpeg', 'documento'],
    ['PXL_20261201_123456789.jpg', 'documento'],
    ['RG frente.jpg', 'RG frente'],
    ['', 'documento'],
  ])('"%s" → "%s"', (input, expected) => {
    expect(suggestName(input)).toBe(expected);
  });
});
