import assert from 'node:assert/strict'
import { database, asUser, call } from '../local/db.mjs'
import { demoId as id } from '../local/seed.mjs'
import { readFile } from 'node:fs/promises'
import { maxSize, valid } from '../supabase/functions/photo/validate.ts'
const image = await readFile('public/images/item-2.webp')
assert.equal(valid(image), true)
assert.equal(valid(image.subarray(0, 60)), false)
assert.equal(valid(new Uint8Array(maxSize + 1)), false)
assert.equal(valid(Buffer.from('not an image')), false)
const large = Buffer.from(image)
large.writeUInt16LE(1921, 26)
assert.equal(valid(large), false)
console.log('OK — Edge Function rejects invalid format, size, dimensions and truncation')
const db = await database()
const buyer = id(1),
  seller = id(2),
  other = id(3),
  item = id(102),
  chat = id(202)
const sql = (uid, query, ...args) => asUser(db, uid, (tx) => tx.query(query, args))
const api = (uid, op, ref, data) => call(db, uid, op, { id: ref, ...data })
const denied = async (
  promise,
  pattern = /permission denied|row-level security|недоступн|duplicate key|check constraint/,
) => {
  await assert.rejects(promise, pattern)
}
try {
  assert.equal((await call(db, null, 'snapshot')).listings.length, 27)
  await denied(sql(null, 'select * from messages'))
  await denied(call(db, null, 'create'))
  await denied(sql(buyer, 'update listings set seller=auth.uid()'))
  await denied(sql(buyer, "update listings set status='sold'"))
  assert.equal((await sql(buyer, 'delete from posts where actor=$1', seller)).affectedRows, 0)
  const listing = (await call(db, buyer, 'snapshot')).listings.find((l) => l.id === item)
  await denied(api(other, 'edit', item, listing))
  await denied(api(buyer, 'delete', item))
  await denied(sql(other, 'update profiles set id=auth.uid()'))
  assert.equal(
    (await sql(other, "update profiles set name='Інше ім’я' where id=$1", seller)).affectedRows,
    0,
  )
  await denied(call(db, buyer, 'create', listing))
  await call(db, seller, 'edit', { ...listing, price: 100 })
  const created = await call(db, seller, 'create', listing)
  await api(seller, 'delete', created)
  await denied(sql(seller, 'insert into chats(item,seller) values ($1,$2)', item, seller))
  const thread = await api(other, 'chat', item)
  await denied(api(seller, 'offer', thread))
  await api(other, 'send', thread, { text: 'Привіт' })
  await api(seller, 'read', thread)
  assert.equal((await sql(other, 'select seen from messages where chat=$1', thread)).rows[0].seen, true)
  assert.equal((await sql(other, 'select * from messages where chat=$1', chat)).rows.length, 0)
  await denied(api(other, 'send', chat, { text: 'Тест' }))
  await denied(sql(buyer, "update messages set body='test'"))
  await denied(sql(buyer, "update chats set state='done'"))
  const media = buyer + '/' + chat + '/photo.webp'
  await db.query("insert into storage.objects(bucket_id,name) values('dialogs',$1)", [media])
  await api(buyer, 'send', chat, { media })
  await denied(api(seller, 'send', chat, { media }))
  assert.equal((await sql(other, 'select * from storage.objects')).rows.length, 0)
  assert.equal((await sql(seller, 'select * from storage.objects')).rows.length, 1)
  await denied(sql(seller, "insert into storage.objects values('dialogs','fake')"))
  const review = { stars: 5, text: 'Чудово!' }
  await denied(api(buyer, 'review', chat, review))
  await denied(api(buyer, 'offer', chat))
  await api(seller, 'offer', chat)
  await denied(api(seller, 'offer', thread))
  await denied(api(seller, 'complete', chat))
  await denied(api(seller, 'delete', item))
  await api(buyer, 'cancel', chat)
  await api(seller, 'offer', chat)
  await api(buyer, 'block', seller)
  await api(buyer, 'unblock', seller)
  assert.equal(
    (await sql(seller, 'select status from listings where id=$1', item)).rows[0].status,
    'active',
  )
  await api(seller, 'offer', chat)
  await api(buyer, 'complete', chat)
  await denied(api(seller, 'review', chat, review))
  await denied(api(other, 'review', chat, review))
  await api(buyer, 'review', chat, review)
  await denied(api(buyer, 'review', chat, review))
  await api(other, 'report', item, { text: 'Тестова скарга' })
  await denied(sql(seller, 'select * from reports'))
  await api(other, 'block', seller)
  await denied(api(seller, 'send', thread, { text: 'Тест' }))
  await denied(api(seller, 'follow', other))
  assert.equal((await sql(other, 'select * from chats where id=$1', thread)).rows.length, 0)
  await api(other, 'unblock', seller)
  await api(seller, 'follow', other)
  console.log(
    'OK — permissions, ownership, private messages and photos, sale transitions, reviews, reports and blocking',
  )
} finally {
  await db.close()
}
