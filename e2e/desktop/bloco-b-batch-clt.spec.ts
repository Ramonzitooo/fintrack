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

const readStoredState = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);

test('BLOCO-B-01: Despesas aceita quitação, categoria e remoção em lote com Desfazer atômico', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const saldoInicialNubank = fixture.bancos[0].saldo;

  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();

  const panel = page.locator('#tabpanel-despesas');
  await expect(panel.getByTestId('expense-batch-bar')).toHaveCount(0);

  const firstExpenseBox = await panel.getByTestId('expense-item').first().boundingBox();
  expect(firstExpenseBox).not.toBeNull();
  expect(firstExpenseBox!.y).toBeLessThan(850);

  const checkLuz = panel.getByRole('checkbox', { name: 'Selecionar despesa Energia Elétrica', exact: true });
  const checkNet = panel.getByRole('checkbox', { name: 'Selecionar despesa Internet Fibra 600Mb', exact: true });

  await checkLuz.check();
  await checkNet.check();

  const batchBar = panel.getByTestId('expense-batch-bar');
  await expect(batchBar).toBeVisible();
  await expect(batchBar).toContainText('2 despesas selecionadas');
  await expect(batchBar).toContainText('315,30');

  await batchBar.getByLabel('Conta para quitação em lote', { exact: true }).selectOption('b_demo_nubank');
  await batchBar.getByRole('button', { name: 'Quitar selecionadas (2)', exact: true }).click();
  await expect(batchBar).toHaveCount(0);

  await expect(page.getByRole('status').last()).toContainText('2 despesas quitadas (R$ 315,30) via Nubank');

  const afterPay = await readStoredState(page);
  expect(afterPay.bancos[0].saldo).toBe(Math.round((saldoInicialNubank - 315.3) * 100) / 100);
  expect(afterPay.despesasPorMes[comp].find((d: { descricao: string }) => d.descricao === 'Energia Elétrica')?.paga).toBe(true);
  expect(afterPay.despesasPorMes[comp].find((d: { descricao: string }) => d.descricao === 'Internet Fibra 600Mb')?.paga).toBe(true);

  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect.poll(async () => (await readStoredState(page)).bancos[0].saldo).toBe(saldoInicialNubank);

  // Reclassificação em lote + Desfazer
  await checkLuz.check();
  await checkNet.check();
  await batchBar.getByLabel('Nova categoria em lote', { exact: true }).selectOption('Saúde');
  await batchBar.getByRole('button', { name: 'Recategorizar Selecionadas', exact: true }).click();
  const afterCat = await readStoredState(page);
  expect(afterCat.despesasPorMes[comp].find((d: { descricao: string }) => d.descricao === 'Energia Elétrica')?.categoria).toBe('Saúde');
  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect.poll(
    async () =>
      (await readStoredState(page)).despesasPorMes[comp].find(
        (d: { descricao: string }) => d.descricao === 'Energia Elétrica'
      )?.categoria
  ).toBe('Utilidades');

  // Exclusão em lote + Desfazer
  await checkLuz.check();
  await checkNet.check();
  await batchBar.getByRole('button', { name: 'Remover selecionadas', exact: true }).click();
  await batchBar.getByRole('button', { name: 'Confirmar remoção (2)', exact: true }).click();
  const afterDel = await readStoredState(page);
  expect(afterDel.despesasPorMes[comp].length).toBe(fixture.despesasPorMes[comp].length - 2);
  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect.poll(async () => (await readStoredState(page)).despesasPorMes[comp].length).toBe(
    fixture.despesasPorMes[comp].length
  );
});

test('BLOCO-B-02: Simulador CLT 2026 estima 13º, Férias com Abono e lança como receita prevista', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const receitasAntes = (fixture.receitasPorMes[comp] || []).length;

  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Contracheque', exact: true })
    .click();

  const simulator = page.getByTestId('clt-benefits-simulator');
  await expect(simulator).toBeVisible();
  await expect(simulator).toContainText('3.250,00');

  await simulator.locator('#clt-13-months').selectOption('6');
  await expect(simulator).toContainText('1.625,00');

  await simulator.getByRole('button', { name: 'Férias + 1/3', exact: true }).click();
  await simulator.locator('#clt-vac-abono').check();
  await expect(simulator).toContainText('2.888,89');

  await simulator.getByRole('button', { name: 'Lançar Férias como receita prevista', exact: true }).click();
  await expect(page.getByRole('status').last()).toContainText('Férias + 1/3 + Abono Pecuniário (Estimativa)');

  const stored = await readStoredState(page);
  const receitasDepois = stored.receitasPorMes[comp] || [];
  expect(receitasDepois.length).toBe(receitasAntes + 1);
  const added = receitasDepois.find((r: { descricao: string }) =>
    r.descricao.includes('Abono Pecuniário (Estimativa)')
  );
  expect(added).toBeDefined();
  expect(added.recebida).toBe(false);
  expect(added.valor).toBeGreaterThan(2888.89);

  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect.poll(async () => (await readStoredState(page)).receitasPorMes[comp].length).toBe(
    receitasAntes
  );
});
