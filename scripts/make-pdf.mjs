// Gera um contrato de 3 páginas com texto de verdade (vetorial), para os testes.
import { writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
for (let p = 1; p <= 3; p++) {
  const page = doc.addPage([595.28, 841.89]);
  page.drawText(`Contrato de locacao - pagina ${p} de 3`, { x: 56, y: 780, size: 18, font: bold });
  for (let i = 0; i < 38; i++) {
    page.drawText(`Clausula ${p}.${i + 1} - O locatario se compromete a manter o imovel em bom estado.`, {
      x: 56,
      y: 740 - i * 18,
      size: 9.5,
      font,
      color: rgb(0.15, 0.15, 0.2),
    });
  }
}
writeFileSync(process.argv[2], await doc.save());
