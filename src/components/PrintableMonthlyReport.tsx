import React from 'react';
import { AppState, fmtBRL, formatMonthYear, getLocalDateKey } from '../utils/storage';
import {
  addMoney,
  calculateCategoryBreakdown,
  evaluateCategoryLimit,
  subMoney,
  sumMoney,
  sumMonthlyExtraIncome,
} from '../utils/financeMath';

interface PrintableMonthlyReportProps {
  state: AppState;
  privacyMode: boolean;
}

export const PrintableMonthlyReport: React.FC<PrintableMonthlyReportProps> = ({
  state,
  privacyMode,
}) => {
  const comp = state.competenciaAtual;
  const despesas = state.despesasPorMes[comp] || [];
  const receitasExtras = state.receitasPorMes?.[comp] || [];

  const totalBancos = sumMoney(state.bancos.map((b) => b.saldo || 0));
  const totalCaixinhas = sumMoney(state.caixinhas.map((c) => c.saldo || 0));
  const totalDespesas = sumMoney(despesas.map((d) => d.valor || 0));
  const totalPagas = sumMoney(despesas.filter((d) => d.paga).map((d) => d.valor || 0));
  const totalPendentes = sumMoney(despesas.filter((d) => !d.paga).map((d) => d.valor || 0));
  const totalReceitasExtras = sumMonthlyExtraIncome(receitasExtras, false);
  const totalReceitasRecebidas = sumMonthlyExtraIncome(receitasExtras, true);
  const saldoLivre = subMoney(totalBancos, totalPendentes);
  const patrimonioLiquido = subMoney(
    addMoney(totalBancos, totalCaixinhas),
    addMoney(totalPendentes, sumMoney((state.dividas || []).map((d) => d.saldoDevedor || 0)))
  );

  const breakdown = calculateCategoryBreakdown(despesas);
  const limiteEntries = Object.entries(state.envelopes || {}).flatMap(([categoria, cfg]) =>
    cfg ? [{ categoria, cfg }] : []
  );

  const fmtPrint = (val: number) => (privacyMode ? 'R$ •••••' : fmtBRL(val));
  const isoToday = getLocalDateKey();
  const dateDisplay = `${isoToday.slice(8, 10)}/${isoToday.slice(5, 7)}/${isoToday.slice(0, 4)}`;

  return (
    <section
      aria-label="Relatório mensal para impressão"
      className="hidden print:block print-report-root bg-white text-slate-900 space-y-6 text-xs leading-relaxed"
    >
      {/* Cabeçalho do Documento */}
      <div className="border-b-2 border-slate-900 pb-3 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-800">
            FinTrack — Soberania Financeira Offline
          </p>
          <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
            Relatório Financeiro — {formatMonthYear(comp)}
          </h2>
        </div>
        <div className="text-right text-[11px] text-slate-600 tabular-nums">
          <p>Emitido em: {dateDisplay}</p>
          {privacyMode && (
            <p className="font-bold text-amber-800">Modo Privacidade ativo (valores ocultos)</p>
          )}
        </div>
      </div>

      {/* Resumo Financeiro da Competência */}
      <div className="grid grid-cols-3 gap-3 print-avoid-break">
        <div className="border border-slate-300 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-slate-600 block">
            Saldo Livre Estimado
          </span>
          <strong className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5 block">
            {fmtPrint(saldoLivre)}
          </strong>
          <span className="text-[10px] text-slate-600">
            Bancos ({fmtPrint(totalBancos)}) - Pendentes ({fmtPrint(totalPendentes)})
          </span>
        </div>

        <div className="border border-slate-300 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-slate-600 block">
            Despesas do Mês
          </span>
          <strong className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5 block">
            {fmtPrint(totalDespesas)}
          </strong>
          <span className="text-[10px] text-slate-600">
            Pagas: {fmtPrint(totalPagas)} | Pendentes: {fmtPrint(totalPendentes)}
          </span>
        </div>

        <div className="border border-slate-300 rounded-lg p-3">
          <span className="text-[11px] font-semibold text-slate-600 block">
            Patrimônio Líquido & Renda
          </span>
          <strong className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5 block">
            {fmtPrint(patrimonioLiquido)}
          </strong>
          <span className="text-[10px] text-slate-600">
            Salário Líquido: {fmtPrint(state.salario.liquido)} | Extras: {fmtPrint(totalReceitasExtras)}
          </span>
        </div>
      </div>

      {/* Gastos por Categoria */}
      {breakdown.length > 0 && (
        <div className="space-y-2 print-avoid-break">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
            Distribuição de Gastos por Categoria
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {breakdown.map((item) => (
              <div
                key={item.categoria}
                className="border border-slate-200 rounded px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-slate-800 truncate">
                  {item.categoria} ({item.count})
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                  {fmtPrint(item.valor)} ({item.percentual}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Despesas da Competência */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
          Lançamentos de Despesas ({despesas.length})
        </h3>
        {despesas.length === 0 ? (
          <p className="text-slate-600">Nenhuma despesa registrada nesta competência.</p>
        ) : (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-400 text-slate-700">
                <th className="py-1.5 pr-2 font-bold">Descrição</th>
                <th className="py-1.5 px-2 font-bold">Categoria</th>
                <th className="py-1.5 px-2 font-bold">Venc.</th>
                <th className="py-1.5 px-2 font-bold">Status / Origem</th>
                <th className="py-1.5 pl-2 font-bold text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {despesas.map((d) => (
                <tr key={d.id} className="print-avoid-break">
                  <td className="py-1.5 pr-2 font-medium text-slate-900">{d.descricao}</td>
                  <td className="py-1.5 px-2 text-slate-700">{d.categoria}</td>
                  <td className="py-1.5 px-2 font-mono tabular-nums text-slate-700">
                    Dia {String(d.diaVencimento).padStart(2, '0')}
                  </td>
                  <td className="py-1.5 px-2 text-slate-700">
                    {d.paga ? `Paga${d.contaOrigem ? ` (${d.contaOrigem})` : ''}` : 'Pendente'}
                  </td>
                  <td className="py-1.5 pl-2 font-mono tabular-nums font-bold text-right text-slate-900">
                    {fmtPrint(d.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Receitas Extras do Mês */}
      {receitasExtras.length > 0 && (
        <div className="space-y-2 print-avoid-break">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
            Receitas Avulsas ({receitasExtras.length} · Recebido: {fmtPrint(totalReceitasRecebidas)})
          </h3>
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-400 text-slate-700">
                <th className="py-1.5 pr-2 font-bold">Descrição</th>
                <th className="py-1.5 px-2 font-bold">Categoria</th>
                <th className="py-1.5 px-2 font-bold">Data / Status</th>
                <th className="py-1.5 pl-2 font-bold text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {receitasExtras.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 pr-2 font-medium text-slate-900">{r.descricao}</td>
                  <td className="py-1.5 px-2 text-slate-700">{r.categoria}</td>
                  <td className="py-1.5 px-2 text-slate-700">
                    {r.data} ({r.recebida ? 'Recebida' : 'A receber'})
                  </td>
                  <td className="py-1.5 pl-2 font-mono tabular-nums font-bold text-right text-slate-900">
                    +{fmtPrint(r.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Limites por Categoria */}
      {limiteEntries.length > 0 && (
        <div className="space-y-2 print-avoid-break">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
            Limites por Categoria
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {limiteEntries.map(({ categoria, cfg }) => {
              const spent = sumMoney(
                despesas.filter((d) => d.categoria === categoria).map((d) => d.valor || 0)
              );
              const evalRes = evaluateCategoryLimit(cfg.total, spent);
              return (
                <div
                  key={categoria}
                  className="border border-slate-200 rounded px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div>
                    <strong className="text-slate-900">{categoria}</strong>
                    <span className="text-[10px] text-slate-600 block">
                      {evalRes.status === 'excedido'
                        ? 'Passou do limite'
                        : evalRes.status === 'atencao'
                          ? 'Próximo do limite'
                          : 'Dentro do limite'}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-right">
                    {fmtPrint(spent)} / {fmtPrint(cfg.total)} ({evalRes.pctUsed}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Contas Bancárias & Caixinhas */}
      <div className="grid grid-cols-2 gap-4 print-avoid-break">
        <div className="space-y-1.5">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
            Contas Bancárias ({fmtPrint(totalBancos)})
          </h3>
          {state.bancos.length === 0 ? (
            <p className="text-slate-600">Nenhuma conta cadastrada.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {state.bancos.map((b) => (
                <li key={b.id} className="py-1 flex items-center justify-between gap-2">
                  <span>
                    {b.nome} ({b.tipo})
                  </span>
                  <strong className="font-mono tabular-nums">{fmtPrint(b.saldo)}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
            Caixinhas & Metas ({fmtPrint(totalCaixinhas)})
          </h3>
          {state.caixinhas.length === 0 ? (
            <p className="text-slate-600">Nenhuma caixinha cadastrada.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {state.caixinhas.map((c) => (
                <li key={c.id} className="py-1 flex items-center justify-between gap-2">
                  <span>{c.nome}</span>
                  <strong className="font-mono tabular-nums">{fmtPrint(c.saldo)}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
