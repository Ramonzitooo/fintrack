import {
  addMoney,
  BankAccount,
  buildPatrimonySnapshot,
  Caixinha,
  calculateOfficialPayrollTaxes,
  CreditCard,
  DebtItem,
  ExpenseItem,
  ExtraIncomeItem,
  LedgerEntry,
  LedgerEntryType,
  MAX_INSTALLMENTS,
  MAX_LEDGER_ITEMS,
  MAX_SAFE_MONEY,
  PatrimonySnapshot,
  PayrollItem,
  RecurringExpenseTemplate,
  subMoney,
} from './financeMath';

export type { PatrimonySnapshot };

export const STORAGE_KEY = 'APP_FINANCEIRO_V2_DATA';
export const LAST_BACKUP_AT_KEY = 'FINTRACK_LAST_BACKUP_AT';
export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_COLLECTION_ITEMS = 2000;
export const MAX_STRING_LEN = 300;
const MAX_MONTH_BUCKETS = 240;

export interface BackupEnvelopeV41 {
  appName: 'FinTrack';
  schemaVersion: '4.1';
  exportedAt: string;
  integritySha256: string;
  data: AppState;
}

export interface HistoricalPayroll {
  id: string;
  competencia: string;
  mesLabel: string;
  proventos: { id?: string; nome: string; valor: number }[];
  descontos: { id?: string; nome: string; valor: number }[];
  bruto: number;
  descontosTotal: number;
  liquido: number;
}

export interface EnvelopeConfig {
  total: number;
  cadencia: 'semanal' | 'quinzenal' | 'mensal' | 'fds';
}

export interface AppState {
  salario: {
    proventos: PayrollItem[];
    descontos: PayrollItem[];
    bruto: number;
    descontosTotal: number;
    liquido: number;
  };
  historicoContracheques: HistoricalPayroll[];
  bancos: BankAccount[];
  caixinhas: Caixinha[];
  cartoes: CreditCard[];
  dividas: DebtItem[];
  competenciaAtual: string;
  despesasFixasMolde: RecurringExpenseTemplate[];
  despesasPorMes: Record<string, ExpenseItem[]>;
  receitasPorMes: Record<string, ExtraIncomeItem[]>;
  movimentacoes: LedgerEntry[];
  salariosRecebidosMeses: string[];
  historicoPatrimonio: PatrimonySnapshot[];
  configPagamento: {
    tipo: 'quintoDiaUtil' | 'diaFixo' | 'dataExata';
    diaFixo: number;
    dataExata: string | null;
  };
  /** Limites mensais por categoria de despesa. */
  envelopes: Partial<Record<ExpenseItem['categoria'], EnvelopeConfig>>;
  configuracoes: {
    taxaCdiAnual: number;
    swrAnualPct: number;
    jurosReaisAnualPct: number;
    jornadaHorasMensais: number;
  };
}

export function getLocalMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEFAULT_STATE: AppState = {
  salario: {
    proventos: [],
    descontos: [],
    bruto: 0,
    descontosTotal: 0,
    liquido: 0,
  },
  historicoContracheques: [],
  bancos: [],
  caixinhas: [],
  cartoes: [],
  dividas: [],
  competenciaAtual: getLocalMonthKey(),
  despesasFixasMolde: [],
  despesasPorMes: {},
  receitasPorMes: {},
  movimentacoes: [],
  salariosRecebidosMeses: [],
  historicoPatrimonio: [],
  configPagamento: {
    tipo: 'quintoDiaUtil',
    diaFixo: 5,
    dataExata: null,
  },
  envelopes: {
    'Alimentação': { total: 0, cadencia: 'semanal' },
    Lazer: { total: 0, cadencia: 'fds' },
    Transporte: { total: 0, cadencia: 'semanal' },
  },
  configuracoes: {
    taxaCdiAnual: 10.75,
    swrAnualPct: 4.0,
    jurosReaisAnualPct: 5.0,
    jornadaHorasMensais: 220,
  },
};

export function safeJsonParse(jsonString: string): any {
  return JSON.parse(jsonString, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

/**
 * Sanitiza célula individual de CSV contra Injeção de Fórmulas (CWE-1236),
 * removendo caracteres de controle C0/C1 e Bidi overrides (bloqueando bypass
 * como "\x01=CMD|' /C calc'!A0") e quebras de linha antes de testar prefixos,
 * além de escapar aspas duplas internas conforme RFC 4180.
 */
export function sanitizeCsvCell(val: unknown): string {
  let str = String(val ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069\u061C]+/g, '')
    .replace(/\r?\n|\r/g, ' ')
    .trim();
  if (/^[=+\-@\t\r|]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export type LoadAppStateStatus = 'ok' | 'empty' | 'vault_locked' | 'corrupt';

export interface LoadAppStateResult {
  state: AppState;
  status: LoadAppStateStatus;
  error?: string;
}

export function isVaultPayload(obj: unknown): boolean {
  return Boolean(obj && typeof obj === 'object' && (obj as Record<string, unknown>).__vault === true);
}

export function safeGetStorageItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetStorageItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadAppStateDetailed(): LoadAppStateResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return {
      state: structuredClone(DEFAULT_STATE),
      status: 'corrupt',
      error: e instanceof Error ? e.message : 'Erro ao acessar armazenamento local.',
    };
  }

  if (!raw) {
    return { state: structuredClone(DEFAULT_STATE), status: 'empty' };
  }

  let parsed: unknown;
  try {
    parsed = safeJsonParse(raw);
  } catch (e) {
    try {
      localStorage.setItem(`${STORAGE_KEY}_corrupt_backup`, raw);
    } catch {
      // Ignora falha ao gravar backup de diagnóstico (ex: QuotaExceededError)
    }
    return {
      state: structuredClone(DEFAULT_STATE),
      status: 'corrupt',
      error: e instanceof Error ? e.message : 'Dados corrompidos no armazenamento local.',
    };
  }

  if (isVaultPayload(parsed)) {
    return {
      state: structuredClone(DEFAULT_STATE),
      status: 'vault_locked',
      error: 'Cofre criptografado v3.4 detectado no armazenamento local.',
    };
  }

  return {
    state: normalizeState(parsed),
    status: 'ok',
  };
}

export function loadAppState(): AppState {
  return loadAppStateDetailed().state;
}

export function saveAppState(state: AppState): { ok: boolean; error?: string } {
  const currentRaw = safeGetStorageItem(STORAGE_KEY);
  if (currentRaw) {
    try {
      const currentParsed = safeJsonParse(currentRaw);
      if (isVaultPayload(currentParsed)) {
        return { ok: false, error: 'Cofre legado protegido' };
      }
    } catch {
      // Conteúdo atual não é JSON válido; permite sobrescrever com estado novo válido
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao salvar estado no localStorage.';
    return { ok: false, error: message };
  }
}

// eslint-disable-next-line no-control-regex
const UNSAFE_TEXT_CHARS_RE = /[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069\u061C]+/g;

export function safeStr(val: unknown, fallback = '', maxLen = MAX_STRING_LEN): string {
  if (val === null || val === undefined || typeof val === 'object' || typeof val === 'symbol') {
    return fallback;
  }
  const limit = Math.max(0, Math.trunc(maxLen));
  const cleaned = String(val)
    .replace(UNSAFE_TEXT_CHARS_RE, '')
    .trim()
    .slice(0, limit)
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

function isIsoCalendarDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
  if (!match) return false;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return (
    date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
  );
}

function finiteNum(
  val: unknown,
  fallback: number,
  min = -MAX_SAFE_MONEY,
  max = MAX_SAFE_MONEY
): number {
  if (
    typeof val === 'boolean' ||
    typeof val === 'object' ||
    typeof val === 'symbol' ||
    val === null ||
    val === undefined ||
    val === ''
  ) {
    return Math.min(max, Math.max(min, fallback));
  }
  const n = Number(val);
  if (!Number.isFinite(n)) {
    return Math.min(max, Math.max(min, fallback));
  }
  return Math.min(max, Math.max(min, n));
}

const VALID_BANK_TYPES: ReadonlySet<BankAccount['tipo']> = new Set([
  'Conta Digital',
  'Conta Corrente',
  'Investimento',
  'Dinheiro Físico',
]);

const VALID_CAIXINHA_TYPES: ReadonlySet<Caixinha['tipo']> = new Set([
  'emergencia',
  'viagem',
  'aposentadoria',
  'outros',
]);

const VALID_CARD_BENEFITS: ReadonlySet<CreditCard['beneficio']> = new Set([
  'Cashback',
  'Milhas',
  'SemAnuidade',
]);

const VALID_EXPENSE_CATEGORIES: ReadonlySet<string> = new Set([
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
]);

const VALID_ENVELOPE_CADENCIAS: ReadonlySet<EnvelopeConfig['cadencia']> = new Set([
  'semanal',
  'quinzenal',
  'mensal',
  'fds',
]);

const VALID_LEDGER_TYPES: ReadonlySet<LedgerEntryType> = new Set([
  'despesa_paga',
  'estorno',
  'pix',
  'aporte_caixinha',
  'resgate_caixinha',
  'salario',
  'receita_extra',
]);

const VALID_LEDGER_DIRECTIONS: ReadonlySet<LedgerEntry['direcao']> = new Set([
  'entrada',
  'saida',
  'neutro',
]);

function extractSourcePayload(raw: any): any {
  if (
    (raw.schemaVersion === '4.1' || raw.appName === 'FinTrack') &&
    raw.data &&
    typeof raw.data === 'object' &&
    !Array.isArray(raw.data)
  ) {
    return raw.data;
  }
  if (raw.schemaVersion !== '3.4') return raw;
  return {
    bancos: raw.contasBancarias,
    caixinhas: raw.caixinhasEReservas,
    cartoes: raw.cartoesCredito,
    dividas: raw.dividas ?? raw.dividasAtivas,
    salario: raw.salarioEContracheque?.salarioAtual,
    historicoContracheques: raw.salarioEContracheque?.historicoContracheques,
    despesasFixasMolde: raw.despesasFixasRecorrentes,
    despesasPorMes: raw.despesasPorCompetencia,
    envelopes: raw.envelopesOrcamentarios,
    competenciaAtual: raw.configuracoes?.competenciaAtual,
    configPagamento: raw.configuracoes?.configPagamento,
    configuracoes: raw.configuracoes,
  };
}

function parseBanks(rawBancos: unknown, fallback: BankAccount[]): BankAccount[] {
  if (!Array.isArray(rawBancos)) return fallback;
  const limited = rawBancos.slice(0, MAX_COLLECTION_ITEMS);
  const result: BankAccount[] = [];
  for (let i = 0; i < limited.length; i++) {
    const b = limited[i];
    if (!b || typeof b !== 'object') continue;
    const rendeJuros = Boolean(b.rendeJuros);
    const tipo = VALID_BANK_TYPES.has(b.tipo) ? b.tipo : 'Conta Digital';
    result.push({
      id: safeStr(b.id, `b_${i + 1}`),
      nome: safeStr(b.nome, 'Conta'),
      tipo,
      saldo: finiteNum(b.saldo, 0),
      rendeJuros,
      pctCDI: finiteNum(b.pctCDI, rendeJuros ? 100 : 0, 0),
    });
  }
  return result;
}

function parseCaixinhas(rawCaixinhas: unknown, fallback: Caixinha[]): Caixinha[] {
  if (!Array.isArray(rawCaixinhas)) return fallback;
  const limited = rawCaixinhas.slice(0, MAX_COLLECTION_ITEMS);
  const result: Caixinha[] = [];
  for (let i = 0; i < limited.length; i++) {
    const c = limited[i];
    if (!c || typeof c !== 'object') continue;
    const tipo = VALID_CAIXINHA_TYPES.has(c.tipo) ? c.tipo : 'outros';
    result.push({
      id: safeStr(c.id, `cx_${i + 1}`),
      nome: safeStr(c.nome, 'Caixinha'),
      saldo: finiteNum(c.saldo, 0, 0),
      aporteMensal: finiteNum(c.aporteMensal, 0, 0),
      meta: finiteNum(c.meta, 0, 0),
      tipo,
      instituicao: safeStr(c.instituicao, 'Banco'),
      pctCDI: finiteNum(c.pctCDI, 100, 0),
    });
  }
  return result;
}

function parseCartoes(rawCartoes: unknown, fallback: CreditCard[]): CreditCard[] {
  if (!Array.isArray(rawCartoes)) return fallback;
  const limited = rawCartoes.slice(0, MAX_COLLECTION_ITEMS);
  const result: CreditCard[] = [];
  for (let i = 0; i < limited.length; i++) {
    const c = limited[i];
    if (!c || typeof c !== 'object') continue;
    const beneficio = VALID_CARD_BENEFITS.has(c.beneficio) ? c.beneficio : 'SemAnuidade';
    result.push({
      id: safeStr(c.id, `c_${i + 1}`),
      nome: safeStr(c.nome, 'Cartão'),
      diaCorte: Math.trunc(finiteNum(c.diaCorte, 10, 1, 31)),
      diaVencimento: Math.trunc(finiteNum(c.diaVencimento, 17, 1, 31)),
      beneficio,
      limiteTotal: finiteNum(c.limiteTotal, 5000, 0),
      faturaAtual: finiteNum(c.faturaAtual, 0, 0),
    });
  }
  return result;
}

function parseDividas(rawDividas: unknown, fallback: DebtItem[]): DebtItem[] {
  if (!Array.isArray(rawDividas)) return fallback;
  const limited = rawDividas.slice(0, MAX_COLLECTION_ITEMS);
  const result: DebtItem[] = [];
  for (let i = 0; i < limited.length; i++) {
    const d = limited[i];
    if (!d || typeof d !== 'object') continue;
    result.push({
      id: safeStr(d.id, `div_${i + 1}`),
      nome: safeStr(d.nome, 'Dívida'),
      saldoDevedor: finiteNum(d.saldoDevedor, 0, 0),
      taxaJurosMensal: finiteNum(d.taxaJurosMensal, 0, 0),
      parcelaMinima: finiteNum(d.parcelaMinima, 0, 0),
    });
  }
  return result;
}

function parsePayrollItems(rawItems: unknown, prefix: string, defaultLabel: string, fallback: PayrollItem[]): PayrollItem[] {
  if (!Array.isArray(rawItems)) return fallback;
  const limited = rawItems.slice(0, MAX_COLLECTION_ITEMS);
  const result: PayrollItem[] = [];
  for (let idx = 0; idx < limited.length; idx++) {
    const item = limited[idx];
    if (!item || typeof item !== 'object') continue;
    result.push({
      id: safeStr(item.id, `${prefix}_${idx + 1}`),
      nome: safeStr(item.nome, '') || safeStr(item.descricao, defaultLabel),
      valor: finiteNum(item.valor, 0, 0),
    });
  }
  return result;
}

function parseSalario(rawSalario: any, fallback: AppState['salario']): AppState['salario'] {
  if (!rawSalario || typeof rawSalario !== 'object') return fallback;
  const proventos = parsePayrollItems(rawSalario.proventos, 'p', 'Provento', fallback.proventos);
  const descontos = parsePayrollItems(rawSalario.descontos, 'd', 'Desconto', fallback.descontos);
  const bruto =
    Math.round(
      finiteNum(
        proventos.reduce((s, p) => s + p.valor, 0),
        0,
        0
      ) * 100
    ) / 100;
  const descontosTotal =
    Math.round(
      finiteNum(
        descontos.reduce((s, d) => s + d.valor, 0),
        0,
        0
      ) * 100
    ) / 100;
  return {
    proventos,
    descontos,
    bruto,
    descontosTotal,
    liquido: finiteNum(Math.max(0, Math.round((bruto - descontosTotal) * 100) / 100), 0, 0),
  };
}

function parseHistoricoContracheques(rawHist: unknown, fallback: HistoricalPayroll[]): HistoricalPayroll[] {
  if (!Array.isArray(rawHist)) return fallback;
  const limited = rawHist.slice(0, MAX_COLLECTION_ITEMS);
  const result: HistoricalPayroll[] = [];
  for (let i = 0; i < limited.length; i++) {
    const h = limited[i];
    if (!h || typeof h !== 'object') continue;
    const proventos = parsePayrollItems(h.proventos, 'hp', 'Provento', []);
    const descontos = parsePayrollItems(h.descontos, 'hd', 'Desconto', []);
    const brutoFallback = finiteNum(
      proventos.reduce((s, p) => s + p.valor, 0),
      0,
      0
    );
    const descontosFallback = finiteNum(
      descontos.reduce((s, d) => s + d.valor, 0),
      0,
      0
    );
    const bruto = finiteNum(h.bruto, brutoFallback, 0);
    const descontosTotal = finiteNum(h.descontosTotal, descontosFallback, 0);
    const liquido = finiteNum(h.liquido, Math.max(0, bruto - descontosTotal), 0);
    result.push({
      id: safeStr(h.id, `hist_${i + 1}`),
      competencia: typeof h.competencia === 'string' && /^\d{4}-\d{2}$/.test(h.competencia)
        ? h.competencia
        : getLocalMonthKey(),
      mesLabel: safeStr(h.mesLabel, ''),
      proventos,
      descontos,
      bruto,
      descontosTotal,
      liquido,
    });
  }
  return result;
}

function parseDespesasMolde(
  rawMolde: unknown,
  fallback: RecurringExpenseTemplate[]
): RecurringExpenseTemplate[] {
  if (!Array.isArray(rawMolde)) return fallback;
  const limited = rawMolde.slice(0, MAX_COLLECTION_ITEMS);
  const result: RecurringExpenseTemplate[] = [];
  for (let i = 0; i < limited.length; i++) {
    const m = limited[i];
    if (!m || typeof m !== 'object') continue;
    const categoria = VALID_EXPENSE_CATEGORIES.has(m.categoria) ? m.categoria : 'Moradia';
    result.push({
      id: safeStr(m.id, `m_${i + 1}`),
      descricao: safeStr(m.descricao, 'Despesa Fixa'),
      valorPadrao: finiteNum(m.valorPadrao, 0, 0),
      diaVencimento: Math.trunc(finiteNum(m.diaVencimento, 10, 1, 31)),
      categoria,
      ativa: m.ativa !== false,
    });
  }
  return result;
}

function parseSingleExpenseItem(
  d: any,
  compKey: string,
  idx: number,
  cardIds: ReadonlySet<string>
): ExpenseItem {
  const categoria = VALID_EXPENSE_CATEGORIES.has(d.categoria) ? d.categoria : 'Outros';
  const natureza = d.natureza === 'essencial' || d.natureza === 'estilo_vida' ? d.natureza : undefined;
  const parcelaAtual =
    d.parcelaAtual !== undefined && d.parcelaAtual !== null
      ? Math.trunc(finiteNum(d.parcelaAtual, 1, 1, MAX_INSTALLMENTS))
      : undefined;
  const totalParcelas =
    d.totalParcelas !== undefined && d.totalParcelas !== null
      ? Math.trunc(finiteNum(d.totalParcelas, 1, 1, MAX_INSTALLMENTS))
      : undefined;
  const grupoParcelamentoId = safeStr(d.grupoParcelamentoId, '') || undefined;
  const cartaoId = safeStr(d.cartaoId, '');
  const linkedCartaoId = cardIds.has(cartaoId) ? cartaoId : undefined;
  const dataCompra = linkedCartaoId && isIsoCalendarDate(d.dataCompra) ? d.dataCompra : undefined;
  return {
    id: safeStr(d.id, `d_${compKey.replace('-', '')}_${idx + 1}`),
    moldeId: safeStr(d.moldeId, '') || null,
    descricao: safeStr(d.descricao, 'Despesa'),
    valor: finiteNum(d.valor, 0, 0),
    diaVencimento: Math.trunc(finiteNum(d.diaVencimento, 10, 1, 31)),
    paga: Boolean(d.paga),
    categoria,
    natureza,
    dataPagamento: safeStr(d.dataPagamento, '') || null,
    contaOrigem: safeStr(d.contaOrigem, '') || null,
    contaOrigemId: safeStr(d.contaOrigemId, '') || null,
    formaPagamento: safeStr(d.formaPagamento, '') || undefined,
    ...(parcelaAtual !== undefined ? { parcelaAtual } : {}),
    ...(totalParcelas !== undefined ? { totalParcelas } : {}),
    ...(grupoParcelamentoId !== undefined ? { grupoParcelamentoId } : {}),
    ...(linkedCartaoId ? { cartaoId: linkedCartaoId } : {}),
    ...(dataCompra ? { dataCompra } : {}),
  };
}

function parseDespesasPorMes(
  rawMeses: any,
  fallback: Record<string, ExpenseItem[]>,
  cardIds: ReadonlySet<string>
): Record<string, ExpenseItem[]> {
  if (!rawMeses || typeof rawMeses !== 'object' || Array.isArray(rawMeses)) return fallback;
  const cleanMes: Record<string, ExpenseItem[]> = {};
  for (const [k, list] of Object.entries(rawMeses).slice(0, MAX_MONTH_BUCKETS)) {
    if (/^\d{4}-\d{2}$/.test(k) && Array.isArray(list)) {
      const limited = list.slice(0, MAX_COLLECTION_ITEMS);
      const items: ExpenseItem[] = [];
      for (let idx = 0; idx < limited.length; idx++) {
        const d = limited[idx];
        if (!d || typeof d !== 'object') continue;
        items.push(parseSingleExpenseItem(d, k, idx, cardIds));
      }
      cleanMes[k] = items;
    }
  }
  return Object.keys(cleanMes).length > 0 ? cleanMes : fallback;
}

function parseReceitasPorMes(
  rawMeses: any,
  fallback: Record<string, ExtraIncomeItem[]>,
  bankIds?: ReadonlySet<string>
): Record<string, ExtraIncomeItem[]> {
  if (!rawMeses || typeof rawMeses !== 'object' || Array.isArray(rawMeses)) return fallback;
  const cleanMes: Record<string, ExtraIncomeItem[]> = {};
  for (const [k, list] of Object.entries(rawMeses).slice(0, MAX_MONTH_BUCKETS)) {
    if (/^\d{4}-\d{2}$/.test(k) && Array.isArray(list)) {
      const limited = list.slice(0, MAX_COLLECTION_ITEMS);
      const items: ExtraIncomeItem[] = [];
      for (let idx = 0; idx < limited.length; idx++) {
        const r = limited[idx];
        if (!r || typeof r !== 'object') continue;
        items.push({
          id: safeStr(r.id, `rec_${k.replace('-', '')}_${idx + 1}`),
          descricao: safeStr(r.descricao, 'Receita Extra'),
          valor: finiteNum(r.valor, 0, 0),
          categoria: safeStr(r.categoria, 'Outros'),
          data: typeof r.data === 'string' ? safeStr(r.data, `${k}-01`) : `${k}-01`,
          recebida: Boolean(r.recebida),
          contaDestinoId: (() => {
            const candidate = safeStr(r.contaDestinoId, '') || null;
            if (!candidate) return null;
            return bankIds && !bankIds.has(candidate) ? null : candidate;
          })(),
        });
      }
      cleanMes[k] = items;
    }
  }
  return Object.keys(cleanMes).length > 0 ? cleanMes : fallback;
}

function parseConfigPagamento(
  rawCfg: any,
  fallback: AppState['configPagamento']
): AppState['configPagamento'] {
  if (!rawCfg || typeof rawCfg !== 'object') return fallback;
  const tipoValido: AppState['configPagamento']['tipo'] = ['quintoDiaUtil', 'diaFixo', 'dataExata'].includes(rawCfg.tipo)
    ? rawCfg.tipo
    : 'quintoDiaUtil';
  return {
    tipo: tipoValido,
    diaFixo: Math.trunc(finiteNum(rawCfg.diaFixo, 5, 1, 31)),
    dataExata: safeStr(rawCfg.dataExata, '') || null,
  };
}

function parseSingleEnvelope(rawEnv: any, fallback: EnvelopeConfig): EnvelopeConfig {
  if (!rawEnv || typeof rawEnv !== 'object') return fallback;
  const cadencia = VALID_ENVELOPE_CADENCIAS.has(rawEnv.cadencia) ? rawEnv.cadencia : fallback.cadencia;
  return {
    total: finiteNum(rawEnv.total, fallback.total, 0),
    cadencia,
  };
}

// Nomes dos três envelopes fixos das versões antigas, convertidos em categorias na leitura.
// Map em vez de objeto para que chaves como "constructor" ou "__proto__" nunca sejam aceitas.
const LEGACY_ENVELOPE_KEYS: ReadonlyMap<string, ExpenseItem['categoria']> = new Map([
  ['supermercado', 'Alimentação'],
  ['lazer', 'Lazer'],
  ['combustivel', 'Transporte'],
]);

function parseEnvelopes(
  rawEnvelopes: unknown,
  fallback: AppState['envelopes']
): AppState['envelopes'] {
  if (!rawEnvelopes || typeof rawEnvelopes !== 'object' || Array.isArray(rawEnvelopes)) {
    return fallback;
  }
  const clean: AppState['envelopes'] = {};
  for (const [rawKey, rawEnv] of Object.entries(rawEnvelopes).slice(0, MAX_COLLECTION_ITEMS)) {
    const categoria = VALID_EXPENSE_CATEGORIES.has(rawKey)
      ? (rawKey as ExpenseItem['categoria'])
      : LEGACY_ENVELOPE_KEYS.get(rawKey);
    if (!categoria || !rawEnv || typeof rawEnv !== 'object') continue;
    clean[categoria] = parseSingleEnvelope(rawEnv, fallback[categoria] ?? { total: 0, cadencia: 'mensal' });
  }
  return Object.keys(clean).length > 0 ? clean : fallback;
}

function parseConfiguracoes(
  rawConfig: any,
  fallback: AppState['configuracoes']
): AppState['configuracoes'] {
  if (!rawConfig || typeof rawConfig !== 'object') return fallback;
  return {
    taxaCdiAnual: finiteNum(rawConfig.taxaCdiAnual, 10.75, 0),
    swrAnualPct: finiteNum(rawConfig.swrAnualPct, 4.0, 0),
    jurosReaisAnualPct: finiteNum(rawConfig.jurosReaisAnualPct, 5.0, 0),
    jornadaHorasMensais: Math.round(finiteNum(rawConfig.jornadaHorasMensais, 220, 40, 360)),
  };
}

function parseMovimentacoes(rawMovs: unknown, fallback: LedgerEntry[]): LedgerEntry[] {
  if (!Array.isArray(rawMovs)) return fallback;
  const limited = rawMovs.slice(0, MAX_LEDGER_ITEMS);
  const result: LedgerEntry[] = [];
  for (let i = 0; i < limited.length; i++) {
    const m = limited[i];
    if (!m || typeof m !== 'object') continue;
    if (!VALID_LEDGER_TYPES.has(m.tipo) || !VALID_LEDGER_DIRECTIONS.has(m.direcao)) {
      continue;
    }
    const contaNome = safeStr(m.contaNome, '') || undefined;
    const competencia =
      typeof m.competencia === 'string' && /^\d{4}-\d{2}$/.test(m.competencia)
        ? m.competencia
        : getLocalMonthKey();
    result.push({
      id: safeStr(m.id, `mov_${i + 1}`),
      timestamp: safeStr(m.timestamp, ''),
      competencia,
      tipo: m.tipo,
      descricao: safeStr(m.descricao, 'Movimentação'),
      valor: finiteNum(m.valor, 0, 0, MAX_SAFE_MONEY),
      direcao: m.direcao,
      ...(contaNome !== undefined ? { contaNome } : {}),
    });
  }
  return result;
}

function parseSalariosRecebidosMeses(rawMeses: unknown, fallback: string[]): string[] {
  if (!Array.isArray(rawMeses)) return fallback;
  const seen = new Set<string>();
  for (let i = 0; i < rawMeses.length; i++) {
    const item = rawMeses[i];
    if (typeof item === 'string' && /^\d{4}-\d{2}$/.test(item)) {
      seen.add(item);
      if (seen.size >= MAX_MONTH_BUCKETS) break;
    }
  }
  return Array.from(seen);
}

function parseHistoricoPatrimonio(
  rawHistory: unknown,
  fallback: PatrimonySnapshot[]
): PatrimonySnapshot[] {
  if (!Array.isArray(rawHistory)) return fallback;
  const byMonth = new Map<string, PatrimonySnapshot>();
  const slice = rawHistory.slice(-MAX_COLLECTION_ITEMS);
  for (let i = 0; i < slice.length; i++) {
    const item = slice[i];
    if (!item || typeof item !== 'object') continue;
    const comp = typeof item.competencia === 'string' ? item.competencia.trim() : '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(comp)) continue;

    const totalBancos = finiteNum(item.totalBancos, 0, -MAX_SAFE_MONEY, MAX_SAFE_MONEY);
    const totalCaixinhas = finiteNum(item.totalCaixinhas, 0, 0, MAX_SAFE_MONEY);
    const totalDividas = finiteNum(item.totalDividas, 0, 0, MAX_SAFE_MONEY);
    const contasPendentes = finiteNum(item.contasPendentes, 0, 0, MAX_SAFE_MONEY);
    const computedNet = subMoney(
      subMoney(addMoney(totalBancos, totalCaixinhas), contasPendentes),
      totalDividas
    );
    const patrimonioLiquido = finiteNum(
      item.patrimonioLiquido,
      computedNet,
      -MAX_SAFE_MONEY,
      MAX_SAFE_MONEY
    );

    byMonth.set(comp, {
      competencia: comp,
      totalBancos,
      totalCaixinhas,
      totalDividas,
      contasPendentes,
      patrimonioLiquido,
      updatedAt: safeStr(item.updatedAt, ''),
    });
  }
  return Array.from(byMonth.values())
    .sort((a, b) => a.competencia.localeCompare(b.competencia))
    .slice(-MAX_MONTH_BUCKETS);
}

export function normalizeState(raw: any): AppState {
  const base = structuredClone(DEFAULT_STATE);
  base.competenciaAtual = getLocalMonthKey();
  if (!raw || typeof raw !== 'object') return base;

  const src = extractSourcePayload(raw);

  base.bancos = parseBanks(src.bancos, base.bancos);
  base.caixinhas = parseCaixinhas(src.caixinhas, base.caixinhas);
  base.cartoes = parseCartoes(src.cartoes, base.cartoes);
  base.dividas = parseDividas(src.dividas, base.dividas);
  base.salario = parseSalario(src.salario, base.salario);
  base.historicoContracheques = parseHistoricoContracheques(
    src.historicoContracheques,
    base.historicoContracheques
  );

  if (typeof src.competenciaAtual === 'string' && /^\d{4}-\d{2}$/.test(src.competenciaAtual)) {
    base.competenciaAtual = src.competenciaAtual;
  }

  base.despesasFixasMolde = parseDespesasMolde(src.despesasFixasMolde, base.despesasFixasMolde);
  base.despesasPorMes = parseDespesasPorMes(
    src.despesasPorMes,
    base.despesasPorMes,
    new Set(base.cartoes.map((c) => c.id))
  );
  base.receitasPorMes = parseReceitasPorMes(
    src.receitasPorMes,
    base.receitasPorMes,
    new Set(base.bancos.map((b) => b.id))
  );
  base.movimentacoes = parseMovimentacoes(src.movimentacoes, base.movimentacoes);
  base.salariosRecebidosMeses = parseSalariosRecebidosMeses(
    src.salariosRecebidosMeses,
    base.salariosRecebidosMeses
  );
  base.historicoPatrimonio = parseHistoricoPatrimonio(
    src.historicoPatrimonio,
    base.historicoPatrimonio
  );
  base.configPagamento = parseConfigPagamento(src.configPagamento, base.configPagamento);

  base.envelopes = parseEnvelopes(src.envelopes, base.envelopes);

  base.configuracoes = parseConfiguracoes(src.configuracoes, base.configuracoes);

  return base;
}

const RECOGNIZED_IMPORT_KEYS = [
  'bancos',
  'caixinhas',
  'cartoes',
  'despesasPorMes',
  'receitasPorMes',
  'movimentacoes',
  'salariosRecebidosMeses',
  'historicoPatrimonio',
  'salario',
  'despesasFixasMolde',
  'dividas',
] as const;

const BACKUP_SHA256_MISMATCH_ERROR =
  'Não foi possível restaurar o backup. A assinatura de integridade SHA-256 não confere (arquivo corrompido ou adulterado). Exporte um novo arquivo íntegro ou selecione outro backup.';

let memoryLastBackupAt: string | null = null;

/** Acesso ao localStorage que não lança quando o navegador bloqueia o armazenamento. */
export function getFunctionalLocalStorage(): Storage | null {
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
      return ls;
    }
    return null;
  } catch {
    return null;
  }
}

export function recordBackupTimestamp(nowIso?: string): void {
  const ts =
    typeof nowIso === 'string' && nowIso.trim().length > 0 && Number.isFinite(Date.parse(nowIso))
      ? nowIso.trim()
      : new Date().toISOString();
  memoryLastBackupAt = ts;
  const ls = getFunctionalLocalStorage();
  if (ls) {
    try {
      ls.setItem(LAST_BACKUP_AT_KEY, ts);
    } catch {
      // Mantém carimbo em memória quando localStorage estiver indisponível ou sem cota
    }
  }
}

export function getDaysSinceLastBackup(now: Date = new Date()): number | null {
  const ls = getFunctionalLocalStorage();
  let raw: string | null = null;
  if (ls) {
    try {
      raw = ls.getItem(LAST_BACKUP_AT_KEY);
    } catch {
      raw = memoryLastBackupAt;
    }
  } else {
    raw = memoryLastBackupAt;
  }

  if (!raw || !raw.trim()) return null;
  const lastMs = Date.parse(raw);
  if (!Number.isFinite(lastMs)) return null;

  const refMs =
    now instanceof Date && Number.isFinite(now.getTime()) ? now.getTime() : Date.now();
  const diffMs = refMs - lastMs;
  if (diffMs <= 0) return 0;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export async function computeSha256Hex(text: string): Promise<string> {
  const webCrypto = globalThis.crypto;
  if (!webCrypto || !webCrypto.subtle || typeof webCrypto.subtle.digest !== 'function') {
    throw new Error('W3C WebCrypto API indisponível para verificação SHA-256.');
  }
  const encoded = new TextEncoder().encode(String(text ?? ''));
  const safeBytes = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  safeBytes.set(encoded);
  const digest = await webCrypto.subtle.digest('SHA-256', safeBytes);
  const hashBytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function constantTimeSha256Equal(computedHex: string, candidateHex: string): boolean {
  const expectedLen = computedHex.length;
  let diff = candidateHex.length ^ expectedLen;
  for (let i = 0; i < expectedLen; i++) {
    const ca = computedHex.charCodeAt(i);
    const cb = i < candidateHex.length ? candidateHex.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export async function createBackupEnvelopeV41(
  state: AppState,
  exportedAt?: string
): Promise<BackupEnvelopeV41> {
  const cleanData = safeJsonParse(JSON.stringify(state)) as AppState;
  const serializedState = JSON.stringify(cleanData);
  const integritySha256 = await computeSha256Hex(serializedState);
  const timestamp =
    typeof exportedAt === 'string' && exportedAt.trim().length > 0
      ? exportedAt.trim()
      : new Date().toISOString();

  return {
    appName: 'FinTrack',
    schemaVersion: '4.1',
    exportedAt: timestamp,
    integritySha256,
    data: cleanData,
  };
}

function parseImportRawJson(
  rawText: string
): { ok: true; parsed: Record<string, any> } | { ok: false; error: string } {
  if (typeof rawText !== 'string') {
    return { ok: false, error: 'Arquivo vazio ou formato inválido.' };
  }

  if (rawText.length > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: `O arquivo excede o limite máximo de ${Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024))} MB.`,
    };
  }

  if (
    rawText.length > MAX_BACKUP_FILE_BYTES / 4 &&
    typeof TextEncoder !== 'undefined' &&
    new TextEncoder().encode(rawText).byteLength > MAX_BACKUP_FILE_BYTES
  ) {
    return {
      ok: false,
      error: `O arquivo excede o limite máximo de ${Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024))} MB.`,
    };
  }

  if (!rawText.trim()) {
    return { ok: false, error: 'Arquivo vazio ou formato inválido.' };
  }

  let parsed: unknown;
  try {
    parsed = safeJsonParse(rawText);
  } catch {
    return { ok: false, error: 'JSON inválido ou corrompido.' };
  }

  if (isVaultPayload(parsed)) {
    return {
      ok: false,
      error:
        'Backups .vault cifrados devem ser abertos na versão clássica v3.4 para exportação em JSON antes de importar.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estrutura inválida: esperado um objeto JSON na raiz.' };
  }

  return { ok: true, parsed: parsed as Record<string, any> };
}

export function validateImportJson(
  rawText: string
): { ok: true; state: AppState } | { ok: false; error: string } {
  const baseCheck = parseImportRawJson(rawText);
  if (!baseCheck.ok) return baseCheck;

  const src = extractSourcePayload(baseCheck.parsed);
  const hasRecognizedKey = RECOGNIZED_IMPORT_KEYS.some(
    (k) => src && typeof src === 'object' && k in src && src[k] !== undefined
  );

  if (!hasRecognizedKey) {
    return {
      ok: false,
      error: 'O arquivo não contém nenhuma estrutura reconhecida do FinTrack.',
    };
  }

  return { ok: true, state: normalizeState(baseCheck.parsed) };
}

export async function verifyAndImportBackupJson(
  rawText: string
): Promise<{ ok: true; state: AppState; verifiedHash: boolean } | { ok: false; error: string }> {
  const baseCheck = parseImportRawJson(rawText);
  if (!baseCheck.ok) return baseCheck;

  const { parsed } = baseCheck;
  let verifiedHash = false;

  const hasIntegrityField =
    Object.prototype.hasOwnProperty.call(parsed, 'integritySha256') &&
    parsed.integritySha256 !== undefined;

  if (hasIntegrityField || parsed.schemaVersion === '4.1') {
    if (
      typeof parsed.integritySha256 !== 'string' ||
      !parsed.data ||
      typeof parsed.data !== 'object' ||
      Array.isArray(parsed.data)
    ) {
      return { ok: false, error: BACKUP_SHA256_MISMATCH_ERROR };
    }

    const recomputedHash = await computeSha256Hex(JSON.stringify(parsed.data));
    if (!constantTimeSha256Equal(recomputedHash, parsed.integritySha256)) {
      return { ok: false, error: BACKUP_SHA256_MISMATCH_ERROR };
    }
    verifiedHash = true;
  }

  const src = extractSourcePayload(parsed);
  const hasRecognizedKey = RECOGNIZED_IMPORT_KEYS.some(
    (k) => src && typeof src === 'object' && k in src && src[k] !== undefined
  );

  if (!hasRecognizedKey) {
    return {
      ok: false,
      error: 'O arquivo não contém nenhuma estrutura reconhecida do FinTrack.',
    };
  }

  return {
    ok: true,
    state: normalizeState(parsed),
    verifiedHash,
  };
}

export function createDemoSampleState(competencia?: string): AppState {
  const comp =
    typeof competencia === 'string' && /^\d{4}-\d{2}$/.test(competencia)
      ? competencia
      : getLocalMonthKey();
  const [compYear, compMonth] = comp.split('-').map(Number);
  const shiftMonthKey = (offset: number) => {
    const dt = new Date(compYear, compMonth - 1 + offset, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  };
  const prevComp2 = shiftMonthKey(-2);
  const prevComp1 = shiftMonthKey(-1);
  const bruto = 6500;
  const taxes = calculateOfficialPayrollTaxes(bruto, 0);
  const descontosTotal = addMoney(taxes.inss, taxes.irrf);
  const liquido = taxes.estimatedNetSalary;

  const proventos: PayrollItem[] = [
    { id: 'prov_demo_clt', nome: 'Salário Base CLT', valor: bruto },
  ];
  const descontos: PayrollItem[] = [
    { id: 'desc_demo_inss', nome: 'INSS Progressivo 2026', valor: taxes.inss },
    { id: 'desc_demo_irrf', nome: 'IRRF Oficial (Lei 15.270/2025)', valor: taxes.irrf },
  ];

  return {
    salario: {
      proventos,
      descontos,
      bruto,
      descontosTotal,
      liquido,
    },
    historicoContracheques: [
      {
        id: 'hist_demo_1',
        competencia: comp,
        mesLabel: formatMonthYear(comp),
        proventos: structuredClone(proventos),
        descontos: structuredClone(descontos),
        bruto,
        descontosTotal,
        liquido,
      },
    ],
    bancos: [
      {
        id: 'b_demo_nubank',
        nome: 'Nubank',
        tipo: 'Conta Digital',
        saldo: 3450,
        rendeJuros: true,
        pctCDI: 100,
      },
      {
        id: 'b_demo_itau',
        nome: 'Itaú Unibanco',
        tipo: 'Conta Corrente',
        saldo: 1280.5,
        rendeJuros: false,
        pctCDI: 0,
      },
    ],
    caixinhas: [
      {
        id: 'cx_demo_emergencia',
        nome: 'Reserva de Emergência',
        saldo: 14500,
        aporteMensal: 600,
        meta: 18000,
        tipo: 'emergencia',
        instituicao: 'Nubank',
        pctCDI: 100,
      },
      {
        id: 'cx_demo_viagem',
        nome: 'Viagem Férias Nordeste',
        saldo: 3200,
        aporteMensal: 350,
        meta: 6000,
        tipo: 'viagem',
        instituicao: 'Nubank',
        pctCDI: 100,
      },
      {
        id: 'cx_demo_fire',
        nome: 'Aposentadoria FIRE',
        saldo: 42000,
        aporteMensal: 800,
        meta: 900000,
        tipo: 'aposentadoria',
        instituicao: 'Itaú Unibanco',
        pctCDI: 105,
      },
    ],
    cartoes: [
      {
        id: 'card_demo_nubank',
        nome: 'Nubank Ultravioleta',
        diaCorte: 10,
        diaVencimento: 17,
        beneficio: 'Cashback',
        limiteTotal: 12000,
        faturaAtual: 1420.8,
      },
    ],
    dividas: [],
    competenciaAtual: comp,
    despesasFixasMolde: [
      {
        id: 'm_demo_aluguel',
        descricao: 'Aluguel + Condomínio',
        valorPadrao: 1850,
        diaVencimento: 10,
        categoria: 'Moradia',
        ativa: true,
      },
      {
        id: 'm_demo_luz',
        descricao: 'Energia Elétrica',
        valorPadrao: 195.4,
        diaVencimento: 15,
        categoria: 'Utilidades',
        ativa: true,
      },
      {
        id: 'm_demo_net',
        descricao: 'Internet Fibra 600Mb',
        valorPadrao: 119.9,
        diaVencimento: 20,
        categoria: 'Conectividade',
        ativa: true,
      },
    ],
    despesasPorMes: {
      [comp]: [
        {
          id: `d_demo_${comp.replace('-', '')}_1`,
          moldeId: 'm_demo_aluguel',
          descricao: 'Aluguel + Condomínio',
          valor: 1850,
          diaVencimento: 10,
          paga: true,
          categoria: 'Moradia',
          natureza: 'essencial',
          dataPagamento: `${comp}-10`,
          contaOrigem: 'Itaú Unibanco',
          contaOrigemId: 'b_demo_itau',
          formaPagamento: 'Pix',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_2`,
          moldeId: null,
          descricao: 'Supermercado Mensal',
          valor: 680.5,
          diaVencimento: 8,
          paga: true,
          categoria: 'Alimentação',
          natureza: 'essencial',
          dataPagamento: `${comp}-08`,
          contaOrigem: 'Nubank',
          contaOrigemId: 'b_demo_nubank',
          formaPagamento: 'Pix / Débito',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_3`,
          moldeId: null,
          descricao: 'Streaming & Música',
          valor: 55.9,
          diaVencimento: 12,
          paga: true,
          categoria: 'Assinaturas',
          natureza: 'estilo_vida',
          dataPagamento: `${comp}-12`,
          contaOrigem: 'Nubank',
          contaOrigemId: 'b_demo_nubank',
          formaPagamento: 'Cartão de Crédito',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_4`,
          moldeId: 'm_demo_luz',
          descricao: 'Energia Elétrica',
          valor: 195.4,
          diaVencimento: 15,
          paga: false,
          categoria: 'Utilidades',
          natureza: 'essencial',
          dataPagamento: null,
          contaOrigem: null,
          contaOrigemId: null,
          formaPagamento: 'Pix',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_5`,
          moldeId: 'm_demo_net',
          descricao: 'Internet Fibra 600Mb',
          valor: 119.9,
          diaVencimento: 20,
          paga: false,
          categoria: 'Conectividade',
          natureza: 'essencial',
          dataPagamento: null,
          contaOrigem: null,
          contaOrigemId: null,
          formaPagamento: 'Pix',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_6`,
          moldeId: null,
          descricao: 'Restaurante & Cinema',
          valor: 210,
          diaVencimento: 25,
          paga: false,
          categoria: 'Lazer',
          natureza: 'estilo_vida',
          dataPagamento: null,
          contaOrigem: null,
          contaOrigemId: null,
          formaPagamento: 'Cartão de Crédito',
        },
        {
          id: `d_demo_${comp.replace('-', '')}_7`,
          moldeId: null,
          descricao: 'Combustível & Mobilidade',
          valor: 280,
          diaVencimento: 28,
          paga: false,
          categoria: 'Transporte',
          natureza: 'essencial',
          dataPagamento: null,
          contaOrigem: null,
          contaOrigemId: null,
          formaPagamento: 'Pix / Débito',
        },
      ],
    },
    receitasPorMes: {
      [comp]: [
        {
          id: `rec_demo_${comp.replace('-', '')}_1`,
          descricao: 'Projeto Freela Front-end',
          valor: 950,
          categoria: 'Freelance',
          data: `${comp}-14`,
          recebida: true,
          contaDestinoId: 'b_demo_nubank',
        },
      ],
    },
    movimentacoes: [
      {
        id: `mov_demo_${comp.replace('-', '')}_1`,
        timestamp: `${comp}-14T16:40:00.000Z`,
        competencia: comp,
        tipo: 'receita_extra',
        descricao: 'Projeto Freela Front-end',
        valor: 950,
        direcao: 'entrada',
        contaNome: 'Nubank',
      },
      {
        id: `mov_demo_${comp.replace('-', '')}_2`,
        timestamp: `${comp}-10T11:15:00.000Z`,
        competencia: comp,
        tipo: 'despesa_paga',
        descricao: 'Aluguel + Condomínio',
        valor: 1850,
        direcao: 'saida',
        contaNome: 'Itaú Unibanco',
      },
      {
        id: `mov_demo_${comp.replace('-', '')}_3`,
        timestamp: `${comp}-08T18:20:00.000Z`,
        competencia: comp,
        tipo: 'despesa_paga',
        descricao: 'Supermercado Mensal',
        valor: 680.5,
        direcao: 'saida',
        contaNome: 'Nubank',
      },
      {
        id: `mov_demo_${comp.replace('-', '')}_4`,
        timestamp: `${comp}-05T09:00:00.000Z`,
        competencia: comp,
        tipo: 'salario',
        descricao: 'Salário Líquido CLT',
        valor: liquido,
        direcao: 'entrada',
        contaNome: 'Itaú Unibanco',
      },
    ],
    salariosRecebidosMeses: [],
    historicoPatrimonio: [
      {
        competencia: prevComp2,
        totalBancos: 3500,
        totalCaixinhas: 56100,
        totalDividas: 0,
        contasPendentes: 800,
        patrimonioLiquido: 58800,
        updatedAt: `${prevComp2}-28T20:00:00.000Z`,
      },
      {
        competencia: prevComp1,
        totalBancos: 4100,
        totalCaixinhas: 57900,
        totalDividas: 0,
        contasPendentes: 750,
        patrimonioLiquido: 61250,
        updatedAt: `${prevComp1}-28T20:00:00.000Z`,
      },
      buildPatrimonySnapshot({
        competencia: comp,
        bancos: [
          {
            id: 'b_demo_nubank',
            nome: 'Nubank',
            tipo: 'Conta Digital',
            saldo: 3450,
            rendeJuros: true,
            pctCDI: 100,
          },
          {
            id: 'b_demo_itau',
            nome: 'Itaú Unibanco',
            tipo: 'Conta Corrente',
            saldo: 1280.5,
            rendeJuros: false,
            pctCDI: 0,
          },
        ],
        caixinhas: [
          {
            id: 'cx_demo_emergencia',
            nome: 'Reserva de Emergência',
            saldo: 14500,
            aporteMensal: 600,
            meta: 18000,
            tipo: 'emergencia',
            instituicao: 'Nubank',
            pctCDI: 100,
          },
          {
            id: 'cx_demo_viagem',
            nome: 'Viagem Férias Nordeste',
            saldo: 3200,
            aporteMensal: 350,
            meta: 6000,
            tipo: 'viagem',
            instituicao: 'Nubank',
            pctCDI: 100,
          },
          {
            id: 'cx_demo_fire',
            nome: 'Aposentadoria FIRE',
            saldo: 42000,
            aporteMensal: 800,
            meta: 900000,
            tipo: 'aposentadoria',
            instituicao: 'Itaú Unibanco',
            pctCDI: 105,
          },
        ],
        dividas: [],
        despesasMes: [
          {
            id: `d_demo_${comp.replace('-', '')}_4`,
            moldeId: 'm_demo_luz',
            descricao: 'Energia Elétrica',
            valor: 195.4,
            diaVencimento: 15,
            paga: false,
            categoria: 'Utilidades',
            dataPagamento: null,
            contaOrigem: null,
          },
          {
            id: `d_demo_${comp.replace('-', '')}_5`,
            moldeId: 'm_demo_net',
            descricao: 'Internet Fibra 600Mb',
            valor: 119.9,
            diaVencimento: 20,
            paga: false,
            categoria: 'Conectividade',
            dataPagamento: null,
            contaOrigem: null,
          },
          {
            id: `d_demo_${comp.replace('-', '')}_6`,
            moldeId: null,
            descricao: 'Restaurante & Cinema',
            valor: 210,
            diaVencimento: 25,
            paga: false,
            categoria: 'Lazer',
            dataPagamento: null,
            contaOrigem: null,
          },
          {
            id: `d_demo_${comp.replace('-', '')}_7`,
            moldeId: null,
            descricao: 'Combustível & Mobilidade',
            valor: 280,
            diaVencimento: 28,
            paga: false,
            categoria: 'Transporte',
            dataPagamento: null,
            contaOrigem: null,
          },
        ],
        updatedAt: `${comp}-14T16:40:00.000Z`,
      }),
    ],
    configPagamento: {
      tipo: 'quintoDiaUtil',
      diaFixo: 5,
      dataExata: null,
    },
    envelopes: {
      'Alimentação': { total: 1000, cadencia: 'semanal' },
      Lazer: { total: 400, cadencia: 'fds' },
      Transporte: { total: 350, cadencia: 'semanal' },
    },
    configuracoes: {
      taxaCdiAnual: 10.75,
      swrAnualPct: 4.0,
      jurosReaisAnualPct: 5.0,
      jornadaHorasMensais: 220,
    },
  };
}

export function fmtBRL(val: number): string {
  return (Number(val) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDayMonthFromIso(isoDate: string): string {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

export function formatMonthYear(compKey: string): string {
  if (!compKey) return '';
  const parts = compKey.split('-');
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const names = [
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
  return `${names[monthIdx] || compKey} de ${year}`;
}
