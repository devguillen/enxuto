/**
 * Formatos físicos. Quando o recorte de um documento tem a proporção de uma
 * folha A4 ou de um cartão (RG novo, CNH, cartões em geral), o PDF o desenha
 * no tamanho real: um RG ocupa 8,6 × 5,4 cm na folha, como numa xerox.
 */

export interface Physical {
  widthMm: number;
  heightMm: number;
  label: string;
}

export const MM_TO_PT = 72 / 25.4;

export const A4: Physical = { widthMm: 210, heightMm: 297, label: 'Folha A4' };
/** ISO/IEC 7810 ID-1: CNH, RG no formato novo, cartões. */
export const ID_CARD: Physical = { widthMm: 85.6, heightMm: 53.98, label: 'Cartão (RG, CNH)' };

const KNOWN = [A4, ID_CARD];
/** Folga na proporção: a foto nunca é perfeita, e A4 e Carta diferem 9%. */
const TOLERANCE = 0.05;

/** Reconhece A4 ou cartão pela proporção (em qualquer orientação). */
export function snapToKnownFormat(width: number, height: number): Physical | null {
  if (width <= 0 || height <= 0) return null;
  const ratio = Math.max(width, height) / Math.min(width, height);
  for (const format of KNOWN) {
    const known = Math.max(format.widthMm, format.heightMm) / Math.min(format.widthMm, format.heightMm);
    if (Math.abs(ratio - known) / known <= TOLERANCE) {
      const long = Math.max(format.widthMm, format.heightMm);
      const short = Math.min(format.widthMm, format.heightMm);
      return width >= height
        ? { widthMm: long, heightMm: short, label: format.label }
        : { widthMm: short, heightMm: long, label: format.label };
    }
  }
  return null;
}

/** Ajusta a proporção exata do formato, mantendo a área (evita esticar a imagem visivelmente). */
export function sizeForFormat(width: number, height: number, format: Physical): { width: number; height: number } {
  const aspect = format.widthMm / format.heightMm;
  const area = width * height;
  const h = Math.sqrt(area / aspect);
  return { width: Math.round(h * aspect), height: Math.round(h) };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Encaixa um conteúdo dentro de um retângulo, sem distorcer, centralizado. */
export function fitInside(contentW: number, contentH: number, box: Rect): Rect {
  const scale = Math.min(box.width / contentW, box.height / contentH);
  const width = contentW * scale;
  const height = contentH * scale;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}
