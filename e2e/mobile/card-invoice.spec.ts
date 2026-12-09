import { expect, test } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

test('INVOICE-01: pagar fatura pelo celular mantém o diálogo acessível com alvos de 48 px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fixture = createDemoSampleState();
  fixture.despesasPorMes['2020-03'] = [
    {
      id: 'fat_1',
      moldeId: null,
      descricao: 'Assinatura antiga',
      valor: 250,
      diaVencimento: 17,
      paga: false,
      categoria: 'Assinaturas',
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
      cartaoId: 'card_demo_nubank',
      dataCompra: '2020-02-20',
    },
    {
      id: 'fat_2',
      moldeId: null,
      descricao: 'Compra parcelada',
      valor: 50.5,
      diaVencimento: 17,
      paga: false,
      categoria: 'Lazer',
      dataPagamento: null,
      contaOrigem: null,
      contaOrigemId: null,
      cartaoId: 'card_demo_nubank',
      dataCompra: '2020-02-21',
    },
  ];
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();

  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Gastos', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navegação de Gastos' })
    .getByRole('button', { name: 'Cartões', exact: true })
    .click();

  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  const pagarFatura = cartao.getByRole('button', { name: 'Pagar fatura de Nubank Ultravioleta', exact: true });
  await expect(pagarFatura).toBeVisible();
  const acionador = await pagarFatura.boundingBox();
  expect(acionador).not.toBeNull();
  expect(acionador!.height).toBeGreaterThanOrEqual(48);

  await pagarFatura.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.getByRole('heading', { name: 'Pagar fatura do cartão', exact: true })).toBeVisible();

  for (const name of ['Manter Pendente', 'Pagar Fatura', 'Fechar janela']) {
    const box = await dialog.getByRole('button', { name, exact: true }).boundingBox();
    expect(box, `${name} deve ter alvo de 48 px.`).not.toBeNull();
    expect(box!.height, `${name} deve ter pelo menos 48 px de altura.`).toBeGreaterThanOrEqual(48);
  }

  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(pagarFatura).toBeFocused();
});

test('INVOICE-02: compra no cartão pelo celular mantém alvos de 48 px e rótulo coerente', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fixture = createDemoSampleState();
  await page.addInitScript(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem('FINTRACK_PRIVACIDADE', '0');
      localStorage.setItem('FINTRACK_M3_THEME', 'light');
    },
    { key: STORAGE_KEY, state: fixture }
  );
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();

  await page.getByTestId('mobile-primary-nav').getByRole('button', { name: 'Gastos', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navegação de Gastos' })
    .getByRole('button', { name: 'Cartões', exact: true })
    .click();

  const cartao = page.locator('#tabpanel-cartoes').getByTestId('card-item').first();
  const registrarCompra = cartao.getByRole('button', { name: 'Registrar Compra no Cartão', exact: true });
  await registrarCompra.scrollIntoViewIfNeeded();
  const acionador = await registrarCompra.boundingBox();
  expect(acionador).not.toBeNull();
  expect(acionador!.height).toBeGreaterThanOrEqual(48);

  await registrarCompra.click();
  const dialog = page.getByRole('dialog');
  const forma = dialog.getByLabel('Forma de pagamento', { exact: true });
  await expect(forma).toHaveValue('card_demo_nubank');
  for (const campo of [forma, dialog.locator('#exp-compra')]) {
    const box = await campo.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }

  // O título e o botão de envio falam a mesma língua
  await expect(dialog.getByRole('heading', { name: 'Registrar Compra no Cartão', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Registrar Compra', exact: true })).toBeVisible();
});
