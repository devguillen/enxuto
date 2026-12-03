/**
 * Busca do tamanho-alvo.
 *
 * Cada "nível" é uma combinação de resolução máxima e qualidade JPEG, do
 * melhor para o pior. A ordem importa: primeiro perdemos qualidade de JPEG
 * (quase invisível até ~0,7), depois resolução até ~150 dpi numa A4 (o
 * mínimo para ler texto pequeno com conforto), e só então as duas juntas.
 *
 * A busca binária acha o primeiro nível que cabe no limite: a melhor
 * qualidade possível com o menor número de compressões.
 */

export interface Level {
  /** Lado maior, em pixels. */
  maxSide: number;
  /** Qualidade JPEG, de 0 a 1. */
  quality: number;
}

function buildLevels(): Level[] {
  const levels: Level[] = [];
  const push = (maxSide: number, quality: number) => levels.push({ maxSide, quality });
  for (const q of [0.92, 0.86, 0.8, 0.74]) push(3508, q); // até 300 dpi numa A4
  for (const side of [3200, 2900, 2600, 2339, 2150, 1980, 1840]) push(side, 0.74);
  for (const q of [0.68, 0.62, 0.56, 0.5]) push(1754, q); // 150 dpi
  for (const side of [1620, 1500, 1403, 1300, 1200, 1100, 1000]) push(side, 0.5);
  for (const q of [0.44, 0.38, 0.32]) push(1000, q);
  for (const side of [900, 800, 700, 600, 500, 400]) push(side, 0.32);
  return levels;
}

export const LEVELS: readonly Level[] = buildLevels();

export interface FitResult {
  index: number;
  size: number;
  fits: boolean;
  /** Quantas vezes foi preciso comprimir (para medir e mostrar). */
  attempts: number;
}

/**
 * Acha o menor índice cujo tamanho cabe em `budget`, supondo que o tamanho
 * cai à medida que o índice sobe. `measure` comprime tudo naquele nível e
 * devolve o tamanho final em bytes.
 */
export async function fitToBudget(
  count: number,
  budget: number,
  measure: (index: number) => Promise<number>,
): Promise<FitResult> {
  const cache = new Map<number, number>();
  const size = async (i: number) => {
    const known = cache.get(i);
    if (known !== undefined) return known;
    const value = await measure(i);
    cache.set(i, value);
    return value;
  };

  if ((await size(0)) <= budget) return done(0, true);
  const last = count - 1;
  if ((await size(last)) > budget) return done(last, false);

  let lo = 0; // não cabe
  let hi = last; // cabe
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((await size(mid)) <= budget) hi = mid;
    else lo = mid;
  }
  return done(hi, true);

  function done(index: number, fits: boolean): FitResult {
    return { index, size: cache.get(index) as number, fits, attempts: cache.size };
  }
}

export type Legibility = 'otima' | 'boa' | 'razoavel' | 'baixa';

export const LEGIBILITY_TEXT: Record<Legibility, string> = {
  otima: 'Texto nítido',
  boa: 'Texto bem legível',
  razoavel: 'Legível, mas letras pequenas podem borrar',
  baixa: 'Pode ficar difícil de ler',
};

/**
 * Estima se o texto vai continuar legível. Com o tamanho físico da página
 * conhecido, usa dpi; sem ele, usa a resolução do lado maior.
 */
export function estimateLegibility(
  longSidePx: number,
  longSideMm: number | null,
  quality: number,
  bilevel: boolean,
): { grade: Legibility; dpi: number | null } {
  const grades: Legibility[] = ['otima', 'boa', 'razoavel', 'baixa'];
  let dpi: number | null = null;
  let step: number;
  if (longSideMm) {
    dpi = Math.round(longSidePx / (longSideMm / 25.4));
    step = dpi >= 200 ? 0 : dpi >= 140 ? 1 : dpi >= 100 ? 2 : 3;
  } else {
    step = longSidePx >= 2300 ? 0 : longSidePx >= 1600 ? 1 : longSidePx >= 1100 ? 2 : 3;
  }
  // Preto e branco de 1 bit não tem artefato de JPEG: a nitidez é só resolução.
  if (!bilevel && quality < 0.45) step += 1;
  return { grade: grades[Math.min(step, 3)], dpi };
}
