import { randomBytes, scrypt, timingSafeEqual, randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { asUser, call, database } from './db.mjs'
import { demoId, demoOrder } from './seed.mjs'
import { valid, maxSize } from '../supabase/functions/photo/validate.ts'

const hash = promisify(scrypt)
const token = () => randomBytes(32).toString('hex')
async function encode(password, salt = token()) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200)
    throw Error('Пароль має містити від 8 до 200 символів')
  return salt + ':' + (await hash(password, salt, 64)).toString('hex')
}
async function read(req, max) {
  let size = 0
  const parts = []
  for await (const part of req) {
    size += part.length
    if (size > max) throw Error('Файл завеликий')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function handle(db, req, res) {
  const host = req.headers.host
  if (
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
    (req.method !== 'GET' && req.headers.origin !== 'http://' + host)
  ) {
    res.writeHead(403).end()
    return
  }
  const url = new URL(req.url, 'http://' + host)
  const route = url.pathname.slice('/api/'.length)
  const q = async (sql, ...params) => (await db.query(sql, params)).rows[0]
  const session = req.headers.cookie?.match(/(?:^|; )tt_session=([a-f0-9]{64})/)?.[1]
  const user = session
    ? (await q('select actor from auth.sessions where token=$1 and expires>now()', session))?.actor
    : req.headers.cookie?.includes('tt_guest=1')
      ? null
      : demoId(1)
  const cookie = '; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000'
  const login = async (id) => {
    const value = token()
    await q("insert into auth.sessions values ($1,$2,now()+interval '30 days')", value, id)
    if (session) await q('delete from auth.sessions where token=$1', session)
    res.setHeader('Set-Cookie', ['tt_session=' + value + cookie, 'tt_guest=1' + cookie])
    return true
  }
  const send = (value) => res.end(JSON.stringify(value ?? null))
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json')
  if (route === 'media' && req.method === 'GET') {
    const name = url.searchParams.get('path')
    const row =
      (await q("select data from storage.objects where name=$1 and bucket_id='market'", name)) ??
      (user &&
        (await asUser(
          db,
          user,
          async (tx) => (await tx.query('select data from storage.objects where name=$1', [name])).rows[0],
        )))
    if (!row?.data) return res.writeHead(404).end()
    res.setHeader('Content-Type', 'image/webp')
    return res.end(Buffer.from(row.data))
  }
  if (req.method !== 'POST') return res.writeHead(405).end()
  if (route === 'upload') {
    if (!user) throw Error('Увійдіть до акаунта')
    const chat = url.searchParams.get('chat')
    if (
      chat &&
      !(await asUser(
        db,
        user,
        async (tx) => (await tx.query('select 1 from chats where id=$1', [chat])).rows.length,
      ))
    )
      throw Error('Діалог недоступний')
    const data = await read(req, maxSize)
    if (req.headers['content-type'] !== 'image/webp' || !valid(data))
      throw Error('Неправильний формат фото')
    const img = sharp(data, { limitInputPixels: 4096000 })
    const meta = await img.metadata()
    if (meta.format !== 'webp' || meta.pages > 1) throw Error('Неправильний формат фото')
    const path = [user, chat, randomUUID() + '.webp'].filter(Boolean).join('/')
    await q(
      'insert into storage.objects values ($1,$2,$3)',
      chat ? 'dialogs' : 'market',
      path,
      await img.webp({ quality: 92 }).toBuffer(),
    )
    return send(path)
  }
  const input = JSON.parse((await read(req, 65536)).toString())
  const { op, body = {}, password } = input
  const email = String(input.email || '')
    .trim()
    .toLowerCase()
  if (route === 'data') {
    const result = await call(db, user, op, body)
    if (op === 'snapshot') for (const item of result.listings || []) item.demoOrder = demoOrder.get(item.id)
    return send(result)
  }
  if (route !== 'auth') return res.writeHead(404).end()
  if (op === 'logout') {
    if (session) await q('delete from auth.sessions where token=$1', session)
    res.setHeader('Set-Cookie', [
      'tt_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
      'tt_guest=1' + cookie,
    ])
    return send(true)
  }
  if (op === 'demo' && Number.isInteger(input.index) && input.index >= 1 && input.index <= 9)
    return send(await login(demoId(input.index)))
  if (op === 'reset') {
    const value = await encode(password)
    const reset = await q(
      'delete from auth.resets where token=$1 and expires>now() returning actor',
      input.token,
    )
    if (!reset) throw Error('Посилання недійсне або застаріле')
    await q('update auth.users set password=$1 where id=$2', value, reset.actor)
    await q('delete from auth.sessions where actor=$1', reset.actor)
    return send(await login(reset.actor))
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw Error('Вкажіть коректну адресу пошти')
  if (op === 'register') {
    const row = await q(
      'insert into auth.users(email,password,raw_user_meta_data) values($1,$2,$3) returning id',
      email,
      await encode(password),
      JSON.stringify({ name: input.name }),
    )
    return send(await login(row.id))
  }
  const account = await q('select * from auth.users where email=$1', email)
  if (op === 'forgot') {
    if (account) {
      const value = token()
      await q('delete from auth.resets where actor=$1', account.id)
      await q("insert into auth.resets values ($1,$2,now()+interval '20 minutes')", value, account.id)
      console.info('TytTam local recovery link (20 min) http://' + host + '/?recovery=' + value)
    }
    return send(true)
  }
  if (
    op === 'login' &&
    account?.password &&
    timingSafeEqual(
      Buffer.from(account.password),
      Buffer.from(await encode(password, account.password.split(':')[0])),
    )
  )
    return send(await login(account.id))
  throw Error('Невірна пошта або пароль')
}

const instance = Symbol.for('tyttam.devDatabase')
export function localServer(server) {
  globalThis[instance] ??= mkdir('.tyttam', { recursive: true }).then(() => database('.tyttam/db'))
  attachLocalApi(server, globalThis[instance])
}

export function attachLocalApi(server, dbPromise) {
  server.middlewares.use((req, res, next) => {
    if (!req.url.startsWith('/api/')) return next()
    dbPromise
      .then((db) => handle(db, req, res))
      .catch((err) => {
        if (!err.code && !/[а-яі]/i.test(err.message)) console.error(err.message)
        res
          .writeHead(400, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ message: err.message, code: err.code }))
      })
  })
}
