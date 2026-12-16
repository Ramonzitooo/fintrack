import React, { useEffect, useState } from 'react';
import { AppState, fmtBRL, formatDayMonthFromIso } from '../utils/storage';
import {
  CreditCard,
  annualToMonthlyRate,
  calculateCreditCardGraceDays,
  calculateOfficialPayrollTaxes,
  calculateThirteenthSalary2026,
  calculateVacation2026,
  fromCents,
  MAX_SAFE_MONEY,
  parseDecimalBR,
  simulateCashVsInstallments,
  summarizeCardInvoice,
  toCents,
  type CardInvoiceSummary,
} from '../utils/financeMath';
import { DecimalInput } from './ui/DecimalInput';
import { PageHeader } from './ui/PageHeader';
import {
  AlertTriangle,
  Calendar,
  Plus,
  Trash2,
  Calculator,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Save,
  Wallet,
  Pencil,
} from 'lucide-react';

interface PayrollTabProps {
  state: AppState;
  onUpdateJornadaHoras?: (hours: number) => void;
  onAddProvento: (nome: string, valor: number) => void;
  onUpdateProvento: (id: string, field: 'nome' | 'valor', val: string | number) => void;
  onRemoveProvento: (id: string) => void;
  onAddDesconto: (nome: string, valor: number) => void;
  onUpdateDesconto: (id: string, field: 'nome' | 'valor', val: string | number) => void;
  onRemoveDesconto: (id: string) => void;
  onApplyOfficialTaxes: (inss: number, irrf: number) => void;
  onOpenReceiveSalaryModal: () => void;
  onSavePayrollToHistory: () => void;
  onLoadHistoryPayroll: (id: string) => void;
  onDeleteHistoryPayroll: (id: string) => void;
  onLaunchPayrollExtraIncome?: (payload: {
    descricao: string;
    valor: number;
    categoria: string;
  }) => void;
}

export const PayrollTab: React.FC<PayrollTabProps> = ({
  state,
  onUpdateJornadaHoras,
  onAddProvento,
  onUpdateProvento,
  onRemoveProvento,
  onAddDesconto,
  onUpdateDesconto,
  onRemoveDesconto,
  onApplyOfficialTaxes,
  onOpenReceiveSalaryModal,
  onSavePayrollToHistory,
  onLoadHistoryPayroll,
  onDeleteHistoryPayroll,
  onLaunchPayrollExtraIncome,
}) => {
  const [antiImpulsoPreco, setAntiImpulsoPreco] = useState<number>(350);
  const [localJornada, setLocalJornada] = useState<number>(
    state.configuracoes.jornadaHorasMensais || 220
  );
  const antiImpulsoJornada = state.configuracoes.jornadaHorasMensais || localJornada;
  const [dependents, setDependents] = useState<number>(0);
  const [historyFilter, setHistoryFilter] = useState<'6' | '12' | 'todos'>('6');

  const bruto = state.salario.bruto || 0;
  const descontosTotal = state.salario.descontosTotal || 0;
  const liquido = state.salario.liquido || 0;
  const salarioJaCreditado = (state.salariosRecebidosMeses || []).includes(state.competenciaAtual);

  // Simulador CLT 2026 (13º Salário & Férias)
  const [cltSimMode, setCltSimMode] = useState<'decimo_terceiro' | 'ferias'>('decimo_terceiro');
  const [cltBaseBruto, setCltBaseBruto] = useState<number>(bruto);
  const [cltBaseCustom, setCltBaseCustom] = useState<boolean>(false);
  const [cltMonthsWorked, setCltMonthsWorked] = useState<number>(12);
  const [cltVacationDays, setCltVacationDays] = useState<number>(30);
  const [cltSellTenDays, setCltSellTenDays] = useState<boolean>(false);

  useEffect(() => {
    if (!cltBaseCustom) {
      setCltBaseBruto(bruto);
    }
  }, [bruto, cltBaseCustom]);

  const sim13 = calculateThirteenthSalary2026({
    grossSalary: cltBaseBruto,
    monthsWorked: cltMonthsWorked,
    dependents,
  });
  const simVac = calculateVacation2026({
    grossSalary: cltBaseBruto,
    vacationDays: cltVacationDays,
    sellTenDays: cltSellTenDays,
    dependents,
  });

  // Cálculo Oficial INSS + IRRF Progressivo
  const officialTaxes = calculateOfficialPayrollTaxes(bruto, dependents);

  // Calculadora Anti-Impulso
  const horasPorDiaMap: Record<number, number> = { 150: 6, 180: 6, 200: 8, 220: 8 };
  const horasPorDia = horasPorDiaMap[antiImpulsoJornada] || 8;
  const valorHora = liquido > 0 ? liquido / antiImpulsoJornada : 0;
  const totalHorasItem = valorHora > 0 ? antiImpulsoPreco / valorHora : 0;
  const totalMinutes = Math.round(totalHorasItem * 60);
  const totalHoursRounded = Math.floor(totalMinutes / 60);
  const minRest = totalMinutes % 60;
  const diasTrab = Math.floor(totalHoursRounded / horasPorDia);
  const horasRest = totalHoursRounded % horasPorDia;

  // Histórico ordenado cronologicamente por competência descendente e filtrado
  const sortedHistory = [...state.historicoContracheques].sort((a, b) =>
    (b.competencia || '').localeCompare(a.competencia || '')
  );
  const histList =
    historyFilter === '6'
      ? sortedHistory.slice(0, 6)
      : historyFilter === '12'
      ? sortedHistory.slice(0, 12)
      : sortedHistory;

  const totalLiquidoPeriodo = histList.reduce((s, h) => s + (h.liquido || 0), 0);
  const totalDescontosPeriodo = histList.reduce((s, h) => s + (h.descontosTotal || 0), 0);
  let totalAcrescimosPeriodo = 0;
  histList.forEach((h) => {
    (h.proventos || []).forEach((p) => {
      if (!p.nome.toLowerCase().includes('salário base') && !p.nome.toLowerCase().includes('salario base')) {
        totalAcrescimosPeriodo += p.valor || 0;
      }
    });
  });

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <PageHeader
          title="Contracheque & Folha de Pagamento"
          subtitle="Adicione seus proventos e descontos ou calcule o INSS e IRRF progressivo oficial automaticamente com 1 clique."
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onSavePayrollToHistory}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Salvar Mês no Histórico</span>
              </button>
              <button
                type="button"
                onClick={onOpenReceiveSalaryModal}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Distribuir Salário na Conta</span>
              </button>
            </div>
          }
        />

        {salarioJaCreditado && (
          <div className="-mt-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Salário já creditado nesta competência</span>
            </span>
          </div>
        )}

        {/* ASSISTENTE AUTOMÁTICO DE INSS & IRRF OFICIAL (NOVIDADE PARA LEIGOS) */}
        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <Calculator className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Calculadora Automática de INSS e IRRF Oficial (Tabela Progressiva CLT)</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 privacy-val">
              Para o seu Bruto de <strong className="font-mono tabular-nums">{fmtBRL(bruto)}</strong>: INSS oficial estimado em{' '}
              <strong className="font-mono tabular-nums text-rose-700 dark:text-rose-400">{fmtBRL(officialTaxes.inss)}</strong> · IRRF
              em <strong className="font-mono tabular-nums text-rose-700 dark:text-rose-400">{fmtBRL(officialTaxes.irrf)}</strong>{' '}
              (Alíquota efetiva total: {officialTaxes.effectiveTaxRatePct}%).
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            <label htmlFor="payroll-dependents" className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <span>Dependentes:</span>
              <input
                id="payroll-dependents"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{1,2}"
                title="Número de dependentes, entre 0 e 20"
                value={dependents}
                onChange={(e) => setDependents(Math.min(20, Math.max(0, parseInt(e.target.value, 10) || 0)))}
                className="w-16 min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 font-mono tabular-nums text-center text-xs"
              />
            </label>
            <button
              type="button"
              onClick={() => onApplyOfficialTaxes(officialTaxes.inss, officialTaxes.irrf)}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              Aplicar INSS e IRRF Oficiais
            </button>
          </div>
        </div>

        {/* Duas Colunas: Proventos vs Descontos */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Coluna Ganhos */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                Ganhos & Proventos (+)
              </h2>
              <button
                type="button"
                onClick={() => onAddProvento('Hora Extra / Bônus', 0)}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                Adicionar Ganho
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['Salário Base', 'Hora Extra 50%', 'Bônus / PLR', 'Comissão', 'Adicional Noturno'].map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => onAddProvento(sug, 0)}
                  className="min-h-[44px] px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 font-medium transition-colors cursor-pointer"
                >
                  + {sug}
                </button>
              ))}
            </div>

            {state.salario.proventos.length === 0 ? (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Nenhum provento cadastrado nesta folha
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Adicione seu salário base, bônus ou horas extras para apurar sua renda líquida e liberar o cálculo da Diária Segura.
                </p>
                <button
                  type="button"
                  onClick={() => onAddProvento('Salário Base', 0)}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Adicionar Salário Base</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {state.salario.proventos.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={p.nome}
                      onChange={(e) => onUpdateProvento(p.id, 'nome', e.target.value)}
                      aria-label="Descrição do ganho"
                      className="flex-1 min-w-0 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <DecimalInput
                      value={p.valor}
                      onValueChange={(val) => onUpdateProvento(p.id, 'valor', val)}
                      emptyAsZero
                      privacy
                      title="Informe o valor com vírgula ou ponto, ex.: 5500,00"
                      ariaLabel={`Valor de ${p.nome}`}
                      className="w-28 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-right text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveProvento(p.id)}
                      aria-label={`Remover ganho ${p.nome}`}
                      className="min-h-[44px] min-w-[44px] p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Total de Ganhos Brutos:</span>
              <strong className="font-mono tabular-nums text-base text-emerald-700 dark:text-emerald-400 privacy-val">
                {fmtBRL(bruto)}
              </strong>
            </div>
          </div>

          {/* Coluna Descontos */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                Descontos em Folha (-)
              </h2>
              <button
                type="button"
                onClick={() => onAddDesconto('Novo Desconto', 0)}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
              >
                Adicionar Desconto
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['INSS', 'IRRF', 'Plano de Saúde', 'Vale Transporte', 'Consignado', 'Previdência'].map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => onAddDesconto(sug, 0)}
                  className="min-h-[44px] px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 font-medium transition-colors cursor-pointer"
                >
                  + {sug}
                </button>
              ))}
            </div>

            {state.salario.descontos.length === 0 ? (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Nenhum desconto lançado nesta folha
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Lance INSS, IRRF, plano de saúde ou previdência para refletir com exatidão o valor líquido que cai na sua conta.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {bruto > 0 && (
                    <button
                      type="button"
                      onClick={() => onApplyOfficialTaxes(officialTaxes.inss, officialTaxes.irrf)}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                    >
                      Aplicar INSS e IRRF Oficiais
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddDesconto('INSS', 0)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Adicionar Desconto Manual
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {state.salario.descontos.map((d) => (
                  <div key={d.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={d.nome}
                      onChange={(e) => onUpdateDesconto(d.id, 'nome', e.target.value)}
                      aria-label="Descrição do desconto"
                      className="flex-1 min-w-0 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <DecimalInput
                      value={d.valor}
                      onValueChange={(val) => onUpdateDesconto(d.id, 'valor', val)}
                      emptyAsZero
                      privacy
                      title="Informe o valor com vírgula ou ponto, ex.: 5500,00"
                      ariaLabel={`Valor de ${d.nome}`}
                      className="w-28 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-right text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveDesconto(d.id)}
                      aria-label={`Remover desconto ${d.nome}`}
                      className="min-h-[44px] min-w-[44px] p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Total de Descontos:</span>
              <strong className="font-mono tabular-nums text-base text-rose-600 dark:text-rose-400 privacy-val">
                {fmtBRL(descontosTotal)}
              </strong>
            </div>
          </div>
        </div>

        {/* Banner Salário Líquido Apurado */}
        <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              Salário Líquido Real Disponível
            </span>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-900 dark:text-white mt-0.5 privacy-val">
              {fmtBRL(liquido)}
            </div>
            <span className="text-xs text-emerald-700 dark:text-emerald-400 privacy-val font-mono tabular-nums">
              50% Essenciais ({fmtBRL(liquido * 0.5)}) · 30% Estilo de Vida ({fmtBRL(liquido * 0.3)}) · 20% Futuro (
              {fmtBRL(liquido * 0.2)})
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenReceiveSalaryModal}
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            Creditar Salário & Alimentar Caixinhas
          </button>
        </div>
      </div>

      {/* CALCULADORA ANTI-IMPULSO (HORAS DE VIDA) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Calculadora Anti-Impulso: Quantas Horas de Vida Custa?
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Converte qualquer compra desejada em horas reais de trabalho líquido para evitar compras por impulso.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="anti-impulso-preco" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Preço do Produto / Desejo (R$)
            </label>
            <DecimalInput
              id="anti-impulso-preco"
              value={antiImpulsoPreco}
              onValueChange={setAntiImpulsoPreco}
              emptyAsZero
              privacy
              title="Informe o preço do item, ex.: 1200,00"
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="anti-impulso-jornada" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
              Jornada Mensal de Trabalho
            </label>
            <select
              id="anti-impulso-jornada"
              value={antiImpulsoJornada}
              onChange={(e) => {
                const next = parseInt(e.target.value, 10) || 220;
                setLocalJornada(next);
                onUpdateJornadaHoras?.(next);
              }}
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {![220, 200, 180, 150].includes(antiImpulsoJornada) && (
                <option value={antiImpulsoJornada}>{antiImpulsoJornada} horas personalizadas</option>
              )}
              <option value={220}>220 horas (44h semanais CLT com DSR)</option>
              <option value={200}>200 horas (40h semanais seg-sex)</option>
              <option value={180}>180 horas (Escala 12x36)</option>
              <option value={150}>150 horas (30h semanais - 6h/dia)</option>
            </select>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Esforço Real de Trabalho Exigido:</span>
            <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {liquido <= 0
                ? 'Cadastre seu salário líquido acima para calcular'
                : diasTrab > 0
                ? `${diasTrab}d de ${horasPorDia}h + ${horasRest}h ${minRest}min`
                : `${horasRest}h e ${minRest}min de trabalho`}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Sua hora líquida vale <strong className="font-mono tabular-nums privacy-val">{fmtBRL(valorHora)}/h</strong>
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 max-w-xs">
            {liquido <= 0
              ? 'Informe seus proventos e descontos para descobrir quanto tempo de vida cada compra custa.'
              : <>Vale a pena trocar <strong>{totalHorasItem.toFixed(1)} horas</strong> da sua vida profissional por essa compra hoje?</>}
          </div>
        </div>
      </div>

      {/* SIMULADOR CLT 2026: 13º SALÁRIO & FÉRIAS */}
      <section
        aria-labelledby="clt-benefits-heading"
        data-testid="clt-benefits-simulator"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Planejamento CLT 2026 (Lei 15.270/2025)</span>
            </div>
            <h2
              id="clt-benefits-heading"
              className="text-base font-bold text-slate-900 dark:text-white mt-0.5"
            >
              Simulador CLT 2026: 13º Salário &amp; Férias
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Estima parcelas líquidas pelas tabelas oficiais de INSS e IRRF 2026 ({dependents}{' '}
              {dependents === 1 ? 'dependente considerado' : 'dependentes considerados'}) e lança como receita prevista no mês.
            </p>
          </div>

          <div
            role="group"
            aria-label="Tipo de simulação CLT"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0 w-fit"
          >
            <button
              type="button"
              aria-pressed={cltSimMode === 'decimo_terceiro'}
              onClick={() => setCltSimMode('decimo_terceiro')}
              className={`min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                cltSimMode === 'decimo_terceiro'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              13º Salário
            </button>
            <button
              type="button"
              aria-pressed={cltSimMode === 'ferias'}
              onClick={() => setCltSimMode('ferias')}
              className={`min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                cltSimMode === 'ferias'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Férias + 1/3
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div>
            <label
              htmlFor="clt-sim-bruto"
              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
            >
              Salário Bruto Base (R$)
            </label>
            <DecimalInput
              id="clt-sim-bruto"
              value={cltBaseBruto}
              onValueChange={(val) => {
                setCltBaseBruto(val);
                setCltBaseCustom(Math.abs(val - bruto) >= 0.01);
              }}
              emptyAsZero
              privacy
              title="Informe o salário bruto base, ex.: 6500,00"
              placeholder="0,00"
              className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
            {cltBaseCustom && Math.abs(cltBaseBruto - bruto) >= 0.01 && bruto > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCltBaseBruto(bruto);
                  setCltBaseCustom(false);
                }}
                className="mt-1.5 min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Usar salário bruto atual (<span className="font-mono tabular-nums privacy-val">{fmtBRL(bruto)}</span>)
              </button>
            )}
          </div>

          {cltSimMode === 'decimo_terceiro' ? (
            <div>
              <label
                htmlFor="clt-13-months"
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
              >
                Meses trabalhados no ano (avos)
              </label>
              <select
                id="clt-13-months"
                value={cltMonthsWorked}
                onChange={(e) => setCltMonthsWorked(parseInt(e.target.value, 10) || 12)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              >
                {Array.from({ length: 12 }, (_, idx) => 12 - idx).map((months) => (
                  <option key={months} value={months}>
                    {months}/12 avos{months === 12 ? ' (Ano completo)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="clt-vac-days"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                >
                  Dias de descanso gozados
                </label>
                <select
                  id="clt-vac-days"
                  value={cltVacationDays}
                  onChange={(e) => setCltVacationDays(parseInt(e.target.value, 10) || 30)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value={30} disabled={cltSellTenDays}>
                    30 dias corridos
                  </option>
                  <option value={20}>20 dias corridos</option>
                  <option value={15}>15 dias corridos</option>
                  <option value={10}>10 dias corridos</option>
                </select>
              </div>
              <label
                htmlFor="clt-vac-abono"
                className="min-h-[48px] sm:min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <input
                  id="clt-vac-abono"
                  type="checkbox"
                  checked={cltSellTenDays}
                  onChange={(e) => {
                    const nextSell = e.target.checked;
                    setCltSellTenDays(nextSell);
                    if (nextSell && cltVacationDays > 20) {
                      setCltVacationDays(20);
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Vender 10 dias (Abono Pecuniário isento de INSS e IRRF)</span>
              </label>
            </div>
          )}
        </div>

        {cltSimMode === 'decimo_terceiro' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  1ª Parcela (sem descontos)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white privacy-val">
                  {fmtBRL(sim13.firstInstallment)}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Até 30 de novembro
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  2ª Parcela (líquida)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white privacy-val">
                  {fmtBRL(sim13.secondInstallment)}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Até 20 de dezembro
                </span>
              </div>

              <div className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 p-3.5">
                <span className="text-xs font-medium text-rose-800 dark:text-rose-300 block">
                  INSS + IRRF (2026)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-rose-700 dark:text-rose-300 privacy-val">
                  -{fmtBRL(sim13.inss + sim13.irrf)}
                </strong>
                <span className="text-[11px] text-rose-700/90 dark:text-rose-300/90 font-mono tabular-nums privacy-val">
                  INSS {fmtBRL(sim13.inss)} · IRRF {fmtBRL(sim13.irrf)}
                </span>
              </div>

              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                  Total Líquido Estimado ({sim13.monthsWorked}/12)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-extrabold text-emerald-800 dark:text-emerald-300 privacy-val">
                  {fmtBRL(sim13.totalNet)}
                </strong>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums privacy-val">
                  Bruto: {fmtBRL(sim13.grossProportional)}
                </span>
              </div>
            </div>

            {onLaunchPayrollExtraIncome && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={sim13.firstInstallment <= 0}
                  onClick={() =>
                    onLaunchPayrollExtraIncome({
                      descricao: '13º Salário — 1ª Parcela (Estimativa)',
                      valor: sim13.firstInstallment,
                      categoria: 'Bônus / Comissão',
                    })
                  }
                  className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Lançar 1ª parcela como receita
                </button>
                <button
                  type="button"
                  disabled={sim13.secondInstallment <= 0}
                  onClick={() =>
                    onLaunchPayrollExtraIncome({
                      descricao: '13º Salário — 2ª Parcela (Estimativa)',
                      valor: sim13.secondInstallment,
                      categoria: 'Bônus / Comissão',
                    })
                  }
                  className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Lançar 2ª parcela como receita
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Férias + 1/3 Bruto ({simVac.vacationDays}d)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white privacy-val">
                  {fmtBRL(simVac.taxableGross)}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-val">
                  Base {fmtBRL(simVac.baseVacationGross)} + 1/3 {fmtBRL(simVac.constitutionalThird)}
                </span>
              </div>

              <div className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 p-3.5">
                <span className="text-xs font-medium text-rose-800 dark:text-rose-300 block">
                  Descontos (INSS + IRRF)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-rose-700 dark:text-rose-300 privacy-val">
                  -{fmtBRL(simVac.inss + simVac.irrf)}
                </strong>
                <span className="text-[11px] text-rose-700/90 dark:text-rose-300/90 font-mono tabular-nums privacy-val">
                  INSS {fmtBRL(simVac.inss)} · IRRF {fmtBRL(simVac.irrf)}
                </span>
              </div>

              <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 p-3.5">
                <span className="text-xs font-medium text-sky-800 dark:text-sky-300 block">
                  Abono Pecuniário Isento ({simVac.soldDays}d)
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-bold text-sky-800 dark:text-sky-300 privacy-val">
                  {fmtBRL(simVac.abonoTotalTaxFree)}
                </strong>
                <span className="text-[11px] text-sky-800/80 dark:text-sky-300/80">
                  {simVac.soldDays > 0 ? 'Abono + 1/3 sem tributação' : 'Marque para vender 10 dias'}
                </span>
              </div>

              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                  Total Líquido de Férias
                </span>
                <strong className="mt-1 block font-mono tabular-nums text-lg font-extrabold text-emerald-800 dark:text-emerald-300 privacy-val">
                  {fmtBRL(simVac.totalNet)}
                </strong>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Recebimento previsto no mês
                </span>
              </div>
            </div>

            {onLaunchPayrollExtraIncome && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={simVac.totalNet <= 0}
                  onClick={() =>
                    onLaunchPayrollExtraIncome({
                      descricao: cltSellTenDays
                        ? 'Férias + 1/3 + Abono Pecuniário (Estimativa)'
                        : 'Férias + 1/3 Constitucional (Estimativa)',
                      valor: simVac.totalNet,
                      categoria: 'Bônus / Comissão',
                    })
                  }
                  className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Lançar Férias como receita prevista
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* LEVANTAMENTO ANUAL / HISTÓRICO DE CONTRACHEQUES */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Levantamento Acumulado de Folhas Salvas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Soma de horas extras, PLR e impostos retidos nos meses registrados.
            </p>
          </div>
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value as '6' | '12' | 'todos')}
            aria-label="Filtrar período do histórico de contracheques"
            className="min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <option value="6">Últimos 6 Meses</option>
            <option value="12">Últimos 12 Meses</option>
            <option value="todos">Todo o Histórico</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Extras & Bônus Acumulados</span>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
              {fmtBRL(totalAcrescimosPeriodo)}
            </div>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Descontado no Período</span>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-600 dark:text-rose-400 privacy-val">
              {fmtBRL(totalDescontosPeriodo)}
            </div>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Líquido Acumulado ({histList.length} meses)</span>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white privacy-val">
              {fmtBRL(totalLiquidoPeriodo)}
            </div>
          </div>
        </div>

        {histList.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <Save className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhuma folha salva no histórico ainda
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Salve sua folha mensal para acompanhar a evolução de bônus, horas extras, impostos retidos e renda líquida ao longo dos meses.
              </p>
            </div>
            <button
              type="button"
              onClick={onSavePayrollToHistory}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Salvar Mês no Histórico</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {histList.map((folha) => (
              <div key={folha.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{folha.mesLabel}</span>
                  <span className="text-slate-600 dark:text-slate-400 mx-2" aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400 privacy-val">
                    Bruto: <span className="font-mono tabular-nums">{fmtBRL(folha.bruto)}</span> · Descontos:{' '}
                    <span className="font-mono tabular-nums">{fmtBRL(folha.descontosTotal)}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                    {fmtBRL(folha.liquido)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLoadHistoryPayroll(folha.id)}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer inline-flex items-center justify-center text-xs"
                  >
                    Carregar Folha
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHistoryPayroll(folha.id)}
                    aria-label={`Remover histórico ${folha.mesLabel}`}
                    className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface CardsTabProps {
  state: AppState;
  onOpenNewCard: () => void;
  onOpenCardPurchase: (cardId: string) => void;
  onRequestEditCardInvoice: (cardId: string, cardNome: string, currentInvoice: number) => void;
  onRequestPayInvoice: (
    card: CreditCard,
    due: NonNullable<CardInvoiceSummary['due']>
  ) => void;
  onDeleteCard: (cardId: string) => void;
  onUpdateCard?: (card: CreditCard) => void;
}

const descreverPrazo = (dias: number, verbo: 'fecha' | 'vence') => {
  if (dias === 0) return `${verbo} hoje`;
  if (dias === 1) return `${verbo} amanhã`;
  if (dias > 0) return `${verbo} em ${dias} dias`;
  return `venceu há ${Math.abs(dias)} dias`;
};

export const CardsTab: React.FC<CardsTabProps> = ({
  state,
  onOpenNewCard,
  onOpenCardPurchase,
  onRequestEditCardInvoice,
  onRequestPayInvoice,
  onDeleteCard,
  onUpdateCard,
}) => {
  const cdiAnual = state.configuracoes.taxaCdiAnual ?? 10.75;
  const defaultMonthlyNetRate = Math.round(annualToMonthlyRate(cdiAnual) * 0.825 * 10000) / 100;

  const [simValor, setSimValor] = useState<number>(1200);
  const [simDesconto, setSimDesconto] = useState<number>(5);
  const [simParcelas, setSimParcelas] = useState<number>(10);
  const [simTaxaCdi, setSimTaxaCdi] = useState<number>(defaultMonthlyNetRate);
  const [simTaxaCustom, setSimTaxaCustom] = useState<boolean>(false);

  useEffect(() => {
    if (!simTaxaCustom) {
      setSimTaxaCdi(defaultMonthlyNetRate);
    }
  }, [defaultMonthlyNetRate, simTaxaCustom]);

  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editCardName, setEditCardName] = useState('');
  const [editCardLimitNum, setEditCardLimitNum] = useState<number>(5000);
  const [editCardLimit, setEditCardLimit] = useState('');
  const [editCardCutoff, setEditCardCutoff] = useState('');
  const [editCardDue, setEditCardDue] = useState('');
  const [editCardBenefit, setEditCardBenefit] = useState<CreditCard['beneficio']>('Cashback');
  const [editCardError, setEditCardError] = useState<string | null>(null);

  const startEditCard = (card: CreditCard) => {
    setEditingCardId(card.id);
    setEditCardName(card.nome);
    const limitVal = Number(card.limiteTotal ?? 5000) || 0;
    setEditCardLimitNum(limitVal);
    setEditCardLimit(String(limitVal));
    setEditCardCutoff(String(card.diaCorte));
    setEditCardDue(String(card.diaVencimento));
    setEditCardBenefit(card.beneficio);
    setEditCardError(null);
  };

  const handleSaveCard = (card: CreditCard) => {
    const nome = editCardName.trim();
    const limiteTotal = parseDecimalBR(editCardLimit);
    const diaCorte = parseInt(editCardCutoff, 10);
    const diaVencimento = parseInt(editCardDue, 10);

    if (!nome) {
      setEditCardError(
        'Não foi possível salvar o cartão. O nome do cartão está em branco. Informe um identificador (ex: Nubank Ultravioleta) e tente novamente.'
      );
      return;
    }
    if (!Number.isFinite(limiteTotal) || limiteTotal <= 0 || limiteTotal > MAX_SAFE_MONEY) {
      setEditCardError(
        'Não foi possível salvar o cartão. O limite total deve ser um valor positivo dentro do limite permitido.'
      );
      return;
    }
    if (!Number.isFinite(diaCorte) || diaCorte < 1 || diaCorte > 31) {
      setEditCardError(
        'Não foi possível salvar o cartão. O dia de corte informado está fora do intervalo permitido. Digite um dia entre 1 e 31.'
      );
      return;
    }
    if (!Number.isFinite(diaVencimento) || diaVencimento < 1 || diaVencimento > 31) {
      setEditCardError(
        'Não foi possível salvar o cartão. O dia de vencimento informado está fora do intervalo permitido. Digite um dia entre 1 e 31.'
      );
      return;
    }

    onUpdateCard?.({
      ...card,
      nome,
      limiteTotal,
      diaCorte,
      diaVencimento,
      beneficio: editCardBenefit,
    });
    setEditingCardId(null);
    setEditCardError(null);
  };

  const simResult = simulateCashVsInstallments(simValor, simDesconto, simParcelas, simTaxaCdi);
  const hoje = new Date();
  const faturasPorCartao = state.cartoes.map((card) => {
    const invoice = summarizeCardInvoice(state.despesasPorMes, card, hoje);
    const informada = card.faturaAtual || 0;
    return {
      invoice,
      // O limite responde ao maior valor entre o informado no app do banco e o lançado aqui
      comprometida: Math.max(informada, invoice.pendingTotal),
      exibida: invoice.openCount > 0 ? invoice.openTotal : informada,
      informada,
    };
  });
  const totalFaturas = fromCents(
    faturasPorCartao.reduce((total, fatura) => total + toCents(fatura.exibida), 0)
  );
  const totalFaturasFechadasAPagar = fromCents(
    faturasPorCartao.reduce((total, fatura) => total + toCents(fatura.invoice.due?.total || 0), 0)
  );
  const totalLimiteDisponivel = fromCents(
    faturasPorCartao.reduce(
      (total, fatura, idx) =>
        total + Math.max(0, toCents(state.cartoes[idx].limiteTotal || 5000) - toCents(fatura.comprometida)),
      0
    )
  );
  const maiorPrazo = state.cartoes.length
    ? Math.max(
        ...state.cartoes.map((card) => calculateCreditCardGraceDays(card.diaCorte, card.diaVencimento).daysToPay)
      )
    : 0;

  return (
    <div className="space-y-6 xl:space-y-8">
      <section aria-label="Cartões de crédito" className="space-y-5">
        <PageHeader
          title="Cartões"
          subtitle="Acompanhe faturas, limites e prazos de pagamento."
          actions={
            <button
              type="button"
              onClick={onOpenNewCard}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="xl:hidden">Adicionar cartão</span>
              <span className="hidden xl:inline">Novo cartão</span>
            </button>
          }
        />

        {state.cartoes.length > 0 && (
          <div
            data-testid="cards-summary"
            className="grid grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
          >
            <div className="px-4 py-4 sm:px-5 border-b border-r xl:border-b-0 border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Faturas abertas</p>
              <p className="mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white privacy-val">
                {fmtBRL(totalFaturas)}
              </p>
            </div>
            <div className="px-4 py-4 sm:px-5 border-b xl:border-b-0 xl:border-r border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Faturas a pagar</p>
              <p
                className={`mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums tracking-tight privacy-val ${
                  totalFaturasFechadasAPagar > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {fmtBRL(totalFaturasFechadasAPagar)}
              </p>
            </div>
            <div className="px-4 py-4 sm:px-5 border-r border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Limite disponível</p>
              <p className="mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 privacy-val">
                {fmtBRL(totalLimiteDisponivel)}
              </p>
            </div>
            <div className="px-4 py-4 sm:px-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Maior prazo</p>
              <p className="mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white">
                {maiorPrazo} <span className="text-sm font-sans font-semibold">dias</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Para compras feitas hoje</p>
            </div>
          </div>
        )}

        {state.cartoes.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <CreditCardIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">Nenhum cartão cadastrado</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Adicione um cartão para acompanhar a fatura, o limite disponível e o prazo de pagamento.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewCard}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Adicionar primeiro cartão</span>
            </button>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${state.cartoes.length > 1 ? 'xl:grid-cols-2' : ''} gap-4`}>
            {state.cartoes.map((card, cardIdx) => {
              const grace = calculateCreditCardGraceDays(card.diaCorte, card.diaVencimento);
              const { invoice, comprometida, exibida, informada } = faturasPorCartao[cardIdx];
              const faturaAPagar = invoice.due;
              const limite = card.limiteTotal || 5000;
              const fatura = comprometida;
              const diferencaEmCentavos = toCents(informada) - toCents(invoice.openTotal);
              const usoPct = limite > 0 ? Math.min(100, Math.round((fatura / limite) * 100)) : 0;

              return (
                <article
                  key={card.id}
                  data-testid="card-item"
                  aria-labelledby={`card-name-${card.id}`}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2
                          id={`card-name-${card.id}`}
                          tabIndex={-1}
                          className="text-base font-bold text-slate-900 dark:text-white"
                        >
                          {card.nome}
                        </h2>
                        <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {card.beneficio === 'SemAnuidade' ? 'Sem anuidade' : card.beneficio}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Fechamento: dia <strong>{card.diaCorte}</strong> · Vencimento: dia <strong>{card.diaVencimento}</strong>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <strong className="text-emerald-700 dark:text-emerald-400">{grace.daysToPay} dias para pagar</strong>{' '}
                        comprando hoje · {grace.statusLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (editingCardId === card.id ? setEditingCardId(null) : startEditCard(card))}
                        aria-label={`Editar cartão ${card.nome}`}
                        title={`Editar cartão ${card.nome}`}
                        className="min-h-[44px] min-w-[44px] xl:w-11 px-3 xl:px-0 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="xl:hidden">Editar cartão</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCard(card.id)}
                        aria-label={`Remover cartão ${card.nome}`}
                        title={`Remover cartão ${card.nome}`}
                        className="min-h-[44px] min-w-[44px] xl:w-11 p-2 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer inline-flex items-center justify-center rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                {editingCardId === card.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveCard(card);
                    }}
                    className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`edit-card-name-${card.id}`}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                        >
                          Nome do Cartão
                        </label>
                        <input
                          id={`edit-card-name-${card.id}`}
                          type="text"
                          value={editCardName}
                          onChange={(e) => {
                            setEditCardName(e.target.value);
                            if (editCardError) setEditCardError(null);
                          }}
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-card-limit-${card.id}`}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                        >
                          Limite Total (R$)
                        </label>
                        <DecimalInput
                          id={`edit-card-limit-${card.id}`}
                          value={editCardLimitNum}
                          onValueChange={setEditCardLimitNum}
                          onTextChange={(raw) => {
                            setEditCardLimit(raw);
                            if (editCardError) setEditCardError(null);
                          }}
                          emptyAsZero
                          privacy
                          title="Informe o limite total, ex.: 8000,00"
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-card-benefit-${card.id}`}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                        >
                          Benefício
                        </label>
                        <select
                          id={`edit-card-benefit-${card.id}`}
                          value={editCardBenefit}
                          onChange={(e) => setEditCardBenefit(e.target.value as CreditCard['beneficio'])}
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="Cashback">Cashback</option>
                          <option value="Milhas">Milhas</option>
                          <option value="SemAnuidade">Sem Anuidade</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-card-cutoff-${card.id}`}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                        >
                          Dia de Corte
                        </label>
                        <input
                          id={`edit-card-cutoff-${card.id}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]{1,2}"
                          title="Dia do mês do corte, entre 1 e 31"
                          value={editCardCutoff}
                          onChange={(e) => {
                            setEditCardCutoff(e.target.value);
                            if (editCardError) setEditCardError(null);
                          }}
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-card-due-${card.id}`}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                        >
                          Dia de Vencimento
                        </label>
                        <input
                          id={`edit-card-due-${card.id}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]{1,2}"
                          title="Dia do mês do vencimento, entre 1 e 31"
                          value={editCardDue}
                          onChange={(e) => {
                            setEditCardDue(e.target.value);
                            if (editCardError) setEditCardError(null);
                          }}
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {editCardError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{editCardError}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCardId(null)}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Cancelar Edição
                      </button>
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Salvar Cartão
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Fatura aberta</p>
                        <p className="mt-1 text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white privacy-val">
                          {fmtBRL(exibida)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {invoice.openCount > 0
                            ? `${invoice.openCount} ${
                                invoice.openCount === 1 ? 'compra lançada' : 'compras lançadas'
                              } · ${descreverPrazo(invoice.closesInDays, 'fecha')}`
                            : descreverPrazo(invoice.closesInDays, 'fecha')}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Limite disponível</p>
                        <p className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 privacy-val">
                          {fmtBRL(Math.max(0, limite - fatura))}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>{usoPct}% do limite usado</span>
                        <span>
                          Limite total: <strong className="font-mono tabular-nums privacy-val">{fmtBRL(limite)}</strong>
                        </span>
                      </div>
                      <div
                        className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden"
                        role="progressbar"
                        aria-label={`Uso do limite de ${card.nome}`}
                        aria-valuenow={usoPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full rounded-full ${
                            usoPct > 70 ? 'bg-rose-500' : usoPct > 40 ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${usoPct}%` }}
                        />
                      </div>
                    </div>
                    {invoice.openCount > 0 ? (
                      <div className="space-y-2" data-testid="card-invoice-items">
                        <ul
                          aria-label={`Compras na fatura aberta de ${card.nome}`}
                          className="max-h-40 space-y-1 overflow-y-auto text-xs"
                        >
                          {invoice.openItems.map(({ competencia, expense }) => (
                            <li
                              key={`${competencia}-${expense.id}`}
                              className="flex items-center justify-between gap-3"
                            >
                              <span
                                className="min-w-0 truncate text-slate-700 dark:text-slate-300"
                                title={expense.descricao}
                              >
                                {expense.descricao}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white privacy-val">
                                {fmtBRL(expense.valor)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {informada > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Valor informado no app do banco:{' '}
                            <strong className="font-mono tabular-nums privacy-val">{fmtBRL(informada)}</strong>
                            {' · '}
                            {diferencaEmCentavos > 0 ? (
                              <span>
                                Sem lançamento:{' '}
                                <strong className="font-mono tabular-nums privacy-val">
                                  {fmtBRL(fromCents(diferencaEmCentavos))}
                                </strong>
                              </span>
                            ) : diferencaEmCentavos < 0 ? (
                              <span>
                                Lançado acima do informado:{' '}
                                <strong className="font-mono tabular-nums privacy-val">
                                  {fmtBRL(fromCents(-diferencaEmCentavos))}
                                </strong>
                              </span>
                            ) : (
                              'Confere com o que foi lançado'
                            )}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-3 space-y-2">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Nenhuma compra lançada neste cartão
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Lance as compras no cartão para a fatura montar sozinha e o limite ficar preciso.
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenCardPurchase(card.id)}
                          className="min-h-[48px] sm:min-h-[44px] px-3 py-2 rounded-lg border border-emerald-700 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Registrar Compra no Cartão</span>
                        </button>
                      </div>
                    )}
                    {faturaAPagar && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3">
                        <p
                          className={`text-xs font-medium ${
                            faturaAPagar.daysUntilDue < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : faturaAPagar.daysUntilDue <= 3
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Fatura a pagar:{' '}
                          <strong className="font-mono tabular-nums privacy-val">
                            {fmtBRL(faturaAPagar.total)}
                          </strong>
                          {' · '}
                          {faturaAPagar.count === 1 ? '1 compra' : `${faturaAPagar.count} compras`}
                          {' · '}
                          {descreverPrazo(faturaAPagar.daysUntilDue, 'vence')} (
                          {formatDayMonthFromIso(faturaAPagar.dueOn)})
                        </p>
                        <button
                          type="button"
                          onClick={() => onRequestPayInvoice(card, faturaAPagar)}
                          aria-label={`Pagar fatura de ${card.nome}`}
                          className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          Pagar Fatura
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestEditCardInvoice(card.id, card.nome, informada)}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center transition-colors"
                  >
                    Atualizar fatura
                  </button>
                </div>
              </article>
            );
          })}
          </div>
        )}
      </section>

      <section
        data-testid="purchase-simulator"
        aria-labelledby="purchase-simulator-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 xl:p-6 space-y-5"
      >
        <div>
          <h2 id="purchase-simulator-heading" className="text-lg font-bold text-slate-900 dark:text-white">
            À vista ou parcelado?
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare o desconto imediato com o rendimento do CDI durante o parcelamento.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="sim-valor" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5">
              Valor da compra (R$)
            </label>
            <DecimalInput
              id="sim-valor"
              value={simValor}
              onValueChange={setSimValor}
              emptyAsZero
              privacy
              title="Informe o valor da compra, ex.: 2000,00"
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sim-desconto" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5">
              Desconto à vista (%)
            </label>
            <DecimalInput
              id="sim-desconto"
              value={simDesconto}
              onValueChange={setSimDesconto}
              max={99}
              emptyAsZero
              title="Informe o desconto à vista, ex.: 20"
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="sim-parcelas" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5">
              Quantidade de parcelas
            </label>
            <select
              id="sim-parcelas"
              value={simParcelas}
              onChange={(e) => setSimParcelas(parseInt(e.target.value, 10) || 10)}
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {[2, 3, 4, 5, 6, 8, 10, 12, 18].map((n) => (
                <option key={n} value={n}>
                  {n}x sem juros
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sim-taxa-cdi" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5">
              Rendimento líquido do CDI (% ao mês)
            </label>
            <DecimalInput
              id="sim-taxa-cdi"
              value={simTaxaCdi}
              onValueChange={(val) => {
                setSimTaxaCdi(val);
                setSimTaxaCustom(Math.abs(val - defaultMonthlyNetRate) >= 0.005);
              }}
              max={100}
              emptyAsZero
              title="Informe o rendimento líquido do CDI, ex.: 0,95"
              className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            {simTaxaCustom && Math.abs(simTaxaCdi - defaultMonthlyNetRate) >= 0.005 && (
              <button
                type="button"
                onClick={() => {
                  setSimTaxaCdi(defaultMonthlyNetRate);
                  setSimTaxaCustom(false);
                }}
                className="mt-1.5 min-h-[44px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Usar CDI atual (
                {defaultMonthlyNetRate.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                %)
              </button>
            )}
          </div>
        </div>

        <div
          data-testid="purchase-simulation-result"
          className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Resultado da simulação</span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                {simResult.verdict === 'PARCELAR' ? (
                  <>
                    Parcelar em {simParcelas}x de{' '}
                    <span className="font-mono tabular-nums privacy-val">{fmtBRL(simResult.installmentValue)}</span> e
                    investir no CDI oferece a maior vantagem.
                  </>
                ) : simResult.verdict === 'A_VISTA' ? (
                  <>
                    Pagar à vista por{' '}
                    <span className="font-mono tabular-nums privacy-val">{fmtBRL(simResult.cashPrice)}</span> oferece a
                    maior vantagem.
                  </>
                ) : (
                  'As duas opções oferecem o mesmo resultado.'
                )}
              </h3>
            </div>
            <div className="sm:text-right">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Vantagem estimada</span>
              <strong className="block mt-1 font-mono tabular-nums text-base text-emerald-700 dark:text-emerald-400 privacy-val">
                {fmtBRL(Math.max(0, Math.abs(simResult.netAdvantageForInstallments)))}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-4 border-t border-slate-200/70 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <div>
              <span className="block">Preço à vista ({simDesconto}%)</span>
              <strong className="block mt-1 font-mono tabular-nums privacy-val">{fmtBRL(simResult.cashPrice)}</strong>
            </div>
            <div>
              <span className="block">Desconto imediato</span>
              <strong className="block mt-1 font-mono tabular-nums privacy-val">
                {fmtBRL(simResult.immediateDiscountValue)}
              </strong>
            </div>
            <div>
              <span className="block">Rendimento no CDI</span>
              <strong className="block mt-1 font-mono tabular-nums privacy-val">
                {fmtBRL(Math.max(0, simResult.totalInterestEarned))}
              </strong>
            </div>
            <div>
              <span className="block">Desconto de equilíbrio</span>
              <strong className="block mt-1 font-mono tabular-nums">{simResult.breakEvenDiscountPct}%</strong>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
