import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openExpenses = async (page: Page) => {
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
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
};

test('DESKTOP-16: Despesas prioriza a operação do mês na primeira dobra', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');

  await expect(panel.getByRole('heading', { name: 'Despesas', exact: true, level: 1 })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Nova despesa', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Contas recorrentes', exact: true })).toBeVisible();
  await expect(panel.getByText(/Contas fixas são clonadas|Dê baixa com 1 clique/)).toHaveCount(0);

  const firstExpense = panel.getByTestId('expense-item').first();
  await expect(firstExpense).toBeVisible();
  const firstExpenseBox = await firstExpense.boundingBox();
  const limitsBox = await panel.getByTestId('expense-limits').boundingBox();
  const filtersBox = await panel.getByTestId('expense-filters').boundingBox();
  expect(firstExpenseBox).not.toBeNull();
  expect(limitsBox).not.toBeNull();
  expect(filtersBox).not.toBeNull();
  expect(firstExpenseBox!.y).toBeLessThan(850);
  expect(limitsBox!.x).toBeGreaterThan(filtersBox!.x + filtersBox!.width);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-17: ações secundárias ficam compactas sem perder nome ou função', async ({ page }) => {
  await openExpenses(page);
  const firstExpense = page.getByTestId('expense-item').first();
  const edit = firstExpense.getByRole('button', { name: 'Editar despesa Aluguel + Condomínio' });
  const amount = firstExpense.getByRole('button', { name: 'Ajustar valor de Aluguel + Condomínio' });
  const remove = firstExpense.getByRole('button', { name: 'Remover despesa Aluguel + Condomínio' });

  for (const action of [edit, amount, remove]) {
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBe(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await edit.click();
  await expect(firstExpense.getByLabel('Descrição', { exact: true })).toBeVisible();
  await firstExpense.getByRole('button', { name: 'Cancelar Edição', exact: true }).click();
  await expect(firstExpense.getByLabel('Descrição', { exact: true })).toHaveCount(0);

  await amount.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('DESKTOP-18: resumo, limites e filtros preservam os dados e comandos', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');

  await expect(panel.getByTestId('expense-summary').getByText('R$ 3.391,70', { exact: true })).toBeVisible();
  await expect(panel.getByRole('progressbar', { name: 'Percentual quitado das despesas do mês' })).toHaveAttribute('aria-valuenow', '76');
  await expect(panel.getByRole('heading', { name: 'Limites por categoria', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Todas (7)', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await panel.getByLabel('Buscar por descrição').fill('Energia');
  await expect(panel.getByTestId('expense-item')).toHaveCount(1);
  await expect(panel.getByTestId('expense-item')).toContainText('Energia Elétrica');
  await panel.getByLabel('Buscar por descrição').fill('');
  await panel.getByRole('button', { name: 'Pagas (3)', exact: true }).click();
  await expect(panel.getByTestId('expense-item')).toHaveCount(3);
});
