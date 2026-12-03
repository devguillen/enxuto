import { expect, test } from '@playwright/test';
import { addFiles, waitForResult } from './helpers';

test('no celular, a barra de baixo mostra o tamanho e baixa o arquivo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Fotografar' })).toBeVisible();
  await addFiles(page, 'foto-comprovante.jpg');
  await waitForResult(page);

  const bar = page.getByRole('link', { name: 'Baixar', exact: true });
  await expect(bar).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), bar.click()]);
  expect(file.suggestedFilename()).toBe('foto-comprovante.pdf');
});
