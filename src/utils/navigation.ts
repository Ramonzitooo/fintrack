export const APP_TAB_IDS = [
  'visao-geral',
  'bancos',
  'caixinhas',
  'contracheque',
  'cartoes',
  'despesas',
  'impostos',
  'diagnostico',
  'mais',
] as const;

export type AppTab = (typeof APP_TAB_IDS)[number];
export type MobileDestination = 'hoje' | 'gastos' | 'planejar' | 'patrimonio' | 'mais';

export const DEFAULT_TAB_BY_DESTINATION = {
  hoje: 'visao-geral',
  gastos: 'despesas',
  planejar: 'caixinhas',
  patrimonio: 'bancos',
  mais: 'mais',
} as const satisfies Record<MobileDestination, AppTab>;

export const MOBILE_DESTINATION_BY_TAB = {
  'visao-geral': 'hoje',
  bancos: 'patrimonio',
  caixinhas: 'planejar',
  contracheque: 'mais',
  cartoes: 'gastos',
  despesas: 'gastos',
  impostos: 'mais',
  diagnostico: 'mais',
  mais: 'mais',
} as const satisfies Record<AppTab, MobileDestination>;

export const getMobileDestination = (tab: string): MobileDestination | null => {
  if (!Object.hasOwn(MOBILE_DESTINATION_BY_TAB, tab)) return null;
  return MOBILE_DESTINATION_BY_TAB[tab as AppTab];
};

export const resolveMobileTab = (
  destination: MobileDestination,
  activeTab: string,
  lastTabs: Readonly<Record<MobileDestination, AppTab>>
): AppTab => {
  if (getMobileDestination(activeTab) === destination) {
    return DEFAULT_TAB_BY_DESTINATION[destination];
  }
  return lastTabs[destination];
};
