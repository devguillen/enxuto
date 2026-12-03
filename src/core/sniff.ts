/**
 * Descobre o tipo real do arquivo pelos primeiros bytes, sem confiar na
 * extensão ("foto.pdf" que na verdade é um JPEG acontece muito).
 */
export type FileKind = 'jpeg' | 'png' | 'webp' | 'gif' | 'bmp' | 'heic' | 'pdf' | 'unknown';

export function sniff(bytes: Uint8Array): FileKind {
  const b = bytes;
  const ascii = (start: number, text: string) => [...text].every((c, i) => b[start + i] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && ascii(1, 'PNG')) return 'png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  if (ascii(0, 'GIF8')) return 'gif';
  if (ascii(0, 'BM')) return 'bmp';
  if (ascii(4, 'ftyp') && ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].some((brand) => ascii(8, brand))) {
    return 'heic';
  }
  // O "%PDF" pode vir depois de alguns bytes de lixo; os leitores aceitam até 1 KB.
  for (let i = 0; i < Math.min(1024, b.length - 4); i++) {
    if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46) return 'pdf';
  }
  return 'unknown';
}

/**
 * Orientação EXIF de um JPEG (1 a 8). O celular grava a foto "deitada" e
 * avisa no EXIF que ela deve ser girada; o PDF ignora esse aviso, então
 * precisamos saber para girar nós mesmos.
 */
export function jpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00) return 1;
    const size = view.getUint16(offset + 2);
    if (marker === 0xffe1 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966) {
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const u16 = (at: number) => view.getUint16(at, little);
      const u32 = (at: number) => view.getUint32(at, little);
      if (tiff + 8 > view.byteLength || u16(tiff + 2) !== 42) return 1;
      const ifd = tiff + u32(tiff + 4);
      if (ifd + 2 > view.byteLength) return 1;
      const entries = u16(ifd);
      for (let i = 0; i < entries; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > view.byteLength) return 1;
        if (u16(entry) === 0x0112) {
          const value = u16(entry + 8);
          return value >= 1 && value <= 8 ? value : 1;
        }
      }
      return 1;
    }
    if (marker === 0xffda) return 1; // começou a imagem; não há EXIF depois disso
    offset += 2 + size;
  }
  return 1;
}

/** Orientações EXIF que são só giro (sem espelhamento), em quartos de volta no sentido horário. */
export function orientationToQuarterTurns(orientation: number): number | null {
  switch (orientation) {
    case 1:
      return 0;
    case 6:
      return 1;
    case 3:
      return 2;
    case 8:
      return 3;
    default:
      return null; // espelhada: precisa redesenhar
  }
}
