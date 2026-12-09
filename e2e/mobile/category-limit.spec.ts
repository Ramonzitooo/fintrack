import { expect, test } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

test('LIMIT-01: definir limite por categoria no celular mantém o diálogo acessível com alvos de 48 px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fixture = createDemoSampleState();
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();

  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Gastos', exact: true }).click();
  const limites = page.locator('#tabpanel-despesas').getByTestId('expense-limits');
  const definir = limites.getByRole('button', { name: 'Definir Limite', exact: true });
  await definir.scrollIntoViewIfNeeded();
  await expect(definir).toBeVisible();
  const acionador = await definir.boundingBox();
  expect(acionador).not.toBeNull();
  expect(acionador!.height).toBeGreaterThanOrEqual(48);

  await definir.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.getByRole('heading', { name: 'Definir limite por categoria', exact: true })).toBeVisible();

  for (const name of ['Fechar janela', 'Cancelar', 'Salvar Limite']) {
    const box = await dialog.getByRole('button', { name, exact: true }).boundingBox();
    expect(box, `${name} deve ter alvo de 48 px.`).not.toBeNull();
    expect(box!.height, `${name} deve ter pelo menos 48 px de altura.`).toBeGreaterThanOrEqual(48);
  }
  for (const name of ['Categoria do limite', 'Cadência do limite']) {
    const box = await dialog.getByLabel(name, { exact: true }).boundingBox();
    expect(box, `${name} deve ter alvo de 48 px.`).not.toBeNull();
    expect(box!.height, `${name} deve ter pelo menos 48 px de altura.`).toBeGreaterThanOrEqual(48);
  }

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(definir).toBeFocused();
});

test('LIMIT-02: cartão de limite cabe na tela de 320 px sem rolagem horizontal', async ({ page }) => {
  const fixture = createDemoSampleState();
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();
  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Gastos', exact: true }).click();

  const limites = page.locator('#tabpanel-despesas').getByTestId('expense-limits');
  await expect(limites.getByTestId('expense-limit')).toHaveCount(3);
  for (const categoria of ['Alimentação', 'Lazer', 'Transporte']) {
    const remover = limites.getByRole('button', { name: `Remover limite de ${categoria}`, exact: true });
    const box = await remover.boundingBox();
    expect(box, `Remover limite de ${categoria} deve existir.`).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(48);
    expect(box!.width).toBeGreaterThanOrEqual(48);
  }

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    limits: document.querySelector('[data-testid="expense-limits"]')!.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.limits).toBeLessThanOrEqual(dimensions.viewport);
});

test('LIMIT-03: o Desfazer do toast de limite tem alvo de 44 px e o rótulo do consumo diz "limite"', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fixture = createDemoSampleState();
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();
  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Gastos', exact: true }).click();

  const limites = page.locator('#tabpanel-despesas').getByTestId('expense-limits');
  await expect(limites.getByTestId('expense-limit')).toHaveCount(3);

  const remover = limites.getByRole('button', { name: 'Remover limite de Lazer', exact: true });
  await remover.scrollIntoViewIfNeeded();
  await remover.click();
  await expect(limites.getByTestId('expense-limit')).toHaveCount(2);

  // Remover é a única ação destrutiva da seção: o desfazer é o caminho de volta
  const desfazer = page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true });
  await expect(desfazer).toBeVisible();
  const box = await desfazer.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await desfazer.click();
  await expect(limites.getByTestId('expense-limit')).toHaveCount(3);

  // O leitor de tela ouve a mesma palavra que a tela mostra
  await expect(limites.getByRole('progressbar', { name: 'Consumo do limite de Lazer', exact: true })).toBeVisible();
});
