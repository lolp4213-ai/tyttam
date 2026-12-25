import { build, preview } from 'vite'
import { chromium } from 'playwright-core'
import { attachLocalApi } from '../local/server.mjs'
import { database } from '../local/db.mjs'
import { mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

// Always exercise a fresh local build, even when a production .env.local exists.
const config = {
  mode: 'localtest',
  logLevel: 'error',
  build: { outDir: 'tmp/test-app' },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': '""',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
  },
}
await build(config)
const db = await database()
const server = await preview({
  ...config,
  configFile: false,
  preview: { host: '127.0.0.1', port: 4189, strictPort: true },
  plugins: [
    {
      name: 'test-backend',
      configurePreviewServer: (server) => attachLocalApi(server, Promise.resolve(db), true),
    },
  ],
})
const url = 'http://127.0.0.1:4189/'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const pages = []
const errors = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).first().click()
const field = (p, key, value) => p.locator('form [name="' + key + '"]').fill(value)
async function page(width) {
  const p = await browser.newPage({ viewport: { width, height: 860 } })
  p.setDefaultTimeout(6500)
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', async (r) => {
    if (r.status() >= 400) console.log('HTTP', r.status(), r.url(), await r.text().catch(() => ''))
  })
  await p.goto(url)
  await p.locator('.product').first().waitFor()
  return p
}
async function logout(p) {
  await click(p, 'Профіль')
  await click(p, 'Вийти')
  await button(p, 'Увійти').waitFor()
}
const visible = (p, text) => p.getByText(text, { exact: true }).first().waitFor()
async function register(p, name, email) {
  await logout(p)
  await click(p, 'Увійти')
  await click(p, 'Створити акаунт')
  await field(p, 'name', name)
  await field(p, 'email', email)
  await field(p, 'password', 'TestPassword123!')
  await click(p, 'Зареєструватися')
  await button(p, 'Мій профіль').waitFor()
}
const file = (n) => 'public/images/item-' + n + '.webp'
const product = 'Тестові кросівки'
async function publish(p) {
  await click(p, 'Створити оголошення')
  await p.locator('input[type=file]').setInputFiles([file(2), file(18)])
  await p.locator('.uploadThumb').nth(1).waitFor()
  await field(p, 'title', product)
  await p.locator('select[name=category]').selectOption('2')
  await field(p, 'price', '700')
  await field(p, 'city', 'Львів')
  await field(p, 'description', 'Пара взуття у чудовому стані')
  await click(p, 'Опублікувати')
  await visible(p, product)
}
try {
  const seller = await page(1350)
  const buyer = await page(390)
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    await buyer.setViewportSize({ width, height: 844 })
    assert.equal(await buyer.evaluate(() => document.documentElement.scrollWidth), width)
    if (width <= 390)
      assert.equal(
        await buyer
          .locator('.products')
          .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
        2,
      )
  }
  await buyer.setViewportSize({ width: 390, height: 844 })
  assert.equal(
    await buyer
      .locator('.products')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
    2,
  )
  assert.equal(await buyer.locator('.product').count(), 18)
  await click(buyer, 'Взуття')
  assert.equal(await buyer.locator('.product').count(), 2)
  await click(buyer, 'Фільтри')
  await buyer.getByPlaceholder('До', { exact: true }).fill('3500')
  await click(buyer, 'Застосувати')
  assert.equal(await buyer.locator('.product').count(), 1)
  await click(buyer, 'Скинути все')
  await buyer
    .getByRole('searchbox')
    .or(buyer.getByLabel('Пошук', { exact: true }))
    .fill('iphone')
  assert.equal(await buyer.locator('.product').count(), 1)
  await click(buyer, 'Очистити пошук')
  await click(buyer, 'Нові оголошення')
  assert.match(await buyer.locator('.product').first().innerText(), /Крісло/)
  await click(buyer, 'Для тебе')
  await click(buyer, 'Сповіщення')
  await click(buyer, 'Закрити')
  console.log('OK — discovery, search, filters, notifications, mobile layout')
  await register(seller, 'Тест Продавець', 'seller@example.com')
  await register(buyer, 'Тест Покупець', 'buyer@example.com')
  await click(seller, 'Профіль')
  await click(seller, 'Редагувати профіль')
  await field(seller, 'handle', 'test_seller')
  await field(seller, 'city', 'Львів')
  await seller.locator('input[type=file]').setInputFiles('public/images/person-7.webp')
  await seller.locator('.panel .avatar img').waitFor()
  await click(seller, 'Зберегти зміни')
  await click(seller, 'Профіль')
  await visible(seller, '@test_seller')
  await click(seller, 'Публікації')
  await field(seller, 'text', 'Мій перший допис')
  await click(seller, 'Опублікувати допис')
  await visible(seller, 'Мій перший допис')
  await publish(seller)
  await seller.getByText(product, { exact: true }).click()
  await click(seller, 'Фото 2')
  await click(seller, 'Редагувати')
  await field(seller, 'price', '705')
  await click(seller, 'Зберегти зміни')
  await visible(seller, '705 ₴')
  const link = seller.url()
  await buyer.goto(link)
  await click(buyer, 'Додати в обране')
  await button(buyer, 'Видалити з обраного').first().waitFor()
  await click(buyer, 'Лайки')
  await buyer.getByText(product, { exact: true }).click()
  await buyer.locator('.seller').click()
  await click(buyer, 'Підписатися')
  await button(buyer, 'Відписатися').waitFor()
  await buyer.locator('.product').first().click()
  await click(buyer, 'Поскаржитися')
  await field(buyer, 'text', 'Тестова скарга')
  await click(buyer, 'Надіслати скаргу')
  await buyer.locator('dialog').waitFor({ state: 'hidden' })
  console.log('OK — registration, profile photo, posts, multi-photo listing, edit, save, follow and report')
  await click(buyer, 'Написати продавцю')
  await buyer.getByLabel('Повідомлення', { exact: true }).fill('Купую!')
  await buyer.setViewportSize({ width: 375, height: 812 })
  assert.equal(await buyer.evaluate(() => document.documentElement.scrollWidth), 375)
  await buyer.setViewportSize({ width: 390, height: 844 })
  await click(buyer, 'Надіслати')
  await buyer.locator('.bubble').first().waitFor()
  // Exercise the encoder fallback used by browsers without toBlob(WebP).
  await buyer.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = (callback) => callback(null)
  })
  await buyer.locator('input[type=file]').setInputFiles(file(1))
  await buyer.locator('.attachment img').waitFor()
  await click(seller, 'Чати')
  await seller.locator('.chatRow').first().click()
  await seller.locator('.attachment img').waitFor()
  await seller.locator('.attachment img').evaluate((el) => el.decode())
  await click(seller, 'Запропонувати угоду')
  await click(seller, 'Зарезервувати')
  await click(buyer, 'Підтвердити отримання')
  await click(buyer, 'Так, товар отримано')
  await click(buyer, 'Залишити відгук')
  await click(buyer, 'Оцінка 4')
  await field(buyer, 'text', 'Добре запаковано')
  await click(buyer, 'Опублікувати відгук')
  await buyer.locator('dialog').waitFor({ state: 'hidden' })
  await buyer.locator('.chatHead button').nth(1).click()
  await click(buyer, 'Відгуки')
  await visible(buyer, 'Добре запаковано')
  await click(buyer, 'Заблокувати')
  await buyer.locator('dialog button.primary').click()
  await buyer.waitForURL(url)
  await click(buyer, 'Профіль')
  await click(buyer, 'Редагувати профіль')
  await click(buyer, 'Розблокувати')
  await click(seller, 'Профіль')
  await click(seller, 'Мої продажі')
  await visible(seller, product)
  console.log('OK — two sessions, messages, private photo, reservation, receipt, review and blocking')
  await publish(seller)
  await seller.locator('.product').first().click()
  await click(seller, 'Видалити')
  await click(seller, 'Видалити оголошення')
  await seller.waitForURL(url)
  await logout(seller)
  await click(seller, 'Увійти')
  await field(seller, 'email', 'seller@example.com')
  await field(seller, 'password', 'TestPassword123!')
  await seller.locator('dialog button.primary').click()
  await button(seller, 'Мій профіль').waitFor()
  await logout(seller)
  await click(seller, 'Увійти')
  await click(seller, 'Забули пароль?')
  await field(seller, 'email', 'seller@example.com')
  await click(seller, 'Отримати посилання')
  await visible(seller, 'До входу')
  const { token } = (await db.query('select token from auth.resets')).rows[0]
  await seller.goto(url + '?recovery=' + token)
  await field(seller, 'password', 'NewExamplePassword!')
  await click(seller, 'Зберегти пароль')
  await button(seller, 'Мій профіль').waitFor()
  assert.equal((await db.query('select 1 from auth.resets')).rows.length, 0)
  assert.deepEqual(errors, [])
  console.log('OK — deletion, sign out, password sign in and one-time local recovery')
} catch (e) {
  await mkdir('tmp', { recursive: true })
  for (const [i, p] of pages.entries()) {
    console.log(p.url(), (await p.locator('body').innerText()).slice(0, 550))
    await p.screenshot({ path: 'tmp/failure-' + i + '.png' })
  }
  throw e
} finally {
  await browser.close()
  await server.close()
  await db.close()
}
