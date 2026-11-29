import { expect, test } from '@playwright/test'
import type { AssistantRequest } from '../../src/lib/assistant-contract'

test.use({ baseURL: 'http://127.0.0.1:5184' })
test.expect.configure({ timeout: 15_000 })

test('la burbuja conserva el contexto y deja la preparación manual al fallar el webhook', async ({ page }, testInfo) => {
  const requests: AssistantRequest[] = []
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.route('**/api/assistant/status', route => route.fulfill({ json: { status: 'ready' } }))
  await page.route('**/api/assistant/messages', async route => {
    const request = route.request().postDataJSON() as AssistantRequest
    requests.push(request)
    if (requests.length === 3) return route.fulfill({ status: 502, json: { error: 'invalid_response' } })
    const ends = [request.calendar.today, request.calendar.tomorrow]
    await route.fulfill({ json: {
      version: 1, request_id: request.request_id, intent: 'review_payments', due_from: null,
      due_through: ends[requests.length - 1], protect_through: request.calendar.friday,
      person_ref: null, currency: null, needs: null,
    } })
  })
  await page.goto('/')
  const bubble = page.getByRole('button', { name: 'Asistente de pagos', exact: true })
  await expect(bubble).toBeVisible({ timeout: 20_000 })
  if (process.env.NEXO_CAPTURE && testInfo.project.name === 'PC') {
    await page.screenshot({ path: testInfo.outputPath('burbuja.png') })
  }
  await bubble.click()
  const dialog = page.getByRole('dialog', { name: 'Asistente de pagos' })
  const input = dialog.getByRole('textbox', { name: 'Mensaje' })
  const send = dialog.getByRole('button', { name: 'Enviar mensaje' })
  await input.fill('Muéstrame qué tengo pendiente sin tocar la reserva del viernes')
  await send.click()
  await expect(dialog.getByText('Alicia Mora', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /aprobar/i })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(bubble).toBeFocused()
  await bubble.click()
  await input.fill('¿Y mañana?')
  await send.click()
  await expect(dialog.getByRole('log')).toContainText('¿Y mañana?')
  await expect.poll(() => requests[1]?.context.previous?.intent).toBe('review_payments')
  expect(requests[0]?.context.previous).toBeNull()
  await expect(dialog.getByText('Consultando…', { exact: true })).toBeHidden()
  if (process.env.NEXO_CAPTURE) await page.screenshot({ path: testInfo.outputPath('chat-de-pagos.png') })
  await input.fill('Revisa este pedido de nuevo')
  await send.click()
  await expect(dialog.getByRole('alert')).toContainText('No pudimos consultar')
  await dialog.getByRole('link', { name: 'Preparar manualmente' }).click()
  await expect(page.getByRole('heading', { name: 'Preparar pagos', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver pagos de hoy' })).toBeVisible()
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
