/**
 * Tamanhos de arquivo.
 *
 * Os sites dizem "até 2 MB" sem dizer se é 2.000.000 ou 2.097.152 bytes
 * (o "MB" do Windows). Usamos sempre a unidade decimal, que é a menor das
 * duas: um arquivo que cabe em 2.000.000 bytes cabe em qualquer leitura.
 */

export const KB = 1000;
export const MB = 1000 * KB;

/** Os limites que os sites mais pedem. */
export const COMMON_LIMITS = [200 * KB, 500 * KB, 1 * MB, 2 * MB, 5 * MB, 10 * MB];

const decimal = (digits: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits });

/** "980 bytes", "512 KB", "1,84 MB", "2 MB" (sem zeros sobrando). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < KB) return `${Math.round(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`;
  if (bytes < MB) {
    const kb = bytes / KB;
    // 999.600 bytes arredondaria para "1.000 KB": melhor mostrar "1 MB".
    if (Math.round(kb) < 1000) return `${decimal(kb < 10 ? 1 : 0).format(kb)} KB`;
  }
  const mb = bytes / MB;
  return `${decimal(mb < 10 ? 2 : 1).format(mb)} MB`;
}

/**
 * Lê um tamanho digitado: "2 MB", "1,5mb", "500 kb", "500k", "2m".
 * Número sem unidade é lido como KB se for grande e como MB se for pequeno
 * ("200" → 200 KB, "2" → 2 MB), que é como as pessoas costumam escrever.
 */
export function parseSize(input: string): number | null {
  const text = input.trim().toLowerCase().replace(/\s+/g, '');
  const match = /^(\d+(?:[.,]\d+)?)(b|bytes?|k|kb|m|mb)?$/.exec(text);
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2] ?? (value >= 20 ? 'kb' : 'mb');
  const factor = unit.startsWith('m') ? MB : unit.startsWith('k') ? KB : 1;
  return Math.round(value * factor);
}
