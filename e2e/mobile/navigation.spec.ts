import { expect, test, type Page } from '@playwright/test';

const primaryNav = (page: Page) => page.getByTestId('mobile-primary-nav');

const openPrimary = async (page: Page, label: string) => {
  await primaryNav(page).getByRole('button', { name: label, exact: true }).click();
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();
});

test('NAV-01/02/04: cinco destinos, sem overflow e com alvos de 48 px', async ({ page }) => {
  const nav = primaryNav(page);
  await expect(nav).toBeVisible();
  await expect(nav).toHaveAttribute('aria-label', 'Navegação principal');
  await expect(nav.getByRole('button')).toHaveCount(5);

  for (const label of ['Hoje', 'Gastos', 'Planejar', 'Patrimônio', 'Mais']) {
    const destination = nav.getByRole('button', { name: label, exact: true });
    await expect(destination).toBeVisible();
    const box = await destination.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }

  const dimensions = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test('NAV-03/05/06: todas as seções permanecem alcançáveis', async ({ page }) => {
  const nav = primaryNav(page);
  await expect(nav.getByRole('button', { name: 'Hoje', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );

  await openPrimary(page, 'Gastos');
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Gastos', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );

  const gastosNav = page.getByRole('navigation', { name: 'Navegação de Gastos' });
  await gastosNav.getByRole('button', { name: 'Cartões', exact: true }).click();
  await expect(page.locator('#tabpanel-cartoes')).toBeVisible();

  await openPrimary(page, 'Planejar');
  await expect(page.locator('#tabpanel-caixinhas')).toBeVisible();
  await openPrimary(page, 'Patrimônio');
  await expect(page.locator('#tabpanel-bancos')).toBeVisible();

  await openPrimary(page, 'Mais');
  const more = page.locator('#tabpanel-mais');
  await expect(more).toBeVisible();
  await expect(more.getByRole('heading', { name: 'Mais', exact: true })).toBeVisible();

  for (const [label, panel] of [
    ['Contracheque', 'contracheque'],
    ['Impostos', 'impostos'],
    ['Diagnóstico', 'diagnostico'],
  ] as const) {
    await more.getByRole('button', { name: new RegExp(label) }).click();
    await expect(page.locator(`#tabpanel-${panel}`)).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Mais', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await openPrimary(page, 'Mais');
    await expect(more).toBeVisible();
  }

  await openPrimary(page, 'Hoje');
  await expect(page.locator('#tabpanel-visao-geral')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Hoje', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
});

test('NAV-06: Mais mantém ações e ferramentas atuais acessíveis', async ({ page }) => {
  await openPrimary(page, 'Mais');
  const more = page.locator('#tabpanel-mais');

  for (const label of [
    'Lançamento Rápido',
    'Ocultar saldos',
    'Tema claro ou escuro',
    'Cofre Zero-Knowledge',
    'Backup e Dados',
  ]) {
    await expect(more.getByRole('button', { name: new RegExp(label, 'i') })).toBeVisible();
  }

  const privacy = more.getByRole('button', { name: /Ocultar saldos/i });
  await privacy.click();
  await expect(more.getByRole('button', { name: /Revelar saldos/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('NAV-07: última subseção sobrevive à troca de destino', async ({ page }) => {
  await openPrimary(page, 'Gastos');
  await page
    .getByRole('navigation', { name: 'Navegação de Gastos' })
    .getByRole('button', { name: 'Cartões', exact: true })
    .click();
  await openPrimary(page, 'Planejar');
  await openPrimary(page, 'Gastos');
  await expect(page.locator('#tabpanel-cartoes')).toBeVisible();

  await openPrimary(page, 'Mais');
  await page.locator('#tabpanel-mais').getByRole('button', { name: /Contracheque/ }).click();
  await openPrimary(page, 'Hoje');
  await openPrimary(page, 'Mais');
  await expect(page.locator('#tabpanel-contracheque')).toBeVisible();

  await openPrimary(page, 'Mais');
  await expect(page.locator('#tabpanel-mais')).toBeVisible();
});

test('NAV-08: filtros de Despesas sobrevivem à desmontagem da tela', async ({ page }) => {
  await openPrimary(page, 'Gastos');
  await page.getByLabel('Buscar por descrição').fill('Conta fictícia');
  await page.locator('#exp-category-filter').selectOption('Moradia');
  const pending = page.getByRole('button', { name: /^Pendentes \(\d+\)$/ });
  await pending.click();
  await expect(pending).toHaveAttribute('aria-pressed', 'true');

  await openPrimary(page, 'Patrimônio');
  await openPrimary(page, 'Gastos');

  await expect(page.getByLabel('Buscar por descrição')).toHaveValue('Conta fictícia');
  await expect(page.locator('#exp-category-filter')).toHaveValue('Moradia');
  await expect(page.getByRole('button', { name: /^Pendentes \(\d+\)$/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('NAV-09: strip tablet e navegação desktop são preservadas', async ({ page }) => {
  const mobile = primaryNav(page);
  const strip = page.getByRole('tablist', { name: 'Seções do aplicativo' });
  const desktop = page.getByRole('tablist', { name: 'Navegação principal' });

  await expect(mobile).toBeVisible();
  await expect(strip).toBeHidden();
  await expect(desktop).toBeHidden();

  await page.setViewportSize({ width: 768, height: 900 });
  await expect(mobile).toBeHidden();
  await expect(strip).toBeVisible();
  await expect(desktop).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(mobile).toBeHidden();
  await expect(strip).toBeVisible();
  await expect(desktop).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(mobile).toBeHidden();
  await expect(strip).toBeHidden();
  await expect(desktop).toBeVisible();
});

test('UI-01: FAB abre Novo gasto sem colidir com a barra', async ({ page }) => {
  const navBox = await primaryNav(page).boundingBox();
  const fab = page.getByRole('button', { name: 'Registrar novo gasto', exact: true });
  const fabBox = await fab.boundingBox();

  expect(navBox).not.toBeNull();
  expect(fabBox).not.toBeNull();
  expect(fabBox!.y + fabBox!.height).toBeLessThanOrEqual(navBox!.y);

  await fab.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
