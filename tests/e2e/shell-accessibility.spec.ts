import { expect, test } from '@playwright/test'
import type { AssistantRequest } from '../../src/lib/assistant-contract'
import { demo } from './fixtures'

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
      version: 2, request_id: request.request_id, intent: 'review_payments', due_from: null,
      due_through: ends[requests.length - 1], protect_through: request.calendar.friday,
      person_ref: null, currency: null, needs: null, reply: null,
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
  const followup = requests[1]
  expect(followup?.version).toBe(2)
  if (followup?.version === 2) {
    expect(followup.context.history.at(-1)?.text).toBe('Mostré los pagos pendientes de la consulta. Puedes seleccionar uno para ver su cálculo.')
    expect(JSON.stringify(followup.context.history)).not.toContain('400.000')
  }
  await expect(dialog.getByText('Consultando…', { exact: true })).toBeHidden()
  if (process.env.NEXO_CAPTURE) await page.screenshot({ path: testInfo.outputPath('chat-de-pagos.png') })
  await input.fill('Revisa este pedido de nuevo')
  await send.click()
  await expect(dialog.getByRole('alert')).toContainText('No pudimos consultar')
  await dialog.getByRole('link', { name: 'Preparar manualmente' }).click()
  await expect(page.getByRole('heading', { name: 'Preparar pagos', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver pagos de hoy' })).toBeVisible()
})

test('responde al saludo y recuerda a qué pregunta contesta un sí', async ({ page }) => {
  const requests: AssistantRequest[] = []
  const greetings = [
    '¡Hola! Soy el asistente de pagos de Nexo.',
    'Bien, gracias por preguntar. Estoy aquí para ayudarte con tus pagos.',
    '¿Quieres que te muestre los pagos de hoy?',
  ]
  await page.route('**/api/assistant/status', route => route.fulfill({ json: { status: 'ready' } }))
  await page.route('**/api/assistant/messages', route => {
    const request = route.request().postDataJSON() as AssistantRequest
    requests.push(request)
    const index = requests.length - 1
    const date = index === 3 ? request.calendar.today : null
    return route.fulfill({ json: {
      version: 2, request_id: request.request_id, intent: index < 2 ? 'chat' : index === 2 ? 'clarify' : 'list_due',
      due_from: date, due_through: date, protect_through: null, person_ref: null, currency: null,
      needs: index === 2 ? 'request' : null, reply: greetings[index] ?? null,
    } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Asistente de pagos', exact: true }).click({ timeout: 20_000 })
  const dialog = page.getByRole('dialog', { name: 'Asistente de pagos' })
  const log = dialog.getByRole('log')
  for (const [index, message] of ['hola', 'como etas', 'si', 'si'].entries()) {
    await dialog.getByRole('textbox', { name: 'Mensaje' }).fill(message)
    await dialog.getByRole('button', { name: 'Enviar mensaje' }).click()
    await expect(log).toContainText(greetings[index] ?? /Encontré .* pagos pendientes/)
  }
  const subsequent = requests[3]
  if (subsequent?.version !== 2) throw new Error('Expected version two')
  expect(subsequent.context.previous).toBeNull()
  expect(subsequent.context.history).toEqual(greetings.flatMap((text, index) => [
    { role: 'user', text: ['hola', 'como etas', 'si'][index] }, { role: 'assistant', text },
  ]))
  await expect(dialog.getByRole('button', { name: /aprobar pago/i })).toHaveCount(0)
})

test('distingue la configuración desactivada de una sesión sin acceso', async ({ page }) => {
  let status = 'disabled'
  await page.route('**/api/assistant/status', route => route.fulfill({ json: { status } }))
  await page.goto('/')
  const bubble = page.getByRole('button', { name: 'Asistente de pagos', exact: true })
  await bubble.click({ timeout: 20_000 })
  const dialog = page.getByRole('dialog', { name: 'Asistente de pagos' })
  await expect(dialog.getByRole('status').filter({ hasText: 'Revisa los registros del servidor' })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Preparar manualmente' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar asistente' }).click()
  await expect(dialog).toBeHidden()
  status = 'locked'
  await bubble.click()
  await expect(dialog.getByRole('status').filter({ hasText: 'Inicia sesión en Nexo' })).toBeVisible()
  await expect(dialog.getByLabel('Código de acceso al asistente')).toHaveCount(0)
  await expect(dialog.getByRole('link', { name: 'Preparar manualmente' })).toBeVisible()
})

test('usa la sesión de Nexo para conversar sin ingresar otro código', async ({ page }) => {
  const expiry = Math.floor(Date.now() / 1000) + 3600
  const user = { id: 'assistant-user-fixture', aud: 'authenticated', role: 'authenticated', email: 'member@nexo.example' }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = [encode({ alg: 'HS256' }), encode({ sub: user.id, role: user.role, exp: expiry }), 'fixture'].join('.')
  const cors = {
    'access-control-allow-origin': 'http://127.0.0.1:5183',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'apikey,authorization,x-client-info,content-type,accept,accept-profile,content-profile,x-supabase-api-version',
  }
  await page.route('http://127.0.0.1:54321/**', route => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    switch (new URL(request.url()).pathname) {
      case '/auth/v1/token': return route.fulfill({ headers: cors, json: {
        access_token: token, refresh_token: 'browser-fixture', token_type: 'bearer', expires_in: 3600, expires_at: expiry, user,
      } })
      case '/rest/v1/companies': return route.fulfill({ headers: cors, json: [{ id: demo.company.id }] })
      case '/rest/v1/rpc/nexo_overview': return route.fulfill({ headers: cors, json: demo })
      default: return route.fulfill({ status: 404, headers: cors })
    }
  })
  const isCompanySession = (headers: Record<string, string>) =>
    headers.authorization === 'Bearer ' + token && headers['x-nexo-company-id'] === demo.company.id
  await page.route('**/api/assistant/status', async route => {
    const valid = isCompanySession(await route.request().allHeaders())
    return route.fulfill({ json: { status: valid ? 'ready' : 'locked' } })
  })
  await page.route('**/api/assistant/messages', async route => {
    expect(isCompanySession(await route.request().allHeaders())).toBe(true)
    const body = route.request().postDataJSON() as AssistantRequest
    expect(body.message).toBe('hola')
    expect(JSON.stringify(body)).not.toContain(token)
    return route.fulfill({ json: {
      version: 2, request_id: body.request_id, intent: 'chat', due_from: null, due_through: null,
      protect_through: null, person_ref: null, currency: null, needs: null,
      reply: '¡Hola! Soy el asistente de pagos de Nexo.',
    } })
  })
  await page.goto('http://127.0.0.1:5183/')
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(user.email)
  await page.getByLabel('Contraseña').fill('browser-fixture')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByRole('button', { name: 'Asistente de pagos', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Asistente de pagos' })
  await dialog.getByRole('textbox', { name: 'Mensaje' }).fill('hola')
  await dialog.getByRole('button', { name: 'Enviar mensaje' }).click()
  await expect(dialog.getByRole('log')).toContainText('¡Hola! Soy el asistente de pagos de Nexo.')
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
