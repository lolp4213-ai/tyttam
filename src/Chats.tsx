import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Ban,
  CheckCheck,
  ChevronRight,
  ImagePlus,
  MessageCircle,
  Send,
  Star,
} from 'lucide-react'
import { type Chat, type Message, other, isUnread, money, clock, day } from './domain'
import { explain, photo, privatePhoto, upload } from './api'
import { useApp } from './state'
import { Avatar, Dialog, Empty, Form, PageTitle } from './ui'
import { Block } from './Items'

function Attachment({ path }: { path: string }) {
  const [url, setUrl] = useState('')
  const [open, set] = useState(false)
  useEffect(() => {
    let active = true
    const fetchUrl = () =>
      privatePhoto(path)
        .then((value) => {
          if (active) setUrl(value)
        })
        .catch(() => {
          if (active) setUrl('')
        })
    void fetchUrl()
    const interval = setInterval(fetchUrl, 540000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [path])
  if (!url) return <small>Завантаження фото…</small>
  return (
    <>
      <button className="attachment" onClick={() => set(true)}>
        <img src={url} alt="Фото в чаті" />
      </button>
      {open && (
        <Dialog title="Фото" wide close={() => set(false)}>
          <img className="max-h-[70vh] mx-auto" src={url} alt="Фото в чаті" />
        </Dialog>
      )}
    </>
  )
}
function Conversation({ chat, messages }: { chat: Chat; messages: Message[] }) {
  const { data, go, action, notice } = useApp()
  const person = data.profiles.find((p) => p.id === other(chat, data.me))!
  const item = data.listings.find((l) => l.id === chat.item)
  const [text, setText] = useState('')
  const [modal, set] = useState('')
  const [busy, setBusy] = useState(false)
  const [stars, rate] = useState(5)
  const end = useRef<HTMLDivElement>(null)
  const count = messages.filter((m) => isUnread(m, data.me)).length
  const seller = chat.seller === data.me
  const close = () => set('')
  const canReview = !seller && !data.reviews.some((r) => r.actor === data.me && r.target === chat.seller)
  useEffect(() => {
    if (count && !document.hidden) void action('read', { id: chat.id })
  }, [count, chat.id, data.messages])
  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight
  }, [messages.length, chat.id])
  async function send(file?: File) {
    if (busy || (!file && !text.trim())) return
    setBusy(true)
    try {
      const media = file ? await upload(file, chat.id) : undefined
      if (await action('send', { id: chat.id, text: text.trim(), media })) setText('')
    } catch (e) {
      notice(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="conversation">
      <div className="chatHead">
        <button className="onlyMobile" aria-label="До чатів" onClick={() => go('/chats', true)}>
          <ArrowLeft />
        </button>
        <button className="flex items-center gap-3" onClick={() => go('/user/' + person.id)}>
          <Avatar user={person} size={39} />
          <b>{person.name}</b>
        </button>
        <button className="ml-auto muted" aria-label="Заблокувати користувача" onClick={() => set('block')}>
          <Ban size={19} />
        </button>
      </div>
      {item ? (
        <button className="itemLine" onClick={() => go('/item/' + item.id)}>
          <img className="thumb" src={photo(item.photos[0])} alt="" />
          <span className="flex-1 text-left min-w-0">
            <b className="block truncate">{item.title}</b>
            <small>{money(item.price)}</small>
          </span>
          <ChevronRight size={19} />
        </button>
      ) : (
        <p className="p-3">Оголошення недоступне</p>
      )}
      <div ref={end} className="thread">
        {!messages.length && <p className="text-center my-auto muted">Почніть розмову про товар</p>}
        {messages.map((m, i) => (
          <div key={m.id}>
            {(!i || day(messages[i - 1].created) !== day(m.created)) && (
              <div className="day">{day(m.created)}</div>
            )}
            <div className={'bubble ' + (m.sender === data.me ? 'out' : '')}>
              {m.kind === 'photo' && m.media && <Attachment path={m.media} />}
              {m.body}
              <small>
                {clock(m.created)}
                {m.sender === data.me && m.seen && <CheckCheck size={14} />}
              </small>
            </div>
          </div>
        ))}
      </div>
      {chat.state === 'open' &&
        seller &&
        item?.status === 'active' &&
        messages.some((m) => m.sender !== data.me) && (
          <button className="link py-2" onClick={() => set('offer')}>
            Запропонувати угоду
          </button>
        )}
      {chat.state === 'offered' && (
        <div className="dealLine">
          {seller ? (
            'Очікуємо підтвердження'
          ) : (
            <button className="link" onClick={() => set('complete')}>
              Підтвердити отримання
            </button>
          )}
          <button className="muted" onClick={() => action('cancel', { id: chat.id })}>
            Скасувати угоду
          </button>
        </div>
      )}
      {chat.state === 'done' && (
        <div className="dealLine">
          Угоду завершено
          {canReview && (
            <button className="link" onClick={() => set('review')}>
              Залишити відгук
            </button>
          )}
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <label className="cursor-pointer muted" title="Надіслати фото">
          <ImagePlus />
          <input
            aria-label="Надіслати фото"
            type="file"
            className="sr-only"
            disabled={busy}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              if (e.target.files?.[0]) void send(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <input
          aria-label="Повідомлення"
          placeholder={busy ? 'Надсилання…' : 'Повідомлення…'}
          disabled={busy}
          value={text}
          maxLength={3000}
          onChange={(e) => setText(e.target.value)}
        />
        <button aria-label="Надіслати" className="send" disabled={busy || !text.trim()}>
          <Send size={19} />
        </button>
      </form>
      {modal === 'block' && <Block id={person.id} close={close} />}
      {(modal === 'offer' || modal === 'complete') && (
        <Dialog title={seller ? 'Запропонувати угоду?' : 'Ви отримали товар?'} close={close}>
          <p className="mb-4">
            {seller
              ? 'Товар буде зарезервовано за цим покупцем до підтвердження отримання або скасування угоди.'
              : 'Підтверджуйте лише після фактичного отримання й перевірки речі. Цю дію неможливо скасувати.'}
          </p>
          <button
            className="primary w-full"
            onClick={async () => {
              if (await action(seller ? 'offer' : 'complete', { id: chat.id })) close()
            }}
          >
            {seller ? 'Зарезервувати' : 'Так, товар отримано'}
          </button>
        </Dialog>
      )}
      {modal === 'review' && (
        <Dialog title="Відгук про продавця" close={close}>
          <Form
            submit={async (f) => {
              if (
                await action('review', { id: chat.id, stars, text: f.get('text') }, 'Відгук опубліковано')
              )
                close()
            }}
          >
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button type="button" key={s} onClick={() => rate(s)} aria-label={'Оцінка ' + s}>
                  <Star size={30} className={s <= stars ? 'star' : ''} />
                </button>
              ))}
            </div>
            <label>
              Як пройшла угода?
              <textarea name="text" required minLength={3} maxLength={1200} />
            </label>
            <button className="primary">Опублікувати відгук</button>
          </Form>
        </Dialog>
      )}
    </div>
  )
}
export function Chats({ id }: { id?: string }) {
  const { data, go } = useApp()
  const groups = new Map<string, Message[]>()
  for (const m of data.messages) {
    if (!groups.has(m.chat)) groups.set(m.chat, [])
    groups.get(m.chat)!.push(m)
  }
  const latest = (c: Chat) => groups.get(c.id)?.at(-1)
  const at = (c: Chat) => Date.parse(latest(c)?.created || c.changed)
  const chats = data.chats
    .filter((c) => latest(c) || c.state !== 'open' || c.buyer === data.me)
    .sort((a, b) => at(b) - at(a))
  const selected = chats.find((c) => c.id === id)
  useEffect(() => {
    if (id && !selected) go('/chats', true)
  }, [id, selected, go])
  return (
    <div className="inbox">
      <PageTitle>Чати</PageTitle>
      <div className={'chatLayout ' + (selected ? 'hasChat' : '')}>
        <div className="conversations">
          {chats.map((c) => {
            const p = data.profiles.find((u) => u.id === other(c, data.me))
            const last = latest(c)
            const unread = groups.get(c.id)?.filter((m) => isUnread(m, data.me)).length
            return (
              <button
                className="chatRow"
                key={c.id}
                aria-pressed={id === c.id}
                onClick={() => go('/chats/' + c.id, !!id)}
              >
                <Avatar user={p} size={48} />
                <span className="flex-1 min-w-0">
                  <b className="block truncate">{p?.name}</b>
                  <span className="block truncate muted text-sm">
                    {last?.body ||
                      (last?.media ? 'Фото' : c.state === 'done' ? 'Угоду завершено' : 'Новий діалог')}
                  </span>
                </span>
                <span className="flex flex-col gap-1 items-end">
                  <small>
                    {Date.now() - at(c) < 86400000
                      ? clock(last?.created || c.changed)
                      : day(last?.created || c.changed)}
                  </small>
                  {!!unread && <b>{unread}</b>}
                </span>
              </button>
            )
          })}
          {!chats.length && <Empty title="Поки немає чатів" desc="Напишіть продавцю зі сторінки товару." />}
        </div>
        {selected ? (
          <Conversation chat={selected} messages={groups.get(selected.id) || []} />
        ) : (
          <div className="chooseChat">
            <MessageCircle size={38} />
            Оберіть діалог
          </div>
        )}
      </div>
    </div>
  )
}
