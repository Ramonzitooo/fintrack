import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openPrimary = async (page: Page, label: string) => {
  await page
    .getByTestId('mobile-primary-nav')
    .getByRole('button', { name: label, exact: true })
    .click();
};

const openToday = async (page: Page, withCriticalExpense = false) => {
  const state = createDemoSampleState();
  if (withCriticalExpense) {
    const expenses = state.despesasPorMes[state.competenciaAtual];
    const pending = expenses.find((expense) => !expense.paga);
    if (!pending) throw new Error('Fixture sem conta pendente.');
    pending.diaVencimento = new Date().getDate();
  }

  await page.addInitScript(
    ({ key, fixture }) => {
      localStorage.setItem(key, JSON.stringify(fixture));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, fixture: state }
  );
  await page.goto('/');
  await expect(page.locator('#tabpanel-visao-geral')).toBeVisible();
};

const expectBefore = async (page: Page, earlierSelector: string, laterSelector: string) => {
  const earlier = page.locator(earlierSelector).first();
  const later = page.locator(laterSelector).first();
  await expect(earlier).toBeVisible();
  await expect(later).toBeVisible();

  const followsInDom = await earlier.evaluate((node, selector) => {
    const laterNode = document.querySelector(selector);
    return Boolean(
      laterNode && node.compareDocumentPosition(laterNode) & Node.DOCUMENT_POSITION_FOLLOWING
    );
  }, laterSelector);
  expect(followsInDom, `${earlierSelector} deve preceder ${laterSelector} no DOM`).toBe(true);

  const earlierBox = await earlier.boundingBox();
  const laterBox = await later.boundingBox();
  expect(earlierBox).not.toBeNull();
  expect(laterBox).not.toBeNull();
  expect(earlierBox!.y, `${earlierSelector} deve aparecer acima de ${laterSelector}`).toBeLessThan(
    laterBox!.y
  );
};

test('HOJE-01: saldo e onboarding precedem Diária e indicadores secundários', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('#tabpanel-visao-geral');
  await expect(panel).toBeVisible();

  await expectBefore(page, '#kpiSaldoLivre', '#onboarding-checklist-heading');
  await expectBefore(page, '#onboarding-checklist-heading', '#displayDiariaSegura');
  await expectBefore(page, '#displayDiariaSegura', '#kpiPatrimonioLiquido');
});

test('HOJE-01: radar prioritário aparece entre saldo e Diária', async ({ page }) => {
  await openToday(page, true);
  await expect(page.locator('#critical-due-radar-heading')).toBeVisible();

  await expectBefore(page, '#kpiSaldoLivre', '#critical-due-radar-heading');
  await expectBefore(page, '#critical-due-radar-heading', '#displayDiariaSegura');
  await expectBefore(page, '#displayDiariaSegura', '#kpiPatrimonioLiquido');
});

test('HOJE-02: título principal usa Hoje', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('#tabpanel-visao-geral');
  await expect(panel.getByRole('heading', { name: 'Hoje', exact: true, level: 1 })).toBeVisible();
});

test('HOJE-02: cópia descreve exatamente o cálculo existente', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('#tabpanel-visao-geral');
  await expect(
    panel.getByRole('heading', { name: 'Disponível após contas pendentes', exact: true })
  ).toBeVisible();
  await expect(panel.getByText('Disponível após compromissos', { exact: false })).toHaveCount(0);
});

test('HOJE-03: IDs são únicos e valores não mudam ao sair e voltar', async ({ page }) => {
  await openToday(page);
  const panel = page.locator('#tabpanel-visao-geral');
  const selectors = ['#kpiSaldoLivre', '#kpiPatrimonioLiquido', '#displayDiariaSegura'];
  const before = await Promise.all(selectors.map((selector) => page.locator(selector).textContent()));

  const duplicateIds = await panel.locator('[id]').evaluateAll((nodes) => {
    const ids = nodes.map((node) => node.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(duplicateIds).toEqual([]);

  await openPrimary(page, 'Gastos');
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
  await openPrimary(page, 'Hoje');
  await expect(panel).toBeVisible();

  for (const [index, selector] of selectors.entries()) {
    await expect(page.locator(selector)).toHaveText(before[index] || '');
  }
});

test('HOJE-04: privacidade continua aplicada a todos os valores do Hoje', async ({ page }) => {
  await openToday(page, true);
  await openPrimary(page, 'Mais');
  await page.locator('#tabpanel-mais').getByRole('button', { name: /Ocultar saldos/i }).click();
  await openPrimary(page, 'Hoje');

  const panel = page.locator('#tabpanel-visao-geral');
  await expect(panel).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/privacy-mode/);
  const filters = await panel.locator('.privacy-val').evaluateAll((nodes) =>
    nodes.map((node) => getComputedStyle(node).filter)
  );
  expect(filters.length).toBeGreaterThan(0);
  expect(filters.every((filter) => filter === 'blur(7px)')).toBe(true);
});
