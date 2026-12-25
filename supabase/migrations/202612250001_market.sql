-- TytTam Beta. All browser data access is subject to RLS.
begin;
create schema if not exists market_private;
revoke all on schema market_private from public;
grant usage on schema market_private to authenticated, anon;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 2 and 60),
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,32}$'),
  city text not null default '' check (length(city)<=64),
  avatar text
);
create function market_private.new_profile() returns trigger language plpgsql
security definer set search_path = '' as $$
declare n text := trim(new.raw_user_meta_data->>'name');
begin
  insert into public.profiles(id,name,handle) values(new.id,
    case when length(n) between 2 and 60 then n else 'Користувач' end,
    'u_'||left(replace(new.id::text,'-',''),20));
  return new;
end $$;
create trigger market_signup after insert on auth.users
for each row execute function market_private.new_profile();

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(trim(title)) between 3 and 100),
  category smallint not null check (category between 1 and 10),
  description text not null check (length(trim(description)) between 5 and 4000),
  price integer not null check (price between 1 and 999999999),
  city text not null check (length(trim(city)) between 2 and 64),
  fresh boolean not null,
  photos text[] not null check (cardinality(photos) between 1 and 8),
  status text not null default 'active' check(status in ('active','reserved','sold','deleted')),
  created timestamptz not null default now(),
  unique(id,seller)
);
create index items_feed on public.listings(status,created desc);
create index items_owner on public.listings(seller);
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  item uuid not null,
  buyer uuid not null default auth.uid() references public.profiles on delete cascade,
  seller uuid not null,
  state text not null default 'open' check(state in ('open','offered','done')),
  changed timestamptz not null default now(),
  foreign key(item,seller) references public.listings(id,seller) on delete cascade,
  unique (item,buyer), check (seller<>buyer)
);
create unique index one_sale on public.chats(item) where state<>'open';
create index seller_inbox on public.chats(seller);
create index buyer_inbox on public.chats(buyer);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat uuid not null references public.chats on delete cascade,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null default '' check(length(body)<=3000),
  kind text not null default 'text' check (kind in ('text','photo','voice','video')),
  media text,
  seen boolean not null default false,
  created timestamptz not null default now(),
  check ((kind='text' and length(trim(body))>0 and media is null) or
    (kind<>'text' and media is not null))
);
create index message_timeline on public.messages(chat,created);
create table public.likes (
  actor uuid default auth.uid() references public.profiles on delete cascade,
  item uuid references public.listings on delete cascade, primary key(actor,item)
);
create table public.follows (
  actor uuid default auth.uid() references public.profiles on delete cascade,
  target uuid references public.profiles on delete cascade,
  primary key(actor,target), check (actor<>target)
);
create index follows_target on public.follows(target);
create table public.blocks (
  actor uuid default auth.uid() references public.profiles on delete cascade,
  target uuid references public.profiles on delete cascade,
  primary key(actor,target), check (actor<>target)
);
create table public.reviews (
  chat uuid primary key references public.chats on delete cascade,
  actor uuid not null default auth.uid() references public.profiles on delete cascade,
  target uuid not null references public.profiles on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text not null check (length(trim(body)) between 3 and 1200),
  created timestamptz default now() not null,
  unique(actor,target), check(actor<>target)
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1500),
  created timestamptz default now() not null
);
create table public.reports (
  actor uuid default auth.uid() references public.profiles on delete cascade,
  item uuid references public.listings on delete cascade,
  reason text not null check (length(trim(reason)) between 3 and 1000),
  created timestamptz not null default now(), primary key(actor,item)
);
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check(length(trim(body)) between 5 and 2000),
  created timestamptz not null default now()
);

do $enable$
declare t text;
begin
  foreach t in array array['profiles','listings','likes','chats','messages','follows','blocks','reviews','reports','posts','tickets'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated, public',t);
  end loop;
end $enable$;

create function market_private.blocked(other_id uuid) returns boolean language sql stable
security definer set search_path = '' as $$
  select exists(select 1 from public.blocks where
    (actor=auth.uid() and target=other_id) or (target=auth.uid() and actor=other_id))
$$;
create function market_private.owns_media(paths text[], chat_id uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists (
    select 1 from unnest(paths) path where path is null or
      split_part(path,'/',1)<>auth.uid()::text or
      (chat_id is not null and split_part(path,'/',2)<>chat_id::text) or
      not exists (select 1 from storage.objects o where
        o.bucket_id=case when chat_id is null then 'market' else 'dialogs' end and o.name=path)
  )
$$;
grant select on public.profiles,public.listings,public.follows,public.posts,public.reviews to anon,authenticated;
grant select on public.likes,public.blocks,public.chats,public.messages to authenticated;
grant update(name,handle,city,avatar) on public.profiles to authenticated;
grant insert(title,category,description,price,city,fresh,photos),
      update(title,category,description,price,city,fresh,photos) on public.listings to authenticated;
grant insert(item,seller) on public.chats to authenticated;
grant insert(chat,body,kind,media),update(seen) on public.messages to authenticated;
grant insert(item),delete on public.likes to authenticated;
grant insert(target),delete on public.blocks,public.follows to authenticated;
grant insert(chat,target,stars,body) on public.reviews to authenticated;
grant insert(body),delete on public.posts to authenticated;
grant insert(item,reason) on public.reports to authenticated;
grant insert(body) on public.tickets to authenticated;

create policy profile_view on public.profiles for select using (true);
create policy profile_edit on public.profiles for update to authenticated using (id=auth.uid())
 with check (id=auth.uid() and (avatar is null or market_private.owns_media(array[avatar])));
create policy listing_view on public.listings for select using (
  seller=auth.uid() or (status<>'deleted' and not market_private.blocked(seller)));
create policy listing_add on public.listings for insert to authenticated
 with check (seller=auth.uid() and market_private.owns_media(photos));
create policy listing_edit on public.listings for update to authenticated
 using(seller=auth.uid() and status='active')
 with check(seller=auth.uid() and status='active' and market_private.owns_media(photos));
create policy like_owner on public.likes to authenticated using(actor=auth.uid())
 with check(actor=auth.uid() and exists(select from public.listings where id=item and status='active'));
create policy follow_view on public.follows for select using(true);
create policy follow_add on public.follows for insert to authenticated
 with check(actor=auth.uid() and not market_private.blocked(target));
create policy follow_delete on public.follows for delete to authenticated using(actor=auth.uid());
create policy block_owner on public.blocks to authenticated using(actor=auth.uid()) with check(actor=auth.uid());
create policy posts_view on public.posts for select using(not market_private.blocked(actor));
create policy post_add on public.posts for insert to authenticated with check(actor=auth.uid());
create policy post_remove on public.posts for delete to authenticated using(actor=auth.uid());
create policy chat_view on public.chats for select to authenticated
 using(auth.uid() in (buyer,seller) and not market_private.blocked(case when buyer=auth.uid() then seller else buyer end));
create policy chat_add on public.chats for insert to authenticated with check (
  buyer=auth.uid() and not market_private.blocked(seller) and
  exists(select from public.listings l where l.id=item and l.status='active'));
create policy message_view on public.messages for select to authenticated
 using(exists(select from public.chats c where c.id=chat));
create policy message_send on public.messages for insert to authenticated
 with check(sender=auth.uid() and exists(select from public.chats c where c.id=chat)
 and (kind='text' or (kind='photo' and market_private.owns_media(array[media],chat))));
create policy mark_seen on public.messages for update to authenticated
 using(sender<>auth.uid() and exists(select from public.chats c where c.id=chat)) with check(seen);
create policy review_view on public.reviews for select using(true);
create policy review_add on public.reviews for insert to authenticated with check(
  actor=auth.uid() and exists(select from public.chats c where c.id=chat and
    c.state='done' and c.buyer=auth.uid() and c.seller=target));
create policy report_add on public.reports for insert to authenticated with check(
  actor=auth.uid() and exists(select from public.listings l where l.id=item and l.seller<>auth.uid()));
create policy ticket_add on public.tickets for insert to authenticated with check(actor=auth.uid());

-- Lock the listing before changing availability. Clients cannot write sale states directly.
create function market_private.trade(op text, ref uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.chats; l public.listings; me uuid:=auth.uid();
begin
  if op='delete' then
    update public.listings set status='deleted' where id=ref and seller=me and status='active';
    if not found then raise exception 'Оголошення недоступне'; end if;
    return;
  end if;
  select * into l from public.listings where id=(select item from public.chats where id=ref and me in (seller,buyer)) for update;
  select * into c from public.chats where id=ref and me in (buyer,seller) for update;
  if not found then raise exception 'Діалог недоступний'; end if;
  if op='cancel' and c.state='offered' then
    update public.chats set state='open',changed=now() where id=ref;
    update public.listings set status='active' where id=c.item;
  elsif market_private.blocked(case when me=c.buyer then c.seller else c.buyer end) then
    raise exception 'Діалог недоступний';
  elsif op='offer' and me=c.seller and l.status='active' and c.state='open'
    and exists(select from public.messages where chat=ref and sender=c.buyer) then
    update public.chats set state='offered',changed=now() where id=ref;
    update public.listings set status='reserved' where id=c.item;
  elsif op='complete' and me=c.buyer and l.status='reserved' and c.state='offered' then
    update public.chats set state='done',changed=now() where id=ref;
    update public.listings set status='sold' where id=c.item;
  else raise exception 'Угода недоступна';
  end if;
end $$;
create function market_private.on_block() returns trigger language plpgsql security definer set search_path='' as $$
declare ref uuid;
begin
  delete from public.follows where (actor=new.actor and target=new.target) or (target=new.actor and actor=new.target);
  for ref in select id from public.chats where state='offered' and
    ((buyer=new.actor and seller=new.target) or (seller=new.actor and buyer=new.target))
  loop perform market_private.trade('cancel',ref); end loop;
  return new;
end $$;
create trigger clean_links after insert on public.blocks for each row execute function market_private.on_block();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('market','market',true,5242880,array['image/webp']),
 ('dialogs','dialogs',false,5242880,array['image/webp']);
-- Only the upload function writes objects. Reading private photos requires chat membership.
create policy dialog_photos on storage.objects for select to authenticated using (
  bucket_id='dialogs' and exists(select from public.chats c where c.id::text=split_part(name,'/',2)));

create function public.market_action(op text, body jsonb) returns uuid language plpgsql
security invoker set search_path=public,pg_temp as $$
declare ref uuid := (body->>'id')::uuid; paths text[]; result uuid;
begin
  if auth.uid() is null then raise exception 'Увійдіть до акаунта'; end if;
  case op
  when 'create','edit' then
    paths:=array(select jsonb_array_elements_text(body->'photos'));
    if op='create' then
      insert into listings(title,category,description,price,city,fresh,photos)
      values(trim(body->>'title'),(body->>'category')::int,trim(body->>'description'),
        (body->>'price')::int,trim(body->>'city'),(body->>'fresh')::boolean,paths) returning id into result;
    else
      update listings set title=trim(body->>'title'),category=(body->>'category')::int,
        description=trim(body->>'description'),price=(body->>'price')::int,city=trim(body->>'city'),
        fresh=(body->>'fresh')::boolean,photos=paths where id=ref returning id into result;
      if not found then raise exception 'Оголошення недоступне'; end if;
    end if;
  when 'profile' then
    update profiles set name=trim(body->>'name'), handle=lower(trim(body->>'handle')),
      city=trim(body->>'city'),avatar=body->>'avatar' where id=auth.uid();
  when 'like' then insert into likes(item) values(ref) on conflict do nothing;
  when 'unlike' then delete from likes where item=ref;
  when 'follow' then insert into follows(target) values(ref) on conflict do nothing;
  when 'unfollow' then delete from follows where actor=auth.uid() and target=ref;
  when 'block' then insert into blocks(target) values(ref) on conflict do nothing;
  when 'unblock' then delete from blocks where target=ref;
  when 'post' then insert into posts(body) values(body->>'text');
  when 'remove_post' then delete from posts where id=ref;
  when 'chat' then
    insert into chats(item,seller) select id,seller from listings where id=ref and status='active'
    on conflict do nothing;
    select id into result from chats where item=ref and buyer=auth.uid();
    if not found then raise exception 'Діалог недоступний'; end if;
  when 'send' then
    insert into messages(chat,body,kind,media) values(ref,coalesce(body->>'text',''),
      case when body->>'media' is null then 'text' else 'photo' end,body->>'media');
  when 'read' then update messages set seen=true where chat=ref and sender<>auth.uid() and not seen;
  when 'offer','complete','cancel','delete' then perform market_private.trade(op,ref);
  when 'review' then
    insert into reviews(chat,target,stars,body) select id,seller,(body->>'stars')::int,body->>'text'
      from chats where id=ref;
    if not found then raise exception 'Угода недоступна'; end if;
  when 'report' then insert into reports(item,reason) values(ref,body->>'text');
  when 'ticket' then insert into tickets(body) values(body->>'text');
  else raise exception 'Невідома дія';
  end case;
  return result;
end $$;

-- A consistent snapshot for the Beta UI. Private tables are skipped for guests.
create function public.market_snapshot() returns jsonb language sql stable security invoker
set search_path=public,pg_temp as $$
  select jsonb_build_object(
    'profiles',(select jsonb_agg(p) from profiles p),
    'listings',(select jsonb_agg(l order by created desc) from listings l where status<>'deleted'),
    'posts',(select jsonb_agg(p order by created desc) from posts p),
    'reviews',(select jsonb_agg(r order by created desc) from reviews r),
    'follows',(select jsonb_agg(f) from follows f))
$$;
create function public.market_inbox() returns jsonb language sql stable security invoker
set search_path=public,pg_temp as $$
  select jsonb_build_object(
    'me',auth.uid(),
    'likes',(select jsonb_agg(item) from likes),
    'blocks',(select jsonb_agg(target) from blocks),
    'chats',(select jsonb_agg(c order by changed desc) from chats c),
    'messages',(select jsonb_agg(m order by created,id) from messages m))
$$;
revoke all on all functions in schema market_private from public;
grant execute on function market_private.blocked(uuid) to anon,authenticated;
grant execute on function market_private.owns_media(text[],uuid),market_private.trade(text,uuid) to authenticated;
revoke all on function public.market_snapshot(), public.market_action(text,jsonb),public.market_inbox() from public,anon,authenticated;
grant execute on function public.market_snapshot() to anon,authenticated;
grant execute on function public.market_inbox(),public.market_action(text,jsonb) to authenticated;
do $events$
begin
  if exists (select from pg_publication where pubname='supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.chats,public.messages;
  end if;
end $events$;
commit;
