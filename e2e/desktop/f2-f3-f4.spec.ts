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

test('F4-01: tecla ? abre e fecha o guia de atalhos sem disparar dentro de inputs', async ({
  page,
}) => {
  await seedDesktop(page);

  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Atalhos de Teclado', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();
  const searchInput = page.getByLabel('Buscar movimentações no extrato', { exact: true });
  await searchInput.focus();
  await page.keyboard.type('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(searchInput).toHaveValue('?');
});

test('F4-02: simulador de aporte extra FIRE calcula impacto e aplica com desfazer', async ({
  page,
}) => {
  await seedDesktop(page);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Caixinhas & FIRE', exact: true })
    .click();
  const panel = page.locator('#tabpanel-caixinhas');
  await expect(panel).toBeVisible();

  await expect(panel.getByText(/Aporte atual:\s*R\$\s*800,00\/mês/)).toBeVisible();
  await panel.getByRole('button', { name: /\+\s*R\$\s*500,00/ }).click();
  await expect(panel.getByText(/Com aporte simulado de/)).toBeVisible();
  await expect(panel.getByText(/R\$\s*1\.300,00\/mês/)).toBeVisible();

  await panel.getByRole('button', { name: 'Aplicar Aporte no Plano', exact: true }).click();
  await expect(panel.getByText(/Aporte atual:\s*R\$\s*1\.300,00\/mês/)).toBeVisible();

  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(panel.getByText(/Aporte atual:\s*R\$\s*800,00\/mês/)).toBeVisible();
});

test('F3-01: extrato evolui com busca, filtro por conta, paginação e relatório imprimível', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const extraMovs = Array.from({ length: 26 }, (_, idx) => ({
    id: `mov_extra_${idx + 1}`,
    timestamp: `${comp}-04T10:${String(idx % 60).padStart(2, '0')}:00.000Z`,
    competencia: comp,
    tipo: 'despesa_paga' as const,
    descricao: `Compra Lote ${idx + 1}`,
    valor: 12.5,
    direcao: 'saida' as const,
    contaNome: idx % 2 === 0 ? 'Nubank' : 'Itaú Unibanco',
  }));
  fixture.movimentacoes = [...fixture.movimentacoes, ...extraMovs];

  await seedDesktop(page, fixture);
  await expect(page.getByLabel('Relatório mensal para impressão')).toBeHidden();

  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();
  const panel = page.locator('#tabpanel-bancos');
  const ledgerList = panel.getByRole('list', { name: 'Movimentações registradas', exact: true });
  await expect(ledgerList.getByRole('listitem')).toHaveCount(25);
  await expect(panel.getByText('Exibindo 25 de 30 movimentações', { exact: true })).toBeVisible();

  await panel.getByRole('button', { name: 'Carregar mais movimentações', exact: true }).click();
  await expect(ledgerList.getByRole('listitem')).toHaveCount(30);

  await panel.getByLabel('Filtrar extrato por conta', { exact: true }).selectOption('Itaú Unibanco');
  await expect(ledgerList.getByRole('listitem')).toHaveCount(15);

  await panel.getByLabel('Buscar movimentações no extrato', { exact: true }).fill('Projeto Freela');
  await expect(
    panel.getByText('Nenhuma movimentação encontrada para este filtro', { exact: true })
  ).toBeVisible();

  await panel.getByRole('button', { name: 'Limpar filtro', exact: true }).click();
  await expect(ledgerList.getByRole('listitem')).toHaveCount(25);
});

test('F2-01: importador OFX/CSV detecta duplicatas, preserva saldo por padrão e permite desfazer', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const despesasAntes = fixture.despesasPorMes[comp].length;
  const receitasAntes = (fixture.receitasPorMes[comp] || []).length;
  const saldoNubankAntes = fixture.bancos[0].saldo;

  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();

  await page.locator('#tabpanel-bancos').getByRole('button', { name: 'Importar OFX / CSV', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Importar Extrato / Fatura (OFX ou CSV)', exact: true })
  ).toBeVisible();
  await expect(
    dialog.getByText('Selecione um arquivo para visualizar os lançamentos', { exact: true })
  ).toBeVisible();

  const csvPayload = [
    'Data;Descrição;Valor',
    `${comp}-08;Supermercado Mensal;-680,50`,
    `${comp}-12;Cafeteria Centro;-32,40`,
    `${comp}-12;Reembolso Viagem;120,00`,
  ].join('\n');

  await dialog
    .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
    .setInputFiles({
      name: 'extrato-dez.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf-8'),
    });

  await expect(dialog.getByText(/^Possível duplicata — /)).toBeVisible();
  await expect(dialog.getByText(/2 selecionado\(s\) de 3/)).toBeVisible();
  await expect(
    dialog.getByRole('checkbox', { name: /Supermercado Mensal/ })
  ).not.toBeChecked();
  await expect(
    dialog.getByRole('checkbox', { name: /Também ajustar o saldo atual da conta/ })
  ).not.toBeChecked();

  await dialog.getByRole('button', { name: 'Importar Selecionados (2)', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText(
    'Importação concluída: 1 despesa(s) e 1 receita(s) adicionada(s).'
  );

  const storedAfter = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
  expect(storedAfter.bancos[0].saldo).toBe(saldoNubankAntes);
  expect(storedAfter.despesasPorMes[comp]).toHaveLength(despesasAntes + 1);
  expect(storedAfter.receitasPorMes[comp]).toHaveLength(receitasAntes + 1);

  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).click();
  const storedUndo = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
  expect(storedUndo.despesasPorMes[comp]).toHaveLength(despesasAntes);
  expect(storedUndo.receitasPorMes[comp]).toHaveLength(receitasAntes);
});

const lerEstadoGravado = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);

test('F2-02: desfazer o pagamento de uma despesa importada não move o saldo nem afirma estorno', async ({
  page,
}) => {
  // Arrange: importa uma saída sem ajustar o saldo, porque o saldo já reflete o extrato
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const saldoAntes = fixture.bancos[0].saldo;

  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();
  await page.locator('#tabpanel-bancos').getByRole('button', { name: 'Importar OFX / CSV', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
    .setInputFiles({
      name: 'extrato-cafeteria.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(['Data;Descrição;Valor', `${comp}-09;Cafeteria Importada;-32,40`].join('\n'), 'utf-8'),
    });
  await dialog.getByRole('button', { name: 'Importar Selecionados (1)', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  // Act
  const movsAntes = ((await lerEstadoGravado(page)).movimentacoes ?? []).length;
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  await page
    .locator('#tabpanel-despesas')
    .locator('[data-testid="expense-item"]', { hasText: 'Cafeteria Importada' })
    .getByRole('button', { name: 'Desfazer pagamento', exact: true })
    .click();

  // Assert: o pagamento é desfeito, o saldo continua o mesmo e o aviso não promete estorno
  const aviso = page.getByRole('status');
  await expect(aviso).toContainText('Cafeteria Importada');
  await expect(aviso).not.toContainText('estornado');
  const stored = await lerEstadoGravado(page);
  expect(stored.bancos[0].saldo).toBe(saldoAntes);
  // Sem conta vinculada nada entrou em conta, então o extrato não registra estorno
  expect(stored.movimentacoes).toHaveLength(movsAntes);
  expect(stored.despesasPorMes[comp].find((d: { descricao: string }) => d.descricao === 'Cafeteria Importada').paga).toBe(
    false
  );
});
