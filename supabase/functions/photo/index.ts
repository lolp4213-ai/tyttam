import { createClient } from 'npm:@supabase/supabase-js@2'
import { maxSize, valid } from './validate.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const respond = (data: object, status = 200) => Response.json(data, { status, headers })
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (
    req.method !== 'POST' ||
    req.headers.get('content-type') !== 'image/webp' ||
    Number(req.headers.get('content-length')) > maxSize ||
    !req.body
  )
    return respond({ error: 'format' }, 400)
  const authorization = req.headers.get('Authorization') || ''
  const url = Deno.env.get('SUPABASE_URL')!
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  })
  const {
    data: { user },
  } = await client.auth.getUser(authorization.replace(/^Bearer /i, ''))
  if (!user) return respond({ error: 'auth' }, 401)
  const chat = new URL(req.url).searchParams.get('chat')
  if (chat) {
    const { data } = await client.from('chats').select('id').eq('id', chat).maybeSingle()
    if (!data || data.id !== chat) return respond({ error: 'chat' }, 403)
  }
  const reader = req.body.getReader()
  const storage = new Uint8Array(maxSize)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > maxSize) {
      await reader.cancel()
      return respond({ error: 'size' }, 413)
    }
    storage.set(value, size)
    size += value.length
  }
  const bytes = storage.subarray(0, size)
  if (!valid(bytes)) return respond({ error: 'format' }, 415)
  const path = [user.id, chat, crypto.randomUUID() + '.webp'].filter(Boolean).join('/')
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { error } = await admin.storage
    .from(chat ? 'dialogs' : 'market')
    .upload(path, bytes, { contentType: 'image/webp', upsert: false })
  return error ? respond({ error: 'storage' }, 500) : respond({ path })
})
