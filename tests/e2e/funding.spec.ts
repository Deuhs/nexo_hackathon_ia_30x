import { expect, test } from '@playwright/test'
import type { Overview } from '../../src/lib/model'
import { demo } from './fixtures'

test('guarda la moneda de presentación y mantiene los saldos separados', async ({ page }) => {
  const user = { id: 'funding-test-admin', aud: 'authenticated', role: 'authenticated', email: 'admin@nexo.example', created_at: '2026-11-27T00:00:00Z' }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: user.id, role: user.role, exp: expires }), 'fixture'].join('.')
  let preference: string | null = null
  let beloAvailable = true
  let routeChecks = 0
  let registration: { currency: string; network: string; masked: string } | null = null
  let deposit: { id: string; status: 'pending' | 'confirmed'; amount: string; currency: string } | null = null
  let createdProject = false
  const collaboratorId = '22222222-2222-4222-8222-222222222222'
  const sampleAddress = '0x' + 'd'.repeat(40)
  await page.route('https://api.belo.app/public/price', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' },
      json: [{ pairCode: 'COLt/ARS', bid: '1.25', ask: '1.3' }] })
  })
  const headers = {
    'access-control-allow-origin': 'http://127.0.0.1:5183',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'apikey,authorization,x-client-info,content-type,prefer,accept,accept-profile,content-profile,x-supabase-api-version',
  }
  await page.route('http://127.0.0.1:54321/**', async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let json: unknown
    switch (new URL(req.url()).pathname) {
      case '/auth/v1/token':
        json = { access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: expires, user }
        break
      case '/rest/v1/companies': json = [{ id: demo.company.id }]; break
      case '/rest/v1/rpc/nexo_overview':
        json = { ...demo, role: 'admin', company: { ...demo.company, base_currency: preference },
          collaborators: [...demo.collaborators.map(person => person.id === 'alicia' ? { ...person, id: collaboratorId } : person),
            { id: 'bruna', name: 'Bruna', country: 'BR', currency: 'BRL', destination: 'Demo ••81' }],
          projects: createdProject ? [...demo.projects, { id: 'local-payroll', name: 'Nómina Brasil', kind: 'payroll', period: '2026-11' }] : demo.projects,
          funds: [...demo.funds.map(fund => deposit?.status === 'confirmed' ? { ...fund, balance: '2000', free: '1300' } : fund),
            { currency: 'EUR', balance: '20', reserved: '0', free: '20' }] } satisfies Overview
        break
      case '/rest/v1/rpc/nexo_demo_deposits':
        expect(req.postDataJSON()).toEqual({ p_company_id: demo.company.id })
        json = deposit ? [deposit] : []; break
      case '/rest/v1/rpc/nexo_record_usdc_deposit': {
        const body = req.postDataJSON()
        expect(body.p_company_id).toBe(demo.company.id)
        expect(body.p_amount).toBe('1000')
        if (body.p_confirm) {
          expect(body.p_deposit_id).toBe(deposit?.id)
          deposit = { ...deposit!, status: 'confirmed' }
        } else {
          expect(body.p_deposit_id).toMatch(/^[0-9a-f-]{36}$/)
          deposit = { id: body.p_deposit_id, status: 'pending', amount: '1000', currency: 'USDC' }
        }
        json = deposit; break
      }
      case '/rest/v1/rpc/nexo_add_project':
        expect(req.postDataJSON()).toEqual({
          p_company_id: demo.company.id, p_name: 'Nómina Brasil', p_kind: 'payroll', p_period: '2026-11',
          p_commitments: [{ collaborator_id: 'bruna', concept: 'Entrega', due_date: demo.today,
            currency: 'USDC', amount: '102', receive_currency: 'BRL', receive_amount: '500.25' }],
        })
        createdProject = true; json = 'local-payroll'; break
      case '/rest/v1/rpc/nexo_set_base_currency':
        expect(req.postDataJSON()).toEqual({ p_company_id: demo.company.id, p_currency: 'EUR' })
        preference = 'EUR'; json = null; break
      case '/functions/v1/belo-read': {
        const body = req.postDataJSON()
        expect(body.companyId).toBe(demo.company.id)
        if (!beloAvailable) return route.fulfill({ status: 503, headers, json: { source: 'belo', status: 'unavailable' } })
        if (body.action === 'balances') json = { source: 'belo', status: 'available', balances: [
          { currency: 'COLt', available: '123', decimals: 0, annualRatePercent: null },
        ] }
        else if (body.action === 'validate-route') {
          expect(body).toMatchObject({ currency: 'USDC', destination: sampleAddress, amount: '25' })
          routeChecks++
          json = body.network === 'BASE'
            ? { source: 'belo', status: 'available', eligible: true, fee: '0', min: '1', max: '500' }
            : { source: 'belo', status: 'available', eligible: false, reason: 'network' }
        }
        else if (body.action === 'save-destination') {
          expect(body).toMatchObject({ collaboratorId, currency: 'USDC', network: 'BASE', destination: sampleAddress, amount: '25' })
          registration = { currency: 'USDC', network: 'BASE', masked: '••••' + sampleAddress.slice(-4) }
          json = { source: 'belo', status: 'available', eligible: true, fee: '0', min: '1', max: '500', registered: registration }
        }
        else if (body.action === 'destination-summary') {
          expect(body).toEqual({ action: 'destination-summary', companyId: demo.company.id, collaboratorId })
          json = { source: 'belo', status: 'available', registered: registration }
        }
        else {
          expect(body).toMatchObject({ action: 'deposits', currency: 'COLt' })
          json = { source: 'belo', status: 'available', deposits: [{ currency: 'COLt', network: 'BASE', address: 'solo-prueba-no-utilizable' }] }
        }
        break
      }
      default: return route.fulfill({ status: 404, headers, json: { message: 'Unknown test route' } })
    }
    return route.fulfill({ headers, json })
  })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(user.email)
  await page.getByLabel('Contraseña').fill('browser-fixture')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByTestId('free-balance')).toHaveText('300 USDC')
  await page.getByRole('link', { name: 'Fondos', exact: true }).click()
  await expect(page.getByText('Fuente: simulador local.')).toBeVisible()
  await expect(page.getByText('Sin estimación. No hay una tasa verificable.')).toBeVisible()
  const comparison = page.getByRole('button', { name: 'Ver comparación simulada' })
  await expect(comparison).toBeVisible({ timeout: 3500 })
  await comparison.click()
  const yields = page.getByRole('dialog', { name: 'Comparativa de monedas' })
  await expect(yields).toBeVisible()
  await expect(yields).toContainText('300 USDC')
  await expect(yields).toContainText('No son tasas reales')
  await expect(yields.getByText('4,5 % TNA', { exact: true })).toBeVisible()
  await expect(yields.getByText('ARS Digital', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(yields).toBeHidden()
  await expect(comparison).toBeFocused()
  const currency = page.getByLabel('Moneda base de la empresa')
  await currency.selectOption('EUR')
  await page.getByRole('button', { name: 'Guardar moneda base' }).click()
  await expect(page.getByText('Moneda base guardada.')).toBeVisible()
  await expect(page.getByText('1.000 USDC', { exact: true })).toBeVisible()
  await page.reload()
  await expect(currency).toHaveValue('EUR')
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  await expect(page.getByTestId('free-balance')).toHaveText('20 EUR')
  await page.getByRole('link', { name: 'Fondos', exact: true }).click()
  const belo = page.getByRole('region', { name: 'Cuenta de belo' })
  await belo.getByRole('button', { name: 'Consultar belo' }).click()
  await expect(belo.getByText('123 COLt', { exact: true })).toBeVisible()
  await belo.getByRole('button', { name: 'Ver datos de depósito de COLt' }).click()
  await expect(belo.getByText('solo-prueba-no-utilizable')).toBeVisible()
  beloAvailable = false
  await belo.getByRole('button', { name: 'Consultar belo' }).click()
  await expect(belo.getByText('No disponible', { exact: true })).toBeVisible()
  await expect(belo.getByText('123 COLt', { exact: true })).toHaveCount(0)
  await expect(belo.getByText('solo-prueba-no-utilizable')).toHaveCount(0)
  await belo.getByRole('button', { name: 'Consultar precio de referencia' }).click()
  await expect(belo.getByText('No es una cotización aprobable.', { exact: false })).toBeVisible()
  await expect(belo.getByText('Compra: 1,3 ARS', { exact: false })).toBeVisible()
  beloAvailable = true
  await page.goto('/#/proyectos/colaboradores')
  await page.getByRole('button', { name: 'Validar destino de Alicia Mora' }).click()
  const validation = page.getByRole('dialog', { name: 'Validar destino' })
  const address = validation.getByLabel('Dirección o BeloTag')
  const network = validation.getByLabel('Red o ruta')
  await network.selectOption('BASE')
  await address.fill(sampleAddress)
  await validation.getByLabel('Importe de prueba').fill('25')
  await validation.getByRole('button', { name: 'Comprobar destino' }).click()
  await expect(validation.getByText('Ruta disponible para revisión.', { exact: false })).toBeVisible()
  await expect(address).toHaveValue('')
  await expect(validation.getByText(sampleAddress, { exact: true })).toHaveCount(0)
  expect(routeChecks).toBe(1)
  await network.selectOption('ARBITRUM_ONE')
  await address.fill(sampleAddress)
  await validation.getByLabel('Importe de prueba').fill('25')
  await validation.getByRole('button', { name: 'Comprobar destino' }).click()
  await expect(validation.getByText('No hay una ruta habilitada.', { exact: false })).toBeVisible()
  expect(routeChecks).toBe(2)
  beloAvailable = false
  await network.selectOption('BASE')
  await address.fill(sampleAddress)
  await validation.getByLabel('Importe de prueba').fill('25')
  await validation.getByRole('button', { name: 'Comprobar destino' }).click()
  await expect(validation.getByText('No disponible. No se validó el destino.')).toBeVisible()
  await expect(address).toHaveValue('')
  expect(routeChecks).toBe(2)
  await validation.getByRole('button', { name: 'Cerrar panel' }).click()
  await expect(page.getByText('••74', { exact: false })).toBeVisible()

  beloAvailable = true
  await page.getByRole('button', { name: 'Validar destino de Alicia Mora' }).click()
  await validation.getByRole('button', { name: 'Consultar registro de prueba' }).click()
  await expect(validation.getByText('No hay un destino de prueba guardado.')).toBeVisible()
  await network.selectOption('BASE')
  await address.fill(sampleAddress)
  await validation.getByLabel('Importe de prueba').fill('25')
  await validation.getByRole('button', { name: 'Guardar destino de prueba' }).click()
  await expect(validation.getByText('Destino de prueba guardado.')).toBeVisible()
  await expect(address).toHaveValue('')
  await expect(validation.getByText(sampleAddress, { exact: false })).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Validar destino de Alicia Mora' }).click()
  await validation.getByRole('button', { name: 'Consultar registro de prueba' }).click()
  await expect(validation.getByText('BASE · ••••' + sampleAddress.slice(-4) + ' · USDC', { exact: true })).toBeVisible()
  await expect(validation.getByText(sampleAddress, { exact: false })).toHaveCount(0)

  await page.goto('/#/fondos')
  await page.getByRole('button', { name: 'Recargar', exact: true }).click()
  const funding = page.getByRole('dialog', { name: 'Recargar fondos' })
  await funding.getByRole('button', { name: 'Iniciar recarga' }).click({ timeout: 4000 })
  await expect(funding.getByText('Pendiente', { exact: true })).toBeVisible()
  await funding.getByRole('button', { name: 'Acreditar recarga' }).click()
  await expect(funding.getByText('Confirmada', { exact: true })).toBeVisible()
  await funding.getByRole('button', { name: 'Cerrar panel' }).click()
  await expect(page.getByText('2.000 USDC', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Recargar', exact: true }).click()
  await expect(funding.getByText('Confirmada', { exact: true })).toBeVisible()
  await funding.getByRole('button', { name: 'Cerrar panel' }).click()
  await page.goto('/#/proyectos/nuevo')
  await page.getByLabel('Nombre', { exact: true }).fill('Nómina Brasil')
  await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('payroll')
  await page.getByLabel('Período').fill('2026-11')
  await page.getByRole('combobox', { name: 'Colaborador', exact: true }).selectOption('bruna')
  await page.getByLabel('Concepto').fill('Entrega')
  await page.getByLabel('Tope de débito en USDC').fill('102')
  await page.getByLabel('Importe que recibe (BRL)').fill('500,25')
  await page.getByRole('button', { name: 'Guardar nómina' }).click()
  await expect(page.getByRole('heading', { name: 'Nómina Brasil' })).toBeVisible()
})
