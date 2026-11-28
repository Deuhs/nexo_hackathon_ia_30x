import { expect, test } from '@playwright/test'

test('navega por las cuatro vistas y cambia el tema', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/?demo=read-only')
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible()
  await expect(page.getByTestId('free-balance')).toHaveText('300 USDC')
  if (process.env.NEXO_CAPTURE) await page.screenshot({ path: testInfo.outputPath('inicio.png'), fullPage: testInfo.project.name === 'PC' })
  await page.getByRole('button', { name: 'Ocultar importes' }).click()
  await expect(page.getByTestId('free-balance')).toHaveText('••••••')
  await page.getByRole('button', { name: 'Usar tema claro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const nav = page.getByRole('navigation', { name: testInfo.project.name === 'PC' ? 'Navegación principal' : 'Navegación móvil' })
  for (const name of ['Proyectos', 'Pagos', 'Fondos', 'Inicio']) {
    const link = nav.getByRole('link', { name, exact: true })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth))
})

test('identifica carga y vacío sin simular un saldo en carga', async ({ page }) => {
  await page.goto('/?demo=loading')
  await expect(page.getByRole('status', { name: 'Cargando fondos' })).toBeVisible()
  await expect(page.getByTestId('free-balance')).toHaveCount(0)
  await page.goto('/?demo=empty')
  await expect(page.getByText('No hay vencimientos pendientes.')).toBeVisible()
})
