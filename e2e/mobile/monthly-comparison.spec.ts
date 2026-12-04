import { expect, test, type Page } from '@playwright/test';
import type { ExpenseItem } from '../../src/utils/financeMath';
import { createDemoSampleState, fmtBRL, STORAGE_KEY } from '../../src/utils/storage';

const expense = (
  id: string,
  categoria: ExpenseItem['categoria'],
  valor: number
): ExpenseItem => ({
  id,
  moldeId: null,
  descricao: id,
  valor,
  diaVencimento: 1,
  paga: false,
  categoria,
  dataPagamento: null,
  contaOrigem: null,
});

const previousMonth = (competencia: string) => {
  const [year, month] = competencia.split('-').map(Number);
  const date = new Date(year, month - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const openWithComparison = async (page: Page) => {
  const fixture = createDemoSampleState();
  const current = fixture.competenciaAtual;
  const previous = previousMonth(current);
  fixture.despesasPorMes[current] = [
    expense('current-food', 'Alimentação', 100),
    expense('current-transport', 'Transporte', 50),
  ];
  fixture.despesasPorMes[previous] = [
    expense('previous-food', 'Alimentação', 120),
    expense('previous-transport', 'Transporte', 80),
  ];

  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
};

test('COMP-M01: comparativo abre categorias por teclado sem overflow mobile', async ({ page }) => {
  await openWithComparison(page);
  const section = page.getByRole('region', { name: 'Comparativo de despesas' });
  await expect(section).toBeVisible();
  await expect(section.getByTestId('monthly-current-total')).toHaveText(fmtBRL(150));
  await expect(section.getByTestId('monthly-previous-total')).toHaveText(fmtBRL(200));
  await expect(section.getByTestId('monthly-delta-copy')).toContainText('25,0%');

  const summary = section.locator('summary').filter({ hasText: 'Ver variação por categoria' });
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(section.getByTestId('category-Transporte')).toBeVisible();
  await expect(section.getByTestId('category-Transporte')).toContainText(fmtBRL(-30));

  await section.evaluate((node) => {
    const bottom = node.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo({ top: bottom - window.innerHeight, behavior: 'instant' });
  });
  const lastDeltaBox = await section
    .getByTestId('category-Alimentação')
    .locator('[aria-label^="Variação de"]')
    .boundingBox();
  const fabBox = await page.getByRole('button', { name: 'Registrar novo gasto' }).boundingBox();
  expect(lastDeltaBox).not.toBeNull();
  expect(fabBox).not.toBeNull();
  const fabCoversLastDelta =
    lastDeltaBox!.y < fabBox!.y + fabBox!.height &&
    lastDeltaBox!.y + lastDeltaBox!.height > fabBox!.y &&
    lastDeltaBox!.x < fabBox!.x + fabBox!.width &&
    lastDeltaBox!.x + lastDeltaBox!.width > fabBox!.x;
  expect(fabCoversLastDelta).toBe(false);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});
