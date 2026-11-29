import { expect, test } from '@playwright/test'

test('recarga y paga un proyecto y una nómina en cinco monedas, sin servicios externos', async ({ page, baseURL }) => {
  const external: string[] = []
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(baseURL!).origin) external.push(request.url())
  })
  await page.route('**/currencies/usdc.svg', route => route.abort())
  await page.goto('/?demo=read-only#/fondos')
  await page.getByRole('navigation').getByRole('link', { name: 'Recorrido de prueba', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Cinco monedas locales' })).toBeVisible({ timeout: 4000 })
  await expect(page.getByTestId('local-tour-balance')).toHaveText('0 USDC')
  await page.getByRole('link', { name: 'Ir a Fondos' }).click()
  await page.getByRole('button', { name: 'Recargar', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Datos de depósito' })
  await panel.getByRole('button', { name: 'Iniciar recarga de prueba' }).click()
  await expect(panel.getByText('Pendiente', { exact: true })).toBeVisible()
  await expect(panel.getByTestId('local-deposit-balance')).toHaveText('0 USDC')
  await panel.getByRole('button', { name: 'Confirmar recarga simulada' }).click()
  await expect(panel.getByTestId('local-deposit-balance')).toHaveText('1.000 USDC')
  await expect(panel.getByRole('button', { name: 'Confirmar recarga simulada' })).toHaveCount(0)
  await panel.getByRole('link', { name: 'Continuar al recorrido' }).click()
  await expect(page.getByRole('heading', { name: 'Proyecto · Sitio editorial' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nómina · Equipo regional' })).toBeVisible()
  for (const [name, currency] of [['Alicia', 'COP'], ['Bruna', 'BRL'], ['Diego', 'MXN'], ['Camila', 'CLP'], ['Lucía', 'ARS']]) {
    await page.getByRole('button', { name: 'Cotizar para ' + name, exact: true }).click()
    const quote = page.getByRole('region', { name: 'Revisar pago local' })
    await expect(quote.getByTestId('local-quote-receive')).toContainText(currency!)
    await expect(quote.getByTestId('local-quote-debit')).toHaveText('101 USDC')
    await quote.getByRole('button', { name: 'Confirmar pago local de prueba' }).click()
    if (name === 'Bruna') {
      const result = page.getByRole('region', { name: 'Historial del recorrido' }).getByRole('listitem').filter({ hasText: 'Bruna' })
      await expect(result.getByText('En conciliación')).toBeVisible()
      const reference = await result.getByTestId('local-operation-reference').textContent()
      await result.getByRole('button', { name: 'Consultar resultado de Bruna' }).click()
      await expect(result.getByText('Realizado (simulación)')).toBeVisible()
      await expect(result.getByTestId('local-operation-reference')).toHaveText(reference!)
    }
  }
  await expect(page.getByTestId('local-tour-balance')).toHaveText('495 USDC')
  await expect(page.getByTestId('local-tour-free')).toHaveText('95 USDC')
  await expect(page.getByRole('region', { name: 'Historial del recorrido' }).getByRole('listitem')).toHaveCount(5)
  await page.getByText('Ver comprobante de Lucía', { exact: true }).click()
  await expect(page.getByText('Recibido: 100.000 ARS · Débito: 101 USDC')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth))
  expect(external).toEqual([])
})
