import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const desktopNav = (page: Page) => page.getByRole('tablist', { name: 'Navegação principal' });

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

test('DESKTOP-01: rail vertical mantém sete destinos e navegação funcional', async ({ page }) => {
  await openDesktop(page);
  const nav = desktopNav(page);
  await expect(nav).toBeVisible();
  await expect(nav).toHaveAttribute('aria-orientation', 'vertical');

  const tabs = nav.getByRole('tab');
  await expect(tabs).toHaveCount(7);
  for (const label of [
    'Hoje',
    'Bancos & Saldos',
    'Caixinhas & FIRE',
    'Contracheque',
    'Cartões',
    'Despesas',
    'Impostos (RTC)',
  ]) {
    await expect(nav.getByRole('tab', { name: label, exact: true })).toBeVisible();
  }

  const navBox = await nav.boundingBox();
  const mainBox = await page.locator('#main-content').boundingBox();
  const firstTabBox = await tabs.first().boundingBox();
  const lastTabBox = await tabs.last().boundingBox();
  expect(navBox).not.toBeNull();
  expect(mainBox).not.toBeNull();
  expect(firstTabBox).not.toBeNull();
  expect(lastTabBox).not.toBeNull();
  expect(navBox!.x + navBox!.width).toBeLessThanOrEqual(mainBox!.x);
  expect(lastTabBox!.y).toBeGreaterThan(firstTabBox!.y + firstTabBox!.height);

  await nav.getByRole('tab', { name: 'Despesas', exact: true }).click();
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
});

test('DESKTOP-02: tablet largo preserva a faixa e aproxima o H1 do topo', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await openDesktop(page);

  await expect(page.getByRole('tablist', { name: 'Seções do aplicativo' })).toBeVisible();
  await expect(desktopNav(page)).toBeHidden();
  const heading = page.locator('#main-content').getByRole('heading', { name: 'Hoje', exact: true, level: 1 });
  await expect(heading).toBeVisible();
  const box = await heading.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeLessThan(220);
});

test('DESKTOP-03: Saldo e Diária formam a primeira grade 7/5 sem overflow', async ({ page }) => {
  await openDesktop(page);
  const balance = page.locator('#kpiSaldoLivre');
  const daily = page.locator('#displayDiariaSegura');
  await expect(balance).toBeVisible();
  await expect(daily).toBeVisible();

  const balanceSection = await balance.evaluate((node) => {
    const rect = node.closest('section')!.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  });
  const dailySection = await daily.evaluate((node) => {
    const rect = node.closest('section')!.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  });

  expect(Math.abs(balanceSection.y - dailySection.y)).toBeLessThanOrEqual(2);
  expect(balanceSection.x + balanceSection.width).toBeLessThanOrEqual(dailySection.x);
  expect(balanceSection.width / dailySection.width).toBeGreaterThan(1.35);
  expect(balanceSection.width / dailySection.width).toBeLessThan(1.5);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-04: IDs únicos e KPIs inalterados ao sair e voltar', async ({ page }) => {
  await openDesktop(page);
  const nav = desktopNav(page);
  await expect(nav).toBeVisible();
  const panel = page.locator('#tabpanel-visao-geral');
  const selectors = ['#kpiSaldoLivre', '#displayDiariaSegura', '#kpiPatrimonioLiquido'];
  const before = await Promise.all(selectors.map((selector) => page.locator(selector).textContent()));

  const duplicateIds = await panel.locator('[id]').evaluateAll((nodes) => {
    const ids = nodes.map((node) => node.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(duplicateIds).toEqual([]);

  await nav.getByRole('tab', { name: 'Despesas', exact: true }).click();
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
  await nav.getByRole('tab', { name: 'Hoje', exact: true }).click();
  await expect(panel).toBeVisible();

  for (const [index, selector] of selectors.entries()) {
    await expect(page.locator(selector)).toHaveText(before[index] || '');
  }
});

test('DESKTOP-05: teclado vertical e reduced motion no indicador ativo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDesktop(page);
  const nav = desktopNav(page);
  const today = nav.getByRole('tab', { name: 'Hoje', exact: true });
  const banks = nav.getByRole('tab', { name: 'Bancos & Saldos', exact: true });

  await today.focus();
  await page.keyboard.press('ArrowDown');
  await expect(banks).toHaveAttribute('aria-selected', 'true');
  await expect(banks).toBeFocused();
  await expect(page.locator('#tabpanel-bancos')).toBeVisible();

  const indicator = banks.locator('span.absolute').first();
  await expect(indicator).toBeVisible();
  await expect(indicator).toHaveCSS('transform', 'none');

  await page.keyboard.press('ArrowUp');
  await expect(today).toHaveAttribute('aria-selected', 'true');
  await expect(today).toBeFocused();
});

test('DESKTOP-06: cada seção principal tem exatamente um H1 visível', async ({ page }) => {
  await openDesktop(page);
  const nav = desktopNav(page);
  const destinations = [
    ['Hoje', 'visao-geral'],
    ['Bancos & Saldos', 'bancos'],
    ['Caixinhas & FIRE', 'caixinhas'],
    ['Contracheque', 'contracheque'],
    ['Cartões', 'cartoes'],
    ['Despesas', 'despesas'],
    ['Impostos (RTC)', 'impostos'],
  ] as const;

  for (const [label, id] of destinations) {
    await nav.getByRole('tab', { name: label, exact: true }).click();
    const panel = page.locator(`#tabpanel-${id}`);
    await expect(panel).toBeVisible();
    if (id === 'impostos') {
      await expect(
        panel.getByRole('heading', { name: /Impostos & Reforma Tributária/, level: 1 })
      ).toBeVisible();
    }
    await expect(panel.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(panel.getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('DESKTOP-07: Extrato e Conciliação dividem a mesma linha em 5/7', async ({ page }) => {
  await openDesktop(page);
  const recent = page.locator('#recent-ledger-heading');
  const matrix = page.getByRole('heading', { name: /Como seu patrimônio está distribuído/ });
  await expect(recent).toBeVisible();
  await expect(matrix).toBeVisible();

  const recentBox = await recent.evaluate((node) => {
    const rect = node.closest('section')!.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  });
  const matrixBox = await matrix.evaluate((node) => {
    const rect = node.closest('div.bg-white')!.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  });

  expect(Math.abs(recentBox.y - matrixBox.y)).toBeLessThanOrEqual(2);
  expect(recentBox.x + recentBox.width).toBeLessThanOrEqual(matrixBox.x);
  expect(recentBox.width / matrixBox.width).toBeGreaterThan(0.66);
  expect(recentBox.width / matrixBox.width).toBeLessThan(0.77);

  await page.setViewportSize({ width: 1280, height: 1000 });
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-08: 50/30/20 e Radar do dia formam 7/5 e reduzem a rolagem', async ({ page }) => {
  await openDesktop(page);
  const budget = page.getByRole('heading', { name: /Orçamento 50\/30\/20 do mês/ });
  const cardRadar = page.getByText('Melhor cartão para comprar hoje', { exact: true });
  await expect(budget).toBeVisible();
  await expect(cardRadar).toBeVisible();

  const budgetBox = await budget.evaluate((node) => {
    const rect = node.closest('div.bg-white')!.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  });
  const radar = await cardRadar.evaluate((node) => {
    const grid = node.closest('div.grid')!;
    const rect = grid.getBoundingClientRect();
    const cards = Array.from(grid.children).map((child) => {
      const card = child.getBoundingClientRect();
      return { x: card.x, y: card.y, height: card.height };
    });
    return { x: rect.x, y: rect.y, width: rect.width, cards };
  });

  expect(Math.abs(budgetBox.y - radar.y)).toBeLessThanOrEqual(2);
  expect(budgetBox.x + budgetBox.width).toBeLessThanOrEqual(radar.x);
  expect(budgetBox.width / radar.width).toBeGreaterThan(1.35);
  expect(budgetBox.width / radar.width).toBeLessThan(1.5);
  expect(radar.cards).toHaveLength(2);
  expect(radar.cards[1].y).toBeGreaterThan(radar.cards[0].y + radar.cards[0].height);
  expect(Math.abs(radar.cards[0].x - radar.cards[1].x)).toBeLessThanOrEqual(2);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewport);
  // O teto cobre a grade 7/5 e as seções "Projeção" e "Próximos pagamentos", que entraram
  // depois do teto original de 3000 e ocupam cerca de 270 px. A página mede 3115 px no
  // Windows, com a fonte de fallback do sistema; a folga até 3300 absorve a diferença de
  // métricas de fonte entre plataformas sem esconder uma seção nova empilhada sem revisão.
  expect(dimensions.documentHeight).toBeLessThan(3300);
});

test('DESKTOP-09: blocos analíticos usam títulos H2 consistentes', async ({ page }) => {
  await openDesktop(page);
  const panel = page.locator('#tabpanel-visao-geral');
  for (const name of [
    'Como seu patrimônio está distribuído',
    'Gastos por categoria',
    'Caixinhas e projeção das metas',
    'Orçamento 50/30/20 do mês',
    'Melhor cartão para comprar hoje',
    'Independência financeira (FIRE)',
  ]) {
    await expect(panel.getByRole('heading', { name, exact: true, level: 2 })).toBeVisible();
  }
});
