import React from 'react';
import { Calendar, CheckCircle2, TrendingUp } from 'lucide-react';
import { AppState, fmtBRL } from '../utils/storage';
import { addMoney, calculateCashflowForecast, sumMoney } from '../utils/financeMath';

interface CashflowForecastCardProps {
  state: AppState;
  privacyMode?: boolean;
  onSelectCompetencia: (competencia: string) => void;
}

export const CashflowForecastCard: React.FC<CashflowForecastCardProps> = ({
  state,
  privacyMode = false,
  onSelectCompetencia,
}) => {
  const initialLiquidity = sumMoney(state.bancos.map((b) => b.saldo || 0));
  const plannedGoalsContribution = sumMoney(state.caixinhas.map((c) => c.aporteMensal || 0));
  const currentMonthSalaryReceived = (state.salariosRecebidosMeses || []).includes(
    state.competenciaAtual
  );

  const forecast = calculateCashflowForecast({
    startCompetencia: state.competenciaAtual,
    monthsCount: 6,
    initialLiquidity,
    monthlySalaryNet: state.salario.liquido || 0,
    receitasPorMes: state.receitasPorMes || {},
    despesasPorMes: state.despesasPorMes || {},
    recurringTemplates: state.despesasFixasMolde || [],
    plannedGoalsContribution,
    currentMonthSalaryReceived,
  });

  const hasData = forecast.some(
    (m) =>
      m.expectedIncome > 0 ||
      m.committedExpenses > 0 ||
      m.projectedRecurring > 0 ||
      m.plannedGoalsContribution > 0
  );

  const enriched = forecast.map((m) => ({
    ...m,
    totalOutflow: addMoney(
      addMoney(m.committedExpenses, m.projectedRecurring),
      m.plannedGoalsContribution
    ),
  }));

  const maxFlowVal = Math.max(
    1,
    ...enriched.map((m) => Math.max(m.expectedIncome, m.totalOutflow))
  );
  const liqValues = enriched.map((m) => m.projectedCumulativeLiquidity);
  const minLiq = Math.min(0, ...liqValues);
  const maxLiq = Math.max(1, ...liqValues);
  const liqSpan = Math.max(1, maxLiq - minLiq);

  const svgW = 600;
  const svgH = 165;
  const padX = 28;
  const padTop = 18;
  const plotW = svgW - padX * 2;
  const plotH = 112;
  const colW = plotW / enriched.length;

  const linePoints = enriched
    .map((m, idx) => {
      const cx = padX + colW * idx + colW / 2;
      const ratio = (m.projectedCumulativeLiquidity - minLiq) / liqSpan;
      const cy = padTop + plotH - ratio * (plotH - 12);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const ariaChartSummary = !hasData
    ? 'Projeção de 6 meses ainda sem entradas ou compromissos cadastrados.'
    : privacyMode
    ? `Projeção de fluxo de caixa para os próximos 6 meses iniciando em ${enriched[0].mesLabel}. Valores ocultos pelo modo privacidade.`
    : `Projeção de fluxo de caixa para os próximos 6 meses iniciando em ${enriched[0].mesLabel}. Saldo bancário projetado ao fim do horizonte: ${fmtBRL(
        enriched[enriched.length - 1].projectedCumulativeLiquidity
      )}.`;

  return (
    <section
      aria-labelledby="cashflow-forecast-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Previsão de Caixa (Horizonte de 6 Meses)</span>
          </div>
          <h2
            id="cashflow-forecast-heading"
            className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5"
          >
            Fluxo Futuro: Parcelas, Recorrentes & Liquidez
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Projeta automaticamente moldes não abertos, compras parceladas já lançadas e metas de caixinha. Clique em um mês para inspecioná-lo.
          </p>
        </div>

        {hasData && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-400 inline-block" aria-hidden="true" />
              <span>Entradas</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 dark:bg-slate-500 inline-block" aria-hidden="true" />
              <span>Saídas + Metas</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-sky-600 dark:bg-sky-400 inline-block" aria-hidden="true" />
              <span>Saldo acumulado</span>
            </span>
          </div>
        )}
      </div>

      {!hasData ? (
        <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Previsão aguardando dados do seu orçamento
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Cadastre seu salário no Contracheque, contas recorrentes no Molde ou compras parceladas para visualizar o comportamento do caixa nos próximos 6 meses.
          </p>
        </div>
      ) : (
        <>
          <div className="w-full overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label={ariaChartSummary}
              className="w-full h-auto"
            >
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH - ratio * plotH;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    y1={y}
                    x2={svgW - padX}
                    y2={y}
                    strokeWidth="1"
                    className="stroke-slate-200/80 dark:stroke-slate-700/60"
                  />
                );
              })}

              {enriched.map((m, idx) => {
                const cx = padX + colW * idx + colW / 2;
                const barW = 16;
                const inH = Math.max(2, (m.expectedIncome / maxFlowVal) * (plotH - 8));
                const outH = Math.max(2, (m.totalOutflow / maxFlowVal) * (plotH - 8));
                return (
                  <g key={m.competencia}>
                    <rect
                      x={cx - barW - 2}
                      y={padTop + plotH - inH}
                      width={barW}
                      height={inH}
                      rx={4}
                      className="fill-emerald-600/85 dark:fill-emerald-500/85"
                    />
                    <rect
                      x={cx + 2}
                      y={padTop + plotH - outH}
                      width={barW}
                      height={outH}
                      rx={4}
                      className={
                        m.netBalance < 0
                          ? 'fill-rose-500/85 dark:fill-rose-400/85'
                          : 'fill-slate-400/85 dark:fill-slate-500/85'
                      }
                    />
                    <text
                      x={cx}
                      y={svgH - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={m.isCurrentMonth ? '700' : '500'}
                      className={
                        m.isCurrentMonth
                          ? 'fill-emerald-700 dark:fill-emerald-400'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }
                    >
                      {m.mesLabel}
                    </text>
                  </g>
                );
              })}

              <polyline
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-sky-600 dark:stroke-sky-400"
                points={linePoints}
              />

              {enriched.map((m, idx) => {
                const cx = padX + colW * idx + colW / 2;
                const ratio = (m.projectedCumulativeLiquidity - minLiq) / liqSpan;
                const cy = padTop + plotH - ratio * (plotH - 12);
                return (
                  <circle
                    key={`dot-${m.competencia}`}
                    cx={cx}
                    cy={cy}
                    r="4"
                    className="fill-white dark:fill-slate-900 stroke-sky-600 dark:stroke-sky-400"
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {enriched.map((m) => (
              <button
                key={m.competencia}
                type="button"
                onClick={() => onSelectCompetencia(m.competencia)}
                aria-label={
                  privacyMode
                    ? `${m.mesLabel}${m.isCurrentMonth ? ' (Atual)' : ''}${
                        m.endingInstallments.length > 0
                          ? `. ${m.endingInstallments
                              .slice(0, 2)
                              .map((name) => `Quita: ${name}`)
                              .join('. ')}`
                      : ''
                      }. Valores ocultos pelo modo privacidade`
                    : undefined
                }
                className={`min-h-[48px] sm:min-h-[44px] w-full text-left rounded-xl border p-3.5 space-y-2 transition-colors cursor-pointer ${
                  m.isCurrentMonth
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>{m.mesLabel}</span>
                    {m.isCurrentMonth && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                        Atual
                      </span>
                    )}
                  </span>
                  <span
                    className={`font-mono tabular-nums text-xs font-bold privacy-val ${
                      m.netBalance >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {m.netBalance >= 0 ? '+' : ''}
                    {fmtBRL(m.netBalance)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>Entradas:</span>
                  <span className="text-right font-mono tabular-nums privacy-val text-slate-800 dark:text-slate-200">
                    {fmtBRL(m.expectedIncome)}
                  </span>
                  <span>Saídas + Metas:</span>
                  <span className="text-right font-mono tabular-nums privacy-val text-slate-800 dark:text-slate-200">
                    {fmtBRL(m.totalOutflow)}
                  </span>
                  <span>Em conta (fim):</span>
                  <span
                    className={`text-right font-mono tabular-nums font-semibold privacy-val ${
                      m.projectedCumulativeLiquidity >= 0
                        ? 'text-sky-700 dark:text-sky-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {fmtBRL(m.projectedCumulativeLiquidity)}
                  </span>
                </div>

                {m.endingInstallments.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {m.endingInstallments.slice(0, 2).map((name, idx) => (
                      <span
                        key={`${m.competencia}-end-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Quita: {name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
