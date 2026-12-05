import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openCards = async (page: Page) => {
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
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Cartões', exact: true })
    .click();
  await expect(page.locator('#tabpanel-cartoes')).toBeVisible();
};

test('DESKTOP-19: Cartões prioriza faturas e limites antes do simulador', async ({ page }) => {
  await openCards(page);
  const panel = page.locator('#tabpanel-cartoes');

  await expect(panel.getByRole('heading', { name: 'Cartões', exact: true, level: 1 })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Novo cartão', exact: true })).toBeVisible();
  await expect(panel.getByText(/Cartões de Crédito, Faturas|Janela de Prazo/)).toHaveCount(0);

  const firstCard = panel.getByTestId('card-item').first();
  const simulator = panel.getByTestId('purchase-simulator');
  await expect(firstCard).toBeVisible();
  await expect(simulator).toBeVisible();
  await expect(panel.getByTestId('cards-summary')).toBeVisible();

  const firstCardBox = await firstCard.boundingBox();
  const simulatorBox = await simulator.boundingBox();
  expect(firstCardBox).not.toBeNull();
  expect(simulatorBox).not.toBeNull();
  expect(firstCardBox!.y).toBeLessThan(700);
  expect(firstCardBox!.y).toBeLessThan(simulatorBox!.y);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-20: ações compactas preservam nomes acessíveis e fluxos', async ({ page }) => {
  await openCards(page);
  const firstCard = page.getByTestId('card-item').first();
  const edit = firstCard.getByRole('button', { name: 'Editar cartão Nubank Ultravioleta', exact: true });
  const remove = firstCard.getByRole('button', { name: 'Remover cartão Nubank Ultravioleta', exact: true });
  const invoice = firstCard.getByRole('button', { name: 'Atualizar fatura', exact: true });

  for (const action of [edit, remove]) {
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBe(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await expect(firstCard.getByRole('progressbar', { name: 'Uso do limite de Nubank Ultravioleta' })).toHaveAttribute(
    'aria-valuenow',
    '12'
  );
  await expect(invoice).toBeVisible();

  await edit.click();
  await expect(firstCard.getByLabel('Nome do Cartão', { exact: true })).toBeVisible();
  await firstCard.getByRole('button', { name: 'Cancelar Edição', exact: true }).click();
  await expect(firstCard.getByLabel('Nome do Cartão', { exact: true })).toHaveCount(0);

  await invoice.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('DESKTOP-21: resumo e simulador mantêm valores e interações com linguagem direta', async ({ page }) => {
  await openCards(page);
  const panel = page.locator('#tabpanel-cartoes');
  const summary = panel.getByTestId('cards-summary');

  await expect(summary.getByText('Faturas abertas', { exact: true })).toBeVisible();
  await expect(summary.getByText('R$ 1.420,80', { exact: true })).toBeVisible();
  await expect(summary.getByText('Limite disponível', { exact: true })).toBeVisible();
  await expect(summary.getByText('R$ 10.579,20', { exact: true })).toBeVisible();
  await expect(summary.getByText('Maior prazo', { exact: true })).toBeVisible();

  await expect(panel.getByRole('heading', { name: 'À vista ou parcelado?', exact: true, level: 2 })).toBeVisible();
  await expect(panel.getByText('Veredito Matemático Auditado', { exact: true })).toHaveCount(0);

  const result = panel.getByTestId('purchase-simulation-result');
  await expect(result).toBeVisible();
  await expect(result.getByText('Resultado da simulação', { exact: true })).toBeVisible();
  const before = await result.innerText();

  await panel.getByLabel('Valor da compra (R$)', { exact: true }).fill('2000');
  await panel.getByLabel('Desconto à vista (%)', { exact: true }).fill('20');
  await expect.poll(() => result.innerText()).not.toBe(before);
  await expect(result).toContainText('Desconto de equilíbrio');
});
