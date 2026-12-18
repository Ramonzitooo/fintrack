import {
  addMoney,
  appendLedgerEntry,
  applyExpensePaymentToAccount,
  BankAccount,
  classifyQuickExpenseCategory,
  CreditCard,
  ExpenseItem,
  ExtraIncomeItem,
  fromCents,
  getCardInvoiceDates,
  LedgerEntry,
  MAX_SAFE_MONEY,
  refundExpensePaymentToAccount,
  subMoney,
  toCents,
} from './financeMath';
import type { AppState } from './storage';

export const MAX_STATEMENT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_STATEMENT_ROWS = 500;

export type StatementFormat = 'ofx' | 'csv';

export interface ImportedTransactionDraft {
  id: string;
  dateIso: string; // YYYY-MM-DD
  competencia: string; // YYYY-MM
  dayOfMonth: number;
  descricao: string;
  valor: number;
  direcao: 'saida' | 'entrada';
  suggestedCategory: ExpenseItem['categoria'];
  fitid?: string;
  sourceLine: number;
  isDuplicate?: boolean;
  duplicateReason?: string;
}

export interface StatementParseResult {
  ok: boolean;
  format: StatementFormat | null;
  items: ImportedTransactionDraft[];
  skippedInvalidCount: number;
  truncatedCount: number;
  rawPositiveCount: number;
  rawNegativeCount: number;
  error?: string;
}

const MAX_DESCRIPTION_LEN = 160;

function sanitizeStatementText(raw: unknown): string {
  return String(raw ?? '')
    // Remove caracteres de controle C0/C1 e Bidi overrides (anti-spoofing / UI injection)
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069\u061C]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DESCRIPTION_LEN);
}

function decodeXmlEntitiesOnce(text: string): string {
  return text.replace(
    /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,
    (full, entity: string) => {
      switch (entity) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        default: {
          if (entity.startsWith('#x') || entity.startsWith('#X')) {
            const cp = parseInt(entity.slice(2), 16);
            return Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff
              ? String.fromCodePoint(cp)
              : full;
          }
          if (entity.startsWith('#')) {
            const cp = parseInt(entity.slice(1), 10);
            return Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff
              ? String.fromCodePoint(cp)
              : full;
          }
          return full;
        }
      }
    }
  );
}

function checkByteBudget(rawText: string): string | null {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return 'Não foi possível ler o arquivo selecionado. O arquivo está vazio ou não contém texto legível. Exporte novamente do seu banco em formato OFX ou CSV.';
  }
  if (rawText.length > MAX_STATEMENT_FILE_BYTES) {
    return 'Não foi possível importar o arquivo. O tamanho excede o limite de segurança de 2 MB. Divida o extrato por período menor e tente novamente.';
  }
  if (
    rawText.length > MAX_STATEMENT_FILE_BYTES / 4 &&
    typeof TextEncoder !== 'undefined' &&
    new TextEncoder().encode(rawText).byteLength > MAX_STATEMENT_FILE_BYTES
  ) {
    return 'Não foi possível importar o arquivo. O tamanho excede o limite de segurança de 2 MB. Divida o extrato por período menor e tente novamente.';
  }
  return null;
}

function hasForbiddenXmlConstruct(rawText: string): boolean {
  return /<!(?:DOCTYPE|ENTITY|ATTLIST|NOTATION)\b|<\?xml-stylesheet\b|<xi:include\b/i.test(
    rawText
  );
}

function makeDateParts(
  year: number,
  month: number,
  day: number
): { dateIso: string; competencia: string; dayOfMonth: number } | null {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day > daysInMonth) return null;
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    dateIso: `${year}-${mm}-${dd}`,
    competencia: `${year}-${mm}`,
    dayOfMonth: day,
  };
}

function parseStatementDate(
  rawDate: string
): { dateIso: string; competencia: string; dayOfMonth: number } | null {
  const clean = sanitizeStatementText(rawDate);
  if (!clean) return null;

  // OFX YYYYMMDD...
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(clean);
  if (ofxMatch) {
    return makeDateParts(
      parseInt(ofxMatch[1], 10),
      parseInt(ofxMatch[2], 10),
      parseInt(ofxMatch[3], 10)
    );
  }

  // ISO YYYY-MM-DD ou YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(clean);
  if (isoMatch) {
    return makeDateParts(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10),
      parseInt(isoMatch[3], 10)
    );
  }

  // Brasileiro DD/MM/YYYY ou DD-MM-YYYY (ou ano com 2 dígitos)
  const brMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/.exec(clean);
  if (brMatch) {
    const rawYear = parseInt(brMatch[3], 10);
    const fullYear = brMatch[3].length === 2 ? 2000 + rawYear : rawYear;
    return makeDateParts(fullYear, parseInt(brMatch[2], 10), parseInt(brMatch[1], 10));
  }

  return null;
}

function parseSignedMonetaryValue(rawCell: string): number {
  let clean = sanitizeStatementText(rawCell);
  if (!clean) return NaN;

  let isNegative = false;
  if (clean.startsWith('(') && clean.endsWith(')')) {
    isNegative = true;
    clean = clean.slice(1, -1).trim();
  }

  clean = clean.replace(/R\$/gi, '').replace(/\s+/g, '');
  if (clean.startsWith('-')) {
    isNegative = true;
    clean = clean.slice(1);
  } else if (clean.startsWith('+')) {
    clean = clean.slice(1);
  }
  if (clean.endsWith('-')) {
    isNegative = true;
    clean = clean.slice(0, -1);
  }

  if (!clean || !/^\d[\d.,]*$/.test(clean)) return NaN;

  let normalizedNumStr = clean;
  if (clean.includes(',') && clean.includes('.')) {
    const lastComma = clean.lastIndexOf(',');
    const lastDot = clean.lastIndexOf('.');
    normalizedNumStr =
      lastDot > lastComma
        ? clean.replace(/,/g, '')
        : clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    normalizedNumStr =
      clean.split(',').length > 2 && /^\d{1,3}(?:,\d{3})+$/.test(clean)
        ? clean.replace(/,/g, '')
        : clean.replace(',', '.');
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(clean)) {
    // Inteiro com separador de milhar por ponto (ex: 1.500)
    normalizedNumStr = clean.replace(/\./g, '');
  }

  // Separadores mal agrupados (ex.: "1,234,56") sobrariam no texto e o parseFloat
  // leria só o começo, criando um valor que o banco não emitiu.
  if (!/^\d+(?:\.\d+)?$/.test(normalizedNumStr)) return NaN;

  const parsed = parseFloat(normalizedNumStr);
  if (!Number.isFinite(parsed) || parsed > MAX_SAFE_MONEY) return NaN;
  const signed = isNegative ? -Math.abs(parsed) : Math.abs(parsed);
  return fromCents(toCents(signed));
}

function extractOfxTagValue(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([^<\\r\\n]*)`, 'i');
  const match = regex.exec(block);
  return match ? match[1].trim() : '';
}

export function detectStatementFormat(
  rawText: string,
  fileName?: string
): StatementFormat | null {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const trimmed = rawText.trimStart();
  const sample = trimmed.slice(0, 2048).toUpperCase();

  if (
    sample.includes('OFXHEADER:') ||
    sample.includes('<OFX>') ||
    sample.includes('<OFX ') ||
    sample.includes('<STMTTRN>') ||
    sample.includes('<BANKMSGSRSV1>') ||
    sample.includes('<CREDITCARDMSGSRSV1>')
  ) {
    return 'ofx';
  }

  const ext = typeof fileName === 'string' ? fileName.toLowerCase().trim() : '';
  if (ext.endsWith('.ofx')) return 'ofx';
  if (ext.endsWith('.csv') || ext.endsWith('.txt')) return 'csv';

  if (trimmed.includes(';') || trimmed.includes(',') || trimmed.includes('\t')) {
    return 'csv';
  }
  return null;
}

export function parseOfxStatement(rawText: string): StatementParseResult {
  const byteError = checkByteBudget(rawText);
  if (byteError) {
    return {
      ok: false,
      format: 'ofx',
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error: byteError,
    };
  }

  if (hasForbiddenXmlConstruct(rawText)) {
    return {
      ok: false,
      format: 'ofx',
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error:
        'Não foi possível ler o extrato OFX. Declarações XML externas (DOCTYPE/ENTITY) não são permitidas por segurança. Exporte o arquivo OFX padrão diretamente do seu banco.',
    };
  }

  const openMatches = Array.from(rawText.matchAll(/<STMTTRN\b[^>]*>/gi));
  if (openMatches.length === 0) {
    return {
      ok: false,
      format: 'ofx',
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error:
        'Nenhuma movimentação encontrada no arquivo OFX. Verifique se o período exportado contém lançamentos.',
    };
  }

  const items: ImportedTransactionDraft[] = [];
  let skippedInvalidCount = 0;
  let truncatedCount = 0;
  let rawPositiveCount = 0;
  let rawNegativeCount = 0;

  for (let i = 0; i < openMatches.length; i++) {
    const start = openMatches[i].index ?? 0;
    const nextStart = i + 1 < openMatches.length ? (openMatches[i + 1].index ?? rawText.length) : rawText.length;
    const windowText = rawText.slice(start, nextStart);
    const closeRelIdx = windowText.search(/<\/STMTTRN\s*>/i);
    const block = closeRelIdx >= 0 ? windowText.slice(0, closeRelIdx) : windowText;

    const rawDate = extractOfxTagValue(block, 'DTPOSTED') || extractOfxTagValue(block, 'DTUSER');
    const rawAmt = extractOfxTagValue(block, 'TRNAMT');
    const rawName = decodeXmlEntitiesOnce(extractOfxTagValue(block, 'NAME'));
    const rawMemo = decodeXmlEntitiesOnce(extractOfxTagValue(block, 'MEMO'));
    const rawFitid = sanitizeStatementText(decodeXmlEntitiesOnce(extractOfxTagValue(block, 'FITID')));

    const dateParts = parseStatementDate(rawDate);
    const signedAmt = parseSignedMonetaryValue(rawAmt);

    if (!dateParts || !Number.isFinite(signedAmt) || signedAmt === 0) {
      skippedInvalidCount += 1;
      continue;
    }

    const nameClean = sanitizeStatementText(rawName);
    const memoClean = sanitizeStatementText(rawMemo);
    let descricao = memoClean || nameClean || 'Movimentação OFX';
    if (nameClean && memoClean) {
      if (memoClean.toLowerCase().includes(nameClean.toLowerCase())) {
        descricao = memoClean;
      } else if (nameClean.toLowerCase().includes(memoClean.toLowerCase())) {
        descricao = nameClean;
      } else {
        descricao = sanitizeStatementText(`${nameClean} — ${memoClean}`);
      }
    }

    if (items.length >= MAX_STATEMENT_ROWS) {
      truncatedCount += 1;
      continue;
    }

    if (signedAmt > 0) rawPositiveCount += 1;
    else rawNegativeCount += 1;

    const absVal = fromCents(toCents(Math.abs(signedAmt)));
    const direcao: 'saida' | 'entrada' = signedAmt < 0 ? 'saida' : 'entrada';

    items.push({
      id: `imp_ofx_${i + 1}`,
      dateIso: dateParts.dateIso,
      competencia: dateParts.competencia,
      dayOfMonth: dateParts.dayOfMonth,
      descricao,
      valor: absVal,
      direcao,
      suggestedCategory: direcao === 'saida' ? classifyQuickExpenseCategory(descricao) : 'Outros',
      ...(rawFitid ? { fitid: rawFitid } : {}),
      sourceLine: i + 1,
    });
  }

  if (items.length === 0) {
    return {
      ok: false,
      format: 'ofx',
      items: [],
      skippedInvalidCount,
      truncatedCount,
      rawPositiveCount,
      rawNegativeCount,
      error:
        'Não foi possível extrair lançamentos válidos deste arquivo OFX. Confira se há datas e valores preenchidos e tente novamente.',
    };
  }

  return {
    ok: true,
    format: 'ofx',
    items,
    skippedInvalidCount,
    truncatedCount,
    rawPositiveCount,
    rawNegativeCount,
  };
}

function detectCsvDelimiter(firstLine: string): string {
  const candidates = [';', ',', '\t'];
  const counts = new Map<string, number>([
    [';', 0],
    [',', 0],
    ['\t', 0],
  ]);
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && counts.has(ch)) {
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
  }
  let bestDelim = ';';
  let bestCount = -1;
  for (const cand of candidates) {
    const count = counts.get(cand) ?? 0;
    if (count > bestCount) {
      bestCount = count;
      bestDelim = cand;
    }
  }
  return bestDelim;
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function normalizeHeaderCell(cell: string): string {
  return cell
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseCsvStatement(rawText: string): StatementParseResult {
  const byteError = checkByteBudget(rawText);
  if (byteError) {
    return {
      ok: false,
      format: 'csv',
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error: byteError,
    };
  }

  const stripped = rawText.replace(/^\uFEFF/, '');
  const firstNonEmptyLine = stripped.split(/\r?\n|\r/).find((l) => l.trim().length > 0) || '';
  const delimiter = detectCsvDelimiter(firstNonEmptyLine);
  const rows = parseCsvRows(stripped, delimiter);

  if (rows.length === 0) {
    return {
      ok: false,
      format: 'csv',
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error: 'Nenhuma linha encontrada no arquivo CSV. Confira o arquivo e tente novamente.',
    };
  }

  const headerNorm = rows[0].map(normalizeHeaderCell);
  const findCol = (keywords: string[], excludeIndex = -1): number =>
    headerNorm.findIndex(
      (h, idx) =>
        idx !== excludeIndex &&
        keywords.some((kw) => h === kw || h.startsWith(`${kw} `) || h.includes(` ${kw}`))
    );

  let dateIdx = findCol(['data', 'date', 'dt', 'movimento', 'vencimento', 'dia']);
  let descIdx = findCol([
    'descricao',
    'title',
    'historico',
    'estabelecimento',
    'lancamento',
    'nome',
    'memo',
    'detalhes',
    'description',
    'titulo',
  ]);
  let amountIdx = findCol(['valor', 'amount', 'quantia', 'value', 'total']);
  let debitIdx = findCol(['debito', 'saida', 'saidas']);
  let creditIdx = findCol(['credito', 'entrada', 'entradas'], debitIdx);

  const hasHeader =
    dateIdx >= 0 && (amountIdx >= 0 || debitIdx >= 0 || creditIdx >= 0);

  let startRow = hasHeader ? 1 : 0;

  if (!hasHeader) {
    // Inferência segura para CSV sem cabeçalho (ex: Data;Descrição;Valor)
    const sampleRow = rows[0];
    dateIdx = sampleRow.findIndex((c) => parseStatementDate(c) !== null);
    amountIdx = sampleRow.findIndex(
      (c, idx) => idx !== dateIdx && Number.isFinite(parseSignedMonetaryValue(c))
    );
    descIdx = sampleRow.findIndex(
      (_c, idx) => idx !== dateIdx && idx !== amountIdx
    );
    debitIdx = -1;
    creditIdx = -1;
    startRow = 0;

    if (dateIdx < 0 || amountIdx < 0) {
      return {
        ok: false,
        format: 'csv',
        items: [],
        skippedInvalidCount: 0,
        truncatedCount: 0,
        rawPositiveCount: 0,
        rawNegativeCount: 0,
        error:
          'Não foi possível identificar as colunas de Data e Valor neste CSV. Inclua cabeçalhos como Data, Descrição e Valor.',
      };
    }
  }

  const items: ImportedTransactionDraft[] = [];
  let skippedInvalidCount = 0;
  let truncatedCount = 0;
  let rawPositiveCount = 0;
  let rawNegativeCount = 0;

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    const dateParts = parseStatementDate(row[dateIdx] ?? '');
    if (!dateParts) {
      skippedInvalidCount += 1;
      continue;
    }

    let signedAmt = NaN;
    if (amountIdx >= 0 && (row[amountIdx] ?? '').trim()) {
      signedAmt = parseSignedMonetaryValue(row[amountIdx]);
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const debVal = debitIdx >= 0 ? parseSignedMonetaryValue(row[debitIdx] ?? '') : NaN;
      const credVal = creditIdx >= 0 ? parseSignedMonetaryValue(row[creditIdx] ?? '') : NaN;
      if (Number.isFinite(debVal) && Math.abs(debVal) > 0) {
        signedAmt = -Math.abs(debVal);
      } else if (Number.isFinite(credVal) && Math.abs(credVal) > 0) {
        signedAmt = Math.abs(credVal);
      }
    }

    if (!Number.isFinite(signedAmt) || signedAmt === 0) {
      skippedInvalidCount += 1;
      continue;
    }

    if (items.length >= MAX_STATEMENT_ROWS) {
      truncatedCount += 1;
      continue;
    }

    const fallbackDesc = row.find((c, idx) => idx !== dateIdx && idx !== amountIdx && c.trim()) || '';
    const rawDesc = descIdx >= 0 ? row[descIdx] || fallbackDesc : fallbackDesc;
    const descricao = sanitizeStatementText(rawDesc) || 'Lançamento CSV';

    if (signedAmt > 0) rawPositiveCount += 1;
    else rawNegativeCount += 1;

    const absVal = fromCents(toCents(Math.abs(signedAmt)));
    const direcao: 'saida' | 'entrada' = signedAmt < 0 ? 'saida' : 'entrada';

    items.push({
      id: `imp_csv_${r + 1}`,
      dateIso: dateParts.dateIso,
      competencia: dateParts.competencia,
      dayOfMonth: dateParts.dayOfMonth,
      descricao,
      valor: absVal,
      direcao,
      suggestedCategory: direcao === 'saida' ? classifyQuickExpenseCategory(descricao) : 'Outros',
      sourceLine: r + 1,
    });
  }

  if (items.length === 0) {
    return {
      ok: false,
      format: 'csv',
      items: [],
      skippedInvalidCount,
      truncatedCount,
      rawPositiveCount,
      rawNegativeCount,
      error:
        'Nenhum lançamento válido foi encontrado no CSV. Verifique se as datas e os valores estão em colunas reconhecíveis e tente novamente.',
    };
  }

  return {
    ok: true,
    format: 'csv',
    items,
    skippedInvalidCount,
    truncatedCount,
    rawPositiveCount,
    rawNegativeCount,
  };
}

export function parseStatementFile(
  rawText: string,
  fileName?: string
): StatementParseResult {
  const byteError = checkByteBudget(rawText);
  if (byteError) {
    return {
      ok: false,
      format: null,
      items: [],
      skippedInvalidCount: 0,
      truncatedCount: 0,
      rawPositiveCount: 0,
      rawNegativeCount: 0,
      error: byteError,
    };
  }

  const format = detectStatementFormat(rawText, fileName);
  if (format === 'ofx') return parseOfxStatement(rawText);
  if (format === 'csv') return parseCsvStatement(rawText);

  return {
    ok: false,
    format: null,
    items: [],
    skippedInvalidCount: 0,
    truncatedCount: 0,
    rawPositiveCount: 0,
    rawNegativeCount: 0,
    error:
      'Formato de arquivo não reconhecido. Envie um extrato ou fatura nos formatos .ofx ou .csv.',
  };
}

export function invertStatementDirections(
  items: ImportedTransactionDraft[]
): ImportedTransactionDraft[] {
  return items.map((item) => {
    const nextDirecao: 'saida' | 'entrada' = item.direcao === 'saida' ? 'entrada' : 'saida';
    return {
      ...item,
      direcao: nextDirecao,
      suggestedCategory:
        nextDirecao === 'saida' ? classifyQuickExpenseCategory(item.descricao) : 'Outros',
    };
  });
}

function normalizeMatchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseIsoToLocalDate(dateIso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return new Date();
  return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
}

function descriptionsOverlap(a: string, b: string): boolean {
  const na = normalizeMatchText(a);
  const nb = normalizeMatchText(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

export function markStatementDuplicates(params: {
  items: ImportedTransactionDraft[];
  targetType: 'bank' | 'card';
  targetCard?: Pick<CreditCard, 'id' | 'diaCorte' | 'diaVencimento'> | null;
  existingDespesasPorMes: Record<string, ExpenseItem[]>;
  existingReceitasPorMes: Record<string, ExtraIncomeItem[]>;
  existingMovimentacoes: LedgerEntry[];
}): ImportedTransactionDraft[] {
  const seenFitids = new Set<string>();
  const seenFingerprints = new Set<string>();

  return params.items.map((item) => {
    const valCents = toCents(item.valor);
    const normDesc = normalizeMatchText(item.descricao);
    const fingerprint = `${item.dateIso}|${item.direcao}|${valCents}|${normDesc}`;

    if (item.fitid) {
      if (seenFitids.has(item.fitid)) {
        return {
          ...item,
          isDuplicate: true,
          duplicateReason: 'FITID repetido neste arquivo',
        };
      }
      seenFitids.add(item.fitid);
    }

    if (seenFingerprints.has(fingerprint)) {
      return {
        ...item,
        isDuplicate: true,
        duplicateReason: 'Lançamento repetido neste arquivo',
      };
    }
    seenFingerprints.add(fingerprint);

    if (item.direcao === 'saida') {
      let compToCheck = item.competencia;
      if (params.targetType === 'card' && params.targetCard) {
        const { dueDate } = getCardInvoiceDates(
          params.targetCard.diaCorte,
          params.targetCard.diaVencimento,
          parseIsoToLocalDate(item.dateIso)
        );
        compToCheck = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}`;
      }

      const monthExpenses = params.existingDespesasPorMes?.[compToCheck] || [];
      const matchedExpense = monthExpenses.some((exp) => {
        if (!exp || toCents(exp.valor) !== valCents) return false;
        if (params.targetType === 'card' && params.targetCard) {
          if (exp.cartaoId === params.targetCard.id && exp.dataCompra === item.dateIso) {
            return true;
          }
          return descriptionsOverlap(exp.descricao, item.descricao);
        }
        const closeDay = Math.abs((exp.diaVencimento || 1) - item.dayOfMonth) <= 2;
        return (
          exp.dataPagamento === item.dateIso ||
          descriptionsOverlap(exp.descricao, item.descricao) ||
          (closeDay && normalizeMatchText(exp.descricao).slice(0, 6) === normDesc.slice(0, 6))
        );
      });

      if (matchedExpense) {
        return {
          ...item,
          isDuplicate: true,
          duplicateReason: 'Despesa equivalente já lançada neste mês',
        };
      }

      if (params.targetType === 'bank') {
        const matchedLedger = (params.existingMovimentacoes || []).some(
          (m) =>
            m &&
            m.direcao === 'saida' &&
            m.competencia === item.competencia &&
            toCents(m.valor) === valCents &&
            descriptionsOverlap(m.descricao, item.descricao)
        );
        if (matchedLedger) {
          return {
            ...item,
            isDuplicate: true,
            duplicateReason: 'Movimentação equivalente já consta no extrato',
          };
        }
      }
    } else if (params.targetType === 'bank') {
      const monthIncomes = params.existingReceitasPorMes?.[item.competencia] || [];
      const matchedIncome = monthIncomes.some(
        (rec) =>
          rec &&
          toCents(rec.valor) === valCents &&
          (rec.data === item.dateIso || descriptionsOverlap(rec.descricao, item.descricao))
      );
      if (matchedIncome) {
        return {
          ...item,
          isDuplicate: true,
          duplicateReason: 'Receita equivalente já cadastrada neste mês',
        };
      }

      const matchedLedger = (params.existingMovimentacoes || []).some(
        (m) =>
          m &&
          m.direcao === 'entrada' &&
          m.competencia === item.competencia &&
          toCents(m.valor) === valCents &&
          descriptionsOverlap(m.descricao, item.descricao)
      );
      if (matchedLedger) {
        return {
          ...item,
          isDuplicate: true,
          duplicateReason: 'Entrada equivalente já consta no extrato',
        };
      }
    }

    return {
      ...item,
      isDuplicate: false,
      duplicateReason: undefined,
    };
  });
}

export function applyImportedStatementBatch(params: {
  state: AppState;
  items: ImportedTransactionDraft[];
  targetType: 'bank' | 'card';
  targetBankId?: string | null;
  targetCardId?: string | null;
  adjustBankBalance?: boolean;
  makeId: (prefix: string) => string;
}): {
  bancos: BankAccount[];
  despesasPorMes: Record<string, ExpenseItem[]>;
  receitasPorMes: Record<string, ExtraIncomeItem[]>;
  movimentacoes: LedgerEntry[];
  expensesAddedCount: number;
  incomesAddedCount: number;
  ignoredCreditsCount: number;
  netBalanceDelta: number;
} {
  const safeBancos = params.state.bancos || [];
  const nextDespesasPorMes: Record<string, ExpenseItem[]> = { ...(params.state.despesasPorMes || {}) };
  const nextReceitasPorMes: Record<string, ExtraIncomeItem[]> = { ...(params.state.receitasPorMes || {}) };
  let nextMovimentacoes = [...(params.state.movimentacoes || [])];

  let expensesAddedCount = 0;
  let incomesAddedCount = 0;
  let ignoredCreditsCount = 0;
  let netBalanceDelta = 0;

  if (params.targetType === 'card') {
    const card = params.targetCardId
      ? (params.state.cartoes || []).find((c) => c.id === params.targetCardId) || null
      : null;
    if (!card) {
      return {
        bancos: safeBancos,
        despesasPorMes: nextDespesasPorMes,
        receitasPorMes: nextReceitasPorMes,
        movimentacoes: nextMovimentacoes,
        expensesAddedCount: 0,
        incomesAddedCount: 0,
        ignoredCreditsCount: 0,
        netBalanceDelta: 0,
      };
    }

    for (const item of params.items) {
      if (item.direcao !== 'saida') {
        ignoredCreditsCount += 1;
        continue;
      }
      const safeVal = fromCents(Math.max(0, toCents(item.valor)));
      if (safeVal <= 0 || safeVal > MAX_SAFE_MONEY) continue;

      const purchaseDate = parseIsoToLocalDate(item.dateIso);
      const { dueDate } = getCardInvoiceDates(card.diaCorte, card.diaVencimento, purchaseDate);
      const dueComp = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}`;

      const newExp: ExpenseItem = {
        id: params.makeId('d'),
        moldeId: null,
        descricao: sanitizeStatementText(item.descricao) || 'Compra importada',
        valor: safeVal,
        diaVencimento: dueDate.getDate(),
        paga: false,
        categoria: item.suggestedCategory || 'Outros',
        dataPagamento: null,
        contaOrigem: null,
        contaOrigemId: null,
        formaPagamento: 'Cartão de Crédito',
        cartaoId: card.id,
        dataCompra: item.dateIso,
      };

      nextDespesasPorMes[dueComp] = [...(nextDespesasPorMes[dueComp] || []), newExp];
      expensesAddedCount += 1;
    }

    return {
      bancos: safeBancos,
      despesasPorMes: nextDespesasPorMes,
      receitasPorMes: nextReceitasPorMes,
      movimentacoes: nextMovimentacoes,
      expensesAddedCount,
      incomesAddedCount,
      ignoredCreditsCount,
      netBalanceDelta: 0,
    };
  }

  const bank = params.targetBankId
    ? safeBancos.find((b) => b.id === params.targetBankId) || null
    : null;
  // Excluir, desfazer ou editar um lançamento reconcilia o saldo da conta vinculada a ele.
  // Sem o ajuste de saldo nada foi debitado, então o lançamento não pode ficar vinculado à conta.
  const contaDebitada = params.adjustBankBalance === true ? bank : null;

  for (const item of params.items) {
    const safeVal = fromCents(Math.max(0, toCents(item.valor)));
    if (safeVal <= 0 || safeVal > MAX_SAFE_MONEY) continue;
    const cleanDesc = sanitizeStatementText(item.descricao) || 'Lançamento importado';

    if (item.direcao === 'saida') {
      const newExp: ExpenseItem = {
        id: params.makeId('d'),
        moldeId: null,
        descricao: cleanDesc,
        valor: safeVal,
        diaVencimento: item.dayOfMonth,
        paga: true,
        categoria: item.suggestedCategory || 'Outros',
        dataPagamento: item.dateIso,
        contaOrigem: contaDebitada ? contaDebitada.nome : null,
        contaOrigemId: contaDebitada ? contaDebitada.id : null,
        formaPagamento: 'Extrato Importado',
      };
      nextDespesasPorMes[item.competencia] = [
        ...(nextDespesasPorMes[item.competencia] || []),
        newExp,
      ];
      nextMovimentacoes = appendLedgerEntry(nextMovimentacoes, {
        id: params.makeId('mov'),
        timestamp: `${item.dateIso}T12:00:00.000Z`,
        competencia: item.competencia,
        tipo: 'despesa_paga',
        descricao: cleanDesc,
        valor: safeVal,
        direcao: 'saida',
        contaNome: contaDebitada?.nome,
      });
      expensesAddedCount += 1;
      netBalanceDelta = subMoney(netBalanceDelta, safeVal);
    } else {
      const newIncome: ExtraIncomeItem = {
        id: params.makeId('rec'),
        descricao: cleanDesc,
        valor: safeVal,
        categoria: 'Outros',
        data: item.dateIso,
        recebida: true,
        contaDestinoId: contaDebitada ? contaDebitada.id : null,
      };
      nextReceitasPorMes[item.competencia] = [
        ...(nextReceitasPorMes[item.competencia] || []),
        newIncome,
      ];
      nextMovimentacoes = appendLedgerEntry(nextMovimentacoes, {
        id: params.makeId('mov'),
        timestamp: `${item.dateIso}T12:00:00.000Z`,
        competencia: item.competencia,
        tipo: 'receita_extra',
        descricao: cleanDesc,
        valor: safeVal,
        direcao: 'entrada',
        contaNome: contaDebitada?.nome,
      });
      incomesAddedCount += 1;
      netBalanceDelta = addMoney(netBalanceDelta, safeVal);
    }
  }

  const nextBancos =
    bank && params.adjustBankBalance === true && netBalanceDelta !== 0
      ? safeBancos.map((b) => {
          if (b.id !== bank.id) return b;
          const nextSaldo =
            netBalanceDelta >= 0
              ? Math.min(MAX_SAFE_MONEY, refundExpensePaymentToAccount(b.saldo, netBalanceDelta))
              : Math.max(-MAX_SAFE_MONEY, applyExpensePaymentToAccount(b.saldo, Math.abs(netBalanceDelta)));
          return { ...b, saldo: nextSaldo };
        })
      : safeBancos;

  return {
    bancos: nextBancos,
    despesasPorMes: nextDespesasPorMes,
    receitasPorMes: nextReceitasPorMes,
    movimentacoes: nextMovimentacoes,
    expensesAddedCount,
    incomesAddedCount,
    ignoredCreditsCount: 0,
    netBalanceDelta: bank && params.adjustBankBalance === true ? netBalanceDelta : 0,
  };
}
