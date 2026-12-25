import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { seed } from './seed.mjs'

// Only for loopback development. Supabase supplies these schemas in production.
const bootstrap = `
  create role anon;
  create role authenticated;
  create schema auth;
  create schema storage;
  create table auth.users(id uuid primary key default gen_random_uuid(),
    raw_user_meta_data jsonb, email text unique, password text, fixture boolean default false);
  create table auth.sessions(token text primary key, actor uuid references auth.users, expires timestamptz);
  create table auth.resets(token text primary key, actor uuid references auth.users, expires timestamptz);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $$;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(bucket_id text references storage.buckets, name text primary key, data bytea);
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage to anon, authenticated;
  grant select on storage.objects to authenticated;
`
export async function database(path, fixtures = true) {
  const db = new PGlite(path)
  if (!(await db.query("select to_regclass('public.profiles') as initialized")).rows[0].initialized) {
    await db.exec(bootstrap)
    await db.exec(await readFile('supabase/migrations/202612250001_market.sql', 'utf8'))
    if (fixtures) await db.transaction(seed)
  }
  return db
}

export async function asUser(db, user, work) {
  return db.transaction(async (tx) => {
    await tx.exec(user ? 'set local role authenticated' : 'set local role anon')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user || ''])
    return work(tx)
  })
}

export async function call(db, user, op, body = {}) {
  return asUser(db, user, async (tx) => {
    if (op === 'snapshot') {
      const sql = 'select public.market_snapshot()' + (user ? ' || public.market_inbox()' : '') + ' as data'
      return (await tx.query(sql)).rows[0].data
    }
    return (await tx.query('select public.market_action($1,$2::jsonb) as id', [op, JSON.stringify(body)]))
      .rows[0].id
  })
}
