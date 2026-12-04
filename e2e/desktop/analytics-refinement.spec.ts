import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openDesktop = async (page: Page) => {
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
  await expect(page.locator('#tabpanel-visao-geral')).toBeVisible();
};

test('DESKTOP-13: categorias formam uma grade compacta de duas colunas', async ({ page }) => {
  await openDesktop(page);
  const section = page.getByRole('region', { name: 'Gastos por categoria', exact: true });
  await expect(section).toBeVisible();

  const list = section.getByTestId('category-list');
  const items = list.getByTestId('category-item');
  await expect(items).toHaveCount(7);

  const boxes = await items.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: Math.round(rect.x), y: Math.round(rect.y) };
    })
  );
  expect(new Set(boxes.map((box) => box.y)).size).toBe(4);
  expect(new Set(boxes.map((box) => box.x)).size).toBe(2);

  const sectionBox = await section.boundingBox();
  expect(sectionBox).not.toBeNull();
  expect(sectionBox!.height).toBeLessThan(480);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-14: ações e explicações usam linguagem direta e responsável', async ({ page }) => {
  await openDesktop(page);
  const panel = page.locator('#tabpanel-visao-geral');

  await expect(panel.getByText('Simulador de compra', { exact: true })).toBeVisible();
  await expect(panel.getByLabel('Descreva o gasto', { exact: true })).toBeVisible();
  await expect(panel.getByText('Sugestões para registrar', { exact: true })).toBeVisible();
  await expect(panel.getByText('Seu dinheiro pode render mais', { exact: true })).toBeVisible();

  await expect(panel.getByText(/Decisão Determinística|Lançamento por texto natural/)).toHaveCount(0);
  await expect(panel.getByText(/sem risco/i)).toHaveCount(0);
});

test('DESKTOP-15: total patrimonial se destaca sem competir com o título', async ({ page }) => {
  await openDesktop(page);
  const heading = page.getByRole('heading', {
    name: 'Como seu patrimônio está distribuído',
    exact: true,
  });
  await expect(heading).toBeVisible();
  const matrix = heading.locator('xpath=ancestor::div[contains(@class, "bg-white")][1]');
  const total = matrix.getByTestId('patrimony-total');
  await expect(total).toBeVisible();

  const headingBox = await heading.boundingBox();
  const totalBox = await total.boundingBox();
  expect(headingBox).not.toBeNull();
  expect(totalBox).not.toBeNull();
  expect(totalBox!.x).toBeGreaterThan(headingBox!.x + headingBox!.width);

  const valueSize = await total.locator('strong').evaluate(
    (node) => Number.parseFloat(window.getComputedStyle(node).fontSize)
  );
  expect(valueSize).toBeGreaterThanOrEqual(18);
});
