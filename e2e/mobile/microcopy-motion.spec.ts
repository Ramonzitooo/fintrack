import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openPrimary = async (page: Page, label: string) => {
  await page
    .getByTestId('mobile-primary-nav')
    .getByRole('button', { name: label, exact: true })
    .click();
};

test.beforeEach(async ({ page }, testInfo) => {
  const fixture = createDemoSampleState();
  if (testInfo.title.startsWith('COPY-01:')) {
    fixture.despesasPorMes = {};
    fixture.despesasFixasMolde = [];
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
});

test('COPY-01: onboarding usa Resumo do seu dinheiro', async ({ page }) => {
  const today = page.locator('#tabpanel-visao-geral');
  await expect(today.getByRole('heading', { name: 'Resumo do seu dinheiro', exact: true })).toBeVisible();
  await expect(today.getByText(/Cockpit Financeiro/)).toHaveCount(0);
});

test('COPY-02: Despesas usa contas recorrentes, limites e Paga', async ({ page }) => {
  await openPrimary(page, 'Gastos');
  const expenses = page.locator('#tabpanel-despesas');

  await expect(
    expenses.getByRole('button', { name: 'Definir contas recorrentes', exact: true })
  ).toBeVisible();
  await expect(
    expenses.getByRole('heading', { name: 'Limites por categoria', exact: true })
  ).toBeVisible();
  await expect(expenses.getByText('Paga', { exact: true }).first()).toBeVisible();
  await expect(expenses.getByText(/Configurar Molde Fixo|Fatiador de Envelopes|Quitada/)).toHaveCount(0);
});

test('COPY-03: pagamento e recuperação usam linguagem consistente', async ({ page }) => {
  await openPrimary(page, 'Gastos');
  const expenses = page.locator('#tabpanel-despesas');
  const pay = expenses.getByRole('button', { name: 'Marcar como paga', exact: true }).first();
  const refund = expenses.getByRole('button', { name: 'Desfazer pagamento', exact: true }).first();

  await expect(pay).toBeVisible();
  await expect(refund).toBeVisible();
  await expect(expenses.getByRole('button', { name: /Quitar Conta|Estornar Baixa/ })).toHaveCount(0);

  await pay.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName('Marcar conta como paga');
  await expect(dialog.getByRole('button', { name: 'Confirmar Pagamento', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Manter Pendente', exact: true }).click();
  await expect(dialog).toBeHidden();
});

test('COPY-04: comando de navegação usa Hoje e continua funcional', async ({ page }) => {
  await openPrimary(page, 'Mais');
  await page.locator('#tabpanel-mais').getByRole('button', { name: /Lançamento Rápido/i }).click();

  const dialog = page.getByRole('dialog');
  const todayOption = dialog.getByRole('option', { name: 'Ir para Hoje', exact: true });
  await expect(todayOption).toBeVisible();
  await expect(dialog.getByRole('option', { name: /Visão Geral|Cockpit/ })).toHaveCount(0);

  await todayOption.click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#tabpanel-visao-geral')).toBeVisible();
});

test('A11Y-01: reduced motion remove escala e deslocamento sem bloquear ações', async ({ page }) => {
  await openPrimary(page, 'Gastos');
  const current = page
    .getByTestId('mobile-primary-nav')
    .getByRole('button', { name: 'Gastos', exact: true });
  await expect(current).toHaveAttribute('aria-current', 'page');
  await expect(current.locator('span').first()).toHaveCSS('transform', 'none');

  const fab = page.getByRole('button', { name: 'Registrar novo gasto', exact: true });
  const fabBox = await fab.boundingBox();
  expect(fabBox).not.toBeNull();
  await page.mouse.move(fabBox!.x + fabBox!.width / 2, fabBox!.y + fabBox!.height / 2);
  await page.mouse.down();
  await expect(fab).toHaveCSS('transform', 'none');
  await page.mouse.up();

  const sheet = page.locator('.apple-glass-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveCSS('transform', 'none');
  await expect(page.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(fab).toBeFocused();
});
