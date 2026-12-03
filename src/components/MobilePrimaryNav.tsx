import { motion, useReducedMotion } from 'motion/react';
import { Home, Landmark, MoreHorizontal, PiggyBank, Receipt, type LucideIcon } from 'lucide-react';
import { getMobileDestination, type MobileDestination } from '../utils/navigation';

interface MobilePrimaryNavProps {
  activeTab: string;
  onSelect: (destination: MobileDestination) => void;
}

const destinations: ReadonlyArray<{
  id: MobileDestination;
  label: string;
  icon: LucideIcon;
}> = [
  { id: 'hoje', label: 'Hoje', icon: Home },
  { id: 'gastos', label: 'Gastos', icon: Receipt },
  { id: 'planejar', label: 'Planejar', icon: PiggyBank },
  { id: 'patrimonio', label: 'Patrimônio', icon: Landmark },
  { id: 'mais', label: 'Mais', icon: MoreHorizontal },
];

export function MobilePrimaryNav({ activeTab, onSelect }: MobilePrimaryNavProps) {
  const shouldReduceMotion = useReducedMotion();
  const activeDestination = getMobileDestination(activeTab);

  return (
    <nav
      data-testid="mobile-primary-nav"
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid h-16 grid-cols-5 px-1">
        {destinations.map(({ id, label, icon: Icon }) => {
          const active = activeDestination === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(id)}
              className={`relative flex min-h-[48px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${
                active
                  ? 'text-emerald-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-primary-indicator"
                  initial={false}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', bounce: 0, duration: 0.25 }
                  }
                  className="absolute inset-x-1 inset-y-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60"
                  aria-hidden="true"
                />
              )}
              <Icon className="relative z-10 h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="relative z-10 max-w-full leading-4 tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
