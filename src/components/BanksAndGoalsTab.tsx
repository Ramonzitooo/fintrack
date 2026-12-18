import React, { useState } from 'react';
import { AppState, fmtBRL, formatMonthYear } from '../utils/storage';
import {
  addMoney,
  BankAccount,
  BR_DECIMAL_PATTERN,
  Caixinha,
  annualToMonthlyRate,
  calculateBudget503020,
  calculateCdiMonthlyYield,
  calculateFireProjection,
  calculateGoalMonthsCompound,
  generateFireWealthCurve,
  LedgerEntry,
  LedgerEntryType,
  MAX_SAFE_MONEY,
  parseDecimalBR,
  subMoney,
  sumMoney,
} from '../utils/financeMath';
import { DecimalInput } from './ui/DecimalInput';
import { PageHeader } from './ui/PageHeader';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Download,
  History,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Search,
  TrendingUp,
  Trash2,
  Upload,
} from 'lucide-react';

const LEDGER_TYPE_LABELS: Record<LedgerEntryType, string> = {
  despesa_paga: 'Despesa Paga',
  estorno: 'Estorno',
  pix: 'Transferência Pix',
  aporte_caixinha: 'Aporte Caixinha',
  resgate_caixinha: 'Resgate Caixinha',
  salario: 'Salário',
  receita_extra: 'Receita Extra',
};

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatShortMonthYear(comp: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(comp);
  if (!match) return comp;
  const monthIdx = Number(match[2]) - 1;
  return `${SHORT_MONTHS_PT[monthIdx]}/${match[1].slice(2)}`;
}

function formatLedgerTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return iso;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

function isLedgerTransfer(entry: LedgerEntry): boolean {
  return (
    entry.direcao === 'neutro' ||
    entry.tipo === 'pix' ||
    entry.tipo === 'aporte_caixinha' ||
    entry.tipo === 'resgate_caixinha'
  );
}

interface BanksViewProps {
  state: AppState;
  onOpenNewBank: () => void;
  onOpenPixTransfer: () => void;
  onAdjustBankBalance: (bankId: string) => void;
  onDeleteBank: (bankId: string) => void;
  onUpdateCdiRate: (newRate: number) => void;
  onUpdateBank?: (bank: BankAccount) => void;
  onExportLedgerCSV?: (entries: LedgerEntry[]) => void;
  onOpenImportStatement?: () => void;
}

export const BanksTab: React.FC<BanksViewProps> = ({
  state,
  onOpenNewBank,
  onOpenPixTransfer,
  onAdjustBankBalance,
  onDeleteBank,
  onUpdateCdiRate,
  onUpdateBank,
  onExportLedgerCSV,
  onOpenImportStatement,
}) => {
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [editBankName, setEditBankName] = useState('');
  const [editBankType, setEditBankType] = useState<BankAccount['tipo']>('Conta Digital');
  const [editBankRende, setEditBankRende] = useState(true);
  const [editBankPctCdi, setEditBankPctCdi] = useState('100');
  const [editBankError, setEditBankError] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'entrada' | 'saida' | 'transferencia'>(
    'all'
  );
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerAccountFilter, setLedgerAccountFilter] = useState('all');
  const [ledgerVisibleCount, setLedgerVisibleCount] = useState(25);

  const startEditBank = (b: BankAccount) => {
    setEditingBankId(b.id);
    setEditBankName(b.nome);
    setEditBankType(b.tipo);
    setEditBankRende(Boolean(b.rendeJuros));
    setEditBankPctCdi(String(b.pctCDI ?? 100));
    setEditBankError(null);
  };

  const handleSaveBank = (b: BankAccount) => {
    const trimmed = editBankName.trim();
    if (!trimmed) {
      setEditBankError(
        'Não foi possível salvar a conta. O nome da instituição está em branco. Informe um nome identificador (ex: Nubank, Itaú) e tente novamente.'
      );
      return;
    }
    const parsedPct = editBankRende ? parseDecimalBR(editBankPctCdi) : 0;
    if (editBankRende && (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 1000)) {
      setEditBankError(
        'Não foi possível salvar a conta. O percentual do CDI informado deve estar entre 0% e 1.000% (ex: 100 para 100% do CDI).'
      );
      return;
    }
    onUpdateBank?.({
      ...b,
      nome: trimmed,
      tipo: editBankType,
      rendeJuros: editBankRende,
      pctCDI: editBankRende ? parsedPct : 0,
    });
    setEditingBankId(null);
    setEditBankError(null);
  };

  const cdiAnual = state.configuracoes.taxaCdiAnual ?? 10.75;
  const totalBancos = sumMoney(state.bancos.map((b) => b.saldo || 0));

  let totalRendendo = 0;
  let totalParado = 0;
  let rendimentoBrutoMes = 0;
  let rendimentoLiquidoMes = 0;

  state.bancos.forEach((b) => {
    if (b.rendeJuros) {
      totalRendendo = addMoney(totalRendendo, b.saldo);
      const y = calculateCdiMonthlyYield(b.saldo, b.pctCDI ?? 100, cdiAnual, 17.5);
      rendimentoBrutoMes = addMoney(rendimentoBrutoMes, y.grossMonthly);
      rendimentoLiquidoMes = addMoney(rendimentoLiquidoMes, y.netMonthly);
    } else {
      totalParado = addMoney(totalParado, b.saldo);
    }
  });

  const pctRendendo =
    totalBancos > 0
      ? Math.max(0, Math.min(100, Math.round((totalRendendo / totalBancos) * 100)))
      : 0;

  const allLedgerEntries = state.movimentacoes || [];
  const ledgerAccountOptions = Array.from(
    new Set([
      ...state.bancos.map((b) => b.nome).filter(Boolean),
      ...allLedgerEntries.map((e) => e.contaNome).filter((n): n is string => Boolean(n)),
    ])
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const normalizedLedgerQuery = ledgerSearch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const filteredLedgerEntries = allLedgerEntries.filter((entry) => {
    if (ledgerFilter === 'entrada' && entry.direcao !== 'entrada') return false;
    if (ledgerFilter === 'saida' && entry.direcao !== 'saida') return false;
    if (ledgerFilter === 'transferencia' && !isLedgerTransfer(entry)) return false;
    if (ledgerAccountFilter !== 'all' && entry.contaNome !== ledgerAccountFilter) return false;
    if (normalizedLedgerQuery) {
      const haystack = `${entry.descricao} ${LEDGER_TYPE_LABELS[entry.tipo] || entry.tipo} ${entry.contaNome || ''} ${entry.competencia}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!haystack.includes(normalizedLedgerQuery)) return false;
    }
    return true;
  });

  const visibleLedgerEntries = filteredLedgerEntries.slice(0, ledgerVisibleCount);

  return (
    <div className="space-y-6 xl:space-y-8">
      <section aria-label="Contas e saldos" className="space-y-5">
        <PageHeader
          title="Contas e saldos"
          subtitle="Acompanhe saldos, rendimentos e transferências entre contas."
          actions={
            <div className="flex flex-col sm:items-end gap-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onOpenPixTransfer}
                  disabled={state.bancos.length < 2}
                  aria-describedby={state.bancos.length < 2 ? 'banks-transfer-hint' : undefined}
                  title={
                    state.bancos.length < 2
                      ? 'Cadastre pelo menos duas contas para transferir saldos entre elas.'
                      : undefined
                  }
                  className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Transferir entre contas</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNewBank}
                  className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Nova conta</span>
                </button>
              </div>
              {state.bancos.length < 2 && (
                <p
                  id="banks-transfer-hint"
                  className="text-xs text-slate-500 dark:text-slate-400"
                >
                  Cadastre pelo menos duas contas para transferir saldos entre elas.
                </p>
              )}
            </div>
          }
        />

        {/* Resumo de Liquidez e Parâmetro de Rendimento */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-center">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Saldo total
              </span>
              <div className="mt-1.5 font-mono tabular-nums text-2xl xl:text-3xl font-bold tracking-tight text-slate-900 dark:text-white privacy-val">
                {fmtBRL(totalBancos)}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block tabular-nums">
                {state.bancos.length}{' '}
                {state.bancos.length === 1 ? 'conta cadastrada' : 'contas cadastradas'}
              </span>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
              <div className="p-5 min-w-0">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Rendendo no CDI
                </span>
                <div className="mt-1.5 font-mono tabular-nums text-base xl:text-lg font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                  {fmtBRL(totalRendendo)}
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block tabular-nums">
                  {pctRendendo}% do saldo total
                </span>
              </div>

              <div className="p-5 min-w-0">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Saldo sem rendimento
                </span>
                <div className="mt-1.5 font-mono tabular-nums text-base xl:text-lg font-bold text-slate-700 dark:text-slate-200 privacy-val">
                  {fmtBRL(totalParado)}
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block">
                  Sem remuneração automática
                </span>
              </div>

              <div className="p-5 min-w-0">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Rendimento líquido estimado
                </span>
                <div className="mt-1.5 font-mono tabular-nums text-base xl:text-lg font-bold text-sky-700 dark:text-sky-400 privacy-val">
                  + {fmtBRL(rendimentoLiquidoMes)}/mês
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 block font-mono tabular-nums privacy-val">
                  Bruto: +{fmtBRL(rendimentoBrutoMes)}/mês
                </span>
              </div>
            </div>
          </div>

          <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Estimativa mensal baseada nos saldos atuais, na taxa CDI informada e no desconto estimado de 17,5% de IR.
            </p>
            <label
              htmlFor="banks-cdi-anual-input"
              className="min-h-[48px] sm:min-h-[44px] inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs shrink-0 self-start sm:self-auto"
            >
              <span className="text-slate-600 dark:text-slate-400 font-medium">CDI anual:</span>
              <DecimalInput
                id="banks-cdi-anual-input"
                value={cdiAnual}
                onValueChange={onUpdateCdiRate}
                max={1000}
                emptyAsZero
                ariaLabel="Taxa CDI Anual (%)"
                title="Informe a taxa CDI anual, ex.: 14,65"
                className="w-16 font-semibold text-right bg-transparent text-slate-900 dark:text-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              />
              <span className="text-slate-600 dark:text-slate-400">% a.a.</span>
            </label>
          </div>
        </div>
      </section>

      {/* Lista de Contas Cadastradas */}
      <section
        aria-labelledby="banks-accounts-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2
            id="banks-accounts-heading"
            className="text-lg leading-7 font-bold text-slate-900 dark:text-white"
          >
            Contas cadastradas
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {state.bancos.length}{' '}
            {state.bancos.length === 1 ? 'instituição' : 'instituições'}
          </span>
        </div>

        {state.bancos.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <Landmark className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhuma conta cadastrada
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Adicione suas contas correntes, contas digitais, corretoras ou dinheiro em espécie para acompanhar seus saldos e estimar rendimentos no CDI.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewBank}
              className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Nova conta</span>
            </button>
          </div>
        ) : (
          <ul
            aria-label="Lista de contas cadastradas"
            className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800"
          >
            {state.bancos.map((b) => {
              const fatia =
                totalBancos > 0
                  ? Math.max(0, Math.min(100, Math.round((b.saldo / totalBancos) * 100)))
                  : 0;
              const yieldInfo = b.rendeJuros
                ? calculateCdiMonthlyYield(b.saldo, b.pctCDI ?? 100, cdiAnual, 17.5)
                : { grossMonthly: 0, netMonthly: 0 };

              return (
                <li key={b.id} className="py-4">
                  <article aria-labelledby={`bank-name-${b.id}`} className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3
                            id={`bank-name-${b.id}`}
                            className="text-sm leading-5 font-bold text-slate-900 dark:text-white"
                          >
                            {b.nome}
                          </h3>
                          <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-400">{b.tipo}</span>
                          <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              b.rendeJuros
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {b.rendeJuros
                              ? `Rende ${b.pctCDI ?? 100}% do CDI`
                              : 'Sem rendimento automático'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Participação: <strong className="tabular-nums">{fatia}%</strong> ·{' '}
                          {b.rendeJuros ? (
                            <span className="font-mono tabular-nums privacy-val">
                              Rendimento líquido estimado: + {fmtBRL(yieldInfo.netMonthly)}/mês
                              (Bruto: + {fmtBRL(yieldInfo.grossMonthly)})
                            </span>
                          ) : (
                            'Disponível para uso imediato'
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 flex-wrap">
                        <span
                          className={`font-mono tabular-nums text-lg font-bold privacy-val ${
                            b.saldo < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {fmtBRL(b.saldo)}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onAdjustBankBalance(b.id)}
                            aria-label={`Ajustar saldo de ${b.nome}`}
                            className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center"
                          >
                            Ajustar saldo
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              editingBankId === b.id ? setEditingBankId(null) : startEditBank(b)
                            }
                            aria-label={`Editar conta ${b.nome}`}
                            title={`Editar conta ${b.nome}`}
                            className="min-h-[48px] min-w-[48px] sm:min-h-[44px] sm:min-w-[44px] xl:w-11 px-3 xl:px-0 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                          >
                            <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="xl:hidden">Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBank(b.id)}
                            aria-label={`Remover conta ${b.nome}`}
                            title={`Remover conta ${b.nome}`}
                            className="min-h-[48px] min-w-[48px] sm:min-h-[44px] sm:min-w-[44px] xl:w-11 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {editingBankId === b.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveBank(b);
                        }}
                        className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                          <div>
                            <label
                              htmlFor={`edit-bank-name-${b.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Nome da Conta
                            </label>
                            <input
                              id={`edit-bank-name-${b.id}`}
                              type="text"
                              value={editBankName}
                              onChange={(e) => {
                                setEditBankName(e.target.value);
                                if (editBankError) setEditBankError(null);
                              }}
                              className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-bank-type-${b.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              Modalidade
                            </label>
                            <select
                              id={`edit-bank-type-${b.id}`}
                              value={editBankType}
                              onChange={(e) => setEditBankType(e.target.value as BankAccount['tipo'])}
                              className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                            >
                              <option value="Conta Digital">Conta Digital</option>
                              <option value="Conta Corrente">Conta Corrente</option>
                              <option value="Investimento">Investimento</option>
                              <option value="Dinheiro Físico">Dinheiro Físico</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-bank-cdi-${b.id}`}
                              className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                            >
                              % do CDI
                            </label>
                            <input
                              id={`edit-bank-cdi-${b.id}`}
                              type="text"
                              inputMode="decimal"
                              pattern={BR_DECIMAL_PATTERN}
                              title="Informe o percentual do CDI, ex.: 100"
                              disabled={!editBankRende}
                              value={editBankRende ? editBankPctCdi : '0'}
                              onChange={(e) => {
                                setEditBankPctCdi(e.target.value);
                                if (editBankError) setEditBankError(null);
                              }}
                              className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white disabled:opacity-50"
                            />
                          </div>

                          <div className="flex items-center min-h-[48px] sm:min-h-[44px]">
                            <label
                              htmlFor={`edit-bank-rende-${b.id}`}
                              className="min-h-[48px] sm:min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <input
                                id={`edit-bank-rende-${b.id}`}
                                type="checkbox"
                                checked={editBankRende}
                                onChange={(e) => setEditBankRende(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                              />
                              <span>Rende juros (CDI)</span>
                            </label>
                          </div>
                        </div>

                        {editBankError && (
                          <div
                            role="alert"
                            className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                          >
                            <AlertTriangle
                              className="w-4 h-4 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{editBankError}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingBankId(null)}
                            className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancelar Edição
                          </button>
                          <button
                            type="submit"
                            className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Salvar Conta
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* EXTRATO DE MOVIMENTAÇÕES RECENTES */}
      <section
        aria-labelledby="banks-ledger-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <History className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Registro local</span>
            </div>
            <h2
              id="banks-ledger-heading"
              className="text-lg font-bold text-slate-900 dark:text-white mt-0.5"
            >
              Extrato de movimentações
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pagamentos, estornos, salários, transferências e aportes registrados no aplicativo.
            </p>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-2.5">
            {(onExportLedgerCSV || onOpenImportStatement) && (
              <div className="flex flex-wrap items-center gap-2">
                {onOpenImportStatement && (
                  <button
                    type="button"
                    onClick={onOpenImportStatement}
                    className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Importar OFX / CSV</span>
                  </button>
                )}
                {onExportLedgerCSV && (
                  <button
                    type="button"
                    onClick={() => onExportLedgerCSV(filteredLedgerEntries)}
                    disabled={filteredLedgerEntries.length === 0}
                    className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Exportar Extrato CSV</span>
                  </button>
                )}
              </div>
            )}
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filtrar movimentações do extrato"
            >
              {(
                [
                  { id: 'all', label: `Todas (${allLedgerEntries.length})` },
                  {
                    id: 'entrada',
                    label: `Entradas (${allLedgerEntries.filter((e) => e.direcao === 'entrada').length})`,
                  },
                  {
                    id: 'saida',
                    label: `Saídas (${allLedgerEntries.filter((e) => e.direcao === 'saida').length})`,
                  },
                  {
                    id: 'transferencia',
                    label: `Transferências (${allLedgerEntries.filter((e) => isLedgerTransfer(e)).length})`,
                  },
                ] as const
              ).map((pill) => {
                const active = ledgerFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setLedgerFilter(pill.id);
                      setLedgerVisibleCount(25);
                    }}
                    className={`min-h-[48px] sm:min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {allLedgerEntries.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label className="relative flex-1 min-w-0">
              <span className="sr-only">Buscar movimentações no extrato</span>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={ledgerSearch}
                onChange={(e) => {
                  setLedgerSearch(e.target.value);
                  setLedgerVisibleCount(25);
                }}
                placeholder="Buscar por descrição, conta ou mês..."
                aria-label="Buscar movimentações no extrato"
                className="w-full min-h-[48px] sm:min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400"
              />
            </label>
            <select
              value={ledgerAccountFilter}
              onChange={(e) => {
                setLedgerAccountFilter(e.target.value);
                setLedgerVisibleCount(25);
              }}
              aria-label="Filtrar extrato por conta"
              className="min-h-[48px] sm:min-h-[44px] sm:w-56 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="all">Todas as contas</option>
              {ledgerAccountOptions.map((accountName) => (
                <option key={accountName} value={accountName}>
                  {accountName}
                </option>
              ))}
            </select>
          </div>
        )}

        {allLedgerEntries.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <History className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhuma movimentação registrada ainda
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Cada pagamento de despesa, transferência entre contas, recebimento de salário ou aporte em meta aparecerá aqui para conferência.
              </p>
            </div>
            {state.bancos.length >= 2 ? (
              <button
                type="button"
                onClick={onOpenPixTransfer}
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Transferir entre contas</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewBank}
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Nova conta</span>
              </button>
            )}
          </div>
        ) : filteredLedgerEntries.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Nenhuma movimentação encontrada para este filtro
            </p>
            <button
              type="button"
              onClick={() => {
                setLedgerFilter('all');
                setLedgerSearch('');
                setLedgerAccountFilter('all');
                setLedgerVisibleCount(25);
              }}
              className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Limpar filtro
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <ul
              aria-label="Movimentações registradas"
              className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800"
            >
              {visibleLedgerEntries.map((entry) => {
              const isIn = entry.direcao === 'entrada';
              const isOut = entry.direcao === 'saida';
              return (
                <li
                  key={entry.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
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
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {entry.descricao}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isIn
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : isOut
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                              : 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                          }`}
                        >
                          {LEDGER_TYPE_LABELS[entry.tipo] || entry.tipo}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatLedgerTimestamp(entry.timestamp)}
                        {entry.contaNome ? ` · Conta: ${entry.contaNome}` : ''}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`font-mono tabular-nums text-base font-bold shrink-0 privacy-val ${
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
                </li>
              );
            })}
            </ul>
            {filteredLedgerEntries.length > ledgerVisibleCount && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <span
                  aria-live="polite"
                  className="text-slate-600 dark:text-slate-400 tabular-nums"
                >
                  Exibindo {visibleLedgerEntries.length} de {filteredLedgerEntries.length} movimentações
                </span>
                <button
                  type="button"
                  onClick={() => setLedgerVisibleCount((count) => count + 25)}
                  className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Carregar mais movimentações
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

interface GoalsViewProps {
  state: AppState;
  privacyMode?: boolean;
  onOpenNewGoal: () => void;
  onOpenFireModal: () => void;
  onOpenAporteModal: (caixinhaId: string) => void;
  onOpenWithdrawModal: (caixinhaId: string) => void;
  onDeleteGoal: (caixinhaId: string) => void;
  onUpdateFireParams: (swrPct: number, realReturnPct: number) => void;
  onUpdateGoal?: (goal: Caixinha) => void;
  onRecordPatrimonySnapshot?: () => void;
  onDeletePatrimonySnapshot?: (competencia: string) => void;
}

export const GoalsTab: React.FC<GoalsViewProps> = ({
  state,
  privacyMode = false,
  onOpenNewGoal,
  onOpenFireModal,
  onOpenAporteModal,
  onOpenWithdrawModal,
  onDeleteGoal,
  onUpdateFireParams,
  onUpdateGoal,
  onRecordPatrimonySnapshot,
  onDeletePatrimonySnapshot,
}) => {
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalName, setEditGoalName] = useState('');
  const [editGoalMeta, setEditGoalMeta] = useState('');
  const [editGoalAporte, setEditGoalAporte] = useState('');
  const [editGoalPctCdi, setEditGoalPctCdi] = useState('100');
  const [editGoalInstituicao, setEditGoalInstituicao] = useState('');
  const [editGoalError, setEditGoalError] = useState<string | null>(null);
  const [extraFireMonthly, setExtraFireMonthly] = useState<number>(0);
  const [showAllPatrimonyHistory, setShowAllPatrimonyHistory] = useState<boolean>(false);

  const startEditGoal = (cx: Caixinha) => {
    setEditingGoalId(cx.id);
    setEditGoalName(cx.nome);
    setEditGoalMeta(String(cx.meta ?? 0));
    setEditGoalAporte(String(cx.aporteMensal ?? 0));
    setEditGoalPctCdi(String(cx.pctCDI ?? 100));
    setEditGoalInstituicao(cx.instituicao || '');
    setEditGoalError(null);
  };

  const handleSaveGoal = (cx: Caixinha) => {
    const nome = editGoalName.trim();
    const meta = parseDecimalBR(editGoalMeta);
    const aporteMensal = parseDecimalBR(editGoalAporte);
    const pctCDI = parseDecimalBR(editGoalPctCdi);
    const instituicao = editGoalInstituicao.trim();

    if (!nome) {
      setEditGoalError(
        'Não foi possível salvar a caixinha. O título da meta está em branco. Informe um nome objetivo (ex: Reserva de Emergência) e tente novamente.'
      );
      return;
    }
    if (!Number.isFinite(meta) || meta < 0 || meta > MAX_SAFE_MONEY) {
      setEditGoalError(
        'Não foi possível salvar a caixinha. O valor da meta financeira é inválido ou excede o limite permitido.'
      );
      return;
    }
    if (!Number.isFinite(aporteMensal) || aporteMensal < 0 || aporteMensal > MAX_SAFE_MONEY) {
      setEditGoalError(
        'Não foi possível salvar a caixinha. O valor do aporte mensal é inválido ou excede o limite permitido.'
      );
      return;
    }
    if (!Number.isFinite(pctCDI) || pctCDI < 0 || pctCDI > 1000) {
      setEditGoalError(
        'Não foi possível salvar a caixinha. O percentual do CDI deve ficar entre 0% e 1.000% (ex: 100 para 100% do CDI).'
      );
      return;
    }

    onUpdateGoal?.({
      ...cx,
      nome,
      meta,
      aporteMensal,
      pctCDI,
      instituicao: instituicao || cx.instituicao,
    });
    setEditingGoalId(null);
    setEditGoalError(null);
  };

  const despesasMes = state.despesasPorMes[state.competenciaAtual] || [];
  const totalAportes = sumMoney(state.caixinhas.map((c) => c.aporteMensal || 0));
  const budget = calculateBudget503020(state.salario.liquido, despesasMes, totalAportes);
  const custoEssencial =
    budget.essentialsTotal > 0
      ? budget.essentialsTotal
      : sumMoney(despesasMes.map((d) => d.valor || 0));

  const caixinhasFire = state.caixinhas.filter((c) => c.tipo === 'aposentadoria');
  const cxFire = caixinhasFire[0];
  const saldoFireTotal = sumMoney(caixinhasFire.map((c) => c.saldo || 0));
  const aporteFireTotal = sumMoney(caixinhasFire.map((c) => c.aporteMensal || 0));
  const swrPct = state.configuracoes.swrAnualPct ?? 4.0;
  const realReturnPct = state.configuracoes.jurosReaisAnualPct ?? 5.0;

  const fireMath = calculateFireProjection(
    saldoFireTotal,
    aporteFireTotal,
    custoEssencial,
    swrPct,
    realReturnPct
  );

  // Curva de Evolução Patrimonial FIRE de 20 Anos
  const fireCurvePoints = generateFireWealthCurve({
    currentPatrimony: saldoFireTotal,
    monthlyContribution: aporteFireTotal,
    annualRealRatePct: realReturnPct,
    years: 20,
  });
  const pointYear20 = fireCurvePoints[fireCurvePoints.length - 1] ?? {
    year: 20,
    totalInvested: saldoFireTotal,
    totalCompound: saldoFireTotal,
  };
  const jurosReaisGanhos20a = Math.max(
    0,
    subMoney(pointYear20.totalCompound, pointYear20.totalInvested)
  );

  const safeExtraFireMonthly =
    Number.isFinite(extraFireMonthly) && extraFireMonthly > 0
      ? Math.min(MAX_SAFE_MONEY, Math.max(0, extraFireMonthly))
      : 0;
  const hasFireSimulation = safeExtraFireMonthly > 0;
  const simulatedAporteFire = hasFireSimulation
    ? Math.min(MAX_SAFE_MONEY, addMoney(aporteFireTotal, safeExtraFireMonthly))
    : aporteFireTotal;
  const simFireMath = hasFireSimulation
    ? calculateFireProjection(
        saldoFireTotal,
        simulatedAporteFire,
        custoEssencial,
        swrPct,
        realReturnPct
      )
    : fireMath;
  const simFireCurvePoints = hasFireSimulation
    ? generateFireWealthCurve({
        currentPatrimony: saldoFireTotal,
        monthlyContribution: simulatedAporteFire,
        annualRealRatePct: realReturnPct,
        years: 20,
      })
    : [];
  const simPointYear20 =
    hasFireSimulation && simFireCurvePoints.length > 0
      ? simFireCurvePoints[simFireCurvePoints.length - 1]
      : pointYear20;
  const yearsAnticipated =
    hasFireSimulation && fireMath.yearsToFire !== null && simFireMath.yearsToFire !== null
      ? Math.max(0, Math.round((fireMath.yearsToFire - simFireMath.yearsToFire) * 10) / 10)
      : null;
  const extraWealth20y = hasFireSimulation
    ? Math.max(0, subMoney(simPointYear20.totalCompound, pointYear20.totalCompound))
    : 0;

  // Geometria SVG Responsiva para a Curva FIRE
  const svgW = 720;
  const svgH = 250;
  const padLeft = 20;
  const padRight = 20;
  const padTop = 22;
  const padBottom = 34;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const rawMaxY = Math.max(
    pointYear20.totalCompound,
    simPointYear20.totalCompound,
    fireMath.targetPatrimony,
    saldoFireTotal,
    1000
  );
  const maxChartY = rawMaxY * 1.08;

  const toChartX = (year: number) => padLeft + (year / 20) * plotW;
  const toChartY = (val: number) =>
    padTop + plotH - (Math.max(0, Math.min(val, maxChartY)) / maxChartY) * plotH;

  const compoundLinePath = fireCurvePoints
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${toChartX(pt.year).toFixed(1)} ${toChartY(
          pt.totalCompound
        ).toFixed(1)}`
    )
    .join(' ');
  const simLinePath =
    hasFireSimulation && simFireCurvePoints.length > 0
      ? simFireCurvePoints
          .map(
            (pt, i) =>
              `${i === 0 ? 'M' : 'L'} ${toChartX(pt.year).toFixed(1)} ${toChartY(
                pt.totalCompound
              ).toFixed(1)}`
          )
          .join(' ')
      : '';
  const compoundAreaPath = `${compoundLinePath} L ${toChartX(20).toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${toChartX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const investedLinePath = fireCurvePoints
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${toChartX(pt.year).toFixed(1)} ${toChartY(
          pt.totalInvested
        ).toFixed(1)}`
    )
    .join(' ');

  const targetLineY =
    fireMath.targetPatrimony > 0 ? toChartY(fireMath.targetPatrimony) : null;

  const fireChartAriaLabel = `Gráfico de evolução patrimonial FIRE em 20 anos com juros reais de ${realReturnPct}% ao ano. Compara a curva com juros compostos versus apenas os aportes saídos do bolso e a linha da meta patrimonial FIRE${
    hasFireSimulation
      ? privacyMode
        ? ', incluindo simulação com aporte extra mensal (valor oculto pelo modo privacidade)'
        : `, incluindo simulação com aporte extra de ${fmtBRL(safeExtraFireMonthly)} por mês`
      : ''
  }.`;

  const cdiAnual = state.configuracoes.taxaCdiAnual ?? 10.75;
  const monthlyNetCdiRate = annualToMonthlyRate(cdiAnual) * 0.825;
  const caixinhasComuns = state.caixinhas.filter((c) => c.tipo !== 'aposentadoria');

  return (
    <div className="space-y-6">
      {/* SUPER-CAIXINHA FIRE (INDEPENDÊNCIA FINANCEIRA) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <PageHeader
          eyebrow={`Acumulação Perpétua (Estratégia FIRE) · Custódia: ${cxFire?.instituicao || 'Tesouro IPCA+ / Corretora'}`}
          title={cxFire ? cxFire.nome : 'Independência Financeira & Aposentadoria (FIRE)'}
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              {cxFire && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAporteModal(cxFire.id)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Fazer Aporte</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWithdrawModal(cxFire.id)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Resgatar Saldo
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onOpenFireModal}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Configurar Plano FIRE
              </button>
            </div>
          }
        />

        {/* Parâmetros SWR e Juros Reais Ajustáveis */}
        <div className="flex flex-wrap items-center gap-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Premissas Matemáticas:
          </span>
          <label
            htmlFor="fire-swr-select"
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400"
          >
            <span>Taxa Segura de Retirada (SWR):</span>
            <select
              id="fire-swr-select"
              value={swrPct}
              onChange={(e) => onUpdateFireParams(parseFloat(e.target.value), realReturnPct)}
              className="min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-white"
            >
              <option value="3.5">3,5% a.a. (Conservadora)</option>
              <option value="4">4,0% a.a. (Regra dos 4% Trinity)</option>
              <option value="4.5">4,5% a.a. (Moderada Brasil)</option>
            </select>
          </label>
          <label
            htmlFor="fire-real-return-select"
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400"
          >
            <span>Juros Reais Acima da Inflação:</span>
            <select
              id="fire-real-return-select"
              value={realReturnPct}
              onChange={(e) => onUpdateFireParams(swrPct, parseFloat(e.target.value))}
              className="min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-white"
            >
              <option value="4">4,0% a.a. real</option>
              <option value="5">5,0% a.a. real (IPCA+5%)</option>
              <option value="6">6,0% a.a. real (IPCA+6%)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Saldo Acumulado FIRE
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white privacy-val">
              {fmtBRL(saldoFireTotal)}
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 mt-1 block font-mono tabular-nums privacy-val">
              Aporte atual: {fmtBRL(aporteFireTotal)}/mês
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Patrimônio Alvo FIRE
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
              {fmtBRL(fireMath.targetPatrimony)}
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 mt-1 block font-mono tabular-nums privacy-val">
              Para cobrir {fmtBRL(custoEssencial)}/mês essenciais
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Tempo até a Liberdade
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-sky-700 dark:text-sky-400">
              {fireMath.yearsToFire !== null ? `${fireMath.yearsToFire} anos` : '--'}
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 mt-1 block">
              {fireMath.yearsSavedWithExtra100 > 0
                ? `+R$ 100/mês antecipa em ${fireMath.yearsSavedWithExtra100} anos`
                : 'Com capitalização real composta'}
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Renda Passiva Hoje
            </span>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
              {fmtBRL(fireMath.currentSafeMonthlyIncome)}/mês
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 mt-1 block">
              Sem nunca esgotar o principal
            </span>
          </div>
        </div>

        {/* GRÁFICO SVG DE CURVA DE EVOLUÇÃO PATRIMONIAL & FIRE (20 ANOS) */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 bg-slate-50/50 dark:bg-slate-800/30 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <TrendingUp
                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Curva de Evolução Patrimonial & Meta FIRE (Horizonte de 20 Anos)</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Efeito exponencial dos juros reais compostos ({realReturnPct}% a.a. acima da inflação) frente ao esforço linear de aportes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-1 rounded-full bg-emerald-600 dark:bg-emerald-400 inline-block"
                  aria-hidden="true"
                />
                <span>Com Juros Compostos</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 border-t-2 border-dashed border-slate-500 dark:border-slate-400 inline-block"
                  aria-hidden="true"
                />
                <span>Apenas Aportes do Bolso</span>
              </span>
              {fireMath.targetPatrimony > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-0.5 border-t-2 border-dashed border-sky-600 dark:border-sky-400 inline-block"
                    aria-hidden="true"
                  />
                  <span>Meta FIRE</span>
                </span>
              )}
              {hasFireSimulation && (
                <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <span
                    className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 dark:border-amber-400 inline-block"
                    aria-hidden="true"
                  />
                  <span className="privacy-val">
                    Simulado (+{fmtBRL(safeExtraFireMonthly)}/mês)
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Simulador de Aporte Extra FIRE */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Atalhos de aporte extra mensal no plano FIRE">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mr-1">
                  Simular aporte extra mensal:
                </span>
                {[0, 200, 500, 1000].map((preset) => {
                  const isActive = safeExtraFireMonthly === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setExtraFireMonthly(preset)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-amber-700 text-white dark:bg-amber-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset === 0 ? 'Sem extra' : `+ ${fmtBRL(preset)}`}
                    </button>
                  );
                })}
              </div>

              <label
                htmlFor="fire-extra-monthly-input"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs shrink-0"
              >
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Outro valor (+R$):
                </span>
                <DecimalInput
                  id="fire-extra-monthly-input"
                  value={safeExtraFireMonthly}
                  onValueChange={setExtraFireMonthly}
                  max={MAX_SAFE_MONEY}
                  emptyAsZero
                  privacy
                  placeholder="0,00"
                  ariaLabel="Aporte extra mensal simulado em reais"
                  className="w-24 text-right font-semibold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                />
              </label>
            </div>

            {hasFireSimulation && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs">
                <div className="space-y-1 text-amber-950 dark:text-amber-100">
                  <p className="font-semibold">
                    Com aporte simulado de{' '}
                    <span className="font-mono tabular-nums privacy-val">
                      {fmtBRL(simulatedAporteFire)}/mês
                    </span>
                    :
                  </p>
                  <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
                    {simFireMath.yearsToFire !== null
                      ? yearsAnticipated !== null && yearsAnticipated > 0
                        ? `Você antecipa a independência em ${yearsAnticipated} ano(s) (${simFireMath.yearsToFire} anos no total)`
                        : fireMath.yearsToFire === null
                          ? `Passa a atingir a meta FIRE em ${simFireMath.yearsToFire} ano(s)`
                          : `Tempo estimado até a meta: ${simFireMath.yearsToFire} ano(s)`
                      : 'Informe custos essenciais ou aporte maior para calcular o prazo'}
                    {' · '}
                    <span className="font-mono tabular-nums font-bold privacy-val">
                      +{fmtBRL(extraWealth20y)}
                    </span>{' '}
                    em 20 anos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (cxFire && onUpdateGoal) {
                      onUpdateGoal({
                        ...cxFire,
                        aporteMensal: Math.min(
                          MAX_SAFE_MONEY,
                          addMoney(cxFire.aporteMensal || 0, safeExtraFireMonthly)
                        ),
                      });
                      setExtraFireMonthly(0);
                    } else {
                      onOpenFireModal();
                    }
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Aplicar Aporte no Plano
                </button>
              </div>
            )}
          </div>

          <div className="w-full overflow-hidden rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2 sm:p-3">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label={fireChartAriaLabel}
              className="w-full h-auto"
            >
              <defs>
                <linearGradient id="fireCompoundAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Linhas horizontais de referência */}
              {[0, 0.33, 0.66, 1].map((ratio) => {
                const y = padTop + plotH - ratio * plotH;
                return (
                  <line
                    key={ratio}
                    x1={padLeft}
                    y1={y}
                    x2={svgW - padRight}
                    y2={y}
                    strokeWidth="1"
                    className="stroke-slate-100 dark:stroke-slate-800"
                  />
                );
              })}

              {/* Linha horizontal da Meta FIRE */}
              {targetLineY !== null && (
                <g>
                  <line
                    x1={padLeft}
                    y1={targetLineY}
                    x2={svgW - padRight}
                    y2={targetLineY}
                    stroke="#0284c7"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                  />
                  <text
                    x={svgW - padRight - 4}
                    y={Math.max(14, targetLineY - 6)}
                    textAnchor="end"
                    className="fill-sky-700 dark:fill-sky-400 text-[11px] font-bold"
                  >
                    Meta FIRE
                  </text>
                </g>
              )}

              {/* Área e Linha Com Juros Compostos */}
              <path d={compoundAreaPath} fill="url(#fireCompoundAreaGrad)" />
              <path
                d={investedLinePath}
                fill="none"
                stroke="#64748b"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              {simLinePath && (
                <path
                  d={simLinePath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="2.5"
                  strokeDasharray="8 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <path
                d={compoundLinePath}
                fill="none"
                stroke="#059669"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Marcadores em Ano 0, 5, 10, 15, 20 */}
              {[0, 5, 10, 15, 20].map((yr) => {
                const pt = fireCurvePoints[yr];
                if (!pt) return null;
                const cx = toChartX(yr);
                const cy = toChartY(pt.totalCompound);
                return (
                  <g key={yr}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r="4"
                      fill="#059669"
                      className="stroke-white dark:stroke-slate-900"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={svgH - 10}
                      textAnchor={yr === 0 ? 'start' : yr === 20 ? 'end' : 'middle'}
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium tabular-nums"
                    >
                      {yr === 0 ? 'Hoje' : `${yr} anos`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Cards Resumo do Rodapé da Curva FIRE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                Apenas Aportes do Bolso (20 anos)
              </span>
              <span className="font-mono tabular-nums text-base font-bold text-slate-800 dark:text-slate-200 privacy-val mt-0.5 block">
                {fmtBRL(pointYear20.totalInvested)}
              </span>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 p-3.5">
              <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 block">
                Projeção com Juros Compostos (20 anos)
              </span>
              <span className="font-mono tabular-nums text-base font-extrabold text-emerald-700 dark:text-emerald-400 privacy-val mt-0.5 block">
                {fmtBRL(pointYear20.totalCompound)}
              </span>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                Multiplicação Exclusiva dos Juros
              </span>
              <span className="font-mono tabular-nums text-base font-bold text-sky-700 dark:text-sky-400 privacy-val mt-0.5 block">
                + {fmtBRL(jurosReaisGanhos20a)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* CAIXINHAS DE EMERGÊNCIA & METAS DE CURTO/MÉDIO PRAZO */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Caixinhas de Reserva de Emergência & Metas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare o tempo linear (sem juros) com o tempo real acelerado pelos juros compostos do CDI.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewGoal}
            className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Criar Nova Caixinha</span>
          </button>
        </div>

        {caixinhasComuns.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <PiggyBank className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {state.caixinhas.length === 0
                  ? 'Nenhuma caixinha ou reserva cadastrada'
                  : 'Nenhuma caixinha de emergência ou curto prazo criada'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Separe sua Reserva de Emergência (idealmente 6 meses de gastos essenciais) e objetivos específicos para acompanhar o ganho real de tempo gerado pelo CDI.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewGoal}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Criar Primeira Caixinha</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            {caixinhasComuns.map((cx) => {
              const pct =
                cx.meta > 0
                  ? Math.max(0, Math.min(100, Math.round((cx.saldo / cx.meta) * 100)))
                  : 0;
              const cxMonthlyRate = monthlyNetCdiRate * ((cx.pctCDI ?? 100) / 100);
              const math = calculateGoalMonthsCompound(
                cx.saldo,
                cx.meta,
                cx.aporteMensal,
                cxMonthlyRate
              );

              return (
                <div key={cx.id} className="py-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {cx.nome}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          {cx.instituicao}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums privacy-val">
                          Aporte: {fmtBRL(cx.aporteMensal)}/mês
                        </span>
                      </div>

                      {cx.meta > 0 && (
                        <div className="max-w-md space-y-1">
                          <div
                            className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden"
                            role="progressbar"
                            aria-label={`Progresso de ${cx.nome}`}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums privacy-val gap-2 flex-wrap">
                            <span>
                              {pct}% da meta ({fmtBRL(cx.meta)})
                            </span>
                            {cx.saldo < cx.meta && Number.isFinite(math.monthsCompound) && (
                              <span>
                                Com CDI: <strong>{math.monthsCompound} meses</strong> (
                                {Number.isFinite(math.monthsLinear)
                                  ? `Sem juros: ${math.monthsLinear}m`
                                  : 'Sem prazo (aporte R$ 0)'}{' '}
                                · Juros ganhos: +{fmtBRL(math.totalInterestEarned)})
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 flex-wrap">
                      <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white privacy-val">
                        {fmtBRL(cx.saldo)}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            editingGoalId === cx.id ? setEditingGoalId(null) : startEditGoal(cx)
                          }
                          aria-label={`Editar caixinha ${cx.nome}`}
                          className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Editar Meta</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAporteModal(cx.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center"
                        >
                          Fazer Aporte
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWithdrawModal(cx.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center"
                        >
                          Resgatar Saldo
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(cx.id)}
                          aria-label={`Remover meta ${cx.nome}`}
                          className="min-h-[44px] min-w-[44px] p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {editingGoalId === cx.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveGoal(cx);
                      }}
                      className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                        <div>
                          <label
                            htmlFor={`edit-goal-name-${cx.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Nome da Caixinha
                          </label>
                          <input
                            id={`edit-goal-name-${cx.id}`}
                            type="text"
                            value={editGoalName}
                            onChange={(e) => {
                              setEditGoalName(e.target.value);
                              if (editGoalError) setEditGoalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-goal-meta-${cx.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Meta (R$)
                          </label>
                          <input
                            id={`edit-goal-meta-${cx.id}`}
                            type="text"
                            inputMode="decimal"
                            pattern={BR_DECIMAL_PATTERN}
                            title="Informe a meta, ex.: 30000,00"
                            value={editGoalMeta}
                            onChange={(e) => {
                              setEditGoalMeta(e.target.value);
                              if (editGoalError) setEditGoalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-goal-aporte-${cx.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Aporte Mensal (R$)
                          </label>
                          <input
                            id={`edit-goal-aporte-${cx.id}`}
                            type="text"
                            inputMode="decimal"
                            pattern={BR_DECIMAL_PATTERN}
                            title="Informe o aporte mensal, ex.: 350,00"
                            value={editGoalAporte}
                            onChange={(e) => {
                              setEditGoalAporte(e.target.value);
                              if (editGoalError) setEditGoalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white privacy-val"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-goal-cdi-${cx.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            % do CDI
                          </label>
                          <input
                            id={`edit-goal-cdi-${cx.id}`}
                            type="text"
                            inputMode="decimal"
                            pattern={BR_DECIMAL_PATTERN}
                            title="Informe o percentual do CDI, ex.: 100"
                            value={editGoalPctCdi}
                            onChange={(e) => {
                              setEditGoalPctCdi(e.target.value);
                              if (editGoalError) setEditGoalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-goal-inst-${cx.id}`}
                            className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1"
                          >
                            Instituição
                          </label>
                          <input
                            id={`edit-goal-inst-${cx.id}`}
                            type="text"
                            value={editGoalInstituicao}
                            onChange={(e) => {
                              setEditGoalInstituicao(e.target.value);
                              if (editGoalError) setEditGoalError(null);
                            }}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {editGoalError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                        >
                          <AlertTriangle
                            className="w-4 h-4 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{editGoalError}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingGoalId(null)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancelar Edição
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Salvar Caixinha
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

      {/* Evolução Histórica do Patrimônio Líquido */}
      {(() => {
        const patrimonyHistory = [...(state.historicoPatrimonio || [])].sort((a, b) =>
          a.competencia.localeCompare(b.competencia)
        );
        const latestSnapshot =
          patrimonyHistory.length > 0 ? patrimonyHistory[patrimonyHistory.length - 1] : null;
        const prevSnapshot =
          patrimonyHistory.length >= 2 ? patrimonyHistory[patrimonyHistory.length - 2] : null;
        const patrimonyDelta =
          latestSnapshot && prevSnapshot
            ? subMoney(latestSnapshot.patrimonioLiquido, prevSnapshot.patrimonioLiquido)
            : null;
        const patrimonyDeltaPct =
          patrimonyDelta !== null && prevSnapshot && Math.abs(prevSnapshot.patrimonioLiquido) > 0.009
            ? (patrimonyDelta / Math.abs(prevSnapshot.patrimonioLiquido)) * 100
            : null;
        const historyDescending = [...patrimonyHistory].reverse();
        const visibleHistoryRows = showAllPatrimonyHistory
          ? historyDescending
          : historyDescending.slice(0, 12);

        const chartW = 720;
        const chartH = 220;
        const padL = 20;
        const padR = 20;
        const padT = 20;
        const padB = 34;
        const plotW = chartW - padL - padR;
        const plotH = chartH - padT - padB;

        const allChartValues = patrimonyHistory.flatMap((s) => [
          s.patrimonioLiquido,
          s.totalCaixinhas,
        ]);
        const rawMin = allChartValues.length > 0 ? Math.min(...allChartValues, 0) : 0;
        const rawMax = allChartValues.length > 0 ? Math.max(...allChartValues, 0) : 100;
        const span = Math.max(100, rawMax - rawMin);
        const minY = rawMin < 0 ? rawMin - span * 0.1 : 0;
        const maxY = rawMax > 0 ? rawMax + span * 0.1 : Math.max(100, minY + 100);
        const rangeY = Math.max(1, maxY - minY);

        const xAt = (idx: number) =>
          patrimonyHistory.length <= 1
            ? padL + plotW / 2
            : padL + (idx / (patrimonyHistory.length - 1)) * plotW;
        const yAt = (val: number) => padT + (1 - (val - minY) / rangeY) * plotH;

        const patrimonyLinePath =
          patrimonyHistory.length >= 2
            ? patrimonyHistory
                .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(s.patrimonioLiquido).toFixed(1)}`)
                .join(' ')
            : '';
        const baseAreaY = yAt(Math.max(minY, 0));
        const patrimonyAreaPath =
          patrimonyHistory.length >= 2
            ? `${patrimonyLinePath} L ${xAt(patrimonyHistory.length - 1).toFixed(1)} ${baseAreaY.toFixed(1)} L ${xAt(0).toFixed(1)} ${baseAreaY.toFixed(1)} Z`
            : '';
        const caixinhasLinePath =
          patrimonyHistory.length >= 2
            ? patrimonyHistory
                .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(s.totalCaixinhas).toFixed(1)}`)
                .join(' ')
            : '';

        const labelIndices = (() => {
          const total = patrimonyHistory.length;
          if (total <= 8) return patrimonyHistory.map((_, idx) => idx);
          const picks = new Set<number>([0, total - 1]);
          const steps = 5;
          for (let step = 1; step < steps; step++) {
            picks.add(Math.round((step * (total - 1)) / steps));
          }
          return Array.from(picks).sort((a, b) => a - b);
        })();

        const chartAriaLabel =
          latestSnapshot && patrimonyHistory.length >= 2
            ? privacyMode
              ? `Evolução histórica do patrimônio líquido em ${patrimonyHistory.length} meses. Valores ocultos pelo modo privacidade.`
              : `Evolução histórica do patrimônio líquido de ${formatShortMonthYear(patrimonyHistory[0].competencia)} (${fmtBRL(patrimonyHistory[0].patrimonioLiquido)}) até ${formatShortMonthYear(latestSnapshot.competencia)} (${fmtBRL(latestSnapshot.patrimonioLiquido)}).`
            : 'Evolução histórica do patrimônio líquido';

        return (
          <section
            aria-labelledby="patrimony-history-heading"
            data-testid="patrimony-history-card"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2
                  id="patrimony-history-heading"
                  className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2"
                >
                  <History className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Evolução Histórica do Patrimônio Líquido</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Bancos + Caixinhas − Contas Pendentes − Dívidas. O mês ativo é capturado automaticamente.
                </p>
              </div>
              {onRecordPatrimonySnapshot && (
                <button
                  type="button"
                  onClick={onRecordPatrimonySnapshot}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                  <span>Registrar fechamento do mês</span>
                </button>
              )}
            </div>

            {latestSnapshot ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                    Patrimônio Líquido Atual ({formatShortMonthYear(latestSnapshot.competencia)})
                  </span>
                  <span
                    className={`font-mono tabular-nums text-base font-bold privacy-val mt-0.5 block ${
                      latestSnapshot.patrimonioLiquido >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {fmtBRL(latestSnapshot.patrimonioLiquido)}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                    Variação vs. Mês Anterior
                  </span>
                  {patrimonyDelta !== null ? (
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                      <span
                        className={`font-mono tabular-nums text-base font-bold privacy-val ${
                          patrimonyDelta >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {patrimonyDelta >= 0 ? '+' : ''}
                        {fmtBRL(patrimonyDelta)}
                      </span>
                      {patrimonyDeltaPct !== null && (
                        <span
                          className={`text-xs font-mono tabular-nums font-semibold privacy-val ${
                            patrimonyDelta >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          ({patrimonyDelta >= 0 ? '+' : ''}
                          {patrimonyDeltaPct.toFixed(1).replace('.', ',')}%)
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1 block">
                      Aguardando 2º mês registrado
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                    Meses Registrados
                  </span>
                  <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white mt-0.5 block">
                    {patrimonyHistory.length}{' '}
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {patrimonyHistory.length === 1 ? 'mês' : 'meses'}
                    </span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-5 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nenhum fechamento patrimonial registrado ainda.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Conforme você cadastra contas, caixinhas ou despesas, o fechamento do mês ativo é salvo automaticamente — ou clique em &ldquo;Registrar fechamento do mês&rdquo; para gravar o retrato de agora.
                </p>
              </div>
            )}

            {patrimonyHistory.length >= 2 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 rounded-full bg-emerald-600 dark:bg-emerald-400 inline-block" aria-hidden="true" />
                      Patrimônio Líquido
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 border-t-2 border-dashed border-sky-600 dark:border-sky-400 inline-block" aria-hidden="true" />
                      Total em Caixinhas
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatShortMonthYear(patrimonyHistory[0].competencia)} —{' '}
                    {formatShortMonthYear(patrimonyHistory[patrimonyHistory.length - 1].competencia)}
                  </span>
                </div>

                <svg
                  role="img"
                  aria-label={chartAriaLabel}
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-auto overflow-visible privacy-val"
                >
                  <defs>
                    <linearGradient id="patrimonyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0, 0.5, 1].map((ratio) => {
                    const y = padT + ratio * plotH;
                    return (
                      <line
                        key={ratio}
                        x1={padL}
                        x2={chartW - padR}
                        y1={y}
                        y2={y}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {minY < 0 && maxY > 0 && (
                    <line
                      x1={padL}
                      x2={chartW - padR}
                      y1={yAt(0)}
                      y2={yAt(0)}
                      className="stroke-slate-400 dark:stroke-slate-600"
                      strokeWidth="1.25"
                    />
                  )}

                  <path d={patrimonyAreaPath} fill="url(#patrimonyAreaGrad)" />
                  <path
                    d={caixinhasLinePath}
                    fill="none"
                    className="stroke-sky-600 dark:stroke-sky-400"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={patrimonyLinePath}
                    fill="none"
                    className="stroke-emerald-600 dark:stroke-emerald-400"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {patrimonyHistory.map((snap, idx) => {
                    const showDot =
                      patrimonyHistory.length <= 24 || labelIndices.includes(idx);
                    if (!showDot) return null;
                    return (
                      <circle
                        key={snap.competencia}
                        cx={xAt(idx)}
                        cy={yAt(snap.patrimonioLiquido)}
                        r="4"
                        className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-900"
                        strokeWidth="1.5"
                      />
                    );
                  })}

                  {labelIndices.map((idx) => {
                    const snap = patrimonyHistory[idx];
                    if (!snap) return null;
                    const anchor =
                      idx === 0
                        ? 'start'
                        : idx === patrimonyHistory.length - 1
                          ? 'end'
                          : 'middle';
                    return (
                      <text
                        key={`lbl-${snap.competencia}`}
                        x={xAt(idx)}
                        y={chartH - 10}
                        textAnchor={anchor}
                        className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium tabular-nums"
                      >
                        {formatShortMonthYear(snap.competencia)}
                      </text>
                    );
                  })}
                </svg>
              </div>
            )}

            {patrimonyHistory.length === 1 && (
              <p className="text-xs text-slate-600 dark:text-slate-400 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
                Você já tem 1 mês registrado. Assim que houver fechamentos em pelo menos 2 competências, o gráfico comparativo aparecerá aqui automaticamente.
              </p>
            )}

            {visibleHistoryRows.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Fechamentos mensais registrados
                </h3>
                <ul
                  aria-label="Fechamentos mensais registrados"
                  className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  {visibleHistoryRows.map((snap) => {
                    const isActiveComp = snap.competencia === state.competenciaAtual;
                    return (
                      <li
                        key={snap.competencia}
                        className="px-4 py-3 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {formatMonthYear(snap.competencia)}
                            </span>
                            {isActiveComp && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                Atual
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>
                              Bancos:{' '}
                              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-300 privacy-val">
                                {fmtBRL(snap.totalBancos)}
                              </strong>
                            </span>
                            <span>
                              Caixinhas:{' '}
                              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-300 privacy-val">
                                {fmtBRL(snap.totalCaixinhas)}
                              </strong>
                            </span>
                            {snap.contasPendentes > 0 && (
                              <span>
                                Pendentes:{' '}
                                <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-400 privacy-val">
                                  {fmtBRL(snap.contasPendentes)}
                                </strong>
                              </span>
                            )}
                            {snap.totalDividas > 0 && (
                              <span>
                                Dívidas:{' '}
                                <strong className="font-mono tabular-nums text-rose-700 dark:text-rose-400 privacy-val">
                                  {fmtBRL(snap.totalDividas)}
                                </strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          <span
                            className={`font-mono tabular-nums text-sm font-bold privacy-val ${
                              snap.patrimonioLiquido >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {fmtBRL(snap.patrimonioLiquido)}
                          </span>
                          {!isActiveComp && onDeletePatrimonySnapshot && (
                            <button
                              type="button"
                              onClick={() => onDeletePatrimonySnapshot(snap.competencia)}
                              aria-label={`Remover fechamento de ${formatMonthYear(snap.competencia)}`}
                              title="Remover fechamento"
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {historyDescending.length > 12 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPatrimonyHistory((prev) => !prev)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {showAllPatrimonyHistory
                      ? 'Mostrar apenas últimos 12 meses'
                      : `Ver todos os ${historyDescending.length} meses`}
                  </button>
                )}
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
};
