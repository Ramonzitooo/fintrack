import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { StatementImportModal } from './StatementImportModal';
import type { ImportedTransactionDraft } from '../utils/statementImport';
import { AppState, fmtBRL, formatDayMonthFromIso, formatMonthYear, getLocalDateKey } from '../utils/storage';
import {
  BR_DECIMAL_PATTERN,
  BR_SIGNED_DECIMAL_PATTERN,
  CardInvoiceSummary,
  CardPurchaseInput,
  ExpenseItem,
  getCardInvoiceDates,
  MAX_SAFE_MONEY,
  parseDecimalBR,
  parseQuickExpenseCommand,
  RecurringExpenseTemplate,
  rubberbandOffset,
  shouldDismissSheetOnRelease,
} from '../utils/financeMath';
import {
  AUTO_LOCK_OPTIONS,
  evaluatePasswordStrength,
  generateRecoveryKey,
  MIN_VAULT_PASSWORD_LENGTH,
  VaultSessionConfig,
} from '../utils/cryptoVault';
import {
  X,
  Search,
  Sparkles,
  Download,
  Upload,
  Trash2,
  CheckCircle2,
  Shield,
  Lock,
  KeyRound,
  Copy,
  Check,
  Eye,
  EyeOff,
  AlertTriangle,
  Pencil,
  CornerDownLeft,
  Clock,
  RefreshCw,
  Database,
  Sun,
  Moon,
  Plus,
  ArrowRightLeft,
  Landmark,
  PiggyBank,
  LayoutDashboard,
  Receipt,
  CreditCard,
  Wallet,
  Scale,
  ClipboardCheck,
  Keyboard,
  Printer,
} from 'lucide-react';

const formatarDiaMes = (date: Date) =>
  `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;

const MODAL_EXPENSE_CATEGORIES: ExpenseItem['categoria'][] = [
  'Alimentação',
  'Transporte',
  'Moradia',
  'Conectividade',
  'Utilidades',
  'Saúde',
  'Educação',
  'Impostos',
  'Lazer',
  'Assinaturas',
  'Imprevisto',
  'Outros',
];

const normalizeSearchText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export type ActiveModalType =
  | null
  | 'newBank'
  | 'pixTransfer'
  | 'newGoal'
  | 'fireConfig'
  | 'aporteGoal'
  | 'withdrawGoal'
  | 'newCard'
  | 'newExpense'
  | 'payExpense'
 | 'payInvoice'
 | 'defineLimit'
  | 'templateModal'
  | 'receiveSalary'
  | 'paydayConfig'
  | 'backup'
  | 'vaultSecurity'
  | 'cmdk'
  | 'quickEditValue'
  | 'keyboardShortcuts'
  | 'importStatement';

export interface QuickEditConfig {
  title: string;
  description: string;
  initialValue: number;
  allowNegative?: boolean;
  onConfirm: (val: number) => void;
}

interface AppModalsProps {
  activeModal: ActiveModalType;
  selectedId: string | null;
  state: AppState;
  privacyMode: boolean;
  darkMode: boolean;
  daysSinceBackup: number | null;
  hasRegisteredData: boolean;
  quickEditConfig?: QuickEditConfig | null;
  onClose: () => void;
  onOpenModal: (modal: Exclude<ActiveModalType, null>) => void;
  onNavigate: (tab: string) => void;
  onTogglePrivacyMode: () => void;
  onToggleDarkMode: () => void;
  onLoadDemoData: () => void;
  onSaveBank: (nome: string, tipo: any, saldo: number, rendeJuros: boolean, pctCDI: number) => void;
  onExecutePix: (origId: string, destId: string, valor: number) => void;
  onSaveGoal: (
    nome: string,
    tipo: 'emergencia' | 'viagem' | 'aposentadoria' | 'outros',
    saldo: number,
    aporteMensal: number,
    meta: number,
    instituicao: string
  ) => void;
  onSaveFireGoal: (nome: string, saldo: number, aporteMensal: number, instituicao: string) => void;
  onExecuteGoalTransfer: (caixinhaId: string, bankId: string, valor: number, mode: 'aporte' | 'withdraw') => void;
  onSaveCard: (
    nome: string,
    diaCorte: number,
    diaVencimento: number,
    beneficio: 'Cashback' | 'Milhas' | 'SemAnuidade',
    limiteTotal: number,
    faturaAtual: number
  ) => void;
  onSaveNewExpense: (
    descricao: string,
    valor: number,
    diaVencimento: number,
    categoria: ExpenseItem['categoria'],
    paga: boolean,
    bankId: string | null,
    totalParcelas?: number,
    cartao?: CardPurchaseInput | null
  ) => void;
  expenseFormCard: { cardId: string; token: number } | null;
  expensePrefillAmount?: number | null;
  onConfirmPayExpense: (expenseId: string, bankId: string | null) => void;
  payInvoiceTarget: {
    card: AppState['cartoes'][number];
    due: NonNullable<CardInvoiceSummary['due']>;
  } | null;
  onConfirmPayInvoice: (bankId: string | null) => void;
  onSaveLimit: (
    categoria: ExpenseItem['categoria'],
    total: number,
    cadencia: 'semanal' | 'quinzenal' | 'mensal' | 'fds'
  ) => void;
  onAddTemplateItem: (
    descricao: string,
    valorPadrao: number,
    diaVencimento: number,
    categoria: ExpenseItem['categoria']
  ) => void;
  onUpdateTemplateItem: (item: RecurringExpenseTemplate) => void;
  onToggleTemplateItem: (id: string) => void;
  onDeleteTemplateItem: (id: string) => void;
  onConfirmReceiveSalary: (bankId: string, autoAportarCaixinhas: boolean) => void;
  onSavePaydayConfig: (tipo: 'quintoDiaUtil' | 'diaFixo' | 'dataExata', diaFixo: number, dataExata: string | null) => void;
  onExportJSON: () => void | Promise<void>;
  onExportCSV: () => void;
  onPrintReport?: () => void;
  onImportJSON: (file: File) => void;
  onConfirmImportStatement?: (payload: {
    items: ImportedTransactionDraft[];
    targetType: 'bank' | 'card';
    targetBankId: string | null;
    targetCardId: string | null;
    adjustBankBalance: boolean;
  }) => void;
  onResetFactory: () => void;
  vaultActive: boolean;
  vaultConfig: VaultSessionConfig;
  lastGeneratedRecoveryKey: string | null;
  onActivateVault: (password: string, recoveryKey: string, autoLockMin: number) => Promise<void>;
  onRotateVaultPassword: (currentSecret: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onDeactivateVault: (currentPassword: string) => Promise<boolean>;
  onUpdateVaultAutoLock: (autoLockMin: number) => void;
  onLockVaultNow: () => void | Promise<void>;
  onExportVault: () => void | Promise<void>;
  onImportVault: (file: File, secret: string) => Promise<{ ok: boolean; error?: string }>;
}

export const AppModals: React.FC<AppModalsProps> = ({
  activeModal,
  selectedId,
  state,
  privacyMode,
  darkMode,
  daysSinceBackup,
  hasRegisteredData,
  quickEditConfig,
  onClose,
  onOpenModal,
  onNavigate,
  onTogglePrivacyMode,
  onToggleDarkMode,
  onLoadDemoData,
  onSaveBank,
  onExecutePix,
  onSaveGoal,
  onSaveFireGoal,
  onExecuteGoalTransfer,
  onSaveCard,
  onSaveNewExpense,
  expenseFormCard,
  expensePrefillAmount,
  onConfirmPayExpense,
  payInvoiceTarget,
  onConfirmPayInvoice,
  onSaveLimit,
  onAddTemplateItem,
  onUpdateTemplateItem,
  onToggleTemplateItem,
  onDeleteTemplateItem,
  onConfirmReceiveSalary,
  onSavePaydayConfig,
  onExportJSON,
  onExportCSV,
  onPrintReport,
  onImportJSON,
  onConfirmImportStatement,
  onResetFactory,
  vaultActive,
  vaultConfig,
  lastGeneratedRecoveryKey,
  onActivateVault,
  onRotateVaultPassword,
  onDeactivateVault,
  onUpdateVaultAutoLock,
  onLockVaultNow,
  onExportVault,
  onImportVault,
}) => {
  // Bank form state
  const [bankNome, setBankNome] = useState('');
  const [bankTipo, setBankTipo] = useState<'Conta Digital' | 'Conta Corrente' | 'Investimento' | 'Dinheiro Físico'>('Conta Digital');
  const [bankSaldo, setBankSaldo] = useState('');
  const [bankRende, setBankRende] = useState(true);
  const [bankPctCdi, setBankPctCdi] = useState('100');

  // Pix state
  const [pixOrig, setPixOrig] = useState('');
  const [pixDest, setPixDest] = useState('');
  const [pixVal, setPixVal] = useState('');
  const [pixError, setPixError] = useState<string | null>(null);

  // Goal state
  const [goalNome, setGoalNome] = useState('');
  const [goalTipo, setGoalTipo] = useState<'emergencia' | 'viagem' | 'outros'>('emergencia');
  const [goalSaldo, setGoalSaldo] = useState('0');
  const [goalAporte, setGoalAporte] = useState('250');
  const [goalMeta, setGoalMeta] = useState('5000');
  const [goalInst, setGoalInst] = useState('Nubank (100% CDI)');

  // FIRE state
  const cxFire = state.caixinhas.find((c) => c.tipo === 'aposentadoria');
  const [fireNome, setFireNome] = useState('');
  const [fireSaldo, setFireSaldo] = useState('');
  const [fireAporte, setFireAporte] = useState('');
  const [fireInst, setFireInst] = useState('');

  // Aporte/Withdraw state
  const [transVal, setTransVal] = useState('');
  const [transBankId, setTransBankId] = useState('');

  // Card state
  const [cardNome, setCardNome] = useState('');
  const [cardCorte, setCardCorte] = useState('10');
  const [cardVenc, setCardVenc] = useState('17');
  const [cardBeneficio, setCardBeneficio] = useState<'Cashback' | 'Milhas' | 'SemAnuidade'>('Cashback');
  const [cardLimite, setCardLimite] = useState('5000');
  const [cardFatura, setCardFatura] = useState('0');

  // Expense state
  const [expDesc, setExpDesc] = useState('');
  const [expVal, setExpVal] = useState('');
  const [expDia, setExpDia] = useState('15');
  const [expCat, setExpCat] = useState<ExpenseItem['categoria']>('Alimentação');
  const [expPaga, setExpPaga] = useState(false);
  const [expBankId, setExpBankId] = useState('');
  const [expParcelas, setExpParcelas] = useState('1');
  const [expCartaoId, setExpCartaoId] = useState('');
  const [expDataCompra, setExpDataCompra] = useState(() => getLocalDateKey());
  const [expValorError, setExpValorError] = useState<string | null>(null);

  const expCartao = expCartaoId ? state.cartoes.find((c) => c.id === expCartaoId) ?? null : null;
  const prefilledExpenseCardRef = useRef<{ cardId: string; token: number } | null>(null);

  const [limitCategoria, setLimitCategoria] = useState('');
  const [limitTotal, setLimitTotal] = useState('');
  const [limitCadencia, setLimitCadencia] = useState<'semanal' | 'quinzenal' | 'mensal' | 'fds'>('mensal');
  const [limitError, setLimitError] = useState<string | null>(null);
  const categoriasSemLimite = MODAL_EXPENSE_CATEGORIES.filter((categoria) => !state.envelopes[categoria]);
  const [compraAno, compraMes, compraDia] = (expDataCompra || getLocalDateKey()).split('-').map(Number);
  const expFatura = expCartao
    ? getCardInvoiceDates(expCartao.diaCorte, expCartao.diaVencimento, new Date(compraAno, compraMes - 1, compraDia))
    : null;

  // Vault Security modal state
  const [vaultPwd, setVaultPwd] = useState('');
  const [vaultPwdConfirm, setVaultPwdConfirm] = useState('');
  const [vaultShowPwd, setVaultShowPwd] = useState(false);
  const [vaultAutoLock, setVaultAutoLock] = useState<number>(vaultConfig.autoLockMin);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultCopiedKey, setVaultCopiedKey] = useState(false);
  const [vaultClipboardNotice, setVaultClipboardNotice] = useState<string | null>(null);
  const clipboardClearTimerRef = useRef<number | null>(null);

  // Vault Master Password Rotation state
  const [rotateCurrentSecret, setRotateCurrentSecret] = useState('');
  const [rotateNewPwd, setRotateNewPwd] = useState('');
  const [rotateConfirmPwd, setRotateConfirmPwd] = useState('');
  const [rotateShowPwd, setRotateShowPwd] = useState(false);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotateSuccessMsg, setRotateSuccessMsg] = useState<string | null>(null);

  const [confirmDeactivateVault, setConfirmDeactivateVault] = useState(false);
  const [deactivateVaultSecret, setDeactivateVaultSecret] = useState('');
  const [deactivateVaultError, setDeactivateVaultError] = useState<string | null>(null);
  const [deactivateVaultBusy, setDeactivateVaultBusy] = useState(false);
  const [importVaultFile, setImportVaultFile] = useState<File | null>(null);
  const [importVaultSecret, setImportVaultSecret] = useState('');
  const [importVaultError, setImportVaultError] = useState<string | null>(null);
  const [importVaultBusy, setImportVaultBusy] = useState(false);

  // Pay Expense state
  const [payBankId, setPayBankId] = useState('');

  // Template new & edit item state
  const [tplDesc, setTplDesc] = useState('');
  const [tplVal, setTplVal] = useState('');
  const [tplDia, setTplDia] = useState('10');
  const [tplCat, setTplCat] = useState<ExpenseItem['categoria']>('Moradia');
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [editTplDesc, setEditTplDesc] = useState('');
  const [editTplVal, setEditTplVal] = useState('');
  const [editTplDia, setEditTplDia] = useState('10');
  const [editTplCat, setEditTplCat] = useState<ExpenseItem['categoria']>('Moradia');
  const [editTplError, setEditTplError] = useState<string | null>(null);

  // Salary Sorter state
  const [salBankId, setSalBankId] = useState('');
  const [salAutoAporte, setSalAutoAporte] = useState(true);

  // Payday config state
  const [payType, setPayType] = useState<'quintoDiaUtil' | 'diaFixo' | 'dataExata'>('quintoDiaUtil');
  const [payFixedDay, setPayFixedDay] = useState('5');
  const [payExactDate, setPayExactDate] = useState('');

  // Command Palette state
  const [cmdkQuery, setCmdkQuery] = useState('');
  const [cmdkSelectedIndex, setCmdkSelectedIndex] = useState(0);
  const cmdkOptionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [quickEditVal, setQuickEditVal] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const previousFocusIdRef = useRef<string | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (clipboardClearTimerRef.current !== null) {
        window.clearTimeout(clipboardClearTimerRef.current);
      }
    };
  }, []);

  // Apple WWDC 2018 1:1 Sheet Drag & Velocity Handoff state
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef({
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
  });

  useEffect(() => {
    if (activeModal) {
      const activeElement = document.activeElement as HTMLElement | null;
      previousFocusRef.current = activeElement;
      // Quando o botão que abre o diálogo pode sair da tela com a ação (pagar a fatura,
      // lançar a primeira compra), o foco volta para o título do cartão, que continua ali
      const cartaoDoDialogo =
        activeModal === 'payInvoice'
          ? payInvoiceTarget?.card.id
          : activeModal === 'newExpense'
            ? expenseFormCard?.cardId
            : undefined;
      const semFoco = !activeElement || activeElement === document.body;
      const fallbackFocusId = cartaoDoDialogo
        ? `card-name-${cartaoDoDialogo}`
        : activeModal === 'newExpense' && semFoco
          ? 'fintrack-new-expense-fab'
          : null;
      previousFocusIdRef.current = activeElement?.id || fallbackFocusId;
      setDragOffsetY(0);
      setIsDragging(false);

      // Move initial focus inside dialog if nothing inside it has focus yet
      const timer = setTimeout(() => {
        const sheet = sheetRef.current;
        if (!sheet) return;
        if (sheet.contains(document.activeElement)) return;
        const firstFocusable = sheet.querySelector<HTMLElement>(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        firstFocusable?.focus();
      }, 20);
      return () => clearTimeout(timer);
    } else if (previousFocusRef.current || previousFocusIdRef.current) {
      const previousFocus = previousFocusRef.current;
      const returnFocusId = previousFocusIdRef.current;
      const returnTarget =
        previousFocus?.isConnected && previousFocus !== document.body
          ? previousFocus
          : returnFocusId
            ? document.getElementById(returnFocusId)
            : null;
      returnTarget?.focus();
      previousFocusRef.current = null;
      previousFocusIdRef.current = null;
    }
  }, [activeModal]);

  // Focus trap (Tab / Shift+Tab) inside active dialog
  useEffect(() => {
    if (!activeModal) return;
    const handleTrapKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const sheet = sheetRef.current;
      if (!sheet) return;
      const focusables = Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first || !sheet.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last || !sheet.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleTrapKeyDown);
    return () => window.removeEventListener('keydown', handleTrapKeyDown);
  }, [activeModal]);

  useEffect(() => {
    if (!activeModal) return;
    const firstBankId = state.bancos[0]?.id || '';
    const secondBankId = state.bancos[1]?.id || firstBankId;

    setPixOrig(firstBankId);
    setPixDest(secondBankId);
    setTransBankId(firstBankId);
    setExpBankId(firstBankId);
    setPayBankId(firstBankId);
    setSalBankId(firstBankId);
    setConfirmReset(false);

    if (activeModal === 'newBank') {
      setBankNome('');
      setBankTipo('Conta Digital');
      setBankSaldo('');
      setBankRende(true);
      setBankPctCdi('100');
    }

    if (activeModal === 'pixTransfer') {
      setPixVal('');
      setPixError(null);
    }

    if (activeModal === 'newGoal') {
      setGoalNome('');
      setGoalTipo('emergencia');
      setGoalSaldo('0');
      setGoalAporte('250');
      setGoalMeta('5000');
      setGoalInst('Nubank (100% CDI)');
    }

    if (activeModal === 'newCard') {
      setCardNome('');
      setCardCorte('10');
      setCardVenc('17');
      setCardBeneficio('Cashback');
      setCardLimite('5000');
      setCardFatura('0');
    }

    if (activeModal === 'newExpense') {
      setExpDesc('');
      setExpVal(
        expensePrefillAmount && expensePrefillAmount > 0
          ? expensePrefillAmount.toLocaleString('pt-BR', {
              useGrouping: false,
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : ''
      );
      setExpValorError(null);
      setExpDia('15');
      setExpCat('Alimentação');
      setExpPaga(false);
      setExpParcelas('1');
      // O cartão pedido pela aba Cartões pré-seleciona o formulário uma única vez
      const cartaoAPreselecionar =
        expenseFormCard && expenseFormCard.token !== prefilledExpenseCardRef.current?.token
          ? expenseFormCard.cardId
          : '';
      prefilledExpenseCardRef.current = expenseFormCard;
      setExpCartaoId(cartaoAPreselecionar);
      setExpDataCompra(getLocalDateKey());
    }

    if (activeModal === 'defineLimit') {
      setLimitCategoria(categoriasSemLimite[0] ?? '');
      setLimitTotal('');
      setLimitCadencia('mensal');
      setLimitError(null);
    }

    if (activeModal === 'templateModal') {
      setEditingTplId(null);
      setEditTplError(null);
    }

    if (activeModal === 'vaultSecurity') {
      setVaultPwd('');
      setVaultPwdConfirm('');
      setVaultShowPwd(false);
      setVaultAutoLock(vaultConfig.autoLockMin);
      setVaultError(null);
      setVaultCopiedKey(false);
      setVaultClipboardNotice(null);
      setRotateCurrentSecret('');
      setRotateNewPwd('');
      setRotateConfirmPwd('');
      setRotateShowPwd(false);
      setRotateError(null);
      setRotateSuccessMsg(null);
      setConfirmDeactivateVault(false);
      setDeactivateVaultSecret('');
      setDeactivateVaultError(null);
      setDeactivateVaultBusy(false);
      setImportVaultFile(null);
      setImportVaultSecret('');
      setImportVaultError(null);
    }

    if (activeModal === 'fireConfig') {
      setFireNome(cxFire?.nome || 'Independência Financeira (Aposentadoria FIRE)');
      setFireSaldo(String(cxFire?.saldo ?? 5000));
      setFireAporte(String(cxFire?.aporteMensal ?? 300));
      setFireInst(cxFire?.instituicao || 'Tesouro IPCA+ / XP');
    }

    if (activeModal === 'aporteGoal' || activeModal === 'withdrawGoal') {
      const targetCx = state.caixinhas.find((c) => c.id === selectedId);
      setTransVal(String(targetCx?.aporteMensal || 200));
    }

    if (activeModal === 'paydayConfig') {
      setPayType(state.configPagamento.tipo);
      setPayFixedDay(String(state.configPagamento.diaFixo || 5));
      setPayExactDate(state.configPagamento.dataExata || '');
    }

    if (activeModal === 'cmdk') {
      setCmdkQuery('');
      setCmdkSelectedIndex(0);
    }

    if (activeModal === 'quickEditValue') {
      setQuickEditVal(quickEditConfig ? String(quickEditConfig.initialValue) : '0');
    }
  }, [
    activeModal,
    selectedId,
    quickEditConfig,
    state.bancos,
    state.caixinhas,
    state.configPagamento,
    vaultConfig.autoLockMin,
    cxFire,
    expensePrefillAmount,
  ]);

  useEffect(() => {
    if (activeModal !== 'vaultSecurity') {
      setVaultPwd('');
      setVaultPwdConfirm('');
      setRotateCurrentSecret('');
      setRotateNewPwd('');
      setRotateConfirmPwd('');
      setRotateShowPwd(false);
      setRotateError(null);
      setRotateSuccessMsg(null);
      setImportVaultSecret('');
      setDeactivateVaultSecret('');
      setDeactivateVaultError(null);
      setDeactivateVaultBusy(false);
      setConfirmDeactivateVault(false);
    }
  }, [activeModal]);

  const handleCopyRecoveryKey = async (keyToCopy: string) => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API indisponível');
      }
      await navigator.clipboard.writeText(keyToCopy);
      setVaultCopiedKey(true);
      setVaultClipboardNotice('Copiada! Por segurança, a área de transferência será limpa em 30s.');
      if (clipboardClearTimerRef.current !== null) {
        window.clearTimeout(clipboardClearTimerRef.current);
      }
      clipboardClearTimerRef.current = window.setTimeout(async () => {
        clipboardClearTimerRef.current = null;
        try {
          if (typeof navigator.clipboard?.readText === 'function') {
            try {
              const currentClip = await navigator.clipboard.readText();
              if (currentClip && currentClip.trim() !== keyToCopy.trim()) {
                setVaultCopiedKey(false);
                setVaultClipboardNotice(null);
                return;
              }
            } catch {
              // Permissão de leitura não concedida ou aba em segundo plano: prossegue com limpeza defensiva
            }
          }
          await navigator.clipboard?.writeText('');
        } catch {
          // Ignora restrição do navegador caso a janela não esteja em foco após 30s
        } finally {
          setVaultCopiedKey(false);
          setVaultClipboardNotice(null);
        }
      }, 30_000);
    } catch {
      setVaultClipboardNotice(
        'Não foi possível copiar automaticamente. O navegador restringiu o acesso à área de transferência. Selecione e copie a chave manualmente.'
      );
    }
  };

  const backupStatusText =
    daysSinceBackup === null
      ? 'Último backup: ainda não realizado'
      : daysSinceBackup === 0
        ? 'Último backup: hoje'
        : daysSinceBackup === 1
          ? 'Último backup: há 1 dia'
          : `Último backup: há ${daysSinceBackup} dias`;

  const targetCaixinha = state.caixinhas.find((c) => c.id === selectedId);
  const despesasMes = state.despesasPorMes[state.competenciaAtual] || [];
  const targetExpense = despesasMes.find((d) => d.id === selectedId);
  const parsedQuick = parseQuickExpenseCommand(cmdkQuery);

  const quickActionsCatalog = [
    {
      id: 'nav-overview',
      label: 'Ir para Hoje',
      group: 'Navegação',
      keywords: 'visao geral inicio painel cockpit diaria segura orcamento 50 30 20',
      icon: LayoutDashboard,
      execute: () => {
        onNavigate('visao-geral');
        onClose();
      },
    },
    {
      id: 'nav-banks',
      label: 'Ir para Bancos & Saldos',
      group: 'Navegação',
      keywords: 'bancos contas saldo liquidez cdi custodia corrente',
      icon: Landmark,
      execute: () => {
        onNavigate('bancos');
        onClose();
      },
    },
    {
      id: 'nav-goals',
      label: 'Ir para Caixinhas & Aposentadoria FIRE',
      group: 'Navegação',
      keywords: 'caixinhas metas reserva emergencia aposentadoria fire independencia',
      icon: PiggyBank,
      execute: () => {
        onNavigate('caixinhas');
        onClose();
      },
    },
    {
      id: 'nav-payroll',
      label: 'Ir para Contracheque & INSS/IRRF',
      group: 'Navegação',
      keywords: 'contracheque salario folha clt inss irrf horas de vida holerite',
      icon: Wallet,
      execute: () => {
        onNavigate('contracheque');
        onClose();
      },
    },
    {
      id: 'nav-cards',
      label: 'Ir para Cartões & Simulador CDI',
      group: 'Navegação',
      keywords: 'cartoes credito fatura limite corte vencimento simulador parcelado vista',
      icon: CreditCard,
      execute: () => {
        onNavigate('cartoes');
        onClose();
      },
    },
    {
      id: 'nav-expenses',
      label: 'Ir para Despesas, Limites & Dívidas',
      group: 'Navegação',
      keywords: 'despesas contas pagar envelopes limites receitas extras dividas avalanche bola de neve',
      icon: Receipt,
      execute: () => {
        onNavigate('despesas');
        onClose();
      },
    },
    {
      id: 'nav-taxes',
      label: 'Ir para Impostos & Reforma Tributária (RTC)',
      group: 'Navegação',
      keywords: 'impostos tributos reforma tributaria rtc cbs ibs simples nacional nfse xml',
      icon: Scale,
      execute: () => {
        onNavigate('impostos');
        onClose();
      },
    },
    {
      id: 'nav-audit',
      label: 'Ir para Diagnóstico & Auditoria do App',
      group: 'Navegação',
      keywords: 'diagnostico auditoria integridade verificacao sistema',
      icon: ClipboardCheck,
      execute: () => {
        onNavigate('diagnostico');
        onClose();
      },
    },
    {
      id: 'act-new-expense',
      label: 'Registrar Nova Despesa',
      group: 'Cadastros Rápidos',
      keywords: 'nova despesa novo gasto lancar conta boleto parcelamento',
      icon: Plus,
      execute: () => {
        onOpenModal('newExpense');
      },
    },
    {
      id: 'act-pix',
      label: 'Executar Nova Transferência Pix',
      group: 'Cadastros Rápidos',
      keywords: 'nova transferencia pix entre contas movimentar saldo',
      icon: ArrowRightLeft,
      execute: () => {
        onOpenModal('pixTransfer');
      },
    },
    {
      id: 'act-new-bank',
      label: 'Cadastrar Novo Banco ou Conta',
      group: 'Cadastros Rápidos',
      keywords: 'novo banco nova conta bancaria carteira corretora',
      icon: Landmark,
      execute: () => {
        onOpenModal('newBank');
      },
    },
    {
      id: 'act-new-goal',
      label: 'Criar Nova Caixinha ou Meta',
      group: 'Cadastros Rápidos',
      keywords: 'nova caixinha nova meta objetivo reserva',
      icon: PiggyBank,
      execute: () => {
        onOpenModal('newGoal');
      },
    },
    {
      id: 'act-privacy',
      label: privacyMode ? 'Revelar Saldos (Desativar Modo Privacidade)' : 'Ocultar Saldos (Ativar Modo Privacidade)',
      group: 'Preferências & Segurança',
      keywords: 'alternar modo privacidade ocultar revelar saldos esconder blur',
      icon: privacyMode ? Eye : EyeOff,
      execute: () => {
        onTogglePrivacyMode();
        onClose();
      },
    },
    {
      id: 'act-theme',
      label: darkMode ? 'Ativar Tema Claro' : 'Ativar Tema Escuro',
      group: 'Preferências & Segurança',
      keywords: 'alternar tema claro escuro dark light aparencia modo noturno',
      icon: darkMode ? Sun : Moon,
      execute: () => {
        onToggleDarkMode();
        onClose();
      },
    },
    {
      id: 'act-vault',
      label: 'Abrir Cofre Zero-Knowledge (AES-256-GCM)',
      group: 'Preferências & Segurança',
      keywords: 'abrir cofre zero knowledge criptografia senha mestra seguranca trancar',
      icon: Shield,
      execute: () => {
        onOpenModal('vaultSecurity');
      },
    },
    {
      id: 'act-print-report',
      label: 'Imprimir ou Salvar Relatório do Mês (PDF)',
      group: 'Dados & Demonstração',
      keywords: 'imprimir pdf relatorio mensal exportar documento folha',
      icon: Printer,
      execute: () => {
        onClose();
        window.setTimeout(() => {
          onPrintReport?.();
        }, 180);
      },
    },
    {
      id: 'act-import-statement',
      label: 'Importar Extrato / Fatura (OFX ou CSV)',
      group: 'Dados & Demonstração',
      keywords: 'importar extrato fatura ofx csv banco cartao nubank itau',
      icon: Upload,
      execute: () => {
        onOpenModal('importStatement');
      },
    },
    {
      id: 'act-shortcuts',
      label: 'Ver Atalhos de Teclado (?)',
      group: 'Preferências & Segurança',
      keywords: 'atalhos teclado shortcuts ajuda ? comandos navegacao',
      icon: Keyboard,
      execute: () => {
        onOpenModal('keyboardShortcuts');
      },
    },
    {
      id: 'act-export-json',
      label: 'Exportar Backup Assinado SHA-256 (JSON v4.1)',
      group: 'Dados & Demonstração',
      keywords: 'exportar backup assinado sha-256 sha256 json baixar salvar copia',
      icon: Download,
      execute: () => {
        void onExportJSON();
        onClose();
      },
    },
    {
      id: 'act-demo',
      label: 'Carregar Cenário Demonstrativo',
      group: 'Dados & Demonstração',
      keywords: 'carregar cenario demo demonstrativo exemplo dados teste',
      icon: Database,
      execute: () => {
        onLoadDemoData();
        onClose();
      },
    },
  ];

  const normalizedCmdkQuery = normalizeSearchText(cmdkQuery);
  const filteredQuickActions = quickActionsCatalog.filter((item) => {
    if (!normalizedCmdkQuery) return true;
    const haystack = normalizeSearchText(`${item.label} ${item.group} ${item.keywords}`);
    return haystack.includes(normalizedCmdkQuery);
  });

  const quickCardTargets: Array<AppState['cartoes'][number] | null> =
    parsedQuick?.formaPagamento === 'Cartão de Crédito' && state.cartoes.length > 0
      ? state.cartoes
      : [null];

  const unifiedCmdkOptions = [
    ...(parsedQuick
      ? quickCardTargets.map((card, cardIdx) => ({
          id: cardIdx === 0 ? 'quick-expense-nlp' : `quick-expense-nlp-${card?.id ?? cardIdx}`,
          isQuickExpense: true as const,
          label: `Registrar Gasto: ${parsedQuick.descricao}${
            quickCardTargets.length > 1 && card ? ` · ${card.nome}` : ''
          }`,
          sublabel: `Categoria: ${parsedQuick.categoria} · Forma: ${parsedQuick.formaPagamento}`,
          amount: parsedQuick.valor,
          icon: Sparkles,
          execute: () => {
            const isCreditCard = parsedQuick.formaPagamento === 'Cartão de Crédito';
            onSaveNewExpense(
              parsedQuick.descricao,
              parsedQuick.valor,
              new Date().getDate(),
              parsedQuick.categoria,
              !isCreditCard,
              isCreditCard ? null : state.bancos[0]?.id || null,
              1,
              card ? { cartaoId: card.id, dataCompra: getLocalDateKey() } : null
            );
            onClose();
          },
        }))
      : []),
    ...filteredQuickActions.map((act) => ({
      id: act.id,
      isQuickExpense: false as const,
      label: act.label,
      sublabel: act.group,
      amount: null as number | null,
      icon: act.icon,
      execute: act.execute,
    })),
  ];

  const safeCmdkIndex =
    unifiedCmdkOptions.length > 0
      ? Math.min(cmdkSelectedIndex, unifiedCmdkOptions.length - 1)
      : -1;

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    dragStateRef.current = {
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
    };
    setIsDragging(true);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - dragStateRef.current.lastTime);
    const instantVy = ((e.clientY - dragStateRef.current.lastY) / dt) * 1000;
    dragStateRef.current.velocityY = dragStateRef.current.velocityY * 0.35 + instantVy * 0.65;
    dragStateRef.current.lastY = e.clientY;
    dragStateRef.current.lastTime = now;

    const rawDelta = e.clientY - dragStateRef.current.startY;
    const nextOffset = rawDelta < 0 ? rubberbandOffset(rawDelta, 320, 0.55) : rawDelta;
    setDragOffsetY(nextOffset);
  };

  const handleSheetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    if (shouldDismissSheetOnRelease(dragOffsetY, dragStateRef.current.velocityY, 110)) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  return (
    <AnimatePresence>
      {activeModal && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.1 : 0.2 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fintrack-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={sheetRef}
            key={activeModal}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: dragOffsetY, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            transition={
              isDragging
                ? { duration: 0 }
                : shouldReduceMotion
                  ? { duration: 0.12 }
                  : { type: 'spring', bounce: 0, duration: 0.32 }
            }
            className={
              activeModal === 'newExpense'
                ? 'apple-glass-sheet rounded-2xl w-full max-w-lg max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] flex flex-col overflow-hidden px-6 pt-3'
                : activeModal === 'importStatement'
                  ? 'apple-glass-sheet rounded-2xl w-full max-w-3xl max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] flex flex-col overflow-hidden px-6 pt-3'
                  : 'apple-glass-sheet rounded-2xl w-full max-w-lg px-6 pb-6 pt-3 max-h-[90vh] overflow-y-auto space-y-4'
            }
          >
            {/* Apple WWDC §2 / §6: 1:1 Tactile Drag Handle with Momentum Projection & Rubber-banding */}
            <div
              aria-hidden="true"
              onPointerDown={handleSheetPointerDown}
              onPointerMove={handleSheetPointerMove}
              onPointerUp={handleSheetPointerUp}
              onPointerCancel={handleSheetPointerUp}
              className="w-full py-2 -mt-1 flex shrink-0 justify-center cursor-grab active:cursor-grabbing select-none touch-none"
            >
              <div className="w-10 h-1.5 rounded-full bg-slate-300/90 dark:bg-slate-700/90" />
            </div>

        {/* QUICK VALUE EDIT (M3 FLUID & ACCESSIBLE REPLACEMENT FOR PROMPT) */}
        {activeModal === 'quickEditValue' && quickEditConfig && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = parseDecimalBR(quickEditVal) || 0;
              const finalVal = quickEditConfig.allowNegative ? num : Math.max(0, num);
              quickEditConfig.onConfirm(Math.round(finalVal * 100) / 100);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {quickEditConfig.title}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar janela"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {quickEditConfig.description}
            </p>
            <div>
              <label htmlFor="quick-edit-input" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Novo Valor (R$)
              </label>
              <input
                id="quick-edit-input"
                type="text"
                inputMode="decimal"
                pattern={
                  quickEditConfig?.allowNegative ? BR_SIGNED_DECIMAL_PATTERN : BR_DECIMAL_PATTERN
                }
                title={
                  quickEditConfig?.allowNegative
                    ? 'Informe um valor numérico, ex.: 1500,50 (saldos negativos são aceitos)'
                    : 'Informe um valor numérico não negativo, ex.: 1500,50'
                }
                autoComplete="off"
                autoFocus
                required
                value={quickEditVal}
                onChange={(e) => setQuickEditVal(e.target.value)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-base font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 privacy-val tabular-nums"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center"
              >
                Cancelar Edição
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salvar Alteração</span>
              </button>
            </div>
          </form>
        )}

        {/* COMMAND PALETTE SPOTLIGHT REAL (CTRL+K) */}
        {activeModal === 'cmdk' && (
          <div className="space-y-3">
            <h3 id="fintrack-modal-title" className="sr-only">
              Central de Comandos e Lançamento Rápido
            </h3>
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
              <input
                id="cmdk-search-input"
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="cmdk-options-listbox"
                aria-activedescendant={
                  safeCmdkIndex >= 0 ? `cmdk-opt-${unifiedCmdkOptions[safeCmdkIndex]?.id}` : undefined
                }
                autoFocus
                aria-label="Digite um gasto para lançamento rápido ou filtre uma ação do sistema"
                value={cmdkQuery}
                onChange={(e) => {
                  setCmdkQuery(e.target.value);
                  setCmdkSelectedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (unifiedCmdkOptions.length === 0) return;
                    const nextIdx = (safeCmdkIndex + 1) % unifiedCmdkOptions.length;
                    setCmdkSelectedIndex(nextIdx);
                    cmdkOptionRefs.current[nextIdx]?.scrollIntoView({ block: 'nearest' });
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (unifiedCmdkOptions.length === 0) return;
                    const prevIdx =
                      (safeCmdkIndex - 1 + unifiedCmdkOptions.length) % unifiedCmdkOptions.length;
                    setCmdkSelectedIndex(prevIdx);
                    cmdkOptionRefs.current[prevIdx]?.scrollIntoView({ block: 'nearest' });
                  } else if (e.key === 'Enter') {
                    // IME/teclado preditivo: Enter confirma a composição, não a ação.
                    if (e.nativeEvent.isComposing) return;
                    if (safeCmdkIndex >= 0 && unifiedCmdkOptions[safeCmdkIndex]) {
                      e.preventDefault();
                      unifiedCmdkOptions[safeCmdkIndex].execute();
                    }
                  }
                }}
                placeholder="Ex.: 'Almoço 38,50 pix', 'Cofre', 'Backup', 'Impostos'..."
                className="w-full min-h-[44px] bg-transparent text-sm text-slate-900 dark:text-white rounded-md px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar central de comandos"
                className="min-h-[44px] px-3 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0 inline-flex items-center justify-center"
              >
                Fechar
              </button>
            </div>

            {unifiedCmdkOptions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 mx-auto flex items-center justify-center">
                  <Search className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Nenhum comando ou lançamento encontrado
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Digite uma descrição com valor (ex.: &ldquo;Mercado 120,00 pix&rdquo;) para lançar na hora ou pesquise ações como Cofre, Backup ou Transferência.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCmdkQuery('');
                      setCmdkSelectedIndex(0);
                      document.getElementById('cmdk-search-input')?.focus();
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Limpar Busca
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenModal('newExpense')}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Registrar Gasto Manual</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                id="cmdk-options-listbox"
                role="listbox"
                aria-label="Ações rápidas e lançamentos sugeridos"
                className="max-h-80 overflow-y-auto space-y-1 pr-0.5"
              >
                {unifiedCmdkOptions.map((opt, idx) => {
                  const IconComp = opt.icon;
                  const isSelected = idx === safeCmdkIndex;
                  if (opt.isQuickExpense) {
                    return (
                      <button
                        key={opt.id}
                        id={`cmdk-opt-${opt.id}`}
                        ref={(el) => {
                          cmdkOptionRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setCmdkSelectedIndex(idx)}
                        onClick={opt.execute}
                        className={`w-full min-h-[48px] text-left rounded-xl p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer border ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600'
                            : 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                        }`}
                      >
                        <div className="text-xs min-w-0">
                          <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{opt.label}</span>
                          </div>
                          <div className="text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                            {opt.sublabel}
                          </div>
                        </div>
                        <span className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-mono text-xs font-bold shrink-0 inline-flex items-center gap-1.5 tabular-nums">
                          <span>Lançar</span>
                          <span className="privacy-val">{fmtBRL(opt.amount ?? 0)}</span>
                          <CornerDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={opt.id}
                      id={`cmdk-opt-${opt.id}`}
                      ref={(el) => {
                        cmdkOptionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setCmdkSelectedIndex(idx)}
                      onClick={opt.execute}
                      className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <IconComp
                          className={`w-4 h-4 shrink-0 ${
                            isSelected
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 hidden sm:inline">
                        {opt.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Use ↑ ↓ para navegar e Enter para executar</span>
              <span className="font-mono">Ctrl + K / ⌘K</span>
            </div>
          </div>
        )}

        {/* MODAL: NOVA CONTA BANCÁRIA */}
        {activeModal === 'newBank' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!bankNome.trim()) return;
              onSaveBank(
                bankNome.trim(),
                bankTipo,
                parseDecimalBR(bankSaldo) || 0,
                bankRende,
                bankRende ? parseDecimalBR(bankPctCdi) || 100 : 0
              );
              setBankNome('');
              setBankSaldo('');
              setBankPctCdi('100');
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Cadastrar Conta Bancária</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="bank-nome" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Nome da Instituição
              </label>
              <input
                id="bank-nome"
                type="text"
                required
                value={bankNome}
                onChange={(e) => setBankNome(e.target.value)}
                placeholder="Ex: Nubank, Itaú, Inter, Carteira"
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bank-tipo" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Tipo de Conta
                </label>
                <select
                  id="bank-tipo"
                  value={bankTipo}
                  onChange={(e) => setBankTipo(e.target.value as any)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Conta Digital">Conta Digital</option>
                  <option value="Conta Corrente">Conta Corrente</option>
                  <option value="Investimento">Corretora / Investimento</option>
                  <option value="Dinheiro Físico">Carteira (Espécie)</option>
                </select>
              </div>
              <div>
                <label htmlFor="bank-saldo" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Saldo Atual (R$)
                </label>
                <input
                  id="bank-saldo"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_SIGNED_DECIMAL_PATTERN}
                  title="Informe o saldo inicial com vírgula ou ponto, ex.: 1500,50"
                  required
                  value={bankSaldo}
                  onChange={(e) => setBankSaldo(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
              <label htmlFor="bank-rende" className="min-h-[44px] flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  id="bank-rende"
                  type="checkbox"
                  checked={bankRende}
                  onChange={(e) => setBankRende(e.target.checked)}
                />
                <span>O saldo desta conta rende automaticamente no CDI?</span>
              </label>
              {bankRende && (
                <div>
                  <label htmlFor="bank-pct-cdi" className="text-xs text-slate-600 dark:text-slate-400 block mb-1">Percentual do CDI (%)</label>
                  <input
                    id="bank-pct-cdi"
                    type="text"
                    inputMode="decimal"
                    pattern={BR_DECIMAL_PATTERN}
                    title="Informe o percentual do CDI, ex.: 100"
                    value={bankPctCdi}
                    onChange={(e) => setBankPctCdi(e.target.value)}
                    className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Cadastro
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Conta
              </button>
            </div>
          </form>
        )}

        {/* MODAL: TRANSFERÊNCIA PIX */}
        {activeModal === 'pixTransfer' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPixError(null);
              const val = parseDecimalBR(pixVal) || 0;
              if (state.bancos.length < 2) {
                setPixError(
                  'Não foi possível concluir a transferência Pix. É necessário ter pelo menos duas contas cadastradas. Cadastre outra conta na aba Bancos & Saldos antes de transferir.'
                );
                return;
              }
              if (!pixOrig || !pixDest || pixOrig === pixDest) {
                setPixError(
                  'Não foi possível concluir a transferência Pix. As contas de origem e destino selecionadas são idênticas. Escolha duas instituições diferentes para movimentar o saldo.'
                );
                return;
              }
              if (val <= 0) {
                setPixError(
                  'Não foi possível concluir a transferência Pix. O valor informado precisa ser maior que zero. Digite um valor positivo em reais.'
                );
                return;
              }
              onExecutePix(pixOrig, pixDest, val);
              setPixVal('');
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Transferência Pix entre Contas</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="pix-orig" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Conta de Origem (Sai de)
              </label>
              <select
                id="pix-orig"
                value={pixOrig}
                disabled={state.bancos.length < 2}
                onChange={(e) => {
                  setPixOrig(e.target.value);
                  if (pixError) setPixError(null);
                }}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-60"
              >
                {state.bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {privacyMode ? `${b.nome} (R$ •••••)` : `${b.nome} (${fmtBRL(b.saldo)})`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pix-dest" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Conta de Destino (Entra em)
              </label>
              <select
                id="pix-dest"
                value={pixDest}
                disabled={state.bancos.length < 2}
                onChange={(e) => {
                  setPixDest(e.target.value);
                  if (pixError) setPixError(null);
                }}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-60"
              >
                {state.bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {privacyMode ? `${b.nome} (R$ •••••)` : `${b.nome} (${fmtBRL(b.saldo)})`}
                  </option>
                ))}
              </select>
            </div>
            {state.bancos.length < 2 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <span>Cadastre pelo menos duas contas bancárias para transferir entre contas.</span>
                <button
                  type="button"
                  onClick={() => onOpenModal('newBank')}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0 cursor-pointer"
                >
                  Cadastrar conta
                </button>
              </div>
            )}
            <div>
              <label htmlFor="pix-val" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Valor da Transferência (R$)
              </label>
              <input
                id="pix-val"
                type="text"
                inputMode="decimal"
                pattern={BR_DECIMAL_PATTERN}
                title="Informe o valor da transferência, ex.: 250,00"
                required
                value={pixVal}
                onChange={(e) => {
                  setPixVal(e.target.value);
                  if (pixError) setPixError(null);
                }}
                placeholder="0,00"
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
              />
            </div>
            {pixError && (
              <p role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{pixError}</span>
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Transferência
              </button>
              <button
                type="submit"
                disabled={state.bancos.length < 2}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Transferência
              </button>
            </div>
          </form>
        )}

        {/* MODAL: NOVA CAIXINHA / META */}
        {activeModal === 'newGoal' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!goalNome.trim()) return;
              onSaveGoal(
                goalNome.trim(),
                goalTipo,
                parseDecimalBR(goalSaldo) || 0,
                parseDecimalBR(goalAporte) || 0,
                parseDecimalBR(goalMeta) || 0,
                goalInst.trim() || 'Nubank (100% CDI)'
              );
              setGoalNome('');
              setGoalSaldo('0');
              setGoalAporte('250');
              setGoalMeta('5000');
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Criar Nova Caixinha / Meta</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="goal-nome" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Nome do Objetivo
              </label>
              <input
                id="goal-nome"
                type="text"
                required
                value={goalNome}
                onChange={(e) => setGoalNome(e.target.value)}
                placeholder="Ex: Reserva de Emergência, Troca de Notebook, IPVA"
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-tipo" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Categoria da Meta
                </label>
                <select
                  id="goal-tipo"
                  value={goalTipo}
                  onChange={(e) => setGoalTipo(e.target.value as any)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="emergencia">Reserva de Emergência</option>
                  <option value="viagem">Consumo Programado / Viagem</option>
                  <option value="outros">Outro Objetivo</option>
                </select>
              </div>
              <div>
                <label htmlFor="goal-inst" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Onde fica guardado?
                </label>
                <input
                  id="goal-inst"
                  type="text"
                  value={goalInst}
                  onChange={(e) => setGoalInst(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="goal-saldo" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Saldo Já Guardado
                </label>
                <input
                  id="goal-saldo"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o saldo atual com vírgula ou ponto, ex.: 1500,50"
                  value={goalSaldo}
                  onChange={(e) => setGoalSaldo(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="goal-aporte" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Aporte Mensal (R$)
                </label>
                <input
                  id="goal-aporte"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o aporte mensal, ex.: 350,00"
                  value={goalAporte}
                  onChange={(e) => setGoalAporte(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="goal-meta" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Meta Final (R$)
                </label>
                <input
                  id="goal-meta"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe a meta final, ex.: 30000,00"
                  value={goalMeta}
                  onChange={(e) => setGoalMeta(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Criação
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Meta
              </button>
            </div>
          </form>
        )}

        {/* MODAL: CONFIGURAR APOSENTADORIA FIRE */}
        {activeModal === 'fireConfig' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveFireGoal(
                fireNome.trim() || 'Independência Financeira (Aposentadoria FIRE)',
                parseDecimalBR(fireSaldo) || 0,
                parseDecimalBR(fireAporte) || 0,
                fireInst.trim() || 'Tesouro IPCA+ / XP'
              );
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Configurar Plano de Independência Financeira (FIRE)
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="fire-nome" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Título do Pote de Longo Prazo
              </label>
              <input
                id="fire-nome"
                type="text"
                required
                value={fireNome}
                onChange={(e) => setFireNome(e.target.value)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="fire-saldo" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Saldo Já Investido Hoje (R$)
                </label>
                <input
                  id="fire-saldo"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o patrimônio atual, ex.: 45000,00"
                  required
                  value={fireSaldo}
                  onChange={(e) => setFireSaldo(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="fire-aporte" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Aporte Mensal Planejado (R$)
                </label>
                <input
                  id="fire-aporte"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o aporte mensal, ex.: 1200,00"
                  required
                  value={fireAporte}
                  onChange={(e) => setFireAporte(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="fire-inst" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Corretora / Custódia
              </label>
              <input
                id="fire-inst"
                type="text"
                value={fireInst}
                onChange={(e) => setFireInst(e.target.value)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Ajuste
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Plano FIRE
              </button>
            </div>
          </form>
        )}

        {/* MODAL: APORTAR OU RESGATAR DE CAIXINHA */}
        {(activeModal === 'aporteGoal' || activeModal === 'withdrawGoal') && targetCaixinha && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onExecuteGoalTransfer(
                targetCaixinha.id,
                transBankId,
                parseDecimalBR(transVal) || 0,
                activeModal === 'aporteGoal' ? 'aporte' : 'withdraw'
              );
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {activeModal === 'aporteGoal'
                  ? `Aportar em ${targetCaixinha.nome}`
                  : `Resgatar de ${targetCaixinha.nome}`}
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="goal-trans-val" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Valor (R$) — Saldo na Caixinha: <span className="privacy-val tabular-nums">{fmtBRL(targetCaixinha.saldo)}</span>
              </label>
              <input
                id="goal-trans-val"
                type="text"
                inputMode="decimal"
                pattern={BR_DECIMAL_PATTERN}
                title="Informe o valor do aporte, ex.: 500,00"
                required
                value={transVal}
                onChange={(e) => setTransVal(e.target.value)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="goal-trans-bank" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                {activeModal === 'aporteGoal'
                  ? 'Debitar de qual Conta Bancária?'
                  : 'Creditar em qual Conta Bancária?'}
              </label>
              {state.bancos.length === 0 ? (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
                >
                  <span>Cadastre uma conta bancária para realizar essa movimentação.</span>
                  <button
                    type="button"
                    onClick={() => onOpenModal('newBank')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Cadastrar conta
                  </button>
                </div>
              ) : (
                <select
                  id="goal-trans-bank"
                  value={transBankId}
                  onChange={(e) => setTransBankId(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {state.bancos.map((b) => (
                    <option key={b.id} value={b.id}>
                      {privacyMode ? `${b.nome} (Saldo: R$ •••••)` : `${b.nome} (Saldo: ${fmtBRL(b.saldo)})`}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {activeModal === 'aporteGoal' ? 'Cancelar Aporte' : 'Cancelar Resgate'}
              </button>
              <button
                type="submit"
                disabled={state.bancos.length === 0}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
              >
                {activeModal === 'aporteGoal' ? 'Confirmar Aporte' : 'Confirmar Resgate'}
              </button>
            </div>
          </form>
        )}

        {/* MODAL: NOVO CARTÃO DE CRÉDITO */}
        {activeModal === 'newCard' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!cardNome.trim()) return;
              onSaveCard(
                cardNome.trim(),
                Math.min(31, Math.max(1, parseInt(cardCorte, 10) || 10)),
                Math.min(31, Math.max(1, parseInt(cardVenc, 10) || 17)),
                cardBeneficio,
                parseDecimalBR(cardLimite) || 5000,
                parseDecimalBR(cardFatura) || 0
              );
              setCardNome('');
              setCardCorte('10');
              setCardVenc('17');
              setCardLimite('5000');
              setCardFatura('0');
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Cadastrar Cartão de Crédito</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="card-nome" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Nome do Cartão
              </label>
              <input
                id="card-nome"
                type="text"
                required
                value={cardNome}
                onChange={(e) => setCardNome(e.target.value)}
                placeholder="Ex: Nubank Ultravioleta, Itaú Click"
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="card-corte" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Dia de Fechamento
                </label>
                <input
                  id="card-corte"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,2}"
                  title="Dia do mês do corte, entre 1 e 31"
                  value={cardCorte}
                  onChange={(e) => setCardCorte(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="card-venc" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Dia de Vencimento
                </label>
                <input
                  id="card-venc"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,2}"
                  title="Dia do mês do vencimento, entre 1 e 31"
                  value={cardVenc}
                  onChange={(e) => setCardVenc(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="card-limite" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Limite Total (R$)
                </label>
                <input
                  id="card-limite"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o limite do cartão, ex.: 8000,00"
                  value={cardLimite}
                  onChange={(e) => setCardLimite(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="card-fatura" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Fatura Aberta (R$)
                </label>
                <input
                  id="card-fatura"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe a fatura atual, ex.: 1250,40"
                  value={cardFatura}
                  onChange={(e) => setCardFatura(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="card-beneficio" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Benefício
                </label>
                <select
                  id="card-beneficio"
                  value={cardBeneficio}
                  onChange={(e) => setCardBeneficio(e.target.value as any)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Cashback">Cashback</option>
                  <option value="Milhas">Milhas / Pontos</option>
                  <option value="SemAnuidade">Sem Anuidade</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Cadastro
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

        {/* MODAL: REGISTRAR GASTO AVULSO */}
        {activeModal === 'newExpense' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!expDesc.trim()) return;
              const valor = parseDecimalBR(expVal) || 0;
              if (valor > MAX_SAFE_MONEY) {
                setExpValorError(
                  `Não foi possível registrar. O valor excede o máximo aceito de ${fmtBRL(MAX_SAFE_MONEY)}. Informe um valor menor e tente novamente.`
                );
                return;
              }
              const parcelasNum = Math.max(1, Math.min(48, parseInt(expParcelas, 10) || 1));
              onSaveNewExpense(
                expDesc.trim(),
                valor,
                Math.min(31, Math.max(1, parseInt(expDia, 10) || 15)),
                expCat,
                expPaga,
                expPaga ? expBankId || null : null,
                parcelasNum,
                expCartao ? { cartaoId: expCartao.id, dataCompra: expDataCompra || getLocalDateKey() } : null
              );
              setExpDesc('');
              setExpVal('');
              setExpDia('15');
              setExpPaga(false);
              setExpParcelas('1');
              setExpCartaoId('');
              setExpDataCompra(getLocalDateKey());
              onClose();
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex shrink-0 items-center justify-between pb-4">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {expCartao
                  ? 'Registrar Compra no Cartão'
                  : `Registrar Gasto em ${formatMonthYear(state.competenciaAtual)}`}
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-4">
            <div>
              <label htmlFor="exp-desc" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Descrição do Gasto
              </label>
            <input
              id="exp-desc"
              type="text"
              required
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Ex: Supermercado, Farmácia, Almoço"
              className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            </div>

            {state.cartoes.length > 0 && (
              <div>
                <label htmlFor="exp-forma" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Forma de pagamento
                </label>
                <select
                  id="exp-forma"
                  value={expCartaoId}
                  onChange={(e) => setExpCartaoId(e.target.value)}
                  className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">Pix, débito ou dinheiro</option>
                  {state.cartoes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Cartão de crédito: {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atalhos rápidos de valor">
              {[25, 50, 100, 200, 350].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setExpVal(String(v))}
                  aria-label={`Preencher valor com R$ ${v}`}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 cursor-pointer tabular-nums"
                >
                  Usar R$ {v}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="exp-val" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Valor (R$)
                </label>
                <input
                  id="exp-val"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o valor do gasto, ex.: 38,50"
                  required
                  aria-invalid={expValorError ? true : undefined}
                  aria-describedby={expValorError ? 'exp-val-erro' : undefined}
                  value={expVal}
                  onChange={(e) => {
                    setExpVal(e.target.value);
                    if (expValorError) setExpValorError(null);
                  }}
                  placeholder="0,00"
                  className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              {expCartao ? (
                <div aria-live="polite">
                  <label htmlFor="exp-compra" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Data da compra
                  </label>
                  <input
                    id="exp-compra"
                    type="date"
                    required
                    aria-describedby="exp-compra-ajuda"
                    value={expDataCompra}
                    onChange={(e) => setExpDataCompra(e.target.value)}
                    className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="exp-dia" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Dia Vencimento
                  </label>
                  <input
                    id="exp-dia"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{1,2}"
                    title="Dia do mês do vencimento, entre 1 e 31"
                    value={expDia}
                    onChange={(e) => setExpDia(e.target.value)}
                    className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              )}
              <div>
                <label htmlFor="exp-cat" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Categoria
                </label>
                <select
                  id="exp-cat"
                  value={expCat}
                  onChange={(e) => setExpCat(e.target.value as any)}
                  className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Alimentação">Alimentação (50%)</option>
                  <option value="Transporte">Transporte (50%)</option>
                  <option value="Moradia">Moradia (50%)</option>
                  <option value="Conectividade">Conectividade (50%)</option>
                  <option value="Utilidades">Utilidades (50%)</option>
                  <option value="Saúde">Saúde (50%)</option>
                  <option value="Educação">Educação (50%)</option>
                  <option value="Impostos">Impostos (50%)</option>
                  <option value="Lazer">Lazer (30%)</option>
                  <option value="Assinaturas">Assinaturas (30%)</option>
                  <option value="Imprevisto">Imprevisto (30%)</option>
                  <option value="Outros">Outros (30%)</option>
                </select>
              </div>
            </div>

            {expFatura && (
              <p id="exp-compra-ajuda" className="text-xs text-slate-600 dark:text-slate-400">
                Entra na fatura que fecha em {formatarDiaMes(expFatura.closeDate)} e vence em{' '}
                {formatarDiaMes(expFatura.dueDate)}. O pagamento é feito pela fatura do cartão.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="exp-parcelas" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Parcelas (1x a 48x)
                </label>
                <input
                  id="exp-parcelas"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,2}"
                  title="Quantidade de parcelas, entre 1 e 48"
                  value={expParcelas}
                  onChange={(e) => setExpParcelas(e.target.value)}
                  className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              {(() => {
                const nParc = Math.max(1, Math.min(48, parseInt(expParcelas, 10) || 1));
                const totalVal = parseDecimalBR(expVal) || 0;
                if (nParc <= 1 || totalVal <= 0) return null;
                return (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium pb-2">
                    {nParc}x de <span className="font-mono font-bold privacy-val tabular-nums">{fmtBRL(totalVal / nParc)}</span>/mês
                  </p>
                );
              })()}
            </div>

            {expValorError && (
              <div
                id="exp-val-erro"
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{expValorError}</span>
              </div>
            )}

            {!expCartao && (
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
              <label htmlFor="exp-paga" className="min-h-[44px] flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  id="exp-paga"
                  type="checkbox"
                  checked={expPaga}
                  onChange={(e) => setExpPaga(e.target.checked)}
                />
                <span>Já foi pago agora (debitar imediatamente do saldo bancário)</span>
              </label>
              {expPaga && (
                <div>
                  <label htmlFor="exp-bank" className="sr-only">
                    Conta Bancária para débito
                  </label>
                  {state.bancos.length === 0 ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200"
                    >
                      <span>Nenhuma conta cadastrada; será marcado sem débito bancário.</span>
                      <button
                        type="button"
                        onClick={() => onOpenModal('newBank')}
                        className="min-h-[44px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0 cursor-pointer"
                      >
                        Cadastrar conta
                      </button>
                    </div>
                  ) : (
                    <select
                      id="exp-bank"
                      aria-label="Conta Bancária para débito"
                      value={expBankId}
                      onChange={(e) => setExpBankId(e.target.value)}
                      className="w-full min-h-[48px] sm:min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      {state.bancos.map((b) => (
                        <option key={b.id} value={b.id}>
                          {privacyMode ? `Debitar de: ${b.nome} (R$ •••••)` : `Debitar de: ${b.nome} (${fmtBRL(b.saldo)})`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
            )}
            </div>

            <div
              className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800 min-[375px]:flex-row min-[375px]:justify-end"
              style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
            >
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] w-full px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-[375px]:w-auto"
              >
                Cancelar Lançamento
              </button>
              <button
                type="submit"
                className="min-h-[48px] w-full px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer min-[375px]:w-auto"
              >
                {expCartao ? 'Registrar Compra' : 'Registrar Gasto'}
              </button>
            </div>
          </form>
        )}

        {/* MODAL: QUITAR DESPESA */}
        {activeModal === 'payExpense' && targetExpense && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirmPayExpense(targetExpense.id, payBankId || null);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Marcar conta como paga</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Despesa selecionada:</span>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {targetExpense.descricao}
              </div>
              <div className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 privacy-val tabular-nums">
                {fmtBRL(targetExpense.valor)}
              </div>
            </div>
            <div>
              <label htmlFor="pay-bank" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Debitar de qual Conta Bancária?
              </label>
              <select
                id="pay-bank"
                value={payBankId}
                onChange={(e) => setPayBankId(e.target.value)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="">Apenas marcar como paga (sem debitar de banco)</option>
                {state.bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {privacyMode ? `${b.nome} (Saldo: R$ •••••)` : `${b.nome} (Saldo: ${fmtBRL(b.saldo)})`}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Manter Pendente
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Pagamento
              </button>
            </div>
          </form>
        )}

        {/* MODAL: DEFINIR LIMITE POR CATEGORIA */}
        {activeModal === 'defineLimit' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const total = parseDecimalBR(limitTotal);
              if (!limitCategoria) {
                setLimitError(
                  'Não foi possível salvar o limite. Nenhuma categoria foi escolhida. Selecione a categoria do limite e tente novamente.'
                );
                return;
              }
              if (!Number.isFinite(total) || total <= 0) {
                setLimitError(
                  'Não foi possível salvar o limite. O valor informado é inválido ou igual a zero. Digite um valor em reais maior que zero.'
                );
                return;
              }
              if (total > MAX_SAFE_MONEY) {
                setLimitError(
                  `Não foi possível salvar o limite. O valor excede o máximo aceito de ${fmtBRL(MAX_SAFE_MONEY)}. Informe um valor menor.`
                );
                return;
              }
              onSaveLimit(limitCategoria as ExpenseItem['categoria'], total, limitCadencia);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Definir limite por categoria</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[48px] min-w-[48px] sm:min-h-[44px] sm:min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="limit-categoria" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Categoria do limite
              </label>
              <select
                id="limit-categoria"
                value={limitCategoria}
                onChange={(e) => {
                  setLimitCategoria(e.target.value);
                  if (limitError) setLimitError(null);
                }}
                className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {categoriasSemLimite.map((categoria) => (
                  <option key={categoria} value={categoria}>
                    {categoria}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="limit-total" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Limite mensal (R$)
              </label>
              <input
                id="limit-total"
                type="text"
                inputMode="decimal"
                pattern={BR_DECIMAL_PATTERN}
                title="Informe o limite mensal, ex.: 400,00"
                required
                value={limitTotal}
                onChange={(e) => {
                  setLimitTotal(e.target.value);
                  if (limitError) setLimitError(null);
                }}
                placeholder="0,00"
                className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="limit-cadencia" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Cadência do limite
              </label>
              <select
                id="limit-cadencia"
                aria-describedby="limit-cadencia-ajuda"
                value={limitCadencia}
                onChange={(e) => setLimitCadencia(e.target.value as typeof limitCadencia)}
                className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="semanal">Semanal (4x no mês)</option>
                <option value="quinzenal">Quinzenal (2x no mês)</option>
                <option value="mensal">Mensal (1x no mês)</option>
                <option value="fds">Fim de semana (4x no mês)</option>
              </select>
              <p id="limit-cadencia-ajuda" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                A cadência só divide o limite em metas por ciclo; o acompanhamento é sempre mensal.
              </p>
            </div>
            {limitError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{limitError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Limite
              </button>
            </div>
          </form>
        )}

        {/* MODAL: PAGAR FATURA DO CARTÃO */}
        {activeModal === 'payInvoice' && payInvoiceTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirmPayInvoice(payBankId || null);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">Pagar fatura do cartão</h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[48px] min-w-[48px] sm:min-h-[44px] sm:min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">{payInvoiceTarget.card.nome}</span>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {payInvoiceTarget.due.daysUntilDue < 0 ? 'Venceu' : 'Vence'} em{' '}
                {formatDayMonthFromIso(payInvoiceTarget.due.dueOn)} ·{' '}
                {payInvoiceTarget.due.count === 1
                  ? '1 compra'
                  : `${payInvoiceTarget.due.count} compras`}
              </div>
              <div className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 privacy-val tabular-nums">
                {fmtBRL(payInvoiceTarget.due.total)}
              </div>
            </div>
            <ul aria-label="Compras desta fatura" className="max-h-40 space-y-1 overflow-y-auto text-xs">
              {payInvoiceTarget.due.items.map(({ competencia, expense }) => (
                <li key={`${competencia}-${expense.id}`} className="flex items-center justify-between gap-3">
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
            <div>
              <label htmlFor="pay-invoice-bank" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Debitar de qual Conta Bancária?
              </label>
              <select
                id="pay-invoice-bank"
                value={payBankId}
                onChange={(e) => setPayBankId(e.target.value)}
                className="w-full min-h-[48px] sm:min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="">Apenas marcar como paga (sem debitar de banco)</option>
                {state.bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {privacyMode ? `${b.nome} (Saldo: R$ •••••)` : `${b.nome} (Saldo: ${fmtBRL(b.saldo)})`}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Manter Pendente
              </button>
              <button
                type="submit"
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Pagar Fatura
              </button>
            </div>
          </form>
        )}

        {/* MODAL: MOLDE DE CONTAS RECORRENTES (CRUD COMPLETO) */}
        {activeModal === 'templateModal' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Molde Central de Despesas Fixas Recorrentes
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Toda conta ativa cadastrada aqui é replicada automaticamente quando você consulta ou avança para um novo mês.
            </p>

            {state.despesasFixasMolde.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 text-center space-y-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Nenhuma despesa recorrente cadastrada
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cadastre contas mensais como aluguel, luz ou internet abaixo para automatizar todas as competências futuras.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto border-t border-b border-slate-100 dark:border-slate-800">
                {state.despesasFixasMolde.map((m) => {
                  const isEditingThis = editingTplId === m.id;
                  if (isEditingThis) {
                    return (
                      <form
                        key={m.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          setEditTplError(null);
                          const descClean = editTplDesc.trim();
                          const valNum = parseDecimalBR(editTplVal);
                          const diaNum = parseInt(editTplDia, 10);
                          if (!descClean) {
                            setEditTplError(
                              'Não foi possível salvar a conta fixa. A descrição está em branco. Informe o nome da despesa recorrente.'
                            );
                            return;
                          }
                          if (!Number.isFinite(valNum) || valNum < 0) {
                            setEditTplError(
                              'Não foi possível salvar a conta fixa. O valor informado é inválido. Digite um valor igual ou maior que zero.'
                            );
                            return;
                          }
                          onUpdateTemplateItem({
                            ...m,
                            descricao: descClean,
                            valorPadrao: valNum,
                            diaVencimento: Number.isFinite(diaNum) ? Math.max(1, Math.min(31, diaNum)) : 10,
                            categoria: editTplCat,
                          });
                          setEditingTplId(null);
                        }}
                        className="py-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40 px-2 rounded-lg my-1"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label htmlFor={`edit-tpl-desc-${m.id}`} className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                              Descrição da Conta
                            </label>
                            <input
                              id={`edit-tpl-desc-${m.id}`}
                              type="text"
                              required
                              value={editTplDesc}
                              onChange={(e) => setEditTplDesc(e.target.value)}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label htmlFor={`edit-tpl-val-${m.id}`} className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                              Valor Padrão (R$)
                            </label>
                            <input
                              id={`edit-tpl-val-${m.id}`}
                              type="text"
                              inputMode="decimal"
                              pattern={BR_DECIMAL_PATTERN}
                              title="Informe o valor mensal, ex.: 120,00"
                              required
                              value={editTplVal}
                              onChange={(e) => setEditTplVal(e.target.value)}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                            />
                          </div>
                          <div>
                            <label htmlFor={`edit-tpl-dia-${m.id}`} className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                              Dia de Vencimento (1–31)
                            </label>
                            <input
                              id={`edit-tpl-dia-${m.id}`}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]{1,2}"
                              title="Dia do mês do vencimento, entre 1 e 31"
                              required
                              value={editTplDia}
                              onChange={(e) => setEditTplDia(e.target.value)}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white tabular-nums"
                            />
                          </div>
                          <div>
                            <label htmlFor={`edit-tpl-cat-${m.id}`} className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                              Categoria
                            </label>
                            <select
                              id={`edit-tpl-cat-${m.id}`}
                              value={editTplCat}
                              onChange={(e) => setEditTplCat(e.target.value as ExpenseItem['categoria'])}
                              className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                            >
                              {MODAL_EXPENSE_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        {editTplError && (
                          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            {editTplError}
                          </p>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTplId(null);
                              setEditTplError(null);
                            }}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Cancelar Edição
                          </button>
                          <button
                            type="submit"
                            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Salvar Alterações
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white truncate">{m.descricao}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              m.ativa
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {m.ativa ? 'Ativa' : 'Pausada'}
                          </span>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {m.categoria} · Dia {m.diaVencimento} · <span className="privacy-val tabular-nums font-mono">{fmtBRL(m.valorPadrao)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTplId(m.id);
                            setEditTplDesc(m.descricao);
                            setEditTplVal(String(m.valorPadrao));
                            setEditTplDia(String(m.diaVencimento));
                            setEditTplCat(m.categoria);
                            setEditTplError(null);
                          }}
                          aria-label={`Editar conta fixa ${m.descricao}`}
                          className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleTemplateItem(m.id)}
                          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center justify-center ${
                            m.ativa
                              ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 hover:bg-emerald-100'
                          }`}
                        >
                          {m.ativa ? 'Pausar Conta' : 'Ativar Conta'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTemplateItem(m.id)}
                          aria-label={`Remover ${m.descricao} do molde`}
                          className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tplDesc.trim()) return;
                onAddTemplateItem(
                  tplDesc.trim(),
                  parseDecimalBR(tplVal) || 0,
                  Math.min(31, Math.max(1, parseInt(tplDia, 10) || 10)),
                  tplCat
                );
                setTplDesc('');
                setTplVal('');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2"
            >
              <div className="sm:col-span-2">
                <label htmlFor="tpl-desc" className="sr-only">
                  Nome da conta fixa
                </label>
                <input
                  id="tpl-desc"
                  type="text"
                  required
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="Nome da conta fixa"
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="tpl-val" className="sr-only">
                  Valor padrão em reais
                </label>
                <input
                  id="tpl-val"
                  type="text"
                  inputMode="decimal"
                  pattern={BR_DECIMAL_PATTERN}
                  title="Informe o valor mensal, ex.: 120,00"
                  required
                  value={tplVal}
                  onChange={(e) => setTplVal(e.target.value)}
                  placeholder="Valor (R$)"
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white privacy-val tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tpl-dia" className="sr-only">
                  Dia de vencimento
                </label>
                <input
                  id="tpl-dia"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,2}"
                  title="Dia do mês do vencimento, entre 1 e 31"
                  value={tplDia}
                  onChange={(e) => setTplDia(e.target.value)}
                  placeholder="Dia venc."
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tpl-cat" className="sr-only">
                  Categoria da conta fixa
                </label>
                <select
                  id="tpl-cat"
                  value={tplCat}
                  onChange={(e) => setTplCat(e.target.value as any)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {MODAL_EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="min-h-[44px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cadastrar Conta Fixa</span>
              </button>
            </form>
          </div>
        )}

        {/* MODAL: RECEBER SALÁRIO (SALARY SORTER) */}
        {activeModal === 'receiveSalary' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirmReceiveSalary(salBankId, salAutoAporte);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Orquestrador de Salário (Pague-se Primeiro)
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                Salário Líquido Apurado:
              </span>
              <div className="font-mono text-2xl font-extrabold text-emerald-900 dark:text-white mt-0.5 privacy-val tabular-nums">
                {fmtBRL(state.salario.liquido)}
              </div>
            </div>
            {(state.salariosRecebidosMeses || []).includes(state.competenciaAtual) && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  O salário desta competência já foi creditado anteriormente. Confirme apenas se estiver registrando um adiantamento ou crédito complementar.
                </p>
              </div>
            )}
            <div>
              <label htmlFor="sal-bank" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Depositar em qual Conta Bancária?
              </label>
              {state.bancos.length === 0 ? (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
                >
                  <span>Cadastre pelo menos uma conta bancária para receber seu salário.</span>
                  <button
                    type="button"
                    onClick={() => onOpenModal('newBank')}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Cadastrar conta
                  </button>
                </div>
              ) : (
                <select
                  id="sal-bank"
                  value={salBankId}
                  onChange={(e) => setSalBankId(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {state.bancos.map((b) => (
                    <option key={b.id} value={b.id}>
                      {privacyMode ? `${b.nome} (Saldo atual: R$ •••••)` : `${b.nome} (Saldo atual: ${fmtBRL(b.saldo)})`}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <label htmlFor="sal-auto-aporte" className="min-h-[44px] flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                id="sal-auto-aporte"
                type="checkbox"
                checked={salAutoAporte}
                onChange={(e) => setSalAutoAporte(e.target.checked)}
              />
              <span>
                Separar automaticamente os aportes programados das Caixinhas (
                <span className="privacy-val tabular-nums">{fmtBRL(state.caixinhas.reduce((s, c) => s + c.aporteMensal, 0))}</span>)
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Crédito
              </button>
              <button
                type="submit"
                disabled={state.bancos.length === 0}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Recebimento
              </button>
            </div>
          </form>
        )}

        {/* MODAL: DATA DO PAGAMENTO */}
        {activeModal === 'paydayConfig' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSavePaydayConfig(payType, Math.min(31, Math.max(1, parseInt(payFixedDay, 10) || 5)), payExactDate || null);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Regra da Data do Próximo Salário
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="payday-type" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Regra de Recebimento
              </label>
              <select
                id="payday-type"
                value={payType}
                onChange={(e) => setPayType(e.target.value as any)}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="quintoDiaUtil">5º Dia Útil do Mês (Padrão CLT)</option>
                <option value="diaFixo">Dia Fixo do Mês (ex: dia 5, 15, 25, 30)</option>
                <option value="dataExata">Data Manual Específica</option>
              </select>
            </div>
            {payType === 'diaFixo' && (
              <div>
                <label htmlFor="payday-fixed-day" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Dia do Mês (1 a 31)
                </label>
                <input
                  id="payday-fixed-day"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,2}"
                  title="Dia fixo do pagamento, entre 1 e 31"
                  value={payFixedDay}
                  onChange={(e) => setPayFixedDay(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            )}
            {payType === 'dataExata' && (
              <div>
                <label htmlFor="payday-exact-date" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Data do Próximo Pagamento
                </label>
                <input
                  id="payday-exact-date"
                  type="date"
                  value={payExactDate}
                  onChange={(e) => setPayExactDate(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar Alteração
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Regra
              </button>
            </div>
          </form>
        )}

        {/* MODAL: CENTRAL DE BACKUP & EXPORTAÇÃO */}
        {activeModal === 'backup' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Central de Backup, Planilhas & Dados
              </h3>
              <button type="button" onClick={onClose} aria-label="Fechar janela" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Seus dados ficam neste navegador. Exporte uma cópia assinada para restaurar em outro dispositivo com verificação de integridade.
            </p>

            <div
              role="status"
              className={`rounded-xl border px-3.5 py-3 flex items-start gap-2.5 ${
                daysSinceBackup !== null && daysSinceBackup < 30
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
              }`}
            >
              <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <strong className="text-xs font-bold block">{backupStatusText}</strong>
                <span className="text-xs leading-relaxed block">
                  {hasRegisteredData
                    ? daysSinceBackup !== null && daysSinceBackup < 30
                      ? 'Seu backup está em dia. Exporte novamente após alterações importantes.'
                      : 'Exporte um backup agora para evitar perda dos dados locais.'
                    : 'O backup ficará disponível assim que você cadastrar seus dados financeiros.'}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Exportar Backup Assinado (JSON v4.1)
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block leading-relaxed">
                    Inclui assinatura SHA-256 para detectar corrupção ou alterações no arquivo.
                  </span>
                  {vaultActive && (
                    <span className="text-xs text-amber-800 dark:text-amber-300 block leading-relaxed pt-1">
                      A assinatura não criptografa o JSON. Para proteger os dados no arquivo, use o backup .vault na área do cofre.
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void onExportJSON()}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exportar Backup</span>
                </button>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Exportar Despesas da Competência Ativa (CSV / Excel)
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Planilha com as despesas de {formatMonthYear(state.competenciaAtual)} e proteção anti-injeção.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onExportCSV}
                  className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  Exportar CSV
                </button>
              </div>

              {onPrintReport && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                      Relatório Mensal para Impressão / PDF
                    </strong>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Resumo de saldo livre, despesas, limites e contas de {formatMonthYear(state.competenciaAtual)}.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      window.setTimeout(() => {
                        onPrintReport();
                      }, 180);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Imprimir Relatório</span>
                  </button>
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Importar Extrato ou Fatura Bancária (OFX / CSV)
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Leia arquivos OFX ou CSV 100% offline com pré-visualização e detecção de duplicatas.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenModal('importStatement')}
                  className="min-h-[48px] sm:min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Importar OFX / CSV</span>
                </button>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Restaurar Backup (JSON)
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Importa um arquivo JSON do seu dispositivo (compatível com a versão anterior).
                  </span>
                </div>
                <label className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-emerald-500">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Carregar</span>
                  <input
                    type="file"
                    accept=".json"
                    aria-label="Selecionar arquivo JSON de backup para restaurar"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        onImportJSON(f);
                        onClose();
                      }
                    }}
                  />
                </label>
              </div>

              <div className="border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <strong className="text-xs font-bold text-rose-800 dark:text-rose-300 block">
                      Apagar Todos os Dados (Zerar App)
                    </strong>
                    <span className="text-xs text-rose-700/90 dark:text-rose-300/90">
                      Remove todas as contas, caixinhas, cartões e despesas cadastradas localmente.
                    </span>
                  </div>
                  {!confirmReset && (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Zerar Dados
                    </button>
                  )}
                </div>
                {confirmReset && (
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-rose-200/70 dark:border-rose-900/50">
                    <span className="text-xs font-semibold text-rose-800 dark:text-rose-300 mr-auto">
                      Confirma apagar tudo?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetFactory();
                        onClose();
                      }}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmar Exclusão
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODAL: CENTRAL DO COFRE ZERO-KNOWLEDGE (AES-256-GCM) */}
        {activeModal === 'vaultSecurity' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Cofre Zero-Knowledge (AES-256-GCM)
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar janela"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Status da Criptografia Local
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  vaultActive
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {vaultActive ? 'Ativo (PBKDF2-600k + AES-GCM)' : 'Desativado'}
              </span>
            </div>

            {lastGeneratedRecoveryKey && (
              <div
                role="region"
                aria-label="Chave de recuperação gerada"
                className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Guarde sua Recovery Key de Emergência (120 bits)</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Esta chave permite recuperar seu cofre caso esqueça a senha mestra. Ela não é salva em nenhum servidor.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white select-all tracking-wider privacy-val">
                    {lastGeneratedRecoveryKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyRecoveryKey(lastGeneratedRecoveryKey)}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {vaultCopiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{vaultCopiedKey ? 'Copiada' : 'Copiar Chave'}</span>
                  </button>
                </div>
                {vaultClipboardNotice && (
                  <p role="status" className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    {vaultClipboardNotice}
                  </p>
                )}
              </div>
            )}

            {!vaultActive ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setVaultError(null);
                  const strength = evaluatePasswordStrength(vaultPwd);
                  if (!strength.valid) {
                    setVaultError(strength.feedback);
                    return;
                  }
                  if (vaultPwd !== vaultPwdConfirm) {
                    setVaultError('A confirmação da senha mestra não confere.');
                    return;
                  }
                  setVaultBusy(true);
                  try {
                    const recoveryKey = generateRecoveryKey();
                    await onActivateVault(vaultPwd, recoveryKey, vaultAutoLock);
                    setVaultPwd('');
                    setVaultPwdConfirm('');
                  } catch (err) {
                    setVaultError(err instanceof Error ? err.message : 'Erro ao ativar o cofre.');
                  } finally {
                    setVaultBusy(false);
                  }
                }}
                className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Ativar Proteção com Senha Mestra
                </h4>

                <div>
                  <label htmlFor="vault-new-pwd" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Nova Senha Mestra (mínimo {MIN_VAULT_PASSWORD_LENGTH} caracteres)
                  </label>
                  <div className="relative">
                    <input
                      id="vault-new-pwd"
                      type={vaultShowPwd ? 'text' : 'password'}
                      minLength={MIN_VAULT_PASSWORD_LENGTH}
                      required
                      value={vaultPwd}
                      onChange={(e) => setVaultPwd(e.target.value)}
                      placeholder="Digite uma senha forte..."
                      className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-12 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setVaultShowPwd((v) => !v)}
                      aria-label={vaultShowPwd ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {vaultShowPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {vaultPwd.length > 0 && (() => {
                    const res = evaluatePasswordStrength(vaultPwd);
                    const barColors = [
                      'bg-rose-500',
                      'bg-amber-500',
                      'bg-yellow-500',
                      'bg-emerald-500',
                      'bg-emerald-600',
                    ];
                    const widthPct = `${Math.max(15, (res.score / 4) * 100)}%`;
                    return (
                      <div className="mt-2 space-y-1">
                        <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className={`h-full transition-all ${barColors[res.score]}`} style={{ width: widthPct }} />
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Força: <strong className="capitalize">{res.level.replace('-', ' ')}</strong> — {res.feedback}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label htmlFor="vault-confirm-pwd" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Confirmar Senha Mestra
                  </label>
                  <input
                    id="vault-confirm-pwd"
                    type={vaultShowPwd ? 'text' : 'password'}
                    minLength={MIN_VAULT_PASSWORD_LENGTH}
                    required
                    value={vaultPwdConfirm}
                    onChange={(e) => setVaultPwdConfirm(e.target.value)}
                    placeholder="Repita a senha mestra"
                    className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="vault-autolock-init" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Bloqueio Automático por Inatividade
                  </label>
                  <select
                    id="vault-autolock-init"
                    value={vaultAutoLock}
                    onChange={(e) => setVaultAutoLock(Number(e.target.value))}
                    className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {AUTO_LOCK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {vaultError && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {vaultError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={vaultBusy}
                  className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{vaultBusy ? 'Derivando chave e cifrando...' : 'Ativar Cofre Zero-Knowledge'}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div>
                  <label htmlFor="vault-autolock-active" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Bloqueio Automático por Inatividade
                  </label>
                  <select
                    id="vault-autolock-active"
                    value={vaultConfig.autoLockMin}
                    onChange={(e) => onUpdateVaultAutoLock(Number(e.target.value))}
                    className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {AUTO_LOCK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      void onLockVaultNow();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Trancar Agora</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportVault}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Exportar Backup .vault</span>
                  </button>
                </div>

                <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
                  <summary className="min-h-[44px] px-3 py-2.5 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                    <RefreshCw className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>Rotacionar Senha Mestra</span>
                  </summary>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setRotateError(null);
                      setRotateSuccessMsg(null);
                      const strength = evaluatePasswordStrength(rotateNewPwd);
                      if (!rotateCurrentSecret.trim()) {
                        setRotateError('Informe sua Senha Mestra ou Recovery Key atual para autorizar a rotação.');
                        return;
                      }
                      if (!strength.valid) {
                        setRotateError(strength.feedback);
                        return;
                      }
                      if (rotateNewPwd !== rotateConfirmPwd) {
                        setRotateError('A confirmação da nova senha não confere. Digite a mesma senha nos dois campos.');
                        return;
                      }

                      setRotateBusy(true);
                      try {
                        const result = await onRotateVaultPassword(rotateCurrentSecret, rotateNewPwd);
                        if (!result.ok) {
                          setRotateError(result.error || 'Não foi possível rotacionar a senha. Tente novamente.');
                          return;
                        }
                        setRotateCurrentSecret('');
                        setRotateNewPwd('');
                        setRotateConfirmPwd('');
                        setRotateSuccessMsg('Senha rotacionada. A credencial e a Recovery Key anteriores deixaram de funcionar.');
                      } finally {
                        setRotateBusy(false);
                      }
                    }}
                    className="space-y-3 border-t border-slate-200 dark:border-slate-800 p-3.5"
                  >
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Uma nova Recovery Key será gerada. Guarde-a antes de fechar esta janela; a chave anterior será invalidada.
                    </p>
                    <div>
                      <label htmlFor="vault-rotate-current" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                        Senha Mestra ou Recovery Key atual
                      </label>
                      <input
                        id="vault-rotate-current"
                        type="password"
                        autoComplete="current-password"
                        required
                        disabled={rotateBusy}
                        value={rotateCurrentSecret}
                        onChange={(e) => setRotateCurrentSecret(e.target.value)}
                        className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="vault-rotate-new" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                        Nova Senha Mestra
                      </label>
                      <div className="relative">
                        <input
                          id="vault-rotate-new"
                          type={rotateShowPwd ? 'text' : 'password'}
                          autoComplete="new-password"
                          minLength={MIN_VAULT_PASSWORD_LENGTH}
                          required
                          disabled={rotateBusy}
                          value={rotateNewPwd}
                          onChange={(e) => setRotateNewPwd(e.target.value)}
                          className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-12 py-2 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setRotateShowPwd((visible) => !visible)}
                          aria-label={rotateShowPwd ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 cursor-pointer"
                        >
                          {rotateShowPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {rotateNewPwd && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                          {evaluatePasswordStrength(rotateNewPwd).feedback}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="vault-rotate-confirm" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                        Confirmar Nova Senha
                      </label>
                      <input
                        id="vault-rotate-confirm"
                        type={rotateShowPwd ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={MIN_VAULT_PASSWORD_LENGTH}
                        required
                        disabled={rotateBusy}
                        value={rotateConfirmPwd}
                        onChange={(e) => setRotateConfirmPwd(e.target.value)}
                        className="w-full min-h-[44px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    {rotateError && (
                      <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300 leading-relaxed">
                        {rotateError}
                      </p>
                    )}
                    {rotateSuccessMsg && (
                      <p role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 leading-relaxed">
                        {rotateSuccessMsg}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={rotateBusy}
                      className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>{rotateBusy ? 'Rotacionando com segurança...' : 'Rotacionar Senha e Gerar Chave'}</span>
                    </button>
                  </form>
                </details>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  {!confirmDeactivateVault ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeactivateVault(true);
                        setDeactivateVaultSecret('');
                        setDeactivateVaultError(null);
                      }}
                      className="min-h-[44px] inline-flex items-center text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Desativar Cofre (salvar dados sem criptografia)
                    </button>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!deactivateVaultSecret.trim()) {
                          setDeactivateVaultError(
                            'Informe sua Senha Mestra ou Recovery Key atual para confirmar a desativação.'
                          );
                          return;
                        }
                        setDeactivateVaultBusy(true);
                        setDeactivateVaultError(null);
                        try {
                          const ok = await onDeactivateVault(deactivateVaultSecret);
                          if (ok) {
                            setDeactivateVaultSecret('');
                            setConfirmDeactivateVault(false);
                          } else {
                            setDeactivateVaultError(
                              'Não foi possível desativar o cofre. A senha mestra ou Recovery Key informada está incorreta. Verifique a credencial e tente novamente.'
                            );
                          }
                        } finally {
                          setDeactivateVaultBusy(false);
                        }
                      }}
                      className="space-y-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg p-3"
                    >
                      <p className="text-xs text-rose-800 dark:text-rose-300 font-semibold">
                        Remover criptografia local? Confirme sua credencial atual para salvar os dados sem proteção do cofre.
                      </p>
                      <div>
                        <label
                          htmlFor="vault-deactivate-secret"
                          className="text-xs font-semibold text-rose-900 dark:text-rose-200 block mb-1"
                        >
                          Senha Mestra ou Recovery Key atual
                        </label>
                        <input
                          id="vault-deactivate-secret"
                          type="password"
                          autoComplete="current-password"
                          required
                          disabled={deactivateVaultBusy}
                          aria-invalid={Boolean(deactivateVaultError)}
                          aria-describedby={deactivateVaultError ? 'vault-deactivate-error' : undefined}
                          value={deactivateVaultSecret}
                          onChange={(e) => {
                            setDeactivateVaultSecret(e.target.value);
                            if (deactivateVaultError) setDeactivateVaultError(null);
                          }}
                          placeholder="Digite sua senha atual ou Recovery Key..."
                          className="w-full bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      {deactivateVaultError && (
                        <p
                          id="vault-deactivate-error"
                          role="alert"
                          className="text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{deactivateVaultError}</span>
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={deactivateVaultBusy}
                          onClick={() => {
                            setConfirmDeactivateVault(false);
                            setDeactivateVaultSecret('');
                            setDeactivateVaultError(null);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={deactivateVaultBusy || !deactivateVaultSecret.trim()}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {deactivateVaultBusy ? 'Validando...' : 'Desativar Cofre'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Importar Backup Cifrado (.vault v4.0 ou v3.4) */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Importar Backup Cifrado (.vault)
                  </strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Compatível com envelopes cifrados v4.0 e legado v3.4.
                  </span>
                </div>
                <label className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-emerald-500">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Selecionar .vault</span>
                  <input
                    type="file"
                    accept=".vault,.json"
                    aria-label="Selecionar arquivo .vault cifrado"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      setImportVaultFile(f);
                      setImportVaultSecret('');
                      setImportVaultError(null);
                    }}
                  />
                </label>
              </div>

              {importVaultFile && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!importVaultSecret.trim()) return;
                    setImportVaultBusy(true);
                    setImportVaultError(null);
                    try {
                      const res = await onImportVault(importVaultFile, importVaultSecret);
                      if (!res.ok) {
                        setImportVaultError(res.error || 'Falha ao decifrar arquivo .vault.');
                      } else {
                        setImportVaultFile(null);
                        setImportVaultSecret('');
                        onClose();
                      }
                    } finally {
                      setImportVaultBusy(false);
                    }
                  }}
                  className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800"
                >
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Arquivo: <strong>{importVaultFile.name}</strong>
                  </p>
                  <div>
                    <label htmlFor="vault-import-secret" className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                      Senha Mestra ou Recovery Key do arquivo
                    </label>
                    <input
                      id="vault-import-secret"
                      type="password"
                      required
                      value={importVaultSecret}
                      onChange={(e) => setImportVaultSecret(e.target.value)}
                      placeholder="Digite a senha ou Recovery Key..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  {importVaultError && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{importVaultError}</span>
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImportVaultFile(null);
                        setImportVaultSecret('');
                        setImportVaultError(null);
                      }}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={importVaultBusy}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {importVaultBusy ? 'Decifrando...' : 'Desbloquear & Importar'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* MODAL: ATALHOS DE TECLADO (?) */}
        {activeModal === 'keyboardShortcuts' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 id="fintrack-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Atalhos de Teclado
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar janela"
                className="min-h-[48px] sm:min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Navegue e lance movimentações sem tirar as mãos do teclado. Atalhos de tecla única não disparam enquanto você digita em um campo de texto.
            </p>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              {[
                { keys: 'Ctrl + K / ⌘ + K', desc: 'Abrir busca e lançamento rápido' },
                { keys: 'N', desc: 'Registrar nova despesa' },
                { keys: 'P', desc: 'Ocultar ou revelar valores financeiros (Modo Privacidade)' },
                { keys: '?', desc: 'Abrir ou fechar este guia de atalhos' },
                { keys: 'Esc', desc: 'Fechar a janela ou painel aberto' },
                { keys: 'Setas / Home / End', desc: 'Alternar entre seções quando o foco está nas abas' },
              ].map((shortcut) => (
                <li
                  key={shortcut.keys}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                >
                  <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    {shortcut.desc}
                  </span>
                  <kbd className="shrink-0 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {shortcut.keys}
                  </kbd>
                </li>
              ))}
            </ul>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] sm:min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Fechar guia
              </button>
            </div>
          </div>
        )}

        {/* MODAL: IMPORTADOR OFFLINE DE EXTRATO / FATURA (OFX & CSV) */}
        {activeModal === 'importStatement' && onConfirmImportStatement && (
          <StatementImportModal
            state={state}
            categories={MODAL_EXPENSE_CATEGORIES}
            privacyMode={privacyMode}
            onClose={onClose}
            onConfirmImport={onConfirmImportStatement}
          />
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
