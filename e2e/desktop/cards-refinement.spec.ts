import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';
import { getCardInvoiceDates } from '../../src/utils/financeMath';

const readStoredState = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);

const competenciaDaFatura = (diaCorte: number, diaVencimento: number) => {
  const { dueDate } = getCardInvoiceDates(diaCorte, diaVencimento, new Date());
  return `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}`;
};

const openCards = async (page: Page) => {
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
    .getByRole('tab', { name: 'Cartões', exact: true })
    .click();
  await expect(page.locator('#tabpanel-cartoes')).toBeVisible();
};

test('DESKTOP-19: Cartões prioriza faturas e limites antes do simulador', async ({ page }) => {
  await openCards(page);
  const panel = page.locator('#tabpanel-cartoes');

  await expect(panel.getByRole('heading', { name: 'Cartões', exact: true, level: 1 })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Novo cartão', exact: true })).toBeVisible();
  await expect(panel.getByText(/Cartões de Crédito, Faturas|Janela de Prazo/)).toHaveCount(0);

  const firstCard = panel.getByTestId('card-item').first();
  const simulator = panel.getByTestId('purchase-simulator');
  await expect(firstCard).toBeVisible();
  await expect(simulator).toBeVisible();
  await expect(panel.getByTestId('cards-summary')).toBeVisible();

  const firstCardBox = await firstCard.boundingBox();
  const simulatorBox = await simulator.boundingBox();
  expect(firstCardBox).not.toBeNull();
  expect(simulatorBox).not.toBeNull();
  expect(firstCardBox!.y).toBeLessThan(700);
  expect(firstCardBox!.y).toBeLessThan(simulatorBox!.y);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('DESKTOP-20: ações compactas preservam nomes acessíveis e fluxos', async ({ page }) => {
  await openCards(page);
  const firstCard = page.getByTestId('card-item').first();
  const edit = firstCard.getByRole('button', { name: 'Editar cartão Nubank Ultravioleta', exact: true });
  const remove = firstCard.getByRole('button', { name: 'Remover cartão Nubank Ultravioleta', exact: true });
  const invoice = firstCard.getByRole('button', { name: 'Atualizar fatura', exact: true });

  for (const action of [edit, remove]) {
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBe(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await expect(firstCard.getByRole('progressbar', { name: 'Uso do limite de Nubank Ultravioleta' })).toHaveAttribute(
    'aria-valuenow',
    '12'
  );
  await expect(invoice).toBeVisible();

  await edit.click();
  await expect(firstCard.getByLabel('Nome do Cartão', { exact: true })).toBeVisible();
  await firstCard.getByRole('button', { name: 'Cancelar Edição', exact: true }).click();
  await expect(firstCard.getByLabel('Nome do Cartão', { exact: true })).toHaveCount(0);

  await invoice.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('DESKTOP-21: resumo e simulador mantêm valores e interações com linguagem direta', async ({ page }) => {
  await openCards(page);
  const panel = page.locator('#tabpanel-cartoes');
  const summary = panel.getByTestId('cards-summary');

  await expect(summary.getByText('Faturas abertas', { exact: true })).toBeVisible();
  await expect(summary.getByText('R$ 1.420,80', { exact: true })).toBeVisible();
  await expect(summary.getByText('Limite disponível', { exact: true })).toBeVisible();
  await expect(summary.getByText('R$ 10.579,20', { exact: true })).toBeVisible();
  await expect(summary.getByText('Maior prazo', { exact: true })).toBeVisible();

  await expect(panel.getByRole('heading', { name: 'À vista ou parcelado?', exact: true, level: 2 })).toBeVisible();
  await expect(panel.getByText('Veredito Matemático Auditado', { exact: true })).toHaveCount(0);

  const result = panel.getByTestId('purchase-simulation-result');
  await expect(result).toBeVisible();
  await expect(result.getByText('Resultado da simulação', { exact: true })).toBeVisible();
  const before = await result.innerText();

  await panel.getByLabel('Valor da compra (R$)', { exact: true }).fill('2000');
  await panel.getByLabel('Desconto à vista (%)', { exact: true }).fill('20');
  await expect.poll(() => result.innerText()).not.toBe(before);
  await expect(result).toContainText('Desconto de equilíbrio');
});

test('DESKTOP-22: compra lançada no cartão alimenta a fatura calculada sem debitar o banco', async ({ page }) => {
  await openCards(page);
  const panel = page.locator('#tabpanel-cartoes');
  const saldosAntes = ((await readStoredState(page))?.bancos ?? []).map((b: { saldo: number }) => b.saldo);

  // Sem compras lançadas, o cartão explica o que fazer e já abre o formulário com ele selecionado
  const cartaoVazio = panel.getByTestId('card-item').first();
  await expect(cartaoVazio.getByText('Nenhuma compra lançada neste cartão', { exact: true })).toBeVisible();
  await cartaoVazio.getByRole('button', { name: 'Registrar Compra no Cartão', exact: true }).click();
  const dialogDoCartao = page.getByRole('dialog');
  await expect(dialogDoCartao.getByLabel('Forma de pagamento', { exact: true })).toHaveValue('card_demo_nubank');
  await expect(dialogDoCartao.getByRole('heading', { name: 'Registrar Compra no Cartão', exact: true })).toBeVisible();
  await dialogDoCartao.getByRole('button', { name: 'Cancelar Lançamento', exact: true }).click();
  await expect(dialogDoCartao).toHaveCount(0);

  // Abrindo pelo caminho normal, nenhum cartão vem pré-selecionado
  await page.getByRole('button', { name: 'Registrar Gasto', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Forma de pagamento', { exact: true })).toHaveValue('');
  await dialog
    .getByLabel('Forma de pagamento', { exact: true })
    .selectOption({ label: 'Cartão de crédito: Nubank Ultravioleta' });
  await expect(dialog.locator('#exp-paga')).toHaveCount(0);
  await expect(dialog.locator('#exp-dia')).toHaveCount(0);
  await expect(dialog.locator('#exp-compra')).toBeVisible();
  await page.fill('#exp-desc', 'Janta no restaurante');
  await page.fill('#exp-val', '85,90');
  await dialog.getByRole('button', { name: 'Registrar Compra', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const cartao = panel.getByTestId('card-item').first();
  await expect(cartao.getByText('1 compra lançada', { exact: false })).toBeVisible();
  const listaDaFatura = cartao.getByRole('list', {
    name: 'Compras na fatura aberta de Nubank Ultravioleta',
  });
  await expect(listaDaFatura.getByText('Janta no restaurante', { exact: true })).toBeVisible();
  await expect(listaDaFatura.getByText('R$ 85,90', { exact: true })).toBeVisible();
  await expect(cartao.getByText('Sem lançamento: R$ 1.334,90', { exact: true })).toBeVisible();
  await expect(
    cartao.getByRole('progressbar', { name: 'Uso do limite de Nubank Ultravioleta' })
  ).toHaveAttribute('aria-valuenow', '12');

  const state = await readStoredState(page);
  const competencia = competenciaDaFatura(10, 17);
  const compra = state.despesasPorMes[competencia].find((d: { descricao: string }) => d.descricao === 'Janta no restaurante');
  expect(compra).toMatchObject({ cartaoId: 'card_demo_nubank', diaVencimento: 17, paga: false });
  expect(state.bancos.map((b: { saldo: number }) => b.saldo)).toEqual(saldosAntes);
});

test('DESKTOP-23: Ctrl+K com "cartão" vincula direto quando há um único cartão', async ({ page }) => {
  await openCards(page);
  const hoje = new Date();
  const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

  await page.keyboard.press('Control+k');
  await page.locator('#cmdk-search-input').fill('janta 80 cartão');
  await page.locator('#cmdk-opt-quick-expense-nlp').click();

  const state = await readStoredState(page);
  const competencia = competenciaDaFatura(10, 17);
  const compra = state.despesasPorMes[competencia].find((d: { descricao: string }) => d.descricao.toLowerCase().includes('janta'));
  expect(compra).toMatchObject({
    cartaoId: 'card_demo_nubank',
    diaVencimento: 17,
    paga: false,
    dataCompra: hojeIso,
  });
});

test('DESKTOP-24: Ctrl+K com "cartão" oferece um lançamento por cartão quando há mais de um', async ({ page }) => {
  const fixture = createDemoSampleState();
  fixture.cartoes.push({
    id: 'card_demo_inter',
    nome: 'Inter Gold',
    diaCorte: 5,
    diaVencimento: 12,
    beneficio: 'Milhas',
    limiteTotal: 6000,
    faturaAtual: 0,
  });
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');

  await page.keyboard.press('Control+k');
  await page.locator('#cmdk-search-input').fill('janta 80 cartão');
  await expect(page.locator('#cmdk-opt-quick-expense-nlp')).toContainText('Nubank Ultravioleta');
  await page.locator('#cmdk-opt-quick-expense-nlp-card_demo_inter').click();

  const state = await readStoredState(page);
  const competencia = competenciaDaFatura(5, 12);
  const compra = state.despesasPorMes[competencia].find((d: { descricao: string }) => d.descricao.toLowerCase().includes('janta'));
  expect(compra).toMatchObject({ cartaoId: 'card_demo_inter', diaVencimento: 12, paga: false });
});

const seedState = async (page: Page, state: unknown) => {
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state }
  );
  await page.goto('/');
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Cartões', exact: true })
    .click();
  await expect(page.locator('#tabpanel-cartoes')).toBeVisible();
};

test('DESKTOP-25: pagar a fatura fechada debita a conta uma única vez e o desfazer restaura tudo', async ({ page }) => {
  const fixture = createDemoSampleState();
  const banco = fixture.bancos[0];
  const compraNaFatura = (id: string, descricao: string, valor: number) => ({
    id,
    moldeId: null,
    descricao,
    valor,
    diaVencimento: 17,
    paga: false,
    categoria: 'Lazer',
    dataPagamento: null,
    contaOrigem: null,
    contaOrigemId: null,
    cartaoId: 'card_demo_nubank',
    dataCompra: '2020-02-20',
  });
  fixture.despesasPorMes['2020-03'] = [
    compraNaFatura('fat_1', 'Assinatura antiga', 250),
    compraNaFatura('fat_2', 'Compra parcelada', 50.5),
    { ...compraNaFatura('fora_1', 'Fora da fatura', 999), cartaoId: null },
  ];
  const saldoAntes = banco.saldo;
  const lancamentosAntes = fixture.movimentacoes.length;
  await seedState(page, fixture);

  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  await expect(cartao.getByText(/Fatura a pagar/)).toContainText('R$ 300,50');
  await cartao.getByRole('button', { name: 'Pagar fatura de Nubank Ultravioleta', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Pagar fatura do cartão', exact: true })).toBeVisible();
  await expect(dialog.getByText('R$ 300,50', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Compras desta fatura' })).toContainText('Assinatura antiga');
  await dialog.getByRole('button', { name: 'Pagar Fatura', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cartao.getByText(/Fatura a pagar/)).toHaveCount(0);

  const pago = await readStoredState(page);
  const [primeira, segunda, fora] = pago.despesasPorMes['2020-03'];
  expect(primeira).toMatchObject({ paga: true, contaOrigemId: banco.id });
  expect(segunda).toMatchObject({ paga: true, contaOrigemId: banco.id });
  expect(fora.paga).toBe(false);
  expect(pago.bancos.find((b: { id: string }) => b.id === banco.id).saldo).toBeCloseTo(saldoAntes - 300.5, 2);

  const lancamentosDaFatura = pago.movimentacoes.filter((m: { descricao: string }) =>
    m.descricao.startsWith('Fatura Nubank Ultravioleta')
  );
  expect(lancamentosDaFatura).toHaveLength(1);
  expect(lancamentosDaFatura[0]).toMatchObject({
    tipo: 'despesa_paga',
    valor: 300.5,
    direcao: 'saida',
    contaNome: banco.nome,
  });
  expect(pago.movimentacoes).toHaveLength(lancamentosAntes + 1);

  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  const restaurado = await readStoredState(page);
  expect(restaurado.bancos.find((b: { id: string }) => b.id === banco.id).saldo).toBe(saldoAntes);
  expect(restaurado.despesasPorMes['2020-03'].every((d: { paga: boolean }) => d.paga === false)).toBe(true);
  expect(restaurado.movimentacoes).toHaveLength(lancamentosAntes);
  await expect(cartao.getByText(/Fatura a pagar/)).toContainText('R$ 300,50');
});

// O botão de envio é localizado pelo tipo: o rótulo (Gasto x Compra) é coberto pelo INVOICE-02
const enviarFormularioDeCompra = (page: Page) =>
  page.getByRole('dialog').locator('button[type="submit"]').click();

const registrarPrimeiraCompraNoCartao = async (page: Page) => {
  await page.getByTestId('card-item').first().getByRole('button', { name: 'Registrar Compra no Cartão', exact: true }).click();
  await page.fill('#exp-desc', 'Janta no restaurante');
  await page.fill('#exp-val', '85,90');
  await enviarFormularioDeCompra(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

const contarDespesas = (state: { despesasPorMes: Record<string, unknown[]> } | null) =>
  Object.values(state?.despesasPorMes ?? {}).reduce((total, lista) => total + lista.length, 0);

test('DESKTOP-26: corrigir o dia de vencimento do cartão não tira da fatura as compras já lançadas', async ({ page }) => {
  await openCards(page);
  await registrarPrimeiraCompraNoCartao(page);

  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  const listaDaFatura = cartao.getByRole('list', { name: 'Compras na fatura aberta de Nubank Ultravioleta' });
  await expect(listaDaFatura.getByText('Janta no restaurante', { exact: true })).toBeVisible();

  // O dia de vencimento foi digitado errado no cadastro: o usuário corrige de 17 para 12
  await cartao.getByRole('button', { name: 'Editar cartão Nubank Ultravioleta', exact: true }).click();
  await cartao.getByLabel('Dia de Vencimento', { exact: true }).fill('12');
  await cartao.getByRole('button', { name: 'Salvar Cartão', exact: true }).click();
  await expect(cartao.getByText('Vencimento: dia', { exact: false })).toContainText('12');

  // A compra continua na fatura em abertura, que agora vence no dia corrigido
  await expect(listaDaFatura.getByText('Janta no restaurante', { exact: true })).toBeVisible();
  await expect(cartao.getByText('1 compra lançada', { exact: false })).toBeVisible();
  await expect(cartao.getByText(/Fatura a pagar/)).toHaveCount(0);
});

test('DESKTOP-27: pagar a fatura devolve o foco para o cartão quando o botão de pagar sai da tela', async ({ page }) => {
  const fixture = createDemoSampleState();
  fixture.despesasPorMes['2020-03'] = [
    {
      id: 'fat_unica',
      moldeId: null,
      descricao: 'Compra antiga',
      valor: 120,
      diaVencimento: 17,
      paga: false,
      categoria: 'Lazer',
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
      cartaoId: 'card_demo_nubank',
      dataCompra: '2020-02-20',
    },
  ];
  await seedState(page, fixture);

  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  await cartao.getByRole('button', { name: 'Pagar fatura de Nubank Ultravioleta', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pagar Fatura', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(cartao.getByText(/Fatura a pagar/)).toHaveCount(0);

  // O botão "Pagar Fatura" desmontou com a fatura paga: o foco vai para o título do cartão
  await expect(cartao.getByRole('heading', { level: 2 })).toBeFocused();
});

test('DESKTOP-28: registrar a primeira compra pelo cartão devolve o foco para o cartão', async ({ page }) => {
  await openCards(page);
  await registrarPrimeiraCompraNoCartao(page);

  // O aviso de "nenhuma compra lançada", que continha o botão acionado, saiu da tela
  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  await expect(cartao.getByRole('heading', { level: 2 })).toBeFocused();
});

test('DESKTOP-29: valor acima do teto é recusado no formulário e nada é lançado', async ({ page }) => {
  await openCards(page);
  const totalAntes = contarDespesas(await readStoredState(page));

  await page.getByTestId('card-item').first().getByRole('button', { name: 'Registrar Compra no Cartão', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await page.fill('#exp-desc', 'Compra fora do teto');
  await page.fill('#exp-val', '99999999999999');
  await page.fill('#exp-parcelas', '2');
  await enviarFormularioDeCompra(page);

  // O formulário continua aberto e explica o que fazer
  await expect(dialog.getByRole('alert')).toContainText('Não foi possível registrar');
  await expect(dialog).toBeVisible();
  await expect.poll(async () => contarDespesas(await readStoredState(page))).toBe(totalAntes);

  // Corrigindo o valor, o mesmo formulário envia
  await page.fill('#exp-val', '120');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await enviarFormularioDeCompra(page);
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => contarDespesas(await readStoredState(page))).toBe(totalAntes + 2);
});
