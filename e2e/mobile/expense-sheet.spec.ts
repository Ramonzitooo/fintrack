import { expect, test, type Page } from '@playwright/test';
import { createDemoSampleState, STORAGE_KEY } from '../../src/utils/storage';

const openExpenseSheet = async (page: Page) => {
  const fixture = createDemoSampleState();
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  await page.getByRole('button', { name: 'Registrar novo gasto', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#exp-desc')).toBeVisible();
};

const markScrollContainer = async (page: Page) => {
  const footer = page.getByRole('dialog').getByRole('button', { name: 'Registrar Gasto', exact: true }).locator('..');
  const result = await footer.evaluate((footerNode) => {
    const description = document.querySelector('#exp-desc');
    if (!description) throw new Error('Campo de descrição não encontrado.');

    let ancestor = description.parentElement;
    while (ancestor && ancestor !== document.body) {
      if (/(auto|scroll|overlay)/.test(getComputedStyle(ancestor).overflowY)) break;
      ancestor = ancestor.parentElement;
    }

    if (!ancestor || ancestor === document.body) {
      return { found: false, containsFooter: false };
    }

    ancestor.setAttribute('data-expense-scroll-container', 'true');
    return { found: true, containsFooter: ancestor.contains(footerNode) };
  });

  expect(result.found, 'O formulário deve ter um ancestral rolável.').toBe(true);
  return { footer, containsFooter: result.containsFooter };
};

test.beforeEach(async ({ page }) => {
  await openExpenseSheet(page);
});

test('SHEET-01: CTA fica integralmente visível, clicável e com 48 px', async ({ page }) => {
  const submit = page.getByRole('dialog').getByRole('button', { name: 'Registrar Gasto', exact: true });
  const box = await submit.boundingBox();
  const viewport = page.viewportSize();

  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect.soft(box!.height, 'O CTA deve ter pelo menos 48 px de altura.').toBeGreaterThanOrEqual(48);
  expect.soft(box!.y, 'O topo do CTA deve estar dentro da viewport.').toBeGreaterThanOrEqual(0);
  expect
    .soft(box!.y + box!.height, 'A base do CTA deve estar dentro da viewport.')
    .toBeLessThanOrEqual(viewport!.height);

  if (box!.y >= 0 && box!.y + box!.height <= viewport!.height) {
    const hitTarget = await submit.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return Boolean(target && (target === node || node.contains(target)));
    });
    expect(hitTarget, 'O centro do CTA não pode estar encoberto.').toBe(true);
  }
});

test('SHEET-02: somente o corpo rola e o rodapé permanece fixo', async ({ page }) => {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Viewport móvel não configurada.');
  await page.setViewportSize({ width: viewport.width, height: 640 });
  await page.locator('.apple-glass-sheet').evaluate(async (node) => {
    let previousTop = node.getBoundingClientRect().top;
    let stableFrames = 0;
    await new Promise<void>((resolve) => {
      const checkPosition = () => {
        const currentTop = node.getBoundingClientRect().top;
        stableFrames = Math.abs(currentTop - previousTop) < 0.01 ? stableFrames + 1 : 0;
        previousTop = currentTop;
        if (stableFrames >= 3) {
          resolve();
        } else {
          requestAnimationFrame(checkPosition);
        }
      };
      requestAnimationFrame(checkPosition);
    });
  });

  const { footer, containsFooter } = await markScrollContainer(page);
  expect(containsFooter, 'O rodapé não pode pertencer ao contêiner rolável.').toBe(false);

  const scroller = page.locator('[data-expense-scroll-container]');
  const footerBefore = await footer.boundingBox();
  expect(footerBefore).not.toBeNull();

  await scroller.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await expect.poll(() => scroller.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await page.locator('label[for="exp-paga"]').scrollIntoViewIfNeeded();

  const footerAfter = await footer.boundingBox();
  const paidLabel = await page.locator('label[for="exp-paga"]').boundingBox();
  expect(footerAfter).not.toBeNull();
  expect(paidLabel).not.toBeNull();
  expect(footerAfter!.y, 'O rodapé deve permanecer na mesma posição.').toBeCloseTo(footerBefore!.y, 1);
  expect(
    paidLabel!.y + paidLabel!.height,
    'O último controle deve poder ficar acima do rodapé, sem encobrimento.'
  ).toBeLessThanOrEqual(footerAfter!.y);

  const horizontal = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(horizontal.document).toBeLessThanOrEqual(horizontal.viewport);
  expect(horizontal.body).toBeLessThanOrEqual(horizontal.viewport);
  const scrollerWidth = await scroller.evaluate((node) => ({
    content: node.scrollWidth,
    visible: node.clientWidth,
  }));
  expect(scrollerWidth.content).toBeLessThanOrEqual(scrollerWidth.visible);
});

test('SHEET-03: Tab e Shift+Tab permanecem contidos no diálogo', async ({ page }) => {
  const close = page.getByRole('button', { name: 'Fechar janela', exact: true });
  const submit = page.getByRole('dialog').getByRole('button', { name: 'Registrar Gasto', exact: true });

  await submit.focus();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();

  await close.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(submit).toBeFocused();
});

test('SHEET-04: Escape fecha e devolve o foco ao acionador', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Registrar novo gasto', exact: true });
  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeVisible();
  await expect(trigger).toBeFocused();
});

test('SHEET-05: Cancelar Lançamento fecha e devolve o foco ao acionador', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Registrar novo gasto', exact: true });
  await page.getByRole('button', { name: 'Cancelar Lançamento', exact: true }).click();

  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeVisible();
  await expect(trigger).toBeFocused();
});

test('SHEET-06: cartão de crédito troca o débito imediato pela data da compra', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const hoje = new Date();
  const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

  await expect(dialog.locator('#exp-paga')).toBeVisible();
  await expect(dialog.locator('#exp-dia')).toBeVisible();

  const forma = dialog.getByLabel('Forma de pagamento', { exact: true });
  await forma.selectOption({ label: 'Cartão de crédito: Nubank Ultravioleta' });
  await expect(dialog.locator('#exp-paga')).toHaveCount(0);
  await expect(dialog.locator('#exp-dia')).toHaveCount(0);
  await expect(dialog.locator('#exp-compra')).toHaveValue(hojeIso);
  await expect(dialog.getByText(/Entra na fatura que fecha em/)).toBeVisible();

  await page.fill('#exp-desc', 'Compra na sheet');
  await page.fill('#exp-val', '39,90');
  await dialog.getByRole('button', { name: 'Registrar Compra', exact: true }).click();
  await expect(dialog).toBeHidden();

  const state = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
  const compras = Object.values(state.despesasPorMes)
    .flat()
    .filter((d: { descricao: string }) => d.descricao === 'Compra na sheet');
  expect(compras).toHaveLength(1);
  expect(compras[0]).toMatchObject({ cartaoId: 'card_demo_nubank', paga: false, dataCompra: hojeIso });
});
