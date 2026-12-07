import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const attachDiagnostics = (page: Page) => {
  const errors: string[] = [];
  const notFoundUrls: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    errors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() === 404) {
      notFoundUrls.push(res.url());
    }
  });

  return { errors, notFoundUrls };
};

const openBanks = async (page: Page) => {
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
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();
  await expect(page.locator('#tabpanel-bancos')).toBeVisible();
  await expect(page.locator('#tabpanel-bancos')).toHaveCSS('transform', 'none');
};

test('DESKTOP-22: hierarquia e primeira dobra de Contas e saldos', async ({ page }) => {
  const { errors, notFoundUrls } = attachDiagnostics(page);
  await openBanks(page);
  const panel = page.locator('#tabpanel-bancos');

  const h1 = panel.getByRole('heading', { name: 'Contas e saldos', exact: true, level: 1 });
  await expect(panel.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(h1).toBeVisible();
  await expect(
    panel.getByText('Acompanhe saldos, rendimentos e transferências entre contas.', { exact: true })
  ).toBeVisible();
  await expect(panel.getByText(/Contas Bancárias & Custódia de Liquidez|Dinheiro Parado/)).toHaveCount(0);

  const newBankBtn = panel.getByRole('button', { name: 'Nova conta', exact: true });
  const transferBtn = panel.getByRole('button', { name: 'Transferir entre contas', exact: true });
  await expect(newBankBtn).toBeVisible();
  await expect(transferBtn).toBeVisible();

  for (const btn of [newBankBtn, transferBtn]) {
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  const totalFontSize = await panel
    .getByText('R$ 4.730,50', { exact: true })
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  for (const secondaryText of ['R$ 3.450,00', 'R$ 1.280,50', '+ R$ 24,32/mês']) {
    const size = await panel
      .getByText(secondaryText, { exact: true })
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(totalFontSize).toBeGreaterThan(size);
  }

  const cdiInput = panel.getByLabel('Taxa CDI Anual (%)', { exact: true });
  await expect(cdiInput).toBeVisible();
  await expect(panel.getByText(/Estimativa mensal baseada nos saldos atuais/i)).toBeVisible();

  const newBankBox = await newBankBtn.boundingBox();
  const cdiBox = await cdiInput.boundingBox();
  expect(newBankBox).not.toBeNull();
  expect(cdiBox).not.toBeNull();
  expect(cdiBox!.y).toBeGreaterThan(newBankBox!.y + newBankBox!.height);

  const accountsHeading = panel.getByRole('heading', { name: 'Contas cadastradas', exact: true, level: 2 });
  const firstAccount = panel.getByRole('article', { name: 'Nubank', exact: true });
  const ledgerHeading = panel.getByRole('heading', { name: 'Extrato de movimentações', exact: true, level: 2 });

  await expect(accountsHeading).toBeVisible();
  await expect(firstAccount).toBeVisible();
  await expect(ledgerHeading).toBeVisible();

  const firstAccountBox = await firstAccount.boundingBox();
  const ledgerHeadingBox = await ledgerHeading.boundingBox();
  expect(firstAccountBox).not.toBeNull();
  expect(ledgerHeadingBox).not.toBeNull();
  expect(firstAccountBox!.y).toBeLessThan(700);
  expect(firstAccountBox!.y).toBeLessThan(ledgerHeadingBox!.y);

  await expect(panel.locator('table')).toHaveCount(0);

  for (const width of [1440, 1280, 1024, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  }

  expect(errors).toEqual([]);
  expect(notFoundUrls).toEqual([]);
});

test('DESKTOP-23: ações de conta, edição e transferência', async ({ page }) => {
  const { errors, notFoundUrls } = attachDiagnostics(page);
  await openBanks(page);
  const panel = page.locator('#tabpanel-bancos');

  const nubankCard = panel.getByRole('article', { name: 'Nubank', exact: true });
  const adjustBtn = nubankCard.getByRole('button', { name: 'Ajustar saldo de Nubank', exact: true });
  const editBtn = nubankCard.getByRole('button', { name: 'Editar conta Nubank', exact: true });
  const removeBtn = nubankCard.getByRole('button', { name: 'Remover conta Nubank', exact: true });

  for (const action of [adjustBtn, editBtn, removeBtn]) {
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await editBtn.focus();
  await expect(editBtn).toBeFocused();
  await page.keyboard.press('Enter');
  const nameInput = nubankCard.getByLabel('Nome da Conta', { exact: true });
  await expect(nameInput).toBeVisible();
  await nameInput.fill('Nubank Principal');
  await nubankCard.getByRole('button', { name: 'Salvar Conta', exact: true }).click();

  const renamedCard = panel.getByRole('article', { name: 'Nubank Principal', exact: true });
  await expect(renamedCard).toBeVisible();
  const renamedAdjustBtn = renamedCard.getByRole('button', {
    name: 'Ajustar saldo de Nubank Principal',
    exact: true,
  });
  await expect(renamedAdjustBtn).toBeVisible();

  await renamedAdjustBtn.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const transferBtn = panel.getByRole('button', { name: 'Transferir entre contas', exact: true });
  await transferBtn.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const itauCard = panel.getByRole('article', { name: 'Itaú Unibanco', exact: true });
  await itauCard.getByRole('button', { name: 'Remover conta Itaú Unibanco', exact: true }).click();

  await expect(transferBtn).toBeDisabled();
  await expect(transferBtn).toHaveAccessibleDescription(/duas contas/i);
  await expect(
    panel.getByText('Cadastre pelo menos duas contas para transferir saldos entre elas.', { exact: true })
  ).toBeVisible();

  expect(errors).toEqual([]);
  expect(notFoundUrls).toEqual([]);
});

test('DESKTOP-24: extrato, filtros, privacidade e valores de rendimento', async ({ page }) => {
  const { errors, notFoundUrls } = attachDiagnostics(page);
  await openBanks(page);
  const panel = page.locator('#tabpanel-bancos');

  await expect(panel.getByText('Saldo total', { exact: true })).toBeVisible();
  await expect(panel.getByText('R$ 4.730,50', { exact: true })).toBeVisible();
  await expect(panel.getByText('Rendendo no CDI', { exact: true })).toBeVisible();
  await expect(panel.getByText('R$ 3.450,00', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('Saldo sem rendimento', { exact: true })).toBeVisible();
  await expect(panel.getByText('R$ 1.280,50', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('Rendimento líquido estimado', { exact: true })).toBeVisible();
  await expect(panel.getByText('+ R$ 24,32/mês', { exact: true })).toBeVisible();
  await expect(panel.getByText('Bruto: +R$ 29,48/mês', { exact: true })).toBeVisible();
  await expect(panel.getByText(/Estimativa mensal baseada nos saldos atuais/i)).toBeVisible();

  const cdiInput = panel.getByLabel('Taxa CDI Anual (%)', { exact: true });
  await cdiInput.fill('15');
  await expect(panel.getByText('+ R$ 24,32/mês', { exact: true })).toHaveCount(0);

  const ledgerList = panel.getByRole('list', { name: 'Movimentações registradas', exact: true });
  const allFilter = panel.getByRole('button', { name: 'Todas (4)', exact: true });
  await expect(allFilter).toHaveAttribute('aria-pressed', 'true');
  await expect(ledgerList.getByRole('listitem')).toHaveCount(4);

  await panel.getByRole('button', { name: 'Entradas (2)', exact: true }).click();
  await expect(ledgerList.getByRole('listitem')).toHaveCount(2);
  await expect(ledgerList).toContainText('Projeto Freela Front-end');
  await expect(ledgerList).toContainText('Salário Líquido CLT');

  await panel.getByRole('button', { name: 'Saídas (2)', exact: true }).click();
  await expect(ledgerList.getByRole('listitem')).toHaveCount(2);
  await expect(ledgerList).toContainText('Aluguel + Condomínio');
  await expect(ledgerList).toContainText('Supermercado Mensal');

  await panel.getByRole('button', { name: 'Transferências (0)', exact: true }).click();
  await expect(panel.getByText('Nenhuma movimentação encontrada para este filtro', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Limpar filtro', exact: true }).click();
  await expect(allFilter).toHaveAttribute('aria-pressed', 'true');
  await expect(ledgerList.getByRole('listitem')).toHaveCount(4);

  await page.getByRole('button', { name: 'Ocultar saldos', exact: true }).click();
  await expect(page.locator('body')).toHaveClass(/privacy-mode/);
  const blurFilter = await panel
    .locator('.privacy-val')
    .first()
    .evaluate((el) => getComputedStyle(el).filter);
  expect(blurFilter).toContain('blur(');
  await page.getByRole('button', { name: 'Revelar saldos', exact: true }).click();
  await expect(page.locator('body')).not.toHaveClass(/privacy-mode/);

  await page.getByRole('button', { name: 'Alternar tema claro ou escuro', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(panel.getByRole('heading', { name: 'Contas e saldos', exact: true, level: 1 })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);

  expect(errors).toEqual([]);
  expect(notFoundUrls).toEqual([]);
});
