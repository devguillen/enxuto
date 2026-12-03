import type { ColorMode } from '../core/filters';
import type { Quad } from '../core/geometry';
import type { Physical } from '../core/paper';
import { MB } from '../core/bytes';
import type { Page, QuarterTurns, Settings, SourceFile } from '../engine/types';

export interface State {
  sources: Record<string, SourceFile>;
  pages: Page[];
  settings: Settings;
}

export type Action =
  | { type: 'add'; sources: SourceFile[]; pages: Page[] }
  | { type: 'remove'; id: string }
  | { type: 'restore'; page: Page; index: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'rotate'; id: string; by: 1 | -1 }
  | {
      type: 'crop';
      id: string;
      crop: Quad | null;
      physical: Physical | null;
      auto: boolean;
      color?: ColorMode | null;
      turns?: QuarterTurns;
    }
  | { type: 'page-color'; id: string; color: ColorMode | null }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'clear' };

export const DEFAULT_SETTINGS: Settings = {
  limit: 2 * MB,
  format: 'pdf',
  color: 'original',
  page: 'a4',
  perSheet: 1,
  fileName: '',
};

const SETTINGS_KEY = 'enxuto:ajustes:v1';

/** Só as preferências ficam salvas. Os documentos nunca são gravados no navegador. */
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    if (!saved) return DEFAULT_SETTINGS;
    return {
      limit: typeof saved.limit === 'number' && saved.limit > 0 ? saved.limit : DEFAULT_SETTINGS.limit,
      format: saved.format === 'jpg' ? 'jpg' : 'pdf',
      color: (['original', 'enhance', 'gray', 'bw'] as const).includes(saved.color as ColorMode)
        ? (saved.color as ColorMode)
        : 'original',
      page: saved.page === 'fit' ? 'fit' : 'a4',
      perSheet: saved.perSheet === 2 ? 2 : 1,
      fileName: '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    const remembered: Partial<Settings> = { ...settings };
    delete remembered.fileName; // o nome é de cada documento
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(remembered));
  } catch {
    // modo anônimo: sem problema, só não lembra da próxima vez
  }
}

export function initialState(): State {
  return { sources: {}, pages: [], settings: loadSettings() };
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add': {
      const sources = { ...state.sources };
      for (const s of action.sources) sources[s.id] = s;
      const fileName = state.settings.fileName || suggestName(action.sources[0]?.name);
      return { ...state, sources, pages: [...state.pages, ...action.pages], settings: { ...state.settings, fileName } };
    }
    case 'remove':
      return { ...state, pages: state.pages.filter((p) => p.id !== action.id) };
    case 'restore': {
      const pages = [...state.pages];
      pages.splice(Math.min(action.index, pages.length), 0, action.page);
      return { ...state, pages };
    }
    case 'move': {
      if (action.from === action.to) return state;
      const pages = [...state.pages];
      const [moved] = pages.splice(action.from, 1);
      pages.splice(action.to, 0, moved);
      return { ...state, pages };
    }
    case 'rotate':
      return mapPage(state, action.id, (p) => ({ ...p, turns: ((p.turns + action.by + 4) % 4) as QuarterTurns }));
    case 'crop':
      return mapPage(state, action.id, (p) => ({
        ...p,
        crop: action.crop,
        physical: action.physical,
        autoCropped: action.auto,
        color: action.color === undefined ? p.color : action.color,
        turns: action.turns ?? p.turns,
      }));
    case 'page-color':
      return mapPage(state, action.id, (p) => ({ ...p, color: action.color }));
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'clear':
      return { ...state, sources: {}, pages: [], settings: { ...state.settings, fileName: '' } };
  }
}

function mapPage(state: State, id: string, fn: (p: Page) => Page): State {
  return { ...state, pages: state.pages.map((p) => (p.id === id ? fn(p) : p)) };
}

/** "IMG_20261203_141522.jpg" não diz nada; "documento" é melhor. Nomes de verdade são mantidos. */
export function suggestName(fileName?: string): string {
  if (!fileName) return 'documento';
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  if (!base || /^(img|dsc|pxl|photo|image|scan|whatsapp image|captura|screenshot)[\s_-]?\d/i.test(base)) return 'documento';
  return base.slice(0, 80);
}
