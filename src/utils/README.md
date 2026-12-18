# Core Utilities (`src/utils`)

## Overview
Deterministic financial mathematics engine, gesture physics helpers, and local storage persistence layer with OWASP sanitization against Prototype Pollution and CSV Formula Injection (CWE-1236).

## Interface
- `[src/utils/financeMath.ts:BankAccount]`: Exported interface for bank account entities (`id`, `nome`, `tipo`, `saldo`, `rendeJuros`, `pctCDI`).
- `[src/utils/financeMath.ts:Caixinha]`: Exported interface for savings/goal pots (`id`, `nome`, `saldo`, `aporteMensal`, `meta`, `tipo`, `instituicao`, `pctCDI`).
- `[src/utils/financeMath.ts:CreditCard]`: Exported interface for credit card entities (`id`, `nome`, `diaCorte`, `diaVencimento`, `beneficio`, `limiteTotal`, `faturaAtual`).
- `[src/utils/financeMath.ts:ExpenseItem]`: Exported interface for monthly expense records (`id`, `moldeId`, `descricao`, `valor`, `diaVencimento`, `paga`, `categoria`, `natureza`, `dataPagamento`, `contaOrigem`, `contaOrigemId`, `formaPagamento`), with optional `cartaoId` and `dataCompra` linking a credit card purchase to its card and purchase date.
- `[src/utils/financeMath.ts:RecurringExpenseTemplate]`: Exported interface for recurring fixed expense templates (`id`, `descricao`, `valorPadrao`, `diaVencimento`, `categoria`, `ativa`).
- `[src/utils/financeMath.ts:PayrollItem]`: Exported interface for payroll earnings/deductions (`id`, `nome`, `valor`).
- `[src/utils/financeMath.ts:DebtItem]`: Exported interface for debt records (`id`, `nome`, `saldoDevedor`, `taxaJurosMensal`, `parcelaMinima`).
- `[src/utils/financeMath.ts:PaydayConfig]`: Exported interface for payday schedule configuration (`tipo`, `diaFixo`, `dataExata`).
- `[src/utils/financeMath.ts:toCents]`: Converts a BRL decimal number into exact integer cents (`Math.round(num * 100)`), eliminating `-0` and IEEE 754 float drift.
- `[src/utils/financeMath.ts:fromCents]`: Converts integer cents back into a 2-decimal BRL number (`intCents / 100`).
- `[src/utils/financeMath.ts:addMoney]`: Adds two monetary values in exact integer cents (`fromCents(toCents(a) + toCents(b))`).
- `[src/utils/financeMath.ts:subMoney]`: Subtracts two monetary values in exact integer cents (`fromCents(toCents(a) - toCents(b))`).
- `[src/utils/financeMath.ts:sumMoney]`: Sums an array of monetary values in exact integer cents.
- `[src/utils/financeMath.ts:annualToMonthlyRate]`: Converts an annual percentage rate into a compound monthly decimal rate: `(1 + annualPct/100)^(1/12) - 1`.
- `[src/utils/financeMath.ts:calculateCdiMonthlyYield]`: Computes `grossMonthly`, `netMonthly`, and `effectiveMonthlyRate` for a CDI balance with regressive IR deduction (default `irAliquotPct = 17.5`).
- `[src/utils/financeMath.ts:calculateGoalMonthsCompound]`: Computes linear and compound months to reach a savings goal, months saved by interest, and total interest earned.
- `[src/utils/financeMath.ts:calculateFireProjection]`: Computes FIRE `targetPatrimony`, `currentSafeMonthlyIncome`, `yearsToFire`, `monthsToFire`, `yearsSavedWithExtra100`, and `progressPct`.
- `[src/utils/financeMath.ts:isEssentialCategory]`: Classifies an `ExpenseItem` category or `naturezaOverride` as essential (`true`) or lifestyle (`false`).
- `[src/utils/financeMath.ts:calculateBudget503020]`: Computes 50/30/20 budget breakdown totals and percentages (`essentials`, `lifestyle`, `investments`, `unallocatedMargin`).
- `[src/utils/financeMath.ts:calculateMonthPaceProjection]`: Projects end-of-month balance from paid-to-date expenses, pending bills, current daily pace and the monthly spending budget; returns `projectedMonthTotal`, `projectedEndBalance`, `budgetUsagePct` and a `status` (`'sem_dados' | 'dentro_do_orcamento' | 'atencao' | 'acima_do_orcamento'`).
- `[src/utils/financeMath.ts:applyExpensePaymentToAccount]`: Subtracts a non-negative expense amount from a bank account balance rounded to 2 decimal places.
- `[src/utils/financeMath.ts:refundExpensePaymentToAccount]`: Adds a non-negative expense amount back to a bank account balance rounded to 2 decimal places.
- `[src/utils/financeMath.ts:calculateCreditCardGraceDays]`: Computes `daysToPay` and `statusLabel` (`'Melhor Janela'` | `'Prazo Médio'` | `'Fatura Quase Fechando'`) for a credit card purchase.
- `[src/utils/financeMath.ts:getCardInvoiceDates]`: Returns the `closeDate` and `dueDate` of the invoice a purchase made on the reference date belongs to.
- `[src/utils/financeMath.ts:summarizeCardInvoice]`: Groups a card's unpaid purchases into the open invoice, the next closed invoice to pay (`due`) and future cycles, with totals in exact cents.
- `[src/utils/financeMath.ts:payCardInvoice]`: Pays an invoice: debits the chosen `BankAccount` once by the exact total and marks every pending purchase of the invoice as paid on that account.
- `[src/utils/financeMath.ts:evaluateCategoryLimit]`: Compares a category's spent amount with its monthly limit, returning `remaining`, `pctUsed` and `status` (`'dentro' | 'atencao' | 'excedido'`).
- `[src/utils/financeMath.ts:simulateCashVsInstallments]`: Compares paying cash with a discount vs. interest-free installments invested in CDI, returning `verdict` (`'PARCELAR'` | `'A_VISTA'` | `'EMPATE'`) and `breakEvenDiscountPct`.
- `[src/utils/financeMath.ts:calculateOfficialPayrollTaxes]`: Calculates progressive Brazilian CLT INSS and IRRF taxes, `effectiveTaxRatePct`, and `estimatedNetSalary`.
- `[src/utils/financeMath.ts:parseQuickExpenseCommand]`: Parses a natural language string into `{ descricao, valor, categoria, formaPagamento }` or `null`.
- `[src/utils/financeMath.ts:calcularQuintoDiaUtil]`: Computes the 5th business day `Date` for a given year and 0-indexed month, excluding weekends and national holidays.
- `[src/utils/financeMath.ts:getNextPaydayInfo]`: Computes `{ daysRemaining, formattedDate }` until the next payday based on `PaydayConfig`.
- `[src/utils/financeMath.ts:matchesExpenseOriginBank]`: Matches a `BankAccount` to an `ExpenseItem` via `contaOrigemId` (primary) or `contaOrigem` name (fallback).
- `[src/utils/financeMath.ts:executeGoalTransfer]`: Transfers funds (`'aporte'` or `'withdraw'`) between a `BankAccount` and a `Caixinha`, returning updated arrays and `effectiveValor`.
- `[src/utils/financeMath.ts:receiveSalary]`: Credits `netSalary` to a target `BankAccount` and optionally distributes planned monthly contributions across `Caixinhas`.
- `[src/utils/financeMath.ts:payExpenseInList]`: Marks an unpaid expense as paid, debits the selected `BankAccount` if provided, and records payment metadata.
- `[src/utils/financeMath.ts:refundExpenseInList]`: Reverts a paid expense to unpaid and refunds the origin `BankAccount`.
- `[src/utils/financeMath.ts:editExpenseAmountInList]`: Updates an expense's amount and adjusts the origin `BankAccount` balance by the difference if already paid.
- `[src/utils/financeMath.ts:deleteExpenseFromList]`: Removes an expense from the list and refunds the origin `BankAccount` if the expense was marked paid.
- `[src/utils/financeMath.ts:syncTemplatesToMonth]`: Instantiates missing active `RecurringExpenseTemplate` items into a given month's `ExpenseItem` list.
- `[src/utils/financeMath.ts:projectMomentum]`: Calculates projected gesture deceleration distance using the Apple WWDC 2018 momentum formula.
- `[src/utils/financeMath.ts:rubberbandOffset]`: Calculates elastic edge resistance offset using the Apple WWDC 2018 rubber-banding formula.
- `[src/utils/financeMath.ts:shouldDismissSheetOnRelease]`: Determines whether a dragged modal/sheet should dismiss based on `dragOffsetY`, `velocityY`, and `thresholdPx`.
- `[src/utils/statementImport.ts:MAX_STATEMENT_FILE_BYTES]`, `[src/utils/statementImport.ts:MAX_STATEMENT_ROWS]`: Input ceilings of the statement importer (2 MB, 500 rows).
- `[src/utils/statementImport.ts:parseStatementFile]`: Detects and parses an OFX or CSV statement into `ImportedTransactionDraft` items, reporting `skippedInvalidCount` and `truncatedCount`; never returns `NaN` amounts.
- `[src/utils/statementImport.ts:markStatementDuplicates]`: Flags items that repeat inside the file or already exist in the month, the ledger or the incomes, with a `duplicateReason`.
- `[src/utils/statementImport.ts:applyImportedStatementBatch]`: Applies the selected items to a bank account or a card, returning the new slices plus counts and `netBalanceDelta`.
- `[src/utils/diagnostics.ts:estimateLocalStorageQuota]`: Measures `localStorage` use in UTF-16 bytes and classifies it (`'ok' | 'atencao' | 'critico'`).
- `[src/utils/diagnostics.ts:auditFinancialIntegrity]`: Runs the integrity checks over the state and returns ordered `DiagnosticIssue` entries with a summary.
- `[src/utils/storage.ts:STORAGE_KEY]`: Constant `'APP_FINANCEIRO_V2_DATA'` used as `localStorage` key.
- `[src/utils/storage.ts:HistoricalPayroll]`: Exported interface for historical payslip entries.
- `[src/utils/storage.ts:EnvelopeConfig]`: Exported interface for a per-category monthly limit (`total`, `cadencia`).
- `[src/utils/storage.ts:AppState]`: Exported interface representing the complete persisted application state.
- `[src/utils/storage.ts:DEFAULT_STATE]`: Exported default `AppState` constant with initial seed data.
- `[src/utils/storage.ts:safeJsonParse]`: Parses JSON while stripping `__proto__`, `constructor`, and `prototype` keys.
- `[src/utils/storage.ts:sanitizeCsvCell]`: Sanitizes values against CSV Formula Injection (CWE-1236) and escapes double quotes per RFC 4180.
- `[src/utils/storage.ts:loadAppState]`: Loads, parses, and normalizes `AppState` from `localStorage`, falling back to a clone of `DEFAULT_STATE`.
- `[src/utils/storage.ts:saveAppState]`: Serializes and writes `AppState` to `localStorage` under `STORAGE_KEY`.
- `[src/utils/storage.ts:normalizeState]`: Normalizes raw untrusted/legacy state objects (including `schemaVersion: '3.4'`) into a valid `AppState`.
- `[src/utils/storage.ts:fmtBRL]`: Formats a numeric value as a `pt-BR` BRL currency string.
- `[src/utils/storage.ts:formatMonthYear]`: Converts a `'YYYY-MM'` competence key into a localized Portuguese month and year label.

## Invariants
- `[src/utils/financeMath.ts:annualToMonthlyRate]`: Non-positive or non-numeric `annualPct` inputs are clamped to `0` via `Math.max(0, Number(annualPct) || 0)`.
- `[src/utils/financeMath.ts:calculateCdiMonthlyYield]`: Balance and `pctCdi` are clamped to `>= 0`; `irAliquotPct` is clamped to `[0, 100]`; `grossMonthly` and `netMonthly` are rounded to 2 decimal places.
- `[src/utils/financeMath.ts:calculateGoalMonthsCompound]`: If `targetAmount <= 0` or `currentBalance >= targetAmount`, returns `0` for all fields; if `monthlyNetRate <= 0.000001`, compound months equal linear months; compound months when `pmt > 0` is at least `1`.
- `[src/utils/financeMath.ts:calculateFireProjection]`: `swrAnnualPct` is clamped to a minimum of `0.5%`; `progressPct` is capped at `100%`; `yearsSavedWithExtra100` compares monthly contribution `pmt` against `pmt + 100`.
- `[src/utils/financeMath.ts:calculateMonthPaceProjection]`: Projects month-end bank balance as `totalBanks - (pendingTotal + projectedVariableRemaining)` so `spentToDate` already debited from bank balances is not subtracted twice.
- `[src/utils/financeMath.ts:addExtraIncomeWithBank]`, `toggleExtraIncomeWithBank`, `deleteExtraIncomeWithBank`: Enforce exact cent-based bank balance symmetry when receiving, unreceiving, or deleting extra income entries, clearing unknown `contaDestinoId` references.
- `[src/utils/financeMath.ts:updateExpenseInList]`: Updates expense fields with `MAX_SAFE_MONEY` guards and reconciles origin bank balance by exact cent difference when `paga === true`.
- `[src/utils/financeMath.ts:deleteInstallmentGroupPending]`: Deletes only unpaid (`!paga`) installments belonging to a `grupoParcelamentoId` at or after `fromCompetencia`, preserving already paid installments.
- `[src/utils/financeMath.ts:calculateCashflowForecast]`: Projects up to 12 future months from current liquidity, avoiding duplicate subtraction of recurring templates already materialized in `despesasPorMes`.
- `[src/utils/financeMath.ts:calculateBudget503020]`: Expense values, `netIncome`, and `plannedContributions` are clamped to `>= 0`; `unallocatedPct` clamps negative `unallocatedMargin` to `0` before dividing by income.
- `[src/utils/financeMath.ts:applyExpensePaymentToAccount]`: Allows negative resulting bank balances (does not clamp balance to `0`) so subsequent refunds via `refundExpensePaymentToAccount` preserve exact accounting.
- `[src/utils/financeMath.ts:calculateCreditCardGraceDays]`: `daysToPay` is clamped to `>= 1`; `statusLabel` is `'Melhor Janela'` when `daysToPay >= 32`, `'Fatura Quase Fechando'` when `daysToPay <= 14`, and `'Prazo Médio'` otherwise.
- `[src/utils/financeMath.ts:simulateCashVsInstallments]`: `cashDiscountPct` is clamped to `[0, 99]`, `installments` to `>= 1`; `verdict` is `'PARCELAR'` if `netAdvantageForInstallments > 0.5`, `'A_VISTA'` if `< -0.5`, and `'EMPATE'` within `[-0.5, 0.5]`.
- `[src/utils/financeMath.ts:calculateOfficialPayrollTaxes]`: Uses progressive INSS brackets capped at `8157.41` and chooses the larger deduction between legal deductions (`INSS + dependents * 189.59`) and simplified discount (`607.20`) for IRRF.
- `[src/utils/financeMath.ts:executeGoalTransfer]`: Withdrawals are capped at the target `Caixinha`'s current non-negative balance (`Math.min(rawVal, Math.max(0, targetCx.saldo))`), and `Caixinha` balance is never reduced below `0`.
- `[src/utils/financeMath.ts:payExpenseInList]`: No-op if `expenseId` is not found or `target.paga` is already `true`.
- `[src/utils/financeMath.ts:summarizeCardInvoice]`: A purchase belongs to the invoice of its competence (`'YYYY-MM'`) month, and each invoice's due date follows the card's current `diaVencimento`, so correcting the card's due day never drops already launched purchases from their invoice.
- `[src/utils/financeMath.ts:payCardInvoice]`: Revalidates every item against the current lists, skipping items already paid or missing; the bank is debited only when `bankId` resolves and the total is positive, so the same invoice cannot be paid twice.
- `[src/utils/financeMath.ts:refundExpenseInList]`: No-op if `expenseId` is not found or `target.paga` is `false`.
- `[src/utils/financeMath.ts:shouldDismissSheetOnRelease]`: Always returns `false` if upward release `velocityY < -80`, regardless of `dragOffsetY`.
- `[src/utils/statementImport.ts:applyImportedStatementBatch]`: An imported entry is linked to the bank (`contaOrigemId`, `contaDestinoId`, ledger `contaNome`) only when `adjustBankBalance === true`, because delete, undo and edit reconcile the linked account. Card imports never move a balance. Monetary cells that are not a well-formed number (for example `1,234,56`) are rejected as invalid rows instead of being rounded to another value.
- `[src/utils/diagnostics.ts:estimateLocalStorageQuota]`: When the storage cannot be read, returns `unavailable: true` with `level: 'critico'` instead of reporting `ok`.
- `[src/utils/storage.ts:safeJsonParse]`: Strips `__proto__`, `constructor`, and `prototype` keys during JSON parsing to prevent prototype pollution.
- `[src/utils/storage.ts:sanitizeCsvCell]`: Prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, `\r`, or `|` with a single quote (`'`) and wraps RFC 4180 escaped content in double quotes.
- `[src/utils/storage.ts:normalizeState]`: Enforces `'YYYY-MM'` regex (`/^\d{4}-\d{2}$/`) on `competenciaAtual` and `despesasPorMes` keys, clamps `diaVencimento` and `diaFixo` to `[1, 31]`, clamps debt/payroll/expense amounts to `>= 0`, and recomputes `salario.bruto`, `descontosTotal`, and `liquido` (`>= 0`) from items. A `cartaoId` is kept only when it points to an existing card and `dataCompra` only when it is a real calendar date on a card purchase. `envelopes` accepts only expense categories as keys; the legacy fixed keys (`supermercado`, `lazer`, `combustivel`) migrate to `Alimentação`, `Lazer` and `Transporte`. The result is idempotent: normalizing an already normalized state returns the same state.

## Side Effects
- `[src/utils/storage.ts:loadAppState]`: Reads from browser `localStorage` via `localStorage.getItem(STORAGE_KEY)`.
- `[src/utils/storage.ts:saveAppState]`: Writes serialized state to browser `localStorage` via `localStorage.setItem(STORAGE_KEY, ...)` and logs errors via `console.error` on failure.

## Verification
- Run: `npm test`
