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

test('DESKTOP-10: navegação se organiza por contexto sem perder os sete destinos', async ({ page }) => {
  await openDesktop(page);
  const nav = page.getByRole('tablist', { name: 'Navegação principal' });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('tab')).toHaveCount(7);

  const overview = nav.getByRole('group', { name: 'Visão geral', exact: true });
  const wealth = nav.getByRole('group', { name: 'Patrimônio e metas', exact: true });
  const routine = nav.getByRole('group', { name: 'Rotina financeira', exact: true });

  await expect(overview.getByRole('tab')).toHaveText(['Hoje']);
  await expect(wealth.getByRole('tab')).toHaveText(['Bancos & Saldos', 'Caixinhas & FIRE']);
  await expect(routine.getByRole('tab')).toHaveText([
    'Contracheque',
    'Cartões',
    'Despesas',
    'Impostos (RTC)',
  ]);

  const tools = page.getByRole('navigation', { name: 'Ferramentas e segurança', exact: true });
  await expect(tools).toBeVisible();
  await expect(tools.getByRole('button')).toHaveCount(3);
  await expect(page.locator('#tab-diagnostico')).toBeHidden();
});

test('DESKTOP-11: ferramentas da sidebar continuam acionando seus fluxos', async ({ page }) => {
  await openDesktop(page);
  const tools = page.getByRole('navigation', { name: 'Ferramentas e segurança', exact: true });

  await tools.getByRole('button', { name: 'Diagnóstico', exact: true }).click();
  await expect(page.locator('#tabpanel-diagnostico')).toBeVisible();

  await tools.getByRole('button', { name: 'Cofre', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Cofre Zero-Knowledge \(AES-256-GCM\)/ })
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await tools.getByRole('button', { name: 'Backup e dados', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Backup/ })).toBeVisible();
});

test('DESKTOP-12: primeira dobra prioriza o saldo e consolida os indicadores', async ({ page }) => {
  await openDesktop(page);
  const balance = page.getByTestId('desktop-balance-hero');
  const daily = page.getByTestId('desktop-daily-support');
  const indicators = page.getByTestId('desktop-kpi-strip');

  await expect(balance).toBeVisible();
  await expect(daily).toBeVisible();
  await expect(indicators).toBeVisible();

  const balanceBox = await balance.boundingBox();
  const dailyBox = await daily.boundingBox();
  const indicatorsBox = await indicators.boundingBox();
  expect(balanceBox).not.toBeNull();
  expect(dailyBox).not.toBeNull();
  expect(indicatorsBox).not.toBeNull();
  expect(Math.abs(balanceBox!.y - dailyBox!.y)).toBeLessThanOrEqual(2);
  expect(indicatorsBox!.y).toBeGreaterThanOrEqual(balanceBox!.y + balanceBox!.height);

  const indicatorItems = indicators.locator(':scope > div');
  await expect(indicatorItems).toHaveCount(3);
  await expect(indicatorItems.first()).toHaveCSS('border-top-left-radius', '0px');
  await expect(indicatorItems.last()).toHaveCSS('border-top-right-radius', '0px');

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});
