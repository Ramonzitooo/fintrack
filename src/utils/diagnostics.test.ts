import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditFinancialIntegrity,
  estimateLocalStorageQuota,
  resolveCompetenceDateKey,
} from './diagnostics';
import { DEFAULT_STATE, STORAGE_KEY, type AppState } from './storage';

function cloneState(overrides?: Partial<AppState>): AppState {
  return {
    ...structuredClone(DEFAULT_STATE),
    competenciaAtual: '2026-12',
    ...overrides,
  };
}

test('resolveCompetenceDateKey alinha datas à competência ativa com clamp de fim de mês', () => {
  const refDec31 = new Date(2026, 11, 31, 12, 0, 0);

  assert.equal(resolveCompetenceDateKey('2026-12', refDec31), '2026-12-31');
  assert.equal(resolveCompetenceDateKey('2026-06', refDec31), '2026-06-30');
  assert.equal(resolveCompetenceDateKey('2026-02', refDec31), '2026-02-28');
  assert.equal(resolveCompetenceDateKey('2024-02', refDec31), '2024-02-29');

  const refDay15 = new Date(2026, 11, 15, 10, 0, 0);
  assert.equal(resolveCompetenceDateKey('2027-01', refDay15), '2027-01-15');
  assert.equal(resolveCompetenceDateKey('invalida', refDay15), '2026-12-15');
});

test('estimateLocalStorageQuota mede uso em bytes UTF-16 e classifica níveis com segurança', () => {
  const emptyQuota = estimateLocalStorageQuota(null);
  assert.equal(emptyQuota.quotaBytes, 5 * 1024 * 1024);
  // Sem armazenamento acessível não existe medida
  assert.equal(emptyQuota.unavailable, true);
  assert.equal(emptyQuota.level, 'critico');

  // Falha de leitura não é "armazenamento saudável": o painel precisa dizer que não mediu
  const throwingStorage = {
    get length(): number {
      throw new Error('blocked');
    },
    key: () => null,
    getItem: () => null,
  };
  const failed = estimateLocalStorageQuota(throwingStorage);
  assert.equal(failed.unavailable, true);
  assert.equal(failed.level, 'critico');

  const throwingGetItem = {
    length: 1,
    key: () => STORAGE_KEY,
    getItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(estimateLocalStorageQuota(throwingGetItem).unavailable, true);

  const entries: [string, string][] = [
    [STORAGE_KEY, 'a'.repeat(300)],
    ['FINTRACK_PRIVACIDADE', '0'],
    ['OUTRO_APP', 'b'.repeat(40)],
  ];
  const mockStorage = {
    get length() {
      return entries.length;
    },
    key: (idx: number) => entries[idx]?.[0] ?? null,
    getItem: (k: string) => entries.find(([ek]) => ek === k)?.[1] ?? null,
  };

  const quota = estimateLocalStorageQuota(mockStorage, 1000);
  const expectedFintrackBytes =
    (STORAGE_KEY.length + 300 + 'FINTRACK_PRIVACIDADE'.length + 1) * 2;
  const expectedTotalBytes = expectedFintrackBytes + ('OUTRO_APP'.length + 40) * 2;
  assert.equal(quota.fintrackBytes, expectedFintrackBytes);
  assert.equal(quota.usedBytes, expectedTotalBytes);
  assert.equal(quota.usagePct, Math.min(100, Math.round((expectedTotalBytes / 1000) * 1000) / 10));
  assert.equal(quota.level, 'atencao');

  const criticalQuota = estimateLocalStorageQuota(mockStorage, 500);
  assert.equal(criticalQuota.usagePct, 100);
  assert.equal(criticalQuota.level, 'critico');
});

test('auditFinancialIntegrity aprova estado íntegro e sem anomalias', () => {
  const state = cloneState({
    bancos: [
      {
        id: 'b1',
        nome: 'Nubank',
        tipo: 'Conta Corrente',
        saldo: 2500,
        rendeJuros: true,
        pctCDI: 100,
      },
    ],
    cartoes: [
      {
        id: 'c1',
        nome: 'Cartão Principal',
        diaCorte: 5,
        diaVencimento: 15,
        beneficio: 'Cashback',
        limiteTotal: 4000,
        faturaAtual: 200,
      },
    ],
    despesasPorMes: {
      '2026-12': [
        {
          id: 'e1',
          moldeId: 'm1',
          descricao: 'Internet',
          valor: 120,
          diaVencimento: 20,
          paga: false,
          categoria: 'Conectividade',
          dataPagamento: null,
          contaOrigem: null,
          cartaoId: 'c1',
        },
        {
          id: 'e2',
          moldeId: null,
          descricao: 'Luz',
          valor: 150,
          diaVencimento: 5,
          paga: true,
          categoria: 'Utilidades',
          dataPagamento: '2026-12-05',
          contaOrigem: 'Nubank',
          contaOrigemId: 'b1',
        },
      ],
    },
    despesasFixasMolde: [
      {
        id: 'm1',
        descricao: 'Internet',
        valorPadrao: 120,
        diaVencimento: 20,
        categoria: 'Conectividade',
        ativa: true,
      },
    ],
  });

  const audit = auditFinancialIntegrity(state, {
    referenceDate: new Date(2026, 11, 10, 12, 0, 0),
    vaultActive: true,
    daysSinceBackup: 2,
    privacyMode: false,
  });

  assert.equal(audit.issues.length, 0);
  assert.equal(audit.summary.totalChecks, 8);
  assert.equal(audit.summary.checksPassed, 8);
});

test('auditFinancialIntegrity detecta todas as inconsistências, ordena por severidade e respeita privacyMode', () => {
  const state = cloneState({
    bancos: [
      {
        id: 'b-neg',
        nome: 'Conta Negativa',
        tipo: 'Conta Corrente',
        saldo: -120.5,
        rendeJuros: false,
        pctCDI: 0,
      },
      {
        id: 'b-idle',
        nome: 'Conta Parada',
        tipo: 'Conta Corrente',
        saldo: 900,
        rendeJuros: false,
        pctCDI: 0,
      },
    ],
    cartoes: [],
    despesasPorMes: {
      '2026-12': [
        {
          id: 'd-vencida',
          moldeId: null,
          descricao: 'Boleto Atrasado',
          valor: 300,
          diaVencimento: 2,
          paga: false,
          categoria: 'Outros',
          dataPagamento: null,
          contaOrigem: null,
          cartaoId: 'card-removido',
        },
        {
          id: 'd-paga-orfa',
          moldeId: null,
          descricao: 'Conta Removida',
          valor: 80,
          diaVencimento: 4,
          paga: true,
          categoria: 'Utilidades',
          dataPagamento: '2026-12-04',
          contaOrigem: 'Banco Antigo',
          contaOrigemId: 'b-inexistente',
        },
      ],
    },
    despesasFixasMolde: [
      {
        id: 'm1',
        descricao: 'Aluguel',
        valorPadrao: 1500,
        diaVencimento: 10,
        categoria: 'Moradia',
        ativa: true,
      },
      {
        id: 'm2',
        descricao: ' aluguel ',
        valorPadrao: 1500,
        diaVencimento: 10,
        categoria: 'Moradia',
        ativa: true,
      },
    ],
    receitasPorMes: {
      '2026-12': [
        {
          id: 'r1',
          descricao: 'Freelance Dezembro',
          valor: 500,
          categoria: 'Freelance',
          data: '2026-12-10',
          recebida: false,
          contaDestinoId: null,
        },
      ],
    },
  });

  const auditVisible = auditFinancialIntegrity(state, {
    referenceDate: new Date(2026, 11, 10, 12, 0, 0),
    vaultActive: false,
    daysSinceBackup: 20,
    privacyMode: false,
  });

  assert.equal(auditVisible.summary.totalChecks, 8);
  assert.equal(auditVisible.summary.checksPassed, 0);
  assert.equal(auditVisible.summary.critical, 2);
  assert.equal(auditVisible.summary.warning, 3);
  assert.equal(auditVisible.summary.info, 3);
  assert.deepEqual(
    auditVisible.issues.map((i) => i.severity),
    ['critical', 'critical', 'warning', 'warning', 'warning', 'info', 'info', 'info']
  );

  const auditPrivate = auditFinancialIntegrity(state, {
    referenceDate: new Date(2026, 11, 10, 12, 0, 0),
    vaultActive: false,
    daysSinceBackup: null,
    privacyMode: true,
  });
  for (const issue of auditPrivate.issues) {
    assert.ok(!issue.detail.includes('R$'), `Detalhe vazou R$: ${issue.detail}`);
  }
});
