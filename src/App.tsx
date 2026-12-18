import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AppState,
  createBackupEnvelopeV41,
  createDemoSampleState,
  DEFAULT_STATE,
  fmtBRL,
  formatDayMonthFromIso,
  formatMonthYear,
  getDaysSinceLastBackup,
  getLocalDateKey,
  getLocalMonthKey,
  LAST_BACKUP_AT_KEY,
  loadAppStateDetailed,
  MAX_BACKUP_FILE_BYTES,
  normalizeState,
  recordBackupTimestamp,
  safeGetStorageItem,
  safeJsonParse,
  safeSetStorageItem,
  sanitizeCsvCell,
  saveAppState,
  STORAGE_KEY,
  verifyAndImportBackupJson,
} from './utils/storage';
import {
  addExtraIncomeWithBank,
  addMoney,
  appendLedgerEntry,
  applyExpensePaymentToAccount,
  BankAccount,
  buildPatrimonySnapshot,
  CardInvoiceSummary,
  Caixinha,
  CardPurchaseInput,
  CreditCard,
  DebtItem,
  deleteExpenseFromList,
  deleteExpensesBatchFromList,
  deleteExtraIncomeWithBank,
  deleteInstallmentGroupPending,
  editExpenseAmountInList,
  executeGoalTransfer,
  ExpenseItem,
  ExtraIncomeItem,
  fromCents,
  generateInstallmentExpenses,
  getCardInvoiceDates,
  getNextPaydayInfo,
  hasPatrimonySnapshotChanged,
  LedgerEntry,
  matchesExpenseOriginBank,
  MAX_LEDGER_ITEMS,
  MAX_SAFE_MONEY,
  payCardInvoice,
  payExpenseInList,
  payExpensesBatchInList,
  receiveSalary,
  refundExpenseInList,
  refundExpensePaymentToAccount,
  subMoney,
  sumMoney,
  syncTemplatesToMonth,
  toCents,
  toggleExtraIncomeWithBank,
  updateExpenseInList,
  updateExpensesCategoryBatchInList,
  upsertPatrimonySnapshot,
} from './utils/financeMath';
import { resolveCompetenceDateKey } from './utils/diagnostics';
import {
  createVaultSession,
  decryptVaultPayload,
  encryptWithVaultSession,
  isEncryptedVaultEnvelope,
  loadVaultSessionConfig,
  rotateVaultMasterPassword,
  saveVaultSessionConfig,
  unlockVaultWithSession,
  VAULT_SESSION_CONFIG_KEY,
  VaultSession,
  VaultSessionConfig,
} from './utils/cryptoVault';
import { OverviewTab } from './components/OverviewTab';
import type {
  ExpenseCategoryFilter,
  ExpenseStatusFilter,
} from './components/ExpensesTab';
import { ActiveModalType, AppModals, QuickEditConfig } from './components/AppModals';
import { MobilePrimaryNav } from './components/MobilePrimaryNav';
import { MoreTab } from './components/MoreTab';
import { PrintableMonthlyReport } from './components/PrintableMonthlyReport';
import {
  applyImportedStatementBatch,
  type ImportedTransactionDraft,
} from './utils/statementImport';
import {
  DEFAULT_TAB_BY_DESTINATION,
  getMobileDestination,
  resolveMobileTab,
  type AppTab,
  type MobileDestination,
} from './utils/navigation';

const AuditDiagnosticView = lazy(() =>
  import('./components/AuditDiagnosticView').then((m) => ({ default: m.AuditDiagnosticView }))
);
const TaxRtcTab = lazy(() => import('./components/TaxRtcTab'));
const BanksTab = lazy(() =>
  import('./components/BanksAndGoalsTab').then((m) => ({ default: m.BanksTab }))
);
const GoalsTab = lazy(() =>
  import('./components/BanksAndGoalsTab').then((m) => ({ default: m.GoalsTab }))
);
const PayrollTab = lazy(() =>
  import('./components/PayrollAndCardsTab').then((m) => ({ default: m.PayrollTab }))
);
const CardsTab = lazy(() =>
  import('./components/PayrollAndCardsTab').then((m) => ({ default: m.CardsTab }))
);
const ExpensesTab = lazy(() =>
  import('./components/ExpensesTab').then((m) => ({ default: m.ExpensesTab }))
);

const TabLoadingFallback: React.FC<{ label: string }> = ({ label }) => (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
  >
    Carregando {label}...
  </div>
);
import {
  Eye,
  EyeOff,
  Moon,
  Sun,
  Search,
  Download,
  Plus,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Shield,
  Scale,
  House,
  Landmark,
  PiggyBank,
  Wallet,
  CreditCard as CreditCardIcon,
  ReceiptText,
  MonitorSmartphone,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Printer,
  type LucideIcon,
} from 'lucide-react';

const genId = (prefix: string) =>
  `${prefix}_${crypto.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;

/** Evento beforeinstallprompt: permite disparar um fluxo de instalação próprio. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

/** iOS/iPadOS não dispara beforeinstallprompt; a instalação é manual via Safari. */
const isIOSLike = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1));

const maskMonetaryText = (message: string) =>
  message.replace(/(?:[-−]\s*)?R\$\s*(?:[-−]\s*)?\d+(?:[.,]\d+)*/g, 'R$ •••••');

const purgePlaintextBackups = () => {
  try {
    localStorage.removeItem(`${STORAGE_KEY}_backup`);
    localStorage.removeItem(`${STORAGE_KEY}_corrupt_backup`);
  } catch {
    // Ignora indisponibilidade de storage
  }
};

export default function App() {
  const [initialLoad] = useState(() => loadAppStateDetailed());
  const [state, setState] = useState<AppState>(() => initialLoad.state);
  const [isVaultLocked, setIsVaultLocked] = useState<boolean>(() => initialLoad.status === 'vault_locked');
  const [vaultConfig, setVaultConfig] = useState<VaultSessionConfig>(() => loadVaultSessionConfig());
  const [vaultActive, setVaultActive] = useState<boolean>(
    () => initialLoad.status === 'vault_locked' || loadVaultSessionConfig().enabled
  );
  const [lastGeneratedRecoveryKey, setLastGeneratedRecoveryKey] = useState<string | null>(null);
  const [unlockSecret, setUnlockSecret] = useState('');
  const [unlockShowSecret, setUnlockShowSecret] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);

  const [storageWarning, setStorageWarning] = useState<'vault_locked' | 'corrupt' | null>(() =>
    initialLoad.status === 'corrupt' ? 'corrupt' : null
  );
  const [activeTab, setActiveTab] = useState<string>('visao-geral');
  const [lastMobileTabs, setLastMobileTabs] = useState<Record<MobileDestination, AppTab>>(() => ({
    ...DEFAULT_TAB_BY_DESTINATION,
  }));
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<ExpenseStatusFilter>('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<ExpenseCategoryFilter>('all');
  const [expenseSearchQuery, setExpenseSearchQuery] = useState('');
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quickEditConfig, setQuickEditConfig] = useState<QuickEditConfig | null>(null);
  const [expenseFormCard, setExpenseFormCard] = useState<{ cardId: string; token: number } | null>(null);
  const [expensePrefillAmount, setExpensePrefillAmount] = useState<number | null>(null);
  const [payInvoiceTarget, setPayInvoiceTarget] = useState<{
    card: CreditCard;
    due: NonNullable<CardInvoiceSummary['due']>;
  } | null>(null);
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => safeGetStorageItem('FINTRACK_PRIVACIDADE') === '1');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = safeGetStorageItem('FINTRACK_M3_THEME');
    if (saved) return saved === 'dark';
    return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  });
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [daysSinceBackup, setDaysSinceBackup] = useState<number | null>(() => getDaysSinceLastBackup());
  const [canInstallApp, setCanInstallApp] = useState(false);
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const installPromptEventRef = useRef<BeforeInstallPromptEvent | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const desktopTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mobileTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const skipSaveRef = useRef<boolean>(initialLoad.status === 'vault_locked');
  const lastSaveErrorRef = useRef<string | null>(null);
  const vaultSessionRef = useRef<VaultSession | null>(null);
  const encryptSeqRef = useRef<number>(0);
  const latestStateRef = useRef<AppState>(state);
  const dirtyVaultPersistRef = useRef<boolean>(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const vaultActiveRef = useRef<boolean>(vaultActive);
  const isVaultLockedRef = useRef<boolean>(isVaultLocked);
  const isLockingRef = useRef<boolean>(false);

  const showToast = useCallback(
    (message: string, onUndo?: () => void) => {
      setToast({
        message: privacyMode ? maskMonetaryText(message) : message,
        onUndo,
      });
    },
    [privacyMode]
  );

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  useEffect(() => {
    const destination = getMobileDestination(activeTab);
    if (!destination) return;
    const tab = activeTab as AppTab;
    setLastMobileTabs((current) =>
      current[destination] === tab ? current : { ...current, [destination]: tab }
    );
  }, [activeTab]);

  useEffect(() => {
    vaultActiveRef.current = vaultActive;
  }, [vaultActive]);

  useEffect(() => {
    isVaultLockedRef.current = isVaultLocked;
  }, [isVaultLocked]);

  const lockVaultNow = useCallback(async (options?: { skipFlush?: boolean }) => {
    if (isLockingRef.current) return;
    isLockingRef.current = true;
    try {
      encryptSeqRef.current += 1;
      if (
        !options?.skipFlush &&
        vaultActiveRef.current &&
        vaultSessionRef.current &&
        dirtyVaultPersistRef.current
      ) {
        try {
          const envelope = await encryptWithVaultSession(
            latestStateRef.current,
            vaultSessionRef.current
          );
          safeSetStorageItem(STORAGE_KEY, JSON.stringify(envelope));
        } catch {
          // Fail-closed: mesmo se o flush final falhar, conclui o bloqueio e limpa a memória.
        }
      }
      vaultSessionRef.current = null;
      dirtyVaultPersistRef.current = false;
      skipSaveRef.current = true;
      isVaultLockedRef.current = true;
      const emptyState = structuredClone(DEFAULT_STATE);
      latestStateRef.current = emptyState;
      setLastGeneratedRecoveryKey(null);
      setState(emptyState);
      setSelectedId(null);
      setActiveModal(null);
      setQuickEditConfig(null);
      setToast(null);
      setUnlockSecret('');
      setUnlockShowSecret(false);
      setUnlockError(null);
      setStorageWarning(null);
      setIsVaultLocked(true);
    } finally {
      isLockingRef.current = false;
    }
  }, []);

  // Alert on initial corrupt storage
  useEffect(() => {
    if (initialLoad.status === 'corrupt') {
      showToast('Dados corrompidos detectados e preservados em backup local de diagnóstico.');
    }
  }, [initialLoad.status, showToast]);

  // Auto-lock por inatividade quando o cofre está ativo e desbloqueado (incluindo despertar pós-suspensão SO)
  useEffect(() => {
    if (!vaultActive || isVaultLocked || vaultConfig.autoLockMin <= 0) return;
    const timeoutMs = vaultConfig.autoLockMin * 60 * 1000;
    lastActivityAtRef.current = Date.now();
    let timerId = 0;

    const scheduleRemaining = () => {
      window.clearTimeout(timerId);
      const elapsed = Date.now() - lastActivityAtRef.current;
      const remaining = timeoutMs - elapsed;
      if (remaining <= 0) {
        void lockVaultNow();
        return;
      }
      timerId = window.setTimeout(() => {
        if (Date.now() - lastActivityAtRef.current >= timeoutMs) {
          void lockVaultNow();
        } else {
          scheduleRemaining();
        }
      }, remaining);
    };

    scheduleRemaining();

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastActivityAtRef.current >= timeoutMs) {
        void lockVaultNow();
        return;
      }
      if (now - lastActivityAtRef.current < 1000) return;
      lastActivityAtRef.current = now;
      scheduleRemaining();
    };

    const handleWakeCheck = () => {
      if (Date.now() - lastActivityAtRef.current >= timeoutMs) {
        void lockVaultNow();
      } else if (document.visibilityState !== 'hidden') {
        scheduleRemaining();
      }
    };

    const activityEvents: (keyof WindowEventMap)[] = ['pointerdown', 'keydown'];
    activityEvents.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleWakeCheck);
    window.addEventListener('focus', handleWakeCheck);

    return () => {
      window.clearTimeout(timerId);
      activityEvents.forEach((ev) => window.removeEventListener(ev, recordActivity));
      document.removeEventListener('visibilitychange', handleWakeCheck);
      window.removeEventListener('focus', handleWakeCheck);
    };
  }, [vaultActive, isVaultLocked, vaultConfig.autoLockMin, lockVaultNow]);

  // Sync state to localStorage (plaintext or AES-256-GCM encrypted when vault is active)
  useEffect(() => {
    if (isVaultLocked) return;

    const comp = state.competenciaAtual;
    if (!state.despesasPorMes[comp]) {
      const { list } = syncTemplatesToMonth(comp, [], state.despesasFixasMolde || []);
      setState((prev) => ({
        ...prev,
        despesasPorMes: {
          ...prev.despesasPorMes,
          [comp]: list,
        },
      }));
      return;
    }
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      dirtyVaultPersistRef.current = false;
      return;
    }

    if (vaultActive) {
      const session = vaultSessionRef.current;
      if (!session) return;
      dirtyVaultPersistRef.current = true;
      const seq = ++encryptSeqRef.current;
      const snapshotToPersist = state;
      const timer = window.setTimeout(async () => {
        try {
          const envelope = await encryptWithVaultSession(snapshotToPersist, session);
          if (seq !== encryptSeqRef.current) return;
          const ok = safeSetStorageItem(STORAGE_KEY, JSON.stringify(envelope));
          if (ok) {
            dirtyVaultPersistRef.current = false;
          } else {
            showToast('Não foi possível salvar o cofre cifrado no armazenamento local.');
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Erro ao cifrar dados do cofre.';
          showToast(errMsg);
        }
      }, 300);
      return () => window.clearTimeout(timer);
    }

    dirtyVaultPersistRef.current = false;
    const res = saveAppState(state);
    if (!res.ok) {
      const errMsg = res.error || 'Erro ao salvar dados localmente.';
      if (lastSaveErrorRef.current !== errMsg) {
        lastSaveErrorRef.current = errMsg;
        const isQuota = /quota/i.test(errMsg);
        showToast(
          isQuota
            ? 'Armazenamento local cheio (QuotaExceededError). Exporte um backup JSON e libere espaço.'
            : `Não foi possível salvar no armazenamento local: ${errMsg}`
        );
      }
    } else {
      lastSaveErrorRef.current = null;
    }
  }, [state, isVaultLocked, vaultActive, showToast]);

  // Automatic capture of active competence patrimony snapshot (keeps historical series fresh without manual friction)
  const activeMonthExpenses = state.despesasPorMes[state.competenciaAtual];
  useEffect(() => {
    if (isVaultLocked) return;
    const comp = state.competenciaAtual;
    const despesasMes = activeMonthExpenses || [];
    const hasData =
      state.bancos.length > 0 ||
      state.caixinhas.length > 0 ||
      (state.dividas || []).length > 0 ||
      despesasMes.length > 0;
    if (!hasData) return;

    const nextSnap = buildPatrimonySnapshot({
      competencia: comp,
      bancos: state.bancos,
      caixinhas: state.caixinhas,
      dividas: state.dividas || [],
      despesasMes,
    });
    const existing = (state.historicoPatrimonio || []).find((s) => s.competencia === comp);
    if (!hasPatrimonySnapshotChanged(existing, nextSnap)) return;

    setState((prev) => {
      const prevComp = prev.competenciaAtual;
      const prevDespesas = prev.despesasPorMes[prevComp] || [];
      const computed = buildPatrimonySnapshot({
        competencia: prevComp,
        bancos: prev.bancos,
        caixinhas: prev.caixinhas,
        dividas: prev.dividas || [],
        despesasMes: prevDespesas,
      });
      const prevExisting = (prev.historicoPatrimonio || []).find(
        (s) => s.competencia === prevComp
      );
      if (!hasPatrimonySnapshotChanged(prevExisting, computed)) return prev;
      return {
        ...prev,
        historicoPatrimonio: upsertPatrimonySnapshot(prev.historicoPatrimonio, computed),
      };
    });
  }, [
    isVaultLocked,
    state.competenciaAtual,
    state.bancos,
    state.caixinhas,
    state.dividas,
    activeMonthExpenses,
    state.historicoPatrimonio,
  ]);

  // Cross-tab synchronization
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        if (isVaultLockedRef.current) {
          return;
        }
        const loaded = loadAppStateDetailed();
        if (loaded.status === 'vault_locked') {
          vaultActiveRef.current = true;
          setVaultActive(true);
          void lockVaultNow({ skipFlush: true });
        } else if (loaded.status === 'ok') {
          if (vaultActiveRef.current) {
            vaultSessionRef.current = null;
            vaultActiveRef.current = false;
            dirtyVaultPersistRef.current = false;
            setVaultActive(false);
            setVaultConfig(loadVaultSessionConfig());
          }
          skipSaveRef.current = true;
          latestStateRef.current = loaded.state;
          setState(loaded.state);
          setStorageWarning(null);
        } else if (loaded.status === 'corrupt') {
          setStorageWarning('corrupt');
        }
      } else if (e.key === VAULT_SESSION_CONFIG_KEY) {
        setVaultConfig(loadVaultSessionConfig());
      } else if (e.key === LAST_BACKUP_AT_KEY) {
        setDaysSinceBackup(getDaysSinceLastBackup());
      } else if (e.key === 'FINTRACK_PRIVACIDADE') {
        setPrivacyMode(e.newValue === '1');
      } else if (e.key === 'FINTRACK_M3_THEME') {
        if (e.newValue) setDarkMode(e.newValue === 'dark');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [lockVaultNow]);

  // Sync privacy and dark classes
  useEffect(() => {
    document.body.classList.toggle('privacy-mode', privacyMode);
    safeSetStorageItem('FINTRACK_PRIVACIDADE', privacyMode ? '1' : '0');
  }, [privacyMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    safeSetStorageItem('FINTRACK_M3_THEME', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (!toast) return;
    // Com desfazer, o aviso fica mais tempo: dar chance de alcançar o botão por teclado
    const t = setTimeout(() => setToast(null), toast.onUndo ? 9000 : 5500);
    return () => clearTimeout(t);
  }, [toast]);

  // PWA: fluxo de instalação próprio via beforeinstallprompt (o botão nativo da
  // omnibarra é suprimido para dar lugar a uma entrada clara dentro do app).
  useEffect(() => {
    const standaloneQuery = window.matchMedia?.('(display-mode: standalone)');
    const syncStandalone = () => {
      const nav = navigator as Navigator & { standalone?: boolean };
      setIsStandaloneApp(Boolean(standaloneQuery?.matches || nav.standalone));
    };
    syncStandalone();
    standaloneQuery?.addEventListener?.('change', syncStandalone);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      installPromptEventRef.current = event as BeforeInstallPromptEvent;
      setCanInstallApp(true);
    };
    const handleAppInstalled = () => {
      installPromptEventRef.current = null;
      setCanInstallApp(false);
      setIsStandaloneApp(true);
      showToast('FinTrack instalado! Abra o app pela tela de início do seu dispositivo.');
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery?.removeEventListener?.('change', syncStandalone);
    };
  }, [showToast]);

  // PWA: solicitar armazenamento persistente — evita que o navegador descarte
  // o localStorage (única fonte de verdade do zero-knowledge) sob pressão de disco.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        if (!navigator.storage?.persist) return;
        if (await navigator.storage.persisted?.()) return;
        const granted = await navigator.storage.persist();
        if (!granted || cancelled) return;
        if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return; // e2e
        if (sessionStorage.getItem('FINTRACK_PERSIST_NOTICE') === '1') return;
        sessionStorage.setItem('FINTRACK_PERSIST_NOTICE', '1');
        showToast(
          'Armazenamento persistente ativado: seus dados locais ficam protegidos contra a limpeza automática do navegador.'
        );
      } catch {
        /* melhor esforço: persistência é opacional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Global keyboard shortcuts (Ctrl+K, N, P)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // IME/teclado preditivo: durante a composição os atalhos não devem disparar.
      if (e.isComposing) return;
      if (isVaultLocked) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'cmdk' ? null : 'cmdk'));
        return;
      }
      if (activeModal) {
        if (e.key === 'Escape') {
          setActiveModal(null);
          setQuickEditConfig(null);
        } else if (activeModal === 'keyboardShortcuts' && e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setActiveModal(null);
        }
        return;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '?') {
        e.preventDefault();
        setActiveModal('keyboardShortcuts');
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrivacyMode((prev) => !prev);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveModal('newExpense');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, isVaultLocked]);

  const paydayInfo = getNextPaydayInfo(state.configPagamento);

  const handleInstallApp = useCallback(async () => {
    const promptEvent = installPromptEventRef.current;
    if (!promptEvent) {
      showToast(
        'Para instalar, abra o menu do navegador e escolha "Instalar aplicativo" ou "Adicionar à Tela de Início".'
      );
      return;
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        showToast('FinTrack instalado! Abra o app pela tela de início do seu dispositivo.');
      }
    } catch {
      showToast('Não foi possível abrir o prompt de instalação agora.');
    } finally {
      installPromptEventRef.current = null;
      setCanInstallApp(false);
    }
  }, [showToast]);

  const moreInstallAction = canInstallApp
    ? {
        label: 'Instalar aplicativo',
        description: 'Adicione o FinTrack à tela de início do dispositivo.',
        icon: MonitorSmartphone as LucideIcon,
        onClick: () => {
          void handleInstallApp();
        },
      }
    : !isStandaloneApp && isIOSLike()
      ? {
          label: 'Instalar aplicativo',
          description: 'No Safari: Compartilhar e depois "Adicionar à Tela de Início".',
          icon: MonitorSmartphone as LucideIcon,
          onClick: () => {
            showToast(
              'No Safari do iPhone ou iPad, toque no botão Compartilhar (quadrado com seta para cima) e escolha "Adicionar à Tela de Início".'
            );
          },
        }
      : null;

  // Handlers
  const handleChangeMonth = (delta: number) => {
    const [yStr, mStr] = state.competenciaAtual.split('-');
    let y = parseInt(yStr, 10);
    let m = parseInt(mStr, 10) + delta;
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    const nextComp = `${y}-${String(m).padStart(2, '0')}`;
    setState((prev) => ({ ...prev, competenciaAtual: nextComp }));
  };

  const handleGoToCurrentMonth = () => {
    setState((prev) => ({ ...prev, competenciaAtual: getLocalMonthKey() }));
  };

  const handleSaveBank = (nome: string, tipo: any, saldo: number, rendeJuros: boolean, pctCDI: number) => {
    const safeSaldo = Math.max(-MAX_SAFE_MONEY, Math.min(MAX_SAFE_MONEY, Number(saldo) || 0));
    const safePctCdi = Math.max(0, Math.min(1000, Number(pctCDI) || 0));
    setState((prev) => ({
      ...prev,
      bancos: [
        ...prev.bancos,
        { id: genId('b'), nome, tipo, saldo: safeSaldo, rendeJuros, pctCDI: safePctCdi },
      ],
    }));
    showToast(`Conta "${nome}" adicionada com sucesso.`);
  };

  const handleExecutePix = (origId: string, destId: string, valor: number) => {
    const safeValor = Math.max(0, Number(valor) || 0);
    const origBank = state.bancos.find((b) => b.id === origId);
    const destBank = state.bancos.find((b) => b.id === destId);
    if (!origBank || !destBank || origId === destId || safeValor <= 0) {
      showToast('Transferência não realizada: selecione contas diferentes e informe um valor maior que zero.');
      return;
    }
    const comp = state.competenciaAtual;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    setState((prev) => ({
      ...prev,
      bancos: prev.bancos.map((b) => {
        if (b.id === origId) return { ...b, saldo: subMoney(b.saldo, safeValor) };
        if (b.id === destId) return { ...b, saldo: addMoney(b.saldo, safeValor) };
        return b;
      }),
      movimentacoes: appendLedgerEntry(prev.movimentacoes, {
        id: genId('mov'),
        timestamp: new Date().toISOString(),
        competencia: comp,
        tipo: 'pix',
        descricao: `Pix de ${origBank.nome} para ${destBank.nome}`,
        valor: safeValor,
        direcao: 'neutro',
        contaNome: origBank.nome,
      }),
    }));
    showToast(`Transferência Pix de ${fmtBRL(safeValor)} concluída.`, () => {
      setState((prev) => ({ ...prev, bancos: snapshotBanks, movimentacoes: snapshotMovs }));
    });
  };

  const openQuickEdit = useCallback(
    (
      title: string,
      description: string,
      initialValue: number,
      onConfirm: (val: number) => void,
      allowNegative = false
    ) => {
      setQuickEditConfig({
        title,
        description,
        initialValue,
        allowNegative,
        onConfirm,
      });
      setActiveModal('quickEditValue');
    },
    []
  );

  const handleAdjustBankBalance = (bankId: string) => {
    const bank = state.bancos.find((b) => b.id === bankId);
    if (!bank) return;
    openQuickEdit(
      `Ajustar Saldo — ${bank.nome}`,
      'Informe o saldo real verificado no extrato da instituição para conciliação física imediata.',
      bank.saldo,
      (novoSaldo) => {
        setState((prev) => ({
          ...prev,
          bancos: prev.bancos.map((b) => (b.id === bankId ? { ...b, saldo: novoSaldo } : b)),
        }));
        showToast(`Saldo de "${bank.nome}" atualizado para ${fmtBRL(novoSaldo)}.`);
      },
      true
    );
  };

  const handleDeleteBank = (bankId: string) => {
    const bank = state.bancos.find((b) => b.id === bankId);
    if (!bank) return;
    const snapshot = structuredClone(state.bancos);
    setState((prev) => ({
      ...prev,
      bancos: prev.bancos.filter((b) => b.id !== bankId),
    }));
    showToast(`Conta "${bank.nome}" removida.`, () => {
      setState((prev) => ({ ...prev, bancos: snapshot }));
    });
  };

  const handleSaveGoal = (
    nome: string,
    tipo: 'emergencia' | 'viagem' | 'aposentadoria' | 'outros',
    saldo: number,
    aporteMensal: number,
    meta: number,
    instituicao: string
  ) => {
    setState((prev) => ({
      ...prev,
      caixinhas: [
        ...prev.caixinhas,
        {
          id: genId('cx'),
          nome,
          tipo,
          saldo: Math.min(MAX_SAFE_MONEY, Math.max(0, Number(saldo) || 0)),
          aporteMensal: Math.min(MAX_SAFE_MONEY, Math.max(0, Number(aporteMensal) || 0)),
          meta: Math.min(MAX_SAFE_MONEY, Math.max(0, Number(meta) || 0)),
          instituicao,
          pctCDI: 100,
        },
      ],
    }));
    showToast(`Caixinha "${nome}" criada.`);
  };

  const handleSaveFireGoal = (nome: string, saldo: number, aporteMensal: number, instituicao: string) => {
    const safeSaldo = Math.min(MAX_SAFE_MONEY, Math.max(0, Number(saldo) || 0));
    const safeAporte = Math.min(MAX_SAFE_MONEY, Math.max(0, Number(aporteMensal) || 0));
    setState((prev) => {
      const exists = prev.caixinhas.some((c) => c.tipo === 'aposentadoria');
      const caixinhas = exists
        ? prev.caixinhas.map((c) =>
            c.tipo === 'aposentadoria'
              ? { ...c, nome, saldo: safeSaldo, aporteMensal: safeAporte, instituicao }
              : c
          )
        : [
            ...prev.caixinhas,
            {
              id: genId('cx_fire'),
              nome,
              saldo: safeSaldo,
              aporteMensal: safeAporte,
              meta: 0,
              tipo: 'aposentadoria' as const,
              instituicao,
              pctCDI: 105,
            },
          ];
      return { ...prev, caixinhas };
    });
    showToast('Plano de Independência Financeira (FIRE) atualizado.');
  };

  const handleExecuteGoalTransfer = (
    caixinhaId: string,
    bankId: string,
    valor: number,
    mode: 'aporte' | 'withdraw'
  ) => {
    const safeValor = Math.max(0, Number(valor) || 0);
    const bank = state.bancos.find((b) => b.id === bankId);
    const goal = state.caixinhas.find((c) => c.id === caixinhaId);
    if (!bankId || !bank || safeValor <= 0) {
      showToast('Operação não realizada: selecione uma conta bancária válida e informe um valor maior que zero.');
      return;
    }
    const res = executeGoalTransfer(state.bancos, state.caixinhas, caixinhaId, bankId, safeValor, mode);
    if (res.effectiveValor <= 0) {
      showToast('Operação não realizada: saldo insuficiente na caixinha ou valor inválido.');
      return;
    }

    const comp = state.competenciaAtual;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotGoals = structuredClone(state.caixinhas);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    setState((prev) => {
      const next = executeGoalTransfer(prev.bancos, prev.caixinhas, caixinhaId, bankId, safeValor, mode);
      return {
        ...prev,
        bancos: next.bancos,
        caixinhas: next.caixinhas,
        movimentacoes: appendLedgerEntry(prev.movimentacoes, {
          id: genId('mov'),
          timestamp: new Date().toISOString(),
          competencia: comp,
          tipo: mode === 'aporte' ? 'aporte_caixinha' : 'resgate_caixinha',
          descricao:
            mode === 'aporte'
              ? `Aporte em ${goal?.nome || 'Caixinha'}`
              : `Resgate de ${goal?.nome || 'Caixinha'}`,
          valor: next.effectiveValor,
          direcao: 'neutro',
          contaNome: bank.nome,
        }),
      };
    });
    showToast(
      mode === 'aporte'
        ? `Aporte de ${fmtBRL(res.effectiveValor)} realizado.`
        : `Resgate de ${fmtBRL(res.effectiveValor)} creditado na conta.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          caixinhas: snapshotGoals,
          movimentacoes: snapshotMovs,
        }));
      }
    );
  };

  const handleDeleteGoal = (caixinhaId: string) => {
    const cx = state.caixinhas.find((c) => c.id === caixinhaId);
    if (!cx) return;
    const snapshot = structuredClone(state.caixinhas);
    setState((prev) => ({
      ...prev,
      caixinhas: prev.caixinhas.filter((c) => c.id !== caixinhaId),
    }));
    showToast(`Caixinha "${cx.nome}" removida.`, () => {
      setState((prev) => ({ ...prev, caixinhas: snapshot }));
    });
  };

  // Contracheque handlers
  const recalcPayroll = (proventos: AppState['salario']['proventos'], descontos: AppState['salario']['descontos']) => {
    const bruto = sumMoney(proventos.map((p) => Number(p.valor) || 0));
    const descontosTotal = sumMoney(descontos.map((d) => Number(d.valor) || 0));
    return {
      proventos,
      descontos,
      bruto,
      descontosTotal,
      liquido: Math.max(0, subMoney(bruto, descontosTotal)),
    };
  };

  const handleAddProvento = (nome: string, valor: number) => {
    setState((prev) => {
      const nextP = [...prev.salario.proventos, { id: genId('p'), nome, valor: Math.max(0, valor) }];
      return { ...prev, salario: recalcPayroll(nextP, prev.salario.descontos) };
    });
  };

  const handleUpdateProvento = (id: string, field: 'nome' | 'valor', val: string | number) => {
    setState((prev) => {
      const safeVal = field === 'valor' ? Math.max(0, Number(val) || 0) : val;
      const nextP = prev.salario.proventos.map((p) => (p.id === id ? { ...p, [field]: safeVal } : p));
      return { ...prev, salario: recalcPayroll(nextP, prev.salario.descontos) };
    });
  };

  const handleRemoveProvento = (id: string) => {
    setState((prev) => {
      const nextP = prev.salario.proventos.filter((p) => p.id !== id);
      return { ...prev, salario: recalcPayroll(nextP, prev.salario.descontos) };
    });
  };

  const handleAddDesconto = (nome: string, valor: number) => {
    setState((prev) => {
      const nextD = [...prev.salario.descontos, { id: genId('d'), nome, valor: Math.max(0, valor) }];
      return { ...prev, salario: recalcPayroll(prev.salario.proventos, nextD) };
    });
  };

  const handleUpdateDesconto = (id: string, field: 'nome' | 'valor', val: string | number) => {
    setState((prev) => {
      const safeVal = field === 'valor' ? Math.max(0, Number(val) || 0) : val;
      const nextD = prev.salario.descontos.map((d) => (d.id === id ? { ...d, [field]: safeVal } : d));
      return { ...prev, salario: recalcPayroll(prev.salario.proventos, nextD) };
    });
  };

  const handleRemoveDesconto = (id: string) => {
    setState((prev) => {
      const nextD = prev.salario.descontos.filter((d) => d.id !== id);
      return { ...prev, salario: recalcPayroll(prev.salario.proventos, nextD) };
    });
  };

  const handleApplyOfficialTaxes = (inss: number, irrf: number) => {
    setState((prev) => {
      const others = prev.salario.descontos.filter(
        (d) => !/inss|irrf|imposto de renda/i.test(d.nome)
      );
      const nextD = [
        { id: 'd_inss_auto', nome: 'INSS (Progressivo Oficial)', valor: inss },
        { id: 'd_irrf_auto', nome: 'IRRF (Tabela Oficial)', valor: irrf },
        ...others,
      ];
      return { ...prev, salario: recalcPayroll(prev.salario.proventos, nextD) };
    });
    showToast(`INSS (${fmtBRL(inss)}) e IRRF (${fmtBRL(irrf)}) oficiais aplicados!`);
  };

  const handleConfirmReceiveSalary = (bankId: string, autoAportarCaixinhas: boolean) => {
    const liq = state.salario.liquido;
    const bank = state.bancos.find((b) => b.id === bankId);
    if (liq <= 0 || !bankId || !bank) {
      showToast('Não foi possível creditar o salário: verifique se o valor líquido é maior que zero e selecione uma conta.');
      return;
    }

    const comp = state.competenciaAtual;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotGoals = structuredClone(state.caixinhas);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotSalariosMeses = structuredClone(state.salariosRecebidosMeses || []);
    setState((prev) => {
      const next = receiveSalary(prev.bancos, prev.caixinhas, liq, bankId, autoAportarCaixinhas);
      return {
        ...prev,
        bancos: next.bancos,
        caixinhas: next.caixinhas,
        salariosRecebidosMeses: Array.from(new Set([...(prev.salariosRecebidosMeses || []), comp])),
        movimentacoes: appendLedgerEntry(prev.movimentacoes, {
          id: genId('mov'),
          timestamp: new Date().toISOString(),
          competencia: comp,
          tipo: 'salario',
          descricao: `Salário líquido (${formatMonthYear(comp)})`,
          valor: liq,
          direcao: 'entrada',
          contaNome: bank.nome,
        }),
      };
    });
    showToast(
      `Salário líquido (${fmtBRL(liq)}) creditado${
        autoAportarCaixinhas ? ' e aportes distribuídos nas caixinhas!' : '!'
      }`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          caixinhas: snapshotGoals,
          movimentacoes: snapshotMovs,
          salariosRecebidosMeses: snapshotSalariosMeses,
        }));
      }
    );
  };

  // Despesas handlers (com simetria exata de pagamento e estorno!)

  // Aviso para quando um lançamento faz a categoria cruzar o limite definido
  const avisoDeLimiteExcedido = (categoria: ExpenseItem['categoria'], comp: string, valor: number) => {
    const limiteEmCentavos = toCents(state.envelopes[categoria]?.total ?? 0);
    if (limiteEmCentavos <= 0) return '';
    const gastadoEmCentavos = toCents(
      sumMoney((state.despesasPorMes[comp] || []).filter((d) => d.categoria === categoria).map((d) => d.valor))
    );
    const excedenteEmCentavos = gastadoEmCentavos + toCents(valor) - limiteEmCentavos;
    return gastadoEmCentavos <= limiteEmCentavos && excedenteEmCentavos > 0
      ? ` ${categoria} passou do limite em ${fmtBRL(fromCents(excedenteEmCentavos))}.`
      : '';
  };

  // Compra no cartão de crédito: entra como pendente na competência em que a fatura vence.
  // O banco só é debitado quando a fatura é paga, nunca no lançamento.
  const handleSaveCardPurchase = (
    descricao: string,
    valor: number,
    categoria: ExpenseItem['categoria'],
    totalParcelas: number,
    card: CreditCard,
    dataCompra: string
  ) => {
    const safeValor = Math.max(0, Math.min(MAX_SAFE_MONEY, Number(valor) || 0));
    const parcelas = Math.max(1, Math.min(48, Math.trunc(Number(totalParcelas) || 1)));
    const todayIso = getLocalDateKey();
    const purchaseIso = /^\d{4}-\d{2}-\d{2}$/.test(dataCompra) ? dataCompra : todayIso;
    const [purchaseYear, purchaseMonth, purchaseDay] = purchaseIso.split('-').map(Number);
    const { dueDate } = getCardInvoiceDates(
      card.diaCorte,
      card.diaVencimento,
      new Date(purchaseYear, purchaseMonth - 1, purchaseDay)
    );
    const comp = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}`;
    const snapshotDespesas = structuredClone(state.despesasPorMes);

    if (parcelas > 1) {
      const installmentsByMonth = generateInstallmentExpenses({
        baseId: genId('parc'),
        descricao,
        valorTotal: safeValor,
        totalParcelas: parcelas,
        competenciaInicial: comp,
        categoria,
        vencimentoDia: card.diaVencimento,
        cartaoId: card.id,
        dataCompra: purchaseIso,
      });

      // Sem parcelas geradas não há o que registrar: o aviso não pode dizer que houve
      if (Object.keys(installmentsByMonth).length === 0) {
        showToast(
          'Não foi possível registrar a compra parcelada no cartão. O valor informado não gerou parcelas. Confira o valor e tente novamente.'
        );
        return;
      }

      setState((prev) => {
        const nextDespesasPorMes = { ...prev.despesasPorMes };
        for (const [monthKey, items] of Object.entries(installmentsByMonth)) {
          nextDespesasPorMes[monthKey] = [...(nextDespesasPorMes[monthKey] || []), ...items];
        }
        return { ...prev, despesasPorMes: nextDespesasPorMes };
      });
    } else {
      const newExp: ExpenseItem = {
        id: genId('d'),
        moldeId: null,
        descricao,
        valor: safeValor,
        diaVencimento: card.diaVencimento,
        categoria,
        paga: false,
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
        formaPagamento: 'Cartão de Crédito',
        cartaoId: card.id,
        dataCompra: purchaseIso,
      };

      setState((prev) => ({
        ...prev,
        despesasPorMes: {
          ...prev.despesasPorMes,
          [comp]: [...(prev.despesasPorMes[comp] || []), newExp],
        },
      }));
    }

    const vencimento = `${String(dueDate.getDate()).padStart(2, '0')}/${String(dueDate.getMonth() + 1).padStart(2, '0')}`;
    showToast(
      parcelas > 1
        ? `Compra "${descricao}" (${parcelas}x, total ${fmtBRL(safeValor)}) registrada no ${card.nome}. Vence em ${vencimento}.`
        : `Compra "${descricao}" (${fmtBRL(safeValor)}) registrada no ${card.nome}. Vence em ${vencimento}.${avisoDeLimiteExcedido(
            categoria,
            comp,
            safeValor
          )}`,
      () => {
        setState((prev) => ({ ...prev, despesasPorMes: snapshotDespesas }));
      }
    );
  };

  const handleSaveNewExpense = (
    descricao: string,
    valor: number,
    diaVencimento: number,
    categoria: ExpenseItem['categoria'],
    paga: boolean,
    bankId: string | null,
    totalParcelas = 1,
    cartao: CardPurchaseInput | null = null
  ) => {
    const card = cartao ? state.cartoes.find((c) => c.id === cartao.cartaoId) : undefined;
    if (card && cartao) {
      handleSaveCardPurchase(descricao, valor, categoria, totalParcelas, card, cartao.dataCompra);
      return;
    }

    // Teto na fronteira do estado: o formulário e o Ctrl+K já filtram, mas é aqui que se grava
    const safeValor = Math.max(0, Math.min(MAX_SAFE_MONEY, Number(valor) || 0));
    const parcelas = Math.max(1, Math.min(48, Math.trunc(Number(totalParcelas) || 1)));
    const comp = state.competenciaAtual;
    const bank = bankId ? state.bancos.find((b) => b.id === bankId) : null;
    const todayIso = getLocalDateKey();

    if (parcelas > 1) {
      const installmentsByMonth = generateInstallmentExpenses({
        baseId: genId('parc'),
        descricao,
        valorTotal: safeValor,
        totalParcelas: parcelas,
        competenciaInicial: comp,
        categoria,
        vencimentoDia: diaVencimento,
        contaOrigemId: bank ? bank.id : null,
        contaOrigem: bank ? bank.nome : undefined,
      });

      // Sem parcelas geradas não há o que lançar: o aviso não pode dizer que lançou
      if (Object.keys(installmentsByMonth).length === 0) {
        showToast(
          'Não foi possível lançar o parcelamento. O valor informado não gerou parcelas. Confira o valor e tente novamente.'
        );
        return;
      }

      const firstMonthItems = installmentsByMonth[comp] || [];
      const firstVal = firstMonthItems[0]?.valor ?? 0;

      if (paga && bankId && firstMonthItems[0]) {
        firstMonthItems[0] = {
          ...firstMonthItems[0],
          paga: true,
          dataPagamento: todayIso,
        };
      }

      const snapshotDespesas = structuredClone(state.despesasPorMes);
      const snapshotBanks = structuredClone(state.bancos);
      const snapshotMovs = structuredClone(state.movimentacoes || []);

      setState((prev) => {
        const nextDespesasPorMes = { ...prev.despesasPorMes };
        for (const [monthKey, items] of Object.entries(installmentsByMonth)) {
          nextDespesasPorMes[monthKey] = [...(nextDespesasPorMes[monthKey] || []), ...items];
        }
        return {
          ...prev,
          bancos:
            paga && bankId && firstVal > 0
              ? prev.bancos.map((b) =>
                  b.id === bankId ? { ...b, saldo: applyExpensePaymentToAccount(b.saldo, firstVal) } : b
                )
              : prev.bancos,
          despesasPorMes: nextDespesasPorMes,
          movimentacoes:
            paga && firstVal > 0
              ? appendLedgerEntry(prev.movimentacoes, {
                  id: genId('mov'),
                  timestamp: new Date().toISOString(),
                  competencia: comp,
                  tipo: 'despesa_paga',
                  descricao: firstMonthItems[0]?.descricao || descricao,
                  valor: firstVal,
                  direcao: 'saida',
                  contaNome: bank?.nome,
                })
              : prev.movimentacoes,
        };
      });

      showToast(
        `Parcelamento "${descricao}" (${parcelas}x, total ${fmtBRL(safeValor)}) lançado em ${parcelas} meses.`,
        () => {
          setState((prev) => ({
            ...prev,
            bancos: snapshotBanks,
            despesasPorMes: snapshotDespesas,
            movimentacoes: snapshotMovs,
          }));
        }
      );
      return;
    }

    const newExp: ExpenseItem = {
      id: genId('d'),
      moldeId: null,
      descricao,
      valor: safeValor,
      diaVencimento,
      categoria,
      paga,
      dataPagamento: paga ? todayIso : null,
      contaOrigem: bank ? bank.nome : null,
      contaOrigemId: bank ? bank.id : null,
    };

    const snapshotMovsSingle = structuredClone(state.movimentacoes || []);
    setState((prev) => ({
      ...prev,
      bancos:
        paga && bankId
          ? prev.bancos.map((b) =>
              b.id === bankId ? { ...b, saldo: applyExpensePaymentToAccount(b.saldo, safeValor) } : b
            )
          : prev.bancos,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: [...(prev.despesasPorMes[comp] || []), newExp],
      },
      movimentacoes:
        paga && safeValor > 0
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'despesa_paga',
              descricao,
              valor: safeValor,
              direcao: 'saida',
              contaNome: bank?.nome,
            })
          : prev.movimentacoes,
    }));

    showToast(`Despesa "${descricao}" (${fmtBRL(safeValor)}) registrada.${avisoDeLimiteExcedido(categoria, comp, safeValor)}`, () => {
      setState((prev) => ({
        ...prev,
        bancos:
          paga && bankId
            ? prev.bancos.map((b) =>
                b.id === bankId ? { ...b, saldo: refundExpensePaymentToAccount(b.saldo, safeValor) } : b
              )
            : prev.bancos,
        despesasPorMes: {
          ...prev.despesasPorMes,
          [comp]: (prev.despesasPorMes[comp] || []).filter((d) => d.id !== newExp.id),
        },
        movimentacoes: snapshotMovsSingle,
      }));
    });
  };

  const handleConfirmPayExpense = (expenseId: string, bankId: string | null) => {
    const comp = state.competenciaAtual;
    const list = state.despesasPorMes[comp] || [];
    const target = list.find((d) => d.id === expenseId);
    if (!target || target.paga) return;

    const bank = bankId ? state.bancos.find((b) => b.id === bankId) : null;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotList = structuredClone(list);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const todayIso = getLocalDateKey();
    setState((prev) => {
      const next = payExpenseInList(prev.bancos, prev.despesasPorMes[comp] || [], expenseId, bankId, todayIso);
      return {
        ...prev,
        bancos: next.bancos,
        despesasPorMes: { ...prev.despesasPorMes, [comp]: next.despesas },
        movimentacoes: appendLedgerEntry(prev.movimentacoes, {
          id: genId('mov'),
          timestamp: new Date().toISOString(),
          competencia: comp,
          tipo: 'despesa_paga',
          descricao: target.descricao,
          valor: target.valor,
          direcao: 'saida',
          contaNome: bank?.nome,
        }),
      };
    });
    showToast(`"${target.descricao}" marcada como paga.`, () => {
      setState((prev) => ({
        ...prev,
        bancos: snapshotBanks,
        despesasPorMes: { ...prev.despesasPorMes, [comp]: snapshotList },
        movimentacoes: snapshotMovs,
      }));
    });
  };

  // Pagamento de fatura do cartão: um único débito na conta pelo total exato dos lançamentos pendentes.
  const handleConfirmPayInvoice = (bankId: string | null) => {
    if (!payInvoiceTarget) return;
    const { card, due } = payInvoiceTarget;
    const next = payCardInvoice(state.bancos, state.despesasPorMes, due.items, bankId, getLocalDateKey());
    if (next.paidCount === 0) {
      showToast('Esta fatura não tem mais lançamentos pendentes.');
      return;
    }

    const snapshotBanks = structuredClone(state.bancos);
    const snapshotDespesas = structuredClone(state.despesasPorMes);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const bank = bankId ? state.bancos.find((b) => b.id === bankId) : undefined;

    setState((prev) => ({
      ...prev,
      bancos: next.bancos,
      despesasPorMes: next.despesasPorMes,
      movimentacoes: appendLedgerEntry(prev.movimentacoes, {
        id: genId('mov'),
        timestamp: new Date().toISOString(),
        competencia: due.dueOn.slice(0, 7),
        tipo: 'despesa_paga',
        descricao: `Fatura ${card.nome} (${formatDayMonthFromIso(due.dueOn)})`,
        valor: next.paidTotal,
        direcao: 'saida',
        contaNome: bank?.nome,
      }),
    }));

    showToast(
      `Fatura do ${card.nome} paga: ${fmtBRL(next.paidTotal)} em ${
        next.paidCount === 1 ? '1 lançamento' : `${next.paidCount} lançamentos`
      }.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: snapshotDespesas,
          movimentacoes: snapshotMovs,
        }));
      }
    );
  };

  const handleRefundExpense = (expenseId: string) => {
    const comp = state.competenciaAtual;
    const list = state.despesasPorMes[comp] || [];
    const target = list.find((d) => d.id === expenseId);
    if (!target || !target.paga) return;

    const refundBankName =
      target.contaOrigem ||
      (target.contaOrigemId ? state.bancos.find((b) => b.id === target.contaOrigemId)?.nome : undefined) ||
      undefined;
    // Sem conta de origem nenhum saldo é estornado; o aviso não pode prometer o que não acontece.
    const ligadaAConta = state.bancos.some((b) => matchesExpenseOriginBank(b, target));
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotList = structuredClone(list);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    setState((prev) => {
      const next = refundExpenseInList(prev.bancos, prev.despesasPorMes[comp] || [], expenseId);
      return {
        ...prev,
        bancos: next.bancos,
        despesasPorMes: { ...prev.despesasPorMes, [comp]: next.despesas },
        // O extrato só registra estorno quando um saldo entrou de volta em alguma conta
        movimentacoes: ligadaAConta
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'estorno',
              descricao: `Estorno: ${target.descricao}`,
              valor: target.valor,
              direcao: 'entrada',
              contaNome: refundBankName,
            })
          : prev.movimentacoes,
      };
    });
    showToast(
      ligadaAConta
        ? `Pagamento de "${target.descricao}" desfeito e saldo estornado.`
        : `Pagamento de "${target.descricao}" desfeito. O saldo não mudou: a despesa não está ligada a uma conta.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: { ...prev.despesasPorMes, [comp]: snapshotList },
          movimentacoes: snapshotMovs,
        }));
      }
    );
  };

  const handleEditExpenseAmount = (expenseId: string) => {
    const comp = state.competenciaAtual;
    const list = state.despesasPorMes[comp] || [];
    const target = list.find((d) => d.id === expenseId);
    if (!target) return;
    openQuickEdit(
      `Ajustar Valor — ${target.descricao}`,
      `Atualize o valor desta conta em ${formatMonthYear(comp)}. Se já estiver paga, o saldo em conta será reconciliado.`,
      target.valor,
      (novoVal) => {
        const safeVal = Math.min(MAX_SAFE_MONEY, Math.max(0, Number(novoVal) || 0));
        const snapshotBanks = structuredClone(state.bancos);
        const snapshotList = structuredClone(list);
        setState((prev) => {
          const next = editExpenseAmountInList(prev.bancos, prev.despesasPorMes[comp] || [], expenseId, safeVal);
          return {
            ...prev,
            bancos: next.bancos,
            despesasPorMes: { ...prev.despesasPorMes, [comp]: next.despesas },
          };
        });
        showToast(`Valor de "${target.descricao}" atualizado para ${fmtBRL(safeVal)}.`, () => {
          setState((prev) => ({
            ...prev,
            bancos: snapshotBanks,
            despesasPorMes: { ...prev.despesasPorMes, [comp]: snapshotList },
          }));
        });
      }
    );
  };

  const handleDeleteExpense = (expenseId: string) => {
    const comp = state.competenciaAtual;
    const list = state.despesasPorMes[comp] || [];
    const target = list.find((d) => d.id === expenseId);
    if (!target) return;
    const snapshotList = structuredClone(list);
    const snapshotBanks = structuredClone(state.bancos);

    setState((prev) => {
      const next = deleteExpenseFromList(prev.bancos, prev.despesasPorMes[comp] || [], expenseId);
      return {
        ...prev,
        bancos: next.bancos,
        despesasPorMes: { ...prev.despesasPorMes, [comp]: next.despesas },
      };
    });
    showToast(`"${target.descricao}" removida de ${formatMonthYear(comp)}.`, () => {
      setState((prev) => ({
        ...prev,
        bancos: snapshotBanks,
        despesasPorMes: {
          ...prev.despesasPorMes,
          [comp]: snapshotList,
        },
      }));
    });
  };

  const handleDeleteExpenseGroup = (grupoParcelamentoId: string) => {
    const comp = state.competenciaAtual;
    const res = deleteInstallmentGroupPending(state.despesasPorMes, grupoParcelamentoId, comp);
    if (res.removedCount === 0) return;

    const snapshotDespesas = structuredClone(state.despesasPorMes);
    setState((prev) => ({
      ...prev,
      despesasPorMes: res.despesasPorMes,
    }));
    showToast(
      `${res.removedCount} ${
        res.removedCount === 1 ? 'parcela em aberto removida' : 'parcelas em aberto removidas'
      } a partir de ${formatMonthYear(comp)}.`,
      () => {
        setState((prev) => ({ ...prev, despesasPorMes: snapshotDespesas }));
      }
    );
  };

  const handleBatchPayExpenses = (expenseIds: string[], bankId: string | null) => {
    const comp = state.competenciaAtual;
    const currentList = state.despesasPorMes[comp] || [];
    const res = payExpensesBatchInList(state.bancos, currentList, expenseIds, bankId, getLocalDateKey());
    if (res.paidItems.length === 0) {
      showToast('Nenhuma despesa pendente selecionada para quitar.');
      return;
    }

    const bank = bankId ? state.bancos.find((b) => b.id === bankId) ?? null : null;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotList = structuredClone(currentList);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);

    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: res.despesas,
      },
      movimentacoes:
        res.paidTotal > 0
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'despesa_paga',
              descricao:
                res.paidItems.length === 1
                  ? res.paidItems[0].descricao
                  : `Quitação em lote (${res.paidItems.length} contas)`,
              valor: res.paidTotal,
              direcao: 'saida',
              contaNome: bank?.nome,
            })
          : prev.movimentacoes,
    }));

    const bankNote = bank ? ` via ${bank.nome}` : '';
    showToast(
      `${res.paidItems.length} ${
        res.paidItems.length === 1 ? 'despesa quitada' : 'despesas quitadas'
      } (${fmtBRL(res.paidTotal)})${bankNote}.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: {
            ...prev.despesasPorMes,
            [comp]: snapshotList,
          },
          movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
        }));
      }
    );
  };

  const handleBatchUpdateExpenseCategory = (
    expenseIds: string[],
    categoria: ExpenseItem['categoria']
  ) => {
    const comp = state.competenciaAtual;
    const currentList = state.despesasPorMes[comp] || [];
    const res = updateExpensesCategoryBatchInList(currentList, expenseIds, categoria);
    if (res.updatedCount === 0) return;

    const snapshotList = structuredClone(currentList);
    setState((prev) => ({
      ...prev,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: res.despesas,
      },
    }));

    showToast(
      `${res.updatedCount} ${
        res.updatedCount === 1 ? 'despesa movida' : 'despesas movidas'
      } para ${categoria}.`,
      () => {
        setState((prev) => ({
          ...prev,
          despesasPorMes: {
            ...prev.despesasPorMes,
            [comp]: snapshotList,
          },
        }));
      }
    );
  };

  const handleBatchDeleteExpenses = (expenseIds: string[]) => {
    const comp = state.competenciaAtual;
    const currentList = state.despesasPorMes[comp] || [];
    const res = deleteExpensesBatchFromList(state.bancos, currentList, expenseIds);
    if (res.removedItems.length === 0) return;

    const paidRemovedCount = res.removedItems.filter((item) => item.paga).length;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotList = structuredClone(currentList);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);

    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: res.despesas,
      },
      movimentacoes:
        res.refundedTotal > 0
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'estorno',
              descricao: `Estorno em lote (${paidRemovedCount} ${
                paidRemovedCount === 1 ? 'conta paga removida' : 'contas pagas removidas'
              })`,
              valor: res.refundedTotal,
              direcao: 'entrada',
            })
          : prev.movimentacoes,
    }));

    const refundNote =
      res.refundedTotal > 0 ? ` com estorno de ${fmtBRL(res.refundedTotal)}` : '';
    showToast(
      `${res.removedItems.length} ${
        res.removedItems.length === 1 ? 'despesa removida' : 'despesas removidas'
      }${refundNote}.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: {
            ...prev.despesasPorMes,
            [comp]: snapshotList,
          },
          movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
        }));
      }
    );
  };

  // CRUD & Receitas Avulsas handlers
  const handleUpdateBank = (updated: BankAccount) => {
    const snapshot = structuredClone(state.bancos);
    const rawSaldo = Number(updated.saldo);
    if (!Number.isFinite(rawSaldo) || rawSaldo < -MAX_SAFE_MONEY || rawSaldo > MAX_SAFE_MONEY) {
      showToast('Não foi possível atualizar a conta. O saldo informado excede o limite permitido.');
      return;
    }
    const safeUpdated: BankAccount = {
      ...updated,
      nome: updated.nome.trim() || 'Conta',
      saldo: fromCents(toCents(rawSaldo)),
      pctCDI: Math.max(0, Math.min(1000, Number(updated.pctCDI) || 0)),
    };
    setState((prev) => ({
      ...prev,
      bancos: prev.bancos.map((b) => (b.id === safeUpdated.id ? safeUpdated : b)),
    }));
    showToast(`Conta "${safeUpdated.nome}" atualizada.`, () => {
      setState((prev) => ({ ...prev, bancos: snapshot }));
    });
  };

  const handleUpdateGoal = (updated: Caixinha) => {
    const snapshot = structuredClone(state.caixinhas);
    const rawSaldo = Number(updated.saldo);
    const rawAporte = Number(updated.aporteMensal);
    const rawMeta = Number(updated.meta);
    if (
      !Number.isFinite(rawSaldo) ||
      rawSaldo < 0 ||
      rawSaldo > MAX_SAFE_MONEY ||
      !Number.isFinite(rawAporte) ||
      rawAporte < 0 ||
      rawAporte > MAX_SAFE_MONEY ||
      !Number.isFinite(rawMeta) ||
      rawMeta < 0 ||
      rawMeta > MAX_SAFE_MONEY
    ) {
      showToast('Não foi possível atualizar a caixinha. Um ou mais valores estão fora do limite permitido.');
      return;
    }
    const safeUpdated: Caixinha = {
      ...updated,
      nome: updated.nome.trim() || 'Caixinha',
      saldo: fromCents(toCents(rawSaldo)),
      aporteMensal: fromCents(toCents(rawAporte)),
      meta: fromCents(toCents(rawMeta)),
      pctCDI: Math.max(0, Math.min(1000, Number(updated.pctCDI ?? 100) || 0)),
    };
    setState((prev) => ({
      ...prev,
      caixinhas: prev.caixinhas.map((c) => (c.id === safeUpdated.id ? safeUpdated : c)),
    }));
    showToast(`Caixinha "${safeUpdated.nome}" atualizada.`, () => {
      setState((prev) => ({ ...prev, caixinhas: snapshot }));
    });
  };

  const handleRecordPatrimonySnapshot = () => {
    const comp = state.competenciaAtual;
    const despesasMes = state.despesasPorMes[comp] || [];
    const previousHistory = structuredClone(state.historicoPatrimonio || []);
    const snapshot = buildPatrimonySnapshot({
      competencia: comp,
      bancos: state.bancos,
      caixinhas: state.caixinhas,
      dividas: state.dividas || [],
      despesasMes,
      updatedAt: new Date().toISOString(),
    });
    setState((prev) => ({
      ...prev,
      historicoPatrimonio: upsertPatrimonySnapshot(prev.historicoPatrimonio, snapshot),
    }));
    showToast(
      `Fechamento patrimonial de ${formatMonthYear(comp)} registrado (${fmtBRL(snapshot.patrimonioLiquido)}).`,
      () => {
        setState((prev) => ({ ...prev, historicoPatrimonio: previousHistory }));
      }
    );
  };

  const handleDeletePatrimonySnapshot = (competencia: string) => {
    if (competencia === state.competenciaAtual) return;
    const existingList = state.historicoPatrimonio || [];
    if (!existingList.some((s) => s.competencia === competencia)) return;
    const previousHistory = structuredClone(existingList);
    setState((prev) => ({
      ...prev,
      historicoPatrimonio: (prev.historicoPatrimonio || []).filter(
        (s) => s.competencia !== competencia
      ),
    }));
    showToast(`Fechamento patrimonial de ${formatMonthYear(competencia)} removido.`, () => {
      setState((prev) => ({ ...prev, historicoPatrimonio: previousHistory }));
    });
  };

  const handleUpdateCard = (updated: CreditCard) => {
    const snapshot = structuredClone(state.cartoes);
    const rawLimite = Number(updated.limiteTotal);
    const rawFatura = Number(updated.faturaAtual);
    if (
      !Number.isFinite(rawLimite) ||
      rawLimite < 0 ||
      rawLimite > MAX_SAFE_MONEY ||
      !Number.isFinite(rawFatura) ||
      rawFatura < 0 ||
      rawFatura > MAX_SAFE_MONEY
    ) {
      showToast('Não foi possível atualizar o cartão. Limite ou fatura excedem o valor permitido.');
      return;
    }
    const safeUpdated: CreditCard = {
      ...updated,
      nome: updated.nome.trim() || 'Cartão',
      diaCorte: Math.max(1, Math.min(31, Math.trunc(Number(updated.diaCorte) || 10))),
      diaVencimento: Math.max(1, Math.min(31, Math.trunc(Number(updated.diaVencimento) || 17))),
      limiteTotal: fromCents(toCents(rawLimite)),
      faturaAtual: fromCents(toCents(rawFatura)),
    };
    setState((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((c) => (c.id === safeUpdated.id ? safeUpdated : c)),
    }));
    showToast(`Cartão "${safeUpdated.nome}" atualizado.`, () => {
      setState((prev) => ({ ...prev, cartoes: snapshot }));
    });
  };

  const handleUpdateExpense = (updated: ExpenseItem) => {
    const comp = state.competenciaAtual;
    const currentList = state.despesasPorMes[comp] || [];
    const res = updateExpenseInList(state.bancos, currentList, updated.id, {
      descricao: updated.descricao,
      valor: updated.valor,
      diaVencimento: updated.diaVencimento,
      categoria: updated.categoria,
      natureza: updated.natureza,
    });
    if (!res.updated) {
      showToast(
        'Não foi possível atualizar a despesa. Informe uma descrição e um valor válidos dentro do limite permitido.'
      );
      return;
    }

    const snapshotBanks = structuredClone(state.bancos);
    const snapshotList = structuredClone(currentList);
    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: res.despesas,
      },
    }));
    showToast(`Despesa "${res.updated.descricao}" atualizada.`, () => {
      setState((prev) => ({
        ...prev,
        bancos: snapshotBanks,
        despesasPorMes: {
          ...prev.despesasPorMes,
          [comp]: snapshotList,
        },
      }));
    });
  };

  const handleAddExtraIncome = (item: Omit<ExtraIncomeItem, 'id'>) => {
    const comp = state.competenciaAtual;
    const current = state.receitasPorMes?.[comp] || [];
    const newItem: ExtraIncomeItem = {
      ...item,
      id: genId('rec'),
      descricao: item.descricao.trim() || 'Receita Extra',
    };
    const res = addExtraIncomeWithBank(state.bancos, current, newItem);
    if (!res.added) {
      showToast(
        'Não foi possível adicionar a receita extra. Informe um valor positivo dentro do limite permitido.'
      );
      return;
    }

    const added = res.added;
    const destBank = added.contaDestinoId
      ? state.bancos.find((b) => b.id === added.contaDestinoId)
      : undefined;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotReceitas = structuredClone(current);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);

    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      receitasPorMes: {
        ...(prev.receitasPorMes || {}),
        [comp]: res.receitas,
      },
      movimentacoes:
        added.recebida && added.valor > 0
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'receita_extra',
              descricao: added.descricao,
              valor: added.valor,
              direcao: 'entrada',
              contaNome: destBank?.nome,
            })
          : prev.movimentacoes,
    }));

    const creditNote =
      added.recebida && destBank ? ` e creditada em ${destBank.nome}` : '';
    showToast(`Receita "${added.descricao}" (${fmtBRL(added.valor)}) adicionada${creditNote}.`, () => {
      setState((prev) => ({
        ...prev,
        bancos: snapshotBanks,
        receitasPorMes: {
          ...(prev.receitasPorMes || {}),
          [comp]: snapshotReceitas,
        },
        movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
      }));
    });
  };

  const handleToggleExtraIncome = (id: string, bankIdOverride?: string | null) => {
    const comp = state.competenciaAtual;
    const current = state.receitasPorMes?.[comp] || [];
    const res = toggleExtraIncomeWithBank(state.bancos, current, id, bankIdOverride);
    if (!res.target) return;

    const target = res.target;
    const willBeReceived = !target.recebida;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotReceitas = structuredClone(current);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);

    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      receitasPorMes: {
        ...(prev.receitasPorMes || {}),
        [comp]: res.receitas,
      },
      movimentacoes:
        target.valor > 0 && (willBeReceived || res.bankUsed)
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: willBeReceived ? 'receita_extra' : 'estorno',
              descricao: willBeReceived ? target.descricao : `Estorno receita: ${target.descricao}`,
              valor: target.valor,
              direcao: willBeReceived ? 'entrada' : 'saida',
              contaNome: res.bankUsed?.nome,
            })
          : prev.movimentacoes,
    }));
    showToast(
      willBeReceived
        ? res.bankUsed
          ? `Receita "${target.descricao}" recebida e creditada em ${res.bankUsed.nome}.`
          : `Receita "${target.descricao}" marcada como recebida.`
        : res.bankUsed
          ? `Recebimento de "${target.descricao}" desfeito e saldo estornado de ${res.bankUsed.nome}.`
          : `Receita "${target.descricao}" marcada como pendente.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          receitasPorMes: {
            ...(prev.receitasPorMes || {}),
            [comp]: snapshotReceitas,
          },
          movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
        }));
      }
    );
  };

  const handleQuickPocketExpense = (payload: {
    descricao: string;
    valor: number;
    categoria: ExpenseItem['categoria'];
    paga: boolean;
    bankId?: string | null;
  }) => {
    const rawValor = Number(payload.valor);
    if (!Number.isFinite(rawValor) || rawValor <= 0 || rawValor > MAX_SAFE_MONEY) {
      showToast(
        'Não foi possível registrar o gasto. O valor informado é inválido ou excede o limite permitido. Informe um valor positivo e tente novamente.'
      );
      return;
    }
    const safeValor = fromCents(toCents(rawValor));
    if (safeValor <= 0) {
      showToast(
        'Não foi possível registrar o gasto. O valor informado resultou em zero centavos. Informe um valor maior que zero.'
      );
      return;
    }

    const comp = state.competenciaAtual;
    const safeDesc = payload.descricao.trim() || 'Gasto rápido';
    const today = new Date();
    const todayIso = getLocalDateKey(today);
    const bank = payload.bankId ? state.bancos.find((b) => b.id === payload.bankId) ?? null : null;
    const shouldDebitBank = Boolean(payload.paga && bank);

    const newExp: ExpenseItem = {
      id: genId('d'),
      moldeId: null,
      descricao: safeDesc,
      valor: safeValor,
      diaVencimento: today.getDate(),
      categoria: payload.categoria,
      paga: payload.paga,
      dataPagamento: payload.paga ? todayIso : null,
      contaOrigem: bank ? bank.nome : null,
      contaOrigemId: bank ? bank.id : null,
    };

    const snapshotBanks = structuredClone(state.bancos);
    const snapshotDespesas = structuredClone(state.despesasPorMes[comp] || []);
    const snapshotMovs = structuredClone(state.movimentacoes || []);

    setState((prev) => ({
      ...prev,
      bancos:
        shouldDebitBank && bank
          ? prev.bancos.map((b) =>
              b.id === bank.id ? { ...b, saldo: applyExpensePaymentToAccount(b.saldo, safeValor) } : b
            )
          : prev.bancos,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: [...(prev.despesasPorMes[comp] || []), newExp],
      },
      movimentacoes:
        shouldDebitBank && bank
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'despesa_paga',
              descricao: safeDesc,
              valor: safeValor,
              direcao: 'saida',
              contaNome: bank.nome,
            })
          : prev.movimentacoes,
    }));

    showToast(
      shouldDebitBank && bank
        ? `Gasto "${safeDesc}" (${fmtBRL(safeValor)}) registrado e debitado de ${bank.nome}.${avisoDeLimiteExcedido(payload.categoria, comp, safeValor)}`
        : `Gasto "${safeDesc}" (${fmtBRL(safeValor)}) registrado em ${formatMonthYear(comp)}.${avisoDeLimiteExcedido(payload.categoria, comp, safeValor)}`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: {
            ...prev.despesasPorMes,
            [comp]: snapshotDespesas,
          },
          movimentacoes: snapshotMovs,
        }));
      }
    );
  };

  const handleUpdateDebt = (updatedDebt: DebtItem) => {
    const saldoDevedor = Number(updatedDebt.saldoDevedor);
    const taxaJurosMensal = Number(updatedDebt.taxaJurosMensal);
    const parcelaMinima = Number(updatedDebt.parcelaMinima);
    if (
      !Number.isFinite(saldoDevedor) ||
      saldoDevedor < 0 ||
      saldoDevedor > MAX_SAFE_MONEY ||
      !Number.isFinite(taxaJurosMensal) ||
      taxaJurosMensal < 0 ||
      taxaJurosMensal > MAX_SAFE_MONEY ||
      !Number.isFinite(parcelaMinima) ||
      parcelaMinima < 0 ||
      parcelaMinima > MAX_SAFE_MONEY
    ) {
      showToast(
        'Não foi possível atualizar a dívida. Um ou mais valores numéricos estão fora do intervalo permitido. Verifique os campos e tente novamente.'
      );
      return;
    }

    const snapshotDividas = structuredClone(state.dividas || []);
    const safeDebt: DebtItem = {
      ...updatedDebt,
      nome: updatedDebt.nome.trim() || 'Dívida',
      saldoDevedor: fromCents(toCents(saldoDevedor)),
      taxaJurosMensal: Math.round(taxaJurosMensal * 100) / 100,
      parcelaMinima: fromCents(toCents(parcelaMinima)),
    };

    setState((prev) => ({
      ...prev,
      dividas: (prev.dividas || []).map((d) => (d.id === safeDebt.id ? safeDebt : d)),
    }));

    showToast(`Dívida "${safeDebt.nome}" atualizada.`, () => {
      setState((prev) => ({ ...prev, dividas: snapshotDividas }));
    });
  };

  const handleDeleteExtraIncome = (id: string) => {
    const comp = state.competenciaAtual;
    const current = state.receitasPorMes?.[comp] || [];
    const res = deleteExtraIncomeWithBank(state.bancos, current, id);
    if (!res.target) return;

    const target = res.target;
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotReceitas = structuredClone(current);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);
    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      receitasPorMes: {
        ...(prev.receitasPorMes || {}),
        [comp]: res.receitas,
      },
      movimentacoes:
        res.bankRefunded && target.valor > 0
          ? appendLedgerEntry(prev.movimentacoes, {
              id: genId('mov'),
              timestamp: new Date().toISOString(),
              competencia: comp,
              tipo: 'estorno',
              descricao: `Estorno receita: ${target.descricao}`,
              valor: target.valor,
              direcao: 'saida',
              contaNome: res.bankRefunded.nome,
            })
          : prev.movimentacoes,
    }));
    showToast(
      res.bankRefunded
        ? `Receita "${target.descricao}" removida e valor estornado de ${res.bankRefunded.nome}.`
        : `Receita "${target.descricao}" removida.`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          receitasPorMes: {
            ...(prev.receitasPorMes || {}),
            [comp]: snapshotReceitas,
          },
          movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
        }));
      }
    );
  };

  // Vault Zero-Knowledge handlers
  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockSecret.trim()) return;
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const raw = safeGetStorageItem(STORAGE_KEY);
      if (!raw) {
        throw new Error('Nenhum envelope cifrado encontrado no armazenamento local.');
      }
      const parsed = safeJsonParse(raw);
      if (!isEncryptedVaultEnvelope(parsed)) {
        throw new Error('Dados locais não estão no formato de cofre cifrado.');
      }
      const res = await unlockVaultWithSession<unknown>(parsed, unlockSecret);
      const normalized = normalizeState(res.data);
      vaultSessionRef.current = res.session;
      let migrationPersistFailed = false;
      if (res.migratedFromLegacy) {
        const migratedEnvelope = await encryptWithVaultSession(normalized, res.session);
        const saved = safeSetStorageItem(STORAGE_KEY, JSON.stringify(migratedEnvelope));
        if (!saved) {
          migrationPersistFailed = true;
        } else {
          purgePlaintextBackups();
        }
      }
      skipSaveRef.current = true;
      dirtyVaultPersistRef.current = false;
      latestStateRef.current = normalized;
      vaultActiveRef.current = true;
      isVaultLockedRef.current = false;
      lastActivityAtRef.current = Date.now();
      setState(normalized);
      setVaultActive(true);
      setIsVaultLocked(false);
      setStorageWarning(null);
      setUnlockSecret('');
      setUnlockShowSecret(false);
      setVaultConfig(saveVaultSessionConfig({ enabled: true, autoLockMin: vaultConfig.autoLockMin }));
      showToast(
        migrationPersistFailed
          ? 'Cofre desbloqueado, mas não foi possível persistir a migração v4.0 localmente.'
          : res.migratedFromLegacy
            ? 'Cofre legado v3.4 desbloqueado e migrado para v4.0 com sucesso.'
            : 'Cofre desbloqueado com sucesso.'
      );
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : 'Credencial incorreta ou dados corrompidos.'
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleActivateVault = async (password: string, recoveryKey: string, autoLockMin: number) => {
    const { envelope, session } = await createVaultSession(latestStateRef.current, password, recoveryKey);
    encryptSeqRef.current += 1;
    const saved = safeSetStorageItem(STORAGE_KEY, JSON.stringify(envelope));
    if (!saved) {
      throw new Error('Não foi possível gravar o cofre no armazenamento local (verifique espaço disponível).');
    }
    purgePlaintextBackups();
    vaultSessionRef.current = session;
    vaultActiveRef.current = true;
    dirtyVaultPersistRef.current = false;
    skipSaveRef.current = true;
    lastActivityAtRef.current = Date.now();
    setVaultConfig(saveVaultSessionConfig({ enabled: true, autoLockMin }));
    setVaultActive(true);
    setLastGeneratedRecoveryKey(recoveryKey);
    setStorageWarning(null);
    showToast('Cofre Zero-Knowledge AES-256-GCM ativado!');
  };

  const handleDeactivateVault = async (currentPassword: string): Promise<boolean> => {
    if (!currentPassword || !currentPassword.trim()) {
      return false;
    }
    const raw = safeGetStorageItem(STORAGE_KEY);
    if (!raw) {
      return false;
    }
    let parsed: unknown;
    try {
      parsed = safeJsonParse(raw);
    } catch {
      return false;
    }
    if (!isEncryptedVaultEnvelope(parsed)) {
      return false;
    }

    try {
      await decryptVaultPayload(parsed, currentPassword);
    } catch {
      return false;
    }

    if (isVaultLockedRef.current || !vaultSessionRef.current) {
      return false;
    }

    encryptSeqRef.current += 1;
    const saved = safeSetStorageItem(STORAGE_KEY, JSON.stringify(latestStateRef.current));
    if (!saved) {
      showToast('Não foi possível salvar os dados sem criptografia no armazenamento local.');
      return false;
    }

    vaultSessionRef.current = null;
    vaultActiveRef.current = false;
    dirtyVaultPersistRef.current = false;
    skipSaveRef.current = true;
    setLastGeneratedRecoveryKey(null);
    setVaultActive(false);
    setVaultConfig(saveVaultSessionConfig({ enabled: false, autoLockMin: vaultConfig.autoLockMin }));
    showToast('Cofre desativado. Os dados agora são salvos localmente sem criptografia.');
    return true;
  };

  const handleUpdateVaultAutoLock = (autoLockMin: number) => {
    const nextCfg = saveVaultSessionConfig({ enabled: vaultActive, autoLockMin });
    setVaultConfig(nextCfg);
    showToast(
      autoLockMin > 0
        ? `Auto-bloqueio ajustado para ${autoLockMin} minutos.`
        : 'Auto-bloqueio por inatividade desativado.'
    );
  };

  const handleRotateVaultPassword = async (
    currentSecret: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const session = vaultSessionRef.current;
    if (!session || isVaultLockedRef.current || !currentSecret.trim()) {
      return {
        ok: false,
        error: 'Desbloqueie o cofre e informe sua credencial atual para rotacionar a senha.',
      };
    }

    try {
      const currentEnvelope = await encryptWithVaultSession(latestStateRef.current, session);
      const rotated = await rotateVaultMasterPassword<AppState>(
        currentEnvelope,
        currentSecret,
        newPassword
      );
      encryptSeqRef.current += 1;
      const saved = safeSetStorageItem(STORAGE_KEY, JSON.stringify(rotated.envelope));
      if (!saved) {
        return {
          ok: false,
          error: 'Não foi possível salvar o novo cofre. Exporte um backup e libere espaço no navegador antes de tentar novamente.',
        };
      }

      vaultSessionRef.current = rotated.session;
      dirtyVaultPersistRef.current = false;
      lastActivityAtRef.current = Date.now();
      setLastGeneratedRecoveryKey(rotated.newRecoveryKey);
      showToast('Senha mestra rotacionada. Guarde a nova Recovery Key gerada.');
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Não foi possível rotacionar a senha. Verifique a credencial atual e tente novamente.',
      };
    }
  };

  const handleLoadDemoData = () => {
    const snapshot = structuredClone(latestStateRef.current);
    const demoState = createDemoSampleState(state.competenciaAtual);
    latestStateRef.current = demoState;
    setState(demoState);
    setActiveTab('visao-geral');
    showToast('Cenário de demonstração carregado. Você pode restaurar os dados anteriores.', () => {
      latestStateRef.current = snapshot;
      setState(snapshot);
    });
  };

  const handleExportVault = async () => {
    if (!vaultSessionRef.current) {
      showToast('Ative ou desbloqueie o cofre para exportar um backup cifrado .vault.');
      return;
    }
    try {
      const envelope = await encryptWithVaultSession(state, vaultSessionRef.current);
      const dataIso = getLocalDateKey();
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fintrack_vault_${dataIso}.vault`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordBackupTimestamp();
      setDaysSinceBackup(0);
      showToast('Backup cifrado .vault exportado.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar backup .vault.');
    }
  };

  const handleImportVault = async (
    file: File,
    secret: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      const maxMb = Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024));
      return {
        ok: false,
        error: `Não foi possível importar o cofre .vault. O arquivo excede o limite máximo de ${maxMb} MB. Selecione um backup .vault válido exportado pelo FinTrack.`,
      };
    }
    try {
      const rawText = await file.text();
      const parsed = safeJsonParse(rawText);
      if (!isEncryptedVaultEnvelope(parsed)) {
        return { ok: false, error: 'O arquivo selecionado não é um envelope .vault válido (v4.0 ou v3.4).' };
      }
      const res = await unlockVaultWithSession<unknown>(parsed, secret);
      if (isVaultLockedRef.current) {
        return { ok: false, error: 'O cofre foi trancado durante a importação.' };
      }
      const normalized = normalizeState(res.data);
      const envelope = await encryptWithVaultSession(normalized, res.session);
      encryptSeqRef.current += 1;
      const saved = safeSetStorageItem(STORAGE_KEY, JSON.stringify(envelope));
      if (!saved) {
        return {
          ok: false,
          error: 'Não foi possível gravar o cofre cifrado no armazenamento local (verifique espaço disponível).',
        };
      }
      purgePlaintextBackups();
      vaultSessionRef.current = res.session;
      vaultActiveRef.current = true;
      isVaultLockedRef.current = false;
      dirtyVaultPersistRef.current = false;
      skipSaveRef.current = true;
      latestStateRef.current = normalized;
      lastActivityAtRef.current = Date.now();
      setVaultConfig(saveVaultSessionConfig({ enabled: true, autoLockMin: vaultConfig.autoLockMin }));
      setVaultActive(true);
      setLastGeneratedRecoveryKey(null);
      setState(normalized);
      setStorageWarning(null);
      showToast(
        res.migratedFromLegacy
          ? 'Backup cifrado .vault v3.4 importado, migrado para v4.0 e protegido no cofre.'
          : 'Backup cifrado .vault importado com sucesso! Cofre Zero-Knowledge ativado.'
      );
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao decifrar arquivo .vault.',
      };
    }
  };

  const handleExportJSON = async () => {
    try {
      const envelope = await createBackupEnvelopeV41(state);
      const dataIso = getLocalDateKey();
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fintrack_backup_${dataIso}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordBackupTimestamp(envelope.exportedAt);
      setDaysSinceBackup(0);
      showToast('Backup JSON v4.1 exportado com verificação de integridade SHA-256.');
    } catch {
      showToast('Não foi possível assinar o backup JSON. Verifique o suporte a WebCrypto e tente novamente.');
    }
  };

  const handleExportCSV = () => {
    const comp = state.competenciaAtual;
    const list = state.despesasPorMes[comp] || [];
    let csv = '\uFEFFDescrição;Categoria;Valor;Vencimento;Status\n';
    list.forEach((d) => {
      const row = [
        sanitizeCsvCell(d.descricao),
        sanitizeCsvCell(d.categoria),
        sanitizeCsvCell(d.valor.toFixed(2).replace('.', ',')),
        sanitizeCsvCell(`Dia ${d.diaVencimento}`),
        sanitizeCsvCell(d.paga ? 'Paga' : 'Pendente'),
      ].join(';');
      csv += `${row}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack_despesas_${comp}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Planilha CSV exportada com proteção anti-injeção.');
  };

  const handleExportLedgerCSV = (entries: LedgerEntry[]) => {
    if (!Array.isArray(entries) || entries.length === 0) {
      showToast('Não há movimentações visíveis no extrato para exportar.');
      return;
    }
    const dirLabels: Record<LedgerEntry['direcao'], string> = {
      entrada: 'Entrada',
      saida: 'Saída',
      neutro: 'Transferência / Neutra',
    };
    let csv = '\uFEFFData;Competência;Tipo;Direção;Descrição;Conta;Valor\n';
    entries.forEach((entry) => {
      const dt = new Date(entry.timestamp);
      const formattedDate = Number.isFinite(dt.getTime())
        ? `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
        : entry.timestamp;
      const signedVal =
        entry.direcao === 'saida'
          ? -Math.abs(entry.valor)
          : entry.valor;
      const row = [
        sanitizeCsvCell(formattedDate),
        sanitizeCsvCell(entry.competencia),
        sanitizeCsvCell(entry.tipo),
        sanitizeCsvCell(dirLabels[entry.direcao] || entry.direcao),
        sanitizeCsvCell(entry.descricao),
        sanitizeCsvCell(entry.contaNome || '-'),
        sanitizeCsvCell(signedVal.toFixed(2).replace('.', ',')),
      ].join(';');
      csv += `${row}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack_extrato_${getLocalDateKey()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Extrato CSV exportado (${entries.length} movimentações) com proteção anti-injeção.`);
  };

  const handlePrintMonthlyReport = useCallback(() => {
    if (privacyMode) {
      showToast(
        'Modo Privacidade ativo: o relatório será impresso com valores ocultos. Desative o modo privacidade para imprimir valores reais.'
      );
      // A caixa de impressão pausa a página: o aviso precisa chegar à tela antes dela
      window.setTimeout(() => window.print(), 700);
      return;
    }
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }, [privacyMode, showToast]);

  const handleImportStatementBatch = (payload: {
    items: ImportedTransactionDraft[];
    targetType: 'bank' | 'card';
    targetBankId: string | null;
    targetCardId: string | null;
    adjustBankBalance: boolean;
  }) => {
    const snapshotBanks = structuredClone(state.bancos);
    const snapshotDespesas = structuredClone(state.despesasPorMes);
    const snapshotReceitas = structuredClone(state.receitasPorMes);
    const snapshotMovs = structuredClone(state.movimentacoes || []);
    const snapshotHistorico = structuredClone(state.historicoPatrimonio || []);

    const res = applyImportedStatementBatch({
      state,
      items: payload.items,
      targetType: payload.targetType,
      targetBankId: payload.targetBankId,
      targetCardId: payload.targetCardId,
      adjustBankBalance: payload.adjustBankBalance,
      makeId: genId,
    });

    const totalAdded = res.expensesAddedCount + res.incomesAddedCount;
    if (totalAdded === 0) {
      showToast('Nenhum lançamento válido selecionado para importar.');
      return;
    }

    setState((prev) => ({
      ...prev,
      bancos: res.bancos,
      despesasPorMes: res.despesasPorMes,
      receitasPorMes: res.receitasPorMes,
      movimentacoes: res.movimentacoes,
    }));

    const parts: string[] = [];
    if (res.expensesAddedCount > 0) parts.push(`${res.expensesAddedCount} despesa(s)`);
    if (res.incomesAddedCount > 0) parts.push(`${res.incomesAddedCount} receita(s)`);
    // O extrato guarda as 500 mais recentes: um lote grande pode deixar para trás o histórico antigo.
    // Só a importação em conta grava no extrato; a de fatura de cartão não grava.
    const lancamentosNoExtrato = payload.targetType === 'bank' ? totalAdded : 0;
    const evictedLedgerCount = Math.max(
      0,
      (state.movimentacoes || []).length + lancamentosNoExtrato - MAX_LEDGER_ITEMS
    );
    const avisoExtrato =
      evictedLedgerCount > 0
        ? ` ${evictedLedgerCount} movimentações antigas saíram do extrato (limite de ${MAX_LEDGER_ITEMS}). Desfaça ou exporte o extrato antes de importar lotes grandes.`
        : '';
    showToast(
      `Importação concluída: ${parts.join(' e ')} adicionada(s).${avisoExtrato}`,
      () => {
        setState((prev) => ({
          ...prev,
          bancos: snapshotBanks,
          despesasPorMes: snapshotDespesas,
          receitasPorMes: snapshotReceitas,
          movimentacoes: snapshotMovs,
          historicoPatrimonio: snapshotHistorico,
        }));
      }
    );
  };

  const handleLaunchTaxExpense = (payload: {
    descricao: string;
    valor: number;
    categoria: 'Impostos';
  }) => {
    const rawValor = Number(payload.valor);
    if (!Number.isFinite(rawValor) || rawValor <= 0 || rawValor > MAX_SAFE_MONEY) {
      showToast('Informe um valor de tributo válido (maior que zero e dentro do limite permitido) para lançar em Despesas.');
      return;
    }
    const safeValor = fromCents(toCents(rawValor));
    if (safeValor <= 0) {
      showToast('Informe um valor de tributo maior que zero para lançar em Despesas.');
      return;
    }
    const comp = state.competenciaAtual;
    const snapshotDespesas = structuredClone(state.despesasPorMes[comp] || []);
    const newExp: ExpenseItem = {
      id: genId('d'),
      moldeId: null,
      descricao: payload.descricao.trim() || 'Tributo RTC',
      valor: safeValor,
      diaVencimento: 20,
      categoria: payload.categoria,
      natureza: 'essencial',
      paga: false,
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
    };

    setState((prev) => ({
      ...prev,
      despesasPorMes: {
        ...prev.despesasPorMes,
        [comp]: [...(prev.despesasPorMes[comp] || []), newExp],
      },
    }));

    showToast(
      `Tributo "${newExp.descricao}" (${fmtBRL(safeValor)}) lançado em Despesas (${formatMonthYear(comp)}).`,
      () => {
        setState((prev) => ({
          ...prev,
          despesasPorMes: {
            ...prev.despesasPorMes,
            [comp]: snapshotDespesas,
          },
        }));
      }
    );
  };

  const navItems = [
    { id: 'visao-geral', label: 'Hoje', icon: House },
    { id: 'bancos', label: 'Bancos & Saldos', icon: Landmark },
    { id: 'caixinhas', label: 'Caixinhas & FIRE', icon: PiggyBank },
    { id: 'contracheque', label: 'Contracheque', icon: Wallet },
    { id: 'cartoes', label: 'Cartões', icon: CreditCardIcon },
    { id: 'despesas', label: 'Despesas', icon: ReceiptText },
    { id: 'impostos', label: 'Impostos (RTC)', icon: Scale },
  ] satisfies ReadonlyArray<{ id: AppTab; label: string; icon: LucideIcon }>;

  const desktopNavGroups = [
    { label: 'Visão geral', items: navItems.slice(0, 1) },
    { label: 'Patrimônio e metas', items: navItems.slice(1, 3) },
    { label: 'Rotina financeira', items: navItems.slice(3) },
  ];

  const handleMobileDestinationSelect = (destination: MobileDestination) => {
    setActiveTab(resolveMobileTab(destination, activeTab, lastMobileTabs));
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent,
    idx: number,
    refs: React.MutableRefObject<(HTMLButtonElement | null)[]>,
    orientation: 'horizontal' | 'vertical' = 'horizontal'
  ) => {
    const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
    const previousKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    let targetIdx = idx;
    if (e.key === nextKey) {
      targetIdx = (idx + 1) % navItems.length;
    } else if (e.key === previousKey) {
      targetIdx = (idx - 1 + navItems.length) % navItems.length;
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = navItems.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    setActiveTab(navItems[targetIdx].id);
    refs.current[targetIdx]?.focus();
  };

  if (isVaultLocked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <main
          role="main"
          aria-labelledby="vault-lock-title"
          className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6"
        >
          <div className="flex items-center justify-between">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-pressed={darkMode}
              aria-label="Alternar tema claro ou escuro"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="space-y-1.5">
            <h1 id="vault-lock-title" className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Cofre Zero-Knowledge Trancado
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Seus dados financeiros estão cifrados localmente com AES-256-GCM (PBKDF2-SHA256). Digite sua Senha Mestra ou Recovery Key para desbloquear.
            </p>
          </div>

          <form onSubmit={handleUnlockVault} className="space-y-4">
            <div>
              <label htmlFor="vault-unlock-secret" className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                Senha Mestra ou Recovery Key
              </label>
              <div className="relative">
                <input
                  id="vault-unlock-secret"
                  type={unlockShowSecret ? 'text' : 'password'}
                  autoFocus
                  required
                  disabled={unlockBusy}
                  value={unlockSecret}
                  onChange={(e) => setUnlockSecret(e.target.value)}
                  placeholder="Digite sua senha ou XXXX-XXXX-..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-3.5 pr-12 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setUnlockShowSecret((v) => !v)}
                  aria-label={unlockShowSecret ? 'Ocultar credencial' : 'Mostrar credencial'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                >
                  {unlockShowSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {unlockError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {unlockError}
              </div>
            )}

            <button
              type="submit"
              disabled={unlockBusy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {unlockBusy ? 'Decifrando cofre...' : 'Desbloquear Cofre'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="fintrack-app-shell min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col xl:pl-60">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-emerald-700 focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>
      {/* Em telas largas, o mesmo chrome vira um rail vertical fora do fluxo do conteúdo. */}
      <header className="sticky top-0 z-30 apple-glass-header xl:fixed xl:inset-y-0 xl:left-0 xl:w-60 xl:overflow-y-auto xl:border-r xl:border-slate-200/80 xl:dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8 xl:h-full xl:min-h-[720px] xl:max-w-none xl:flex-col xl:items-stretch xl:justify-start xl:gap-0 xl:px-5 xl:py-6">
          <a
            href="#visao-geral"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('visao-geral');
            }}
            className="shrink-0 rounded-lg font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white xl:px-2"
          >
            <span className="flex items-center gap-3">
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white xl:flex">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block">FinTrack</span>
                <span className="mt-0.5 hidden text-[11px] font-medium tracking-normal text-slate-500 dark:text-slate-400 xl:block">
                  Finanças pessoais
                </span>
              </span>
            </span>
          </a>

          <div className="flex items-center gap-2 shrink-0 xl:block xl:mt-6">
            <button
              type="button"
              onClick={() => setPrivacyMode((p) => !p)}
              aria-pressed={privacyMode}
              aria-label={privacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
              title={privacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
              className="md:hidden inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {privacyMode ? (
                <EyeOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Eye className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setExpensePrefillAmount(null);
                setActiveModal('newExpense');
              }}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 xl:w-full xl:justify-center xl:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Registrar Gasto</span>
            </button>
          </div>

          <nav
            role="tablist"
            aria-label="Navegação principal"
            aria-orientation="vertical"
            className="hidden xl:mt-6 xl:flex xl:w-full xl:flex-col xl:items-stretch xl:gap-5"
          >
            {desktopNavGroups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="space-y-1">
                <p
                  aria-hidden="true"
                  className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
                >
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const idx = navItems.findIndex((candidate) => candidate.id === item.id);
                  const active = activeTab === item.id;
                  const ItemIcon = item.icon;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        desktopTabRefs.current[idx] = el;
                      }}
                      role="tab"
                      id={`tab-${item.id}`}
                      aria-selected={active}
                      aria-controls={`tabpanel-${item.id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setActiveTab(item.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx, desktopTabRefs, 'vertical')}
                      className={`relative isolate inline-flex min-h-[48px] w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
                        active
                          ? 'text-emerald-900 dark:text-emerald-200'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
                      }`}
                    >
                      <ItemIcon className="relative z-10 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="relative z-10">{item.label}</span>
                      {active && (
                        <motion.span
                          layoutId="desktop-tab-indicator"
                          aria-hidden="true"
                          transition={
                            shouldReduceMotion
                              ? { duration: 0 }
                              : { type: 'spring', bounce: 0, duration: 0.24 }
                          }
                          className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/70"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <nav
            aria-label="Ferramentas e segurança"
            className="hidden xl:mt-auto xl:block xl:border-t xl:border-slate-200/80 xl:pt-5 xl:dark:border-slate-800"
          >
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Ferramentas
            </p>
            <div className="space-y-1">
              <button
                id="desktop-tab-diagnostico"
                type="button"
                aria-pressed={activeTab === 'diagnostico'}
                onClick={() => setActiveTab(activeTab === 'diagnostico' ? 'visao-geral' : 'diagnostico')}
                className={`inline-flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
                  activeTab === 'diagnostico'
                    ? 'bg-emerald-100/90 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
                }`}
              >
                <ClipboardCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Diagnóstico</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('vaultSecurity')}
                className="inline-flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
              >
                <Shield
                  className={`h-[18px] w-[18px] shrink-0 ${vaultActive ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
                  aria-hidden="true"
                />
                <span>Cofre</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('backup')}
                className="inline-flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
              >
                <Download className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Backup e dados</span>
              </button>
              {canInstallApp && (
                <button
                  type="button"
                  onClick={() => {
                    void handleInstallApp();
                  }}
                  className="inline-flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                >
                  <MonitorSmartphone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Instalar aplicativo</span>
                </button>
              )}
            </div>
          </nav>
        </div>
      </header>

      {/* MAIN WORKSPACE VIEWPORT */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 pt-6 pb-28 sm:px-6 md:space-y-3 md:py-6 xl:space-y-6 xl:px-8 xl:py-8"
      >
        {storageWarning && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
          >
            <span>
              {storageWarning === 'vault_locked'
                ? 'Cofre criptografado da versão v3.4 detectado no armazenamento local. Seus dados antigos permanecem protegidos e não foram sobrescritos.'
                : 'Foram detectados dados corrompidos no armazenamento local. Uma cópia de diagnóstico foi preservada em backup local.'}
            </span>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="min-h-[44px] px-3 py-2 rounded-md border border-amber-400/60 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
            >
              Dispensar
            </button>
          </div>
        )}
        {/* Section Switcher até 1279 px; navegação completa entra apenas quando há espaço. */}
        <div
          role="tablist"
          aria-label="Seções do aplicativo"
          aria-orientation="horizontal"
          className="mobile-tabs-scroll hidden items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 md:flex xl:hidden"
        >
          {navItems.map((item, idx) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  mobileTabRefs.current[idx] = el;
                }}
                role="tab"
                id={`mobile-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`tabpanel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setActiveTab(item.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx, mobileTabRefs)}
                className={`relative min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-pill"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0.1 }
                        : { type: 'spring', bounce: 0, duration: 0.35 }
                    }
                    className="absolute inset-0 rounded-lg bg-slate-900 dark:bg-white -z-10"
                  />
                )}
                {item.id === 'impostos' && (
                  <Scale className="relative z-10 w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Contextual Workspace Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-3 dark:border-slate-800 md:border-b-0 md:pb-0 lg:flex-row lg:items-center lg:justify-between xl:gap-6 xl:rounded-2xl xl:border xl:border-slate-200/80 xl:bg-white/70 xl:px-4 xl:py-0 xl:dark:border-slate-800 xl:dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
            <button
              id="tab-diagnostico"
              type="button"
              aria-pressed={activeTab === 'diagnostico'}
              onClick={() => setActiveTab(activeTab === 'diagnostico' ? 'visao-geral' : 'diagnostico')}
              className={`min-h-[48px] px-3 py-2 rounded-lg text-xs font-semibold hidden md:inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 xl:hidden ${
                activeTab === 'diagnostico'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 border border-slate-200 dark:border-slate-800 hover:bg-emerald-50/50'
              }`}
            >
              <ClipboardCheck
                className={`w-3.5 h-3.5 ${
                  activeTab === 'diagnostico' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                }`}
                aria-hidden="true"
              />
              <span className="xl:hidden">
                {activeTab === 'diagnostico' ? 'Voltar ao Hoje' : 'Diagnóstico'}
              </span>
              <span className="hidden xl:inline">
                {activeTab === 'diagnostico'
                  ? 'Voltar ao Painel Financeiro'
                  : 'Diagnóstico & Auditoria do App'}
              </span>
            </button>

            <div
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-1 py-0.5 dark:border-slate-800 dark:bg-slate-900/70"
              role="group"
              aria-label="Seletor global de competência"
            >
              <button
                type="button"
                onClick={() => handleChangeMonth(-1)}
                aria-label="Mês anterior"
                title="Mês anterior"
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-1.5 px-1.5 whitespace-nowrap">
                <span
                  aria-live="polite"
                  className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {formatMonthYear(state.competenciaAtual)}
                </span>
                {state.competenciaAtual !== getLocalMonthKey() && (
                  <button
                    type="button"
                    onClick={handleGoToCurrentMonth}
                    aria-label="Voltar para a competência atual"
                    title="Voltar para o mês atual"
                    className="min-h-[44px] px-2 rounded-lg text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                  >
                    Atual
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleChangeMonth(1)}
                aria-label="Próximo mês"
                title="Próximo mês"
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="hidden flex-wrap items-center gap-2 md:flex lg:flex-nowrap">
            <button
              type="button"
              onClick={() => setActiveModal('cmdk')}
              aria-label="Abrir busca e comandos rápidos (Ctrl+K)"
              className="min-h-[44px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 max-sm:flex-1"
            >
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>Lançamento Rápido</span>
              <kbd className="hidden md:inline text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setPrivacyMode((p) => !p)}
              aria-pressed={privacyMode}
              aria-label={privacyMode ? 'Revelar saldos' : 'Ocultar saldos'}
              className="min-h-[44px] px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {privacyMode ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              <span className="hidden sm:inline">{privacyMode ? 'Saldos Ocultos' : 'Ocultar Saldos'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-pressed={darkMode}
              aria-label="Alternar tema claro ou escuro"
              className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={handlePrintMonthlyReport}
              aria-label="Imprimir relatório mensal"
              title="Imprimir ou salvar relatório do mês em PDF"
              className="hidden xl:inline-flex min-h-[44px] min-w-[44px] p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('keyboardShortcuts')}
              aria-label="Abrir guia de atalhos de teclado (?)"
              title="Atalhos de teclado (?)"
              className="hidden xl:inline-flex min-h-[44px] min-w-[44px] p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center transition-colors cursor-pointer"
            >
              <Keyboard className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('vaultSecurity')}
              aria-label="Configurar Cofre Zero-Knowledge"
              className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 xl:hidden ${
                vaultActive
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cofre</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('backup')}
              aria-label="Backup e Dados"
              className="min-h-[44px] px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 xl:hidden"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            {canInstallApp && (
              <button
                type="button"
                onClick={() => {
                  void handleInstallApp();
                }}
                aria-label="Instalar aplicativo FinTrack"
                title="Instalar o FinTrack como aplicativo"
                className="min-h-[44px] px-2.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 xl:hidden"
              >
                <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Instalar</span>
              </button>
            )}
          </div>
        </div>

        {(activeTab === 'despesas' || activeTab === 'cartoes') && (
          <nav
            aria-label="Navegação de Gastos"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900 md:hidden"
          >
            {([
              { id: 'despesas', label: 'Despesas' },
              { id: 'cartoes', label: 'Cartões' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] cursor-pointer rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  activeTab === item.id
                    ? 'bg-white text-emerald-800 shadow-sm dark:bg-slate-800 dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        <motion.div
          key={activeTab}
          role="tabpanel"
          id={`tabpanel-${activeTab}`}
          aria-label={
            ({
              'visao-geral': 'Hoje',
              bancos: 'Bancos & Saldos',
              caixinhas: 'Caixinhas & Metas',
              contracheque: 'Salário & Contracheque',
              cartoes: 'Cartões de Crédito',
              despesas: 'Despesas & Orçamento',
              impostos: 'Impostos & Reforma Tributária',
              diagnostico: 'Diagnóstico & Auditoria do App',
              mais: 'Mais',
            } as Record<string, string>)[activeTab] ?? 'Seção ativa'
          }
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            shouldReduceMotion
              ? { duration: 0.12 }
              : { type: 'spring', bounce: 0, duration: 0.32 }
          }
        >
        {activeTab === 'mais' && (
          <MoreTab
            privacyMode={privacyMode}
            darkMode={darkMode}
            vaultActive={vaultActive}
            installAction={moreInstallAction}
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenQuick={() => setActiveModal('cmdk')}
            onTogglePrivacy={() => setPrivacyMode((current) => !current)}
            onToggleTheme={() => setDarkMode((current) => !current)}
            onOpenVault={() => setActiveModal('vaultSecurity')}
            onOpenBackup={() => setActiveModal('backup')}
            onOpenImportStatement={() => setActiveModal('importStatement')}
            onPrintReport={handlePrintMonthlyReport}
            onOpenShortcuts={() => setActiveModal('keyboardShortcuts')}
          />
        )}

        {activeTab === 'diagnostico' && (
          <Suspense
            fallback={
              <div
                role="status"
                aria-live="polite"
                className="p-12 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                Carregando diagnóstico do sistema...
              </div>
            }
          >
            <AuditDiagnosticView
              state={state}
              vaultActive={vaultActive}
              daysSinceBackup={daysSinceBackup}
              privacyMode={privacyMode}
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenVault={() => setActiveModal('vaultSecurity')}
              onOpenBackup={() => setActiveModal('backup')}
            />
          </Suspense>
        )}

        {activeTab === 'visao-geral' && (
          <OverviewTab
            state={state}
            privacyMode={privacyMode}
            daysUntilNextPayday={paydayInfo.daysRemaining}
            nextPaydayFormatted={paydayInfo.formattedDate}
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenPaydayModal={() => setActiveModal('paydayConfig')}
            onOpenAporteModal={(cxId) => {
              setSelectedId(cxId);
              setActiveModal('aporteGoal');
            }}
            onLoadDemoData={handleLoadDemoData}
            onQuickPocketExpense={handleQuickPocketExpense}
            onPayExpenseFromOverview={(expId) => {
              setSelectedId(expId);
              setActiveModal('payExpense');
            }}
            onSelectCategoryFromOverview={(categoria) => {
              setExpenseCategoryFilter(categoria as ExpenseCategoryFilter);
              setActiveTab('despesas');
            }}
            onOpenNewExpenseWithAmount={(amount) => {
              setExpenseFormCard(null);
              setExpensePrefillAmount(amount);
              setActiveModal('newExpense');
            }}
          />
        )}

        {activeTab === 'bancos' && (
          <Suspense fallback={<TabLoadingFallback label="contas e saldos" />}>
            <BanksTab
              state={state}
              onOpenNewBank={() => setActiveModal('newBank')}
              onOpenPixTransfer={() => setActiveModal('pixTransfer')}
              onAdjustBankBalance={handleAdjustBankBalance}
              onUpdateBank={handleUpdateBank}
              onDeleteBank={handleDeleteBank}
              onExportLedgerCSV={handleExportLedgerCSV}
              onOpenImportStatement={() => setActiveModal('importStatement')}
              onUpdateCdiRate={(newRate) =>
                setState((prev) => ({
                  ...prev,
                  configuracoes: { ...prev.configuracoes, taxaCdiAnual: newRate },
                }))
              }
            />
          </Suspense>
        )}

        {activeTab === 'caixinhas' && (
          <Suspense fallback={<TabLoadingFallback label="caixinhas e metas" />}>
            <GoalsTab
              state={state}
              privacyMode={privacyMode}
              onOpenNewGoal={() => setActiveModal('newGoal')}
              onOpenFireModal={() => setActiveModal('fireConfig')}
              onOpenAporteModal={(cxId) => {
                setSelectedId(cxId);
                setActiveModal('aporteGoal');
              }}
              onOpenWithdrawModal={(cxId) => {
                setSelectedId(cxId);
                setActiveModal('withdrawGoal');
              }}
              onUpdateGoal={handleUpdateGoal}
              onDeleteGoal={handleDeleteGoal}
              onRecordPatrimonySnapshot={handleRecordPatrimonySnapshot}
              onDeletePatrimonySnapshot={handleDeletePatrimonySnapshot}
              onUpdateFireParams={(swrPct, realReturnPct) =>
                setState((prev) => ({
                  ...prev,
                  configuracoes: {
                    ...prev.configuracoes,
                    swrAnualPct: swrPct,
                    jurosReaisAnualPct: realReturnPct,
                  },
                }))
              }
            />
          </Suspense>
        )}

        {activeTab === 'contracheque' && (
          <Suspense fallback={<TabLoadingFallback label="contracheque" />}>
            <PayrollTab
            state={state}
            onUpdateJornadaHoras={(hours) => {
              const clamped = Math.round(Math.max(40, Math.min(360, Number(hours) || 220)));
              setState((prev) => ({
                ...prev,
                configuracoes: {
                  ...prev.configuracoes,
                  jornadaHorasMensais: clamped,
                },
              }));
            }}
            onAddProvento={handleAddProvento}
            onUpdateProvento={handleUpdateProvento}
            onRemoveProvento={handleRemoveProvento}
            onAddDesconto={handleAddDesconto}
            onUpdateDesconto={handleUpdateDesconto}
            onRemoveDesconto={handleRemoveDesconto}
            onApplyOfficialTaxes={handleApplyOfficialTaxes}
            onOpenReceiveSalaryModal={() => setActiveModal('receiveSalary')}
            onSavePayrollToHistory={() => {
              const comp = state.competenciaAtual;
              const entry = {
                id: genId(`hc_${comp.replace('-', '_')}`),
                competencia: comp,
                mesLabel: formatMonthYear(comp),
                proventos: structuredClone(state.salario.proventos),
                descontos: structuredClone(state.salario.descontos),
                bruto: state.salario.bruto,
                descontosTotal: state.salario.descontosTotal,
                liquido: state.salario.liquido,
              };
              setState((prev) => ({
                ...prev,
                historicoContracheques: [
                  entry,
                  ...prev.historicoContracheques.filter((h) => h.competencia !== comp),
                ],
              }));
              showToast(`Contracheque de ${formatMonthYear(comp)} salvo no histórico.`);
            }}
            onLoadHistoryPayroll={(id) => {
              const found = state.historicoContracheques.find((h) => h.id === id);
              if (!found) return;
              const p = found.proventos.map((x) => ({
                id: x.id || genId('p'),
                nome: x.nome,
                valor: x.valor,
              }));
              const d = found.descontos.map((x) => ({
                id: x.id || genId('d'),
                nome: x.nome,
                valor: x.valor,
              }));
              setState((prev) => ({
                ...prev,
                salario: recalcPayroll(p, d),
              }));
              showToast(`Folha de ${found.mesLabel} carregada no painel atual.`);
            }}
            onDeleteHistoryPayroll={(id) => {
              const snapshotHistorico = structuredClone(state.historicoContracheques);
              setState((prev) => ({
                ...prev,
                historicoContracheques: prev.historicoContracheques.filter((h) => h.id !== id),
              }));
              showToast('Folha removida do histórico.', () => {
                setState((prev) => ({ ...prev, historicoContracheques: snapshotHistorico }));
              });
            }}
            onLaunchPayrollExtraIncome={(payload) =>
              handleAddExtraIncome({
                descricao: payload.descricao,
                valor: payload.valor,
                categoria: payload.categoria,
                data: resolveCompetenceDateKey(state.competenciaAtual),
                recebida: false,
                contaDestinoId: state.bancos[0]?.id ?? null,
              })
            }
            />
          </Suspense>
        )}

        {activeTab === 'cartoes' && (
          <Suspense fallback={<TabLoadingFallback label="cartões de crédito" />}>
            <CardsTab
            state={state}
            onOpenNewCard={() => setActiveModal('newCard')}
            onUpdateCard={handleUpdateCard}
            onRequestEditCardInvoice={(cardId, cardNome, currentInvoice) => {
              openQuickEdit(
                `Fatura Aberta — ${cardNome}`,
                'Informe o valor da fatura mostrado no app do banco. O FinTrack compara com o que você lançou.',
                currentInvoice,
                (newInvoice) => {
                  setState((prev) => ({
                    ...prev,
                    cartoes: prev.cartoes.map((c) =>
                      c.id === cardId ? { ...c, faturaAtual: newInvoice } : c
                    ),
                  }));
                  showToast(`Fatura de "${cardNome}" atualizada para ${fmtBRL(newInvoice)}.`);
                }
              );
            }}
            onDeleteCard={(cardId) => {
              const snapshotCartoes = structuredClone(state.cartoes);
              const vinculadas = Object.values(state.despesasPorMes)
                .flat()
                .filter((d) => d.cartaoId === cardId && !d.paga).length;
              setState((prev) => ({
                ...prev,
                cartoes: prev.cartoes.filter((c) => c.id !== cardId),
              }));
              showToast(
                vinculadas > 0
                  ? `Cartão removido. ${vinculadas} ${
                      vinculadas === 1 ? 'compra lançada continua' : 'compras lançadas continuam'
                    } em Despesas, sem vínculo com o cartão.`
                  : 'Cartão removido.',
                () => {
                  setState((prev) => ({ ...prev, cartoes: snapshotCartoes }));
                }
              );
            }}
            onOpenCardPurchase={(cardId) => {
              setExpenseFormCard({ cardId, token: Date.now() });
              setActiveModal('newExpense');
            }}
            onRequestPayInvoice={(card, due) => {
              setPayInvoiceTarget({ card, due });
              setActiveModal('payInvoice');
            }}
            />
          </Suspense>
        )}

        {activeTab === 'despesas' && (
          <Suspense fallback={<TabLoadingFallback label="despesas" />}>
            <ExpensesTab
            state={state}
            privacyMode={privacyMode}
            statusFilter={expenseStatusFilter}
            setStatusFilter={setExpenseStatusFilter}
            categoryFilter={expenseCategoryFilter}
            setCategoryFilter={setExpenseCategoryFilter}
            searchQuery={expenseSearchQuery}
            setSearchQuery={setExpenseSearchQuery}
            onChangeMonth={handleChangeMonth}
            onGoToCurrentMonth={handleGoToCurrentMonth}
            onSelectCompetencia={(comp) => setState((prev) => ({ ...prev, competenciaAtual: comp }))}
            onOpenNewExpenseModal={() => {
              setExpensePrefillAmount(null);
              setActiveModal('newExpense');
            }}
            onOpenTemplateModal={() => setActiveModal('templateModal')}
            onOpenPayExpenseModal={(expId) => {
              setSelectedId(expId);
              setActiveModal('payExpense');
            }}
            onRefundExpense={handleRefundExpense}
            onEditExpenseAmount={handleEditExpenseAmount}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
            onDeleteExpenseGroup={handleDeleteExpenseGroup}
            onBatchPayExpenses={handleBatchPayExpenses}
            onBatchUpdateExpenseCategory={handleBatchUpdateExpenseCategory}
            onBatchDeleteExpenses={handleBatchDeleteExpenses}
            onAddExtraIncome={handleAddExtraIncome}
            onToggleExtraIncome={handleToggleExtraIncome}
            onDeleteExtraIncome={handleDeleteExtraIncome}
            onSyncTemplateToMonth={() => {
              const comp = state.competenciaAtual;
              const currentList = state.despesasPorMes[comp] || [];
              const { list, addedCount } = syncTemplatesToMonth(
                comp,
                currentList,
                state.despesasFixasMolde || []
              );
              setState((prev) => ({
                ...prev,
                despesasPorMes: {
                  ...prev.despesasPorMes,
                  [comp]: list,
                },
              }));
              showToast(`${addedCount} contas recorrentes importadas para ${formatMonthYear(comp)}.`);
            }}
            onRequestEditEnvelope={(key, title, currentTotal) => {
              openQuickEdit(
                `Limite mensal — ${title}`,
                'Defina o valor máximo planejado para os gastos desta categoria no mês.',
                currentTotal,
                (newTotal) => {
                  const clampedTotal = Math.min(MAX_SAFE_MONEY, Math.max(10, newTotal));
                  setState((prev) => ({
                    ...prev,
                    envelopes: {
                      ...prev.envelopes,
                      [key]: {
                        total: clampedTotal,
                        cadencia: prev.envelopes[key]?.cadencia || 'semanal',
                      },
                    },
                  }));
                  showToast(`Limite de "${title}" atualizado para ${fmtBRL(clampedTotal)}.`);
                }
              );
            }}
            onUpdateEnvelope={(key, total, cadencia) => {
              setState((prev) => ({
                ...prev,
                envelopes: {
                  ...prev.envelopes,
                  [key]: { total, cadencia },
                },
              }));
            }}
            onRemoveEnvelope={(categoria) => {
              const snapshotEnvelopes = structuredClone(state.envelopes);
              setState((prev) => {
                const envelopes = { ...prev.envelopes };
                delete envelopes[categoria];
                return { ...prev, envelopes };
              });
              showToast(`Limite de "${categoria}" removido.`, () => {
                setState((prev) => ({ ...prev, envelopes: snapshotEnvelopes }));
              });
            }}
            onOpenDefineLimit={() => setActiveModal('defineLimit')}
            onAddDebt={(debt: Omit<DebtItem, 'id'>) => {
              const saldoDevedor = Number(debt.saldoDevedor);
              const taxaJurosMensal = Number(debt.taxaJurosMensal);
              const parcelaMinima = Number(debt.parcelaMinima);
              if (
                !Number.isFinite(saldoDevedor) ||
                saldoDevedor < 0 ||
                saldoDevedor > MAX_SAFE_MONEY ||
                !Number.isFinite(taxaJurosMensal) ||
                taxaJurosMensal < 0 ||
                taxaJurosMensal > 1000 ||
                !Number.isFinite(parcelaMinima) ||
                parcelaMinima < 0 ||
                parcelaMinima > MAX_SAFE_MONEY
              ) {
                showToast('Não foi possível adicionar a dívida. Verifique os valores numéricos informados.');
                return;
              }
              const safeDebt: DebtItem = {
                id: genId('div'),
                nome: debt.nome.trim() || 'Dívida',
                saldoDevedor: fromCents(toCents(saldoDevedor)),
                taxaJurosMensal: Math.round(taxaJurosMensal * 100) / 100,
                parcelaMinima: fromCents(toCents(parcelaMinima)),
              };
              setState((prev) => ({
                ...prev,
                dividas: [...(prev.dividas || []), safeDebt],
              }));
              showToast(`Dívida "${safeDebt.nome}" adicionada ao planejador.`);
            }}
            onUpdateDebt={handleUpdateDebt}
            onDeleteDebt={(id) => {
              const snapshotDividas = structuredClone(state.dividas || []);
              setState((prev) => ({
                ...prev,
                dividas: (prev.dividas || []).filter((d) => d.id !== id),
              }));
              showToast('Dívida removida.', () => {
                setState((prev) => ({ ...prev, dividas: snapshotDividas }));
              });
            }}
            onQuickPocketExpense={handleQuickPocketExpense}
            />
          </Suspense>
        )}

        {activeTab === 'impostos' && (
          <Suspense
            fallback={
              <div
                role="status"
                aria-live="polite"
                className="p-12 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                Carregando simulador de Impostos (RTC)...
              </div>
            }
          >
            <TaxRtcTab
              competenciaAtual={state.competenciaAtual}
              onLaunchTaxExpense={handleLaunchTaxExpense}
            />
          </Suspense>
        )}
        </motion.div>
      </main>

      <PrintableMonthlyReport state={state} privacyMode={privacyMode} />

      <MobilePrimaryNav activeTab={activeTab} onSelect={handleMobileDestinationSelect} />

      {/* MODALS */}
      <AppModals
        activeModal={activeModal}
        selectedId={selectedId}
        state={state}
        privacyMode={privacyMode}
        darkMode={darkMode}
        daysSinceBackup={daysSinceBackup}
        hasRegisteredData={
          state.bancos.length > 0 ||
          state.caixinhas.length > 0 ||
          state.cartoes.length > 0 ||
          state.salario.liquido > 0 ||
          Object.values(state.despesasPorMes).some((items) => items.length > 0)
        }
        quickEditConfig={quickEditConfig}
        onClose={() => {
          setActiveModal(null);
          setQuickEditConfig(null);
          setPayInvoiceTarget(null);
          // O cartão pedido pela aba Cartões só vale para a abertura em curso
          setExpenseFormCard(null);
          setExpensePrefillAmount(null);
        }}
        onOpenModal={(modal) => setActiveModal(modal)}
        expenseFormCard={expenseFormCard}
        expensePrefillAmount={expensePrefillAmount}
        payInvoiceTarget={payInvoiceTarget}
        onConfirmPayInvoice={handleConfirmPayInvoice}
        onSaveLimit={(categoria, total, cadencia) => {
          const totalSeguro = Math.min(MAX_SAFE_MONEY, Math.max(0, total));
          setState((prev) => ({
            ...prev,
            envelopes: { ...prev.envelopes, [categoria]: { total: totalSeguro, cadencia } },
          }));
          showToast(`Limite de "${categoria}" definido em ${fmtBRL(totalSeguro)} por mês.`);
        }}
        onNavigate={(tab) => setActiveTab(tab)}
        onTogglePrivacyMode={() => setPrivacyMode((current) => !current)}
        onToggleDarkMode={() => setDarkMode((current) => !current)}
        onLoadDemoData={handleLoadDemoData}
        onSaveBank={handleSaveBank}
        onExecutePix={handleExecutePix}
        onSaveGoal={handleSaveGoal}
        onSaveFireGoal={handleSaveFireGoal}
        onExecuteGoalTransfer={handleExecuteGoalTransfer}
        onSaveCard={(nome, diaCorte, diaVencimento, beneficio, limiteTotal, faturaAtual) => {
          const safeLimite = Math.min(MAX_SAFE_MONEY, Math.max(0, Number(limiteTotal) || 0));
          const safeFatura = Math.min(MAX_SAFE_MONEY, Math.max(0, Number(faturaAtual) || 0));
          setState((prev) => ({
            ...prev,
            cartoes: [
              ...prev.cartoes,
              {
                id: genId('c'),
                nome: nome.trim() || 'Cartão',
                diaCorte,
                diaVencimento,
                beneficio,
                limiteTotal: fromCents(toCents(safeLimite)),
                faturaAtual: fromCents(toCents(safeFatura)),
              },
            ],
          }));
          showToast(`Cartão "${nome.trim() || 'Cartão'}" adicionado.`);
        }}
        onSaveNewExpense={handleSaveNewExpense}
        onConfirmPayExpense={handleConfirmPayExpense}
        onAddTemplateItem={(descricao, valorPadrao, diaVencimento, categoria) => {
          const safeValor = Math.max(0, valorPadrao);
          const newTpl = {
            id: genId('m'),
            descricao,
            valorPadrao: safeValor,
            diaVencimento,
            categoria,
            ativa: true,
          };
          const comp = state.competenciaAtual;
          setState((prev) => ({
            ...prev,
            despesasFixasMolde: [...prev.despesasFixasMolde, newTpl],
            despesasPorMes: {
              ...prev.despesasPorMes,
              [comp]: [
                ...(prev.despesasPorMes[comp] || []),
                {
                  id: genId('d'),
                  moldeId: newTpl.id,
                  descricao,
                  valor: safeValor,
                  diaVencimento,
                  categoria,
                  paga: false,
                  dataPagamento: null,
                  contaOrigem: null,
                },
              ],
            },
          }));
          showToast(`"${descricao}" adicionada ao molde recorrente.`);
        }}
        onUpdateTemplateItem={(updated) => {
          const safeUpdated = {
            ...updated,
            descricao: updated.descricao.trim() || 'Despesa recorrente',
            valorPadrao: Math.max(0, Number(updated.valorPadrao) || 0),
            diaVencimento: Math.max(1, Math.min(31, Math.trunc(Number(updated.diaVencimento) || 1))),
          };
          setState((prev) => ({
            ...prev,
            despesasFixasMolde: prev.despesasFixasMolde.map((item) =>
              item.id === safeUpdated.id ? safeUpdated : item
            ),
          }));
          showToast(`Recorrência "${safeUpdated.descricao}" atualizada para os próximos meses.`);
        }}
        onToggleTemplateItem={(id) => {
          setState((prev) => ({
            ...prev,
            despesasFixasMolde: prev.despesasFixasMolde.map((m) =>
              m.id === id ? { ...m, ativa: !m.ativa } : m
            ),
          }));
        }}
        onDeleteTemplateItem={(id) => {
          const snapshotMolde = structuredClone(state.despesasFixasMolde);
          setState((prev) => ({
            ...prev,
            despesasFixasMolde: prev.despesasFixasMolde.filter((m) => m.id !== id),
          }));
          showToast('Item removido do molde recorrente.', () => {
            setState((prev) => ({ ...prev, despesasFixasMolde: snapshotMolde }));
          });
        }}
        onConfirmReceiveSalary={handleConfirmReceiveSalary}
        onSavePaydayConfig={(tipo, diaFixo, dataExata) => {
          setState((prev) => ({
            ...prev,
            configPagamento: { tipo, diaFixo, dataExata },
          }));
          showToast('Regra da data de pagamento atualizada.');
        }}
        onExportJSON={handleExportJSON}
        onExportCSV={handleExportCSV}
        onPrintReport={handlePrintMonthlyReport}
        onConfirmImportStatement={handleImportStatementBatch}
        onImportJSON={(file) => {
          void (async () => {
            if (file.size > MAX_BACKUP_FILE_BYTES) {
              const maxMb = Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024));
              showToast(
                `Não foi possível importar o backup JSON. O arquivo excede o limite de ${maxMb} MB. Selecione um backup válido exportado pelo FinTrack.`
              );
              return;
            }

            try {
              const result = await verifyAndImportBackupJson(await file.text());
              if (!result.ok) {
                showToast(result.error);
                return;
              }

              const snapshot = structuredClone(latestStateRef.current);
              latestStateRef.current = result.state;
              setState(result.state);
              setStorageWarning(null);
              showToast(
                result.verifiedHash
                  ? 'Backup restaurado com integridade SHA-256 verificada.'
                  : 'Backup legado restaurado. Exporte um novo JSON v4.1 para adicionar verificação de integridade.',
                () => {
                  latestStateRef.current = snapshot;
                  setState(snapshot);
                }
              );
            } catch {
              showToast('Não foi possível ler o backup. Verifique o arquivo e as permissões de leitura antes de tentar novamente.');
            }
          })();
        }}
        onResetFactory={() => {
          const snapshot = structuredClone(state);
          const fresh = structuredClone(DEFAULT_STATE);
          purgePlaintextBackups();
          setState(fresh);
          setStorageWarning(null);
          showToast('Todos os dados foram zerados.', () => {
            setState(snapshot);
          });
        }}
        vaultActive={vaultActive}
        vaultConfig={vaultConfig}
        lastGeneratedRecoveryKey={lastGeneratedRecoveryKey}
        onActivateVault={handleActivateVault}
        onRotateVaultPassword={handleRotateVaultPassword}
        onDeactivateVault={handleDeactivateVault}
        onUpdateVaultAutoLock={handleUpdateVaultAutoLock}
        onLockVaultNow={() => lockVaultNow()}
        onExportVault={handleExportVault}
        onImportVault={handleImportVault}
      />

      {/* BOTÃO FLUTUANTE MOBILE (FAB) — 56x56px ACESSÍVEL COM SAFE AREA */}
      {activeModal === null && !isVaultLocked && (
        <button
          id="fintrack-new-expense-fab"
          type="button"
          onClick={() => {
            setExpensePrefillAmount(null);
            setActiveModal('newExpense');
          }}
          aria-label="Registrar novo gasto"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
          className="md:hidden fixed right-5 z-30 w-14 h-14 min-h-[44px] min-w-[44px] rounded-full bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white shadow-lg flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
        >
          <Plus className="w-6 h-6" aria-hidden="true" />
        </button>
      )}

      {/* TOAST NOTIFICATION COM BOTÃO DESFAZER (UNDO) — REGIÃO ARIA-LIVE SEMPRE MONTADA */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed bottom-[calc(9rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-50 max-w-md md:bottom-5 md:left-auto md:right-5"
      >
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.message}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.12 }
                  : { type: 'spring', bounce: 0.15, duration: 0.35 }
              }
              className="pointer-events-auto bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md text-white border border-slate-700/80 rounded-xl px-4 py-3 shadow-xl flex items-center gap-3 text-xs"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="flex-1">{privacyMode ? maskMonetaryText(toast.message) : toast.message}</span>
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onUndo?.();
                    setToast(null);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer shrink-0"
                >
                  Desfazer
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
