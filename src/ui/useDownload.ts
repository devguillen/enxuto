import { useEffect, useMemo } from 'react';
import type { Result } from '../engine/types';

export interface Download {
  url: string | null;
  name: string;
  extension: '.pdf' | '.jpg' | '.zip';
}

/** Endereço temporário do arquivo final para o botão de baixar, descartado quando o arquivo muda. */
export function useDownload(result: Result | null, fileName: string, format: 'pdf' | 'jpg'): Download {
  const url = useMemo(
    () => (result ? URL.createObjectURL(new Blob([result.bytes as BlobPart], { type: result.mime })) : null),
    [result],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const extension = result
    ? result.mime === 'application/zip'
      ? '.zip'
      : result.mime === 'image/jpeg'
        ? '.jpg'
        : '.pdf'
    : format === 'pdf'
      ? '.pdf'
      : '.jpg';
  const base = (fileName.trim() || 'documento').replace(/\.(pdf|jpe?g|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
  return { url, name: `${base}${extension}`, extension };
}
