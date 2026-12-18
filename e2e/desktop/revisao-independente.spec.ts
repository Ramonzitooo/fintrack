import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

// Correções exigidas pela revisão independente de segurança e acessibilidade da onda 3.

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

const abrirImportador = async (page: Page) => {
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Bancos & Saldos', exact: true })
    .click();
  await page.locator('#tabpanel-bancos').getByRole('button', { name: 'Importar OFX / CSV', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
};

const csvDe = (linhas: string[]) => ['Data;Descrição;Valor', ...linhas].join('\n');

test('REV-01: o seletor de conta do importador não expõe saldo no Modo Privacidade', async ({ page }) => {
  const fixture = createDemoSampleState();
  await seedDesktop(page, fixture);

  const dialogAberto = await abrirImportador(page);
  const contas = dialogAberto.getByLabel('Conta bancária de destino', { exact: true });
  await expect(contas.locator('option').nth(1)).toContainText('R$');
  await page.keyboard.press('Escape');
  await expect(dialogAberto).toBeHidden();

  await page.getByRole('button', { name: 'Ocultar saldos', exact: true }).click();
  await expect(page.locator('body')).toHaveClass(/privacy-mode/);

  const dialog = await abrirImportador(page);
  const contasOcultas = dialog.getByLabel('Conta bancária de destino', { exact: true });
  await expect(contasOcultas.locator('option').nth(1)).toContainText('R$ •••••');
  await expect(contasOcultas.locator('option').nth(1)).toContainText(fixture.bancos[0].nome);
  for (const option of await contasOcultas.locator('option').allTextContents()) {
    expect(option).not.toMatch(/R\$\s*[\d.]+,\d{2}/);
  }
});

test('REV-02: o grupo Conta/Cartão do importador navega por setas com um único ponto de Tab', async ({
  page,
}) => {
  await seedDesktop(page);
  const dialog = await abrirImportador(page);
  const conta = dialog.getByRole('radio', { name: 'Conta Bancária', exact: true });
  const cartao = dialog.getByRole('radio', { name: 'Cartão de Crédito', exact: true });

  await expect(conta).toHaveAttribute('aria-checked', 'true');
  await expect(cartao).toHaveAttribute('tabindex', '-1');
  await expect(conta).toHaveAttribute('tabindex', '0');

  await conta.focus();
  await page.keyboard.press('ArrowRight');
  await expect(cartao).toHaveAttribute('aria-checked', 'true');
  await expect(cartao).toBeFocused();
  await expect(conta).toHaveAttribute('tabindex', '-1');

  await page.keyboard.press('ArrowUp');
  await expect(conta).toHaveAttribute('aria-checked', 'true');
  await expect(conta).toBeFocused();
});

test('REV-03: o motivo de uma possível duplicata é texto lido, não só tooltip', async ({ page }) => {
  const fixture = createDemoSampleState();
  await seedDesktop(page, fixture);
  const dialog = await abrirImportador(page);
  await dialog
    .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
    .setInputFiles({
      name: 'extrato-duplicata.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvDe([`${fixture.competenciaAtual}-08;Supermercado Mensal;-680,50`])),
    });
  const selo = dialog.locator('span', { hasText: /^Possível duplicata/ });
  await expect(selo).toHaveCount(1);
  await expect(selo).toContainText(/— .*(já|repetido)/);
});

test('REV-04: ações em lote devolvem o foco ao título da aba quando a barra sai da tela', async ({
  page,
}) => {
  await seedDesktop(page);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');
  const titulo = panel.getByRole('heading', { level: 1, name: 'Despesas', exact: true });
  const checkLuz = panel.getByRole('checkbox', { name: 'Selecionar despesa Energia Elétrica', exact: true });
  const checkNet = panel.getByRole('checkbox', { name: 'Selecionar despesa Internet Fibra 600Mb', exact: true });

  await checkLuz.check();
  await checkNet.check();
  const barra = panel.getByTestId('expense-batch-bar');
  await barra.getByRole('button', { name: 'Quitar selecionadas (2)', exact: true }).click();
  await expect(barra).toHaveCount(0);
  await expect(titulo).toBeFocused();

  await checkLuz.check();
  await checkNet.check();
  await barra.getByLabel('Nova categoria em lote', { exact: true }).selectOption('Saúde');
  await barra.getByRole('button', { name: 'Recategorizar Selecionadas', exact: true }).click();
  await expect(barra).toHaveCount(0);
  await expect(titulo).toBeFocused();

  await checkLuz.check();
  await checkNet.check();
  await barra.getByRole('button', { name: 'Limpar seleção', exact: true }).click();
  await expect(barra).toHaveCount(0);
  await expect(titulo).toBeFocused();
});

test('REV-05: remover em lote pede confirmação e o cancelar devolve o foco ao botão de remover', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Energia Elétrica', exact: true }).check();
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Internet Fibra 600Mb', exact: true }).check();
  const barra = panel.getByTestId('expense-batch-bar');

  const remover = barra.getByRole('button', { name: 'Remover selecionadas', exact: true });
  await remover.click();
  const confirmacao = barra.getByRole('group', { name: 'Confirmação de remoção em lote', exact: true });
  await expect(confirmacao).toContainText('Remover 2 despesas selecionadas?');
  expect((await readStoredState(page)).despesasPorMes[comp]).toHaveLength(fixture.despesasPorMes[comp].length);

  await confirmacao.getByRole('button', { name: 'Manter despesas', exact: true }).click();
  await expect(confirmacao).toHaveCount(0);
  await expect(remover).toBeFocused();

  await remover.click();
  await confirmacao.getByRole('button', { name: 'Confirmar remoção (2)', exact: true }).click();
  await expect(barra).toHaveCount(0);
  expect((await readStoredState(page)).despesasPorMes[comp]).toHaveLength(fixture.despesasPorMes[comp].length - 2);
  await expect(panel.getByRole('heading', { level: 1, name: 'Despesas', exact: true })).toBeFocused();
});

test('REV-06: excluir uma despesa devolve o foco ao título; cancelar a exclusão de parcela devolve ao botão', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  fixture.despesasPorMes[comp] = [
    ...fixture.despesasPorMes[comp],
    {
      ...fixture.despesasPorMes[comp][0],
      id: 'parc_rev',
      descricao: 'Notebook Parcelado',
      valor: 300,
      paga: false,
      grupoParcelamentoId: 'grupo_rev',
      parcelaAtual: 2,
      totalParcelas: 10,
    },
  ];
  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');
  const titulo = panel.getByRole('heading', { level: 1, name: 'Despesas', exact: true });

  const removerParcela = panel.getByRole('button', { name: 'Remover despesa Notebook Parcelado', exact: true });
  await removerParcela.scrollIntoViewIfNeeded();
  await removerParcela.click();
  const pergunta = panel.getByText(/Deseja excluir apenas este mês/);
  await expect(pergunta).toBeVisible();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(pergunta).toHaveCount(0);
  await expect(removerParcela).toBeFocused();

  const removerSimples = panel.getByRole('button', { name: 'Remover despesa Energia Elétrica', exact: true });
  await removerSimples.scrollIntoViewIfNeeded();
  await removerSimples.click();
  await expect(removerSimples).toHaveCount(0);
  await expect(titulo).toBeFocused();
});

test('REV-07: contagens que mudam são anunciadas e a medição de armazenamento tem texto legível', async ({
  page,
}) => {
  await seedDesktop(page);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Energia Elétrica', exact: true }).check();
  const barra = panel.getByTestId('expense-batch-bar');
  await expect(barra.getByRole('status')).toContainText('1 despesa selecionada');
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Internet Fibra 600Mb', exact: true }).check();
  await expect(barra.getByRole('status')).toContainText('2 despesas selecionadas');

  const seletor = page.getByRole('group', { name: 'Seletor global de competência', exact: true });
  await expect(seletor.locator('[aria-live="polite"]')).toHaveCount(1);

  const dialog = await abrirImportador(page);
  await dialog
    .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
    .setInputFiles({
      name: 'extrato.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvDe(['2026-12-08;Padaria;-12,00', '2026-12-09;Feira;-30,00'])),
    });
  await expect(dialog.getByRole('status').filter({ hasText: /selecionado\(s\)/ })).toContainText(
    '2 selecionado(s) de 2'
  );

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('navigation', { name: 'Ferramentas e segurança', exact: true }).getByRole('button', {
    name: 'Diagnóstico',
    exact: true,
  }).click();
  const barraUso = page
    .locator('#tabpanel-diagnostico')
    .getByRole('progressbar', { name: 'Uso de armazenamento local', exact: true });
  await expect(barraUso).toHaveAttribute('aria-valuetext', /KB de .* KB$/);
});

test('REV-08: importação que lota o extrato avisa quantas movimentações antigas saíram', async ({ page }) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  fixture.movimentacoes = fixture.movimentacoes.slice(0, 4);
  await seedDesktop(page, fixture);
  const dialog = await abrirImportador(page);
  const linhas = Array.from(
    { length: 500 },
    (_, i) => `${comp}-${String(1 + (i % 28)).padStart(2, '0')};Lote ${i + 1};-${(i + 1).toFixed(2).replace('.', ',')}`
  );
  await dialog
    .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
    .setInputFiles({ name: 'lote.csv', mimeType: 'text/csv', buffer: Buffer.from(csvDe(linhas)) });
  await dialog.getByRole('button', { name: 'Importar Selecionados (500)', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Importação concluída' })).toContainText(
    '4 movimentações antigas saíram do extrato'
  );
  expect((await readStoredState(page)).movimentacoes).toHaveLength(500);
});

test('REV-11: importar pouco num extrato pela metade não acusa movimentações perdidas; o número é exato', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  const base = fixture.movimentacoes[0];
  fixture.movimentacoes = Array.from({ length: 450 }, (_, i) => ({
    ...base,
    id: `mov_base_${i}`,
    descricao: `Antiga ${i + 1}`,
  }));
  await seedDesktop(page, fixture);
  await expect
    .poll(async () => ((await readStoredState(page))?.movimentacoes ?? []).length)
    .toBe(450);

  const importar = async (linhas: string[]) => {
    const dialog = await abrirImportador(page);
    await dialog
      .getByLabel('Selecionar arquivo OFX ou CSV de extrato ou fatura', { exact: true })
      .setInputFiles({ name: 'lote.csv', mimeType: 'text/csv', buffer: Buffer.from(csvDe(linhas)) });
    await dialog.getByRole('button', { name: /^Importar Selecionados/ }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Importação concluída' })).toBeVisible();
    return page.getByRole('status').filter({ hasText: 'Importação concluída' });
  };

  const avisoPequeno = await importar([`${comp}-08;Padaria;-12,00`]);
  await expect(avisoPequeno).toContainText('Importação concluída: 1 despesa(s)');
  await expect(avisoPequeno).not.toContainText('movimentações antigas');

  const avisoGrande = await importar(
    Array.from(
      { length: 100 },
      (_, i) => `${comp}-09;Feira ${i + 1};-${(i + 1).toFixed(2).replace('.', ',')}`
    )
  );
  await expect(avisoGrande).toContainText('51 movimentações antigas saíram do extrato');
  expect((await readStoredState(page)).movimentacoes).toHaveLength(500);
});

test('REV-12: o erro da edição inline aponta para o campo inválido e o descreve', async ({ page }) => {
  const fixture = createDemoSampleState();
  fixture.dividas = [
    { id: 'divida_rev', nome: 'Cartão Antigo', saldoDevedor: 1200, taxaJurosMensal: 4.5, parcelaMinima: 150 },
  ];
  await seedDesktop(page, fixture);
  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');

  await panel.getByRole('button', { name: 'Editar despesa Energia Elétrica', exact: true }).click();
  const descricao = panel.locator('input[id^="edit-exp-desc-"]');
  const valor = panel.locator('input[id^="edit-exp-val-"]');
  const dia = panel.locator('input[id^="edit-exp-dia-"]');
  const salvar = panel.getByRole('button', { name: 'Salvar Despesa', exact: true });

  await descricao.fill('');
  await salvar.click();
  const erroDescricao = panel.getByRole('alert').filter({ hasText: 'A descrição está em branco' });
  await expect(erroDescricao).toBeVisible();
  await expect(descricao).toHaveAttribute('aria-invalid', 'true');
  // A indicação não pode ser só para o leitor de tela: quem vê também precisa achar o campo
  await expect(descricao).toHaveClass(/rose/);
  await expect(valor).not.toHaveAttribute('aria-invalid', 'true');
  for (const campo of [descricao, valor, dia]) {
    await expect(campo).toHaveAttribute('aria-describedby', (await erroDescricao.getAttribute('id')) ?? '');
  }

  // Ao corrigir o campo, a marca de inválido sai junto com a mensagem
  await descricao.fill('Energia Elétrica');
  await expect(descricao).not.toHaveAttribute('aria-invalid', 'true');
  await expect(descricao).not.toHaveClass(/rose/);
  await dia.fill('40');
  await salvar.click();
  const erroDia = panel.getByRole('alert').filter({ hasText: /dia de vencimento precisa/ });
  await expect(erroDia).toBeVisible();
  await expect(dia).toHaveAttribute('aria-invalid', 'true');
  await expect(descricao).not.toHaveAttribute('aria-invalid', 'true');
  await expect(valor).not.toHaveAttribute('aria-invalid', 'true');

  await panel.getByRole('button', { name: 'Editar dívida Cartão Antigo', exact: true }).scrollIntoViewIfNeeded();
  await panel.getByRole('button', { name: 'Editar dívida Cartão Antigo', exact: true }).click();
  const saldoDevedor = panel.locator('input[id^="edit-debt-balance-"]');
  await saldoDevedor.fill('');
  await panel.getByRole('button', { name: 'Salvar Dívida', exact: true }).click();
  const erroDivida = panel.getByRole('alert').filter({ hasText: 'O saldo devedor deve ser positivo' });
  await expect(erroDivida).toBeVisible();
  await expect(saldoDevedor).toHaveAttribute('aria-invalid', 'true');
  await expect(saldoDevedor).toHaveAttribute('aria-describedby', (await erroDivida.getAttribute('id')) ?? '');

  // Reabrir a edição depois de um erro não pode herdar a marca de inválido
  // (o formulário da despesa continua aberto, por isso o último "Cancelar Edição")
  await panel.getByRole('button', { name: 'Cancelar Edição', exact: true }).last().click();
  await panel.getByRole('button', { name: 'Editar dívida Cartão Antigo', exact: true }).click();
  await expect(panel.locator('input[id^="edit-debt-balance-"]')).not.toHaveAttribute('aria-invalid', 'true');
});

test('REV-09: desfazer depois de trocar de mês restaura também o ponto do patrimônio daquele mês', async ({
  page,
}) => {
  const fixture = createDemoSampleState();
  const comp = fixture.competenciaAtual;
  await seedDesktop(page);
  await expect
    .poll(async () => (await readStoredState(page)).historicoPatrimonio?.some((s: { competencia: string }) => s.competencia === comp))
    .toBe(true);
  const pontoAntes = (await readStoredState(page)).historicoPatrimonio.find(
    (s: { competencia: string }) => s.competencia === comp
  );

  await page
    .getByRole('tablist', { name: 'Navegação principal' })
    .getByRole('tab', { name: 'Despesas', exact: true })
    .click();
  const panel = page.locator('#tabpanel-despesas');
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Energia Elétrica', exact: true }).check();
  await panel.getByRole('checkbox', { name: 'Selecionar despesa Internet Fibra 600Mb', exact: true }).check();
  const barra = panel.getByTestId('expense-batch-bar');
  await barra.getByLabel('Conta para quitação em lote', { exact: true }).selectOption(fixture.bancos[0].id);
  await barra.getByRole('button', { name: 'Quitar selecionadas (2)', exact: true }).click();
  await expect
    .poll(async () => (await readStoredState(page)).bancos[0].saldo)
    .not.toBe(fixture.bancos[0].saldo);

  await page
    .getByRole('group', { name: 'Seletor global de competência', exact: true })
    .getByRole('button', { name: 'Próximo mês', exact: true })
    .click();
  await page.getByRole('status').getByRole('button', { name: 'Desfazer', exact: true }).last().click();
  await expect
    .poll(async () => (await readStoredState(page)).bancos[0].saldo)
    .toBe(fixture.bancos[0].saldo);

  const pontoDepois = (await readStoredState(page)).historicoPatrimonio.find(
    (s: { competencia: string }) => s.competencia === comp
  );
  expect(pontoDepois).toEqual(pontoAntes);
});

test('REV-10: o aviso de privacidade chega à tela antes de abrir a impressão', async ({ page }) => {
  await page.addInitScript(() => {
    const marcador = window as unknown as { __impressaoAvisada?: boolean };
    window.print = () => {
      marcador.__impressaoAvisada = Boolean(
        document.querySelector('[role="status"]')?.textContent?.includes('valores ocultos')
      );
    };
  });
  await seedDesktop(page);
  await page.getByRole('button', { name: 'Ocultar saldos', exact: true }).click();
  await expect(page.locator('body')).toHaveClass(/privacy-mode/);
  await page.getByRole('button', { name: 'Imprimir relatório mensal', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __impressaoAvisada?: boolean }).__impressaoAvisada))
    .toBe(true);
});
