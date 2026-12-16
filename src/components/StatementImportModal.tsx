import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { AppState, fmtBRL } from '../utils/storage';
import { ExpenseItem, sumMoney } from '../utils/financeMath';
import {
  ImportedTransactionDraft,
  invertStatementDirections,
  markStatementDuplicates,
  MAX_STATEMENT_FILE_BYTES,
  parseStatementFile,
  StatementFormat,
} from '../utils/statementImport';

interface StatementImportModalProps {
  state: AppState;
  categories: ExpenseItem['categoria'][];
  privacyMode: boolean;
  onClose: () => void;
  onConfirmImport: (payload: {
    items: ImportedTransactionDraft[];
    targetType: 'bank' | 'card';
    targetBankId: string | null;
    targetCardId: string | null;
    adjustBankBalance: boolean;
  }) => void;
}

function formatIsoDateBr(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
  return `${dateIso.slice(8, 10)}/${dateIso.slice(5, 7)}/${dateIso.slice(0, 4)}`;
}

const RADIO_ORDER = ['bank', 'card'] as const;
type StatementTargetType = (typeof RADIO_ORDER)[number];
const TECLAS_DO_GRUPO = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

export const StatementImportModal: React.FC<StatementImportModalProps> = ({
  state,
  categories,
  privacyMode,
  onClose,
  onConfirmImport,
}) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseFormat, setParseFormat] = useState<StatementFormat | null>(null);
  const [rawItems, setRawItems] = useState<ImportedTransactionDraft[]>([]);
  const [rawPositiveCount, setRawPositiveCount] = useState(0);
  const [rawNegativeCount, setRawNegativeCount] = useState(0);
  const [skippedInvalidCount, setSkippedInvalidCount] = useState(0);
  const [truncatedCount, setTruncatedCount] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<'bank' | 'card'>(() =>
    state.bancos.length > 0 || state.cartoes.length === 0 ? 'bank' : 'card'
  );
  const [targetBankId, setTargetBankId] = useState<string>(() => state.bancos[0]?.id || '');
  const [targetCardId, setTargetCardId] = useState<string>(() => state.cartoes[0]?.id || '');
  const [adjustBankBalance, setAdjustBankBalance] = useState(false);
  const [invertCsvSign, setInvertCsvSign] = useState(false);

  const [categoryOverrides, setCategoryOverrides] = useState<
    Record<string, ExpenseItem['categoria']>
  >({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const selectedCard = useMemo(
    () => state.cartoes.find((c) => c.id === targetCardId) || null,
    [state.cartoes, targetCardId]
  );

  const previewItems = useMemo(() => {
    if (rawItems.length === 0) return [];
    const directed = invertCsvSign ? invertStatementDirections(rawItems) : rawItems;
    const withCategoryOverrides = directed.map((item) => ({
      ...item,
      suggestedCategory: categoryOverrides[item.id] ?? item.suggestedCategory,
    }));
    return markStatementDuplicates({
      items: withCategoryOverrides,
      targetType,
      targetCard: selectedCard,
      existingDespesasPorMes: state.despesasPorMes,
      existingReceitasPorMes: state.receitasPorMes,
      existingMovimentacoes: state.movimentacoes,
    });
  }, [
    rawItems,
    invertCsvSign,
    categoryOverrides,
    targetType,
    selectedCard,
    state.despesasPorMes,
    state.receitasPorMes,
    state.movimentacoes,
  ]);

  // Reinicializa seleção padrão sempre que um arquivo novo é carregado ou o destino/sinal muda
  useEffect(() => {
    if (previewItems.length === 0) {
      setSelectedIds({});
      return;
    }
    const nextSel: Record<string, boolean> = {};
    for (const item of previewItems) {
      const actionable = targetType === 'bank' || item.direcao === 'saida';
      nextSel[item.id] = actionable && !item.isDuplicate;
    }
    setSelectedIds(nextSel);
  }, [rawItems, targetType, targetCardId, invertCsvSign]);

  const handleFileSelected = async (file: File) => {
    setParseError(null);
    setFileName(file.name);

    if (file.size > MAX_STATEMENT_FILE_BYTES) {
      setRawItems([]);
      setParseFormat(null);
      setParseError(
        'Não foi possível importar o arquivo. O tamanho excede o limite de segurança de 2 MB. Exporte um período menor e tente novamente.'
      );
      return;
    }

    try {
      const text = await file.text();
      const result = parseStatementFile(text, file.name);
      if (!result.ok) {
        setRawItems([]);
        setParseFormat(result.format);
        setSkippedInvalidCount(result.skippedInvalidCount);
        setTruncatedCount(result.truncatedCount);
        setParseError(
          result.error ||
            'Não foi possível ler os lançamentos deste arquivo. Verifique se o formato é OFX ou CSV válido.'
        );
        return;
      }

      const shouldAutoInvert =
        targetType === 'card' &&
        result.format === 'csv' &&
        result.rawPositiveCount > result.rawNegativeCount;

      setParseFormat(result.format);
      setRawItems(result.items);
      setRawPositiveCount(result.rawPositiveCount);
      setRawNegativeCount(result.rawNegativeCount);
      setSkippedInvalidCount(result.skippedInvalidCount);
      setTruncatedCount(result.truncatedCount);
      setCategoryOverrides({});
      setInvertCsvSign(shouldAutoInvert);
    } catch {
      setRawItems([]);
      setParseFormat(null);
      setParseError(
        'Não foi possível acessar o arquivo no dispositivo. Verifique as permissões de leitura e tente novamente.'
      );
    }
  };

  const handleSwitchTargetType = (nextType: StatementTargetType) => {
    setTargetType(nextType);
    if (nextType === 'bank') {
      setInvertCsvSign(false);
    } else if (parseFormat === 'csv' && rawPositiveCount > rawNegativeCount) {
      setInvertCsvSign(true);
    }
  };

  // Padrão APG de grupo de opções: as setas trocam a opção e levam o foco junto
  const handleRadioKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!TECLAS_DO_GRUPO.has(event.key)) return;
    event.preventDefault();
    const atual = RADIO_ORDER.indexOf(targetType);
    let proximo = atual;
    if (event.key === 'Home') proximo = 0;
    else if (event.key === 'End') proximo = RADIO_ORDER.length - 1;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      proximo = (atual + 1) % RADIO_ORDER.length;
    else proximo = (atual - 1 + RADIO_ORDER.length) % RADIO_ORDER.length;
    const nextType = RADIO_ORDER[proximo];
    handleSwitchTargetType(nextType);
    event.currentTarget
      .querySelector<HTMLElement>(`[role="radio"][data-target-type="${nextType}"]`)
      ?.focus();
  };

  const actionableItems = previewItems.filter(
    (item) => targetType === 'bank' || item.direcao === 'saida'
  );
  const selectedItems = actionableItems.filter((item) => Boolean(selectedIds[item.id]));
  const duplicateCount = previewItems.filter((item) => item.isDuplicate).length;
  const totalSelectedSaidas = sumMoney(
    selectedItems.filter((i) => i.direcao === 'saida').map((i) => i.valor)
  );
  const totalSelectedEntradas = sumMoney(
    selectedItems.filter((i) => i.direcao === 'entrada').map((i) => i.valor)
  );

  const canConfirm =
    selectedItems.length > 0 && (targetType === 'bank' || Boolean(targetCardId));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canConfirm) return;
        onConfirmImport({
          items: selectedItems,
          targetType,
          targetBankId: targetType === 'bank' ? targetBankId || null : null,
          targetCardId: targetType === 'card' ? targetCardId || null : null,
          adjustBankBalance: targetType === 'bank' && Boolean(targetBankId) ? adjustBankBalance : false,
        });
        onClose();
      }}
      className="flex flex-col flex-1 min-h-0"
    >
      {/* Cabeçalho Fixo */}
      <div className="flex items-center justify-between gap-3 pb-3 shrink-0 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <FileSpreadsheet
            className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <h3
            id="fintrack-modal-title"
            className="text-base font-bold text-slate-900 dark:text-white truncate"
          >
            Importar Extrato / Fatura (OFX ou CSV)
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="min-h-[48px] sm:min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Corpo Rolável */}
      <div className="flex-1 min-h-0 overflow-y-auto py-4 pr-1 space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Processamento 100% offline no seu navegador (até 2 MB e 500 transações por vez). Nada é enviado para servidores externos.
        </p>

        {/* Seleção de Arquivo e Destino */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
              1. Arquivo do banco ou cartão
            </span>
            <label className="min-h-[48px] sm:min-h-[48px] sm:min-h-[44px] w-full px-3.5 py-2 rounded-lg border border-emerald-700/30 dark:border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-emerald-500">
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{fileName ? 'Trocar arquivo OFX / CSV' : 'Selecionar arquivo OFX / CSV'}</span>
              <input
                type="file"
                accept=".ofx,.csv,.txt"
                aria-label="Selecionar arquivo OFX ou CSV de extrato ou fatura"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleFileSelected(file);
                }}
              />
            </label>
            {fileName && (
              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={fileName}>
                Arquivo: <strong className="text-slate-900 dark:text-white">{fileName}</strong>
                {parseFormat ? ` (${parseFormat.toUpperCase()})` : ''}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
              2. Destino dos lançamentos
            </span>
            <div
              role="radiogroup"
              aria-label="Tipo de destino da importação"
              onKeyDown={handleRadioKeyDown}
              className="grid grid-cols-2 gap-1.5"
            >
              <button
                type="button"
                role="radio"
                data-target-type="bank"
                aria-checked={targetType === 'bank'}
                tabIndex={targetType === 'bank' ? 0 : -1}
                onClick={() => handleSwitchTargetType('bank')}
                className={`min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  targetType === 'bank'
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Conta Bancária</span>
              </button>
              <button
                type="button"
                role="radio"
                data-target-type="card"
                aria-checked={targetType === 'card'}
                tabIndex={targetType === 'card' ? 0 : -1}
                onClick={() => handleSwitchTargetType('card')}
                className={`min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  targetType === 'card'
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Cartão de Crédito</span>
              </button>
            </div>

            {targetType === 'bank' ? (
              <select
                aria-label="Conta bancária de destino"
                value={targetBankId}
                onChange={(e) => setTargetBankId(e.target.value)}
                className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">Sem conta vinculada (apenas registrar no mês)</option>
                {state.bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {/* A lista nativa não passa pelo modo privacidade: o valor não pode estar no texto */}
                    {privacyMode ? `${b.nome} (R$ •••••)` : `${b.nome} (${fmtBRL(b.saldo)})`}
                  </option>
                ))}
              </select>
            ) : state.cartoes.length === 0 ? (
              <p
                role="alert"
                className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2"
              >
                Nenhum cartão cadastrado. Cadastre um cartão na aba Cartões para importar compras de fatura.
              </p>
            ) : (
              <select
                aria-label="Cartão de crédito de destino"
                value={targetCardId}
                onChange={(e) => setTargetCardId(e.target.value)}
                className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {state.cartoes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} (corte dia {c.diaCorte} · venc. dia {c.diaVencimento})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Opções Contábeis do Lote */}
        {targetType === 'bank' && targetBankId && (
          <label className="min-h-[48px] sm:min-h-[44px] flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={adjustBankBalance}
              onChange={(e) => setAdjustBankBalance(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 shrink-0"
            />
            <span>
              <strong>Também ajustar o saldo atual da conta com os itens importados.</strong>{' '}
              Deixe desmarcado se o saldo cadastrado no FinTrack já reflete este extrato.
            </span>
          </label>
        )}

        {rawItems.length > 0 && parseFormat === 'csv' && (
          <label className="min-h-[48px] sm:min-h-[44px] flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={invertCsvSign}
              onChange={(e) => setInvertCsvSign(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 shrink-0"
            />
            <span>
              Inverter sinal dos valores (útil para faturas CSV onde compras aparecem como valores positivos).
            </span>
          </label>
        )}

        {/* Erro de Leitura / Segurança */}
        {parseError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Avisos de Linhas Ignoradas ou Truncamento */}
        {(skippedInvalidCount > 0 || truncatedCount > 0) && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
          >
            {skippedInvalidCount > 0 && (
              <span>
                {skippedInvalidCount} linha(s) sem data ou valor válido foram ignoradas.{' '}
              </span>
            )}
            {truncatedCount > 0 && (
              <span>
                Limite de 500 transações por lote atingido ({truncatedCount} excedente(s) omitida(s)).
              </span>
            )}
          </div>
        )}

        {/* Estado Vazio Orientativo */}
        {!fileName && !parseError && previewItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-5 text-center space-y-1.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Selecione um arquivo para visualizar os lançamentos
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
              Formatos aceitos: OFX bancário ou de cartão (Itaú, BB, Bradesco, Nubank, Inter, Santander) e CSV com colunas Data, Descrição e Valor. Você poderá revisar categorias e possíveis duplicatas antes de confirmar.
            </p>
          </div>
        )}

        {/* Pré-visualização e Curadoria */}
        {previewItems.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-100/70 dark:bg-slate-800/50 rounded-xl px-3.5 py-2.5">
              <div className="text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                <p role="status" className="font-bold">
                  {selectedItems.length} selecionado(s) de {previewItems.length}
                  {duplicateCount > 0 ? ` · ${duplicateCount} possível(is) duplicata(s)` : ''}
                </p>
                <p className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 privacy-val">
                  Saídas: {fmtBRL(totalSelectedSaidas)}
                  {targetType === 'bank' ? ` · Entradas: ${fmtBRL(totalSelectedEntradas)}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Seleção em massa dos lançamentos">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    actionableItems.forEach((item) => {
                      next[item.id] = !item.isDuplicate;
                    });
                    setSelectedIds(next);
                  }}
                  className="min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Selecionar Lançamentos Novos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    actionableItems.forEach((item) => {
                      next[item.id] = true;
                    });
                    setSelectedIds(next);
                  }}
                  className="min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Selecionar Todos</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds({})}
                  className="min-h-[48px] sm:min-h-[44px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Desmarcar Todos</span>
                </button>
              </div>
            </div>

            <ul
              aria-label="Pré-visualização dos lançamentos do extrato"
              className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900"
            >
              {previewItems.map((item) => {
                const disabledForCard = targetType === 'card' && item.direcao === 'entrada';
                const checked = !disabledForCard && Boolean(selectedIds[item.id]);
                return (
                  <li
                    key={item.id}
                    className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                      disabledForCard ? 'opacity-60' : ''
                    }`}
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer min-h-[48px] sm:min-h-[44px] py-1">
                      <input
                        type="checkbox"
                        disabled={disabledForCard}
                        checked={checked}
                        aria-label={`Importar ${item.descricao} de ${formatIsoDateBr(item.dateIso)}`}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                            {formatIsoDateBr(item.dateIso)}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white break-words">
                            {item.descricao}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              item.direcao === 'saida'
                                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            }`}
                          >
                            {item.direcao === 'saida' ? 'Saída' : 'Entrada'}
                          </span>
                          {item.isDuplicate && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                            >
                              Possível duplicata — {item.duplicateReason}
                            </span>
                          )}
                          {disabledForCard && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              Crédito ignorado na fatura
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      {item.direcao === 'saida' && (
                        <select
                          aria-label={`Categoria para ${item.descricao}`}
                          value={categoryOverrides[item.id] ?? item.suggestedCategory}
                          onChange={(e) =>
                            setCategoryOverrides((prev) => ({
                              ...prev,
                              [item.id]: e.target.value as ExpenseItem['categoria'],
                            }))
                          }
                          className="min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      )}

                      <span
                        className={`font-mono tabular-nums text-sm font-bold privacy-val ${
                          item.direcao === 'saida'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {item.direcao === 'saida' ? '-' : '+'}
                        {fmtBRL(item.valor)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Rodapé Fixo */}
      <div className="shrink-0 pt-3 pb-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] sm:min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Cancelar Importação
        </button>
        <button
          type="submit"
          disabled={!canConfirm}
          className="min-h-[48px] sm:min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
        >
          Importar Selecionados ({selectedItems.length})
        </button>
      </div>
    </form>
  );
};
