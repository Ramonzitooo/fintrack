import {
  ChevronRight,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  Keyboard,
  Moon,
  Printer,
  Scale,
  Search,
  Shield,
  Sun,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import type { AppTab } from '../utils/navigation';

export type MoreAction = {
  label: string;
  description: string;
  icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
};

interface MoreTabProps {
  privacyMode: boolean;
  darkMode: boolean;
  vaultActive: boolean;
  installAction?: MoreAction | null;
  onNavigate: (tab: AppTab) => void;
  onOpenQuick: () => void;
  onTogglePrivacy: () => void;
  onToggleTheme: () => void;
  onOpenVault: () => void;
  onOpenBackup: () => void;
  onOpenImportStatement?: () => void;
  onPrintReport?: () => void;
  onOpenShortcuts?: () => void;
}

export function MoreTab({
  privacyMode,
  darkMode,
  vaultActive,
  installAction = null,
  onNavigate,
  onOpenQuick,
  onTogglePrivacy,
  onToggleTheme,
  onOpenVault,
  onOpenBackup,
  onOpenImportStatement,
  onPrintReport,
  onOpenShortcuts,
}: MoreTabProps) {
  const sections: ReadonlyArray<{
    id: AppTab;
    label: string;
    description: string;
    icon: LucideIcon;
  }> = [
    {
      id: 'contracheque',
      label: 'Contracheque',
      description: 'Renda, descontos e histórico salarial.',
      icon: FileText,
    },
    {
      id: 'impostos',
      label: 'Impostos (RTC)',
      description: 'Simulações e documentos fiscais locais.',
      icon: Scale,
    },
    {
      id: 'diagnostico',
      label: 'Diagnóstico & Auditoria',
      description: 'Verifique a integridade e a segurança do app.',
      icon: ClipboardCheck,
    },
  ];

  const actions: MoreAction[] = [
    ...(installAction ? [installAction] : []),
    {
      label: 'Lançamento Rápido',
      description: 'Abra a busca e os comandos do app.',
      icon: Search,
      onClick: onOpenQuick,
    },
    {
      label: privacyMode ? 'Revelar saldos' : 'Ocultar saldos',
      description: privacyMode ? 'Os valores estão ocultos.' : 'Oculte os valores na tela.',
      icon: privacyMode ? EyeOff : Eye,
      onClick: onTogglePrivacy,
      pressed: privacyMode,
    },
    {
      label: 'Tema claro ou escuro',
      description: darkMode ? 'Tema escuro ativado.' : 'Tema claro ativado.',
      icon: darkMode ? Sun : Moon,
      onClick: onToggleTheme,
      pressed: darkMode,
    },
    {
      label: 'Cofre Zero-Knowledge',
      description: vaultActive ? 'A proteção local está ativada.' : 'Configure a proteção local dos dados.',
      icon: Shield,
      onClick: onOpenVault,
    },
    {
      label: 'Backup e Dados',
      description: 'Exporte, importe ou restaure seus dados.',
      icon: Download,
      onClick: onOpenBackup,
    },
    ...(onOpenImportStatement
      ? [
          {
            label: 'Importar Extrato (OFX / CSV)',
            description: 'Leia extratos bancários e faturas 100% offline.',
            icon: Upload,
            onClick: onOpenImportStatement,
          },
        ]
      : []),
    ...(onPrintReport
      ? [
          {
            label: 'Imprimir Relatório do Mês',
            description: 'Gere uma versão limpa ou salve em PDF offline.',
            icon: Printer,
            onClick: onPrintReport,
          },
        ]
      : []),
    ...(onOpenShortcuts
      ? [
          {
            label: 'Atalhos de Teclado',
            description: 'Consulte as teclas rápidas disponíveis (tecla ?).',
            icon: Keyboard,
            onClick: onOpenShortcuts,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 pb-4">
      <header className="space-y-1.5">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Mais
        </h1>
        <p className="max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Outras áreas, ferramentas e preferências do FinTrack.
        </p>
      </header>

      <section aria-labelledby="more-sections-title" className="space-y-2.5">
        <h2 id="more-sections-title" className="text-sm font-bold text-slate-800 dark:text-slate-200">
          Seções
        </h2>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {sections.map(({ id, label, description, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className="flex min-h-[64px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 dark:hover:bg-slate-800/70"
            >
              <Icon className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {description}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="more-tools-title" className="space-y-2.5">
        <h2 id="more-tools-title" className="text-sm font-bold text-slate-800 dark:text-slate-200">
          Ferramentas e preferências
        </h2>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {actions.map(({ label, description, icon: Icon, onClick, pressed }) => (
            <button
              key={label}
              type="button"
              aria-pressed={pressed}
              onClick={onClick}
              className="flex min-h-[64px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 dark:hover:bg-slate-800/70"
            >
              <Icon className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {description}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
