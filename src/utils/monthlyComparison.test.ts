import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExpenseItem } from './financeMath';
import { calculateMonthlyExpenseComparison } from './monthlyComparison';

const expense = (
  id: string,
  categoria: ExpenseItem['categoria'],
  valor: number,
  diaVencimento = 1
): ExpenseItem => ({
  id,
  moldeId: null,
  descricao: id,
  valor,
  diaVencimento,
  paga: false,
  categoria,
  dataPagamento: null,
  contaOrigem: null,
});

test('compara o mesmo intervalo de vencimentos no mês em andamento com centavos exatos', () => {
  const comparison = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-12',
    currentExpenses: [
      expense('food-current', 'Alimentação', 100.1, 1),
      expense('transport-current', 'Transporte', 50, 3),
      expense('future-current', 'Alimentação', 999, 4),
    ],
    previousExpenses: [
      expense('food-previous', 'Alimentação', 80.2, 1),
      expense('transport-previous', 'Transporte', 70, 3),
      expense('future-previous', 'Lazer', 30, 4),
    ],
    referenceDate: new Date(2026, 11, 3, 12),
  });

  assert.ok(comparison);
  assert.equal(comparison.previousCompetencia, '2026-11');
  assert.equal(comparison.throughDay, 3);
  assert.equal(comparison.currentTotal, 150.1);
  assert.equal(comparison.previousTotal, 150.2);
  assert.equal(comparison.delta, -0.1);
  assert.equal(comparison.percentageChange, -0.1);
  assert.equal(comparison.hasPreviousData, true);
  assert.deepEqual(
    comparison.categories.map((category) => ({
      categoria: category.categoria,
      current: category.current,
      previous: category.previous,
      delta: category.delta,
    })),
    [
      { categoria: 'Transporte', current: 50, previous: 70, delta: -20 },
      { categoria: 'Alimentação', current: 100.1, previous: 80.2, delta: 19.9 },
    ]
  );
});

test('usa o mês completo quando a competência atual já terminou', () => {
  const comparison = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-11',
    currentExpenses: [expense('current', 'Moradia', 1200, 30)],
    previousExpenses: [expense('previous', 'Moradia', 1000, 31)],
    referenceDate: new Date(2026, 11, 3, 12),
  });

  assert.ok(comparison);
  assert.equal(comparison.throughDay, null);
  assert.equal(comparison.currentTotal, 1200);
  assert.equal(comparison.previousTotal, 1000);
  assert.equal(comparison.delta, 200);
  assert.equal(comparison.percentageChange, 20);
});

test('atravessa a virada de ano ao localizar o mês anterior', () => {
  const comparison = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-01',
    currentExpenses: [expense('current', 'Lazer', 80)],
    previousExpenses: [expense('previous', 'Lazer', 100)],
    referenceDate: new Date(2026, 0, 15, 12),
  });

  assert.ok(comparison);
  assert.equal(comparison.previousCompetencia, '2025-12');
  assert.equal(comparison.delta, -20);
  assert.equal(comparison.percentageChange, -20);
});

test('distingue histórico ausente de base anterior zerada', () => {
  const withoutHistory = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-12',
    currentExpenses: [expense('current', 'Saúde', 200)],
    referenceDate: new Date(2026, 11, 3, 12),
  });
  assert.ok(withoutHistory);
  assert.equal(withoutHistory.hasPreviousData, false);
  assert.equal(withoutHistory.previousTotal, 0);
  assert.equal(withoutHistory.percentageChange, null);

  const zeroBase = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-12',
    currentExpenses: [expense('current', 'Saúde', 200)],
    previousExpenses: [expense('previous-future', 'Saúde', 300, 20)],
    referenceDate: new Date(2026, 11, 3, 12),
  });
  assert.ok(zeroBase);
  assert.equal(zeroBase.hasPreviousData, true);
  assert.equal(zeroBase.previousTotal, 0);
  assert.equal(zeroBase.percentageChange, null);
});

test('ignora valores inválidos e rejeita competência malformada sem lançar erro', () => {
  const comparison = calculateMonthlyExpenseComparison({
    currentCompetencia: '2026-12',
    currentExpenses: [
      expense('negative', 'Outros', -100),
      expense('infinite', 'Outros', Number.POSITIVE_INFINITY),
      expense('valid', 'Outros', 25),
    ],
    previousExpenses: [],
    referenceDate: new Date(2026, 11, 3, 12),
  });
  assert.ok(comparison);
  assert.equal(comparison.currentTotal, 25);

  assert.equal(
    calculateMonthlyExpenseComparison({
      currentCompetencia: '12/2026',
      currentExpenses: [],
      previousExpenses: [],
      referenceDate: new Date(2026, 11, 3, 12),
    }),
    null
  );
});
