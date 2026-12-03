import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_TAB_IDS,
  DEFAULT_TAB_BY_DESTINATION,
  MOBILE_DESTINATION_BY_TAB,
  getMobileDestination,
  resolveMobileTab,
  type AppTab,
  type MobileDestination,
} from './navigation';

const destinations: MobileDestination[] = ['hoje', 'gastos', 'planejar', 'patrimonio', 'mais'];
const lastTabs = { ...DEFAULT_TAB_BY_DESTINATION };

test('navigation map classifica toda tab em exatamente um destino', () => {
  assert.equal(APP_TAB_IDS.length, 9);
  assert.equal(new Set(APP_TAB_IDS).size, APP_TAB_IDS.length);
  assert.deepEqual(Object.keys(MOBILE_DESTINATION_BY_TAB).sort(), [...APP_TAB_IDS].sort());

  for (const tab of APP_TAB_IDS) {
    assert.ok(destinations.includes(getMobileDestination(tab)!), `${tab} sem destino`);
  }
});

test('navigation map cobre os grupos principais e ferramentas', () => {
  assert.equal(getMobileDestination('visao-geral'), 'hoje');
  assert.equal(getMobileDestination('despesas'), 'gastos');
  assert.equal(getMobileDestination('cartoes'), 'gastos');
  assert.equal(getMobileDestination('caixinhas'), 'planejar');
  assert.equal(getMobileDestination('bancos'), 'patrimonio');
  assert.equal(getMobileDestination('mais'), 'mais');
  assert.equal(getMobileDestination('contracheque'), 'mais');
  assert.equal(getMobileDestination('impostos'), 'mais');
  assert.equal(getMobileDestination('diagnostico'), 'mais');
  assert.equal(getMobileDestination('backup'), null);
  assert.equal(getMobileDestination('cofre'), null);
  assert.equal(getMobileDestination('privacidade'), null);
  assert.equal(getMobileDestination('tema'), null);
});

test('navigation defaults são válidos e Gastos começa em Despesas', () => {
  assert.deepEqual(Object.keys(DEFAULT_TAB_BY_DESTINATION).sort(), [...destinations].sort());
  assert.equal(DEFAULT_TAB_BY_DESTINATION.gastos, 'despesas');

  for (const destination of destinations) {
    const tab: AppTab = DEFAULT_TAB_BY_DESTINATION[destination];
    assert.equal(getMobileDestination(tab), destination);
  }
});

test('navigation resolve última subseção ao retornar ao grupo', () => {
  const remembered = { ...lastTabs, gastos: 'cartoes' as const, mais: 'contracheque' as const };
  assert.equal(resolveMobileTab('gastos', 'caixinhas', remembered), 'cartoes');
  assert.equal(resolveMobileTab('mais', 'visao-geral', remembered), 'contracheque');
});

test('navigation tocar no grupo já aberto retorna à sua página inicial', () => {
  const remembered = { ...lastTabs, gastos: 'cartoes' as const, mais: 'contracheque' as const };
  assert.equal(resolveMobileTab('gastos', 'cartoes', remembered), 'despesas');
  assert.equal(resolveMobileTab('mais', 'contracheque', remembered), 'mais');
  assert.equal(resolveMobileTab('hoje', 'visao-geral', remembered), 'visao-geral');
});
