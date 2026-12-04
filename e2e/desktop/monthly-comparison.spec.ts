import { expect, test, type Page } from '@playwright/test';
import type { ExpenseItem } from '../../src/utils/financeMath';
import { createDemoSampleState, fmtBRL, formatMonthYear, STORAGE_KEY } from '../../src/utils/storage';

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

const openDesktop = async (page: Page, withHistory = true) => {
  const fixture = createDemoSampleState();
  const current = fixture.competenciaAtual;
  const previous = previousMonth(current);
  fixture.despesasPorMes[current] = [
    expense('current-food', 'Alimentação', 100),
    expense('current-transport', 'Transporte', 50),
  ];
  fixture.despesasPorMes[previous] = withHistory
    ? [
        expense('previous-food', 'Alimentação', 120),
        expense('previous-transport', 'Transporte', 80),
      ]
    : [];

  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  return { current, previous };
};

test('COMP-D01: desktop apresenta valores, redução e detalhe por categoria', async ({ page }) => {
  await openDesktop(page);
  const section = page.getByRole('region', { name: 'Comparativo de despesas' });
  await expect(section).toBeVisible();
  await expect(section.getByTestId('monthly-current-total')).toHaveText(fmtBRL(150));
  await expect(section.getByTestId('monthly-previous-total')).toHaveText(fmtBRL(200));
  await expect(section.getByTestId('monthly-delta-copy')).toContainText(
    `${fmtBRL(50)} a menos`
  );
  await expect(section.getByTestId('monthly-delta-copy')).toContainText('25,0%');

  await section.getByText('Ver variação por categoria', { exact: true }).click();
  await expect(section.getByTestId('category-Transporte')).toContainText(fmtBRL(-30));
  await expect(section.getByTestId('category-Alimentação')).toContainText(fmtBRL(-20));
});

test('COMP-D02: ausência de histórico orienta o próximo passo sem inventar variação', async ({ page }) => {
  const { previous } = await openDesktop(page, false);
  const section = page.getByRole('region', { name: 'Comparativo de despesas' });
  await expect(section).toBeVisible();
  await expect(
    section.getByText(`Ainda não há despesas em ${formatMonthYear(previous)}`, { exact: true })
  ).toBeVisible();
  await expect(section.getByText(/Use as setas de competência no topo/)).toBeVisible();
  await expect(section.getByText('Ver variação por categoria', { exact: true })).toHaveCount(0);
});
