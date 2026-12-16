import React, { useState } from 'react';
import { AppState, fmtBRL, formatMonthYear, getLocalDateKey } from '../utils/storage';
import { MonthlyComparisonCard } from './MonthlyComparisonCard';
import { DecimalInput } from './ui/DecimalInput';
import { PageHeader } from './ui/PageHeader';
import {
  addMoney,
  annualToMonthlyRate,
  calculateBudget503020,
  calculateCategoryBreakdown,
  calculateCreditCardGraceDays,
  calculateFireProjection,
  calculateGoalMonthsCompound,
  calculateMonthPaceProjection,
  calculateSafeDailyAllowance,
  classifyExpenseDueStatus,
  evaluatePocketPurchase,
  ExpenseItem,
  type MonthPaceStatus,
  parseQuickExpenseCommand,
  subMoney,
  summarizeCardInvoice,
  sumMoney,
  sumMonthlyExtraIncome,
} from '../utils/financeMath';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  History,
  Landmark,
  PieChart,
  PiggyBank,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';

interface OverviewTabProps {
  state: AppState;
  privacyMode?: boolean;
  daysUntilNextPayday: number;
  nextPaydayFormatted: string;
  onNavigate: (tab: string) => void;
  onOpenPaydayModal: () => void;
  onOpenAporteModal: (caixinhaId: string) => void;
  onLoadDemoData?: () => void;
  onQuickPocketExpense?: (payload: {
    descricao: string;
    valor: number;
    categoria: ExpenseItem['categoria'];
    paga: boolean;
    bankId?: string | null;
  }) => void;
  onPayExpenseFromOverview?: (expenseId: string) => void;
  onSelectCategoryFromOverview?: (categoria: ExpenseItem['categoria']) => void;
  onOpenNewExpenseWithAmount?: (amount: number) => void;
}

const DONUT_PALETTE = [
  '#059669', // emerald-600
  '#0284c7', // sky-600
  '#d97706', // amber-600
  '#7c3aed', // violet-600
  '#e11d48', // rose-600
  '#0d9488', // teal-600
  '#4f46e5', // indigo-600
  '#ea580c', // orange-600
  '#65a30d', // lime-600
  '#475569', // slate-600
] as const;

const QUICK_POCKET_CHIPS: ReadonlyArray<{
  label: string;
  descricao: string;
  valor: number;
  categoria: ExpenseItem['categoria'];
}> = [
  { label: 'Café R$ 15', descricao: 'Café', valor: 15, categoria: 'Alimentação' },
  { label: 'Almoço R$ 35', descricao: 'Almoço', valor: 35, categoria: 'Alimentação' },
  { label: 'Transporte R$ 25', descricao: 'Transporte', valor: 25, categoria: 'Transporte' },
  { label: 'Mercado R$ 100', descricao: 'Mercado', valor: 100, categoria: 'Alimentação' },
];

const PACE_STATUS_LABEL: Record<MonthPaceStatus, string> = {
  sem_dados: 'Aguardando dados',
  dentro_do_orcamento: 'Dentro do orçamento',
  atencao: 'Atenção ao ritmo',
  acima_do_orcamento: 'Acima do orçamento',
};

function formatLedgerShortDate(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return iso;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  state,
  privacyMode = false,
  daysUntilNextPayday,
  nextPaydayFormatted,
  onNavigate,
  onOpenPaydayModal,
  onOpenAporteModal,
  onLoadDemoData,
  onQuickPocketExpense,
  onPayExpenseFromOverview,
  onSelectCategoryFromOverview,
  onOpenNewExpenseWithAmount,
}) => {
  const [quickExpenseText, setQuickExpenseText] = useState('');
  const [quickExpenseFeedback, setQuickExpenseFeedback] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);
  const [pocketBuyAmount, setPocketBuyAmount] = useState(0);

  const comp = state.competenciaAtual;
  const despesasMes = state.despesasPorMes[comp] || [];
  const totalBancos = sumMoney(state.bancos.map((b) => b.saldo || 0));
  const totalCaixinhas = sumMoney(state.caixinhas.map((c) => c.saldo || 0));
  const totalAportesPlanejados = sumMoney(state.caixinhas.map((c) => c.aporteMensal || 0));
  const contasPendentes = sumMoney(despesasMes.filter((d) => !d.paga).map((d) => d.valor || 0));
  const totalFaturasCartao = sumMoney(
    state.cartoes.map((c) =>
      Math.max(c.faturaAtual || 0, summarizeCardInvoice(state.despesasPorMes, c).openTotal)
    )
  );
  const totalDividas = sumMoney((state.dividas || []).map((d) => d.saldoDevedor || 0));
  const despesasMesTotal = sumMoney(despesasMes.map((d) => d.valor || 0));
  const salarioLiquido = state.salario.liquido || 0;
  const extraRecebidaMes = sumMonthlyExtraIncome(state.receitasPorMes?.[comp], true);
  const rendaTotalMes = addMoney(salarioLiquido, extraRecebidaMes);

  // Conciliação Real (Aritmética Inteira em Centavos)
  const saldoLivre = subMoney(totalBancos, contasPendentes);
  const patrimonioLiquido = subMoney(
    subMoney(addMoney(totalBancos, totalCaixinhas), contasPendentes),
    totalDividas
  );

  // Orçamento 50/30/20 Real
  const budget503020 = calculateBudget503020(rendaTotalMes, despesasMes, totalAportesPlanejados);

  // Cobertura de Segurança (Runway) baseada em Despesas Essenciais (ou total se essencial for 0)
  const saldoEmergencia = sumMoney(
    state.caixinhas.filter((c) => c.tipo === 'emergencia').map((c) => c.saldo || 0)
  );
  const baseCustoMensal =
    budget503020.essentialsTotal > 0 ? budget503020.essentialsTotal : despesasMesTotal;
  const mesesCobertura =
    baseCustoMensal > 0 ? (saldoEmergencia / baseCustoMensal).toFixed(1) : '0.0';
  const pctCoberturaProg = Math.max(
    0,
    Math.min(100, Math.round((parseFloat(mesesCobertura) / 6) * 100))
  );

  // Diária Segura até o próximo salário (motor de centavos)
  const sobraPrevistaMes = Math.max(
    0,
    subMoney(subMoney(rendaTotalMes, despesasMesTotal), totalAportesPlanejados)
  );
  const diariaSegura = calculateSafeDailyAllowance({
    salarioLiquido: rendaTotalMes,
    sobraPrevistaMes,
    saldoLivre,
    daysRemaining: daysUntilNextPayday,
  });

  // Projeção de fim de mês: compromissos pendentes + ritmo dos gastos pagos até hoje
  const hojeISO = getLocalDateKey();
  const gastosPagosAteHoje = despesasMes.filter((despesa) => {
    if (!despesa.paga) return false;
    if (!despesa.dataPagamento) return true;
    const pagamentoDia = String(despesa.dataPagamento).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(pagamentoDia) ? pagamentoDia <= hojeISO : true;
  });
  const orcamentoMensalGastos = Math.max(
    0,
    subMoney(rendaTotalMes, totalAportesPlanejados)
  );
  const paceProjection = calculateMonthPaceProjection({
    competencia: comp,
    spentToDate: sumMoney(gastosPagosAteHoje.map((despesa) => despesa.valor || 0)),
    pendingTotal: contasPendentes,
    totalBanks: totalBancos,
    monthlyBudget: orcamentoMensalGastos,
    today: new Date(),
  });

  // Distribuição Empilhada (com guarda para estado zerado e clamp [0, 100])
  const clampPct = (v: number) => Math.max(0, Math.min(100, v));
  const totalAtivosBrutos = addMoney(totalBancos, totalCaixinhas);
  const isZeroState =
    state.bancos.length === 0 &&
    state.caixinhas.length === 0 &&
    state.cartoes.length === 0 &&
    despesasMes.length === 0 &&
    rendaTotalMes <= 0;
  const livreBarPct =
    isZeroState || totalAtivosBrutos <= 0
      ? 0
      : clampPct(Math.round((Math.max(0, saldoLivre) / totalAtivosBrutos) * 100));
  const caixinhasBarPct =
    isZeroState || totalAtivosBrutos <= 0
      ? 0
      : clampPct(Math.round((Math.max(0, totalCaixinhas) / totalAtivosBrutos) * 100));
  const pendentesBarPct = isZeroState
    ? 0
    : totalAtivosBrutos <= 0
    ? contasPendentes > 0
      ? 100
      : 0
    : clampPct(100 - livreBarPct - caixinhasBarPct);

  // Taxa mensal líquida do CDI para projeção das caixinhas
  const cdiAnual = state.configuracoes.taxaCdiAnual ?? 10.75;
  const monthlyNetCdiRate = annualToMonthlyRate(cdiAnual) * 0.825; // líquido de 17.5% IR médio

  const nomesMeses = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];

  // Melhor Cartão Hoje (com cálculo real de prazo)
  let melhorCartao = state.cartoes[0] || null;
  let melhorPrazo = 0;
  let melhorStatus = 'Prazo Médio';
  for (const card of state.cartoes) {
    const info = calculateCreditCardGraceDays(card.diaCorte, card.diaVencimento);
    if (info.daysToPay > melhorPrazo) {
      melhorPrazo = info.daysToPay;
      melhorCartao = card;
      melhorStatus = info.statusLabel;
    }
  }

  // Bússola FIRE Unificada (soma todas as caixinhas de aposentadoria)
  const caixinhasFire = state.caixinhas.filter((c) => c.tipo === 'aposentadoria');
  const fireProjection = calculateFireProjection(
    sumMoney(caixinhasFire.map((c) => c.saldo || 0)),
    sumMoney(caixinhasFire.map((c) => c.aporteMensal || 0)),
    baseCustoMensal,
    state.configuracoes.swrAnualPct ?? 4.0,
    state.configuracoes.jurosReaisAnualPct ?? 5.0
  );

  // Dicas Determinísticas
  const saldoSemRendimento = sumMoney(
    state.bancos.filter((b) => !b.rendeJuros).map((b) => b.saldo || 0)
  );

  // Onboarding Checklist de 3 Passos (Primeiro Acesso)
  const stepSalaryDone = salarioLiquido > 0;
  const stepBanksDone = state.bancos.length > 0;
  const stepExpensesDone =
    despesasMes.length > 0 || (state.despesasFixasMolde || []).length > 0;
  const onboardingSteps = [
    {
      id: 'salary',
      title: '1. Configurar Salário CLT/Renda',
      description:
        'Informe seus proventos e descontos para apurar sua renda líquida e destravar a Diária Segura.',
      done: stepSalaryDone,
      ctaLabel: stepSalaryDone ? 'Revisar Contracheque' : 'Configurar Salário',
      targetTab: 'contracheque',
      Icon: Wallet,
    },
    {
      id: 'banks',
      title: '2. Cadastrar Conta Bancária',
      description:
        'Adicione suas contas correntes, digitais ou corretoras para medir seu Saldo Livre Real e o CDI.',
      done: stepBanksDone,
      ctaLabel: stepBanksDone ? 'Revisar Contas' : 'Cadastrar Conta',
      targetTab: 'bancos',
      Icon: Landmark,
    },
    {
      id: 'expenses',
      title: '3. Registrar Contas Fixas do Mês',
      description:
        'Cadastre aluguel, energia e despesas recorrentes para carimbar compromissos antes de gastar.',
      done: stepExpensesDone,
      ctaLabel: stepExpensesDone ? 'Revisar Despesas' : 'Registrar Contas',
      targetTab: 'despesas',
      Icon: Receipt,
    },
  ] as const;
  const completedStepsCount = onboardingSteps.filter((s) => s.done).length;
  const showOnboardingChecklist = completedStepsCount < 3;

  // Radar de Vencimentos Críticos na Competência Ativa
  const despesasVencidas = despesasMes.filter(
    (d) => classifyExpenseDueStatus(d, comp) === 'vencida'
  );
  const despesasVenceBreve = despesasMes.filter(
    (d) => classifyExpenseDueStatus(d, comp) === 'vence_breve'
  );
  const totalVencidas = sumMoney(despesasVencidas.map((d) => d.valor || 0));
  const totalVenceBreve = sumMoney(despesasVenceBreve.map((d) => d.valor || 0));
  const hasCriticalDueExpenses =
    despesasVencidas.length > 0 || despesasVenceBreve.length > 0;
  const hasOverdueExpenses = despesasVencidas.length > 0;
  const despesasPendentes = despesasMes.filter((d) => !d.paga);
  const proximosPagamentos = [...despesasPendentes].sort(
    (a, b) => a.diaVencimento - b.diaVencimento
  );
  const hasPendingExpenses = despesasPendentes.length > 0;
  const upcomingPreviewItems = hasCriticalDueExpenses
    ? [...despesasVencidas, ...despesasVenceBreve].slice(0, 3)
    : proximosPagamentos.slice(0, 3);

  // Gráfico Donut SVG Nativo de Gastos por Categoria
  const categoryBreakdown = calculateCategoryBreakdown(despesasMes);
  const totalCategorizado = sumMoney(categoryBreakdown.map((c) => c.valor));
  const donutRadius = 78;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeFraction = 0;
  const donutSegments = categoryBreakdown.map((item, idx) => {
    const fraction = totalCategorizado > 0 ? item.valor / totalCategorizado : 0;
    const rawLength = fraction * donutCircumference;
    const gap = categoryBreakdown.length > 1 && rawLength > 4 ? 2.5 : 0;
    const dashLength = Math.max(0, rawLength - gap);
    const dashOffset = -cumulativeFraction * donutCircumference;
    cumulativeFraction += fraction;
    return {
      ...item,
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      dashLength,
      dashOffset,
    };
  });

  const donutAriaSummary =
    categoryBreakdown.length > 0
      ? `Gráfico de rosca da distribuição de despesas em ${formatMonthYear(comp)} com ${
          categoryBreakdown.length
        } categorias. Maior participação: ${categoryBreakdown[0].categoria} (${categoryBreakdown[0].percentual
          .toFixed(1)
          .replace('.', ',')}%).`
      : `Sem despesas registradas em ${formatMonthYear(comp)}.`;

  // Assistente de Bolso (1-Toque + Posso Comprar + Últimas Movimentações)
  const defaultPocketBank = state.bancos[0] || null;
  const jornadaHoras = Math.max(
    40,
    Math.min(360, Number(state.configuracoes.jornadaHorasMensais) || 220)
  );
  const valorHoraLiquido = rendaTotalMes > 0 ? rendaTotalMes / jornadaHoras : 0;
  const purchaseVerdict = evaluatePocketPurchase({
    amount: pocketBuyAmount,
    saldoLivre,
    diariaSegura,
    valorHoraLiquido,
    bestCardName: melhorCartao?.nome,
    bestCardGraceDays: melhorCartao ? melhorPrazo : undefined,
  });
  const ultimasMovimentacoes = (state.movimentacoes || []).slice(0, 5);

  const triggerPocketExpense = (payload: {
    descricao: string;
    valor: number;
    categoria: ExpenseItem['categoria'];
  }) => {
    const paga = Boolean(defaultPocketBank);
    onQuickPocketExpense?.({
      descricao: payload.descricao,
      valor: payload.valor,
      categoria: payload.categoria,
      paga,
      bankId: defaultPocketBank ? defaultPocketBank.id : null,
    });
    setQuickExpenseFeedback({
      type: 'ok',
      message: paga && defaultPocketBank
        ? `Gasto "${payload.descricao}" (${fmtBRL(payload.valor)}) registrado e debitado de ${defaultPocketBank.nome}.`
        : `Gasto "${payload.descricao}" (${fmtBRL(payload.valor)}) salvo como pendente na aba Despesas.`,
    });
  };

  const handleQuickPocketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickExpenseCommand(quickExpenseText);
    if (!parsed) {
      setQuickExpenseFeedback({
        type: 'error',
        message:
          'Não foi possível interpretar o gasto informado. Faltou identificar uma descrição e um valor numérico válido. Digite no formato "café 18,50 pix" e tente novamente.',
      });
      return;
    }
    triggerPocketExpense({
      descricao: parsed.descricao,
      valor: parsed.valor,
      categoria: parsed.categoria,
    });
    setQuickExpenseText('');
  };

  const upcomingPaymentsCard = hasPendingExpenses ? (
        <section
          aria-labelledby="critical-due-radar-heading"
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
            hasOverdueExpenses
              ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
              : despesasVenceBreve.length > 0
              ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                hasOverdueExpenses
                  ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                  : despesasVenceBreve.length > 0
                  ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {hasOverdueExpenses ? (
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              ) : despesasVenceBreve.length > 0 ? (
                <Clock className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Calendar className="w-5 h-5" aria-hidden="true" />
              )}
            </div>

            <div className="space-y-1">
              <h2
                id="critical-due-radar-heading"
                className={`text-sm font-bold ${
                  hasOverdueExpenses
                    ? 'text-rose-900 dark:text-rose-200'
                    : despesasVenceBreve.length > 0
                    ? 'text-amber-900 dark:text-amber-200'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {hasOverdueExpenses
                  ? 'Atenção: contas vencidas aguardando pagamento'
                  : despesasVenceBreve.length > 0
                  ? 'Contas vencendo nos próximos 3 dias'
                  : 'Próximos pagamentos'}
              </h2>
              <p
                className={`text-xs leading-relaxed ${
                  hasOverdueExpenses
                    ? 'text-rose-800 dark:text-rose-200/90'
                    : despesasVenceBreve.length > 0
                    ? 'text-amber-800 dark:text-amber-200/90'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {hasOverdueExpenses && (
                  <span>
                    <strong>
                      {despesasVencidas.length}{' '}
                      {despesasVencidas.length === 1 ? 'conta vencida' : 'contas vencidas'}
                    </strong>{' '}
                    somando{' '}
                    <strong className="font-mono tabular-nums privacy-val">
                      {fmtBRL(totalVencidas)}
                    </strong>
                    {despesasVenceBreve.length > 0 ? ' · ' : '. '}
                  </span>
                )}
                {despesasVenceBreve.length > 0 && (
                  <span>
                    <strong>
                      {despesasVenceBreve.length}{' '}
                      {despesasVenceBreve.length === 1
                        ? 'conta vence em breve'
                        : 'contas vencem em breve'}
                    </strong>{' '}
                    somando{' '}
                    <strong className="font-mono tabular-nums privacy-val">
                      {fmtBRL(totalVenceBreve)}
                    </strong>
                    .{' '}
                  </span>
                )}
                {!hasCriticalDueExpenses && (
                  <span>
                    <strong>
                      {despesasPendentes.length}{' '}
                      {despesasPendentes.length === 1 ? 'conta a pagar' : 'contas a pagar'}
                    </strong>{' '}
                    neste mês, somando{' '}
                    <strong className="font-mono tabular-nums privacy-val">
                      {fmtBRL(contasPendentes)}
                    </strong>
                    . Os próximos vencimentos aparecem aqui.{' '}
                  </span>
                )}
                {hasOverdueExpenses
                  ? 'Quite ou atualize o status para evitar juros e multas desnecessárias.'
                  : despesasVenceBreve.length > 0
                  ? 'Programe o pagamento para não perder o prazo.'
                  : 'Acompanhe os vencimentos e mantenha o caixa reservado.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {upcomingPreviewItems.map((item) => {
                  const status = classifyExpenseDueStatus(item, comp);
                  const statusLabel =
                    status === 'vencida'
                      ? 'Vencida'
                      : status === 'vence_breve'
                      ? 'Vence em breve'
                      : `Dia ${item.diaVencimento}`;
                  const badgeTone =
                    status === 'vencida'
                      ? 'bg-rose-100/80 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                      : status === 'vence_breve'
                      ? 'bg-amber-100/80 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';
                  return onPayExpenseFromOverview ? (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onPayExpenseFromOverview(item.id)}
                      aria-label={
                        privacyMode
                          ? `Pagar ${item.descricao} (valor oculto)`
                          : `Pagar ${item.descricao} (${fmtBRL(item.valor)})`
                      }
                      className={`inline-flex min-h-[48px] sm:min-h-[44px] items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors hover:opacity-90 cursor-pointer ${badgeTone}`}
                    >
                      <span>
                        {item.descricao} · {statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums privacy-val font-semibold">
                        {fmtBRL(item.valor)}
                      </span>
                      <span className="ml-1 rounded-md bg-white/80 dark:bg-slate-900/60 px-2 py-0.5 text-[11px] font-bold">
                        Pagar
                      </span>
                    </button>
                  ) : (
                    <span
                      key={item.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${badgeTone}`}
                    >
                      <span>
                        {item.descricao} · {statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums privacy-val">
                        {fmtBRL(item.valor)}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('despesas')}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 ${
              hasOverdueExpenses
                ? 'bg-rose-700 hover:bg-rose-800 text-white'
                : despesasVenceBreve.length > 0
                ? 'bg-amber-900 hover:bg-amber-800 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            <span>Revisar Contas na Aba Despesas</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </section>
  ) : null;

  return (
    <div className="space-y-6 xl:grid xl:grid-cols-12 xl:gap-6 xl:space-y-0 xl:[&>*]:col-span-12">
      {/* Cabeçalho Semântico do Hoje */}
      <PageHeader
        className="xl:[order:-3]"
        title="Hoje"
        subtitle={`Saldo disponível, compromissos e objetivos reunidos em ${formatMonthYear(comp)}.`}
      />

      {/* BLOCO PRINCIPAL: DISPONÍVEL APÓS CONTAS PENDENTES */}
      <section
        aria-labelledby="available-balance-heading"
        data-testid="desktop-balance-hero"
        className={`flex flex-col justify-center rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-800/60 dark:bg-emerald-950/25 sm:p-6 xl:p-7 ${
          !showOnboardingChecklist ? 'xl:col-span-7! xl:[order:-2]' : ''
        }`}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2
                id="available-balance-heading"
                className="text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Disponível após contas pendentes
              </h2>
              <span
                className={`rounded-md px-2 py-1 text-xs font-semibold ${
                  isZeroState
                    ? 'text-slate-600 dark:text-slate-300'
                    : saldoLivre < 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : saldoLivre < 300
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {isZeroState
                  ? 'Aguardando dados'
                  : saldoLivre < 0
                  ? 'Caixa Negativo'
                  : saldoLivre < 300
                  ? 'Caixa Apertado'
                  : 'Caixa Saudável'}
              </span>
            </div>
            <div
              id="kpiSaldoLivre"
              className={`mt-2 font-mono tabular-nums text-4xl font-extrabold tracking-tight privacy-val sm:text-5xl ${
                isZeroState
                  ? 'text-slate-900 dark:text-white'
                  : saldoLivre < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fmtBRL(saldoLivre)}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Total em bancos menos contas pendentes deste mês.
            </p>
          </div>
          {saldoLivre < 0 && (
            <button
              type="button"
              onClick={() => onNavigate('caixinhas')}
              className="inline-flex min-h-[48px] w-full shrink-0 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 dark:text-rose-300 dark:hover:bg-rose-950/30 sm:w-auto"
            >
              Resgatar da Reserva
            </button>
          )}
        </div>
      </section>

      {/* ONBOARDING CHECKLIST INTERATIVO DE 3 PASSOS (PRIMEIRO ACESSO) */}
      {showOnboardingChecklist && (
        <section
          aria-labelledby="onboarding-checklist-heading"
          className="bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Configuração Inicial Guiada ({completedStepsCount} de 3 etapas concluídas)
                </span>
              </div>
              <h2
                id="onboarding-checklist-heading"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Resumo do seu dinheiro
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                Preencha os pilares abaixo para calcular com precisão sua Diária Segura, o Saldo Livre Real e o orçamento 50/30/20 — 100% salvo localmente no seu dispositivo.
              </p>
            </div>

            {onLoadDemoData && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-emerald-700/40 dark:border-emerald-600/60 bg-white dark:bg-slate-900 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Explorar com Dados de Demonstração</span>
              </button>
            )}
          </div>

          <div
            className="w-full h-1.5 bg-emerald-200/60 dark:bg-emerald-950 rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Progresso da configuração inicial"
            aria-valuenow={Math.round((completedStepsCount / 3) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-400 rounded-full transition-all duration-300"
              style={{ width: `${Math.round((completedStepsCount / 3) * 100)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {onboardingSteps.map((step) => {
              const StepIcon = step.Icon;
              return (
                <div
                  key={step.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    step.done
                      ? 'bg-white/90 dark:bg-slate-900/80 border-emerald-300 dark:border-emerald-800/80'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <StepIcon
                          className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{step.done ? 'Concluído' : 'Pendente'}</span>
                      </span>
                      {step.done ? (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="w-4 h-4 text-slate-400 dark:text-slate-600 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(step.targetTab)}
                    className={`min-h-[44px] w-full px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      step.done
                        ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    <span>{step.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {hasCriticalDueExpenses && upcomingPaymentsCard}

      {/* CONTEXTO DE RITMO: DIÁRIA SEGURA ATÉ O PRÓXIMO SALÁRIO */}
      <section
        aria-labelledby="safe-daily-heading"
        data-testid="desktop-daily-support"
        className={`rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white ${
          !showOnboardingChecklist ? 'xl:col-span-5! xl:[order:-1]' : ''
        }`}
      >
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center xl:h-full xl:flex-col xl:items-start">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <h2 id="safe-daily-heading">Diária segura até o próximo salário</h2>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                {isZeroState
                  ? 'Aguardando configuração'
                  : diariaSegura <= 0
                  ? 'Margem esgotada'
                  : diariaSegura < 25
                  ? 'Ritmo apertado'
                  : 'Ritmo sob controle'}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span
                id="displayDiariaSegura"
                className="privacy-val font-mono text-3xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white sm:text-4xl"
              >
                {fmtBRL(diariaSegura)}
              </span>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                livres para gastar por dia
              </span>
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {isZeroState ? (
                'Cadastre sua renda, uma conta e as despesas do mês para calcular um valor diário seguro com base no seu caixa real.'
              ) : (
                <>
                  Restam <strong className="tabular-nums">{daysUntilNextPayday} dias</strong> até o
                  próximo pagamento previsto (<strong>{nextPaydayFormatted}</strong>). O cálculo usa a
                  menor margem entre a sobra mensal prevista (
                  <span className="font-mono tabular-nums privacy-val">{fmtBRL(sobraPrevistaMes)}</span>
                  ) e o saldo livre (
                  <span className="font-mono tabular-nums privacy-val">
                    {fmtBRL(Math.max(0, saldoLivre))}
                  </span>
                  ).
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 xl:mt-auto">
            <button
              type="button"
              onClick={onOpenPaydayModal}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ajustar Data do Salário</span>
            </button>
          </div>
        </div>
      </section>

      {/* PROJEÇÃO DE FIM DE MÊS: RITMO ATUAL + COMPROMISSOS PENDENTES */}
      <section
        aria-labelledby="month-pace-heading"
        className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="month-pace-heading"
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  Projeção para {paceProjection.periodEndLabel}
                </h2>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    paceProjection.status === 'acima_do_orcamento'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                      : paceProjection.status === 'atencao'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      : paceProjection.status === 'dentro_do_orcamento'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                  }`}
                >
                  {PACE_STATUS_LABEL[paceProjection.status]}
                </span>
              </div>
              {paceProjection.status === 'sem_dados' ? (
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Registre gastos ou contas para projetar o saldo estimado do fim do mês.
                </p>
              ) : (
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  No ritmo atual, o saldo estimado no fim do mês é{' '}
                  <strong
                    className={`font-mono tabular-nums privacy-val ${
                      paceProjection.projectedEndBalance < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {fmtBRL(paceProjection.projectedEndBalance)}
                  </strong>
                  . Gasto projetado de{' '}
                  <span className="font-mono tabular-nums privacy-val">
                    {fmtBRL(paceProjection.projectedMonthTotal)}
                  </span>
                  {paceProjection.monthlyBudget > 0 && (
                    <>
                      {' · '}
                      <span className="tabular-nums">
                        {paceProjection.budgetUsagePct.toFixed(1).replace('.', ',')}%
                      </span>{' '}
                      do orçamento de{' '}
                      <span className="font-mono tabular-nums privacy-val">
                        {fmtBRL(paceProjection.monthlyBudget)}
                      </span>
                    </>
                  )}
                  . Estimativa a partir do saldo bancário atual menos contas pendentes e gasto variável projetado pelo ritmo diário; não inclui novas receitas.
                </p>
              )}
            </div>
          </div>
          {paceProjection.monthlyBudget > 0 && paceProjection.status !== 'sem_dados' && (
            <div className="flex items-center gap-3 lg:w-72 lg:shrink-0">
              <div
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                role="progressbar"
                aria-label="Uso do orçamento mensal na projeção"
                aria-valuenow={Math.round(clampPct(paceProjection.budgetUsagePct))}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                    paceProjection.status === 'acima_do_orcamento'
                      ? 'bg-rose-600 dark:bg-rose-400'
                      : paceProjection.status === 'atencao'
                      ? 'bg-amber-500 dark:bg-amber-400'
                      : 'bg-emerald-600 dark:bg-emerald-400'
                  }`}
                  style={{ width: `${clampPct(paceProjection.budgetUsagePct)}%` }}
                />
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                {paceProjection.budgetUsagePct.toFixed(1).replace('.', ',')}%
              </span>
            </div>
          )}
        </div>
      </section>

      {!hasCriticalDueExpenses && upcomingPaymentsCard}

      {/* INDICADORES FINANCEIROS SECUNDÁRIOS */}
      <section
        aria-label="Indicadores financeiros"
        data-testid="desktop-kpi-strip"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-0 xl:overflow-hidden xl:rounded-2xl xl:border xl:border-slate-200 xl:bg-white xl:dark:border-slate-800 xl:dark:bg-slate-900"
      >
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:rounded-none xl:border-y-0 xl:border-l-0">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold">Patrimônio Líquido</span>
              <span>Ativos - Passivos</span>
            </div>
            <div
              id="kpiPatrimonioLiquido"
              className="mt-2 font-mono tabular-nums text-2xl font-bold tracking-tight text-slate-900 dark:text-white privacy-val"
            >
              {fmtBRL(patrimonioLiquido)}
            </div>
          </div>
          <div className="mt-3 border-t border-slate-100 pt-3 font-mono text-xs tabular-nums text-slate-600 privacy-val dark:border-slate-800 dark:text-slate-400">
            Contas ({fmtBRL(totalBancos)}) + Caixinhas ({fmtBRL(totalCaixinhas)})
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:rounded-none xl:border-y-0 xl:border-l-0">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold">Taxa de Poupança</span>
              <span>Alvo ≥ 20%</span>
            </div>
            <div
              id="kpiSavingsRate"
              className="mt-2 font-mono tabular-nums text-2xl font-bold tracking-tight text-sky-700 dark:text-sky-400"
            >
              {budget503020.investmentsPct}%
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              role="progressbar"
              aria-label="Taxa de Poupança"
              aria-valuenow={clampPct(Math.round(budget503020.investmentsPct))}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-400"
                style={{ width: `${clampPct(budget503020.investmentsPct)}%` }}
              />
            </div>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-600 privacy-val dark:text-slate-400">
            {fmtBRL(totalAportesPlanejados)} de {fmtBRL(rendaTotalMes)} líquidos
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:rounded-none xl:border-0">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold">Autonomia da Reserva</span>
              <span>Alvo: 6 meses</span>
            </div>
            <div
              id="kpiMesesCobertura"
              className="mt-2 font-mono tabular-nums text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {mesesCobertura} meses
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              role="progressbar"
              aria-label="Autonomia da Reserva de Emergência"
              aria-valuenow={pctCoberturaProg}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                style={{ width: `${pctCoberturaProg}%` }}
              />
            </div>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-600 privacy-val dark:text-slate-400">
            Reserva ({fmtBRL(saldoEmergencia)}) ÷ Custo ({fmtBRL(baseCustoMensal)})
          </div>
        </div>
      </section>

      <MonthlyComparisonCard
        state={state}
        privacyMode={privacyMode}
        onNavigate={onNavigate}
      />

      {/* ZONA 1.5: ASSISTENTE DE BOLSO (BOLSO RÁPIDO 1-TOQUE & POSSO COMPRAR ISSO HOJE?) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 xl:col-span-7!">
        {/* Widget 1: Bolso Rápido (1-Toque) */}
        <section
          aria-labelledby="pocket-quick-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 xl:p-4 flex flex-col justify-between space-y-4 xl:space-y-3"
        >
          <div className="space-y-3 xl:space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Assistente de bolso</span>
                </div>
                <h2
                  id="pocket-quick-heading"
                  className="text-base font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  Registrar gasto rápido
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {defaultPocketBank
                    ? `O valor sai de ${defaultPocketBank.nome} e atualiza sua diária segura.`
                    : 'Sem conta cadastrada, o gasto fica pendente em Despesas.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleQuickPocketSubmit} className="space-y-2.5">
              <div>
                <label
                  htmlFor="pocket-quick-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Descreva o gasto
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="pocket-quick-input"
                    type="text"
                    value={quickExpenseText}
                    onChange={(e) => {
                      setQuickExpenseText(e.target.value);
                      if (quickExpenseFeedback) setQuickExpenseFeedback(null);
                    }}
                    placeholder="ex.: café 18,50 pix"
                    className="min-w-0 flex-1 min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Registrar gasto</span>
                  </button>
                </div>
              </div>
            </form>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                Sugestões para registrar
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_POCKET_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() =>
                      triggerPocketExpense({
                        descricao: chip.descricao,
                        valor: chip.valor,
                        categoria: chip.categoria,
                      })
                    }
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-700 text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums privacy-val transition-colors cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {quickExpenseFeedback && (
            <div
              role={quickExpenseFeedback.type === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`rounded-lg border px-3 py-2 text-xs font-medium flex items-start gap-2 ${
                quickExpenseFeedback.type === 'error'
                  ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {quickExpenseFeedback.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className={quickExpenseFeedback.type === 'ok' ? 'privacy-val' : undefined}>
                {quickExpenseFeedback.message}
              </span>
            </div>
          )}
        </section>

        {/* Widget 2: Posso Comprar Isso Hoje? */}
        <section
          aria-labelledby="pocket-buy-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 xl:p-4 flex flex-col justify-between space-y-4 xl:space-y-3"
        >
          <div className="space-y-3 xl:space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Simulador de compra</span>
                </div>
                <h2
                  id="pocket-buy-heading"
                  className="text-base font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  Posso comprar isso hoje?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Veja como a compra afeta seu saldo livre e sua diária segura.
                </p>
              </div>

              {pocketBuyAmount > 0 && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 border ${
                    purchaseVerdict.status === 'tranquilo'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : purchaseVerdict.status === 'atencao'
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  }`}
                >
                  {purchaseVerdict.status === 'tranquilo' ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {purchaseVerdict.status === 'tranquilo'
                      ? 'Tranquilo'
                      : purchaseVerdict.status === 'atencao'
                      ? 'Atenção'
                      : 'Risco no Caixa'}
                  </span>
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="pocket-buy-amount"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Valor da compra desejada (R$)
              </label>
              <DecimalInput
                id="pocket-buy-amount"
                value={pocketBuyAmount}
                onValueChange={setPocketBuyAmount}
                emptyAsZero
                privacy
                title="Informe o valor da compra, ex.: 150,00"
                placeholder="Ex: 150,00"
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-2.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Diária Segura
                </span>
                <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white mt-0.5 block">
                  {pocketBuyAmount <= 0
                    ? '0 dias'
                    : Number.isFinite(purchaseVerdict.diasDeDiariaConsumidos)
                    ? `${purchaseVerdict.diasDeDiariaConsumidos.toLocaleString('pt-BR')} dias`
                    : 'Sem margem'}
                </strong>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-2.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Horas de Vida
                </span>
                <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white mt-0.5 block">
                  {valorHoraLiquido > 0
                    ? `${purchaseVerdict.horasDeVida.toLocaleString('pt-BR')}h`
                    : '--'}
                </strong>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-2.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Saldo Livre Após
                </span>
                <strong
                  className={`font-mono tabular-nums text-sm privacy-val mt-0.5 block ${
                    purchaseVerdict.saldoLivreApos < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {fmtBRL(purchaseVerdict.saldoLivreApos)}
                </strong>
              </div>
            </div>
          </div>

          <p
            aria-live="polite"
            className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-lg px-3 py-2.5 xl:py-2 privacy-val"
          >
            {purchaseVerdict.recomendacao}
          </p>

          {pocketBuyAmount > 0 && onOpenNewExpenseWithAmount && (
            <button
              type="button"
              onClick={() => onOpenNewExpenseWithAmount(pocketBuyAmount)}
              aria-label={
                privacyMode
                  ? 'Registrar esta compra (valor oculto)'
                  : `Registrar esta compra (${fmtBRL(pocketBuyAmount)})`
              }
              className="w-full min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Registrar esta compra (
                <span className="font-mono tabular-nums privacy-val">{fmtBRL(pocketBuyAmount)}</span>)
              </span>
            </button>
          )}
        </section>
      </div>

      {/* RESUMO: ÚLTIMAS MOVIMENTAÇÕES DO EXTRATO */}
      {ultimasMovimentacoes.length > 0 && (
        <section
          aria-labelledby="recent-ledger-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 xl:col-span-5!"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 xl:flex-col xl:items-start">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400">
                <History className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Atividade da conta</span>
              </div>
              <h2
                id="recent-ledger-heading"
                className="text-base font-bold text-slate-900 dark:text-white mt-0.5"
              >
                Movimentações recentes
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('bancos')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <span>Abrir extrato</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {ultimasMovimentacoes.map((entry) => {
              const isIn = entry.direcao === 'entrada';
              const isOut = entry.direcao === 'saida';
              return (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isIn
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                          : isOut
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                          : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400'
                      }`}
                    >
                      {isIn ? (
                        <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
                      ) : isOut ? (
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {entry.descricao}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatLedgerShortDate(entry.timestamp)}
                        {entry.contaNome ? ` · ${entry.contaNome}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-bold shrink-0 privacy-val ${
                      isIn
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isOut
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-sky-700 dark:text-sky-400'
                    }`}
                  >
                    {isIn ? '+' : isOut ? '-' : ''}
                    {fmtBRL(entry.valor)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ZONA 2: MATRIZ DE CONCILIAÇÃO REAL (ORIGEM X DESTINO) */}
      <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 ${
        ultimasMovimentacoes.length > 0 ? 'xl:col-span-7!' : ''
      }`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Como seu patrimônio está distribuído
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare os saldos das contas com as reservas e os compromissos deste mês.
            </p>
          </div>
          <div
            data-testid="patrimony-total"
            className="shrink-0 text-xs font-medium text-slate-600 dark:text-slate-300 sm:text-right"
          >
            <span className="block">Total em contas e caixinhas</span>
            <strong className="mt-1 block font-mono text-lg tabular-nums text-slate-900 dark:text-white privacy-val">
              {fmtBRL(addMoney(totalBancos, totalCaixinhas))}
            </strong>
          </div>
        </div>

        {/* Barra Proporcional Empilhada */}
        <div className="space-y-2">
          <div className="w-full h-3.5 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden flex">
            <div
              style={{ width: `${livreBarPct}%` }}
              className="bg-emerald-600 h-full transition-all duration-300"
              title="Saldo Livre Real"
            />
            <div
              style={{ width: `${caixinhasBarPct}%` }}
              className="bg-sky-600 h-full transition-all duration-300"
              title="Caixinhas & Metas"
            />
            <div
              style={{ width: `${pendentesBarPct}%` }}
              className="bg-amber-500 h-full transition-all duration-300"
              title="Contas Pendentes do Mês"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>
              Saldo Livre Real:{' '}
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 privacy-val">
                {fmtBRL(saldoLivre)}
              </strong>{' '}
              ({livreBarPct}%)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Caixinhas & Reserva:{' '}
              <strong className="font-mono tabular-nums text-sky-700 dark:text-sky-400 privacy-val">
                {fmtBRL(totalCaixinhas)}
              </strong>{' '}
              ({caixinhasBarPct}%)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Contas Pendentes:{' '}
              <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-400 privacy-val">
                {fmtBRL(contasPendentes)}
              </strong>{' '}
              ({pendentesBarPct}%)
            </span>
            {totalFaturasCartao > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Faturas de Cartão Abertas:{' '}
                  <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-300 privacy-val">
                    {fmtBRL(totalFaturasCartao)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Grid Origem vs Destino */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Contas e saldos
            </h3>
            {state.bancos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma conta bancária cadastrada ainda.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('bancos')}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  Cadastrar Conta
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                {state.bancos.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {b.nome}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          b.rendeJuros
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {b.rendeJuros ? `${b.pctCDI}% CDI` : '0% CDI'}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white privacy-val">
                      {fmtBRL(b.saldo)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Reservas e compromissos
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
              {state.caixinhas.map((cx) => (
                <div key={cx.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {cx.nome}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400 privacy-val">
                    {fmtBRL(cx.saldo)}
                  </span>
                </div>
              ))}
              <div className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  Contas a Pagar neste Mês
                </span>
                <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 privacy-val">
                  {fmtBRL(contasPendentes)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Saldo Livre Disponível
                </span>
                <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                  {fmtBRL(saldoLivre)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ZONA 2.5: GRÁFICO DONUT SVG NATIVO DE GASTOS POR CATEGORIA */}
      <section
        aria-labelledby="category-donut-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2
              id="category-donut-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Gastos por categoria
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Participação de cada categoria nas despesas de {formatMonthYear(comp)}.
            </p>
          </div>
          {categoryBreakdown.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('despesas')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <span>Detalhar despesas</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
              <PieChart className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhuma despesa registrada em {formatMonthYear(comp)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Cadastre suas contas fixas ou gastos variáveis do mês para enxergar para onde seu dinheiro está indo por categoria.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('despesas')}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Registrar Despesas do Mês</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Donut SVG */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center">
              <div className="relative w-52 h-52 sm:w-56 sm:h-56">
                <svg
                  viewBox="0 0 220 220"
                  role="img"
                  aria-label={donutAriaSummary}
                  className="w-full h-full"
                >
                  <circle
                    cx="110"
                    cy="110"
                    r={donutRadius}
                    fill="none"
                    strokeWidth="26"
                    className="stroke-slate-100 dark:stroke-slate-800"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.categoria}
                      cx="110"
                      cy="110"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="26"
                      strokeDasharray={`${seg.dashLength} ${donutCircumference}`}
                      strokeDashoffset={seg.dashOffset}
                      transform="rotate(-90 110 110)"
                      className="transition-all duration-300"
                    >
                      <title>
                        {seg.categoria}: {seg.percentual.toFixed(1).replace('.', ',')}%
                      </title>
                    </circle>
                  ))}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Total do Mês
                  </span>
                  <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-900 dark:text-white privacy-val mt-0.5">
                    {fmtBRL(totalCategorizado)}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {despesasMes.length}{' '}
                    {despesasMes.length === 1 ? 'lançamento' : 'lançamentos'}
                  </span>
                </div>
              </div>
            </div>

            {/* Lista Lateral de Categorias */}
            <div
              data-testid="category-list"
              className="lg:col-span-7 grid grid-cols-1 content-center gap-x-5 xl:grid-cols-2"
            >
              {donutSegments.map((seg) => (
                <button
                  type="button"
                  key={seg.categoria}
                  data-testid="category-item"
                  onClick={() => onSelectCategoryFromOverview?.(seg.categoria as ExpenseItem['categoria'])}
                  aria-label={
                    privacyMode
                      ? `Ver despesas da categoria ${seg.categoria} (valor oculto)`
                      : `Ver despesas da categoria ${seg.categoria} (${fmtBRL(seg.valor)})`
                  }
                  className="w-full min-h-[48px] sm:min-h-[44px] text-left border-b border-slate-100 dark:border-slate-800 py-2.5 px-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {seg.categoria}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {seg.percentual.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {seg.count} {seg.count === 1 ? 'item' : 'itens'} ·{' '}
                      {seg.isEssential ? 'Essencial' : 'Estilo de vida'}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white privacy-val">
                      {fmtBRL(seg.valor)}
                    </span>
                  </div>

                  <div className="w-full h-1 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(2, seg.percentual))}%`,
                        backgroundColor: seg.color,
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ZONA 3: MONITOR DE VELOCIDADE DAS CAIXINHAS COM JUROS COMPOSTOS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Caixinhas e projeção das metas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Acompanhe o progresso e a previsão de cada meta com seus aportes e o rendimento do CDI.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('caixinhas')}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Gerenciar caixinhas</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {state.caixinhas.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <PiggyBank className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhuma caixinha ou meta configurada
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Crie sua Reserva de Emergência ou plano FIRE para simular em quantos meses os juros compostos do CDI antecipam seus objetivos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('caixinhas')}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Criar Primeira Caixinha</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {state.caixinhas.map((cx) => {
              const pct = cx.meta > 0 ? clampPct(Math.round((cx.saldo / cx.meta) * 100)) : 0;
              const cxMonthlyRate = monthlyNetCdiRate * ((cx.pctCDI ?? 100) / 100);
              const compound = calculateGoalMonthsCompound(
                cx.saldo,
                cx.meta,
                cx.aporteMensal,
                cxMonthlyRate
              );

              let previsaoTxt = 'Acumulação contínua de longo prazo';
              if (cx.meta > 0) {
                if (cx.saldo >= cx.meta) {
                  previsaoTxt = 'Meta 100% atingida!';
                } else if (
                  Number.isFinite(compound.monthsCompound) &&
                  compound.monthsCompound > 0
                ) {
                  const now = new Date();
                  const targetDate = new Date(
                    now.getFullYear(),
                    now.getMonth() + compound.monthsCompound,
                    1
                  );
                  const mesNome = `${nomesMeses[targetDate.getMonth()]} de ${targetDate.getFullYear()}`;
                  previsaoTxt = `Conclui em ${compound.monthsCompound} meses (${mesNome})`;
                } else {
                  previsaoTxt = 'Defina um aporte mensal para projetar data';
                }
              }

              return (
                <div
                  key={cx.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {cx.nome}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          Aporte:{' '}
                          <span className="font-mono tabular-nums privacy-val">
                            {fmtBRL(cx.aporteMensal)}
                          </span>
                          /mês · {cx.instituicao}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAporteModal(cx.id)}
                        className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        Fazer Aporte
                      </button>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <span className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white privacy-val">
                        {fmtBRL(cx.saldo)}
                      </span>
                      {cx.meta > 0 && (
                        <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400 privacy-val">
                          {pct}% de {fmtBRL(cx.meta)}
                        </span>
                      )}
                    </div>

                    {cx.meta > 0 && (
                      <div
                        className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2"
                        role="progressbar"
                        aria-label={`Progresso de ${cx.nome}`}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full bg-emerald-600 dark:bg-emerald-400 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    <div>{previsaoTxt}</div>
                    {cx.meta > cx.saldo && compound.totalInterestEarned > 0 && (
                      <div className="text-emerald-700 dark:text-emerald-400 font-medium font-mono tabular-nums privacy-val">
                        Juros compostos somam +{fmtBRL(compound.totalInterestEarned)} até a meta
                        {compound.monthsSavedByInterest > 0
                          ? ` (${compound.monthsSavedByInterest}m mais rápido)`
                          : ''}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ZONA 4: TERMÔMETRO DO CICLO MENSAL (REGRA 50 / 30 / 20 REAL) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 xl:col-span-7!">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Orçamento 50/30/20 do mês
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Compare <strong>essenciais</strong>, <strong>estilo de vida</strong> e{' '}
            <strong>aportes</strong> com sua renda líquida. Os alvos aparecem em cada indicador.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-2 gap-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              1. Necessidades Essenciais
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white privacy-val">
              {fmtBRL(budget503020.essentialsTotal)}
            </div>
            <div
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden my-2"
              role="progressbar"
              aria-label="Percentual de Necessidades Essenciais"
              aria-valuenow={clampPct(Math.round(budget503020.essentialsPct))}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full ${
                  budget503020.essentialsPct > 55 ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
                style={{ width: `${clampPct(budget503020.essentialsPct)}%` }}
              />
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {budget503020.essentialsPct}% da renda (Alvo ≤ 50%)
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              2. Desejos & Estilo de Vida
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white privacy-val">
              {fmtBRL(budget503020.lifestyleTotal)}
            </div>
            <div
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden my-2"
              role="progressbar"
              aria-label="Percentual de Desejos e Estilo de Vida"
              aria-valuenow={clampPct(Math.round(budget503020.lifestylePct))}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full ${
                  budget503020.lifestylePct > 30 ? 'bg-rose-500' : 'bg-sky-600'
                }`}
                style={{ width: `${clampPct(budget503020.lifestylePct)}%` }}
              />
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {budget503020.lifestylePct}% da renda (Alvo ≤ 30%)
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              3. Aportes & Futuro
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
              {fmtBRL(budget503020.investmentsTotal)}
            </div>
            <div
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden my-2"
              role="progressbar"
              aria-label="Percentual de Aportes e Futuro"
              aria-valuenow={clampPct(Math.round(budget503020.investmentsPct))}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-emerald-600 rounded-full"
                style={{ width: `${clampPct(budget503020.investmentsPct)}%` }}
              />
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {budget503020.investmentsPct}% da renda (Alvo ≥ 20%)
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              4. Sobra Livre Não Alocada
            </span>
            <div
              className={`mt-1.5 font-mono tabular-nums text-xl font-bold privacy-val ${
                budget503020.unallocatedMargin < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {fmtBRL(budget503020.unallocatedMargin)}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-3">
              Sobre renda líquida de{' '}
              <span className="font-mono tabular-nums privacy-val">{fmtBRL(rendaTotalMes)}</span>
              {extraRecebidaMes > 0 && (
                <span className="block text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums privacy-val mt-0.5">
                  Inclui +{fmtBRL(extraRecebidaMes)} de receitas extras
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* ZONA 5: RADAR DO DIA (MELHOR CARTÃO & BÚSSOLA FIRE UNIFICADA) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4 xl:col-span-5!">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <h2 className="font-semibold">Melhor cartão para comprar hoje</h2>
              <span>{melhorStatus}</span>
            </div>
            <div className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              {melhorCartao ? melhorCartao.nome : 'Nenhum cartão cadastrado'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {melhorCartao
                ? `Comprando hoje, a fatura vence em ${melhorPrazo} dias (dia ${melhorCartao.diaVencimento}).`
                : 'Cadastre seus cartões para comparar o prazo até o próximo vencimento.'}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('cartoes')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Simular compra nos cartões</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <h2 className="font-semibold">Independência financeira (FIRE)</h2>
              <span className="tabular-nums">SWR {state.configuracoes.swrAnualPct}% a.a.</span>
            </div>
            <div className="mt-2 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
              {fireProjection.yearsToFire !== null
                ? `${fireProjection.yearsToFire} anos restantes (${fireProjection.progressPct}% da meta)`
                : 'Configure seu aporte FIRE'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Meta patrimonial:{' '}
              <span className="font-mono tabular-nums privacy-val">
                {fmtBRL(fireProjection.targetPatrimony)}
              </span>{' '}
              · Renda passiva perpétua hoje:{' '}
              <span className="font-mono tabular-nums privacy-val">
                {fmtBRL(fireProjection.currentSafeMonthlyIncome)}/mês
              </span>
              .
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('caixinhas')}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Simular plano FIRE</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* ZONA 6: MENTOR DETERMINÍSTICO BASEADO NOS SEUS NÚMEROS */}
      {saldoSemRendimento > 300 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xs font-bold text-amber-900 dark:text-amber-300">
              Seu dinheiro pode render mais
            </h2>
            <p className="text-xs text-amber-800 dark:text-amber-200/80 leading-relaxed">
              Há{' '}
              <strong className="font-mono tabular-nums privacy-val">
                {fmtBRL(saldoSemRendimento)}
              </strong>{' '}
              em contas sem rendimento automático. Em uma conta a 100% do CDI, o rendimento estimado seria de{' '}
              <strong className="font-mono tabular-nums privacy-val">
                + {fmtBRL(saldoSemRendimento * monthlyNetCdiRate)}/mês
              </strong>
              , já líquido de IR, conforme as taxas configuradas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bancos')}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-900 text-white text-xs font-semibold shrink-0 hover:bg-amber-800 transition-colors cursor-pointer"
          >
            Revisar contas
          </button>
        </div>
      )}
    </div>
  );
};
