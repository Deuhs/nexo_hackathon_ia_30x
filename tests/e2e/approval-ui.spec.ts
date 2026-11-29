import { expect, test } from '@playwright/test'
import type { Operation, Overview } from '../../src/lib/model'
import { demo } from './fixtures'

for (const scenario of ['ready', 'expired', 'shortfall', 'uncertain'] as const) {
test(scenario === 'expired' ? 'no envía una cotización vencida' : scenario === 'shortfall'
  ? 'bloquea 650 USDC cuando faltan 50 para el corte'
  : scenario === 'uncertain' ? 'concilia la misma operación sin reenviar y conserva el comprobante al recargar'
  : 'confirma por teclado y solo muestra Realizado después de la respuesta simulada', async ({ page }) => {
  const user = { id: 'admin-browser-fixture', aud: 'authenticated', role: 'authenticated', email: 'admin@nexo.example', created_at: '2026-11-27T00:00:00Z' }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const expiry = Math.floor(Date.now() / 1000) + 3600
  const accessToken = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: user.id, role: user.role, exp: expiry }), 'fixture'].join('.')
  const base = demo.proposals[0]!
  const proposal = {
    ...base,
    state: scenario === 'shortfall' ? 'blocked' : 'ready',
    expires_at: new Date(Date.now() + (scenario === 'expired' ? -60_000 : 600_000)).toISOString(),
    terms: scenario === 'shortfall' ? {
      ...base.terms, debit: '650', receive: '650', balance_after: '350', free_after: '-50', shortfall: '50', eligible: false,
    } : base.terms,
  } as const
  let operation: Operation | undefined
  let confirmCalls = 0
  let reconcileCalls = 0
  let releaseResponse: () => void = () => {}
  const responseGate = new Promise<void>(resolve => { releaseResponse = resolve })
  const responseHeaders = {
    'access-control-allow-origin': 'http://127.0.0.1:5183',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'apikey,authorization,x-client-info,content-type,prefer,accept,accept-profile,content-profile,x-supabase-api-version',
  }
  await page.route('http://127.0.0.1:54321/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: responseHeaders })
    let json: unknown
    if (path === '/auth/v1/token') json = {
      access_token: accessToken, refresh_token: 'browser-fixture', token_type: 'bearer', expires_in: 3600, expires_at: expiry, user,
    }
    else if (path === '/rest/v1/companies') json = [{ id: demo.company.id }]
    else if (path === '/rest/v1/rpc/nexo_overview') {
      json = { ...demo, role: 'admin', proposals: [proposal], operations: operation ? [operation] : [] } satisfies Overview
    } else if (path === '/rest/v1/rpc/nexo_confirm') {
      expect(request.postDataJSON()).toEqual({ p_company_id: demo.company.id, p_proposal_id: proposal.id })
      confirmCalls++
      await responseGate
      operation = {
        id: 'browser-operation', proposal_id: proposal.id, commitment_id: proposal.commitment_id,
        approved_by: user.id, approved_at: new Date().toISOString(),
        state: scenario === 'uncertain' ? 'reconciling' : 'realized',
        reference: scenario === 'uncertain' ? null : 'DEMO-BROWSER',
        terms: proposal.terms,
      }
      json = operation
    } else if (path === '/rest/v1/rpc/nexo_reconcile' && scenario === 'uncertain' && operation) {
      expect(request.postDataJSON()).toEqual({ p_company_id: demo.company.id, p_operation_id: operation.id })
      reconcileCalls++
      if (reconcileCalls === 2) operation = { ...operation, state: 'realized', reference: 'DEMO-RECONCILED' }
      json = operation
    } else return route.fulfill({ status: 404, headers: responseHeaders, json: { message: 'Unknown test route' } })
    return route.fulfill({ headers: responseHeaders, json })
  })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(user.email)
  await page.getByLabel('Contraseña').fill('browser-fixture')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible()
  await page.getByRole('link', { name: 'Aprobaciones', exact: true }).click()
  await page.getByRole('link', { name: 'Alicia Mora' }).click()
  const approve = page.getByRole('button', { name: 'Aprobar pago' })
  if (scenario === 'expired' || scenario === 'shortfall') {
    await expect(page.getByText(scenario === 'expired' ? 'La cotización venció.' : 'Faltan 50 USDC', { exact: false })).toBeVisible()
    await expect(approve).toBeDisabled()
    expect(confirmCalls).toBe(0)
    return
  }
  await expect(page.getByText('Vencimiento', { exact: true })).toBeVisible()
  await expect(page.locator('dl').filter({ has: page.getByText('Saldo en cuenta', { exact: true }) })).toContainText('700 USDC')
  await expect(page.locator('dl').filter({ has: page.getByText('Saldo libre', { exact: true }) })).toContainText('300 USDC')
  await approve.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('alertdialog', { name: 'Confirmar pago simulado' })
  try {
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(dialog.getByRole('button', { name: 'Confirmar pago' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog.getByRole('button', { name: 'Revalidando…' })).toBeDisabled()
    await expect(page.getByText('Realizado', { exact: true })).toHaveCount(0)
    await expect.poll(() => confirmCalls).toBe(1)
  } finally {
    releaseResponse()
  }
  await expect(dialog).toBeHidden()
  if (scenario === 'uncertain') {
    await expect(page.getByText('En conciliación', { exact: true }).first()).toBeVisible()
    await expect(approve).toHaveCount(0)
    await page.getByRole('link', { name: 'Ver movimiento', exact: true }).click()
    const movement = page.getByRole('dialog', { name: 'Detalle de movimiento' })
    await expect(movement.getByText('Sin referencia confirmada')).toBeVisible()
    await movement.getByRole('button', { name: 'Consultar resultado simulado' }).click()
    await expect(movement.getByText(/El importe sigue protegido/)).toBeVisible()
    expect(confirmCalls).toBe(1)
    await movement.getByRole('button', { name: 'Consultar resultado simulado' }).click()
    await expect(movement.getByText('DEMO-RECONCILED')).toBeVisible()
    await page.reload()
    await expect(movement.getByText('DEMO-RECONCILED')).toBeVisible()
    expect(confirmCalls).toBe(1)
    expect(reconcileCalls).toBe(2)
    return
  }
  await expect(page.getByText('Realizado', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Ver movimiento y comprobante' }).click()
  await expect(page.getByRole('dialog', { name: 'Detalle de movimiento' }).getByText('DEMO-BROWSER', { exact: true })).toBeVisible()
})
}
