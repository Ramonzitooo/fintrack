import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyImportedStatementBatch,
  detectStatementFormat,
  invertStatementDirections,
  markStatementDuplicates,
  MAX_STATEMENT_FILE_BYTES,
  MAX_STATEMENT_ROWS,
  parseCsvStatement,
  parseOfxStatement,
  parseStatementFile,
} from './statementImport.ts';
import {
  deleteExpensesBatchFromList,
  deleteExpenseFromList,
  deleteExtraIncomeWithBank,
  editExpenseAmountInList,
  refundExpenseInList,
  toggleExtraIncomeWithBank,
} from './financeMath.ts';
import { AppState, DEFAULT_STATE } from './storage.ts';

test('1. parseOfxStatement lê OFX 1.x SGML sem tags de fechamento e auto-categoriza', () => {
  const sgmlOfx = `
OFXHEADER:100
DATA:OFXSGML
VERSION:102
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261205120000[-3:BRT]
            <TRNAMT>-145.90
            <FITID>2026120501
            <MEMO>Supermercado Bom Preço
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261206
            <TRNAMT>-39,90
            <FITID>2026120502
            <NAME>UBER *TRIP
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261207
            <TRNAMT>3500.00
            <FITID>2026120503
            <MEMO>PIX RECEBIDO CLIENTE
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>
  `;

  assert.equal(detectStatementFormat(sgmlOfx, 'extrato.ofx'), 'ofx');
  const parsed = parseOfxStatement(sgmlOfx);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.format, 'ofx');
  assert.equal(parsed.items.length, 3);
  assert.equal(parsed.skippedInvalidCount, 0);

  assert.equal(parsed.items[0].dateIso, '2026-12-05');
  assert.equal(parsed.items[0].competencia, '2026-12');
  assert.equal(parsed.items[0].valor, 145.9);
  assert.equal(parsed.items[0].direcao, 'saida');
  assert.equal(parsed.items[0].suggestedCategory, 'Alimentação');
  assert.equal(parsed.items[0].fitid, '2026120501');

  assert.equal(parsed.items[1].direcao, 'saida');
  assert.equal(parsed.items[1].valor, 39.9);
  assert.equal(parsed.items[1].suggestedCategory, 'Transporte');

  assert.equal(parsed.items[2].direcao, 'entrada');
  assert.equal(parsed.items[2].valor, 3500);
});

test('2. parseOfxStatement lê OFX 2.x XML e decodifica entidades sem double-unescape', () => {
  const xmlOfx = `<?xml version="1.0" encoding="UTF-8"?>
  <OFX>
    <CREDITCARDMSGSRSV1>
      <CCSTMTTRNRS>
        <CCSTMTRS>
          <BANKTRANLIST>
            <STMTTRN>
              <TRNTYPE>DEBIT</TRNTYPE>
              <DTPOSTED>20261210</DTPOSTED>
              <TRNAMT>-89.50</TRNAMT>
              <FITID>cc-1</FITID>
              <NAME>Farmácia Pague &amp; Menos</NAME>
              <MEMO>Remédio &amp;lt;Teste&amp;gt;</MEMO>
            </STMTTRN>
          </BANKTRANLIST>
        </CCSTMTRS>
      </CCSTMTTRNRS>
    </CREDITCARDMSGSRSV1>
  </OFX>`;

  const parsed = parseStatementFile(xmlOfx, 'fatura.ofx');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].valor, 89.5);
  assert.equal(parsed.items[0].suggestedCategory, 'Saúde');
  assert.ok(parsed.items[0].descricao.includes('Pague & Menos'));
  // Sem double-unescape: &amp;lt; -> &lt; (não <)
  assert.ok(parsed.items[0].descricao.includes('&lt;Teste&gt;'));
});

test('3. parseCsvStatement suporta CSV bancário pt-BR com ponto-e-vírgula, aspas RFC 4180 e colunas separadas Débito/Crédito', () => {
  const bankCsv = `\uFEFFData;Descrição;Valor
05/12/2026;"Compra; Supermercado ""Central""";-1.234,56
06/12/2026;DARF Receita Federal;(250,00)
07/12/2026;Transferência Pix Recebida;+3.500,00
08/12/2026;Linha Zerada;0,00
`;

  const parsed = parseCsvStatement(bankCsv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.format, 'csv');
  assert.equal(parsed.items.length, 3);
  assert.equal(parsed.skippedInvalidCount, 1);

  assert.equal(parsed.items[0].dateIso, '2026-12-05');
  assert.equal(parsed.items[0].descricao, 'Compra; Supermercado "Central"');
  assert.equal(parsed.items[0].valor, 1234.56);
  assert.equal(parsed.items[0].direcao, 'saida');
  assert.equal(parsed.items[0].suggestedCategory, 'Alimentação');

  assert.equal(parsed.items[1].valor, 250);
  assert.equal(parsed.items[1].direcao, 'saida');
  assert.equal(parsed.items[1].suggestedCategory, 'Impostos');

  assert.equal(parsed.items[2].valor, 3500);
  assert.equal(parsed.items[2].direcao, 'entrada');

  const splitColsCsv = `Data;Histórico;Débito;Crédito
10/12/2026;Internet Fibra;119,90;
11/12/2026;Reembolso Viagem;;450,00
`;
  const splitParsed = parseCsvStatement(splitColsCsv);
  assert.equal(splitParsed.ok, true);
  assert.equal(splitParsed.items.length, 2);
  assert.equal(splitParsed.items[0].direcao, 'saida');
  assert.equal(splitParsed.items[0].valor, 119.9);
  assert.equal(splitParsed.items[0].suggestedCategory, 'Conectividade');
  assert.equal(splitParsed.items[1].direcao, 'entrada');
  assert.equal(splitParsed.items[1].valor, 450);

  const usCsv = `Date,Description,Amount
2026-12-09,"Grocery Store","-1,234.56"
`;
  const usParsed = parseCsvStatement(usCsv);
  assert.equal(usParsed.ok, true);
  assert.equal(usParsed.items.length, 1);
  assert.equal(usParsed.items[0].valor, 1234.56);
  assert.equal(usParsed.items[0].direcao, 'saida');
});

test('4. parseCsvStatement suporta fatura Nubank (vírgula, YYYY-MM-DD) e invertStatementDirections', () => {
  const cardCsv = `date,title,amount
2026-12-03,Spotify Assinatura,21.90
2026-12-09,Restaurante Sabor,85.40
2026-12-10,Pagamento recebido,-500.00
`;

  const parsed = parseStatementFile(cardCsv, 'nubank-fatura.csv');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rawPositiveCount, 2);
  assert.equal(parsed.rawNegativeCount, 1);

  const inverted = invertStatementDirections(parsed.items);
  assert.equal(inverted[0].direcao, 'saida');
  assert.equal(inverted[0].suggestedCategory, 'Assinaturas');
  assert.equal(inverted[1].direcao, 'saida');
  assert.equal(inverted[1].suggestedCategory, 'Alimentação');
  assert.equal(inverted[2].direcao, 'entrada');
});

test('5. Segurança (@Sec): rejeita >2MB, XXE/DOCTYPE, Bidi overrides, valores acima do teto e payloads ReDoS O(N)', () => {
  const xxePayload = `<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]><OFX><STMTTRN><DTPOSTED>20261201</DTPOSTED><TRNAMT>-10</TRNAMT><MEMO>&xxe;</MEMO></STMTTRN></OFX>`;
  const xxeRes = parseStatementFile(xxePayload, 'evil.ofx');
  assert.equal(xxeRes.ok, false);
  assert.match(xxeRes.error || '', /não permitid|DOCTYPE|ENTITY/i);

  const huge = 'a'.repeat(MAX_STATEMENT_FILE_BYTES + 16);
  const hugeRes = parseStatementFile(huge, 'huge.csv');
  assert.equal(hugeRes.ok, false);
  assert.match(hugeRes.error || '', /2 MB/i);

  const maliciousCsv = `Data;Descrição;Valor
10/12/2026;Padaria\u202E\x07 Pão;-15,50
11/12/2026;Overflow absurdo;-999999999999999,00
`;
  const cleanRes = parseCsvStatement(maliciousCsv);
  assert.equal(cleanRes.ok, true);
  assert.equal(cleanRes.items.length, 1);
  assert.equal(cleanRes.items[0].descricao, 'Padaria Pão');
  assert.equal(cleanRes.skippedInvalidCount, 1);

  // Truncamento em MAX_STATEMENT_ROWS (500)
  const manyRows = ['Data;Descrição;Valor'];
  for (let i = 1; i <= MAX_STATEMENT_ROWS + 35; i++) {
    manyRows.push(`05/12/2026;Item ${i};-10,00`);
  }
  const truncRes = parseCsvStatement(manyRows.join('\n'));
  assert.equal(truncRes.ok, true);
  assert.equal(truncRes.items.length, MAX_STATEMENT_ROWS);
  assert.equal(truncRes.truncatedCount, 35);

  // Anti-ReDoS: 20.000 tags não fechadas devem executar em < 150ms
  const redosOfx = '<OFX><BANKTRANLIST>' + '<STMTTRN><MEMO>Sem fechamento '.repeat(20000);
  const t0 = performance.now();
  const redosRes = parseOfxStatement(redosOfx);
  const elapsed = performance.now() - t0;
  assert.equal(redosRes.ok, false);
  assert.ok(elapsed < 150, `Demorou ${elapsed.toFixed(1)}ms`);
});

test('6. markStatementDuplicates detecta duplicatas no estado e dentro do próprio lote', () => {
  const marked = markStatementDuplicates({
    items: [
      {
        id: 'imp_1',
        dateIso: '2026-12-08',
        competencia: '2026-12',
        dayOfMonth: 8,
        descricao: 'Supermercado Mensal',
        valor: 680.5,
        direcao: 'saida',
        suggestedCategory: 'Alimentação',
        fitid: 'f1',
        sourceLine: 1,
      },
      {
        id: 'imp_2',
        dateIso: '2026-12-12',
        competencia: '2026-12',
        dayOfMonth: 12,
        descricao: 'Livraria Cultura',
        valor: 79.9,
        direcao: 'saida',
        suggestedCategory: 'Educação',
        fitid: 'f2',
        sourceLine: 2,
      },
      {
        id: 'imp_3',
        dateIso: '2026-12-12',
        competencia: '2026-12',
        dayOfMonth: 12,
        descricao: 'Livraria Cultura',
        valor: 79.9,
        direcao: 'saida',
        suggestedCategory: 'Educação',
        fitid: 'f2',
        sourceLine: 3,
      },
    ],
    targetType: 'bank',
    existingDespesasPorMes: {
      '2026-12': [
        {
          id: 'd_exist',
          moldeId: null,
          descricao: 'Supermercado Mensal',
          valor: 680.5,
          diaVencimento: 8,
          paga: true,
          categoria: 'Alimentação',
          dataPagamento: '2026-12-08',
          contaOrigem: 'Nubank',
        },
      ],
    },
    existingReceitasPorMes: {},
    existingMovimentacoes: [],
  });

  assert.equal(marked[0].isDuplicate, true);
  assert.equal(marked[1].isDuplicate, false);
  assert.equal(marked[2].isDuplicate, true);
});

test('7. applyImportedStatementBatch respeita modo conta bancária (sem mexer no saldo por padrão vs opt-in) e modo cartão', () => {
  const baseState = {
    ...structuredClone(DEFAULT_STATE),
    bancos: [
      {
        id: 'b_nu',
        nome: 'Nubank',
        tipo: 'Conta Digital' as const,
        saldo: 1000,
        rendeJuros: true,
        pctCDI: 100,
      },
    ],
    cartoes: [
      {
        id: 'c_nu',
        nome: 'Nubank Ultravioleta',
        diaCorte: 10,
        diaVencimento: 17,
        beneficio: 'Cashback' as const,
        limiteTotal: 5000,
        faturaAtual: 0,
      },
    ],
  };

  const bankItems = [
    {
      id: 'i1',
      dateIso: '2026-12-05',
      competencia: '2026-12',
      dayOfMonth: 5,
      descricao: 'Padaria Manhã',
      valor: 45.2,
      direcao: 'saida' as const,
      suggestedCategory: 'Alimentação' as const,
      sourceLine: 1,
    },
    {
      id: 'i2',
      dateIso: '2026-12-06',
      competencia: '2026-12',
      dayOfMonth: 6,
      descricao: 'Reembolso Amigo',
      valor: 100,
      direcao: 'entrada' as const,
      suggestedCategory: 'Outros' as const,
      sourceLine: 2,
    },
  ];

  // Padrão: adjustBankBalance = false -> registra no mês e extrato sem alterar saldo atual do banco
  let seq = 0;
  const bankNoAdjust = applyImportedStatementBatch({
    state: baseState,
    items: bankItems,
    targetType: 'bank',
    targetBankId: 'b_nu',
    adjustBankBalance: false,
    makeId: (p) => `${p}_${++seq}`,
  });

  assert.equal(bankNoAdjust.bancos[0].saldo, 1000);
  assert.equal(bankNoAdjust.expensesAddedCount, 1);
  assert.equal(bankNoAdjust.incomesAddedCount, 1);
  assert.equal(bankNoAdjust.despesasPorMes['2026-12'].length, 1);
  assert.equal(bankNoAdjust.despesasPorMes['2026-12'][0].paga, true);
  assert.equal(bankNoAdjust.receitasPorMes['2026-12'].length, 1);
  assert.equal(bankNoAdjust.receitasPorMes['2026-12'][0].recebida, true);
  assert.equal(bankNoAdjust.movimentacoes.length, 2);

  // Opt-in: adjustBankBalance = true -> recalcula em centavos exatos (1000 - 45.20 + 100 = 1054.80)
  const bankAdjust = applyImportedStatementBatch({
    state: baseState,
    items: bankItems,
    targetType: 'bank',
    targetBankId: 'b_nu',
    adjustBankBalance: true,
    makeId: (p) => `${p}_${++seq}`,
  });
  assert.equal(bankAdjust.bancos[0].saldo, 1054.8);

  // Modo Cartão: compra em 11/12 (>= corte dia 10) cai na fatura do mês seguinte (2027-01, venc. dia 17), paga: false
  const cardRes = applyImportedStatementBatch({
    state: baseState,
    items: [
      {
        id: 'ic1',
        dateIso: '2026-12-11',
        competencia: '2026-12',
        dayOfMonth: 11,
        descricao: 'Compra Loja Online',
        valor: 299.9,
        direcao: 'saida',
        suggestedCategory: 'Outros',
        sourceLine: 1,
      },
      {
        id: 'ic2',
        dateIso: '2026-12-12',
        competencia: '2026-12',
        dayOfMonth: 12,
        descricao: 'Pagamento de fatura',
        valor: 500,
        direcao: 'entrada',
        suggestedCategory: 'Outros',
        sourceLine: 2,
      },
    ],
    targetType: 'card',
    targetCardId: 'c_nu',
    makeId: (p) => `${p}_${++seq}`,
  });

  assert.equal(cardRes.bancos[0].saldo, 1000);
  assert.equal(cardRes.expensesAddedCount, 1);
  assert.equal(cardRes.ignoredCreditsCount, 1);
  assert.equal(cardRes.despesasPorMes['2027-01'].length, 1);
  assert.equal(cardRes.despesasPorMes['2027-01'][0].paga, false);
  assert.equal(cardRes.despesasPorMes['2027-01'][0].cartaoId, 'c_nu');
  assert.equal(cardRes.despesasPorMes['2027-01'][0].diaVencimento, 17);
  assert.equal(cardRes.despesasPorMes['2027-01'][0].dataCompra, '2026-12-11');
});

test('9. valores ambíguos com separadores mal agrupados são recusados em vez de virarem outro valor', () => {
  const csv = (valor: string) => `Data;Descrição;Valor\n05/12/2026;Linha Teste;${valor}\n06/12/2026;Linha Valida;10,00\n`;

  // "1,234,56" não é milhar válido; antes virava R$ 1,23 sem avisar
  for (const ambiguo of ['1,234,56', '1.23.456', '1.234,56,789', '1,23,456']) {
    const parsed = parseCsvStatement(csv(ambiguo));
    assert.equal(parsed.ok, true, ambiguo);
    assert.equal(parsed.items.length, 1, ambiguo);
    assert.equal(parsed.skippedInvalidCount, 1, ambiguo);
  }

  for (const [valor, esperado] of [
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['1.500', 1500],
    ['1,500,000.25', 1500000.25],
    ['12,34', 12.34],
    ['12.34', 12.34],
  ] as const) {
    const parsed = parseCsvStatement(csv(valor));
    assert.equal(parsed.items.length, 2, valor);
    assert.equal(parsed.items[0].valor, esperado, valor);
  }
});

test('8. lançamento importado sem ajuste de saldo não move a conta ao ser excluído, desfeito ou editado', () => {
  // Arrange: importação padrão, em que o saldo cadastrado já reflete o extrato
  const state: AppState = {
    ...structuredClone(DEFAULT_STATE),
    bancos: [{ id: 'b_nu', nome: 'Nubank', tipo: 'Conta Digital', saldo: 1000, rendeJuros: true, pctCDI: 100 }],
  };
  let seq = 0;
  const importar = (adjustBankBalance: boolean) =>
    applyImportedStatementBatch({
      state,
      items: [
        {
          id: 'i1',
          dateIso: '2026-12-05',
          competencia: '2026-12',
          dayOfMonth: 5,
          descricao: 'Padaria Manhã',
          valor: 45.2,
          direcao: 'saida',
          suggestedCategory: 'Alimentação',
          sourceLine: 1,
        },
        {
          id: 'i2',
          dateIso: '2026-12-06',
          competencia: '2026-12',
          dayOfMonth: 6,
          descricao: 'Reembolso Amigo',
          valor: 100,
          direcao: 'entrada',
          suggestedCategory: 'Outros',
          sourceLine: 2,
        },
      ],
      targetType: 'bank',
      targetBankId: 'b_nu',
      adjustBankBalance,
      makeId: (p) => `${p}_${++seq}`,
    });
  const saldoDaConta = (bancos: { saldo: number }[]) => bancos[0].saldo;
  const ajustadoMovs = (res: ReturnType<typeof importar>) => res.movimentacoes;

  // Act
  const importado = importar(false);
  const despesas = importado.despesasPorMes['2026-12'];
  const receitas = importado.receitasPorMes['2026-12'];

  // Assert: nada foi debitado na importação, então nada pode ser estornado depois
  assert.equal(saldoDaConta(importado.bancos), 1000);
  // O extrato não pode nomear uma conta que o lançamento não tocou
  assert.equal(importado.movimentacoes.every((mov) => mov.contaNome == null), true);
  assert.equal(ajustadoMovs(importar(true)).every((mov) => mov.contaNome === 'Nubank'), true);
  assert.equal(saldoDaConta(deleteExpenseFromList(importado.bancos, despesas, despesas[0].id).bancos), 1000);
  assert.equal(
    saldoDaConta(deleteExpensesBatchFromList(importado.bancos, despesas, [despesas[0].id]).bancos),
    1000
  );
  assert.equal(saldoDaConta(refundExpenseInList(importado.bancos, despesas, despesas[0].id).bancos), 1000);
  assert.equal(saldoDaConta(editExpenseAmountInList(importado.bancos, despesas, despesas[0].id, 10).bancos), 1000);
  assert.equal(saldoDaConta(deleteExtraIncomeWithBank(importado.bancos, receitas, receitas[0].id).bancos), 1000);
  assert.equal(saldoDaConta(toggleExtraIncomeWithBank(importado.bancos, receitas, receitas[0].id).bancos), 1000);

  // Com o ajuste de saldo ligado a conta é debitada, e excluir estorna de volta
  const ajustado = importar(true);
  assert.equal(saldoDaConta(ajustado.bancos), 1054.8);
  const despesaAjustada = ajustado.despesasPorMes['2026-12'][0];
  assert.equal(
    saldoDaConta(deleteExpenseFromList(ajustado.bancos, ajustado.despesasPorMes['2026-12'], despesaAjustada.id).bancos),
    1100
  );
});
