import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addFiles, download, waitForResult } from './helpers';

test('nenhum arquivo sai do navegador: zero requisições durante todo o processamento', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  // A partir daqui, qualquer requisição de rede é registrada.
  const requests: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('blob:') && !r.url().startsWith('data:')) requests.push(`${r.method()} ${r.url()}`);
  });

  await addFiles(page, 'foto-comprovante.jpg', 'contrato.pdf', 'foto-rg-frente.jpg');
  await waitForResult(page);
  await download(page);

  // O que aparece são só partes do próprio app (pdf.js, worker), baixadas sob demanda do mesmo endereço.
  const outside = requests.filter((r) => !r.includes('://localhost:4173/'));
  const uploads = requests.filter((r) => !r.startsWith('GET '));
  expect(outside).toEqual([]);
  expect(uploads).toEqual([]);
});

test('funciona sem internet depois da primeira visita', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state;
  });
  // Visita de novo para garantir que o service worker controla a página e o cache está completo.
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Seus documentos no tamanho que o site pede' })).toBeVisible();
  await addFiles(page, 'contrato.pdf', 'foto-comprovante.jpg');
  await waitForResult(page);
  await expect(page.getByText('CABE', { exact: true })).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`sem problemas de acessibilidade (WCAG 2.1 AA) na tela inicial e com páginas, tema ${colorScheme === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/');
    const check = async () => {
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };
    expect(await check()).toEqual([]);
    await addFiles(page, 'foto-comprovante.jpg', 'contrato.pdf');
    await waitForResult(page);
    expect(await check()).toEqual([]);
  });
}
