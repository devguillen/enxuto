import { expect, test } from '@playwright/test';
import jpeg from 'jpeg-js';
import { addFiles, chooseLimit, download, panel, pdfInfo, waitForResult } from './helpers';

test.describe('da foto ao arquivo que cabe', () => {
  test('foto torta de um comprovante vira página A4 endireitada, e o PDF respeita o limite', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'foto-comprovante.jpg');

    await expect(page.getByText('Encontrei a folha na foto e endireitei')).toBeVisible();
    await expect(page.getByText('Endireitada', { exact: true })).toBeVisible();
    await waitForResult(page);

    for (const [label, limit] of [
      ['500 KB', 500_000],
      ['200 KB', 200_000],
    ] as const) {
      await chooseLimit(page, label);
      await expect(page.getByText('CABE', { exact: true })).toBeVisible();
      const file = await download(page);
      expect(file.name).toBe('foto-comprovante.pdf');
      expect(file.bytes.length).toBeLessThanOrEqual(limit);
      const info = await pdfInfo(file.bytes);
      expect(info.pages).toBe(1);
      expect(info.sizes[0].width).toBeCloseTo(595.28, 0); // A4
    }
  });

  test('páginas de PDF com texto passam sem recompressão; só a foto é comprimida', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'contrato.pdf', 'foto-comprovante.jpg');
    await expect(page.getByRole('heading', { name: '4 páginas' })).toBeVisible();
    await waitForResult(page);
    await chooseLimit(page, '1 MB');
    const file = await download(page);
    expect(file.name).toBe('contrato.pdf');
    expect(file.bytes.length).toBeLessThanOrEqual(1_000_000);
    // As páginas do contrato continuam texto vetorial (nenhuma imagem); só a foto é imagem.
    const info = await pdfInfo(file.bytes);
    expect(info.pages).toBe(4);
    expect(info.images).toEqual([0, 0, 0, 1]);
  });

  test('original que já cabe sai sem perder nada', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'contrato.pdf');
    await waitForResult(page);
    await expect(page.getByText('Igual ao original: nada foi recomprimido')).toBeVisible();
  });

  test('RG frente e verso numa folha só, em preto e branco: arquivo minúsculo', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'foto-rg-frente.jpg', 'foto-rg-verso.jpg');
    await waitForResult(page);
    await panel(page).getByRole('radio', { name: 'Preto e branco' }).click();
    await panel(page).getByLabel('Duas imagens por folha (frente e verso)').check();
    await waitForResult(page);
    const file = await download(page);
    const info = await pdfInfo(file.bytes);
    expect(info.pages).toBe(1);
    expect(file.bytes.length).toBeLessThan(80_000);
  });

  test('saída em JPG: a foto respeita o limite sozinha', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'foto-comprovante.jpg');
    await waitForResult(page);
    await panel(page).getByRole('radio', { name: 'Imagem JPG' }).click();
    await chooseLimit(page, '200 KB');
    const file = await download(page);
    expect(file.name).toBe('foto-comprovante.jpg');
    expect(file.bytes.length).toBeLessThanOrEqual(200_000);
    const decoded = jpeg.decode(file.bytes, { useTArray: true });
    expect(decoded.height).toBeGreaterThan(decoded.width); // folha em pé
  });

  test('várias imagens em JPG vêm num .zip', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'foto-rg-frente.jpg', 'foto-rg-verso.jpg');
    await waitForResult(page);
    await panel(page).getByRole('radio', { name: 'Imagem JPG' }).click();
    await waitForResult(page);
    const file = await download(page);
    expect(file.name).toMatch(/\.zip$/);
    expect(file.bytes.subarray(0, 2).toString()).toBe('PK');
  });
});

test.describe('páginas', () => {
  test('PDF com senha: pede a senha, avisa quando está errada e abre com a certa', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'holerite-com-senha.pdf');
    const dialog = page.getByRole('dialog', { name: 'Este PDF tem senha' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Senha').fill('00000000000');
    await dialog.getByRole('button', { name: 'Abrir' }).click();
    await expect(dialog.getByText('Senha incorreta')).toBeVisible();
    await dialog.getByLabel('Senha').fill('52998224725');
    await dialog.getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { name: '3 páginas' })).toBeVisible();
    await waitForResult(page);
    const file = await download(page);
    // O resultado sai sem senha: abre direto.
    expect((await pdfInfo(file.bytes)).pages).toBe(3);
  });

  test('reordenar pelo teclado, girar e tirar uma página com desfazer', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'contrato.pdf');
    const cards = page.getByRole('list', { name: 'Páginas, na ordem do arquivo' }).getByRole('button', { name: /Arraste para mudar a ordem/ });
    await expect(cards).toHaveCount(3);

    // Move a página 1 para a posição 2 com espaço, seta e espaço, esperando cada
    // anúncio do leitor de tela, como faz quem usa o teclado.
    const announcer = page.locator('[id^="DndLiveRegion"]');
    await cards.first().focus();
    await page.keyboard.press('Space');
    await expect(announcer).toContainText('Página 1 sobre a posição 1');
    await page.keyboard.press('ArrowRight');
    await expect(announcer).toContainText('sobre a posição 2');
    await page.keyboard.press('Space');
    await expect(announcer).toContainText('movida para a posição 2');
    await expect(cards.first()).toHaveAccessibleName(/contrato\.pdf página 2/);

    await page.getByRole('button', { name: 'Girar a página 1 para a direita' }).click();
    await page.getByRole('button', { name: 'Tirar a página 3' }).click();
    await expect(cards).toHaveCount(2);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(cards).toHaveCount(3);

    await waitForResult(page);
    const file = await download(page);
    const info = await pdfInfo(file.bytes);
    expect(info.pages).toBe(3);
  });

  test('editor de recorte: voltar para a imagem inteira tira o selo de endireitada', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'foto-comprovante.jpg');
    await expect(page.getByText('Endireitada', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Recortar e ajustar a página 1' }).click();
    const editor = page.getByRole('dialog', { name: 'Ajustar a página 1' });
    await expect(editor.getByRole('slider', { name: 'Canto superior esquerdo' })).toBeVisible();
    // Move um canto pelo teclado.
    await editor.getByRole('slider', { name: 'Canto superior esquerdo' }).focus();
    await page.keyboard.press('Shift+ArrowRight');
    await editor.getByRole('button', { name: 'Imagem inteira' }).click();
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(editor).toBeHidden();
    await expect(page.getByText('Endireitada', { exact: true })).toBeHidden();
  });

  test('colar uma imagem com Ctrl+V adiciona uma página', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium');
    await page.goto('/');
    await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(400, 300);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 400, 300);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      const data = new DataTransfer();
      data.items.add(new File([blob], 'image.png', { type: 'image/png' }));
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }));
    });
    await expect(page.getByRole('heading', { name: '1 página' })).toBeVisible();
  });

  test('conferir abre o próprio PDF gerado', async ({ page }) => {
    await page.goto('/');
    await addFiles(page, 'contrato.pdf');
    await waitForResult(page);
    await panel(page).getByRole('button', { name: 'Conferir como ficou' }).click();
    const dialog = page.getByRole('dialog', { name: 'contrato.pdf' });
    await expect(dialog.getByRole('list', { name: 'Páginas do arquivo final' }).getByRole('listitem')).toHaveCount(3);
  });
});

test.describe('tela inicial', () => {
  test('o limite escolhido na tela inicial vale para o arquivo', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('radiogroup', { name: 'Limite do site' }).getByRole('radio', { name: '500 KB', exact: true }).click();
    await addFiles(page, 'foto-comprovante.jpg');
    await waitForResult(page);
    await expect(panel(page).getByRole('radio', { name: '500 KB', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('result-size')).toContainText(/KB$/);
  });

  test('a foto de exemplo é a do antes e depois e chega no limite anunciado', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('img', { name: /^Antes: foto de um comprovante/ })).toBeVisible();
    await page.getByRole('button', { name: 'Testar com uma foto de exemplo' }).click();
    await waitForResult(page);
    await expect(panel(page).getByRole('radio', { name: '200 KB', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('CABE', { exact: true })).toBeVisible();
    const file = await download(page);
    expect(file.name).toBe('foto-de-exemplo.pdf');
    expect(file.bytes.length).toBeLessThanOrEqual(200_000);
  });
});

test('a fita do topo volta ao início, com desfazer', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, 'contrato.pdf');
  await expect(page.getByRole('heading', { name: '3 páginas' })).toBeVisible();
  await page.getByRole('link', { name: 'Enxuto: voltar ao início' }).click();
  await expect(page.getByRole('heading', { name: 'Seus documentos no tamanho que o site pede' })).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('heading', { name: '3 páginas' })).toBeVisible();
});

test('no computador, as duas telas cabem sem rolar a página', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  await page.goto('/');
  const pageScroll = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(await pageScroll()).toBe(0);
  await addFiles(page, 'foto-comprovante.jpg', 'contrato.pdf');
  await waitForResult(page);
  expect(await pageScroll()).toBe(0);
  // O botão de baixar fica à vista, embaixo do painel, sem precisar rolar.
  await expect(panel(page).getByRole('link', { name: /^Baixar/ })).toBeInViewport({ ratio: 1 });
});
