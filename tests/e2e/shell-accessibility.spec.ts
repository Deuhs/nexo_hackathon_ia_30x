import { expect, test } from '@playwright/test'

test.use({ baseURL: 'http://127.0.0.1:5184' })
test.expect.configure({ timeout: 15_000 })

test('el asistente interpreta hoy y sugiere proteger el viernes sin aprobar', async ({ page }) => {
  await page.goto('/#/pagos/preparar')
  const instruction = page.getByLabel('Instrucción para el asistente')
  await instruction.fill('Prepará los pagos de hoy y dejá cubiertos los del viernes')
  await page.getByRole('button', { name: 'Interpretar instrucción' }).click()
  await expect(page.getByText(/Pagos a revisar hasta el/)).toBeVisible()
  await expect(page.getByText(/Corte sugerido|corte vigente ya incluye el viernes/)).toBeVisible()
  await expect(page.getByText('Alicia Mora')).toBeVisible()
  await instruction.fill('Paga todo ahora')
  await page.getByRole('button', { name: 'Interpretar instrucción' }).click()
  await expect(page.getByRole('alert')).toContainText('no aprueba ni envía pagos')
})

test('mantiene el foco y oculta depósitos reales con movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const recarga = page.getByRole('button', { name: 'Recargar' })
  await recarga.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Recargar fondos' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Iniciar recarga' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cerrar panel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.goto('/#/fondos')
  await expect(page.getByRole('heading', { name: 'Moneda base' })).toBeVisible()
})

test('el dock no cubre el último vencimiento y no hay scroll lateral', async ({ page }, testInfo) => {
  await page.goto('/')
  const dock = page.getByRole('navigation', { name: 'Navegación móvil' })
  const last = page.getByText('Lucía Torres', { exact: true })
  await expect(last).toBeVisible()
  if (testInfo.project.name === 'Móvil') {
    const prepare = page.locator('.assistant-strip [data-slot="button"]')
    await prepare.evaluate(element => element.scrollIntoView({ block: 'center' }))
    const actionBox = await prepare.boundingBox()
    const dockBox = await dock.boundingBox()
    expect(actionBox!.y + actionBox!.height).toBeLessThan(dockBox!.y)
    if (process.env.NEXO_CAPTURE) await page.screenshot({ path: testInfo.outputPath('asistente.png') })
  }
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  if (testInfo.project.name === 'Móvil') {
    const dockBox = await dock.boundingBox()
    const lastBox = await last.boundingBox()
    expect(lastBox!.y + lastBox!.height).toBeLessThan(dockBox!.y)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth))
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const helpBox = await page.getByRole('button', { name: 'Ayuda' }).boundingBox()
    expect(helpBox!.width).toBeGreaterThanOrEqual(48)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})
