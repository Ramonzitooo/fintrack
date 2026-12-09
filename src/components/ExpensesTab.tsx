import React, { useRef, useState } from 'react';
import { AppState, fmtBRL, formatMonthYear, type EnvelopeConfig } from '../utils/storage';
import {
  classifyExpenseDueStatus,
  DebtItem,
  ExpenseDueStatus,
  ExpenseItem,
  ExtraIncomeItem,
  evaluateCategoryLimit,
  isEssentialCategory,
  parseDecimalBR,
  simulateDebtPayoff,
  subMoney,
  sumMoney,
  sumMonthlyExtraIncome,
} from '../utils/financeMath';
import {
  AlertTriangle,
  Plus,
  Settings,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Search,
  Pencil,
  DollarSign,
  Zap,
} from 'lucide-react';

const EXPENSE_CATEGORIES: ExpenseItem['categoria'][] = [
  'Moradia',
  'Conectividade',
  'Utilidades',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Assinaturas',
  'Lazer',
  'Imprevisto',
  'Educação',
  'Impostos',
  'Outros',
];

const EXTRA_INCOME_CATEGORIES = [
  'Freelance',
  'Bônus / Comissão',
  'Reembolso',
  'Venda',
  'Rendimentos',
  'Outros',
];

const DUE_STATUS_BADGES: Record<
  ExpenseDueStatus,
  { label: string; className: string }
> = {
  vencida: {
    label: 'Vencida',
    className:
      'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  },
  vence_breve: {
    label: 'Vence em breve',
    className:
      'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  no_prazo: {
    label: 'No prazo',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  paga: {
    label: 'Paga',
    className:
      'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
};

const QUICK_EXPENSE_CHIPS: ReadonlyArray<{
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

export type ExpenseStatusFilter = 'all' | 'pending' | 'overdue' | 'paid';
export type ExpenseCategoryFilter = 'all' | ExpenseItem['categoria'];

interface ExpensesTabProps {
  state: AppState;
  statusFilter: ExpenseStatusFilter;
  setStatusFilter: React.Dispatch<React.SetStateAction<ExpenseStatusFilter>>;
  categoryFilter: ExpenseCategoryFilter;
  setCategoryFilter: React.Dispatch<React.SetStateAction<ExpenseCategoryFilter>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  onChangeMonth: (delta: number) => void;
  onGoToCurrentMonth: () => void;
  onOpenNewExpenseModal: () => void;
  onOpenTemplateModal: () => void;
  onOpenPayExpenseModal: (expenseId: string) => void;
  onRefundExpense: (expenseId: string) => void;
  onEditExpenseAmount: (expenseId: string) => void;
  onDeleteExpense: (expenseId: string) => void;
  onSyncTemplateToMonth: () => void;
  onRequestEditEnvelope?: (
    categoria: ExpenseItem['categoria'],
    title: string,
    currentTotal: number
  ) => void;
  onUpdateEnvelope: (
    categoria: ExpenseItem['categoria'],
    total: number,
    cadencia: EnvelopeConfig['cadencia']
  ) => void;
  onRemoveEnvelope: (categoria: ExpenseItem['categoria']) => void;
  onOpenDefineLimit: () => void;
  onAddDebt: (debt: Omit<DebtItem, 'id'>) => void;
  onDeleteDebt: (id: string) => void;
  onUpdateDebt?: (debt: DebtItem) => void;
  onUpdateExpense?: (expense: ExpenseItem) => void;
  onAddExtraIncome?: (item: Omit<ExtraIncomeItem, 'id'>) => void;
  onToggleExtraIncome?: (id: string) => void;
  onDeleteExtraIncome?: (id: string) => void;
  onQuickPocketExpense?: (payload: {
    descricao: string;
    valor: number;
    categoria: ExpenseItem['categoria'];
    paga: boolean;
    bankId?: string | null;
  }) => void;
}

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  state,
  statusFilter,
  setStatusFilter,
  categoryFilter,
  setCategoryFilter,
  searchQuery,
  setSearchQuery,
  onChangeMonth,
  onGoToCurrentMonth,
  onOpenNewExpenseModal,
  onOpenTemplateModal,
  onOpenPayExpenseModal,
  onRefundExpense,
  onEditExpenseAmount,
  onDeleteExpense,
  onSyncTemplateToMonth,
  onRequestEditEnvelope,
  onUpdateEnvelope,
  onRemoveEnvelope,
  onOpenDefineLimit,
  onAddDebt,
  onDeleteDebt,
  onUpdateDebt,
  onUpdateExpense,
  onAddExtraIncome,
  onToggleExtraIncome,
  onDeleteExtraIncome,
  onQuickPocketExpense,
}) => {
  const [debtStrategy, setDebtStrategy] = useState<'avalanche' | 'snowball'>('avalanche');
  const [extraDebtBudget, setExtraDebtBudget] = useState<number>(200);
  const [newDebtName, setNewDebtName] = useState('');
  const [newDebtBalance, setNewDebtBalance] = useState('');
  const [newDebtRate, setNewDebtRate] = useState('');
  const [newDebtMin, setNewDebtMin] = useState('');
  const [debtFormError, setDebtFormError] = useState<string | null>(null);

  // Estado de edição inline de dívida
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [editDebtName, setEditDebtName] = useState('');
  const [editDebtBalance, setEditDebtBalance] = useState('');
  const [editDebtRate, setEditDebtRate] = useState('');
  const [editDebtMin, setEditDebtMin] = useState('');
  const [editDebtError, setEditDebtError] = useState<string | null>(null);

  // Estado de edição inline de despesa
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editExpDesc, setEditExpDesc] = useState('');
  const [editExpCat, setEditExpCat] = useState<ExpenseItem['categoria']>('Outros');
  const [editExpNatureza, setEditExpNatureza] = useState<'essencial' | 'estilo_vida'>('essencial');
  const [editExpError, setEditExpError] = useState<string | null>(null);

  // Estado de Receitas Extras do Mês
  const [extraDesc, setExtraDesc] = useState('');
  const [extraVal, setExtraVal] = useState('');
  const [extraCat, setExtraCat] = useState('Freelance');
  const [extraRecebida, setExtraRecebida] = useState(true);
  const [extraFormError, setExtraFormError] = useState<string | null>(null);

  const comp = state.competenciaAtual;
  const despesasMes = state.despesasPorMes[comp] || [];
  const receitasMes = state.receitasPorMes?.[comp] || [];
  const totalReceitasExtras = sumMonthlyExtraIncome(receitasMes, false);
  const totalReceitasRecebidas = sumMonthlyExtraIncome(receitasMes, true);

  const startEditExpense = (d: ExpenseItem) => {
    setEditingExpenseId(d.id);
    setEditExpDesc(d.descricao);
    setEditExpCat(d.categoria);
    setEditExpNatureza(
      d.natureza ?? (isEssentialCategory(d.categoria) ? 'essencial' : 'estilo_vida')
    );
    setEditExpError(null);
  };

  const handleSaveExpense = (d: ExpenseItem) => {
    const trimmed = editExpDesc.trim();
    if (!trimmed) {
      setEditExpError(
        'Não foi possível salvar a despesa. A descrição está em branco. Informe um nome identificador (ex: Conta de Luz) e tente novamente.'
      );
      return;
    }
    onUpdateExpense?.({
      ...d,
      descricao: trimmed,
      categoria: editExpCat,
      natureza: editExpNatureza,
    });
    setEditingExpenseId(null);
    setEditExpError(null);
  };

  const startEditDebt = (debt: DebtItem) => {
    setEditingDebtId(debt.id);
    setEditDebtName(debt.nome);
    setEditDebtBalance(String(debt.saldoDevedor));
    setEditDebtRate(String(debt.taxaJurosMensal));
    setEditDebtMin(String(debt.parcelaMinima ?? 0));
    setEditDebtError(null);
  };

  const handleSaveDebt = (debt: DebtItem) => {
    const nome = editDebtName.trim();
    const saldoDevedor = parseDecimalBR(editDebtBalance);
    const taxaJurosMensal = parseDecimalBR(editDebtRate);
    const parcelaMinima = editDebtMin.trim() ? parseDecimalBR(editDebtMin) : 0;

    if (!nome) {
      setEditDebtError(
        'Não foi possível salvar a dívida. O nome da dívida está em branco. Informe um identificador (ex: Empréstimo Pessoal) e tente novamente.'
      );
      return;
    }
    if (!Number.isFinite(saldoDevedor) || saldoDevedor <= 0) {
      setEditDebtError(
        'Não foi possível salvar a dívida. O saldo devedor informado é inválido ou menor ou igual a zero. Informe um valor positivo em reais.'
      );
      return;
    }
    if (!Number.isFinite(taxaJurosMensal) || taxaJurosMensal < 0) {
      setEditDebtError(
        'Não foi possível salvar a dívida. A taxa de juros mensal está inválida ou negativa. Digite um percentual igual ou maior que zero.'
      );
      return;
    }
    if (editDebtMin.trim() && (!Number.isFinite(parcelaMinima) || parcelaMinima < 0)) {
      setEditDebtError(
        'Não foi possível salvar a dívida. A parcela mínima informada é inválida ou negativa. Informe um valor igual ou maior que R$ 0,00.'
      );
      return;
    }

    onUpdateDebt?.({
      ...debt,
      nome,
      saldoDevedor,
      taxaJurosMensal,
      parcelaMinima,
    });
    setEditingDebtId(null);
    setEditDebtError(null);
  };

  const totalPrevisto = sumMoney(despesasMes.map((d) => d.valor || 0));
  const totalPago = sumMoney(despesasMes.filter((d) => d.paga).map((d) => d.valor || 0));
  const totalPendente = sumMoney(despesasMes.filter((d) => !d.paga).map((d) => d.valor || 0));
  const pctQuitado = totalPrevisto > 0 ? Math.max(0, Math.min(100, Math.round((totalPago / totalPrevisto) * 100))) : 0;

  // Limites por categoria cruzados com os gastos já lançados no mês
  const limitesPorCategoria = Object.entries(state.envelopes)
    .flatMap(([categoria, config]) =>
      config ? [{ categoria: categoria as ExpenseItem['categoria'], config }] : []
    )
    .map((item) => {
      const spent = sumMoney(
        despesasMes.filter((d) => d.categoria === item.categoria).map((d) => d.valor || 0)
      );
      return { ...item, spent, ...evaluateCategoryLimit(item.config.total, spent) };
    })
    .sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR'));
  const categoriasSemLimite = EXPENSE_CATEGORIES.filter((categoria) => !state.envelopes[categoria]);
  // Remover um limite tira da tela o botão acionado: o foco vai para o título da seção
  const limitesRef = useRef<HTMLHeadingElement | null>(null);

  const divisorCadencia = (c: string) => (c === 'semanal' || c === 'fds' ? 4 : c === 'quinzenal' ? 2 : 1);

  const overdueCount = despesasMes.filter(
    (d) => classifyExpenseDueStatus(d, comp) === 'vencida'
  ).length;
  const hasActiveFilters =
    statusFilter !== 'all' || categoryFilter !== 'all' || searchQuery.trim().length > 0;
  const clearExpenseFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
  };

  const filteredExpenses = despesasMes.filter((d) => {
    if (statusFilter === 'pending' && d.paga) return false;
    if (statusFilter === 'paid' && !d.paga) return false;
    if (statusFilter === 'overdue' && classifyExpenseDueStatus(d, comp) !== 'vencida') return false;
    if (categoryFilter !== 'all' && d.categoria !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return d.descricao.toLowerCase().includes(q) || d.categoria.toLowerCase().includes(q);
    }
    return true;
  });

  // Ordenação e Simulação do Planejador de Dívidas (Avalanche = maior taxa de juros primeiro; Bola de Neve = menor saldo primeiro)
  const sortedDebts = [...(state.dividas || [])].sort((a, b) =>
    debtStrategy === 'avalanche' ? b.taxaJurosMensal - a.taxaJurosMensal : a.saldoDevedor - b.saldoDevedor
  );
  const avalancheSim = simulateDebtPayoff(state.dividas || [], extraDebtBudget, 'avalanche');
  const snowballSim = simulateDebtPayoff(state.dividas || [], extraDebtBudget, 'snowball');
  const activeSim = simulateDebtPayoff(state.dividas || [], extraDebtBudget, debtStrategy);
  const interestDiff = subMoney(snowballSim.totalInterestPaid, avalancheSim.totalInterestPaid);
  const interestSavings = Math.abs(interestDiff);

  return (
    <div className="space-y-6">
      <div
        data-testid="expenses-workspace"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6 xl:space-y-0"
      >
        {/* Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 xl:col-span-2">
          <div>
            <h1 className="text-lg xl:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Despesas
            </h1>
            <p className="text-xs xl:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Acompanhe pagamentos e mantenha os gastos do mês sob controle.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onOpenTemplateModal}
              title="Definir contas recorrentes"
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs xl:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="xl:hidden">Definir contas recorrentes</span>
              <span className="hidden xl:inline">Contas recorrentes</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewExpenseModal}
              title="Registrar gasto avulso"
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="xl:hidden">Registrar Gasto Avulso</span>
              <span className="hidden xl:inline">Nova despesa</span>
            </button>
          </div>
        </div>

        {/* Atalhos 1-Toque de Bolso Rápido (quando disponível) */}
        {onQuickPocketExpense && (
          <div className="flex flex-wrap items-center gap-2 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl px-4 py-3 xl:col-span-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 mr-1">
              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Lançamento 1-Toque:</span>
            </span>
            {QUICK_EXPENSE_CHIPS.map((chip) => {
              const firstBank = state.bancos[0] || null;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() =>
                    onQuickPocketExpense({
                      descricao: chip.descricao,
                      valor: chip.valor,
                      categoria: chip.categoria,
                      paga: Boolean(firstBank),
                      bankId: firstBank ? firstBank.id : null,
                    })
                  }
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/50 text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums privacy-val transition-colors cursor-pointer"
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Navegador de Competência */}
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 xl:col-start-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onChangeMonth(-1)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Mês Anterior</span>
            </button>
            <button
              type="button"
              onClick={onGoToCurrentMonth}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Mês Atual
            </button>
            <button
              type="button"
              onClick={() => onChangeMonth(1)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Próximo Mês</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Competência Ativa:</span>
            <strong
              id="displayCompetenciaAtiva"
              className="text-sm font-bold text-emerald-700 dark:text-emerald-400"
            >
              {formatMonthYear(comp)}
            </strong>
          </div>
        </div>

        {/* KPIs de Quitação */}
        <div
          data-testid="expense-summary"
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 xl:col-start-1 xl:gap-0 xl:divide-x xl:divide-slate-200 xl:dark:divide-slate-800 xl:border xl:border-slate-200 xl:dark:border-slate-800 xl:rounded-xl"
        >
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 xl:border-0 xl:rounded-none xl:p-5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total do mês</span>
            <div className="mt-1 font-mono tabular-nums text-xl xl:text-2xl font-bold text-slate-900 dark:text-white privacy-val">
              {fmtBRL(totalPrevisto)}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">{despesasMes.length} despesas neste mês</span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 xl:border-0 xl:rounded-none xl:p-5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pago</span>
            <div className="mt-1 font-mono tabular-nums text-xl xl:text-2xl font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
              {fmtBRL(totalPago)}
            </div>
            <div
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden my-1.5"
              role="progressbar"
              aria-label="Percentual quitado das despesas do mês"
              aria-valuenow={pctQuitado}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${pctQuitado}%` }}
              />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">{pctQuitado}% do total</span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 xl:border-0 xl:rounded-none xl:p-5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">A pagar</span>
            <div className="mt-1 font-mono tabular-nums text-xl xl:text-2xl font-bold text-rose-600 dark:text-rose-400 privacy-val">
              {fmtBRL(totalPendente)}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Valores ainda não pagos</span>
          </div>
        </div>

        {/* LIMITES POR CATEGORIA CRUZADOS COM OS GASTOS DO MÊS */}
        <div
          data-testid="expense-limits"
          className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 xl:col-start-2 xl:row-start-3 xl:row-span-4 xl:self-start xl:bg-slate-50/60 xl:dark:bg-slate-800/20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2
                ref={limitesRef}
                tabIndex={-1}
                className="text-sm xl:text-base font-bold text-slate-900 dark:text-white"
              >
                Limites por categoria
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Compare o limite mensal com os gastos já lançados.
              </p>
            </div>
            {categoriasSemLimite.length > 0 && (
              <button
                type="button"
                onClick={onOpenDefineLimit}
                className="min-h-[48px] sm:min-h-[44px] px-3 py-2 rounded-lg border border-emerald-700 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 sm:self-start"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Definir Limite</span>
              </button>
            )}
          </div>

          {limitesPorCategoria.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center space-y-1">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Nenhum limite definido</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Defina um valor máximo por categoria para saber quanto ainda pode gastar no mês.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-1 gap-4">
            {limitesPorCategoria.map((item, idx) => {
              const div = divisorCadencia(item.config.cadencia);
              const metaPorCiclo = item.config.total / div;
              const corDoStatus =
                item.status === 'excedido'
                  ? 'text-rose-700 dark:text-rose-400'
                  : item.status === 'atencao'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400';
              const rotuloDoStatus =
                item.status === 'excedido'
                  ? 'Passou do limite'
                  : item.status === 'atencao'
                    ? 'Perto do limite'
                    : 'Dentro do limite';

              return (
                <div
                  key={item.categoria}
                  data-testid="expense-limit"
                  className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1">
                        <strong className="text-slate-900 dark:text-white">{item.categoria}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            if (onRequestEditEnvelope) {
                              onRequestEditEnvelope(item.categoria, item.categoria, item.config.total);
                            }
                          }}
                          className="min-h-[48px] sm:min-h-[44px] px-2 py-1 font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer privacy-val inline-flex items-center"
                        >
                          Teto: {fmtBRL(item.config.total)}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveEnvelope(item.categoria);
                          limitesRef.current?.focus();
                        }}
                        aria-label={`Remover limite de ${item.categoria}`}
                        title={`Remover limite de ${item.categoria}`}
                        className="min-h-[48px] min-w-[48px] sm:min-h-[44px] sm:min-w-[44px] p-2 shrink-0 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer inline-flex items-center justify-center rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <select
                      id={`expense-limit-cadencia-${idx}`}
                      aria-label={`Cadência do limite de ${item.categoria}`}
                      value={item.config.cadencia}
                      onChange={(e) =>
                        onUpdateEnvelope(item.categoria, item.config.total, e.target.value as EnvelopeConfig['cadencia'])
                      }
                      className="w-full min-h-[48px] sm:min-h-[44px] mt-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <option value="semanal">Semanal (4x no mês)</option>
                      <option value="quinzenal">Quinzenal (2x no mês)</option>
                      <option value="mensal">Mensal (1x no mês)</option>
                      <option value="fds">Fim de semana (4x no mês)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs privacy-val">
                      <span className="text-slate-500 dark:text-slate-400">
                        Lançado no mês: <strong className="font-mono tabular-nums">{fmtBRL(item.spent)}</strong>
                      </span>
                      <span className={`font-mono tabular-nums font-semibold ${corDoStatus}`}>
                        {item.remaining >= 0
                          ? `Resta ${fmtBRL(item.remaining)}`
                          : `Excedeu ${fmtBRL(Math.abs(item.remaining))}`}
                      </span>
                    </div>
                    <div
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
                      role="progressbar"
                      aria-label={`Consumo do limite de ${item.categoria}`}
                      aria-valuenow={item.pctUsed}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuetext={`${rotuloDoStatus}: ${fmtBRL(item.spent)} de ${fmtBRL(item.config.total)}`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          item.status === 'excedido'
                            ? 'bg-rose-600 dark:bg-rose-400'
                            : item.status === 'atencao'
                              ? 'bg-amber-700 dark:bg-amber-500'
                              : 'bg-emerald-700 dark:bg-emerald-500'
                        }`}
                        style={{ width: `${item.pctUsed}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs font-semibold text-slate-700 dark:text-slate-300 pt-1 privacy-val">
                      <span>
                        Meta por ciclo: <span className="font-mono tabular-nums">{fmtBRL(metaPorCiclo)}</span> ({div}x
                        no mês)
                      </span>
                      <span className={corDoStatus}>{rotuloDoStatus}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>


        {/* Barra de Filtro, Categoria e Busca */}
        <div
          data-testid="expense-filters"
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 xl:col-start-1 xl:min-w-0 xl:flex-col xl:items-stretch 2xl:flex-row 2xl:items-end"
        >
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar despesas por status"
          >
            {(
              [
                { id: 'all', label: `Todas (${despesasMes.length})` },
                { id: 'pending', label: `Pendentes (${despesasMes.filter((d) => !d.paga).length})` },
                { id: 'overdue', label: `Vencidas (${overdueCount})` },
                { id: 'paid', label: `Pagas (${despesasMes.filter((d) => d.paga).length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 flex-1 lg:max-w-lg xl:min-w-0 xl:max-w-none 2xl:max-w-lg">
            <div className="flex-1">
              <label
                htmlFor="exp-search"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
              >
                Buscar por descrição
              </label>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="exp-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ex: Aluguel, Mercado, Internet..."
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="sm:w-44">
              <label
                htmlFor="exp-category-filter"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
              >
                Categoria
              </label>
              <select
                id="exp-category-filter"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | ExpenseItem['categoria'])
                }
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Todas as categorias</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Lista de Despesas */}
        {despesasMes.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 xl:col-start-1">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Nenhuma despesa cadastrada em {formatMonthYear(comp)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Importe suas contas recorrentes ou registre uma despesa para acompanhar vencimentos e pagamentos.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onSyncTemplateToMonth}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Importar contas recorrentes
              </button>
              <button
                type="button"
                onClick={onOpenNewExpenseModal}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                Nova despesa
              </button>
            </div>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3 xl:col-start-1">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Nenhuma despesa corresponde aos filtros aplicados
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Ajuste a busca, a categoria ou o status para ver os lançamentos de {formatMonthYear(comp)}.
            </p>
            {hasActiveFilters && (
              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={clearExpenseFilters}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            data-testid="expense-list"
            className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 xl:col-start-1 xl:min-w-0"
          >
            {filteredExpenses.map((d) => {
              const isEssencial = isEssentialCategory(d.categoria, d.natureza);
              const dueStatus = classifyExpenseDueStatus(d, comp);
              const dueBadge = DUE_STATUS_BADGES[dueStatus];
              const cartaoDaDespesa = d.cartaoId
                ? state.cartoes.find((c) => c.id === d.cartaoId)
                : undefined;
              return (
                <div
                  key={d.id}
                  data-testid="expense-item"
                  className="py-3.5 space-y-3 xl:py-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 xl:min-w-0">
                    <div className="space-y-1 xl:min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-sm font-bold ${
                            d.paga
                              ? 'line-through text-slate-600 dark:text-slate-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {d.descricao}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${dueBadge.className}`}
                        >
                          {dueBadge.label}
                        </span>
                        {d.totalParcelas && d.totalParcelas > 1 && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-[11px] font-semibold font-mono tabular-nums">
                            Parcela {d.parcelaAtual || 1}/{d.totalParcelas}
                          </span>
                        )}
                        <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{d.categoria}</span>
                        <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {isEssencial ? 'Essencial (50%)' : 'Estilo de Vida (30%)'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {d.paga ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Paga {d.dataPagamento ? `em ${d.dataPagamento}` : ''}{' '}
                            {d.contaOrigem ? `(${d.contaOrigem})` : ''}
                          </span>
                        ) : cartaoDaDespesa ? (
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            Aguardando a fatura do cartão {cartaoDaDespesa.nome} · Vence dia {d.diaVencimento}
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            Aguardando pagamento · Vence dia {d.diaVencimento}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 xl:shrink-0">
                      <span
                        className={`font-mono tabular-nums text-base font-bold privacy-val ${
                          d.paga ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {fmtBRL(d.valor)}
                      </span>

                      <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                        {d.paga ? (
                          <button
                            type="button"
                            onClick={() => onRefundExpense(d.id)}
                            aria-label="Desfazer pagamento"
                            title={`Desfazer pagamento de ${d.descricao}`}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="xl:hidden">Desfazer pagamento</span>
                            <span className="hidden xl:inline">Desfazer</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenPayExpenseModal(d.id)}
                            aria-label="Marcar como paga"
                            title={`Marcar ${d.descricao} como paga`}
                            className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="xl:hidden">Marcar como paga</span>
                            <span className="hidden xl:inline">Pagar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            editingExpenseId === d.id ? setEditingExpenseId(null) : startEditExpense(d)
                          }
                          aria-label={`Editar despesa ${d.descricao}`}
                          title={`Editar despesa ${d.descricao}`}
                          className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center gap-1 xl:w-11 xl:px-0"
                        >
                          <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="xl:hidden">Editar Despesa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditExpenseAmount(d.id)}
                          aria-label={`Ajustar valor de ${d.descricao}`}
                          title={`Ajustar valor de ${d.descricao}`}
                          className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center gap-1 xl:w-11 xl:px-0"
                        >
                          <DollarSign className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="xl:hidden">Ajustar Valor</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(d.id)}
                          aria-label={`Remover despesa ${d.descricao}`}
                          className="min-h-[44px] min-w-[44px] p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {editingExpenseId === d.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveExpense(d);
                      }}
                      className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor={`edit-exp-desc-${d.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Descrição
                          </label>
                          <input
                            id={`edit-exp-desc-${d.id}`}
                            type="text"
                            value={editExpDesc}
                            onChange={(e) => {
                              setEditExpDesc(e.target.value);
                              if (editExpError) setEditExpError(null);
                            }}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-exp-cat-${d.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Categoria
                          </label>
                          <select
                            id={`edit-exp-cat-${d.id}`}
                            value={editExpCat}
                            onChange={(e) => setEditExpCat(e.target.value as ExpenseItem['categoria'])}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-exp-nat-${d.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Natureza (50/30/20)
                          </label>
                          <select
                            id={`edit-exp-nat-${d.id}`}
                            value={editExpNatureza}
                            onChange={(e) =>
                              setEditExpNatureza(e.target.value as 'essencial' | 'estilo_vida')
                            }
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="essencial">Essencial (50%)</option>
                            <option value="estilo_vida">Estilo de Vida (30%)</option>
                          </select>
                        </div>
                      </div>

                      {editExpError && (
                        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {editExpError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingExpenseId(null)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancelar Edição
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Salvar Despesa
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RECEITAS EXTRAS DO MÊS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Receitas Extras do Mês ({formatMonthYear(comp)})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Freelas, reembolsos, bônus ou vendas. Receitas marcadas como já recebidas somam na renda do Cockpit e na Diária Segura.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs shrink-0">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Recebidas: </span>
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 privacy-val">
                {fmtBRL(totalReceitasRecebidas)}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Total Previsto: </span>
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white privacy-val">
                {fmtBRL(totalReceitasExtras)}
              </strong>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const desc = extraDesc.trim();
            const val = parseDecimalBR(extraVal);
            if (!desc) {
              setExtraFormError(
                'Não foi possível adicionar a receita extra. A descrição está em branco. Informe a origem do valor (ex: Freelance, Reembolso) e tente novamente.'
              );
              return;
            }
            if (!Number.isFinite(val) || val <= 0) {
              setExtraFormError(
                'Não foi possível adicionar a receita extra. O valor informado é inválido ou menor ou igual a zero. Digite um valor positivo em reais.'
              );
              return;
            }
            setExtraFormError(null);
            onAddExtraIncome?.({
              descricao: desc,
              valor: val,
              categoria: extraCat,
              data: new Date().toISOString().slice(0, 10),
              recebida: extraRecebida,
            });
            setExtraDesc('');
            setExtraVal('');
            setExtraRecebida(true);
          }}
          className="space-y-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="extra-income-desc" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Descrição
              </label>
              <input
                id="extra-income-desc"
                type="text"
                value={extraDesc}
                onChange={(e) => {
                  setExtraDesc(e.target.value);
                  if (extraFormError) setExtraFormError(null);
                }}
                placeholder="Ex: Projeto Freelance, Reembolso"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="extra-income-val" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Valor (R$)
              </label>
              <input
                id="extra-income-val"
                type="text"
                inputMode="decimal"
                pattern="[0-9]+([.,][0-9]+)?"
                title="Informe o valor da receita, ex.: 450,00"
                min="0"
                value={extraVal}
                onChange={(e) => {
                  setExtraVal(e.target.value);
                  if (extraFormError) setExtraFormError(null);
                }}
                placeholder="450,00"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
              />
            </div>

            <div>
              <label htmlFor="extra-income-cat" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Categoria
              </label>
              <select
                id="extra-income-cat"
                value={extraCat}
                onChange={(e) => setExtraCat(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {EXTRA_INCOME_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center min-h-[38px]">
              <label htmlFor="extra-income-received" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  id="extra-income-received"
                  type="checkbox"
                  checked={extraRecebida}
                  onChange={(e) => setExtraRecebida(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Já recebida</span>
              </label>
            </div>

            <div>
              <button
                type="submit"
                className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                + Adicionar Receita
              </button>
            </div>
          </div>

          {extraFormError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {extraFormError}
            </p>
          )}
        </form>

        {receitasMes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhuma receita extra registrada em {formatMonthYear(comp)}.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            {receitasMes.map((r) => (
              <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{r.descricao}</span>
                    <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">{r.categoria}</span>
                    <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        r.recebida ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {r.recebida ? 'Recebida' : 'A receber'}
                    </span>
                  </div>
                  {r.data && (
                    <div className="text-slate-500 dark:text-slate-400">Data: {r.data}</div>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                    +{fmtBRL(r.valor)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleExtraIncome?.(r.id)}
                    aria-label={r.recebida ? `Marcar ${r.descricao} como a receber` : `Marcar ${r.descricao} como recebida`}
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {r.recebida ? 'Marcar Pendente' : 'Confirmar Recebimento'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExtraIncome?.(r.id)}
                    aria-label={`Remover receita ${r.descricao}`}
                    className="min-h-[44px] min-w-[44px] p-2 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* NOVO MÓDULO: PLANEJADOR DE QUITAÇÃO DE DÍVIDAS (AVALANCHE VS BOLA DE NEVE) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Planejador de Quitação de Dívidas (Avalanche vs. Bola de Neve)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Possui empréstimo, financiamento ou parcelamento com juros? Cadastre aqui para priorizar a ordem matemática que economiza mais juros.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              aria-pressed={debtStrategy === 'avalanche'}
              onClick={() => setDebtStrategy('avalanche')}
              className={`min-h-[44px] px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                debtStrategy === 'avalanche'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Método Avalanche (Maior Juros)
            </button>
            <button
              type="button"
              aria-pressed={debtStrategy === 'snowball'}
              onClick={() => setDebtStrategy('snowball')}
              className={`min-h-[44px] px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                debtStrategy === 'snowball'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Bola de Neve (Menor Saldo)
            </button>
          </div>
        </div>

        {/* Formulário Rápido de Dívida */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const nome = newDebtName.trim();
            const saldo = parseDecimalBR(newDebtBalance);
            const taxa = parseDecimalBR(newDebtRate);
            const parcelaMin = newDebtMin.trim() ? parseDecimalBR(newDebtMin) : 0;

            if (!nome) {
              setDebtFormError(
                'Não foi possível cadastrar a dívida. O nome da dívida está em branco. Informe um identificador (ex: Empréstimo Pessoal) e tente novamente.'
              );
              return;
            }
            if (!Number.isFinite(saldo) || saldo <= 0) {
              setDebtFormError(
                'Não foi possível cadastrar a dívida. O saldo devedor informado é inválido ou menor ou igual a zero. Informe um valor positivo em reais.'
              );
              return;
            }
            if (!Number.isFinite(taxa) || taxa <= 0) {
              setDebtFormError(
                'Não foi possível cadastrar a dívida. A taxa de juros mensal está inválida ou zerada. Informe o percentual mensal cobrado pela instituição.'
              );
              return;
            }
            if (newDebtMin.trim() && (!Number.isFinite(parcelaMin) || parcelaMin <= 0)) {
              setDebtFormError(
                'Não foi possível cadastrar a dívida. A parcela mínima informada é inválida ou zerada. Informe um valor positivo em reais ou deixe em branco.'
              );
              return;
            }

            setDebtFormError(null);
            onAddDebt({
              nome,
              saldoDevedor: saldo,
              taxaJurosMensal: taxa,
              parcelaMinima: parcelaMin,
            });
            setNewDebtName('');
            setNewDebtBalance('');
            setNewDebtRate('');
            setNewDebtMin('');
          }}
          className="space-y-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="debt-name" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Nome da Dívida / Financiamento
              </label>
              <input
                id="debt-name"
                type="text"
                value={newDebtName}
                onChange={(e) => {
                  setNewDebtName(e.target.value);
                  if (debtFormError) setDebtFormError(null);
                }}
                placeholder="Ex: Empréstimo Pessoal, Cartão Rotativo"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="debt-balance" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Saldo Devedor (R$)
              </label>
              <input
                id="debt-balance"
                type="text"
                inputMode="decimal"
                pattern="[0-9]+([.,][0-9]+)?"
                title="Informe o saldo devedor, ex.: 2500,00"
                value={newDebtBalance}
                onChange={(e) => {
                  setNewDebtBalance(e.target.value);
                  if (debtFormError) setDebtFormError(null);
                }}
                placeholder="2.500,00"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
              />
            </div>
            <div>
              <label htmlFor="debt-rate" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Juros (% a.m.)
              </label>
              <input
                id="debt-rate"
                type="text"
                inputMode="decimal"
                pattern="[0-9]+([.,][0-9]+)?"
                title="Informe a taxa mensal, ex.: 4,5"
                value={newDebtRate}
                onChange={(e) => {
                  setNewDebtRate(e.target.value);
                  if (debtFormError) setDebtFormError(null);
                }}
                placeholder="4,5"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="debt-min" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Parcela Mínima (R$)
              </label>
              <input
                id="debt-min"
                type="text"
                inputMode="decimal"
                pattern="[0-9]+([.,][0-9]+)?"
                title="Informe a parcela mínima, ex.: 150,00"
                value={newDebtMin}
                onChange={(e) => {
                  setNewDebtMin(e.target.value);
                  if (debtFormError) setDebtFormError(null);
                }}
                placeholder="150,00"
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
              />
            </div>
            <div>
              <button
                type="submit"
                className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Cadastrar Dívida
              </button>
            </div>
          </div>
          {debtFormError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {debtFormError}
            </p>
          )}
        </form>

        {sortedDebts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhuma dívida ativa cadastrada. Parabéns! Caso tenha algum financiamento ou empréstimo, adicione acima para traçar seu plano de ataque.
          </p>
        ) : (
          <div className="space-y-5">
            {/* Simulador Completo de Quitação: Avalanche vs Bola de Neve */}
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Simulador Comparativo de Quitação (Avalanche vs. Bola de Neve)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Simula mês a mês com juros compostos e reaplicação automática das parcelas liberadas.
                  </p>
                </div>
                <label htmlFor="debt-extra-budget" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 shrink-0">
                  <span>Aporte Extra Mensal (R$):</span>
                  <input
                    id="debt-extra-budget"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+([.,][0-9]+)?"
                    title="Aporte extra mensal, ex.: 100,00"
                    min="0"
                    step="50"
                    value={extraDebtBudget}
                    onChange={(e) => setExtraDebtBudget(Math.max(0, parseDecimalBR(e.target.value) || 0))}
                    className="w-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono tabular-nums text-right text-slate-900 dark:text-white privacy-val"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className={`border rounded-xl p-4 space-y-2 ${
                    debtStrategy === 'avalanche'
                      ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Método Avalanche (Maior Juros Primeiro)
                    </span>
                    {interestDiff > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                        Mais econômico
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Prazo</span>
                      <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white">
                        {avalancheSim.months} meses
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Juros Totais</span>
                      <strong className="font-mono tabular-nums text-sm text-rose-600 dark:text-rose-400 privacy-val">
                        {fmtBRL(avalancheSim.totalInterestPaid)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Total Pago</span>
                      <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white privacy-val">
                        {fmtBRL(avalancheSim.totalPaid)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div
                  className={`border rounded-xl p-4 space-y-2 ${
                    debtStrategy === 'snowball'
                      ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Bola de Neve (Menor Saldo Primeiro)
                    </span>
                    {interestDiff < 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                        Mais econômico
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Prazo</span>
                      <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white">
                        {snowballSim.months} meses
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Juros Totais</span>
                      <strong className="font-mono tabular-nums text-sm text-rose-600 dark:text-rose-400 privacy-val">
                        {fmtBRL(snowballSim.totalInterestPaid)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Total Pago</span>
                      <strong className="font-mono tabular-nums text-sm text-slate-900 dark:text-white privacy-val">
                        {fmtBRL(snowballSim.totalPaid)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Estratégia ativa:{' '}
                  <strong>{debtStrategy === 'avalanche' ? 'Avalanche' : 'Bola de Neve'}</strong> (quitação estimada em{' '}
                  <strong className="font-mono tabular-nums">{activeSim.months} meses</strong>)
                </span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 privacy-val">
                  Economia estimada em juros:{' '}
                  <strong className="font-mono tabular-nums">{fmtBRL(interestSavings)}</strong>
                  {interestDiff > 0
                    ? ' (a favor do Avalanche)'
                    : interestDiff < 0
                    ? ' (a favor da Bola de Neve)'
                    : ' (empate entre estratégias)'}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {sortedDebts.map((debt, idx) => {
                const custoJurosMes = (debt.saldoDevedor * debt.taxaJurosMensal) / 100;
                return (
                  <div key={debt.id} className="py-3.5 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {idx + 1}º Prioridade: {debt.nome}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 mx-2" aria-hidden="true">·</span>
                        <span className="text-rose-600 dark:text-rose-400 font-medium privacy-val">
                          Taxa: {debt.taxaJurosMensal}% a.m. (~<span className="font-mono tabular-nums">{fmtBRL(custoJurosMes)}</span>/mês só de juros)
                        </span>
                        {debt.parcelaMinima > 0 && (
                          <>
                            <span className="text-slate-600 dark:text-slate-400 mx-2" aria-hidden="true">·</span>
                            <span className="text-slate-600 dark:text-slate-400 privacy-val">
                              Parcela mín.: <span className="font-mono tabular-nums">{fmtBRL(debt.parcelaMinima)}</span>
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2">
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white privacy-val">
                          {fmtBRL(debt.saldoDevedor)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            editingDebtId === debt.id ? setEditingDebtId(null) : startEditDebt(debt)
                          }
                          aria-label={`Editar dívida ${debt.nome}`}
                          className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Editar Dívida</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDebt(debt.id)}
                          aria-label={`Remover dívida ${debt.nome}`}
                          className="min-h-[44px] min-w-[44px] p-2 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {editingDebtId === debt.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveDebt(debt);
                        }}
                        className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div>
                            <label
                              htmlFor={`edit-debt-name-${debt.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Nome da Dívida
                            </label>
                            <input
                              id={`edit-debt-name-${debt.id}`}
                              type="text"
                              value={editDebtName}
                              onChange={(e) => {
                                setEditDebtName(e.target.value);
                                if (editDebtError) setEditDebtError(null);
                              }}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-debt-balance-${debt.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Saldo Devedor (R$)
                            </label>
                            <input
                              id={`edit-debt-balance-${debt.id}`}
                              type="text"
                              inputMode="decimal"
                              pattern="[0-9]+([.,][0-9]+)?"
                              title="Informe o saldo devedor, ex.: 2500,00"
                              min="0"
                              step="0.01"
                              value={editDebtBalance}
                              onChange={(e) => {
                                setEditDebtBalance(e.target.value);
                                if (editDebtError) setEditDebtError(null);
                              }}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-debt-rate-${debt.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Taxa Mensal (% a.m.)
                            </label>
                            <input
                              id={`edit-debt-rate-${debt.id}`}
                              type="text"
                              inputMode="decimal"
                              pattern="[0-9]+([.,][0-9]+)?"
                              title="Informe a taxa mensal, ex.: 4,5"
                              min="0"
                              step="0.1"
                              value={editDebtRate}
                              onChange={(e) => {
                                setEditDebtRate(e.target.value);
                                if (editDebtError) setEditDebtError(null);
                              }}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-debt-min-${debt.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Parcela Mínima (R$)
                            </label>
                            <input
                              id={`edit-debt-min-${debt.id}`}
                              type="text"
                              inputMode="decimal"
                              pattern="[0-9]+([.,][0-9]+)?"
                              title="Informe a parcela mínima, ex.: 150,00"
                              min="0"
                              step="0.01"
                              value={editDebtMin}
                              onChange={(e) => {
                                setEditDebtMin(e.target.value);
                                if (editDebtError) setEditDebtError(null);
                              }}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
                            />
                          </div>
                        </div>

                        {editDebtError && (
                          <div
                            role="alert"
                            className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                          >
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{editDebtError}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDebtId(null)}
                            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancelar Edição
                          </button>
                          <button
                            type="submit"
                            className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Salvar Dívida
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
