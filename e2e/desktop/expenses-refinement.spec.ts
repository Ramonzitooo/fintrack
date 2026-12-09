import { expect, test, type Locator, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

/**
 * Razão de contraste (WCAG 2.x 1.4.3) entre a cor do texto do elemento e o fundo
 * composto por trás dele, considerando as camadas translúcidas dos contêineres.
 * O Tailwind v4 entrega cores em oklch/oklab: o canvas converte qualquer cor CSS para sRGB.
 */
const readContrast = (locator: Locator) =>
  locator.evaluate((node) => {
    const toSrgb = (cssColor: string): number[] => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d');
      if (!context) return [0, 0, 0, 1];
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = cssColor;
      context.fillRect(0, 0, 1, 1);
      const { data } = context.getImageData(0, 0, 1, 1);
      return [data[0], data[1], data[2], data[3] / 255];
    };
    const layers: number[][] = [];
    for (let current: Element | null = node; current; current = current.parentElement) {
      const [r, g, b, a] = toSrgb(getComputedStyle(current).backgroundColor);
      if (a > 0) {
        layers.push([r, g, b, a]);
        if (a >= 1) break;
      }
    }
    let base = [255, 255, 255];
    for (const [r, g, b, a] of layers.reverse()) {
      base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
    }
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.slice(0, 3).map((channel) => {
        const srgb = channel / 255;
        return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const foreground = luminance(toSrgb(getComputedStyle(node).color));
    const background = luminance(base);
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  });

const openExpenses = async (page: Page, theme: 'light' | 'dark' = 'light') => {
  const fixture = createDemoSampleState();
  await page.addInitScript(
    ({ key, state, theme }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', theme);
    },
    { key: STORAGE_KEY, state: fixture, theme }
  );
  await page.goto('/');
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  await expect(page.locator('#tabpanel-despesas')).toBeVisible();
};

test('DESKTOP-16: Despesas prioriza a operação do mês na primeira dobra', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');

  await expect(panel.getByRole('heading', { name: 'Despesas', exact: true, level: 1 })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Nova despesa', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Contas recorrentes', exact: true })).toBeVisible();
  await expect(panel.getByText(/Contas fixas são clonadas|Dê baixa com 1 clique/)).toHaveCount(0);

  const firstExpense = panel.getByTestId('expense-item').first();
  await expect(firstExpense).toBeVisible();
  const firstExpenseBox = await firstExpense.boundingBox();
  const limitsBox = await panel.getByTestId('expense-limits').boundingBox();
  const filtersBox = await panel.getByTestId('expense-filters').boundingBox();
  expect(firstExpenseBox).not.toBeNull();
  expect(limitsBox).not.toBeNull();
  expect(filtersBox).not.toBeNull();
  expect(firstExpenseBox!.y).toBeLessThan(850);
  expect(limitsBox!.x).toBeGreaterThan(filtersBox!.x + filtersBox!.width);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-17: ações secundárias ficam compactas sem perder nome ou função', async ({ page }) => {
  await openExpenses(page);
  const firstExpense = page.getByTestId('expense-item').first();
  const edit = firstExpense.getByRole('button', { name: 'Editar despesa Aluguel + Condomínio' });
  const amount = firstExpense.getByRole('button', { name: 'Ajustar valor de Aluguel + Condomínio' });
  const remove = firstExpense.getByRole('button', { name: 'Remover despesa Aluguel + Condomínio' });

  for (const action of [edit, amount, remove]) {
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBe(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await edit.click();
  await expect(firstExpense.getByLabel('Descrição', { exact: true })).toBeVisible();
  await firstExpense.getByRole('button', { name: 'Cancelar Edição', exact: true }).click();
  await expect(firstExpense.getByLabel('Descrição', { exact: true })).toHaveCount(0);

  await amount.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('DESKTOP-18: resumo, limites e filtros preservam os dados e comandos', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');

  await expect(panel.getByTestId('expense-summary').getByText('R$ 3.391,70', { exact: true })).toBeVisible();
  await expect(panel.getByRole('progressbar', { name: 'Percentual quitado das despesas do mês' })).toHaveAttribute('aria-valuenow', '76');
  await expect(panel.getByRole('heading', { name: 'Limites por categoria', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Todas (7)', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await panel.getByLabel('Buscar por descrição').fill('Energia');
  await expect(panel.getByTestId('expense-item')).toHaveCount(1);
  await expect(panel.getByTestId('expense-item')).toContainText('Energia Elétrica');
  await panel.getByLabel('Buscar por descrição').fill('');
  await panel.getByRole('button', { name: 'Pagas (3)', exact: true }).click();
  await expect(panel.getByTestId('expense-item')).toHaveCount(3);
});

test('DESKTOP-26: limites por categoria podem ser definidos, avisam quando estouram e podem ser removidos', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');
  const limites = panel.getByTestId('expense-limits');

  // Os limites do demo agora são um por categoria
  await expect(limites.getByRole('progressbar', { name: 'Consumo do limite de Alimentação' })).toBeVisible();
  await expect(limites.getByText('Teto: R$ 1.000,00', { exact: true })).toBeVisible();

  // Define um limite para uma categoria que ainda não tinha
  await limites.getByRole('button', { name: 'Definir Limite', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Categoria do limite', { exact: true }).selectOption({ label: 'Saúde' });
  await dialog.getByLabel('Limite mensal (R$)', { exact: true }).fill('200');
  await dialog.getByLabel('Cadência do limite', { exact: true }).selectOption({ label: 'Mensal (1x no mês)' });
  await dialog.getByRole('button', { name: 'Salvar Limite', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const limiteSaude = limites.getByRole('progressbar', { name: 'Consumo do limite de Saúde' });
  await expect(limiteSaude).toBeVisible();
  await expect(limites.getByText('Teto: R$ 200,00', { exact: true })).toBeVisible();

  // Uma despesa que estoura o limite avisa na hora e aparece no cartão da categoria
  await panel.getByRole('button', { name: 'Nova despesa', exact: true }).click();
  const form = page.getByRole('dialog');
  await page.fill('#exp-desc', 'Consulta no dentista');
  await page.fill('#exp-val', '250');
  await page.selectOption('#exp-cat', 'Saúde');
  await form.getByRole('button', { name: 'Registrar Gasto', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Saúde passou do limite em R$ 50,00');
  await expect(limites.getByText('Excedeu R$ 50,00', { exact: true })).toBeVisible();
  await expect(limiteSaude).toHaveAttribute('aria-valuenow', '100');

  const depoisDoGasto = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
  expect(depoisDoGasto.envelopes['Saúde']).toEqual({ total: 200, cadencia: 'mensal' });

  // Remover o limite pode ser desfeito (o toast anterior pode ainda estar saindo de cena)
  await limites.getByRole('button', { name: 'Remover limite de Saúde', exact: true }).click();
  await expect(limiteSaude).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Limite de "Saúde" removido');
  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect(limiteSaude).toBeVisible();
});

const estourarLimiteDeSaude = async (page: Page) => {
  const panel = page.locator('#tabpanel-despesas');
  const limites = panel.getByTestId('expense-limits');
  await limites.getByRole('button', { name: 'Definir Limite', exact: true }).click();
  const definicao = page.getByRole('dialog');
  await definicao.getByLabel('Categoria do limite', { exact: true }).selectOption({ label: 'Saúde' });
  await definicao.getByLabel('Limite mensal (R$)', { exact: true }).fill('200');
  await definicao.getByRole('button', { name: 'Salvar Limite', exact: true }).click();
  await expect(definicao).toHaveCount(0);

  await panel.getByRole('button', { name: 'Nova despesa', exact: true }).click();
  await page.fill('#exp-desc', 'Consulta no dentista');
  await page.fill('#exp-val', '250');
  await page.selectOption('#exp-cat', 'Saúde');
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar Gasto', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saúde passou do limite em R$ 50,00');
  return limites;
};

for (const theme of ['light', 'dark'] as const) {
  test(`DESKTOP-30 (${theme}): o texto do limite estourado mantém contraste AA sobre o cartão do limite`, async ({ page }) => {
    await openExpenses(page, theme);
    const limites = await estourarLimiteDeSaude(page);

    // Texto de 12 px exige 4,5:1 (WCAG 2.2 1.4.3)
    const status = limites.getByText('Passou do limite', { exact: true });
    await expect(status).toBeVisible();
    const contraste = await readContrast(status);
    expect(contraste).toBeGreaterThanOrEqual(4.5);
    expect(await readContrast(limites.getByText('Excedeu R$ 50,00', { exact: true }))).toBeGreaterThanOrEqual(4.5);

    // A medida é conferida nela mesma: com o texto na cor do cartão, a razão cai para perto de 1
    await status.evaluate((node) => {
      node.style.color = getComputedStyle(node.closest('[data-testid="expense-limit"]')!).backgroundColor;
    });
    expect(await readContrast(status)).toBeLessThan(1.5);
  });
}

test('DESKTOP-31: remover um limite devolve o foco para o título da seção', async ({ page }) => {
  await openExpenses(page);
  const limites = page.locator('#tabpanel-despesas').getByTestId('expense-limits');

  await limites.getByRole('button', { name: 'Remover limite de Lazer', exact: true }).click();
  await expect(limites.getByTestId('expense-limit')).toHaveCount(2);

  // O botão acionado saiu da tela junto com o cartão do limite
  await expect(limites.getByRole('heading', { name: 'Limites por categoria', exact: true })).toBeFocused();
});

test('DESKTOP-32: limite acima do teto é recusado com orientação e nada é gravado', async ({ page }) => {
  await openExpenses(page);
  const limites = page.locator('#tabpanel-despesas').getByTestId('expense-limits');
  await limites.getByRole('button', { name: 'Definir Limite', exact: true }).click();
  const definicao = page.getByRole('dialog');
  await definicao.getByLabel('Categoria do limite', { exact: true }).selectOption({ label: 'Saúde' });
  await definicao.getByLabel('Limite mensal (R$)', { exact: true }).fill('99999999999999');
  await definicao.getByRole('button', { name: 'Salvar Limite', exact: true }).click();

  // O formulário continua aberto e explica o que fazer
  await expect(definicao.getByRole('alert')).toContainText('Não foi possível salvar o limite');
  const gravado = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
  expect(gravado.envelopes['Saúde']).toBeUndefined();

  await definicao.getByLabel('Limite mensal (R$)', { exact: true }).fill('300');
  await expect(definicao.getByRole('alert')).toHaveCount(0);
  await definicao.getByRole('button', { name: 'Salvar Limite', exact: true }).click();
  await expect(definicao).toHaveCount(0);
  const corrigido = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
  expect(corrigido.envelopes['Saúde']).toEqual({ total: 300, cadencia: 'mensal' });
});

test('DESKTOP-33: parcelamento sem valor válido não é lançado e o app avisa em vez de confirmar', async ({ page }) => {
  await openExpenses(page);
  const panel = page.locator('#tabpanel-despesas');

  await panel.getByRole('button', { name: 'Nova despesa', exact: true }).click();
  const form = page.getByRole('dialog');
  await page.fill('#exp-desc', 'Assinatura anual');
  await page.fill('#exp-val', '0');
  await page.fill('#exp-parcelas', '2');
  await form.getByRole('button', { name: 'Registrar Gasto', exact: true }).click();

  // Zero dividido em parcelas não gera lançamento: o aviso não pode dizer que lançou
  await expect(page.getByRole('status')).toContainText('Não foi possível lançar o parcelamento');
  await expect(panel.getByText('Assinatura anual', { exact: false })).toHaveCount(0);
});
