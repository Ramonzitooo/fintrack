import test from 'node:test';
import assert from 'node:assert/strict';
import {
  annualToMonthlyRate,
  calculateCdiMonthlyYield,
  calculateGoalMonthsCompound,
  calculateFireProjection,
  calculateBudget503020,
  applyExpensePaymentToAccount,
  refundExpensePaymentToAccount,
  simulateCashVsInstallments,
  calculateOfficialPayrollTaxes,
  parseQuickExpenseCommand,
  clampDateToMonth,
  calculateCreditCardGraceDays,
  calcularQuintoDiaUtil,
  getNextPaydayInfo,
  calculateSafeDailyAllowance,
  calculateMonthPaceProjection,
  matchesExpenseOriginBank,
  executeGoalTransfer,
  receiveSalary,
  payExpenseInList,
  payExpensesBatchInList,
  refundExpenseInList,
  editExpenseAmountInList,
  deleteExpenseFromList,
  deleteExpensesBatchFromList,
  updateExpensesCategoryBatchInList,
  calculateThirteenthSalary2026,
  calculateVacation2026,
  buildPatrimonySnapshot,
  upsertPatrimonySnapshot,
  hasPatrimonySnapshotChanged,
  syncTemplatesToMonth,
  projectMomentum,
  rubberbandOffset,
  shouldDismissSheetOnRelease,
  toCents,
  parseDecimalBR,
  fromCents,
  MAX_SAFE_MONEY,
  MAX_INSTALLMENTS,
  addMoney,
  subMoney,
  sumMoney,
  sumMonthlyExtraIncome,
  generateInstallmentExpenses,
  simulateDebtPayoff,
  calculateCategoryBreakdown,
  generateFireWealthCurve,
  classifyExpenseDueStatus,
  MAX_LEDGER_ITEMS,
  appendLedgerEntry,
  evaluatePocketPurchase,
  evaluateCategoryLimit,
  getCardInvoiceDates,
  payCardInvoice,
  summarizeCardInvoice,
  BR_DECIMAL_PATTERN,
  BR_SIGNED_DECIMAL_PATTERN,
  addExtraIncomeWithBank,
  toggleExtraIncomeWithBank,
  deleteExtraIncomeWithBank,
  updateExpenseInList,
  deleteInstallmentGroupPending,
  calculateCashflowForecast,
  type BankAccount,
  type ExpenseItem,
  type ExtraIncomeItem,
  type LedgerEntry,
  type RecurringExpenseTemplate,
} from './financeMath.ts';
import {
  MAX_BACKUP_FILE_BYTES,
  MAX_COLLECTION_ITEMS,
  MAX_STRING_LEN,
  LAST_BACKUP_AT_KEY,
  getLocalDateKey,
  sanitizeCsvCell,
  safeJsonParse,
  normalizeState,
  validateImportJson,
  recordBackupTimestamp,
  getDaysSinceLastBackup,
  computeSha256Hex,
  createBackupEnvelopeV41,
  verifyAndImportBackupJson,
  createDemoSampleState,
} from './storage.ts';

test('parseDecimalBR aceita ponto, vírgula e formato monetário brasileiro completo', () => {
  // Separador decimal com ponto (legado dos inputs type=number)
  assert.equal(parseDecimalBR('1500.50'), 1500.5);
  assert.equal(parseDecimalBR('38.5'), 38.5);
  // Separador decimal com vírgula (formato nativo pt-BR)
  assert.equal(parseDecimalBR('1500,50'), 1500.5);
  assert.equal(parseDecimalBR('38,50'), 38.5);
  // Formato completo com pontos de milhar e vírgula decimal
  assert.equal(parseDecimalBR('1.500,50'), 1500.5);
  assert.equal(parseDecimalBR('1.000.000,25'), 1000000.25);
  // Espaços à volta são ignorados
  assert.equal(parseDecimalBR('  42,7 '), 42.7);
  // Inteiros e zero
  assert.equal(parseDecimalBR('2000'), 2000);
  assert.equal(parseDecimalBR('0'), 0);
  // Valores negativos (ex.: ajuste de saldo rápido) continuam funcionando
  assert.equal(parseDecimalBR('-125,30'), -125.3);
  // Entradas inválidas retornam NaN para o chamador decidir o fallback
  assert.ok(Number.isNaN(parseDecimalBR('')));
  assert.ok(Number.isNaN(parseDecimalBR('abc')));
  assert.ok(Number.isNaN(parseDecimalBR('R$')));
  // Padrão `|| 0` dos handlers se mantém equivalente ao comportamento anterior
  assert.equal(parseDecimalBR('abc') || 0, 0);
  assert.equal(parseDecimalBR('') || 0, 0);
});

test('annualToMonthlyRate uses exact compound equivalence instead of linear division by 12', () => {
  // 12% a.a. em juros compostos equivale a ~0.94888% a.m., nunca 1.00% a.m.
  const monthlyRate = annualToMonthlyRate(12);
  assert.ok(monthlyRate > 0.00948 && monthlyRate < 0.00949);
  // (1 + monthlyRate)^12 deve recompor exatamente 1.12
  const recomposedAnnual = Math.pow(1 + monthlyRate, 12) - 1;
  assert.ok(Math.abs(recomposedAnnual - 0.12) < 1e-9);
});

test('applyExpensePaymentToAccount and refundExpensePaymentToAccount preserve exact symmetry even when overdrawn', () => {
  const initialBalance = 100;
  const expenseValue = 150;
  const afterPayment = applyExpensePaymentToAccount(initialBalance, expenseValue);
  assert.equal(afterPayment, -50);
  const afterRefund = refundExpensePaymentToAccount(afterPayment, expenseValue);
  assert.equal(afterRefund, initialBalance);
});

test('calculateGoalMonthsCompound accelerates goal completion when compound interest is applied', () => {
  const result = calculateGoalMonthsCompound(3000, 15000, 1000, 0.008);
  assert.equal(result.monthsLinear, 12);
  assert.ok(result.monthsCompound <= 12);
  assert.ok(result.totalInterestEarned > 0);
});

test('calculateFireProjection computes consistent target patrimony and safe withdrawal income', () => {
  // Custo mensal R$ 3.000 -> R$ 36.000/ano -> Com SWR de 4% a.a., meta FIRE = R$ 900.000
  const fire = calculateFireProjection(90000, 1500, 3000, 4.0, 5.0);
  assert.equal(fire.targetPatrimony, 900000);
  assert.equal(fire.currentSafeMonthlyIncome, 300);
  assert.equal(fire.progressPct, 10);
  assert.ok(fire.yearsToFire !== null && fire.yearsToFire > 0);
});

test('calculateBudget503020 separates essentials (50%), lifestyle (30%), and investments (20%) accurately', () => {
  const netIncome = 4000;
  const expenses = [
    {
      id: '1',
      moldeId: null,
      descricao: 'Aluguel',
      valor: 1500,
      diaVencimento: 10,
      paga: true,
      categoria: 'Moradia' as const,
      dataPagamento: null,
      contaOrigem: null,
    },
    {
      id: '2',
      moldeId: null,
      descricao: 'Restaurante Fim de Semana',
      valor: 500,
      diaVencimento: 15,
      paga: false,
      categoria: 'Lazer' as const,
      dataPagamento: null,
      contaOrigem: null,
    },
  ];
  const res = calculateBudget503020(netIncome, expenses, 800);
  assert.equal(res.essentialsTotal, 1500);
  assert.equal(res.essentialsPct, 37.5);
  assert.equal(res.lifestyleTotal, 500);
  assert.equal(res.lifestylePct, 12.5);
  assert.equal(res.investmentsTotal, 800);
  assert.equal(res.investmentsPct, 20);
  assert.equal(res.unallocatedMargin, 1200);
});

test('simulateCashVsInstallments identifies when parceling in CDI beats a small cash discount', () => {
  // R$ 1.200 em 10x sem juros com 2% de desconto à vista e CDI líquido de 0.85% a.m. -> Parcelar vence
  const simParcelar = simulateCashVsInstallments(1200, 2, 10, 0.85);
  assert.equal(simParcelar.verdict, 'PARCELAR');
  assert.ok(simParcelar.netAdvantageForInstallments > 0);

  // Com 10% de desconto à vista -> Pagar à vista vence
  const simAVista = simulateCashVsInstallments(1200, 10, 10, 0.85);
  assert.equal(simAVista.verdict, 'A_VISTA');
});

test('calculateOfficialPayrollTaxes computes 2026 INSS and IRRF (Lei 15.270/2025) accurately', () => {
  // R$ 5.000,00: INSS 2026 = 501.51; IRRF base = 312.89; Redutor Lei 15.270/2025 = 312.89 -> IRRF = 0
  const at5k = calculateOfficialPayrollTaxes(5000, 0);
  assert.equal(at5k.inss, 501.51);
  assert.equal(at5k.irrf, 0);
  assert.equal(at5k.estimatedNetSalary, 4498.49);

  // Teto INSS 2026 (>= R$ 8.475,55) = R$ 988,09
  const atCeiling = calculateOfficialPayrollTaxes(10000, 0);
  assert.equal(atCeiling.inss, 988.09);
  assert.ok(atCeiling.irrf > 0);
  assert.equal(atCeiling.estimatedNetSalary, Math.round((10000 - atCeiling.inss - atCeiling.irrf) * 100) / 100);

  // Faixa isenta (<= R$ 2.428,80)
  const exempt = calculateOfficialPayrollTaxes(2000, 0);
  assert.equal(exempt.irrf, 0);
  assert.ok(exempt.inss > 0);

  // Redutor parcial entre R$ 5.000,01 e R$ 7.350,00 + efeito de dependentes
  const at6kNoDep = calculateOfficialPayrollTaxes(6000, 0);
  const at8kNoDep = calculateOfficialPayrollTaxes(8000, 0);
  const at8kTwoDeps = calculateOfficialPayrollTaxes(8000, 2);
  assert.ok(at6kNoDep.irrf > 0);
  assert.ok(at8kTwoDeps.irrf < at8kNoDep.irrf);

  // Entradas inválidas ou <= 0
  assert.deepEqual(calculateOfficialPayrollTaxes(0, 0), {
    inss: 0,
    irrf: 0,
    effectiveTaxRatePct: 0,
    estimatedNetSalary: 0,
  });
  assert.deepEqual(calculateOfficialPayrollTaxes(-1500, 1), {
    inss: 0,
    irrf: 0,
    effectiveTaxRatePct: 0,
    estimatedNetSalary: 0,
  });
  assert.deepEqual(calculateOfficialPayrollTaxes(NaN, 0), {
    inss: 0,
    irrf: 0,
    effectiveTaxRatePct: 0,
    estimatedNetSalary: 0,
  });
});

test('parseQuickExpenseCommand parses natural language, BR thousands, multi-number strings, and new categories', () => {
  const parsed = parseQuickExpenseCommand('Almoço executivo 45,90 pix');
  assert.ok(parsed !== null);
  assert.equal(parsed?.valor, 45.9);
  assert.equal(parsed?.categoria, 'Alimentação');
  assert.equal(parsed?.formaPagamento, 'Pix');

  const rent = parseQuickExpenseCommand('Aluguel 1.500,00 pix');
  assert.ok(rent !== null);
  assert.equal(rent?.valor, 1500);
  assert.equal(rent?.categoria, 'Moradia');
  assert.equal(rent?.formaPagamento, 'Pix');

  const ride99 = parseQuickExpenseCommand('99 25,50 pix');
  assert.ok(ride99 !== null);
  assert.equal(ride99?.valor, 25.5);
  assert.equal(ride99?.descricao, '99');
  assert.equal(ride99?.categoria, 'Transporte');
  assert.equal(ride99?.formaPagamento, 'Pix');

  const edu = parseQuickExpenseCommand('Curso TypeScript 120,00 cartão');
  assert.equal(edu?.categoria, 'Educação');

  const unexp = parseQuickExpenseCommand('Conserto pneu 180,00 dinheiro');
  assert.equal(unexp?.categoria, 'Imprevisto');
});

test('normalizeState preserves configPagamento from valid input', () => {
  const norm = normalizeState({ configPagamento: { tipo: 'diaFixo', diaFixo: 15, dataExata: null } });
  assert.equal(norm.configPagamento.tipo, 'diaFixo');
  assert.equal(norm.configPagamento.diaFixo, 15);
});

test('calculateCreditCardGraceDays handles purchases before and on/after closing day and cross-month due dates', () => {
  // Compra dia 09/05, fecha dia 10, vence dia 17 -> vence em 17/05 (8 dias)
  const beforeClose = calculateCreditCardGraceDays(10, 17, new Date(2026, 4, 9));
  assert.equal(beforeClose.daysToPay, 8);
  assert.equal(beforeClose.statusLabel, 'Fatura Quase Fechando');

  // Compra exatamente no dia do corte 10/05, fecha dia 10, vence dia 17 -> cai na fatura de 10/06, vence 17/06 (38 dias)
  const onCloseDay = calculateCreditCardGraceDays(10, 17, new Date(2026, 4, 10));
  assert.equal(onCloseDay.daysToPay, 38);
  assert.equal(onCloseDay.statusLabel, 'Melhor Janela');

  // Cartão que fecha dia 25 e vence dia 05 do mês seguinte: compra em 20/05 -> fecha 25/05, vence 05/06 (16 dias)
  const crossMonthDue = calculateCreditCardGraceDays(25, 5, new Date(2026, 4, 20));
  assert.equal(crossMonthDue.daysToPay, 16);
  assert.equal(crossMonthDue.statusLabel, 'Prazo Médio');
});

test('calcularQuintoDiaUtil skips weekends and national holidays (e.g. May 2026 starts on May 1 holiday)', () => {
  // Maio de 2026 (mês 4 em JS):
  // 01/05 Sex (Feriado 4-1), 02/05 Sáb, 03/05 Dom,
  // 04/05 Seg (1º), 05/05 Ter (2º), 06/05 Qua (3º), 07/05 Qui (4º), 08/05 Sex (5º dia útil)
  const fifthBusinessDay = calcularQuintoDiaUtil(2026, 4);
  assert.equal(fifthBusinessDay.getFullYear(), 2026);
  assert.equal(fifthBusinessDay.getMonth(), 4);
  assert.equal(fifthBusinessDay.getDate(), 8);

  const paydayInfo = getNextPaydayInfo(
    { tipo: 'quintoDiaUtil', diaFixo: 5, dataExata: null },
    new Date(2026, 4, 3)
  );
  assert.equal(paydayInfo.daysRemaining, 5);
  assert.equal(paydayInfo.formattedDate, '08/05/2026');
});

test('executeGoalTransfer caps withdrawals at available caixinha balance (makes illegal phantom money impossible)', () => {
  const bancos = [{ id: 'b1', nome: 'Nubank', tipo: 'Conta Digital' as const, saldo: 1000, rendeJuros: true, pctCDI: 100 }];
  const caixinhas = [{ id: 'cx1', nome: 'Reserva', saldo: 600, aporteMensal: 200, meta: 5000, tipo: 'emergencia' as const, instituicao: 'Nubank' }];

  // Tentativa de resgatar R$ 1.000 de uma caixinha que só tem R$ 600:
  const res = executeGoalTransfer(bancos, caixinhas, 'cx1', 'b1', 1000, 'withdraw');
  assert.equal(res.effectiveValor, 600);
  assert.equal(res.caixinhas[0].saldo, 0);
  assert.equal(res.bancos[0].saldo, 1600); // 1000 + 600 (nunca 2000!)
});

test('receiveSalary credits net salary and distributes planned caixinha contributions atomically', () => {
  const bancos = [{ id: 'b1', nome: 'Nubank', tipo: 'Conta Digital' as const, saldo: 500, rendeJuros: true, pctCDI: 100 }];
  const caixinhas = [
    { id: 'cx1', nome: 'Reserva', saldo: 1000, aporteMensal: 300, meta: 5000, tipo: 'emergencia' as const, instituicao: 'Nubank' },
    { id: 'cx2', nome: 'FIRE', saldo: 2000, aporteMensal: 200, meta: 0, tipo: 'aposentadoria' as const, instituicao: 'XP' },
  ];

  const after = receiveSalary(bancos, caixinhas, 4000, 'b1', true);
  // 500 + 4000 - (300 + 200) = 4000 no banco; caixinhas sobem para 1300 e 2200
  assert.equal(after.bancos[0].saldo, 4000);
  assert.equal(after.caixinhas[0].saldo, 1300);
  assert.equal(after.caixinhas[1].saldo, 2200);
});

test('payExpenseInList, editExpenseAmountInList, refundExpenseInList, and deleteExpenseFromList preserve total wealth invariant', () => {
  let bancos: any[] = [{ id: 'b1', nome: 'Nubank', tipo: 'Conta Digital' as const, saldo: 1000, rendeJuros: true, pctCDI: 100 }];
  let despesas: any[] = [
    {
      id: 'd1',
      moldeId: null,
      descricao: 'Conta de Luz',
      valor: 200,
      diaVencimento: 15,
      paga: false,
      categoria: 'Utilidades' as const,
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
    },
  ];

  // 1. Pagar R$ 200 -> banco cai para R$ 800
  const paid = payExpenseInList(bancos, despesas, 'd1', 'b1', '2026-05-10');
  bancos = paid.bancos;
  despesas = paid.despesas;
  assert.equal(bancos[0].saldo, 800);
  assert.equal(despesas[0].paga, true);
  assert.equal(despesas[0].contaOrigemId, 'b1');

  // 2. Editar valor da despesa JÁ PAGA de R$ 200 para R$ 250 -> banco deve cair mais R$ 50 (para R$ 750)
  const edited = editExpenseAmountInList(bancos, despesas, 'd1', 250);
  bancos = edited.bancos;
  despesas = edited.despesas;
  assert.equal(despesas[0].valor, 250);
  assert.equal(bancos[0].saldo, 750);

  // 3. Estornar despesa paga de R$ 250 -> banco volta exatamente aos R$ 1.000 iniciais!
  const refunded = refundExpenseInList(bancos, despesas, 'd1');
  assert.equal(refunded.bancos[0].saldo, 1000);
  assert.equal(refunded.despesas[0].paga, false);

  // 4. Excluir uma despesa que estava paga (saldo R$ 750 + despesa R$ 250) -> devolve R$ 250 ao banco (R$ 1.000)
  const deletedPaid = deleteExpenseFromList(bancos, despesas, 'd1');
  assert.equal(deletedPaid.bancos[0].saldo, 1000);
  assert.equal(deletedPaid.despesas.length, 0);
});

test('syncTemplatesToMonth is idempotent (running it twice does not duplicate recurring expenses)', () => {
  const templates = [
    { id: 'm1', descricao: 'Aluguel', valorPadrao: 1500, diaVencimento: 10, categoria: 'Moradia' as const, ativa: true },
    { id: 'm2', descricao: 'Academia', valorPadrao: 120, diaVencimento: 5, categoria: 'Saúde' as const, ativa: false },
  ];
  const firstRun = syncTemplatesToMonth('2026-06', [], templates);
  assert.equal(firstRun.addedCount, 1);
  assert.equal(firstRun.list.length, 1);

  const secondRun = syncTemplatesToMonth('2026-06', firstRun.list, templates);
  assert.equal(secondRun.addedCount, 0);
  assert.equal(secondRun.list.length, 1);
});

test('17. Boundary Discipline: safeJsonParse strips __proto__, constructor, prototype', () => {
  const malicious = '{"bancos":[],"__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":1}}}';
  const parsed = safeJsonParse(malicious);
  assert.equal(({} as any).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed, '__proto__'), false);
  assert.equal(parsed.constructor, Object);
});

test('18. Boundary Discipline: sanitizeCsvCell neutralizes CWE-1236 formula prefixes and escapes quotes', () => {
  assert.equal(sanitizeCsvCell('=cmd|" /C calc"!A0'), '"\'=cmd|"" /C calc""!A0"');
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('-100+200'), '"\'-100+200"');
  assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), '"\'@HYPERLINK(""http://evil"")"');
  assert.equal(sanitizeCsvCell('Aluguel Normal'), '"Aluguel Normal"');
});

test('19. Boundary Discipline: normalizeState parses v3.4 backup schema and enforces domain invariants', () => {
  const v34Payload = {
    schemaVersion: '3.4',
    contasBancarias: [{ id: 'b_custom', nome: 'Inter', saldo: '2500.50', rendeJuros: true }],
    caixinhasEReservas: [{ id: 'cx_1', nome: 'Reserva', saldo: 1000, aporteMensal: 300, meta: 5000, tipo: 'emergencia' }],
    salarioEContracheque: {
      salarioAtual: {
        proventos: [{ nome: 'Base', valor: 5000 }],
        descontos: [{ descricao: 'INSS', valor: 6000 }], // Desconto > Bruto deve travar liquido em >= 0
      },
    },
    despesasFixasRecorrentes: [{ id: 'm1', descricao: 'Luz', valorPadrao: -50, diaVencimento: 45, ativa: true }],
    configuracoes: {
      competenciaAtual: '2026-08',
      configPagamento: { tipo: 'invalido', diaFixo: 99 },
      taxaCdiAnual: 11.25,
    },
  };
  const state = normalizeState(v34Payload);
  assert.equal(state.bancos[0].id, 'b_custom');
  assert.equal(state.bancos[0].saldo, 2500.5);
  assert.equal(state.bancos[0].pctCDI, 100);
  assert.equal(state.salario.bruto, 5000);
  assert.equal(state.salario.descontosTotal, 6000);
  assert.equal(state.salario.liquido, 0); // Invariante: líquido nunca negativo
  assert.equal(state.despesasFixasMolde[0].valorPadrao, 0); // Invariante: valor >= 0
  assert.equal(state.despesasFixasMolde[0].diaVencimento, 31); // Invariante: dia [1, 31]
  assert.equal(state.competenciaAtual, '2026-08');
  assert.equal(state.configPagamento.tipo, 'quintoDiaUtil');
  assert.equal(state.configPagamento.diaFixo, 31);
  assert.equal(state.configuracoes.taxaCdiAnual, 11.25);
});

test('20. Apple Fluid Physics: projectMomentum, rubberbandOffset, and shouldDismissSheetOnRelease follow WWDC 2018 equations', () => {
  // 1. projectMomentum: (v / 1000) * d / (1 - d)
  // For v = 1000 px/s and d = 0.998: 1 * 0.998 / 0.002 = 499 px
  const projected = projectMomentum(1000, 0.998);
  assert.ok(Math.abs(projected - 499) < 0.01);
  assert.equal(projectMomentum(0, 0.998), 0);

  // 2. rubberbandOffset: (overshoot * dim * c) / (dim + c * |overshoot|)
  // Resists progressively and never exceeds dimension
  const rbSmall = rubberbandOffset(-40, 400, 0.55);
  const rbLarge = rubberbandOffset(-200, 400, 0.55);
  assert.ok(rbSmall < 0 && rbSmall > -40);
  assert.ok(rbLarge < rbSmall && Math.abs(rbLarge) < 200);

  // 3. shouldDismissSheetOnRelease: uses velocity projection, not just static position
  // Short drag (30px) but fast downward flick (1200 px/s) -> projects past threshold and dismisses
  assert.equal(shouldDismissSheetOnRelease(30, 1200, 110), true);
  // Long downward drag (150px) but user reverses upward (-400 px/s) -> cancels dismissal (velocity sign wins)
  assert.equal(shouldDismissSheetOnRelease(150, -400, 110), false);
});

test('21. Integer-Cent Arithmetic (Cents Engine): eliminates IEEE 754 floating-point drift across monetary operations', () => {
  assert.equal(toCents(10.55), 1055);
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(fromCents(1055), 10.55);
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(subMoney(100.1, 99.9), 0.2);
  assert.equal(sumMoney([0.1, 0.2, 0.3, 19.99, 0.01]), 20.6);

  // Budget 50/30/20 with income = 0 and classic IEEE 754 float trap (0.1 + 0.2)
  const budgetZeroIncome = calculateBudget503020(
    0,
    [
      { id: '1', moldeId: null, descricao: 'A', valor: 0.1, diaVencimento: 1, paga: false, categoria: 'Moradia', dataPagamento: null, contaOrigem: null },
      { id: '2', moldeId: null, descricao: 'B', valor: 0.2, diaVencimento: 1, paga: false, categoria: 'Alimentação', dataPagamento: null, contaOrigem: null },
    ],
    0
  );
  assert.equal(budgetZeroIncome.essentialsTotal, 0.3);
  assert.equal(budgetZeroIncome.unallocatedMargin, -0.3);

  // executeGoalTransfer with unrounded float input (0.1 + 0.2)
  const transferRes = executeGoalTransfer(
    [{ id: 'b1', nome: 'Nubank', tipo: 'Conta Corrente', saldo: 100.1, rendeJuros: true, pctCDI: 100 }],
    [{ id: 'c1', nome: 'Reserva', saldo: 0.1, aporteMensal: 0, meta: 1000, tipo: 'emergencia', instituicao: 'Nubank', pctCDI: 100 }],
    'c1',
    'b1',
    0.1 + 0.2,
    'aporte'
  );
  assert.equal(transferRes.effectiveValor, 0.3);
  assert.equal(transferRes.bancos[0].saldo, 99.8);
  assert.equal(transferRes.caixinhas[0].saldo, 0.4);
});

test('22. Wealth Conservation: executeGoalTransfer and receiveSalary reject invalid/missing bankId and non-finite amounts', () => {
  const bancos = [{ id: 'b1', nome: 'Nubank', tipo: 'Conta Digital' as const, saldo: 1000, rendeJuros: true, pctCDI: 100 }];
  const caixinhas = [{ id: 'cx1', nome: 'Reserva', saldo: 500, aporteMensal: 200, meta: 5000, tipo: 'emergencia' as const, instituicao: 'Nubank' }];

  const badBankTransfer = executeGoalTransfer(bancos, caixinhas, 'cx1', 'inexistente', 100, 'aporte');
  assert.equal(badBankTransfer.effectiveValor, 0);
  assert.equal(badBankTransfer.bancos[0].saldo, 1000);
  assert.equal(badBankTransfer.caixinhas[0].saldo, 500);

  const emptyBankTransfer = executeGoalTransfer(bancos, caixinhas, 'cx1', '', 100, 'withdraw');
  assert.equal(emptyBankTransfer.effectiveValor, 0);
  assert.equal(emptyBankTransfer.caixinhas[0].saldo, 500);

  const nanTransfer = executeGoalTransfer(bancos, caixinhas, 'cx1', 'b1', NaN, 'aporte');
  assert.equal(nanTransfer.effectiveValor, 0);

  const badSalaryBank = receiveSalary(bancos, caixinhas, 3000, 'inexistente', true);
  assert.equal(badSalaryBank.bancos[0].saldo, 1000);
  assert.equal(badSalaryBank.caixinhas[0].saldo, 500);

  const zeroSalary = receiveSalary(bancos, caixinhas, 0, 'b1', true);
  assert.equal(zeroSalary.bancos[0].saldo, 1000);
  assert.equal(zeroSalary.caixinhas[0].saldo, 500);
});

test('23. Bank Disambiguation: homonymous banks never duplicate refunds, edits, or deletions', () => {
  const b1 = { id: 'b1', nome: 'Nubank', tipo: 'Conta Digital' as const, saldo: 800, rendeJuros: true, pctCDI: 100 };
  const b2 = { id: 'b2', nome: 'Nubank', tipo: 'Conta Corrente' as const, saldo: 500, rendeJuros: false, pctCDI: 0 };

  // Fallback por nome (sem contaOrigemId): apenas o primeiro banco correspondente recebe o estorno
  const legacyExpense = {
    id: 'd1',
    moldeId: null,
    descricao: 'Internet',
    valor: 100,
    diaVencimento: 10,
    paga: true,
    categoria: 'Conectividade' as const,
    dataPagamento: '2026-05-10',
    contaOrigem: 'Nubank',
    contaOrigemId: null,
  };

  assert.equal(matchesExpenseOriginBank(b1, legacyExpense), true);
  assert.equal(matchesExpenseOriginBank(b2, legacyExpense), true);

  const refunded = refundExpenseInList([b1, b2], [legacyExpense], 'd1');
  assert.equal(refunded.bancos[0].saldo, 900);
  assert.equal(refunded.bancos[1].saldo, 500); // Nunca duplica para b2!

  const edited = editExpenseAmountInList([b1, b2], [legacyExpense], 'd1', 150);
  assert.equal(edited.bancos[0].saldo, 750);
  assert.equal(edited.bancos[1].saldo, 500);

  const deleted = deleteExpenseFromList([b1, b2], [legacyExpense], 'd1');
  assert.equal(deleted.bancos[0].saldo, 900);
  assert.equal(deleted.bancos[1].saldo, 500);

  // Quando contaOrigemId existe, casa estritamente por id
  const idExpense = { ...legacyExpense, contaOrigemId: 'b2' };
  assert.equal(matchesExpenseOriginBank(b1, idExpense), false);
  assert.equal(matchesExpenseOriginBank(b2, idExpense), true);
});

test('24. Calendar & DST Safety: clampDateToMonth, day-31 overflow, and Good Friday 2026', () => {
  // Fevereiro não-bissexto (2026) e bissexto (2024)
  const feb2026 = clampDateToMonth(2026, 1, 31);
  assert.equal(feb2026.getMonth(), 1);
  assert.equal(feb2026.getDate(), 28);

  const feb2024 = clampDateToMonth(2024, 1, 31);
  assert.equal(feb2024.getMonth(), 1);
  assert.equal(feb2024.getDate(), 29);

  // diaFixo: 31 em 10/02/2026 deve cair em 28/02/2026 (18 dias), não 03/03/2026
  const paydayFeb = getNextPaydayInfo({ tipo: 'diaFixo', diaFixo: 31, dataExata: null }, new Date(2026, 1, 10));
  assert.equal(paydayFeb.formattedDate, '28/02/2026');
  assert.equal(paydayFeb.daysRemaining, 18);

  // Cartão com corte dia 31 e vencimento dia 10 em 15/02/2026 -> fecha 28/02, vence 10/03 (23 dias)
  const cardFeb = calculateCreditCardGraceDays(31, 10, new Date(2026, 1, 15));
  assert.equal(cardFeb.daysToPay, 23);

  // Sexta-feira Santa 2026 cai em 03/04/2026 (Páscoa 05/04/2026)
  // Abril 2026: 01(1º), 02(2º), 03(Sexta-feira Santa), 04(Sáb), 05(Dom), 06(3º), 07(4º), 08(5º dia útil)
  const aprilFifth = calcularQuintoDiaUtil(2026, 3);
  assert.equal(aprilFifth.getFullYear(), 2026);
  assert.equal(aprilFifth.getMonth(), 3);
  assert.equal(aprilFifth.getDate(), 8);
});

test('25. Yield, High-Discount Card Simulation, FIRE +100, and Safe Daily Allowance', () => {
  // calculateCdiMonthlyYield
  const yld = calculateCdiMonthlyYield(10000, 100, 12, 17.5);
  assert.ok(yld.grossMonthly > 94 && yld.grossMonthly < 96);
  assert.ok(yld.netMonthly > 77 && yld.netMonthly < 80);
  assert.deepEqual(calculateCdiMonthlyYield(0, 100, 12), {
    grossMonthly: 0,
    netMonthly: 0,
    effectiveMonthlyRate: 0,
  });

  // simulateCashVsInstallments com desconto alto (50%): nunca acumula juros negativos
  const highDisc = simulateCashVsInstallments(1000, 50, 10, 0.85);
  assert.equal(highDisc.verdict, 'A_VISTA');
  assert.ok(highDisc.totalInterestEarned >= 0);

  // calculateSafeDailyAllowance com centavos exatos
  const dailyWithSalary = calculateSafeDailyAllowance({
    salarioLiquido: 5000,
    sobraPrevistaMes: 1000,
    saldoLivre: 1500,
    daysRemaining: 10,
  });
  assert.equal(dailyWithSalary, 100);

  const dailyNoSalary = calculateSafeDailyAllowance({
    salarioLiquido: 0,
    sobraPrevistaMes: 1000,
    saldoLivre: 20,
    daysRemaining: 3,
  });
  assert.equal(dailyNoSalary, 6.66);

  const dailyNegative = calculateSafeDailyAllowance({
    salarioLiquido: 5000,
    sobraPrevistaMes: 500,
    saldoLivre: -200,
    daysRemaining: 5,
  });
  assert.equal(dailyNegative, 0);
});

test('26. sumMonthlyExtraIncome sums all or only received extra incomes in exact cents', () => {
  assert.equal(sumMonthlyExtraIncome(undefined), 0);
  assert.equal(sumMonthlyExtraIncome([]), 0);

  const receitas = [
    { id: 'r1', descricao: 'Freela', valor: 0.1, categoria: 'Serviços', data: '2026-11-05', recebida: true },
    { id: 'r2', descricao: 'Reembolso', valor: 0.2, categoria: 'Outros', data: '2026-11-10', recebida: false },
    { id: 'r3', descricao: 'Dividendos', valor: 150.55, categoria: 'Investimentos', data: '2026-11-15', recebida: true },
  ];

  assert.equal(sumMonthlyExtraIncome(receitas), 150.85);
  assert.equal(sumMonthlyExtraIncome(receitas, true), 150.65);
});

test('27. generateInstallmentExpenses splits cents exactly and rolls over December to January', () => {
  const result = generateInstallmentExpenses({
    baseId: 'inst_notebook',
    descricao: 'Notebook',
    valorTotal: 100,
    totalParcelas: 3,
    competenciaInicial: '2026-11',
    categoria: 'Educação',
    vencimentoDia: 15,
    natureza: 'estilo_vida',
    contaOrigemId: 'b1',
    contaOrigem: 'Nubank',
  });

  assert.deepEqual(Object.keys(result), ['2026-11', '2026-12', '2027-01']);

  const p1 = result['2026-11'][0];
  const p2 = result['2026-12'][0];
  const p3 = result['2027-01'][0];

  assert.equal(p1.valor, 33.34);
  assert.equal(p2.valor, 33.33);
  assert.equal(p3.valor, 33.33);
  assert.equal(sumMoney([p1.valor, p2.valor, p3.valor]), 100);

  assert.equal(p1.descricao, 'Notebook (1/3)');
  assert.equal(p2.descricao, 'Notebook (2/3)');
  assert.equal(p3.descricao, 'Notebook (3/3)');
  assert.equal(p1.parcelaAtual, 1);
  assert.equal(p2.parcelaAtual, 2);
  assert.equal(p3.parcelaAtual, 3);
  assert.equal(p1.totalParcelas, 3);
  assert.equal(p1.grupoParcelamentoId, 'inst_notebook');
  assert.equal(p3.grupoParcelamentoId, 'inst_notebook');
});

test('28. simulateDebtPayoff compares Avalanche vs Snowball with compound interest and snowball rollover', () => {
  assert.deepEqual(simulateDebtPayoff([], 500, 'avalanche'), {
    months: 0,
    totalInterestPaid: 0,
    totalPaid: 0,
    order: [],
  });

  const debts = [
    { id: 'd_small_low', nome: 'Loja', saldoDevedor: 1000, taxaJurosMensal: 2, parcelaMinima: 100 },
    { id: 'd_big_high', nome: 'Cartão', saldoDevedor: 5000, taxaJurosMensal: 10, parcelaMinima: 200 },
  ];

  const avalanche = simulateDebtPayoff(debts, 500, 'avalanche');
  const snowball = simulateDebtPayoff(debts, 500, 'snowball');

  // Avalanche prioriza maior taxa (d_big_high 10% a.m.), pagando menos juros totais que Bola de Neve
  assert.ok(avalanche.totalInterestPaid < snowball.totalInterestPaid);
  assert.ok(avalanche.months > 0 && avalanche.months < 600);
  assert.ok(snowball.months > 0 && snowball.months < 600);

  // Snowball quita a menor dívida (d_small_low) primeiro
  assert.equal(snowball.order[0], 'd_small_low');
  assert.equal(snowball.order[1], 'd_big_high');

  // Fallback seguro quando parcelaMinima <= 0 não trava em 600 meses
  const noMinFallback = simulateDebtPayoff(
    [{ id: 'd_zero_min', nome: 'Sem Mínimo', saldoDevedor: 1000, taxaJurosMensal: 5, parcelaMinima: 0 }],
    0,
    'avalanche'
  );
  assert.ok(noMinFallback.months > 0 && noMinFallback.months < 600);
  assert.equal(noMinFallback.order[0], 'd_zero_min');
});

test('29. storage normalizeState and validateImportJson handle receitasPorMes and installment fields', () => {
  const norm = normalizeState({
    receitasPorMes: {
      '2026-11': [
        { id: 'r1', descricao: 'Bônus', valor: 500, categoria: 'Trabalho', data: '2026-11-10', recebida: true },
        { id: 'r_bad', descricao: 'Inválida', valor: -100, recebida: 'yes' },
        null,
      ],
      invalid_key: [{ id: 'x', valor: 10 }],
    },
    despesasPorMes: {
      '2026-11': [
        {
          id: 'inst_1_p1',
          descricao: 'Curso (1/2)',
          valor: 150,
          diaVencimento: 10,
          paga: false,
          categoria: 'Educação',
          parcelaAtual: 1,
          totalParcelas: 2,
          grupoParcelamentoId: 'inst_1',
        },
      ],
    },
  });

  assert.equal(norm.receitasPorMes['2026-11'].length, 2);
  assert.equal(norm.receitasPorMes['2026-11'][0].valor, 500);
  assert.equal(norm.receitasPorMes['2026-11'][1].valor, 0);
  assert.equal(norm.receitasPorMes['invalid_key'], undefined);
  assert.equal(norm.despesasPorMes['2026-11'][0].parcelaAtual, 1);
  assert.equal(norm.despesasPorMes['2026-11'][0].totalParcelas, 2);
  assert.equal(norm.despesasPorMes['2026-11'][0].grupoParcelamentoId, 'inst_1');

  const importCheck = validateImportJson(
    JSON.stringify({
      receitasPorMes: {
        '2026-11': [{ id: 'r1', descricao: 'Freela', valor: 300, categoria: 'Serviços', data: '2026-11-05', recebida: true }],
      },
    })
  );
  assert.equal(importCheck.ok, true);
  if (importCheck.ok) {
    assert.equal(importCheck.state.receitasPorMes['2026-11'][0].valor, 300);
  }
});

test('30. ALTO-04: toCents and fromCents prevent overflow/Infinity while preserving valid high monetary values', () => {
  assert.equal(MAX_SAFE_MONEY, 9_000_000_000_000);
  assert.equal(MAX_INSTALLMENTS, 600);

  // Overflow e valores não-finitos devem retornar 0 (nunca Infinity/-Infinity/NaN)
  assert.equal(toCents(1e308), 0);
  assert.equal(toCents(-1e308), 0);
  assert.equal(toCents(Infinity), 0);
  assert.equal(toCents(-Infinity), 0);
  assert.equal(toCents(NaN), 0);
  assert.equal(toCents(MAX_SAFE_MONEY + 1), 0);
  assert.equal(toCents(-(MAX_SAFE_MONEY + 1)), 0);

  assert.equal(fromCents(Infinity), 0);
  assert.equal(fromCents(-Infinity), 0);
  assert.equal(fromCents(NaN), 0);
  assert.equal(fromCents(MAX_SAFE_MONEY * 100 + 1), 0);
  assert.equal(fromCents(-(MAX_SAFE_MONEY * 100 + 1)), 0);

  // Valores altos válidos dentro de MAX_SAFE_MONEY são preservados com precisão inteira exata
  assert.equal(toCents(1_000_000_000.55), 100_000_000_055);
  assert.equal(fromCents(100_000_000_055), 1_000_000_000.55);
  assert.equal(toCents(-1_000_000_000.55), -100_000_000_055);
  assert.equal(fromCents(-100_000_000_055), -1_000_000_000.55);
  assert.equal(toCents(MAX_SAFE_MONEY), 900_000_000_000_000);
  assert.ok(Number.isSafeInteger(toCents(MAX_SAFE_MONEY)));
  assert.equal(fromCents(MAX_SAFE_MONEY * 100), MAX_SAFE_MONEY);
});

test('31. ALTO-04: parseQuickExpenseCommand rejects >500 chars and ignores 1e307 / >MAX_SAFE_MONEY candidates', () => {
  // Rejeita entradas acima de 500 caracteres
  const over500 = `Almoço ${'a'.repeat(500)} 45,90 pix`;
  assert.ok(over500.length > 500);
  assert.equal(parseQuickExpenseCommand(over500), null);
  assert.equal(parseQuickExpenseCommand('x'.repeat(501)), null);

  // Ignora candidato 1e307 (308 dígitos, < 500 chars) que antes causava 1e307 * 100 === Infinity
  const cmd1e307 = `Almoço 1${'0'.repeat(307)} pix`;
  assert.ok(cmd1e307.length <= 500);
  assert.equal(parseQuickExpenseCommand(cmd1e307), null);

  // Ignora candidato > MAX_SAFE_MONEY
  assert.equal(parseQuickExpenseCommand('Almoço 99999999999999 pix'), null);

  // Quando há candidato válido junto com 1e307, ignora o overflow e preserva o candidato válido
  const mixed = parseQuickExpenseCommand(`Almoço 45,90 1${'0'.repeat(307)} pix`);
  assert.ok(mixed !== null);
  assert.ok(Number.isFinite(mixed.valor));
  assert.equal(mixed.valor, 45.9);

  // Notação científica literal também nunca pode retornar Infinity
  const sci = parseQuickExpenseCommand('Almoço 1e307');
  if (sci !== null) {
    assert.ok(Number.isFinite(sci.valor) && sci.valor <= MAX_SAFE_MONEY);
  }
});

test('32. ALTO-04: simulateCashVsInstallments and generateInstallmentExpenses enforce MAX_INSTALLMENTS and block DoS/overflow', () => {
  // simulateCashVsInstallments com 1e9 parcelas completa instantaneamente com teto <= 600
  const t0 = performance.now();
  const sim = simulateCashVsInstallments(1000, 100, 1e9, 1);
  const simElapsedMs = performance.now() - t0;

  assert.ok(simElapsedMs < 200, `simulateCashVsInstallments demorou ${simElapsedMs}ms`);
  assert.equal(sim.installmentValue, Math.round((1000 / MAX_INSTALLMENTS) * 100) / 100);
  assert.ok(Number.isFinite(sim.cashPrice));
  assert.ok(Number.isFinite(sim.immediateDiscountValue));
  assert.ok(Number.isFinite(sim.totalInterestEarned));
  assert.ok(Number.isFinite(sim.finalCdiBalanceAfterInstallments));
  assert.ok(Number.isFinite(sim.netAdvantageForInstallments));
  assert.ok(Number.isFinite(sim.breakEvenDiscountPct));

  // Entradas não-finitas ou acima de MAX_SAFE_MONEY em simulateCashVsInstallments
  const simOverflow = simulateCashVsInstallments(1e308, Infinity, Infinity, Infinity);
  assert.equal(simOverflow.cashPrice, 0);
  assert.equal(simOverflow.installmentValue, 0);
  assert.ok(Number.isFinite(simOverflow.finalCdiBalanceAfterInstallments));

  // generateInstallmentExpenses com totalParcelas: 1e9 completa instantaneamente com <= 600 parcelas
  const t1 = performance.now();
  const generated = generateInstallmentExpenses({
    baseId: 'dos_guard',
    descricao: 'Teste Teto',
    valorTotal: 1000,
    totalParcelas: 1e9,
    competenciaInicial: '2026-11',
    categoria: 'Outros',
    vencimentoDia: 10,
  });
  const genElapsedMs = performance.now() - t1;

  const monthKeys = Object.keys(generated);
  assert.ok(genElapsedMs < 200, `generateInstallmentExpenses demorou ${genElapsedMs}ms`);
  assert.equal(monthKeys.length, MAX_INSTALLMENTS);
  const allInstallments = monthKeys.flatMap((k) => generated[k]);
  assert.equal(allInstallments.length, MAX_INSTALLMENTS);
  assert.equal(allInstallments[0].totalParcelas, MAX_INSTALLMENTS);
  assert.equal(sumMoney(allInstallments.map((i) => i.valor)), 1000);

  // Rejeita valorTotal não-finito ou acima de MAX_SAFE_MONEY e totalParcelas não-finito
  assert.deepEqual(
    generateInstallmentExpenses({
      baseId: 'inf_val',
      descricao: 'Infinito',
      valorTotal: Infinity,
      totalParcelas: 12,
      competenciaInicial: '2026-11',
      categoria: 'Outros',
      vencimentoDia: 10,
    }),
    {}
  );
  assert.deepEqual(
    generateInstallmentExpenses({
      baseId: 'over_val',
      descricao: 'Acima do teto',
      valorTotal: MAX_SAFE_MONEY + 1,
      totalParcelas: 12,
      competenciaInicial: '2026-11',
      categoria: 'Outros',
      vencimentoDia: 10,
    }),
    {}
  );
  assert.deepEqual(
    generateInstallmentExpenses({
      baseId: 'inf_parc',
      descricao: 'Parcelas infinitas',
      valorTotal: 1000,
      totalParcelas: Infinity,
      competenciaInicial: '2026-11',
      categoria: 'Outros',
      vencimentoDia: 10,
    }),
    {}
  );
});

test('33. BAIXO-01: sanitizeCsvCell strips C0 control chars before checking formula prefixes (blocks \\x01=CMD bypass)', () => {
  assert.equal(sanitizeCsvCell("\x01=CMD|' /C calc'!A0"), '"\'=CMD|\' /C calc\'!A0"');
  assert.equal(sanitizeCsvCell('\x00+1+1'), '"\'+1+1"');
  assert.equal(sanitizeCsvCell('\x07\x1F-SUM(A1:A2)'), '"\'-SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('\x02\n@HYPERLINK("http://evil")'), '"\'@HYPERLINK(""http://evil"")"');
  assert.equal(sanitizeCsvCell('\t=1+1'), '"\'=1+1"');
  assert.equal(sanitizeCsvCell('  \x00|calc  '), '"\'|calc"');
  assert.equal(sanitizeCsvCell('Alimentação R$ 45,90'), '"Alimentação R$ 45,90"');
});

test('34. MEDIO-02: validateImportJson rejects payloads exceeding MAX_BACKUP_FILE_BYTES immediately', () => {
  assert.equal(MAX_BACKUP_FILE_BYTES, 10 * 1024 * 1024);
  const oversizedPayload = `{"bancos":[{"id":"1","nome":"${'a'.repeat(MAX_BACKUP_FILE_BYTES)}"}]}`;
  assert.ok(oversizedPayload.length > MAX_BACKUP_FILE_BYTES);

  const t0 = performance.now();
  const res = validateImportJson(oversizedPayload);
  const elapsedMs = performance.now() - t0;

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.match(res.error, /10\s*MB|limite/i);
  }
  assert.ok(elapsedMs < 100, `validateImportJson demorou ${elapsedMs}ms para rejeitar payload gigante`);
});

test('35. MEDIO-02: normalizeState clamps 1e308 to MAX_SAFE_MONEY, truncates/cleans Bidi strings, and caps collections/months/installments', () => {
  assert.equal(MAX_COLLECTION_ITEMS, 2000);
  assert.equal(MAX_STRING_LEN, 300);
  const giantBidi = `Nubank\u202E\u2066\x00\x07${'X'.repeat(500)}`;

  const giantBanks = Array.from({ length: MAX_COLLECTION_ITEMS + 250 }, (_, idx) => ({
    id: `b_${idx}`,
    nome: idx === 0 ? giantBidi : `Banco ${idx}`,
    tipo: 'Conta Digital',
    saldo: idx === 0 ? 1e308 : idx === 1 ? -1e308 : 100,
    rendeJuros: true,
    pctCDI: idx === 0 ? 1e308 : 100,
  }));

  const manyMonths: Record<string, any[]> = {};
  for (let i = 0; i < 260; i++) {
    const year = 2000 + Math.floor(i / 12);
    const month = String((i % 12) + 1).padStart(2, '0');
    const key = `${year}-${month}`;
    manyMonths[key] =
      i === 0
        ? Array.from({ length: MAX_COLLECTION_ITEMS + 100 }, (_, j) => ({
            id: `e_${j}`,
            descricao: j === 0 ? giantBidi : `Item ${j}`,
            valor: j === 0 ? 1e308 : 10,
            diaVencimento: 10,
            paga: false,
            categoria: 'Outros',
            parcelaAtual: 999999,
            totalParcelas: 999999,
          }))
        : [{ id: `e_${i}`, descricao: 'Conta', valor: 50, diaVencimento: 10, paga: false, categoria: 'Outros' }];
  }

  const manyIncomeMonths: Record<string, any[]> = {};
  for (let i = 0; i < 260; i++) {
    const year = 2000 + Math.floor(i / 12);
    const month = String((i % 12) + 1).padStart(2, '0');
    const key = `${year}-${month}`;
    manyIncomeMonths[key] =
      i === 0
        ? Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, j) => ({
            id: `r_${j}`,
            descricao: j === 0 ? giantBidi : `Rec ${j}`,
            valor: j === 0 ? 1e308 : 20,
            categoria: 'Serviços',
            data: `${key}-05`,
            recebida: true,
          }))
        : [{ id: `r_${i}`, descricao: 'Extra', valor: 10, categoria: 'Outros', data: `${key}-01`, recebida: false }];
  }

  const giantCaixinhas = Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
    id: `cx_${i}`,
    nome: i === 0 ? giantBidi : `Cx ${i}`,
    saldo: i === 0 ? 1e308 : 10,
    aporteMensal: i === 0 ? 1e308 : 10,
    meta: i === 0 ? 1e308 : 100,
    tipo: 'emergencia',
    instituicao: i === 0 ? giantBidi : 'Banco',
    pctCDI: i === 0 ? 1e308 : 100,
  }));

  const giantCartoes = Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
    id: `c_${i}`,
    nome: i === 0 ? giantBidi : `Card ${i}`,
    diaCorte: 10,
    diaVencimento: 17,
    beneficio: 'Cashback',
    limiteTotal: i === 0 ? 1e308 : 1000,
    faturaAtual: i === 0 ? 1e308 : 0,
  }));

  const giantDividas = Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
    id: `d_${i}`,
    nome: i === 0 ? giantBidi : `Div ${i}`,
    saldoDevedor: i === 0 ? 1e308 : 100,
    taxaJurosMensal: i === 0 ? 1e308 : 2,
    parcelaMinima: i === 0 ? 1e308 : 50,
  }));

  const giantMolde = Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
    id: `m_${i}`,
    descricao: i === 0 ? giantBidi : `Molde ${i}`,
    valorPadrao: i === 0 ? 1e308 : 100,
    diaVencimento: 10,
    categoria: 'Moradia',
    ativa: true,
  }));

  const giantHistorico = Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
    id: `h_${i}`,
    competencia: '2026-11',
    mesLabel: i === 0 ? giantBidi : 'Nov/2026',
    proventos: [{ id: 'p1', nome: 'Base', valor: i === 0 ? 1e308 : 1000 }],
    descontos: [],
    bruto: i === 0 ? 1e308 : 1000,
    descontosTotal: 0,
    liquido: i === 0 ? 1e308 : 1000,
  }));

  const norm = normalizeState({
    bancos: giantBanks,
    caixinhas: giantCaixinhas,
    cartoes: giantCartoes,
    dividas: giantDividas,
    salario: {
      proventos: Array.from({ length: MAX_COLLECTION_ITEMS + 50 }, (_, i) => ({
        id: `p_${i}`,
        nome: i === 0 ? giantBidi : `Prov ${i}`,
        valor: i < 2 ? 1e308 : 10,
      })),
      descontos: [{ id: 'd1', nome: 'IR', valor: 1e308 }],
    },
    historicoContracheques: giantHistorico,
    despesasFixasMolde: giantMolde,
    despesasPorMes: manyMonths,
    receitasPorMes: manyIncomeMonths,
  });

  // Magnitude travada em ±MAX_SAFE_MONEY
  assert.equal(norm.bancos[0].saldo, MAX_SAFE_MONEY);
  assert.equal(norm.bancos[1].saldo, -MAX_SAFE_MONEY);
  assert.equal(norm.bancos[0].pctCDI, MAX_SAFE_MONEY);
  assert.equal(norm.caixinhas[0].saldo, MAX_SAFE_MONEY);
  assert.equal(norm.caixinhas[0].meta, MAX_SAFE_MONEY);
  assert.equal(norm.caixinhas[0].aporteMensal, MAX_SAFE_MONEY);
  assert.equal(norm.cartoes[0].limiteTotal, MAX_SAFE_MONEY);
  assert.equal(norm.cartoes[0].faturaAtual, MAX_SAFE_MONEY);
  assert.equal(norm.dividas[0].saldoDevedor, MAX_SAFE_MONEY);
  assert.equal(norm.dividas[0].parcelaMinima, MAX_SAFE_MONEY);
  assert.equal(norm.salario.bruto, MAX_SAFE_MONEY);
  assert.equal(norm.historicoContracheques[0].bruto, MAX_SAFE_MONEY);
  assert.equal(norm.despesasFixasMolde[0].valorPadrao, MAX_SAFE_MONEY);
  assert.equal(norm.despesasPorMes['2000-01'][0].valor, MAX_SAFE_MONEY);
  assert.equal(norm.receitasPorMes['2000-01'][0].valor, MAX_SAFE_MONEY);

  // Strings truncadas em MAX_STRING_LEN (300) sem controles C0/C1 nem Bidi overrides
  assert.equal(norm.bancos[0].nome.length, MAX_STRING_LEN);
  assert.equal(norm.bancos[0].nome.includes('\u202E'), false);
  assert.equal(norm.bancos[0].nome.includes('\u2066'), false);
  assert.equal(norm.bancos[0].nome.includes('\x00'), false);
  assert.equal(norm.caixinhas[0].instituicao.length, MAX_STRING_LEN);
  assert.equal(norm.historicoContracheques[0].mesLabel.length, MAX_STRING_LEN);
  assert.equal(norm.despesasPorMes['2000-01'][0].descricao.length, MAX_STRING_LEN);
  assert.equal(norm.despesasPorMes['2000-01'][0].descricao.includes('\u202E'), false);

  // Limites de coleções, competências e parcelas
  assert.equal(norm.bancos.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.caixinhas.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.cartoes.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.dividas.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.salario.proventos.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.historicoContracheques.length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.despesasFixasMolde.length, MAX_COLLECTION_ITEMS);
  assert.equal(Object.keys(norm.despesasPorMes).length, 240);
  assert.equal(norm.despesasPorMes['2000-01'].length, MAX_COLLECTION_ITEMS);
  assert.equal(Object.keys(norm.receitasPorMes).length, 240);
  assert.equal(norm.receitasPorMes['2000-01'].length, MAX_COLLECTION_ITEMS);
  assert.equal(norm.despesasPorMes['2000-01'][0].parcelaAtual, MAX_INSTALLMENTS);
  assert.equal(norm.despesasPorMes['2000-01'][0].totalParcelas, MAX_INSTALLMENTS);
});

test('36. v4.1 Signed Backup Envelope (SHA-256) & Freshness Monitor: accepts intact, rejects 1-cent tamper, supports v4.0/v3.4 legacy', async () => {
  // Vetor oficial NIST SHA-256 para "abc"
  const abcHash = await computeSha256Hex('abc');
  assert.equal(abcHash, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  // Monitor de frescor de backup
  assert.equal(LAST_BACKUP_AT_KEY, 'FINTRACK_LAST_BACKUP_AT');
  assert.equal(getDaysSinceLastBackup(new Date('2026-11-24T12:00:00.000Z')), null);
  recordBackupTimestamp('2026-11-14T10:00:00.000Z');
  assert.equal(getDaysSinceLastBackup(new Date('2026-11-24T15:00:00.000Z')), 10);
  assert.equal(getDaysSinceLastBackup(new Date('2026-11-14T12:00:00.000Z')), 0);

  // 1. Backup v4.1 íntegro (incluindo formatação indentada JSON.stringify(..., null, 2))
  const demoState = createDemoSampleState('2026-11');
  const envelope = await createBackupEnvelopeV41(demoState, '2026-11-24T10:00:00.000Z');
  assert.equal(envelope.appName, 'FinTrack');
  assert.equal(envelope.schemaVersion, '4.1');
  assert.equal(envelope.exportedAt, '2026-11-24T10:00:00.000Z');
  assert.match(envelope.integritySha256, /^[0-9a-f]{64}$/);

  const validImport = await verifyAndImportBackupJson(JSON.stringify(envelope, null, 2));
  assert.equal(validImport.ok, true);
  if (validImport.ok) {
    assert.equal(validImport.verifiedHash, true);
    assert.deepEqual(validImport.state, demoState);
  }

  // 2. Backup v4.1 adulterado em +1 centavo após gerar o hash -> DEVE rejeitar com erro em 3 partes
  const tamperedEnvelope = structuredClone(envelope);
  tamperedEnvelope.data.bancos[0].saldo = addMoney(tamperedEnvelope.data.bancos[0].saldo, 0.01);
  const tamperedImport = await verifyAndImportBackupJson(JSON.stringify(tamperedEnvelope, null, 2));
  assert.equal(tamperedImport.ok, false);
  if (!tamperedImport.ok) {
    assert.equal(
      tamperedImport.error,
      'Não foi possível restaurar o backup. A assinatura de integridade SHA-256 não confere (arquivo corrompido ou adulterado). Exporte um novo arquivo íntegro ou selecione outro backup.'
    );
  }

  // Tentativa de bypass trocando integritySha256 por null ou string truncada
  const nullHashAttempt = await verifyAndImportBackupJson(
    JSON.stringify({ ...envelope, integritySha256: null })
  );
  assert.equal(nullHashAttempt.ok, false);

  // 3. Backup legado v4.0 (sem integritySha256) -> aceito com verifiedHash: false
  const legacyV40Import = await verifyAndImportBackupJson(JSON.stringify(demoState));
  assert.equal(legacyV40Import.ok, true);
  if (legacyV40Import.ok) {
    assert.equal(legacyV40Import.verifiedHash, false);
    assert.deepEqual(legacyV40Import.state, demoState);
  }

  // 4. Backup legado v3.4 (sem integritySha256) -> aceito com verifiedHash: false
  const legacyV34Import = await verifyAndImportBackupJson(
    JSON.stringify({
      schemaVersion: '3.4',
      contasBancarias: [{ id: 'b1', nome: 'Nubank', saldo: 1200, rendeJuros: true }],
      configuracoes: { competenciaAtual: '2026-11' },
    })
  );
  assert.equal(legacyV34Import.ok, true);
  if (legacyV34Import.ok) {
    assert.equal(legacyV34Import.verifiedHash, false);
    assert.equal(legacyV34Import.state.bancos[0].saldo, 1200);
  }
});

test('37. v4.1 Demo Sample State: passes cleanly through normalizeState with realistic BR CLT 2026 payroll and coherent balances', () => {
  const demo = createDemoSampleState('2026-11');
  const normalized = normalizeState(demo);

  // Deve passar idempotente por normalizeState sem perder ou truncar nenhum campo
  assert.deepEqual(normalized, demo);

  // Coerência salarial CLT R$ 6.500 bruto com INSS/IRRF 2026 oficiais
  const officialTaxes = calculateOfficialPayrollTaxes(6500, 0);
  assert.equal(demo.salario.bruto, 6500);
  assert.equal(demo.salario.descontosTotal, addMoney(officialTaxes.inss, officialTaxes.irrf));
  assert.equal(demo.salario.liquido, officialTaxes.estimatedNetSalary);
  assert.ok(demo.salario.liquido > 0);

  // 2 contas (Nubank / Itaú), 3 caixinhas (Emergência / Viagem / FIRE), 1 cartão, molde fixo, despesas pagas+pendentes e 1 freela
  assert.equal(demo.bancos.length, 2);
  assert.ok(demo.bancos.some((b) => /nubank/i.test(b.nome)));
  assert.ok(demo.bancos.some((b) => /ita[uú]/i.test(b.nome)));
  assert.ok(demo.bancos.every((b) => Number.isFinite(b.saldo) && b.saldo > 0));

  assert.equal(demo.caixinhas.length, 3);
  assert.deepEqual(
    new Set(demo.caixinhas.map((c) => c.tipo)),
    new Set(['emergencia', 'viagem', 'aposentadoria'])
  );
  assert.ok(demo.caixinhas.every((c) => Number.isFinite(c.saldo) && c.saldo > 0 && c.aporteMensal > 0));

  assert.equal(demo.cartoes.length, 1);
  assert.ok(demo.despesasFixasMolde.length >= 2);

  const monthExpenses = demo.despesasPorMes['2026-11'];
  assert.ok(Array.isArray(monthExpenses) && monthExpenses.length >= 4);
  assert.ok(monthExpenses.some((e) => e.paga === true));
  assert.ok(monthExpenses.some((e) => e.paga === false));
  assert.ok(monthExpenses.every((e) => Number.isFinite(e.valor) && e.valor > 0));

  const monthIncomes = demo.receitasPorMes['2026-11'];
  assert.equal(monthIncomes.length, 1);
  assert.ok(monthIncomes[0].valor > 0);

  // Saldo livre real positivo (bancos cobrem as contas pendentes com folga saudável)
  const totalBanks = sumMoney(demo.bancos.map((b) => b.saldo));
  const pendingTotal = sumMoney(monthExpenses.filter((e) => !e.paga).map((e) => e.valor));
  assert.ok(subMoney(totalBanks, pendingTotal) >= 300);
});

test('38. v4.1 Analytics Engine: calculateCategoryBreakdown, generateFireWealthCurve, and classifyExpenseDueStatus', () => {
  // 1. calculateCategoryBreakdown: centavos exatos, ordenação decrescente e percentual 1 casa decimal
  assert.deepEqual(calculateCategoryBreakdown([]), []);

  const breakdown = calculateCategoryBreakdown([
    {
      id: 'e1',
      moldeId: null,
      descricao: 'Feira A',
      valor: 0.1,
      diaVencimento: 5,
      paga: true,
      categoria: 'Alimentação',
      dataPagamento: '2026-11-05',
      contaOrigem: 'Nubank',
    },
    {
      id: 'e2',
      moldeId: null,
      descricao: 'Feira B',
      valor: 0.2,
      diaVencimento: 12,
      paga: false,
      categoria: 'Alimentação',
      dataPagamento: null,
      contaOrigem: null,
    },
    {
      id: 'e3',
      moldeId: null,
      descricao: 'Cinema',
      valor: 0.7,
      diaVencimento: 20,
      paga: false,
      categoria: 'Lazer',
      dataPagamento: null,
      contaOrigem: null,
    },
  ]);

  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].categoria, 'Lazer');
  assert.equal(breakdown[0].valor, 0.7);
  assert.equal(breakdown[0].percentual, 70);
  assert.equal(breakdown[0].count, 1);
  assert.equal(breakdown[0].isEssential, false);

  assert.equal(breakdown[1].categoria, 'Alimentação');
  assert.equal(breakdown[1].valor, 0.3);
  assert.equal(breakdown[1].percentual, 30);
  assert.equal(breakdown[1].count, 2);
  assert.equal(breakdown[1].isEssential, true);

  // 2. generateFireWealthCurve: year 0..N, limites [1, 50], juros compostos reais
  const defaultCurve = generateFireWealthCurve({
    currentPatrimony: 10000,
    monthlyContribution: 1000,
  });
  assert.equal(defaultCurve.length, 21); // years 0..20
  assert.deepEqual(defaultCurve[0], {
    year: 0,
    totalInvested: 10000,
    totalCompound: 10000,
  });
  assert.equal(defaultCurve[1].year, 1);
  assert.equal(defaultCurve[1].totalInvested, 22000); // 10k + 12 * 1k
  assert.ok(defaultCurve[1].totalCompound > defaultCurve[1].totalInvested);
  assert.equal(defaultCurve[20].totalInvested, 250000); // 10k + 240 * 1k
  assert.ok(defaultCurve[20].totalCompound > defaultCurve[20].totalInvested);

  // Clamp years [1, 50] e taxa 0%
  const minClamped = generateFireWealthCurve({
    currentPatrimony: 5000,
    monthlyContribution: 500,
    annualRealRatePct: 0,
    years: 0,
  });
  assert.equal(minClamped.length, 2); // 0..1
  assert.equal(minClamped[1].totalInvested, 11000);
  assert.equal(minClamped[1].totalCompound, 11000);

  const maxClamped = generateFireWealthCurve({
    currentPatrimony: 1000,
    monthlyContribution: 100,
    years: 999,
  });
  assert.equal(maxClamped.length, 51); // 0..50
  assert.equal(maxClamped[50].year, 50);

  // 3. classifyExpenseDueStatus: paga | vencida | vence_breve | no_prazo
  const refToday = new Date(2026, 10, 10, 15, 30, 0); // 10/11/2026
  assert.equal(
    classifyExpenseDueStatus({ paga: true, diaVencimento: 1 }, '2026-11', refToday),
    'paga'
  );
  assert.equal(
    classifyExpenseDueStatus({ paga: false, diaVencimento: 9 }, '2026-11', refToday),
    'vencida'
  );
  assert.equal(
    classifyExpenseDueStatus({ paga: false, diaVencimento: 10 }, '2026-11', refToday),
    'vence_breve'
  );
  assert.equal(
    classifyExpenseDueStatus({ paga: false, diaVencimento: 13 }, '2026-11', refToday),
    'vence_breve'
  );
  assert.equal(
    classifyExpenseDueStatus({ paga: false, diaVencimento: 14 }, '2026-11', refToday),
    'no_prazo'
  );
  // Clamp de fevereiro (dia 31 em 2026-02 vira 28/02/2026; em 26/02 faltam 2 dias -> vence_breve)
  assert.equal(
    classifyExpenseDueStatus({ paga: false, diaVencimento: 31 }, '2026-02', new Date(2026, 1, 26)),
    'vence_breve'
  );
});

test('appendLedgerEntry prepends newest entry, enforces MAX_LEDGER_ITEMS cap, and sanitizes Infinity/negative values', () => {
  const mkEntry = (id: string, valor: number): LedgerEntry => ({
    id,
    timestamp: '2026-11-10T12:00:00.000Z',
    competencia: '2026-11',
    tipo: 'pix',
    descricao: `Lancamento ${id}`,
    valor,
    direcao: 'saida',
    contaNome: 'Nubank',
  });

  // Ordenação mais recente primeiro + arredondamento em centavos exatos
  let list = appendLedgerEntry(undefined, mkEntry('m1', 10.105));
  list = appendLedgerEntry(list, mkEntry('m2', 25.5));
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'm2');
  assert.equal(list[1].id, 'm1');
  assert.equal(list[1].valor, 10.11);

  // Proteção contra Infinity, NaN, negativos e valores acima de MAX_SAFE_MONEY
  list = appendLedgerEntry(list, mkEntry('m_inf', Infinity));
  list = appendLedgerEntry(list, mkEntry('m_neg', -150));
  list = appendLedgerEntry(list, mkEntry('m_big', MAX_SAFE_MONEY + 1000));
  assert.equal(list[0].valor, 0);
  assert.equal(list[1].valor, 0);
  assert.equal(list[2].valor, 0);

  // Limite estrito de MAX_LEDGER_ITEMS (500)
  const fullList: LedgerEntry[] = Array.from({ length: MAX_LEDGER_ITEMS }, (_, idx) =>
    mkEntry(`old_${idx}`, idx + 1)
  );
  const capped = appendLedgerEntry(fullList, mkEntry('newest', 99.9));
  assert.equal(capped.length, MAX_LEDGER_ITEMS);
  assert.equal(capped[0].id, 'newest');
  assert.equal(capped[MAX_LEDGER_ITEMS - 1].id, `old_${MAX_LEDGER_ITEMS - 2}`);
});

test('evaluatePocketPurchase classifies tranquilo, atencao, risco, diariaSegura === 0, card grace days, and amount > MAX_SAFE_MONEY', () => {
  // 1. Cenário tranquilo + cartão com fôlego >= 20 dias
  const tranquilo = evaluatePocketPurchase({
    amount: 100,
    saldoLivre: 1500,
    diariaSegura: 100,
    valorHoraLiquido: 25,
    bestCardName: 'Nubank Ultravioleta',
    bestCardGraceDays: 32,
  });
  assert.equal(tranquilo.status, 'tranquilo');
  assert.equal(tranquilo.valor, 100);
  assert.equal(tranquilo.saldoLivreApos, 1400);
  assert.equal(tranquilo.diasDeDiariaConsumidos, 1);
  assert.equal(tranquilo.horasDeVida, 4);
  assert.match(tranquilo.recomendacao, /Nubank Ultravioleta/);
  assert.match(tranquilo.recomendacao, /32 dias/);

  // 2. Cenário atencao (consome > 3 dias de diária mesmo com saldo >= 300)
  const atencaoDiaria = evaluatePocketPurchase({
    amount: 400,
    saldoLivre: 1200,
    diariaSegura: 100,
    valorHoraLiquido: 40,
  });
  assert.equal(atencaoDiaria.status, 'atencao');
  assert.equal(atencaoDiaria.saldoLivreApos, 800);
  assert.equal(atencaoDiaria.diasDeDiariaConsumidos, 4);
  assert.equal(atencaoDiaria.horasDeVida, 10);

  // 3. Cenário atencao (saldo livre após < 300 mesmo consumindo <= 3 dias)
  const atencaoSaldo = evaluatePocketPurchase({
    amount: 100,
    saldoLivre: 350,
    diariaSegura: 100,
    valorHoraLiquido: 25,
  });
  assert.equal(atencaoSaldo.status, 'atencao');
  assert.equal(atencaoSaldo.saldoLivreApos, 250);

  // 4. Cenário risco (saldoLivreApos < 0)
  const risco = evaluatePocketPurchase({
    amount: 500,
    saldoLivre: 200,
    diariaSegura: 50,
    valorHoraLiquido: 25,
    bestCardName: 'Inter Black',
    bestCardGraceDays: 25,
  });
  assert.equal(risco.status, 'risco');
  assert.equal(risco.saldoLivreApos, -300);
  assert.equal(risco.diasDeDiariaConsumidos, 10);
  assert.match(risco.recomendacao, /Inter Black/);

  // 5. Cenário diariaSegura === 0 com compra > 0 -> Infinity dias consumidos -> atencao (se saldo >= 0)
  const semDiaria = evaluatePocketPurchase({
    amount: 50,
    saldoLivre: 1000,
    diariaSegura: 0,
    valorHoraLiquido: 25,
  });
  assert.equal(semDiaria.diasDeDiariaConsumidos, Infinity);
  assert.equal(semDiaria.status, 'atencao');

  // 6. Cenário amount > MAX_SAFE_MONEY -> sanitizado para 0 sem NaN/Infinity
  const overflow = evaluatePocketPurchase({
    amount: MAX_SAFE_MONEY + 5000,
    saldoLivre: 1000,
    diariaSegura: 100,
    valorHoraLiquido: 25,
  });
  assert.equal(overflow.valor, 0);
  assert.equal(overflow.saldoLivreApos, 1000);
  assert.equal(overflow.diasDeDiariaConsumidos, 0);
  assert.equal(overflow.status, 'tranquilo');
});

test('normalizeState sanitizes movimentacoes (Bidi, invalid enums, > 500 items) and salariosRecebidosMeses (format + dedupe)', () => {
  const overflowMovs = [
    // Entrada válida com Bidi override e caracteres de controle
    {
      id: 'mov_\u202E1',
      timestamp: '2026-11-10T10:00:00.000Z\u202E',
      competencia: '2026-11',
      tipo: 'pix',
      descricao: '\u202EAlmoço Executivo\x00',
      valor: 45.9,
      direcao: 'saida',
      contaNome: '\u2066Nubank\u2069',
    },
    // Enum de tipo inválido -> rejeitado
    {
      id: 'mov_bad_type',
      timestamp: '2026-11-10T10:01:00.000Z',
      competencia: '2026-11',
      tipo: 'tipo_injetado',
      descricao: 'Invalido',
      valor: 100,
      direcao: 'saida',
    },
    // Enum de direção inválido -> rejeitado
    {
      id: 'mov_bad_dir',
      timestamp: '2026-11-10T10:02:00.000Z',
      competencia: '2026-11',
      tipo: 'salario',
      descricao: 'Direcao Invalida',
      valor: 5000,
      direcao: 'lateral',
    },
    // Valor negativo / infinito -> sanitizado para 0
    {
      id: 'mov_neg',
      timestamp: '2026-11-10T10:03:00.000Z',
      competencia: '2026-11',
      tipo: 'estorno',
      descricao: 'Estorno teste',
      valor: -50,
      direcao: 'entrada',
    },
    // Mais 520 itens válidos para testar teto MAX_LEDGER_ITEMS (500)
    ...Array.from({ length: 520 }, (_, i) => ({
      id: `mov_bulk_${i}`,
      timestamp: '2026-11-10T11:00:00.000Z',
      competencia: '2026-11',
      tipo: 'despesa_paga',
      descricao: `Item ${i}`,
      valor: 10,
      direcao: 'saida',
    })),
  ];

  const normalized = normalizeState({
    movimentacoes: overflowMovs,
    salariosRecebidosMeses: [
      '2026-10',
      '2026-11',
      '2026-10', // duplicado
      '2026-1', // formato inválido
      '11/2026', // formato inválido
      '2026-11-01', // formato inválido
      12345, // tipo inválido
      null,
      '2026-12',
    ],
  });

  // Slice de entrada limita a 500 itens, removendo os 2 de enum inválido -> 498 válidos
  assert.ok(normalized.movimentacoes.length <= MAX_LEDGER_ITEMS);
  assert.equal(normalized.movimentacoes.length, 498);
  assert.equal(normalized.movimentacoes[0].id, 'mov_1');
  assert.equal(normalized.movimentacoes[0].descricao, 'Almoço Executivo');
  assert.equal(normalized.movimentacoes[0].contaNome, 'Nubank');
  assert.equal(normalized.movimentacoes[0].timestamp, '2026-11-10T10:00:00.000Z');
  assert.equal(normalized.movimentacoes[1].id, 'mov_neg');
  assert.equal(normalized.movimentacoes[1].valor, 0);
  assert.ok(!normalized.movimentacoes.some((m) => m.id === 'mov_bad_type' || m.id === 'mov_bad_dir'));

  // salariosRecebidosMeses: apenas YYYY-MM válidos e deduplicados
  assert.deepEqual(normalized.salariosRecebidosMeses, ['2026-10', '2026-11', '2026-12']);

  // createDemoSampleState traz movimentacoes realistas e salariosRecebidosMeses inicializado
  const demo = createDemoSampleState('2026-11');
  assert.ok(demo.movimentacoes.length >= 3 && demo.movimentacoes.length <= 4);
  assert.deepEqual(demo.salariosRecebidosMeses, []);
});

test('42. calculateMonthPaceProjection projeta o fim do mês com centavos exatos', () => {
  const result = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 3000,
    pendingTotal: 500,
    totalBanks: 5000,
    monthlyBudget: 4000,
    today: new Date(2026, 11, 15),
  });

  assert.equal(result.daysInMonth, 31);
  assert.equal(result.daysElapsed, 15);
  assert.equal(result.daysRemaining, 16);
  assert.equal(result.dailyPace, 200);
  assert.equal(result.projectedVariableRemaining, 3200);
  assert.equal(result.projectedMonthTotal, 6700);
  assert.equal(result.projectedEndBalance, 1300);
  assert.equal(result.budgetUsagePct, 167.5);
  assert.equal(result.periodEndLabel, '31/12');
  assert.equal(result.status, 'acima_do_orcamento');
});

test('43. calculateMonthPaceProjection usa apenas compromissos quando ainda não há ritmo', () => {
  const result = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 0,
    pendingTotal: 800,
    totalBanks: 4000,
    monthlyBudget: 4000,
    today: new Date(2026, 11, 7),
  });

  assert.equal(result.daysElapsed, 7);
  assert.equal(result.dailyPace, 0);
  assert.equal(result.projectedVariableRemaining, 0);
  assert.equal(result.projectedMonthTotal, 800);
  assert.equal(result.projectedEndBalance, 3200);
  assert.equal(result.budgetUsagePct, 20);
  assert.equal(result.status, 'dentro_do_orcamento');
});

test('44. calculateMonthPaceProjection fecha mês passado e não projeta mês futuro', () => {
  const past = calculateMonthPaceProjection({
    competencia: '2026-11',
    spentToDate: 1000,
    pendingTotal: 200,
    totalBanks: 5000,
    monthlyBudget: 3000,
    today: new Date(2026, 11, 7),
  });
  assert.equal(past.daysElapsed, 30);
  assert.equal(past.daysRemaining, 0);
  assert.equal(past.projectedVariableRemaining, 0);
  assert.equal(past.projectedMonthTotal, 1200);
  assert.equal(past.projectedEndBalance, 4800);
  assert.equal(past.status, 'dentro_do_orcamento');

  const future = calculateMonthPaceProjection({
    competencia: '2027-01',
    spentToDate: 1000,
    pendingTotal: 200,
    totalBanks: 5000,
    monthlyBudget: 3000,
    today: new Date(2026, 11, 7),
  });
  assert.equal(future.daysElapsed, 0);
  assert.equal(future.daysRemaining, 31);
  assert.equal(future.dailyPace, 0);
  assert.equal(future.projectedMonthTotal, 1200);
  assert.equal(future.status, 'dentro_do_orcamento');
});

test('45. calculateMonthPaceProjection classifica atenção acima do orçamento e sem dados', () => {
  const atencao = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 1300,
    pendingTotal: 0,
    totalBanks: 10000,
    monthlyBudget: 4000,
    today: new Date(2026, 11, 10),
  });
  assert.equal(atencao.projectedMonthTotal, 4030);
  assert.equal(atencao.status, 'atencao');

  const semDados = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 0,
    pendingTotal: 0,
    totalBanks: 0,
    monthlyBudget: 4000,
    today: new Date(2026, 11, 10),
  });
  assert.equal(semDados.status, 'sem_dados');
  assert.equal(semDados.budgetUsagePct, 0);

  const semOrcamento = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 0,
    pendingTotal: 500,
    totalBanks: 300,
    monthlyBudget: 0,
    today: new Date(2026, 11, 10),
  });
  assert.equal(semOrcamento.status, 'acima_do_orcamento');
  assert.equal(semOrcamento.projectedEndBalance, -200);
});

test('46. calculateMonthPaceProjection usa o mês atual quando a competência é inválida', () => {
  const result = calculateMonthPaceProjection({
    competencia: 'mes-invalido',
    spentToDate: 100,
    pendingTotal: 0,
    totalBanks: 1000,
    monthlyBudget: 1000,
    today: new Date(2026, 11, 7),
  });

  assert.equal(result.daysInMonth, 31);
  assert.equal(result.daysElapsed, 7);
  assert.equal(result.periodEndLabel, '31/12');
  assert.equal(result.dailyPace, 14.29);
});

const compraNoCartao = (overrides: Partial<ExpenseItem> = {}) => ({
  id: 'cmp',
  moldeId: null,
  descricao: 'Compra',
  valor: 0,
  diaVencimento: 17,
  paga: false,
  categoria: 'Alimentação' as const,
  dataPagamento: null,
  contaOrigem: null,
  contaOrigemId: null,
  cartaoId: 'c1',
  ...overrides,
});

test('47. getCardInvoiceDates determina fechamento e vencimento da fatura de uma compra', () => {
  // Compra em 09/05, fecha dia 10, vence dia 17 -> fecha em 10/05 e vence em 17/05
  const antesDoCorte = getCardInvoiceDates(10, 17, new Date(2026, 4, 9));
  assert.equal(getLocalDateKey(antesDoCorte.closeDate), '2026-05-10');
  assert.equal(getLocalDateKey(antesDoCorte.dueDate), '2026-05-17');

  // Compra no dia do corte (10/05) -> cai na fatura que fecha em 10/06 e vence em 17/06
  const noDiaDoCorte = getCardInvoiceDates(10, 17, new Date(2026, 4, 10));
  assert.equal(getLocalDateKey(noDiaDoCorte.closeDate), '2026-06-10');
  assert.equal(getLocalDateKey(noDiaDoCorte.dueDate), '2026-06-17');

  // Cartão que fecha dia 25 e vence dia 05 do mês seguinte: compra em 20/05 -> fecha 25/05, vence 05/06
  const venceNoMesSeguinte = getCardInvoiceDates(25, 5, new Date(2026, 4, 20));
  assert.equal(getLocalDateKey(venceNoMesSeguinte.closeDate), '2026-05-25');
  assert.equal(getLocalDateKey(venceNoMesSeguinte.dueDate), '2026-06-05');

  // Corte dia 31 em fevereiro não vira: fecha em 28/02 e vence em 05/03
  const corteDia31 = getCardInvoiceDates(31, 5, new Date(2026, 1, 10));
  assert.equal(getLocalDateKey(corteDia31.closeDate), '2026-02-28');
  assert.equal(getLocalDateKey(corteDia31.dueDate), '2026-03-05');
});

test('48. summarizeCardInvoice separa fatura em abertura, fatura a pagar e parcelas futuras', () => {
  const cartao = { id: 'c1', diaCorte: 10, diaVencimento: 17 };
  const despesasPorMes = {
    '2026-11': [compraNoCartao({ id: 'd', valor: 300 })],
    '2026-12': [
      compraNoCartao({ id: 'a', valor: 120.1 }),
      compraNoCartao({ id: 'b', valor: 45.9, paga: true }),
      compraNoCartao({ id: 'c', valor: 39.9 }),
      compraNoCartao({ id: 'f', valor: 999, cartaoId: 'c2' }),
      compraNoCartao({ id: 'g', valor: 999, cartaoId: null }),
    ],
    '2027-01': [compraNoCartao({ id: 'e', valor: 50 })],
  };

  // Em 05/12 a fatura em abertura fecha em 10/12 e vence em 17/12
  const antesDoCorte = summarizeCardInvoice(despesasPorMes, cartao, new Date(2026, 11, 5));
  assert.equal(antesDoCorte.closesOn, '2026-12-10');
  assert.equal(antesDoCorte.openDueOn, '2026-12-17');
  assert.equal(antesDoCorte.openTotal, 160);
  assert.equal(antesDoCorte.openCount, 2);
  assert.deepEqual(
    antesDoCorte.openItems.map((entry) => entry.expense.id),
    ['a', 'c']
  );
  assert.equal(antesDoCorte.due?.dueOn, '2026-11-17');
  assert.equal(antesDoCorte.due?.total, 300);
  assert.equal(antesDoCorte.due?.count, 1);
  assert.equal(antesDoCorte.pendingTotal, 510);
  assert.equal(antesDoCorte.closesInDays, 5);
  assert.equal(antesDoCorte.openDueInDays, 12);
  assert.equal(antesDoCorte.due?.daysUntilDue, -18);

  // Em 15/12 a fatura de dezembro já fechou: vira a fatura a pagar e janeiro fica em abertura
  const depoisDoCorte = summarizeCardInvoice(despesasPorMes, cartao, new Date(2026, 11, 15));
  assert.equal(depoisDoCorte.closesOn, '2027-01-10');
  assert.equal(depoisDoCorte.openTotal, 50);
  assert.equal(depoisDoCorte.due?.dueOn, '2026-11-17');
  assert.equal(depoisDoCorte.due?.total, 300);
  assert.equal(depoisDoCorte.pendingTotal, 510);
  assert.equal(depoisDoCorte.closesInDays, 26);
  assert.equal(depoisDoCorte.due?.daysUntilDue, -28);
});

test('49. summarizeCardInvoice soma em centavos exatos e devolve fatura vazia sem compras', () => {
  const cartao = { id: 'c1', diaCorte: 10, diaVencimento: 17 };

  const centavosExatos = summarizeCardInvoice(
    {
      '2026-12': [
        compraNoCartao({ id: 'a', valor: 0.1 }),
        compraNoCartao({ id: 'c', valor: 0.2 }),
      ],
    },
    cartao,
    new Date(2026, 11, 5)
  );
  assert.equal(centavosExatos.openTotal, 0.3);

  const vazia = summarizeCardInvoice({}, cartao, new Date(2026, 11, 5));
  assert.equal(vazia.openTotal, 0);
  assert.equal(vazia.openCount, 0);
  assert.equal(vazia.pendingTotal, 0);
  assert.equal(vazia.due, null);
  assert.equal(vazia.closesOn, '2026-12-10');
  assert.equal(vazia.openDueOn, '2026-12-17');
});

test('50. generateInstallmentExpenses propaga cartaoId e dataCompra para todas as parcelas', () => {
  const parcelas = generateInstallmentExpenses({
    baseId: 'parc_cartao',
    descricao: 'Notebook',
    valorTotal: 300,
    totalParcelas: 3,
    competenciaInicial: '2026-12',
    categoria: 'Outros',
    vencimentoDia: 17,
    cartaoId: 'c1',
    dataCompra: '2026-12-08',
  });

  const parcelasDoCartao = Object.values(parcelas).flat();
  assert.deepEqual(
    parcelasDoCartao.map((item) => item.cartaoId),
    ['c1', 'c1', 'c1']
  );
  assert.deepEqual(
    parcelasDoCartao.map((item) => item.dataCompra),
    ['2026-12-08', '2026-12-08', '2026-12-08']
  );

  const semCartao = generateInstallmentExpenses({
    baseId: 'parc_pix',
    descricao: 'Notebook',
    valorTotal: 300,
    totalParcelas: 2,
    competenciaInicial: '2026-12',
    categoria: 'Outros',
    vencimentoDia: 10,
  });
  const parcelasSemCartao = Object.values(semCartao).flat();
  assert.equal(
    parcelasSemCartao.every((item) => !('cartaoId' in item) && !('dataCompra' in item)),
    true
  );
});

test('51. normalizeState valida cartaoId e dataCompra das despesas vinculadas a cartão', () => {
  const semVinculo = (expense: ExpenseItem) =>
    !('cartaoId' in expense) && !('dataCompra' in expense);
  const norm = normalizeState({
    cartoes: [
      { id: 'card_1', nome: 'Nubank', diaCorte: 10, diaVencimento: 17, beneficio: 'Cashback', limiteTotal: 5000, faturaAtual: 0 },
    ],
    despesasPorMes: {
      '2026-12': [
        { id: 'ok', descricao: 'Válida', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: 'card_1', dataCompra: '2026-12-08' },
        { id: 'fantasma', descricao: 'Cartão inexistente', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: 'card_fantasma', dataCompra: '2026-12-08' },
        { id: 'tipo_errado', descricao: 'Tipo errado', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: { id: 'card_1' }, dataCompra: 20261208 },
        { id: 'controle', descricao: 'Caractere de controle', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: 'card\u0000_1' },
        { id: 'data_impossivel', descricao: 'Data impossível', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: 'card_1', dataCompra: '2026-02-30' },
        { id: 'data_fora_formato', descricao: 'Data fora do formato', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer', cartaoId: 'card_1', dataCompra: '08/12/2026' },
        { id: 'legada', descricao: 'Backup antigo sem vínculo', valor: 10, diaVencimento: 17, paga: false, categoria: 'Lazer' },
      ],
    },
  });

  const [valida, fantasma, tipoErrado, controle, dataImpossivel, dataForaFormato, legada] = norm.despesasPorMes['2026-12'];
  assert.equal(valida.cartaoId, 'card_1');
  assert.equal(valida.dataCompra, '2026-12-08');
  // Vínculo com cartão inexistente é removido por completo, sem deixar chave órfã
  assert.equal(semVinculo(fantasma), true);
  assert.equal(semVinculo(tipoErrado), true);
  assert.equal(controle.cartaoId, 'card_1');
  assert.equal(dataImpossivel.cartaoId, 'card_1');
  assert.equal('dataCompra' in dataImpossivel, false);
  assert.equal(dataForaFormato.cartaoId, 'card_1');
  assert.equal('dataCompra' in dataForaFormato, false);
  assert.equal(semVinculo(legada), true);

  // A leitura é idempotente: reler o estado já normalizado não altera nada
  const relido = normalizeState(JSON.parse(JSON.stringify(norm)));
  assert.deepEqual(relido, norm);
});

const bancoDaFatura = () => ({
  id: 'b1',
  nome: 'Nubank',
  tipo: 'Conta Digital' as const,
  saldo: 1000,
  rendeJuros: false,
  pctCDI: 100,
});

test('52. payCardInvoice debita a conta uma única vez pelo total exato e marca os lançamentos como pagos', () => {
  const bancos = [bancoDaFatura()];
  const faturaAnterior = compraNoCartao({ id: 'antiga', valor: 300, descricao: 'Assinatura antiga' });
  const jaPaga = compraNoCartao({ id: 'paga', valor: 40, descricao: 'Já paga', paga: true });
  const despesasPorMes = {
    '2020-03': [faturaAnterior, compraNoCartao({ id: 'fora', valor: 75 }), jaPaga],
    '2020-04': [compraNoCartao({ id: 'p1', valor: 0.1 }), compraNoCartao({ id: 'p2', valor: 0.2 })],
  };
  const itensDaFatura = [
    { competencia: '2020-03', expense: faturaAnterior },
    { competencia: '2020-03', expense: jaPaga },
    { competencia: '2020-04', expense: despesasPorMes['2020-04'][0] },
    { competencia: '2020-04', expense: despesasPorMes['2020-04'][1] },
    { competencia: '2099-01', expense: compraNoCartao({ id: 'sumida', valor: 500 }) },
  ];

  const resultado = payCardInvoice(bancos, despesasPorMes, itensDaFatura, 'b1', '2026-12-15');

  assert.equal(resultado.paidTotal, 300.3);
  assert.equal(resultado.paidCount, 3);
  assert.deepEqual(
    resultado.bancos.map((b) => b.saldo),
    [699.7]
  );

  const [paga, foraDaFatura, jaEstavaPaga] = resultado.despesasPorMes['2020-03'];
  assert.equal(paga.paga, true);
  assert.equal(paga.dataPagamento, '2026-12-15');
  assert.equal(paga.contaOrigem, 'Nubank');
  assert.equal(paga.contaOrigemId, 'b1');
  assert.equal(foraDaFatura.paga, false);
  assert.equal(jaEstavaPaga.dataPagamento, null);
  assert.equal(resultado.despesasPorMes['2020-04'].every((item) => item.paga), true);
  assert.equal(resultado.despesasPorMes['2099-01'], undefined);

  // Imutabilidade: o estado original não é alterado
  assert.equal(bancos[0].saldo, 1000);
  assert.equal(faturaAnterior.paga, false);
  assert.equal(despesasPorMes['2020-04'][0].paga, false);
});

test('53. payCardInvoice sem conta válida apenas marca como paga, e estornar um lançamento devolve o valor à conta', () => {
  const bancos = [bancoDaFatura()];
  const despesasPorMes = {
    '2020-03': [compraNoCartao({ id: 'a', valor: 300 }), compraNoCartao({ id: 'b', valor: 200 })],
  };
  const itens = despesasPorMes['2020-03'].map((expense) => ({ competencia: '2020-03', expense }));

  // Sem conta escolhida: nada é debitado e o lançamento fica sem origem
  const semConta = payCardInvoice(bancos, despesasPorMes, itens, null, '2026-12-15');
  assert.equal(semConta.paidTotal, 500);
  assert.equal(semConta.bancos[0].saldo, 1000);
  assert.equal(semConta.despesasPorMes['2020-03'][0].paga, true);
  assert.equal(semConta.despesasPorMes['2020-03'][0].contaOrigemId, null);

  // Conta inexistente: idem
  const contaInexistente = payCardInvoice(bancos, despesasPorMes, itens, 'b_fantasma', '2026-12-15');
  assert.equal(contaInexistente.paidTotal, 500);
  assert.equal(contaInexistente.bancos[0].saldo, 1000);

  // Pagando pela conta e estornando um dos lançamentos, a conta fica só com o débito líquido
  const paga = payCardInvoice(bancos, despesasPorMes, itens, 'b1', '2026-12-15');
  assert.equal(paga.bancos[0].saldo, 500);
  const estornada = refundExpenseInList(paga.bancos, paga.despesasPorMes['2020-03'], 'a');
  assert.equal(estornada.bancos[0].saldo, 800);
  assert.equal(estornada.despesas[0].paga, false);
  assert.equal(estornada.despesas[1].paga, true);
});

test('54. evaluateCategoryLimit classifica o gasto em relação ao limite com centavos exatos', () => {
  // Dentro do limite
  const dentro = evaluateCategoryLimit(400, 100);
  assert.equal(dentro.status, 'dentro');
  assert.equal(dentro.remaining, 300);
  assert.equal(dentro.pctUsed, 25);

  // A partir de 80% do limite fica em atenção; gastar exatamente o limite ainda é atenção
  assert.equal(evaluateCategoryLimit(400, 319.99).status, 'dentro');
  assert.equal(evaluateCategoryLimit(400, 320).status, 'atencao');
  assert.equal(evaluateCategoryLimit(400, 400).status, 'atencao');
  assert.equal(evaluateCategoryLimit(400, 400.01).status, 'excedido');

  // Centavos exatos: 0,1 + 0,2 consumidos de um limite de 0,3 não estouram por erro de ponto flutuante
  const centavos = evaluateCategoryLimit(0.3, 0.1 + 0.2);
  assert.equal(centavos.status, 'atencao');
  assert.equal(centavos.remaining, 0);

  // Percentual não passa de 100 e o excedente volta com sinal trocado
  assert.deepEqual(evaluateCategoryLimit(200, 250), { remaining: -50, pctUsed: 100, status: 'excedido' });

  // Limite zero: nada gasto está dentro; qualquer gasto excede
  assert.deepEqual(evaluateCategoryLimit(0, 0), { remaining: 0, pctUsed: 0, status: 'dentro' });
  assert.equal(evaluateCategoryLimit(0, 10).status, 'excedido');

  // Gasto negativo ou inválido não gera crédito
  assert.equal(evaluateCategoryLimit(100, -50).remaining, 100);
  assert.equal(evaluateCategoryLimit(100, Number.NaN).remaining, 100);
});

test('55. normalizeState migra os envelopes fixos para limites por categoria', () => {
  const envelopesFixos = {
    supermercado: { total: 600, cadencia: 'semanal' },
    lazer: { total: 400, cadencia: 'fds' },
    combustivel: { total: 300, cadencia: 'quinzenal' },
  };
  const limitesEsperados = {
    'Alimentação': { total: 600, cadencia: 'semanal' },
    Lazer: { total: 400, cadencia: 'fds' },
    Transporte: { total: 300, cadencia: 'quinzenal' },
  };

  // Backup 4.x com as três chaves antigas
  const atual = normalizeState({ envelopes: envelopesFixos });
  assert.deepEqual(atual.envelopes, limitesEsperados);

  // Backup legado 3.4 (envelopesOrcamentarios) segue o mesmo caminho
  const legado = normalizeState({ schemaVersion: '3.4', envelopesOrcamentarios: envelopesFixos });
  assert.deepEqual(legado.envelopes, limitesEsperados);

  // Estado sem envelopes mantém os três limites iniciais, agora por categoria
  assert.deepEqual(normalizeState({}).envelopes, {
    'Alimentação': { total: 0, cadencia: 'semanal' },
    Lazer: { total: 0, cadencia: 'fds' },
    Transporte: { total: 0, cadencia: 'semanal' },
  });
});

test('56. normalizeState só aceita categorias válidas como chave de limite', () => {
  // Payload tratado como não confiável: chaves de protótipo precisam ser ignoradas
  const bruto = JSON.parse(
    '{"envelopes":{"Saúde":{"total":200,"cadencia":"mensal"},"Educação":{"total":150,"cadencia":"cadencia-inventada"},"supermercado":{"total":600,"cadencia":"semanal"},"__proto__":{"total":999999,"cadencia":"mensal"},"constructor":{"total":888888,"cadencia":"mensal"},"toString":{"total":777777,"cadencia":"mensal"},"Categoria Inventada":{"total":123456,"cadencia":"mensal"},"lazer":"não é um objeto","Transporte":{"total":-50,"cadencia":"mensal"}}}'
  );

  const norm = normalizeState(bruto);
  assert.deepEqual(norm.envelopes, {
    'Saúde': { total: 200, cadencia: 'mensal' },
    'Educação': { total: 150, cadencia: 'mensal' },
    'Alimentação': { total: 600, cadencia: 'semanal' },
    Transporte: { total: 0, cadencia: 'mensal' },
  });
  assert.equal(({} as Record<string, unknown>).total, undefined);
  assert.equal(Object.getPrototypeOf(norm.envelopes), Object.prototype);

  // A leitura é idempotente
  assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(norm))), norm);
});

test('57. summarizeCardInvoice mantém na fatura as compras cujo dia de vencimento divergiu do cartão', () => {
  // O dia de vencimento do cartão é editável. Compras lançadas antes da correção
  // ficam com o dia antigo, mas continuam pertencendo à fatura do mês em que vencem.
  const despesasPorMes = {
    '2026-11': [compraNoCartao({ id: 'antiga', valor: 300, diaVencimento: 10 })],
    '2026-12': [
      compraNoCartao({ id: 'atual', valor: 120 }),
      compraNoCartao({ id: 'corrigida', valor: 80, diaVencimento: 10 }),
    ],
    '2027-01': [compraNoCartao({ id: 'futura', valor: 50, diaVencimento: 10 })],
  };

  // Cartão corrigido do dia 10 para o dia 17; em 02/12 a fatura em abertura fecha em 03/12 e vence em 17/12
  const cartao = { id: 'c1', diaCorte: 3, diaVencimento: 17 };
  const resumo = summarizeCardInvoice(despesasPorMes, cartao, new Date(2026, 11, 2));
  assert.equal(resumo.openDueOn, '2026-12-17');
  assert.equal(resumo.openCount, 2);
  assert.equal(resumo.openTotal, 200);
  assert.deepEqual(
    resumo.openItems.map((entry) => entry.expense.id),
    ['atual', 'corrigida']
  );
  // A fatura de novembro segue a pagar, com o vencimento pela regra atual do cartão
  assert.equal(resumo.due?.dueOn, '2026-11-17');
  assert.equal(resumo.due?.total, 300);
  assert.equal(resumo.due?.count, 1);
  assert.equal(resumo.pendingTotal, 550);
});

test('58. calculateMonthPaceProjection não subtrai spentToDate em duplicidade do saldo bancário atual', () => {
  const result = calculateMonthPaceProjection({
    competencia: '2026-12',
    spentToDate: 1200,
    pendingTotal: 800,
    totalBanks: 3800,
    monthlyBudget: 4000,
    today: new Date(2026, 11, 31),
  });
  assert.equal(result.projectedVariableRemaining, 0);
  assert.equal(result.projectedMonthTotal, 2000);
  // totalBanks (3800) já teve spentToDate (1200) debitado; só falta abater pendingTotal (800)
  assert.equal(result.projectedEndBalance, 3000);
});

test('59. BR_DECIMAL_PATTERN e BR_SIGNED_DECIMAL_PATTERN validam entradas pt-BR com milhares', () => {
  const unsignedRe = new RegExp(`^(?:${BR_DECIMAL_PATTERN})$`);
  const signedRe = new RegExp(`^(?:${BR_SIGNED_DECIMAL_PATTERN})$`);

  assert.equal(unsignedRe.test('1.500,50'), true);
  assert.equal(unsignedRe.test('1.000.000,25'), true);
  assert.equal(unsignedRe.test('1500,50'), true);
  assert.equal(unsignedRe.test('1500.50'), true);
  assert.equal(unsignedRe.test('42'), true);
  assert.equal(unsignedRe.test('0,00'), true);
  assert.equal(unsignedRe.test('-125,30'), false);
  assert.equal(unsignedRe.test('abc'), false);
  assert.equal(unsignedRe.test(''), false);

  assert.equal(signedRe.test('-125,30'), true);
  assert.equal(signedRe.test('-1.500,50'), true);
  assert.equal(signedRe.test('1.500,50'), true);
  assert.equal(signedRe.test('R$ 100'), false);

  assert.equal(parseDecimalBR('1.500,50'), 1500.5);
  assert.equal(parseDecimalBR('0,00'), 0);
});

test('60. Receitas avulsas creditam, estornam e excluem com simetria bancária exata', () => {
  const initialBanks: BankAccount[] = [
    { id: 'b1', nome: 'Nubank', tipo: 'Conta Digital', saldo: 1000, rendeJuros: true, pctCDI: 100 },
  ];

  // 1. Rejeita valores inválidos ou acima de MAX_SAFE_MONEY
  const invalidAdd = addExtraIncomeWithBank(initialBanks, [], {
    id: 'r0',
    descricao: '   ',
    valor: 100,
    categoria: 'Freela',
    data: '2026-12-10',
    recebida: true,
    contaDestinoId: 'b1',
  });
  assert.equal(invalidAdd.added, null);
  assert.equal(invalidAdd.bancos[0].saldo, 1000);

  const overMaxAdd = addExtraIncomeWithBank(initialBanks, [], {
    id: 'r0b',
    descricao: 'Bilionário',
    valor: MAX_SAFE_MONEY + 1,
    categoria: 'Freela',
    data: '2026-12-10',
    recebida: true,
    contaDestinoId: 'b1',
  });
  assert.equal(overMaxAdd.added, null);

  // 2. Adiciona receita já recebida no Nubank e limpa conta órfã se não existir
  const orphanAdd = addExtraIncomeWithBank(initialBanks, [], {
    id: 'r1',
    descricao: 'Freela Design',
    valor: 250.55,
    categoria: 'Freela',
    data: '2026-12-10',
    recebida: true,
    contaDestinoId: 'b_inexistente',
  });
  assert.equal(orphanAdd.added?.contaDestinoId, null);
  assert.equal(orphanAdd.bancos[0].saldo, 1000);

  const receivedAdd = addExtraIncomeWithBank(initialBanks, [], {
    id: 'r2',
    descricao: 'Consultoria UI',
    valor: 450.25,
    categoria: 'Freela',
    data: '2026-12-10',
    recebida: true,
    contaDestinoId: 'b1',
  });
  assert.equal(receivedAdd.added?.valor, 450.25);
  assert.equal(receivedAdd.bancos[0].saldo, 1450.25);

  // 3. Desmarca recebimento -> debita exatamente o valor creditado
  const toggledOff = toggleExtraIncomeWithBank(receivedAdd.bancos, receivedAdd.receitas, 'r2');
  assert.equal(toggledOff.target?.recebida, true);
  assert.equal(toggledOff.receitas[0].recebida, false);
  assert.equal(toggledOff.bancos[0].saldo, 1000);

  // 4. Remarca recebimento com override de conta -> credita novamente
  const toggledOn = toggleExtraIncomeWithBank(toggledOff.bancos, toggledOff.receitas, 'r2', 'b1');
  assert.equal(toggledOn.receitas[0].recebida, true);
  assert.equal(toggledOn.bancos[0].saldo, 1450.25);

  // 5. Excluir receita já recebida estorna o saldo do banco de destino
  const deleted = deleteExtraIncomeWithBank(toggledOn.bancos, toggledOn.receitas, 'r2');
  assert.equal(deleted.receitas.length, 0);
  assert.equal(deleted.bancos[0].saldo, 1000);
});

test('61. updateExpenseInList edita campos e reconcilia saldo do banco se a despesa estiver paga', () => {
  const bancos: BankAccount[] = [
    { id: 'b1', nome: 'Itaú', tipo: 'Conta Corrente', saldo: 900, rendeJuros: false, pctCDI: 0 },
  ];
  const despesas: ExpenseItem[] = [
    {
      id: 'd1',
      moldeId: null,
      descricao: 'Energia',
      valor: 100,
      diaVencimento: 10,
      paga: true,
      categoria: 'Utilidades',
      dataPagamento: '2026-12-10',
      contaOrigem: 'Itaú',
      contaOrigemId: 'b1',
    },
  ];

  // Aumenta valor de 100 -> 145,50 => banco deve diminuir 45,50 (900 -> 854,50)
  const res1 = updateExpenseInList(bancos, despesas, 'd1', {
    descricao: 'Energia Enel',
    valor: 145.5,
    diaVencimento: 12,
    categoria: 'Utilidades',
    natureza: 'essencial',
  });
  assert.equal(res1.updated?.descricao, 'Energia Enel');
  assert.equal(res1.updated?.valor, 145.5);
  assert.equal(res1.updated?.diaVencimento, 12);
  assert.equal(res1.bancos[0].saldo, 854.5);

  // Reduz valor de 145,50 -> 80 => banco recebe 65,50 de volta (854,50 -> 920)
  const res2 = updateExpenseInList(res1.bancos, res1.despesas, 'd1', { valor: 80 });
  assert.equal(res2.bancos[0].saldo, 920);

  // Rejeita edição inválida (> MAX_SAFE_MONEY ou descrição vazia)
  const invalid = updateExpenseInList(res2.bancos, res2.despesas, 'd1', { valor: MAX_SAFE_MONEY + 1 });
  assert.equal(invalid.updated, null);
  assert.equal(invalid.bancos[0].saldo, 920);
});

test('62. deleteInstallmentGroupPending exclui somente parcelas em aberto da competência em diante', () => {
  const despesasPorMes: Record<string, ExpenseItem[]> = {
    '2026-11': [
      {
        id: 'p1',
        moldeId: null,
        descricao: 'Curso (1/3)',
        valor: 200,
        diaVencimento: 10,
        paga: true,
        categoria: 'Educação',
        dataPagamento: '2026-11-10',
        contaOrigem: 'Nu',
        contaOrigemId: 'b1',
        parcelaAtual: 1,
        totalParcelas: 3,
        grupoParcelamentoId: 'grp_curso',
      },
    ],
    '2026-12': [
      {
        id: 'p2',
        moldeId: null,
        descricao: 'Curso (2/3)',
        valor: 200,
        diaVencimento: 10,
        paga: false,
        categoria: 'Educação',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
        parcelaAtual: 2,
        totalParcelas: 3,
        grupoParcelamentoId: 'grp_curso',
      },
      {
        id: 'other',
        moldeId: null,
        descricao: 'Internet',
        valor: 100,
        diaVencimento: 15,
        paga: false,
        categoria: 'Conectividade',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
      },
    ],
    '2027-01': [
      {
        id: 'p3',
        moldeId: null,
        descricao: 'Curso (3/3)',
        valor: 200,
        diaVencimento: 10,
        paga: false,
        categoria: 'Educação',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
        parcelaAtual: 3,
        totalParcelas: 3,
        grupoParcelamentoId: 'grp_curso',
      },
    ],
  };

  const res = deleteInstallmentGroupPending(despesasPorMes, 'grp_curso', '2026-12');
  assert.equal(res.removedCount, 2);
  assert.equal(res.despesasPorMes['2026-11'].length, 1); // p1 paga preservada
  assert.equal(res.despesasPorMes['2026-12'].length, 1); // só Internet ficou
  assert.equal(res.despesasPorMes['2026-12'][0].id, 'other');
  assert.equal(res.despesasPorMes['2027-01'].length, 0);
});

test('63. calculateCashflowForecast projeta 6 meses sem duplicar moldes e destaca quitação de parcelas', () => {
  const templates: RecurringExpenseTemplate[] = [
    { id: 'm1', descricao: 'Aluguel', valorPadrao: 2000, diaVencimento: 5, categoria: 'Moradia', ativa: true },
  ];
  const despesasPorMes: Record<string, ExpenseItem[]> = {
    '2026-12': [
      {
        id: 'd_aluguel',
        moldeId: 'm1',
        descricao: 'Aluguel',
        valor: 2000,
        diaVencimento: 5,
        paga: false,
        categoria: 'Moradia',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
      },
      {
        id: 'd_note_2',
        moldeId: null,
        descricao: 'Notebook (2/2)',
        valor: 500,
        diaVencimento: 12,
        paga: false,
        categoria: 'Educação',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
        parcelaAtual: 2,
        totalParcelas: 2,
        grupoParcelamentoId: 'grp_note',
      },
    ],
  };

  const receitasPorMes: Record<string, ExtraIncomeItem[]> = {
    '2027-01': [
      { id: 'rx1', descricao: 'Bonus', valor: 400, categoria: 'Bônus', data: '2027-01-10', recebida: false, contaDestinoId: 'b1' },
    ],
  };

  const forecast = calculateCashflowForecast({
    startCompetencia: '2026-12',
    monthsCount: 6,
    initialLiquidity: 1000,
    monthlySalaryNet: 5000,
    receitasPorMes,
    despesasPorMes,
    recurringTemplates: templates,
    plannedGoalsContribution: 1000,
  });

  assert.equal(forecast.length, 6);
  assert.equal(forecast[0].competencia, '2026-12');
  assert.equal(forecast[0].mesLabel, 'Dez/26');
  assert.equal(forecast[0].committedExpenses, 2500);
  assert.equal(forecast[0].projectedRecurring, 0); // molde já materializado em 2026-12
  assert.equal(forecast[0].installmentsTotal, 500);
  assert.deepEqual(forecast[0].endingInstallments, ['Notebook']);
  assert.equal(forecast[0].netBalance, 1500); // 5000 - 2500 - 1000
  assert.equal(forecast[0].projectedCumulativeLiquidity, 2500); // 1000 + 1500

  assert.equal(forecast[1].competencia, '2027-01');
  assert.equal(forecast[1].mesLabel, 'Jan/27');
  assert.equal(forecast[1].expectedIncome, 5400); // 5000 + 400
  assert.equal(forecast[1].projectedRecurring, 2000); // molde projetado porque 2027-01 ainda não foi aberta
  assert.equal(forecast[1].netBalance, 2400); // 5400 - 2000 - 1000
  assert.equal(forecast[1].projectedCumulativeLiquidity, 4900); // 2500 + 2400
});

test('64. normalizeState valida jornadaHorasMensais e higieniza contaDestinoId órfão em receitasPorMes', () => {
  const normalized = normalizeState({
    bancos: [{ id: 'b1', nome: 'Nu', tipo: 'Conta Digital', saldo: 500, rendeJuros: true, pctCDI: 100 }],
    receitasPorMes: {
      '2026-12': [
        { id: 'r1', descricao: 'Freela', valor: 200, categoria: 'Freela', data: '2026-12-05', recebida: true, contaDestinoId: 'b1' },
        { id: 'r2', descricao: 'Órfã', valor: 100, categoria: 'Outros', data: '2026-12-06', recebida: false, contaDestinoId: 'b_deleted' },
      ],
    },
    configuracoes: {
      taxaCdiAnual: 12,
      swrAnualPct: 4,
      jurosReaisAnualPct: 5,
      jornadaHorasMensais: 10, // abaixo de 40 -> clamp/fallback
    },
  });

  assert.equal(normalized.configuracoes.jornadaHorasMensais, 40);
  assert.equal(normalized.receitasPorMes['2026-12'][0].contaDestinoId, 'b1');
  assert.equal(normalized.receitasPorMes['2026-12'][1].contaDestinoId, null);

  const defaultNorm = normalizeState({});
  assert.equal(defaultNorm.configuracoes.jornadaHorasMensais, 220);
});

test('65. ações em lote (quitar, reclassificar, excluir) mantêm centavos exatos, deduplicam e estornam com simetria', () => {
  const bancos: BankAccount[] = [
    { id: 'b1', nome: 'Nubank', tipo: 'Conta Digital', saldo: 1000, rendeJuros: true, pctCDI: 100 },
    { id: 'b2', nome: 'Itaú', tipo: 'Conta Corrente', saldo: 500, rendeJuros: false, pctCDI: 0 },
  ];
  const despesas: ExpenseItem[] = [
    {
      id: 'd1',
      moldeId: null,
      descricao: 'Energia',
      valor: 195.4,
      diaVencimento: 15,
      paga: false,
      categoria: 'Utilidades',
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
    },
    {
      id: 'd2',
      moldeId: null,
      descricao: 'Internet',
      valor: 119.9,
      diaVencimento: 20,
      paga: false,
      categoria: 'Conectividade',
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
    },
    {
      id: 'd3',
      moldeId: null,
      descricao: 'Mercado Já Pago',
      valor: 200,
      diaVencimento: 8,
      paga: true,
      categoria: 'Alimentação',
      dataPagamento: '2026-12-08',
      contaOrigem: 'Itaú',
      contaOrigemId: 'b2',
    },
  ];

  // Quitação em lote com ID duplicado e uma despesa já paga -> só debita d1 + d2 uma vez
  const paidRes = payExpensesBatchInList(bancos, despesas, ['d1', 'd1', 'd2', 'd3'], 'b1', '2026-12-13');
  assert.equal(paidRes.paidItems.length, 2);
  assert.equal(paidRes.paidTotal, 315.3);
  assert.equal(paidRes.bancos[0].saldo, 684.7);
  assert.equal(paidRes.bancos[1].saldo, 500);
  assert.equal(paidRes.despesas.find((d) => d.id === 'd1')?.paga, true);
  assert.equal(paidRes.despesas.find((d) => d.id === 'd1')?.contaOrigemId, 'b1');
  assert.equal(paidRes.despesas.find((d) => d.id === 'd3')?.contaOrigemId, 'b2');

  // Reclassificação em lote atualiza categoria e natureza (50/30/20)
  const catRes = updateExpensesCategoryBatchInList(paidRes.despesas, ['d1', 'd2', 'd3'], 'Lazer');
  assert.equal(catRes.updatedCount, 3);
  assert.equal(catRes.despesas[0].categoria, 'Lazer');
  assert.equal(catRes.despesas[0].natureza, 'estilo_vida');
  const noOpCat = updateExpensesCategoryBatchInList(catRes.despesas, ['d1'], 'Lazer');
  assert.equal(noOpCat.updatedCount, 0);

  // Exclusão em lote estorna apenas itens pagos para suas contas de origem
  const delRes = deleteExpensesBatchFromList(paidRes.bancos, catRes.despesas, ['d1', 'd3']);
  assert.equal(delRes.removedItems.length, 2);
  assert.equal(delRes.refundedTotal, 395.4);
  assert.equal(delRes.bancos[0].saldo, 880.1); // 684.7 + 195.4
  assert.equal(delRes.bancos[1].saldo, 700); // 500 + 200
  assert.deepEqual(delRes.despesas.map((d) => d.id), ['d2']);
});

test('66. simuladores CLT 2026 (13º Salário e Férias + 1/3 + Abono Pecuniário) calculam parcelas e isenção corretamente', () => {
  const full13 = calculateThirteenthSalary2026({ grossSalary: 6500, monthsWorked: 12, dependents: 0 });
  const officialFull = calculateOfficialPayrollTaxes(6500, 0);
  assert.equal(full13.grossProportional, 6500);
  assert.equal(full13.firstInstallment, 3250);
  assert.equal(full13.inss, officialFull.inss);
  assert.equal(full13.irrf, officialFull.irrf);
  assert.equal(full13.totalNet, officialFull.estimatedNetSalary);
  assert.equal(addMoney(full13.firstInstallment, full13.secondInstallment), full13.totalNet);

  const half13 = calculateThirteenthSalary2026({ grossSalary: 6000, monthsWorked: 6, dependents: 1 });
  assert.equal(half13.grossProportional, 3000);
  assert.equal(half13.firstInstallment, 1500);
  assert.equal(half13.monthsWorked, 6);

  const invalid13 = calculateThirteenthSalary2026({ grossSalary: -100, monthsWorked: 99 });
  assert.equal(invalid13.totalNet, 0);
  assert.equal(invalid13.monthsWorked, 12);

  // Férias 30 dias sem abono
  const vac30 = calculateVacation2026({ grossSalary: 6000, vacationDays: 30, sellTenDays: false, dependents: 0 });
  assert.equal(vac30.vacationDays, 30);
  assert.equal(vac30.soldDays, 0);
  assert.equal(vac30.baseVacationGross, 6000);
  assert.equal(vac30.constitutionalThird, 2000);
  assert.equal(vac30.taxableGross, 8000);
  assert.equal(vac30.abonoTotalTaxFree, 0);
  assert.equal(vac30.totalNet, vac30.vacationNetBeforeAbono);

  // Férias 20 dias + Abono Pecuniário de 10 dias (isento de INSS e IRRF)
  const vacAbono = calculateVacation2026({ grossSalary: 6000, vacationDays: 30, sellTenDays: true, dependents: 0 });
  assert.equal(vacAbono.vacationDays, 20);
  assert.equal(vacAbono.soldDays, 10);
  assert.equal(vacAbono.baseVacationGross, 4000);
  assert.equal(vacAbono.abonoPecuniario, 2000);
  assert.equal(vacAbono.abonoThird, 666.67);
  assert.equal(vacAbono.abonoTotalTaxFree, 2666.67);
  assert.equal(vacAbono.totalNet, addMoney(vacAbono.vacationNetBeforeAbono, 2666.67));
});

test('67. histórico mensal de patrimônio calcula snapshot em centavos, deduplica, ordena e normaliza com retrocompatibilidade', () => {
  const snap = buildPatrimonySnapshot({
    competencia: '2026-12',
    bancos: [
      { id: 'b1', nome: 'Nubank', tipo: 'Conta Digital', saldo: 3450, rendeJuros: true, pctCDI: 100 },
      { id: 'b2', nome: 'Itaú', tipo: 'Conta Corrente', saldo: 1280.5, rendeJuros: false, pctCDI: 0 },
    ],
    caixinhas: [
      { id: 'c1', nome: 'Reserva', saldo: 14500, aporteMensal: 500, meta: 18000, tipo: 'emergencia', instituicao: 'Nubank', pctCDI: 100 },
    ],
    dividas: [
      { id: 'dv1', nome: 'Empréstimo', saldoDevedor: 1200.25, taxaJurosMensal: 2, parcelaMinima: 200 },
    ],
    despesasMes: [
      { id: 'e1', moldeId: null, descricao: 'Luz', valor: 195.4, diaVencimento: 15, paga: false, categoria: 'Utilidades', dataPagamento: null, contaOrigem: null },
      { id: 'e2', moldeId: null, descricao: 'Aluguel', valor: 1850, diaVencimento: 10, paga: true, categoria: 'Moradia', dataPagamento: '2026-12-10', contaOrigem: 'Itaú' },
    ],
    updatedAt: '2026-12-13T12:00:00.000Z',
  });

  assert.equal(snap.totalBancos, 4730.5);
  assert.equal(snap.totalCaixinhas, 14500);
  assert.equal(snap.totalDividas, 1200.25);
  assert.equal(snap.contasPendentes, 195.4);
  assert.equal(snap.patrimonioLiquido, 17834.85);

  const sameValuesDiffTime = { ...snap, updatedAt: '2026-12-14T12:00:00.000Z' };
  assert.equal(hasPatrimonySnapshotChanged(snap, sameValuesDiffTime), false);
  assert.equal(hasPatrimonySnapshotChanged(undefined, snap), true);
  assert.equal(
    hasPatrimonySnapshotChanged(snap, { ...snap, totalBancos: 4800, patrimonioLiquido: 17904.35 }),
    true
  );

  // Upsert ordena cronologicamente, deduplica competência e respeita limite de 240 meses
  const older = { ...snap, competencia: '2026-10', patrimonioLiquido: 15000 };
  const middle = { ...snap, competencia: '2026-11', patrimonioLiquido: 16500 };
  let hist = upsertPatrimonySnapshot([], snap);
  hist = upsertPatrimonySnapshot(hist, older);
  hist = upsertPatrimonySnapshot(hist, middle);
  hist = upsertPatrimonySnapshot(hist, { ...middle, patrimonioLiquido: 16800 });
  assert.deepEqual(
    hist.map((h) => [h.competencia, h.patrimonioLiquido]),
    [
      ['2026-10', 15000],
      ['2026-11', 16800],
      ['2026-12', 17834.85],
    ]
  );

  const huge = Array.from({ length: 245 }, (_, idx) => {
    const y = 2005 + Math.floor(idx / 12);
    const m = String((idx % 12) + 1).padStart(2, '0');
    return { ...snap, competencia: `${y}-${m}` };
  });
  const capped = upsertPatrimonySnapshot(huge, { ...snap, competencia: '2030-01' });
  assert.equal(capped.length, 240);
  assert.equal(capped[capped.length - 1].competencia, '2030-01');

  // normalizeState higieniza entradas inválidas/extremas e suporta backups legados sem historicoPatrimonio
  const legacyNorm = normalizeState({ bancos: [] });
  assert.deepEqual(legacyNorm.historicoPatrimonio, []);

  const dirtyNorm = normalizeState({
    historicoPatrimonio: [
      { competencia: 'invalido', totalBancos: 100, totalCaixinhas: 0, totalDividas: 0, contasPendentes: 0, patrimonioLiquido: 100, updatedAt: '' },
      { competencia: '2026-12', totalBancos: 1e308, totalCaixinhas: -50, totalDividas: 10, contasPendentes: 5, patrimonioLiquido: 1e308, updatedAt: '2026-12-13\u202E' },
      { competencia: '2026-11', totalBancos: 500, totalCaixinhas: 1000, totalDividas: 100, contasPendentes: 50, patrimonioLiquido: 1350, updatedAt: '2026-11-30' },
    ],
  });
  assert.equal(dirtyNorm.historicoPatrimonio.length, 2);
  assert.equal(dirtyNorm.historicoPatrimonio[0].competencia, '2026-11');
  assert.equal(dirtyNorm.historicoPatrimonio[1].competencia, '2026-12');
  assert.equal(dirtyNorm.historicoPatrimonio[1].totalBancos, MAX_SAFE_MONEY);
  assert.equal(dirtyNorm.historicoPatrimonio[1].totalCaixinhas, 0);
  assert.equal(dirtyNorm.historicoPatrimonio[1].updatedAt.includes('\u202E'), false);

  // Demo state continua idempotente sob normalizeState e inclui 3 meses de histórico
  const demo = createDemoSampleState('2026-12');
  assert.equal(demo.historicoPatrimonio.length, 3);
  assert.equal(demo.historicoPatrimonio[2].competencia, '2026-12');
  assert.deepEqual(normalizeState(demo), demo);
});
