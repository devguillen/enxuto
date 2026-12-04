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
      <p role="alert" className="border-l-4 border-erro bg-erro-fundo p-3.5 text-[0.95rem] text-erro">
        {processing.message}
      </p>
    );
  }

  if (!result) {
    return (
      <div aria-live="polite">
        <p className="rotulo">Tamanho do arquivo</p>
        <p className="font-semibold">{working && processing.progress ? STAGE_TEXT[processing.progress.stage] : 'Preparando'}…</p>
        <Ruler fraction={0} working />
      </div>
    );
  }

  const fits = result.fits;
  const fraction = result.size / limit;
  const diff = Math.abs(limit - result.size);
  const key = `${result.size}-${result.fileName}`;

  return (
    <div aria-live="polite" aria-busy={working} className={`transition-opacity ${working ? 'opacity-60' : ''}`}>
      <p className="rotulo">Tamanho do arquivo</p>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p
            className={`text-[2.6rem] leading-none font-extrabold tracking-[-0.03em] ${fits ? '' : 'text-erro'}`}
            data-testid="result-size"
          >
            {formatBytes(result.size)}
          </p>
          <p className="mt-1.5 text-sm text-suave">
            {multiple ? 'a maior imagem, ' : ''}de {formatBytes(limit)} permitidos
          </p>
        </div>
        {fits && (
          <span key={key} data-novo={!working} className="carimbo -mt-1 mr-1 text-[1.5rem]" aria-label="Cabe no limite">
            <span>CABE</span>
            <span className="mt-0.5 text-[0.55rem] tracking-[0.12em]">no limite</span>
          </span>
        )}
      </div>

      <Ruler fraction={fraction} working={working} over={!fits} />

      <p className={`mt-3 font-semibold ${fits ? 'text-tinta' : 'text-erro'}`}>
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

/**
 * A régua: o tamanho do arquivo medido contra o limite do site. A escala vai
 * até o maior entre os dois, com o limite sempre marcado.
 */
function Ruler({ fraction, working, over = false }: { fraction: number; working: boolean; over?: boolean }) {
  const scale = Math.max(1, fraction) * 1.08;
  const fill = Math.min(fraction / scale, 1);
  const mark = 1 / scale;
  return (
    <div aria-hidden="true" className="relative mt-4 h-11">
      <span className="absolute top-0 pr-1.5 text-[0.72rem] font-bold" style={{ right: `${(1 - mark) * 100}%` }}>
        limite
      </span>
      <div className="absolute inset-x-0 top-[1.15rem] h-3 bg-mesa/70">
        <div
          className={`h-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${over ? 'bg-erro' : 'bg-caneta'} ${
            working && fraction === 0 ? 'w-1/3 animate-pulse' : ''
          }`}
          style={fraction > 0 ? { width: `${fill * 100}%` } : undefined}
        />
      </div>
      <div
        className="absolute inset-x-0 bottom-0 h-2 border-t border-grade"
        style={{ backgroundImage: 'repeating-linear-gradient(90deg, var(--grade) 0 1px, transparent 1px 5%)' }}
      />
      <div className="absolute top-4 bottom-0 w-0.5 bg-tinta" style={{ left: `calc(${mark * 100}% - 1px)` }} />
    </div>
  );
}
