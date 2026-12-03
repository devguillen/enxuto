import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { A4_PT, buildPdf, contentBytes, PDF_OVERHEAD, unitSquareMatrix, type OutputItem } from './pdf';
import { ID_CARD } from './paper';
import { createRaster } from './raster';
import { packBits } from './filters';

function makeJpeg(width: number, height: number, seed = 1): Uint8Array {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const v = (Math.sin(i * 0.001 * seed) * 127 + 128) | 0;
    data[i] = v;
    data[i + 1] = 255 - v;
    data[i + 2] = (v * 3) & 255;
    data[i + 3] = 255;
  }
  return new Uint8Array(jpeg.encode({ width, height, data }, 80).data);
}

const jpegItem = (w: number, h: number, extra: Partial<OutputItem> = {}): OutputItem => ({
  content: { kind: 'jpeg', bytes: makeJpeg(w, h), width: w, height: h },
  ...extra,
});

async function images(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const resources = page.node.Resources();
    const xobjects = resources?.lookupMaybe(PDFName.of('XObject'), Object as never) as unknown as
      | { entries(): [PDFName, unknown][] }
      | undefined;
    return xobjects ? xobjects.entries().length : 0;
  });
}

describe('buildPdf', () => {
  it('uma folha A4 por imagem, com o JPEG embutido sem recompressão', async () => {
    const items = [jpegItem(400, 300), jpegItem(300, 400)];
    const pdf = await buildPdf(items, { page: 'a4', perSheet: 1 }, { title: 'RG' });
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    expect(doc.getPageCount()).toBe(2);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(A4_PT.width, 1);
    expect(height).toBeCloseTo(A4_PT.height, 1);
    expect(doc.getTitle()).toBe('RG');
    expect(doc.getProducer()).toBe('Enxuto');
    // O JPEG original está dentro do PDF, byte a byte.
    const first = (items[0].content as { bytes: Uint8Array }).bytes;
    expect(Buffer.from(pdf).includes(Buffer.from(first.subarray(0, 64)))).toBe(true);
  });

  it('a estrutura do PDF nunca passa da folga estimada (a busca confia nisso)', async () => {
    for (const n of [1, 3, 10]) {
      const items = Array.from({ length: n }, (_, i) => jpegItem(200 + i * 10, 300));
      const pdf = await buildPdf(items, { page: 'a4', perSheet: 1 });
      const content = items.reduce((s, it) => s + contentBytes(it.content), 0);
      const overhead = pdf.length - content;
      expect(overhead).toBeLessThanOrEqual(PDF_OVERHEAD.base + PDF_OVERHEAD.perPage * n);
      expect(overhead).toBeGreaterThan(0);
    }
  });

  it('frente e verso: duas imagens na mesma folha', async () => {
    const pdf = await buildPdf(
      [jpegItem(856, 540, { physical: ID_CARD }), jpegItem(856, 540, { physical: ID_CARD })],
      { page: 'a4', perSheet: 2 },
    );
    expect(await images(pdf)).toEqual([2]);
  });

  it('tamanho original: a página tem o tamanho da imagem a 150 dpi', async () => {
    const pdf = await buildPdf([jpegItem(1500, 750)], { page: 'fit', perSheet: 1 });
    const { width, height } = (await PDFDocument.load(pdf)).getPage(0).getSize();
    expect(width).toBeCloseTo(720, 0);
    expect(height).toBeCloseTo(360, 0);
  });

  it('preto e branco vira imagem de 1 bit, minúscula e sem perda', async () => {
    // "Página de texto" A4 a 200 dpi.
    const page = createRaster(1654, 2339, 255);
    for (let y = 200; y < 2100; y += 40) {
      for (let x = 150; x < 1500; x++) if (x % 23 < 15) page.data.fill(0, (y * 1654 + x) * 4, (y * 1654 + x) * 4 + 3);
    }
    const bits = packBits(page);
    const pdf = await buildPdf([{ content: { kind: 'bilevel', bits, width: 1654, height: 2339 } }], { page: 'a4', perSheet: 1 });
    expect(pdf.length).toBeLessThan(40_000);
    const doc = await PDFDocument.load(pdf);
    const streams = doc.context
      .enumerateIndirectObjects()
      .map(([, obj]) => obj)
      .filter((o): o is PDFRawStream => o instanceof PDFRawStream);
    const image = streams.find((s) => s.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
    expect(image?.dict.get(PDFName.of('BitsPerComponent'))?.toString()).toBe('1');
  });

  it('copia páginas de PDF sem recomprimir, mantendo o tamanho e aplicando o giro', async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 500]);
    src.addPage([612, 792]);
    const source = await src.save();
    const pdf = await buildPdf(
      [
        { content: { kind: 'pdf', source, pageIndex: 1 } },
        { content: { kind: 'pdf', source, pageIndex: 0, turns: 1 } },
      ],
      { page: 'a4', perSheet: 1 },
    );
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    expect(doc.getPage(1).getRotation().angle).toBe(90);
  });

  it('frente e verso também funciona com páginas de PDF', async () => {
    const src = await PDFDocument.create();
    src.addPage([400, 250]).drawRectangle({ x: 20, y: 20, width: 100, height: 50 });
    src.addPage([400, 250]).drawRectangle({ x: 200, y: 100, width: 100, height: 50 });
    const source = await src.save();
    const pdf = await buildPdf(
      [
        { content: { kind: 'pdf', source, pageIndex: 0 } },
        { content: { kind: 'pdf', source, pageIndex: 1, turns: 2 } },
      ],
      { page: 'a4', perSheet: 2 },
    );
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });

  it('página de PDF em branco (sem conteúdo) não quebra a montagem', async () => {
    const src = await PDFDocument.create();
    src.addPage([400, 250]);
    const source = await src.save();
    const pdf = await buildPdf(
      [jpegItem(100, 60), { content: { kind: 'pdf', source, pageIndex: 0 } }],
      { page: 'a4', perSheet: 2 },
    );
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });
});

describe('unitSquareMatrix', () => {
  const r = { x: 10, y: 20, width: 100, height: 50 };
  const apply = (m: number[], u: number, v: number) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  // No PDF o y cresce para cima: (0,1) é o canto superior esquerdo da imagem.
  it.each([
    [0, [10, 70]], // sem giro: topo-esquerdo continua no topo-esquerdo
    [1, [110, 70]], // 90° horário: vai para o topo-direito
    [2, [110, 20]], // 180°: base-direita
    [3, [10, 20]], // 270°: base-esquerda
  ])('giro %i leva o canto superior esquerdo da imagem para %j', (turns, corner) => {
    const [x, y] = apply(unitSquareMatrix(r, turns), 0, 1);
    expect([x, y]).toEqual(corner);
  });
});
