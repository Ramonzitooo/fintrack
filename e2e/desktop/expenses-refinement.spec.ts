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

test('DESKTOP-26: limites por categoria podem ser definidos, avisam quando estouram e podem ser removidos', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');
  const limites = panel.getByTestId('expense-limits');

  // Os limites do demo agora são um por categoria
  await expect(limites.getByRole('progressbar', { name: 'Consumo do envelope Alimentação' })).toBeVisible();
  await expect(limites.getByText('Teto: R$ 1.000,00', { exact: true })).toBeVisible();

  // Define um limite para uma categoria que ainda não tinha
  await limites.getByRole('button', { name: 'Definir Limite', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Categoria do limite', { exact: true }).selectOption({ label: 'Saúde' });
  await dialog.getByLabel('Limite mensal (R$)', { exact: true }).fill('200');
  await dialog.getByLabel('Cadência do limite', { exact: true }).selectOption({ label: 'Mensal (1x no mês)' });
  await dialog.getByRole('button', { name: 'Salvar Limite', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const limiteSaude = limites.getByRole('progressbar', { name: 'Consumo do envelope Saúde' });
  await expect(limiteSaude).toBeVisible();
  await expect(limites.getByText('Teto: R$ 200,00', { exact: true })).toBeVisible();

  // Uma despesa que estoura o limite avisa na hora e aparece no cartão da categoria
  await panel.getByRole('button', { name: 'Nova despesa', exact: true }).click();
  const form = page.getByRole('dialog');
  await page.fill('#exp-desc', 'Consulta no dentista');
  await page.fill('#exp-val', '250');
  await page.selectOption('#exp-cat', 'Saúde');
  await form.getByRole('button', { name: 'Registrar Gasto', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Saúde passou do limite em R$ 50,00');
  await expect(limites.getByText('Excedeu R$ 50,00', { exact: true })).toBeVisible();
  await expect(limiteSaude).toHaveAttribute('aria-valuenow', '100');

  const depoisDoGasto = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
  expect(depoisDoGasto.envelopes['Saúde']).toEqual({ total: 200, cadencia: 'mensal' });

  // Remover o limite pode ser desfeito (o toast anterior pode ainda estar saindo de cena)
  await limites.getByRole('button', { name: 'Remover limite de Saúde', exact: true }).click();
  await expect(limiteSaude).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Limite de "Saúde" removido');
  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect(limiteSaude).toBeVisible();
});
