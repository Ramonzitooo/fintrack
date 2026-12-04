import { ExpenseItem, subMoney, sumMoney } from './financeMath';

export interface MonthlyCategoryComparison {
  categoria: ExpenseItem['categoria'];
  current: number;
  previous: number;
  delta: number;
}

export interface MonthlyExpenseComparison {
  currentCompetencia: string;
  previousCompetencia: string;
  throughDay: number | null;
  currentTotal: number;
  previousTotal: number;
  delta: number;
  percentageChange: number | null;
  hasPreviousData: boolean;
  categories: MonthlyCategoryComparison[];
}

interface ComparisonParams {
  currentCompetencia: string;
  currentExpenses: readonly ExpenseItem[];
  previousExpenses?: readonly ExpenseItem[];
  referenceDate?: Date;
}

const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const previousMonthKey = (competencia: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(competencia);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return monthKey(new Date(year, month - 2, 1));
};

const expensesThroughDay = (expenses: readonly ExpenseItem[], throughDay: number | null) =>
  expenses.filter((expense) => {
    const day = Number(expense.diaVencimento);
    if (!Number.isInteger(day) || day < 1 || day > 31) return false;
    return throughDay === null || day <= throughDay;
  });

const totalExpenses = (expenses: readonly ExpenseItem[]) =>
  sumMoney(
    expenses
      .map((expense) => Number(expense.valor))
      .filter((value) => Number.isFinite(value) && value > 0)
  );

/**
 * Compara despesas por vencimento sem alterar os registros nem presumir datas de compra.
 * No mês corrente, usa o mesmo limite de dia nos dois meses; em competências
 * encerradas ou futuras, compara os meses completos.
 */
export function calculateMonthlyExpenseComparison({
  currentCompetencia,
  currentExpenses,
  previousExpenses = [],
  referenceDate = new Date(),
}: ComparisonParams): MonthlyExpenseComparison | null {
  const previousCompetencia = previousMonthKey(currentCompetencia);
  if (!previousCompetencia || Number.isNaN(referenceDate.getTime())) return null;

  const throughDay = monthKey(referenceDate) === currentCompetencia ? referenceDate.getDate() : null;
  const currentPeriodExpenses = expensesThroughDay(currentExpenses, throughDay);
  const previousPeriodExpenses = expensesThroughDay(previousExpenses, throughDay);
  const currentTotal = totalExpenses(currentPeriodExpenses);
  const previousTotal = totalExpenses(previousPeriodExpenses);
  const delta = subMoney(currentTotal, previousTotal);
  const rawPercentage = previousTotal > 0 ? (delta / previousTotal) * 100 : null;
  const roundedPercentage =
    rawPercentage === null ? null : Math.round(rawPercentage * 10) / 10;

  const categoryNames = new Set<ExpenseItem['categoria']>();
  for (const expense of [...currentPeriodExpenses, ...previousPeriodExpenses]) {
    categoryNames.add(expense.categoria);
  }

  const categories = Array.from(categoryNames, (categoria) => {
    const current = totalExpenses(
      currentPeriodExpenses.filter((expense) => expense.categoria === categoria)
    );
    const previous = totalExpenses(
      previousPeriodExpenses.filter((expense) => expense.categoria === categoria)
    );
    return { categoria, current, previous, delta: subMoney(current, previous) };
  }).sort(
    (a, b) =>
      Math.abs(b.delta) - Math.abs(a.delta) ||
      b.current - a.current ||
      a.categoria.localeCompare(b.categoria, 'pt-BR')
  );

  return {
    currentCompetencia,
    previousCompetencia,
    throughDay,
    currentTotal,
    previousTotal,
    delta,
    percentageChange:
      roundedPercentage === null || roundedPercentage === 0
        ? roundedPercentage === null
          ? null
          : 0
        : roundedPercentage,
    hasPreviousData: previousExpenses.length > 0,
    categories,
  };
}
