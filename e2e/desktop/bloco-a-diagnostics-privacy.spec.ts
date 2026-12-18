import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const seedDesktop = async (page: Page, state = createDemoSampleState()) => {
  await page.addInitScript(
    ({ key, payload }) => {
      localStorage.setItem(key, JSON.stringify(payload));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, payload: state }
  );
  await page.goto('/');
  await expect(page.locator('#tabpanel-visao-geral')).toBeVisible();
};

function addOneMonth(competencia: string): string {
  const [y, m] = competencia.split('-').map(Number);
  const next = new Date(y, m, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

function subtractOneMonth(competencia: string): string {
  const [y, m] = competencia.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

test('BLOCO-A-01: Diagnóstico Vivo exibe telemetria, respeita hierarquia sem pulos e abre modais', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  fixture.bancos[0].saldo = -250;

  await seedDesktop(page, fixture);

  const tools = page.getByRole('navigation', { name: 'Ferramentas e segurança', exact: true });
  await tools.getByRole('button', { name: 'Diagnóstico', exact: true }).click();

  const panel = page.locator('#tabpanel-diagnostico');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { level: 1 })).toHaveCount(1);

  const headingLevels = await panel.locator('h1, h2, h3, h4, h5, h6').evaluateAll((nodes) =>
    nodes.map((n) => Number(n.tagName.slice(1)))
  );
  expect(headingLevels.length).toBeGreaterThan(5);
  for (let i = 1; i < headingLevels.length; i += 1) {
    expect(headingLevels[i] - headingLevels[i - 1]).toBeLessThanOrEqual(1);
  }

  const quotaBar = panel.getByRole('progressbar', { name: 'Uso de armazenamento local', exact: true });
  await expect(quotaBar).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Auditoria de Integridade dos Dados', exact: true })).toBeVisible();
  await expect(panel.getByText(/1 conta com saldo negativo/)).toBeVisible();

  await panel.getByRole('button', { name: 'Configurar Cofre', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await panel.getByRole('button', { name: 'Abrir Backup', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('BLOCO-A-02: privacyMode mascara valores em aria-label de gráficos e CTAs', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const prevComp = subtractOneMonth(fixture.competenciaAtual);
  fixture.despesasPorMes[prevComp] = [
    {
      id: 'prev_1',
      moldeId: null,
      descricao: 'Mercado Anterior',
      valor: 450,
      diaVencimento: 1,
      paga: true,
      categoria: 'Alimentação',
      dataPagamento: `${prevComp}-01`,
      contaOrigem: 'Nubank',
      contaOrigemId: fixture.bancos[0]?.id ?? null,
    },
  ];

  await seedDesktop(page, fixture);

  // Preenche compra desejada para exibir o CTA dinâmico
  await page.locator('#pocket-buy-amount').fill('250');
  const buyCta = page.getByRole('button', { name: /Registrar esta compra/ });
  await expect(buyCta).toBeVisible();
  await expect(buyCta.locator('.privacy-val')).toContainText('250,00');

  // Ativa o Modo Privacidade no cabeçalho
  await page.getByRole('button', { name: 'Ocultar saldos', exact: true }).click();
  await expect(page.locator('body')).toHaveClass(/privacy-mode/);

  await expect(buyCta).toHaveAttribute('aria-label', 'Registrar esta compra (valor oculto)');

  const visaoPanel = page.locator('#tabpanel-visao-geral');
  const payQuickButton = visaoPanel.locator('button[aria-label^="Pagar "]').first();
  if ((await payQuickButton.count()) > 0) {
    await expect(payQuickButton).toHaveAttribute('aria-label', /\(valor oculto\)$/);
  }
  const categoryItem = visaoPanel.getByTestId('category-item').first();
  await expect(categoryItem).toHaveAttribute('aria-label', /\(valor oculto\)$/);

  const variationSpan = visaoPanel.locator('[aria-label^="Variação de"]').first();
  if ((await variationSpan.count()) > 0) {
    await expect(variationSpan).toHaveAttribute('aria-label', 'Variação de valor oculto');
  }

  // Checa SVG CashflowForecastCard em Despesas
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const cashflowChart = page
    .locator('#tabpanel-despesas')
    .locator('svg[role="img"][aria-label*="Projeção de fluxo de caixa"]');
  await expect(cashflowChart).toHaveAttribute('aria-label', /Valores ocultos pelo modo privacidade/);
  // Os botões de mês do mesmo card também não podem ler valores
  const cardFluxo = page.locator('#tabpanel-despesas').locator('section[aria-labelledby="cashflow-forecast-heading"]');
  await expect(cardFluxo.getByRole('button', { name: /R\$\s*[\d.]+,\d{2}/ })).toHaveCount(0);
  await expect(
    cardFluxo.getByRole('button', { name: /Valores ocultos pelo modo privacidade/ })
  ).not.toHaveCount(0);

  // Checa SVG FIRE em Caixinhas & FIRE com simulação ativa
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Caixinhas & FIRE', exact: true })
    .click();
  const goalsPanel = page.locator('#tabpanel-caixinhas');
  await goalsPanel.getByRole('button', { name: /\+\s*R\$\s*500,00/ }).click();
  const fireChart = goalsPanel.locator('svg[role="img"][aria-label*="FIRE em 20 anos"]');
  await expect(fireChart).toHaveAttribute('aria-label', /valor oculto pelo modo privacidade/);

  // Desativa Modo Privacidade e confirma retorno dos valores em ARIA
  await page.getByRole('button', { name: 'Revelar saldos', exact: true }).click();
  await expect(page.locator('body')).not.toHaveClass(/privacy-mode/);
  await expect(fireChart).toHaveAttribute('aria-label', /500,00/);

  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Hoje', exact: true })
    .click();
  await page.locator('#pocket-buy-amount').fill('250');
  await expect(buyCta).toHaveAttribute('aria-label', /R\$\s*250,00/);
  await expect(visaoPanel.getByTestId('category-item').first()).toHaveAttribute('aria-label', /R\$/);
  if ((await payQuickButton.count()) > 0) {
    await expect(payQuickButton).toHaveAttribute('aria-label', /R\$/);
  }
});

test('BLOCO-A-03: Receita Extra respeita a competência ativa selecionada', async ({ page }) => {
  const fixture = createDemoSampleState();
  const nextComp = addOneMonth(fixture.competenciaAtual);

  await seedDesktop(page, fixture);

  const switcher = page.getByRole('group', { name: 'Seletor global de competência', exact: true });
  await switcher.getByRole('button', { name: 'Próximo mês', exact: true }).click();

  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();

  await page.locator('#extra-income-desc').fill('Bonus Futuro');
  await page.locator('#extra-income-val').fill('750,50');
  await page
    .locator('#tabpanel-despesas')
    .getByRole('button', { name: 'Adicionar Receita', exact: true })
    .click();

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
  const extras = stored?.receitasPorMes?.[nextComp] ?? [];
  const added = extras.find((item: { descricao: string }) => item.descricao === 'Bonus Futuro');
  expect(added).toBeDefined();
  expect(added.data.startsWith(`${nextComp}-`)).toBe(true);
  expect(added.valor).toBe(750.5);
});
