import React from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, Minus } from 'lucide-react';
import { calculateMonthlyExpenseComparison } from '../utils/monthlyComparison';
import { sumMoney } from '../utils/financeMath';
import { AppState, fmtBRL, formatMonthYear } from '../utils/storage';

interface MonthlyComparisonCardProps {
  state: AppState;
  privacyMode?: boolean;
  onNavigate: (tab: string) => void;
}

const formatPercentage = (value: number) =>
  `${Math.abs(value).toFixed(1).replace('.', ',')}%`;

export const MonthlyComparisonCard: React.FC<MonthlyComparisonCardProps> = ({
  state,
  privacyMode = false,
  onNavigate,
}) => {
  const currentCompetencia = state.competenciaAtual;
  const currentExpenses = state.despesasPorMes[currentCompetencia] || [];
  const previousCompetencia = (() => {
    const [year, month] = currentCompetencia.split('-').map(Number);
    const previous = new Date(year, month - 2, 1);
    return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  })();
  const comparison = calculateMonthlyExpenseComparison({
    currentCompetencia,
    currentExpenses,
    previousExpenses: state.despesasPorMes[previousCompetencia],
  });
  const currentMonthTotal = sumMoney(currentExpenses.map((expense) => expense.valor || 0));

  if (!comparison) return null;

  const decrease = comparison.delta < 0;
  const increase = comparison.delta > 0;
  const DeltaIcon = decrease ? ArrowDownRight : increase ? ArrowUpRight : Minus;
  const deltaCopy = decrease
    ? `${fmtBRL(Math.abs(comparison.delta))} a menos`
    : increase
    ? `${fmtBRL(comparison.delta)} a mais`
    : 'Mesmo total';
  const periodCopy = comparison.throughDay
    ? `Vencimentos até o dia ${comparison.throughDay} nos dois meses`
    : 'Meses completos, considerando todos os vencimentos';
  const maxTotal = Math.max(comparison.currentTotal, comparison.previousTotal, 1);

  return (
    <section
      aria-labelledby="monthly-comparison-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6 xl:col-span-5!"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="monthly-comparison-heading"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Comparativo de despesas
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {formatMonthYear(comparison.currentCompetencia)} em relação a{' '}
            {formatMonthYear(comparison.previousCompetencia)} · {periodCopy}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('despesas')}
          className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:min-h-[44px]"
        >
          <span>Detalhar despesas</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {!comparison.hasPreviousData ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Ainda não há despesas em {formatMonthYear(comparison.previousCompetencia)}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Use as setas de competência no topo para revisar ou registrar o mês anterior. O
            comparativo aparecerá aqui sem alterar seus lançamentos atuais.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Despesas de {formatMonthYear(comparison.currentCompetencia)}
              </p>
              <p className="privacy-val mt-0.5 font-mono text-lg font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
                {fmtBRL(currentMonthTotal)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Lançamentos no mês
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">
                {currentExpenses.length}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {formatMonthYear(comparison.currentCompetencia)}
              </p>
              <p
                data-testid="monthly-current-total"
                className="privacy-val mt-1 font-mono text-2xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white"
              >
                {fmtBRL(comparison.currentTotal)}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                <div
                  className="h-full origin-left rounded-full bg-emerald-600 transition-transform duration-200 motion-reduce:transition-none dark:bg-emerald-400"
                  style={{ transform: `scaleX(${comparison.currentTotal / maxTotal})` }}
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {formatMonthYear(comparison.previousCompetencia)}
              </p>
              <p
                data-testid="monthly-previous-total"
                className="privacy-val mt-1 font-mono text-2xl font-bold tabular-nums tracking-tight text-slate-700 dark:text-slate-300"
              >
                {fmtBRL(comparison.previousTotal)}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                <div
                  className="h-full origin-left rounded-full bg-slate-400 transition-transform duration-200 motion-reduce:transition-none dark:bg-slate-500"
                  style={{ transform: `scaleX(${comparison.previousTotal / maxTotal})` }}
                />
              </div>
            </div>

            <div
              className={`col-span-2 rounded-xl border p-4 ${
                decrease
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/25'
                  : increase
                  ? 'border-rose-200 bg-rose-50/70 dark:border-rose-800/70 dark:bg-rose-950/25'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <DeltaIcon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    decrease
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : increase
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p
                    data-testid="monthly-delta-copy"
                    className={`privacy-val text-sm font-bold ${
                      decrease
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : increase
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {deltaCopy}
                    {comparison.percentageChange !== null && comparison.delta !== 0
                      ? ` · ${formatPercentage(comparison.percentageChange)}`
                      : ''}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {decrease
                      ? 'Redução nas despesas deste período.'
                      : increase
                      ? 'Aumento nas despesas deste período.'
                      : 'Sem variação em relação ao mês anterior.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {comparison.categories.length > 0 && (
            <details className="group mt-4 border-t border-slate-100 pt-1 dark:border-slate-800">
              <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-xs font-semibold text-slate-700 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-300 dark:hover:text-emerald-300 [&::-webkit-details-marker]:hidden">
                <span>Ver variação por categoria</span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <div className="divide-y divide-slate-100 border-t border-slate-100 pb-20 dark:divide-slate-800 dark:border-slate-800 md:pb-0">
                {comparison.categories.map((category) => (
                  <div
                    key={category.categoria}
                    data-testid={`category-${category.categoria}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3 text-xs sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {category.categoria}
                    </span>
                    <span className="text-right text-slate-500 dark:text-slate-400 sm:order-3">
                      antes{' '}
                      <span className="privacy-val font-mono tabular-nums">
                        {fmtBRL(category.previous)}
                      </span>
                    </span>
                    <span className="privacy-val font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300 sm:order-2">
                      {fmtBRL(category.current)}
                    </span>
                    <span
                      className={`privacy-val mr-16 text-right font-mono font-bold tabular-nums sm:order-4 sm:min-w-[88px] md:mr-0 ${
                        category.delta < 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : category.delta > 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-label={
                        privacyMode
                          ? 'Variação de valor oculto'
                          : `Variação de ${fmtBRL(category.delta)}`
                      }
                    >
                      {category.delta > 0 ? '+' : ''}{fmtBRL(category.delta)}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
};
