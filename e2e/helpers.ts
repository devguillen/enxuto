import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, type Download, type Page } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib';

export const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

export async function addFiles(page: Page, ...names: string[]) {
  await page.getByTestId('file-input').first().setInputFiles(names.map(fixture));
}

/** Espera o arquivo final ficar pronto (sem recalcular). */
export async function waitForResult(page: Page) {
  await expect(page.getByTestId('result-size')).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 45_000 });
}

export const panel = (page: Page) => page.getByRole('complementary', { name: 'Envio' });

export async function chooseLimit(page: Page, label: string) {
  await panel(page).getByRole('radiogroup', { name: 'Limite do site' }).getByRole('radio', { name: label, exact: true }).click();
  await waitForResult(page);
}

export async function download(page: Page): Promise<{ bytes: Buffer; name: string }> {
  const [file]: [Download, unknown] = await Promise.all([
    page.waitForEvent('download'),
    panel(page).getByRole('link', { name: /^Baixar/ }).click(),
  ]);
  const path = await file.path();
  return { bytes: readFileSync(path), name: file.suggestedFilename() };
}

export async function pdfInfo(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = doc.getPages();
  return {
    pages: pages.length,
    sizes: pages.map((p) => p.getSize()),
    /** Quantas imagens cada página desenha (uma página de texto vetorial não tem nenhuma). */
    images: pages.map((p) => {
      const xobjects = p.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (!xobjects) return 0;
      return xobjects
        .keys()
        .map((key) => xobjects.lookup(key))
        .filter((obj) => obj instanceof PDFStream && obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')).length;
    }),
  };
}
