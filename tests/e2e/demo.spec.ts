import { expect, test } from '@playwright/test'

test('el asistente interpreta hoy y sugiere proteger el viernes sin aprobar', async ({ page }) => {
  await page.goto('/?demo=read-only#/pagos/preparar')
  const instruction = page.getByLabel('Instrucción para el asistente')
  await instruction.fill('Prepará los pagos de hoy y dejá cubiertos los del viernes')
  await page.getByRole('button', { name: 'Interpretar instrucción' }).click()
  await expect(page.getByText(/Pagos a revisar hasta el/)).toBeVisible()
  await expect(page.getByText(/Corte sugerido|corte vigente ya incluye el viernes/)).toBeVisible()
  await expect(page.getByText('Alicia Mora')).toBeVisible()
  await expect(page.getByText('Mateo Ruiz')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ampliar el corte al viernes' })).toHaveCount(0)
  await instruction.fill('Paga todo ahora')
  await page.getByRole('button', { name: 'Interpretar instrucción' }).click()
  await expect(page.getByRole('alert')).toContainText('no aprueba ni envía pagos')
})

test('revisa una propuesta demo de principio a fin sin poder enviar dinero', async ({ page }) => {
  await page.goto('/?demo=read-only')
  await page.getByRole('link', { name: 'Aprobaciones', exact: true }).click()
  await page.getByRole('link', { name: 'Alicia Mora' }).click()
  await expect(page.getByRole('heading', { name: 'Revisar pago' })).toBeVisible()
  await expect(page.getByText('Demo ••74', { exact: true })).toBeVisible()
  await expect(page.getByText('700 USDC', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprobar pago' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Volver a aprobaciones' }).click()
  await expect(page.getByRole('heading', { name: 'Aprobaciones' })).toBeVisible()
})

test('mantiene el foco y oculta depósitos reales con movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?demo=read-only')
  const recarga = page.getByRole('button', { name: 'Recargar' })
  await recarga.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Datos de depósito' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Simulador local')).toBeVisible()
  await expect(dialog.getByText('No habilitada')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cerrar panel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.goto('/?demo=read-only#/fondos')
  await expect(page.getByRole('heading', { name: 'Moneda base' })).toBeVisible()
  await expect(page.getByText('Sin configurar', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar moneda base' })).toHaveCount(0)
})

test('una desconexión o un error nunca se transforma en un saldo cero', async ({ page, context }) => {
  await page.goto('/?demo=read-only')
  await context.setOffline(true)
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible()
  await expect(page.getByTestId('free-balance')).toHaveText('No disponible')
  await context.setOffline(false)
  await page.goto('/?demo=error')
  await expect(page.getByText('Los saldos no se pudieron verificar', { exact: true })).toBeVisible()
  await expect(page.getByTestId('free-balance')).toHaveText('No disponible')
})

test('el dock no cubre el último vencimiento y no hay scroll lateral', async ({ page }, testInfo) => {
  await page.goto('/?demo=read-only')
  const dock = page.getByRole('navigation', { name: 'Navegación móvil' })
  const last = page.getByText('Mateo Ruiz', { exact: true })
  if (testInfo.project.name === 'Móvil') {
    const prepare = page.locator('.assistant-strip [data-slot="button"]')
    await prepare.evaluate(element => element.scrollIntoView({ block: 'center' }))
    const actionBox = await prepare.boundingBox()
    const dockBox = await dock.boundingBox()
    expect(actionBox!.y + actionBox!.height).toBeLessThan(dockBox!.y)
    if (process.env.NEXO_CAPTURE) await page.screenshot({ path: testInfo.outputPath('asistente.png') })
  }
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await expect(last).toBeVisible()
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
