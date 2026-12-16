import {
  classifyExpenseDueStatus,
  sumMoney,
  type BankAccount,
  type ExpenseItem,
} from './financeMath';
import {
  fmtBRL,
  getLocalDateKey,
  getLocalMonthKey,
  STORAGE_KEY,
  type AppState,
} from './storage';

export type StorageQuotaLevel = 'ok' | 'atencao' | 'critico';

export interface LocalStorageQuotaEstimate {
  usedBytes: number;
  fintrackBytes: number;
  quotaBytes: number;
  usagePct: number;
  level: StorageQuotaLevel;
  /** O armazenamento não pôde ser lido: os bytes abaixo não são uma medida. */
  unavailable: boolean;
}

export type DiagnosticSeverity = 'critical' | 'warning' | 'info';

export interface DiagnosticIssue {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  targetTab?: string;
  targetAction?: 'openVault' | 'openBackup';
  ctaLabel?: string;
}

export interface FinancialIntegrityAudit {
  issues: DiagnosticIssue[];
  summary: {
    critical: number;
    warning: number;
    info: number;
    checksPassed: number;
    totalChecks: number;
  };
}

export type LocalStorageLike = Pick<Storage, 'length' | 'key' | 'getItem'>;

const COMPETENCIA_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DEFAULT_QUOTA_BYTES = 5 * 1024 * 1024;
const SEVERITY_ORDER: Record<DiagnosticSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

function isFinTrackStorageKey(key: string): boolean {
  return (
    key === STORAGE_KEY ||
    key.startsWith('FINTRACK_') ||
    key.startsWith('APP_FINANCEIRO_')
  );
}

function formatAmount(value: number, privacyMode: boolean): string {
  return privacyMode ? 'valor oculto' : fmtBRL(value);
}

function getAllExpenses(state: AppState): ExpenseItem[] {
  return Object.values(state.despesasPorMes || {}).flat();
}

function hasAnyRegisteredData(state: AppState): boolean {
  return (
    state.bancos.length > 0 ||
    state.caixinhas.length > 0 ||
    state.cartoes.length > 0 ||
    (state.salario?.liquido || 0) > 0 ||
    getAllExpenses(state).length > 0
  );
}

/**
 * Alinha uma data YYYY-MM-DD à competência selecionada, preservando o dia atual
 * quando a competência corresponde ao mês corrente e aplicando clamp no fim do mês.
 */
export function resolveCompetenceDateKey(
  competencia: string,
  referenceDate: Date = new Date()
): string {
  const ref =
    referenceDate instanceof Date && Number.isFinite(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const match = COMPETENCIA_PATTERN.exec(String(competencia || '').trim());
  if (!match) {
    return getLocalDateKey(ref);
  }
  if (competencia === getLocalMonthKey(ref)) {
    return getLocalDateKey(ref);
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, ref.getDate()), lastDayOfMonth);
  return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Estima o uso do localStorage em bytes UTF-16 e classifica frente à cota padrão (~5 MB).
 */
export function estimateLocalStorageQuota(
  storage?: LocalStorageLike | null,
  quotaBytes: number = DEFAULT_QUOTA_BYTES
): LocalStorageQuotaEstimate {
  const safeQuota =
    Number.isFinite(quotaBytes) && quotaBytes > 0 ? quotaBytes : DEFAULT_QUOTA_BYTES;

  // Sem armazenamento acessível não há medida: isso não é "estável"
  if (!storage) {
    return {
      usedBytes: 0,
      fintrackBytes: 0,
      quotaBytes: safeQuota,
      usagePct: 0,
      level: 'critico',
      unavailable: true,
    };
  }

  let usedBytes = 0;
  let fintrackBytes = 0;

  try {
    const len = Number(storage.length) || 0;
    for (let i = 0; i < len; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      const value = storage.getItem(key) ?? '';
      const entryBytes = (key.length + value.length) * 2;
      usedBytes += entryBytes;
      if (isFinTrackStorageKey(key)) {
        fintrackBytes += entryBytes;
      }
    }
  } catch {
    return {
      usedBytes: 0,
      fintrackBytes: 0,
      quotaBytes: safeQuota,
      usagePct: 0,
      level: 'critico',
      unavailable: true,
    };
  }

  const rawPct = (usedBytes / safeQuota) * 100;
  const usagePct = Math.max(0, Math.min(100, Math.round(rawPct * 10) / 10));
  const level: StorageQuotaLevel =
    usagePct >= 85 ? 'critico' : usagePct >= 65 ? 'atencao' : 'ok';

  return {
    usedBytes,
    fintrackBytes,
    quotaBytes: safeQuota,
    usagePct,
    level,
    unavailable: false,
  };
}

/**
 * Executa auditoria determinística de consistência, risco e higiene operacional sobre o AppState.
 */
export function auditFinancialIntegrity(
  state: AppState,
  options: {
    referenceDate?: Date;
    vaultActive?: boolean;
    daysSinceBackup?: number | null;
    privacyMode?: boolean;
  } = {}
): FinancialIntegrityAudit {
  const referenceDate = options.referenceDate ?? new Date();
  const privacyMode = Boolean(options.privacyMode);
  const issues: DiagnosticIssue[] = [];
  const totalChecks = 8;

  const comp = state.competenciaAtual;
  const despesasMes = state.despesasPorMes?.[comp] || [];
  const hasRegisteredData = hasAnyRegisteredData(state);

  // 1. Saldos bancários negativos
  const negativeBanks: BankAccount[] = (state.bancos || []).filter((b) => (b.saldo || 0) < 0);
  if (negativeBanks.length > 0) {
    const negativeTotal = sumMoney(negativeBanks.map((b) => Math.abs(b.saldo || 0)));
    issues.push({
      id: 'negative-banks',
      severity: 'critical',
      title: `${negativeBanks.length} ${negativeBanks.length === 1 ? 'conta com saldo negativo' : 'contas com saldo negativo'}`,
      detail: `Soma descoberta de ${formatAmount(negativeTotal, privacyMode)} em ${negativeBanks
        .map((b) => b.nome)
        .join(', ')}.`,
      targetTab: 'bancos',
      ctaLabel: 'Revisar contas',
    });
  }

  // 2. Contas vencidas na competência ativa
  const overdueExpenses = despesasMes.filter(
    (d) => classifyExpenseDueStatus(d, comp, referenceDate) === 'vencida'
  );
  if (overdueExpenses.length > 0) {
    const overdueTotal = sumMoney(overdueExpenses.map((d) => d.valor || 0));
    issues.push({
      id: 'overdue-expenses',
      severity: 'critical',
      title: `${overdueExpenses.length} ${overdueExpenses.length === 1 ? 'conta vencida' : 'contas vencidas'} neste mês`,
      detail: `Total em aberto vencido de ${formatAmount(overdueTotal, privacyMode)}. Regularize ou marque o pagamento para evitar juros.`,
      targetTab: 'despesas',
      ctaLabel: 'Quitar em Despesas',
    });
  }

  // 3. Vínculos órfãos (cartão removido em despesas abertas ou conta removida em pagas)
  const cardIds = new Set((state.cartoes || []).map((c) => c.id));
  const bankIds = new Set((state.bancos || []).map((b) => b.id));
  const orphanExpensesCount = getAllExpenses(state).filter((d) => {
    if (!d.paga && d.cartaoId && !cardIds.has(d.cartaoId)) return true;
    return false;
  }).length + despesasMes.filter((d) => Boolean(d.paga && d.contaOrigemId && !bankIds.has(d.contaOrigemId))).length;

  if (orphanExpensesCount > 0) {
    issues.push({
      id: 'orphan-links',
      severity: 'warning',
      title: `${orphanExpensesCount} ${orphanExpensesCount === 1 ? 'lançamento com vínculo ausente' : 'lançamentos com vínculo ausente'}`,
      detail: 'Existem despesas apontando para um cartão ou conta bancária que foi removido.',
      targetTab: 'despesas',
      ctaLabel: 'Revisar lançamentos',
    });
  }

  // 4. Moldes recorrentes duplicados (mesma descrição normalizada + dia de vencimento)
  const seenTemplates = new Set<string>();
  let duplicateTemplates = 0;
  for (const tpl of state.despesasFixasMolde || []) {
    const key = `${tpl.descricao.trim().toLowerCase()}|${tpl.diaVencimento}`;
    if (seenTemplates.has(key)) {
      duplicateTemplates += 1;
    } else {
      seenTemplates.add(key);
    }
  }
  if (duplicateTemplates > 0) {
    issues.push({
      id: 'duplicate-templates',
      severity: 'warning',
      title: `${duplicateTemplates} ${duplicateTemplates === 1 ? 'molde recorrente duplicado' : 'moldes recorrentes duplicados'}`,
      detail: 'Contas fixas repetidas no mesmo dia geram lançamentos duplicados ao abrir novos meses.',
      targetTab: 'despesas',
      ctaLabel: 'Revisar molde fixo',
    });
  }

  // 5. Frescor do backup
  const days = options.daysSinceBackup;
  if (hasRegisteredData && (days === null || (typeof days === 'number' && days >= 14))) {
    issues.push({
      id: 'backup-stale',
      severity: 'warning',
      title: days === null ? 'Nenhum backup exportado ainda' : `Backup desatualizado há ${days} dias`,
      detail:
        days === null
          ? 'Como os dados ficam salvos apenas no navegador, recomenda-se exportar um backup JSON.'
          : 'Exporte um novo backup JSON para proteger os lançamentos recentes.',
      targetAction: 'openBackup',
      ctaLabel: 'Exportar backup',
    });
  }

  // 6. Cofre Zero-Knowledge inativo com dados registrados
  if (hasRegisteredData && options.vaultActive === false) {
    issues.push({
      id: 'vault-inactive',
      severity: 'info',
      title: 'Cofre criptográfico AES-256-GCM desativado',
      detail: 'Ative uma senha mestra para cifrar seus dados financeiros em repouso no dispositivo.',
      targetAction: 'openVault',
      ctaLabel: 'Configurar Cofre',
    });
  }

  // 7. Receitas extras pendentes na competência ativa
  const pendingExtras = (state.receitasPorMes?.[comp] || []).filter((r) => !r.recebida);
  if (pendingExtras.length > 0) {
    const pendingExtrasTotal = sumMoney(pendingExtras.map((r) => r.valor || 0));
    issues.push({
      id: 'pending-extra-income',
      severity: 'info',
      title: `${pendingExtras.length} ${pendingExtras.length === 1 ? 'receita extra pendente' : 'receitas extras pendentes'}`,
      detail: `Soma prevista de ${formatAmount(pendingExtrasTotal, privacyMode)} aguardando confirmação de recebimento.`,
      targetTab: 'despesas',
      ctaLabel: 'Revisar receitas',
    });
  }

  // 8. Dinheiro parado sem rendimento (> R$ 300)
  const idleMoneyTotal = sumMoney(
    (state.bancos || []).filter((b) => !b.rendeJuros && (b.saldo || 0) > 0).map((b) => b.saldo || 0)
  );
  if (idleMoneyTotal > 300) {
    issues.push({
      id: 'idle-money',
      severity: 'info',
      title: 'Saldo em conta sem rendimento automático',
      detail: `Há ${formatAmount(idleMoneyTotal, privacyMode)} parados com 0% do CDI configurado.`,
      targetTab: 'bancos',
      ctaLabel: 'Ajustar rendimento',
    });
  }

  issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const critical = issues.filter((i) => i.severity === 'critical').length;
  const warning = issues.filter((i) => i.severity === 'warning').length;
  const info = issues.filter((i) => i.severity === 'info').length;

  return {
    issues,
    summary: {
      critical,
      warning,
      info,
      checksPassed: Math.max(0, totalChecks - issues.length),
      totalChecks,
    },
  };
}
