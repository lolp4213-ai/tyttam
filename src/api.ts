import { createClient } from '@supabase/supabase-js'
import { empty, type Data, type Op, type Fields, type AuthMode } from './domain'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (Boolean(url) !== Boolean(key)) throw Error('Заповніть обидва параметри Supabase у .env.local')
export const cloud = url && key ? createClient(url, key) : null
export function explain(error: unknown) {
  const { code, message = '' } = error as { code?: string; message?: string }
  if (code === '23505')
    return message.includes('profiles')
      ? 'Цей нікнейм уже зайнято'
      : message.includes('users')
        ? 'Електронна пошта вже використовується'
        : 'Цю дію вже виконано'
  if (code === '42501') return 'Немає доступу до цієї дії'
  if (code === '23514') return 'Перевірте правильність заповнення полів'
  if (message.includes('Invalid login')) return 'Невірна пошта або пароль'
  if (message.includes('Email not confirmed')) return 'Підтвердьте пошту за посиланням у листі'
  if (message.includes('already registered')) return 'Електронна пошта вже використовується'
  if (message.includes('rate limit')) return 'Забагато запитів. Спробуйте трохи пізніше'
  return /^[А-ЯІЇЄҐ]/.test(message)
    ? message
    : 'Не вдалося виконати дію. Перевірте підключення й спробуйте ще раз'
}
async function local(path: string, payload: Fields | Blob) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    body: payload instanceof Blob ? payload : JSON.stringify(payload),
    headers: { 'Content-Type': payload instanceof Blob ? payload.type : 'application/json' },
  })
  const data = await response.json()
  if (!response.ok) throw data
  return data
}
export async function snapshot(): Promise<Data> {
  let result
  if (!cloud) result = await local('data', { op: 'snapshot' })
  else {
    const {
      data: { session },
    } = await cloud.auth.getSession()
    const [pub, priv] = await Promise.all([
      cloud.rpc('market_snapshot'),
      session ? cloud.rpc('market_inbox') : null,
    ])
    if (pub.error || priv?.error) throw pub.error || priv?.error
    result = { ...pub.data, ...priv?.data }
  }
  return { ...empty, ...Object.fromEntries(Object.entries(result).filter(([, v]) => v != null)) }
}
export async function execute(op: Op, body: Fields): Promise<string | null> {
  if (!cloud) return local('data', { op, body })
  const { data, error } = await cloud.rpc('market_action', { op, body })
  if (error) throw error
  return data
}
export async function auth(
  op: AuthMode,
  fields: { email?: string; password?: string; name?: string; token?: string; index?: number } = {},
) {
  if (!cloud) return local('auth', { op, ...fields })
  const { email = '', password = '', name } = fields
  const redirect = location.origin + '/'
  if (op === 'register') {
    const { data, error } = await cloud.auth.signUp({
      email,
      password,
      options: { data: { name }, emailRedirectTo: redirect },
    })
    if (error) throw error
    return !!data.session
  }
  const { error } =
    op === 'login'
      ? await cloud.auth.signInWithPassword({ email, password })
      : op === 'forgot'
        ? await cloud.auth.resetPasswordForEmail(email, { redirectTo: redirect + '?recovery=mail' })
        : op === 'reset'
          ? await cloud.auth.updateUser({ password })
          : await cloud.auth.signOut()
  if (error) throw error
  return true
}

export function photo(path: string) {
  if (!cloud) {
    const sample = path.match(/\/(item|person)-\d+\.webp$/)
    return sample ? '/images' + sample[0] : '/api/media?path=' + encodeURIComponent(path)
  }
  return cloud.storage.from('market').getPublicUrl(path).data.publicUrl
}
export async function privatePhoto(path: string) {
  if (!cloud) return '/api/media?path=' + encodeURIComponent(path)
  const { data, error } = await cloud.storage.from('dialogs').createSignedUrl(path, 600)
  if (error) throw error
  return data.signedUrl
}
// Chrome can include an ICC colour profile in an extended WebP container.
// Keep just the opaque VP8 frame from our sRGB canvas for the upload API.
async function encodeCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const native = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.88))
  if (native?.type === 'image/webp') {
    const bytes = await native.arrayBuffer()
    const view = new DataView(bytes)
    for (let offset = 12; offset + 8 <= bytes.byteLength;) {
      const size = view.getUint32(offset + 4, true)
      const end = offset + 8 + size + (size % 2)
      if (end > bytes.byteLength) break
      if (view.getUint32(offset, true) === 0x20385056) {
        // VP8
        const header = bytes.slice(0, 12)
        new DataView(header).setUint32(4, end - offset + 4, true)
        return new Blob([header, bytes.slice(offset, end)], { type: 'image/webp' })
      }
      offset = end
    }
  }
  const { default: encode } = await import('@jsquash/webp/encode.js')
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return new Blob([await encode(pixels, { quality: 88 })], { type: 'image/webp' })
}
export async function upload(file: File, chat?: string): Promise<string> {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 ** 2 ||
    !file.size
  )
    throw Error('Виберіть фото JPEG, PNG або WebP до 5 МБ')
  const img = await createImageBitmap(file).catch(() => {
    throw Error('Не вдалося прочитати фото')
  })
  if (img.width * img.height > 50e6) {
    img.close()
    throw Error('Роздільна здатність фото перевищує 50 Мп')
  }
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1920 / Math.max(img.width, img.height))
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const blob = await encodeCanvas(canvas, ctx)
  if (blob.size > 5242880) throw Error('Фото завелике. Виберіть менше зображення')
  const query = chat ? '?chat=' + encodeURIComponent(chat) : ''
  if (!cloud) return local('upload' + query, blob)
  const { data, error } = await cloud.functions.invoke('photo' + query, {
    body: blob,
    headers: { 'Content-Type': 'image/webp' },
  })
  if (error || !data?.path) throw Error('Не вдалося завантажити фото')
  return data.path
}
