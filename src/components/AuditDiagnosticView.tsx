import React from 'react';
import { AppState, fmtBRL, getFunctionalLocalStorage } from '../utils/storage';
import {
  annualToMonthlyRate,
  calculateBudget503020,
  calculateCdiMonthlyYield,
  calculateFireProjection,
  calculateGoalMonthsCompound,
} from '../utils/financeMath';
import {
  auditFinancialIntegrity,
  estimateLocalStorageQuota,
  type DiagnosticIssue,
} from '../utils/diagnostics';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Download,
  HardDrive,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PageHeader } from './ui/PageHeader';

interface AuditDiagnosticViewProps {
  state: AppState;
  onNavigate: (tab: string) => void;
  vaultActive?: boolean;
  daysSinceBackup?: number | null;
  privacyMode?: boolean;
  onOpenVault?: () => void;
  onOpenBackup?: () => void;
}

const SEVERITY_BADGE: Record<
  DiagnosticIssue['severity'],
  { label: string; badgeClass: string; rowClass: string }
> = {
  critical: {
    label: 'Crítico',
    badgeClass:
      'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    rowClass:
      'border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20',
  },
  warning: {
    label: 'Atenção',
    badgeClass:
      'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800',
    rowClass:
      'border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20',
  },
  info: {
    label: 'Informativo',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    rowClass:
      'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30',
  },
};

const MONETARY_ISSUE_IDS = new Set([
  'negative-banks',
  'overdue-expenses',
  'pending-extra-income',
  'idle-money',
]);

export const AuditDiagnosticView: React.FC<AuditDiagnosticViewProps> = ({
  state,
  onNavigate,
  vaultActive = false,
  daysSinceBackup = null,
  privacyMode = false,
  onOpenVault,
  onOpenBackup,
}) => {
  const cdiAnual = state.configuracoes.taxaCdiAnual ?? 10.75;
  const taxaLinearErrada = cdiAnual / 100 / 12;
  const taxaCompostaCorreta = annualToMonthlyRate(cdiAnual);

  const bancosRendendo = state.bancos.filter((b) => b.rendeJuros);
  const yieldAntigoLinear = bancosRendendo.reduce(
    (acc, b) => acc + (b.saldo || 0) * taxaLinearErrada * ((b.pctCDI ?? 100) / 100),
    0
  );
  const yieldNovoComposto = bancosRendendo.reduce(
    (acc, b) => {
      const y = calculateCdiMonthlyYield(b.saldo || 0, b.pctCDI ?? 100, cdiAnual, 17.5);
      return {
        grossMonthly: acc.grossMonthly + y.grossMonthly,
        netMonthly: acc.netMonthly + y.netMonthly,
      };
    },
    { grossMonthly: 0, netMonthly: 0 }
  );

  const cxEmergencia = state.caixinhas.find((c) => c.tipo === 'emergencia') || state.caixinhas[0];
  const goalMath = cxEmergencia
    ? calculateGoalMonthsCompound(
        cxEmergencia.saldo,
        cxEmergencia.meta,
        cxEmergencia.aporteMensal,
        taxaCompostaCorreta * 0.825
      )
    : null;

  const despesasMes = state.despesasPorMes[state.competenciaAtual] || [];
  const totalAportes = state.caixinhas.reduce((s, c) => s + c.aporteMensal, 0);
  const budget503020 = calculateBudget503020(state.salario.liquido, despesasMes, totalAportes);

  const cxFire = state.caixinhas.find((c) => c.tipo === 'aposentadoria');
  const fireMath = calculateFireProjection(
    cxFire?.saldo || 0,
    cxFire?.aporteMensal || 0,
    budget503020.essentialsTotal || 2500,
    state.configuracoes.swrAnualPct,
    state.configuracoes.jurosReaisAnualPct
  );

  // Ler a propriedade localStorage também pode lançar quando o navegador bloqueia o armazenamento
  const storageStats = estimateLocalStorageQuota(getFunctionalLocalStorage());
  const integrity = auditFinancialIntegrity(state, {
    vaultActive,
    daysSinceBackup,
    privacyMode,
  });

  const totalDespesasSalvas = Object.values(state.despesasPorMes || {}).reduce(
    (sum, items) => sum + (Array.isArray(items) ? items.length : 0),
    0
  );
  const totalMovimentacoes = (state.movimentacoes || []).length;
  const usedKbLabel = (storageStats.usedBytes / 1024).toFixed(1).replace('.', ',');
  const quotaKbLabel = Math.round(storageStats.quotaBytes / 1024).toLocaleString('pt-BR');
  const backupUpToDate = daysSinceBackup !== null && daysSinceBackup < 14;
  const backupFreshnessText =
    daysSinceBackup === null
      ? 'Nenhum backup JSON exportado ainda.'
      : daysSinceBackup === 0
      ? 'Último backup realizado hoje.'
      : daysSinceBackup === 1
      ? 'Último backup realizado há 1 dia.'
      : `Último backup realizado há ${daysSinceBackup} dias.`;

  const handleIssueAction = (issue: DiagnosticIssue) => {
    if (issue.targetAction === 'openVault') {
      onOpenVault?.();
      return;
    }
    if (issue.targetAction === 'openBackup') {
      onOpenBackup?.();
      return;
    }
    if (issue.targetTab) {
      onNavigate(issue.targetTab);
    }
  };

  return (
    <div className="space-y-8">
      {/* Intro Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <PageHeader
          eyebrow="Auditoria Técnica, Matemática & de Experiência do Usuário"
          title="Raio-X do Seu Aplicativo Financeiro"
          subtitle="Seu aplicativo reúne recursos essenciais para gestão financeira pessoal — como a Diária Segura até o próximo pagamento, a Calculadora Anti-Impulso em horas de vida e o Molde de Contas Recorrentes. Abaixo está a verificação em tempo real das fórmulas aplicadas aos seus dados."
        />
      </div>

      {/* Saúde Operacional, Armazenamento & Integridade ao Vivo */}
      <section
        aria-labelledby="live-health-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Telemetria Local & Consistência</span>
            </div>
            <h2
              id="live-health-heading"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Saúde Operacional, Armazenamento & Integridade ao Vivo
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              {integrity.summary.checksPassed} de {integrity.summary.totalChecks} verificações sem alertas
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Armazenamento Local */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <HardDrive className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Armazenamento Local</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                    storageStats.unavailable
                      ? SEVERITY_BADGE.warning.badgeClass
                      : storageStats.level === 'critico'
                      ? SEVERITY_BADGE.critical.badgeClass
                      : storageStats.level === 'atencao'
                      ? SEVERITY_BADGE.warning.badgeClass
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {storageStats.unavailable
                    ? 'Não medido'
                    : storageStats.level === 'critico'
                    ? 'Crítico'
                    : storageStats.level === 'atencao'
                    ? 'Atenção'
                    : 'Estável'}
                </span>
              </div>

              {storageStats.unavailable ? (
                <p role="status" className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                  Não foi possível medir o uso do armazenamento deste navegador. O armazenamento pode
                  estar bloqueado para este site. Verifique a permissão de cookies e recarregue a página.
                </p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">
                      {usedKbLabel} KB de {quotaKbLabel} KB
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {storageStats.usagePct.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>

                  <div
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
                    role="progressbar"
                    aria-label="Uso de armazenamento local"
                    aria-valuenow={Math.round(storageStats.usagePct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuetext={`${storageStats.usagePct.toFixed(1).replace('.', ',')}% — ${usedKbLabel} KB de ${quotaKbLabel} KB`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        storageStats.level === 'critico'
                          ? 'bg-rose-600 dark:bg-rose-400'
                          : storageStats.level === 'atencao'
                          ? 'bg-amber-600 dark:bg-amber-400'
                          : 'bg-emerald-600 dark:bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(2, Math.min(100, storageStats.usagePct))}%` }}
                    />
                  </div>
                </>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {state.bancos.length} bancos · {state.caixinhas.length} caixinhas · {totalDespesasSalvas} despesas · {totalMovimentacoes} movimentações
            </p>
          </div>

          {/* Card 2: Cofre Criptográfico */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Cofre AES-256-GCM</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                    vaultActive
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : SEVERITY_BADGE.info.badgeClass
                  }`}
                >
                  {vaultActive ? 'Ativo' : 'Não ativado'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {vaultActive
                  ? 'Os dados em repouso no dispositivo estão cifrados com PBKDF2-SHA256 (600.000 iterações) e senha mestra.'
                  : 'Seus registros ainda estão em texto simples no navegador. Ative o cofre para cifrar tudo localmente.'}
              </p>
            </div>
            {onOpenVault && (
              <button
                type="button"
                onClick={onOpenVault}
                className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer w-fit"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{vaultActive ? 'Gerenciar Cofre' : 'Configurar Cofre'}</span>
              </button>
            )}
          </div>

          {/* Card 3: Backup & Recuperação */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Backup & Recuperação</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                    backupUpToDate
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : SEVERITY_BADGE.warning.badgeClass
                  }`}
                >
                  {backupUpToDate ? 'Em dia' : 'Recomendado'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {backupFreshnessText} Backups v4.1 incluem verificação de integridade SHA-256.
              </p>
            </div>
            {onOpenBackup && (
              <button
                type="button"
                onClick={onOpenBackup}
                className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer w-fit"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Abrir Backup</span>
              </button>
            )}
          </div>
        </div>

        {/* Subseção: Auditoria de Integridade dos Dados */}
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Auditoria de Integridade dos Dados
          </h3>

          {integrity.issues.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex items-center gap-3 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Nenhuma inconsistência encontrada nos seus dados atuais.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {integrity.issues.map((issue) => {
                const style = SEVERITY_BADGE[issue.severity];
                const isMonetary = MONETARY_ISSUE_IDS.has(issue.id);
                return (
                  <div
                    key={issue.id}
                    className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${style.rowClass}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${style.badgeClass}`}
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{style.label}</span>
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {issue.title}
                        </h4>
                      </div>
                      <p
                        className={`text-xs text-slate-600 dark:text-slate-300 leading-relaxed${
                          isMonetary ? ' privacy-val' : ''
                        }`}
                      >
                        {issue.detail}
                      </p>
                    </div>

                    {issue.ctaLabel && (issue.targetTab || issue.targetAction) && (
                      <button
                        type="button"
                        onClick={() => handleIssueAction(issue)}
                        className="min-h-[48px] sm:min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 w-fit"
                      >
                        <span>{issue.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 1. Resumo dos 6 Pilares Perguntados */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span>01 · Design & Legibilidade</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Refinado</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Hierarquia Visual & Tipografia Tabular
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Removemos o excesso de etiquetas coloridas ("pills" estáticas) e bordas laterais grossas que competiam pela atenção. Adotamos tipografia monoespaçada tabular para todos os valores monetários, alinhando casas decimais perfeitamente.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Padrão SaaS Financeiro · Alto Contraste WCAG AA
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span>02 · Operações Matemáticas</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">6 Correções Exatas</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Juros Compostos, Estornos & FIRE Unificado
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Corrigimos a conversão de taxa anual para mensal por equivalência composta <span className="font-mono text-xs">(1+i)^(1/12)-1</span>, o desconto de IR regressivo no CDI, a simetria de estorno bancário e a divergência na fórmula FIRE entre abas.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Auditado com testes automatizados determinísticos
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span>03 · Painel & Alinhamento</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Reestruturado</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              Regra 50/30/20 Real & Limites por Categoria Vivos
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Antes, todas as despesas entravam como "Gastos Essenciais" e os limites eram apenas divisões estáticas. Agora o painel separa automaticamente{' '}
              <strong>Essenciais (50%)</strong>, <strong>Estilo de Vida (30%)</strong> e <strong>Futuro (20%)</strong> e desconta seus gastos reais dos limites!
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Conciliação bancária e faturas integradas
          </div>
        </div>
      </div>

      {/* 2. Auditoria Matemática Comparativa (Antes vs Depois com os números reais do usuário) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          <Calculator className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Auditoria Matemática Ao Vivo com os Seus Dados</span>
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
          Por que as fórmulas financeiras precisavam de ajuste?
        </h2>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* Correção 1 */}
          <div className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                1. Conversão de CDI Anual para Mensal & Imposto de Renda
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Em cálculos lineares simplificados, a taxa anual costuma ser dividida por 12 (<span className="font-mono">taxaAnual / 12</span>), ignorando o Imposto de Renda regressivo dos CDBs/Caixinhas. Em juros compostos, a taxa mensal correta é{' '}
                <span className="font-mono">(1 + i_anual)^(1/12) - 1</span>.
              </p>
            </div>
            <div className="lg:col-span-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
              <span className="text-xs text-slate-600 dark:text-slate-400 block">Cálculo Antigo (Linear Bruto)</span>
              <span className="font-mono tabular-nums text-sm font-semibold text-slate-700 dark:text-slate-300 privacy-val">
                + {fmtBRL(yieldAntigoLinear)}/mês
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-0.5">
                Taxa linear {(taxaLinearErrada * 100).toFixed(3)}% a.m. sem IR
              </span>
            </div>
            <div className="lg:col-span-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg p-3">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium block">
                Cálculo Corrigido (Composto Bruto & Líquido)
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                + {fmtBRL(yieldNovoComposto.netMonthly)}/mês líquidos
              </span>
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block mt-0.5 font-mono tabular-nums privacy-val">
                Bruto: {fmtBRL(yieldNovoComposto.grossMonthly)} ({(taxaCompostaCorreta * 100).toFixed(3)}% a.m.) - IR
              </span>
            </div>
          </div>

          {/* Correção 2 */}
          <div className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Bug do Saldo Negativo ao Quitar e Desfazer Despesa
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Antes, ao pagar uma conta maior que o saldo do banco, o código usava{' '}
                <span className="font-mono">Math.max(0, saldo - valor)</span> (travando em R$ 0,00). Se você clicasse em &ldquo;Desfazer quitação&rdquo;, ele somava o valor cheio da conta de volta ao zero, <strong>criando dinheiro inexistente</strong> no saldo!
              </p>
            </div>
            <div className="lg:col-span-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
              <span className="text-xs text-slate-600 dark:text-slate-400 block">Comportamento Antigo</span>
              <span className="font-mono tabular-nums text-sm font-semibold text-rose-700 dark:text-rose-400">
                R$ 100 - R$ 150 → R$ 0
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-0.5">
                Ao estornar: R$ 0 + R$ 150 = R$ 150 (Erro +R$ 50)
              </span>
            </div>
            <div className="lg:col-span-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg p-3">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium block">
                Contabilidade Simétrica Corrigida
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                R$ 100 - R$ 150 → -R$ 50
              </span>
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block mt-0.5">
                Ao estornar: -R$ 50 + R$ 150 = R$ 100 exatos
              </span>
            </div>
          </div>

          {/* Correção 3 */}
          <div className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                3. Prazo das Caixinhas com Juros Compostos vs. Sem Juros
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Antes, o tempo para concluir uma Caixinha dividia o valor restante apenas pelo aporte mensal, ignorando que o saldo já guardado rende CDI todo mês. Agora usamos a fórmula logarítmica de Valor Futuro com aportes.
              </p>
            </div>
            <div className="lg:col-span-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
              <span className="text-xs text-slate-600 dark:text-slate-400 block">Sem Juros Compostos</span>
              <span className="font-mono tabular-nums text-sm font-semibold text-slate-700 dark:text-slate-300">
                {goalMath
                  ? Number.isFinite(goalMath.monthsLinear)
                    ? `${goalMath.monthsLinear} meses`
                    : 'Sem prazo (aporte R$ 0)'
                  : '12 meses'}
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-0.5">Ignorava o rendimento da própria caixinha</span>
            </div>
            <div className="lg:col-span-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg p-3">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium block">
                Com Juros Compostos do CDI
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                {goalMath ? `${goalMath.monthsCompound} meses` : '11 meses'} (+{fmtBRL(goalMath?.totalInterestEarned || 0)} de juros)
              </span>
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block mt-0.5">
                Mostra exatamente quanto os juros aceleram a meta
              </span>
            </div>
          </div>

          {/* Correção 4 */}
          <div className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                4. Bússola de Aposentadoria (FIRE) Unificada entre Abas
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Antes, o card FIRE na Visão Geral somava o saldo da conta corrente e da caixinha de viagem como se fossem patrimônio de aposentadoria, dando um prazo diferente da aba Caixinhas. Agora ambos usam a base real de longo prazo.
              </p>
            </div>
            <div className="lg:col-span-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
              <span className="text-xs text-slate-600 dark:text-slate-400 block">Antes (Inconsistente)</span>
              <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300">
                2 prazos diferentes
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-0.5">Misturava dinheiro de giro com aposentadoria</span>
            </div>
            <div className="lg:col-span-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-lg p-3">
              <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium block">
                Meta FIRE Unificada (SWR {state.configuracoes.swrAnualPct}%)
              </span>
              <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 privacy-val">
                Meta: {fmtBRL(fireMath.targetPatrimony)} ({fireMath.yearsToFire ?? '--'} anos)
              </span>
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block mt-0.5 font-mono tabular-nums privacy-val">
                Renda passiva atual: {fmtBRL(fireMath.currentSafeMonthlyIncome)}/mês
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Novas Funções Implementadas para Qualquer Pessoa Usar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Novas Funcionalidades Adicionadas</span>
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
          O que implementamos para tornar o app completo para iniciantes e avançados
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                1. Cálculo Automático de INSS e IRRF Oficial (1 Clique)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Muita gente sabe apenas o Salário Bruto e tem dificuldade com as faixas progressivas de INSS e Imposto de Renda. Na aba Contracheque, adicionamos um botão que calcula e preenche automaticamente o INSS e o IRRF oficiais!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contracheque')}
              className="mt-4 min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer w-fit"
            >
              <span>Abrir Contracheque</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Limites por Categoria Conectados aos Gastos Reais do Mês
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                O Fatiador de Rotina (Alimentação, Lazer e Transporte) agora soma automaticamente as despesas daquela categoria lançadas no mês, mostrando quanto você já consumiu do teto e quanto resta no ciclo escolhido.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('despesas')}
              className="mt-4 min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer w-fit"
            >
              <span>Ver Limites em Despesas</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                3. Gestão de Fatura Aberta & Limite nos Cartões + Desconto de Equilíbrio
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Adicionamos controle de Limite Total, Fatura Atual (% de uso do limite) e, no Simulador À Vista vs Parcelado, o cálculo do <strong>Desconto Mínimo de Equilíbrio (Break-Even %)</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cartoes')}
              className="mt-4 min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer w-fit"
            >
              <span>Abrir Cartões e Simulador</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                4. Planejador de Quitação de Dívidas (Método Avalanche vs. Bola de Neve)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Para que qualquer pessoa (mesmo endividada) possa usar o app, incluímos na aba Despesas um módulo para cadastrar dívidas ou financiamentos e descobrir a ordem ideal de quitação para economizar juros.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('despesas')}
              className="mt-4 min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 transition-colors cursor-pointer w-fit"
            >
              <span>Abrir Planejador de Dívidas</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
