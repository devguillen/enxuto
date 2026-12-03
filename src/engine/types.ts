import type { ColorMode } from '../core/filters';
import type { Quad } from '../core/geometry';
import type { Physical } from '../core/paper';
import type { FileKind } from '../core/sniff';
import type { Legibility } from '../core/budget';

export type QuarterTurns = 0 | 1 | 2 | 3;

/** Um arquivo que a pessoa adicionou. Os bytes ficam só na memória do navegador. */
export interface SourceFile {
  id: string;
  name: string;
  kind: FileKind;
  bytes: Uint8Array;
  pageCount: number;
  /** Quartos de volta que o EXIF manda girar (só JPEG). null = orientação espelhada. */
  exifTurns: QuarterTurns | null;
  /** Senha de PDF protegido, quando a pessoa digitou. */
  password?: string;
  /** As páginas do PDF podem ser copiadas sem perda (falso para PDF com senha). */
  copyable: boolean;
}

/** Uma página do resultado: uma foto, ou uma página de um PDF. */
export interface Page {
  id: string;
  sourceId: string;
  pageIndex: number;
  /** Largura e altura da imagem de base (já de pé, depois do EXIF), em pixels. */
  width: number;
  height: number;
  /** Giro pedido pela pessoa, depois do recorte. */
  turns: QuarterTurns;
  /** Recorte com perspectiva, em pixels da imagem de base. null = imagem inteira. */
  crop: Quad | null;
  /** O recorte veio da detecção automática (a interface oferece desfazer). */
  autoCropped: boolean;
  /** Formato físico reconhecido no recorte (A4, cartão). */
  physical: Physical | null;
  /** Cores só desta página. null = segue a escolha geral. */
  color: ColorMode | null;
}

export type OutputFormat = 'pdf' | 'jpg';

export interface Settings {
  /** Limite do site, em bytes. */
  limit: number;
  format: OutputFormat;
  color: ColorMode;
  page: 'a4' | 'fit';
  perSheet: 1 | 2;
  fileName: string;
}

/** O que o worker precisa saber para produzir uma página processada. */
export interface PageSpec {
  baseKey: string;
  crop: Quad | null;
  /** Tamanho de saída do recorte (já ajustado à proporção do formato físico). */
  cropSize: { width: number; height: number } | null;
  turns: QuarterTurns;
  color: ColorMode;
}

export interface Result {
  bytes: Uint8Array;
  size: number;
  fits: boolean;
  /** Nenhuma imagem foi recomprimida. */
  lossless: boolean;
  mime: 'application/pdf' | 'image/jpeg' | 'application/zip';
  fileName: string;
  legibility: Legibility;
  dpi: number | null;
  /** A nitidez está limitada pela resolução da própria foto, não pela compressão. */
  limitedBySource: boolean;
  /** Imagens exatamente como foram para o arquivo, para conferir antes de baixar. */
  previews: Blob[];
  elapsedMs: number;
  attempts: number;
}

export type Progress = { stage: 'preparing' | 'compressing' | 'assembling'; done: number; total: number };
