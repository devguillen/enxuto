import { LEGIBILITY_TEXT } from '../core/budget';
import { formatBytes } from '../core/bytes';
import type { Result } from '../engine/types';
import type { Processing } from './useProcessing';

const STAGE_TEXT = {
  preparing: 'Preparando as páginas',
  compressing: 'Procurando a melhor qualidade que cabe',
  assembling: 'Montando o arquivo',
};

/**
 * O medidor: quanto o arquivo ocupa do limite. Quando cabe, o carimbo
 * do cartório confirma; quando não cabe, diz quanto passou.
 */
export function FitMeter({ processing, limit, multiple }: { processing: Processing; limit: number; multiple: boolean }) {
  const result: Result | null =
    processing.status === 'done' ? processing.result : processing.status === 'working' ? processing.previous : null;
  const working = processing.status === 'working';

  if (processing.status === 'error') {
    return (
      <p role="alert" className="rounded-xl bg-erro-fundo p-4 text-[0.95rem] text-erro">
        {processing.message}
      </p>
    );
  }

  if (!result) {
    return (
      <div aria-live="polite" className="rounded-xl bg-mesa/70 p-4">
        <p className="font-semibold">{working && processing.progress ? STAGE_TEXT[processing.progress.stage] : 'Preparando'}…</p>
        <Bar fraction={0} working />
      </div>
    );
  }

  const fits = result.fits;
  const fraction = result.size / limit;
  const diff = Math.abs(limit - result.size);
  const key = `${result.size}-${result.fileName}`;

  return (
    <div aria-live="polite" aria-busy={working} className={`rounded-xl p-4 transition-opacity lg:[@media(max-height:780px)]:px-4 lg:[@media(max-height:780px)]:py-3 ${working ? 'opacity-60' : ''} ${fits ? 'bg-carimbo-fundo' : 'bg-erro-fundo'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[2rem] leading-none font-extrabold tracking-tight lg:[@media(max-height:780px)]:text-[1.75rem]" data-testid="result-size">
            {formatBytes(result.size)}
          </p>
          <p className="mt-1 text-sm text-suave">
            {multiple ? 'a maior imagem, ' : ''}de {formatBytes(limit)} permitidos
          </p>
        </div>
        {fits && (
          <span key={key} data-novo={!working} className="carimbo mt-1 text-[1.35rem]" aria-label="Cabe no limite">
            CABE
          </span>
        )}
      </div>

      <Bar fraction={fraction} working={working} over={!fits} />

      <p className={`mt-3 font-semibold lg:[@media(max-height:780px)]:mt-2 ${fits ? 'text-tinta' : 'text-erro'}`}>
        {fits
          ? diff < limit * 0.02
            ? 'Cabe, bem no limite'
            : `Cabe, com ${formatBytes(diff)} de folga`
          : `Passou ${formatBytes(diff)} do limite`}
      </p>
      <p className="mt-0.5 text-sm text-suave">{legibilityText(result)}</p>
      {working && (
        <p className="mt-2 text-sm font-medium text-caneta-forte">
          {processing.progress ? STAGE_TEXT[processing.progress.stage] : 'Atualizando'}…
        </p>
      )}
    </div>
  );
}

function legibilityText(result: Result): string {
  if (result.lossless) return 'Igual ao original: nada foi recomprimido';
  const dpi = result.dpi ? ` (cerca de ${result.dpi} dpi)` : '';
  // Se a própria foto tem pouca resolução, comprimir menos não ajudaria: o conselho é outro.
  if (result.limitedBySource && (result.legibility === 'razoavel' || result.legibility === 'baixa')) {
    return `Sem perda na compressão, mas a foto tem pouca resolução${dpi}. Para letras mais nítidas, fotografe mais de perto.`;
  }
  return `${LEGIBILITY_TEXT[result.legibility]}${dpi}`;
}

function Bar({ fraction, working, over = false }: { fraction: number; working: boolean; over?: boolean }) {
  // A escala vai até o maior entre o limite e o arquivo, com o limite sempre marcado.
  const scale = Math.max(1, fraction) * 1.06;
  const fill = Math.min(fraction / scale, 1);
  const mark = 1 / scale;
  return (
    <div className="relative mt-4 h-2.5 rounded-full bg-papel lg:[@media(max-height:780px)]:mt-3" role="presentation">
      <div
        className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${
          over ? 'bg-erro' : 'bg-carimbo'
        } ${working && fraction === 0 ? 'w-1/3 animate-pulse' : ''}`}
        style={fraction > 0 ? { width: `${fill * 100}%` } : undefined}
      />
      <div className="absolute -top-1.5 -bottom-1.5 w-0.5 rounded bg-tinta" style={{ left: `calc(${mark * 100}% - 1px)` }} title="Limite do site" />
    </div>
  );
}
