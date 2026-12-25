// Build the Supabase variant and stub the transport. No live project, keys or writes.
import { build, preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const host = 'https://tyttam.invalid'
const options = {
  mode: 'cloudtest',
  logLevel: 'error',
  build: { outDir: 'tmp/cloud-app' },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(host),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_fixture'),
  },
}
await build(options)
const server = await preview({
  ...options,
  configFile: false,
  preview: { host: '127.0.0.1', port: 4190, strictPort: true },
})
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const calls = []
  await page.route(host + '/**', async (route) => {
    const request = route.request()
    const endpoint = new URL(request.url()).pathname
    calls.push(endpoint)
    const headers = { 'access-control-allow-origin': '*' }
    if (endpoint === '/rest/v1/rpc/market_snapshot') {
      return route.fulfill({ headers, json: { listings: [], profiles: [] } })
    }
    if (endpoint === '/auth/v1/recover') {
      assert.equal(request.postDataJSON().email, 'test@example.com')
      return route.fulfill({ headers, json: {} })
    }
    await route.abort()
  })
  await page.goto('http://127.0.0.1:4190/')
  await page.getByText('Створити перше оголошення').waitFor()
  await page.getByLabel('Увійти').click()
  await page.getByText('Забули пароль?').click()
  await page.locator('input[type=email]').fill('test@example.com')
  await page.getByText('Отримати посилання').click()
  await page.getByText('До входу').waitFor()
  assert.ok(calls.includes('/auth/v1/recover') && calls.includes('/rest/v1/rpc/market_snapshot'))
  assert.equal(await page.getByText(/Локальне демо/).count(), 0)
  console.log('OK — Supabase build, public catalogue RPC and recovery request with mocked HTTP')
} finally {
  await browser.close()
  await server.close()
}
