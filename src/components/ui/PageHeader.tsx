import React from 'react';

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
  /** Título que recebe o foco quando um controle da página sai da tela. */
  headingRef?: React.Ref<HTMLHeadingElement>;
}

/**
 * Cabeçalho canônico das abas principais, garantindo hierarquia única de <h1>,
 * alinhamento consistente e agrupamento responsivo para ações de topo.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  actions,
  className = '',
  headingRef,
}) => {
  return (
    <header
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`.trim()}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {eyebrow}
          </p>
        )}
        <h1
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
};
