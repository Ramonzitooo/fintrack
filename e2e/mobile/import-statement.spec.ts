import { expect, test, type Locator } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const exigirAlvosDe48px = async (controles: Locator, contexto: string) => {
  const total = await controles.count();
  expect(total, `${contexto} deveria ter controles.`).toBeGreaterThan(0);
  for (let i = 0; i < total; i += 1) {
    const controle = controles.nth(i);
    if (!(await controle.isVisible())) continue;
    const box = await controle.boundingBox();
    const nome =
      (await controle.getAttribute('aria-label')) ?? (await controle.textContent())?.trim().slice(0, 40) ?? '';
    expect(box, `${contexto}: "${nome}" deveria ter alvo de 48 px.`).not.toBeNull();
    expect(box!.height, `${contexto}: "${nome}" deveria ter pelo menos 48 px de altura.`).toBeGreaterThanOrEqual(48);
  }
};

test('IMPORT-01: o importador de extrato pelo celular mantém alvos de 48 px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: createDemoSampleState() }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();

  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Patrimônio', exact: true }).click();
  const acionador = page
    .locator('#tabpanel-bancos')
    .getByRole('button', { name: 'Importar OFX / CSV', exact: true });
  await acionador.scrollIntoViewIfNeeded();
  const boxAcionador = await acionador.boundingBox();
  expect(boxAcionador!.height).toBeGreaterThanOrEqual(48);
  await acionador.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await exigirAlvosDe48px(dialog.locator('button, select'), 'importador sem arquivo');

  await dialog.getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true }).setInputFiles({
    name: 'extrato.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Data;Descrição;Valor',
        '2026-12-08;Supermercado Mensal;-680,50',
        '2026-12-12;Farmácia Central;-32,40',
        '2026-12-12;Reembolso Viagem;120,00',
      ].join('\n'),
      'utf-8'
    ),
  });
  await expect(dialog.getByText(/2 selecionado\(s\) de 3/)).toBeVisible();
  await exigirAlvosDe48px(dialog.locator('button, select, label'), 'importador com arquivo');

  const larguras = await dialog.evaluate((node) => ({
    dialogo: node.clientWidth,
    conteudo: node.scrollWidth,
  }));
  expect(larguras.conteudo).toBeLessThanOrEqual(larguras.dialogo + 1);
});
