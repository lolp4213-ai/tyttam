import { useState } from 'react'
import {
  Ban,
  Camera,
  ChevronRight,
  Heart,
  LifeBuoy,
  List,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  PenLine,
  Settings,
  ShoppingBag,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { type AuthMode, type Profile, type Chat, day, other, money, score } from './domain'
import { cloud, explain, photo, upload } from './api'
import { useApp } from './state'
import { Avatar, Dialog, Empty, Form, Grid, PageTitle } from './ui'
import { Block, CityField } from './Items'

export function Auth() {
  const { login, show } = useApp()
  const token = new URLSearchParams(location.search).get('recovery') || undefined
  const [mode, setMode] = useState<AuthMode>(token ? 'reset' : 'login')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const close = () => {
    if (token) history.replaceState(null, '', location.pathname)
    show('')
  }
  const title =
    mode === 'login'
      ? 'Вхід до TytTam'
      : mode === 'register'
        ? 'Створити акаунт'
        : mode === 'forgot'
          ? 'Відновити пароль'
          : 'Новий пароль'
  return (
    <Dialog title={title} close={close}>
      {!cloud && (
        <p className="demo mb-4">Локальне демо. Використовуйте тестові дані. Листи не надсилаються.</p>
      )}
      {sent ? (
        <div className="stack">
          <p>
            {cloud
              ? 'Перевірте електронну пошту, щоб продовжити.'
              : 'Для зареєстрованої пошти посилання з’явиться в терміналі локального сервера. Воно діє 20 хвилин.'}
          </p>
          <button
            className="secondary"
            onClick={() => {
              setMode('login')
              setSent(false)
            }}
          >
            До входу
          </button>
        </div>
      ) : (
        <>
          <Form
            key={mode}
            submit={async (f) => {
              const ok = await login(mode, {
                email: String(f.get('email') || ''),
                name: String(f.get('name') || ''),
                password: String(f.get('password') || ''),
                token,
              })
              if (!ok) setSent(true)
            }}
          >
            {mode === 'register' && (
              <label>
                Ім’я
                <input name="name" required minLength={2} maxLength={60} autoComplete="name" />
              </label>
            )}
            {mode !== 'reset' && (
              <label>
                Електронна пошта
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                />
              </label>
            )}
            {mode !== 'forgot' && (
              <label>
                Пароль
                <input
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={200}
                  placeholder="Щонайменше 8 символів"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
              </label>
            )}
            {mode === 'login' && (
              <button type="button" className="link self-end" onClick={() => setMode('forgot')}>
                Забули пароль?
              </button>
            )}
            <button className="primary">
              {mode === 'login'
                ? 'Увійти'
                : mode === 'register'
                  ? 'Зареєструватися'
                  : mode === 'forgot'
                    ? 'Отримати посилання'
                    : 'Зберегти пароль'}
            </button>
            <button
              className="link"
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            >
              {mode === 'login' ? 'Створити акаунт' : 'Повернутися до входу'}
            </button>
          </Form>
          {!cloud && mode === 'login' && (
            <div className="mt-5">
              <p className="hint mb-2">Увійти в тестовий профіль</p>
              <div className="flex gap-2 flex-wrap">
                {['Максим', 'Софія', 'Андрій'].map((name, i) => (
                  <button
                    key={name}
                    className="secondary text-sm flex-1"
                    onClick={() => login('demo', { index: i + 1 }).catch((e) => setError(e.message))}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {error && <p className="error">{error}</p>}
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}

const pages = [
  ['purchases', 'Мої покупки', ShoppingBag],
  ['sales', 'Мої продажі', Package],
  ['items', 'Мої оголошення', List],
  ['likes', 'Обране', Heart],
  ['following', 'Підписки', Users],
  ['settings', 'Налаштування', Settings],
  ['help', 'Підтримка', LifeBuoy],
] as const

function AccountMenu() {
  const { go, login, notice } = useApp()
  return (
    <div className="panel list menu">
      {pages.map(([path, label, Icon]) => (
        <button key={path} onClick={() => go(path === 'likes' ? '/likes' : '/account/' + path)}>
          <Icon />
          {label}
          <ChevronRight className="ml-auto" />
        </button>
      ))}
      <button className="danger" onClick={() => login('logout').catch((e) => notice(e.message))}>
        <LogOut />
        Вийти
      </button>
    </div>
  )
}
function People({ users, blocked = false }: { users: Profile[]; blocked?: boolean }) {
  const { go, action } = useApp()
  return users.length ? (
    <div className="list">
      {users.map((p) => (
        <div key={p.id} className="flex items-center gap-3 py-2">
          <button className="flex items-center gap-3 text-left flex-1" onClick={() => go('/user/' + p.id)}>
            <Avatar user={p} />
            <span>
              <b>{p.name}</b>
              <small className="block muted">@{p.handle}</small>
            </span>
          </button>
          {blocked && (
            <button className="link" onClick={() => action('unblock', { id: p.id }, 'Розблоковано')}>
              Розблокувати
            </button>
          )}
        </div>
      ))}
    </div>
  ) : (
    <Empty title="Список поки порожній" />
  )
}
export function ProfilePage({ id }: { id: string }) {
  const { data, go, action, me, need } = useApp()
  const p = data.profiles.find((u) => u.id === id)!
  const [tab, setTab] = useState(0)
  const [modal, set] = useState('')
  const close = () => set('')
  const mine = me?.id === id,
    blocked = data.blocks.includes(id)
  const follows = data.follows.some((f) => f.actor === me?.id && f.target === id)
  const followers = data.follows.filter((f) => f.target === id).map((f) => f.actor)
  const following = data.follows.filter((f) => f.actor === id).map((f) => f.target)
  const listings = data.listings.filter((l) => l.seller === id && l.status !== 'sold')
  const reviews = data.reviews.filter((r) => r.target === id)
  const posts = data.posts.filter((r) => r.actor === id)
  return (
    <>
      <PageTitle
        action={
          mine ? (
            <button className="icon" aria-label="Налаштування" onClick={() => go('/account/settings')}>
              <Settings />
            </button>
          ) : undefined
        }
      >
        {mine ? 'Мій профіль' : 'Профіль продавця'}
      </PageTitle>
      <div className={'profileLayout ' + (mine ? 'mine' : '')}>
        {mine && (
          <aside>
            <AccountMenu />
          </aside>
        )}
        <div className="min-w-0">
          <div className="panel">
            <div className="profileHeader">
              <Avatar user={p} size={84} />
              <div className="flex-1">
                <h2>{p.name}</h2>
                <p className="muted">@{p.handle}</p>
                <div className="flex items-center flex-wrap gap-2 mt-1 text-sm">
                  {p.city && (
                    <>
                      <MapPin size={15} />
                      {p.city}
                    </>
                  )}
                  <Star size={16} className="star" />
                  {score(data, id)}
                  <button className="muted" onClick={() => setTab(2)}>
                    Відгуки ({reviews.length})
                  </button>
                </div>
              </div>
              <div className="flex gap-2 profileActions">
                {mine ? (
                  <button className="secondary" onClick={() => go('/account/settings')}>
                    <PenLine size={17} />
                    Редагувати профіль
                  </button>
                ) : blocked ? (
                  <button className="secondary" onClick={() => action('unblock', { id })}>
                    Розблокувати
                  </button>
                ) : (
                  <>
                    <button
                      className={follows ? 'secondary' : 'primary'}
                      onClick={() => action(follows ? 'unfollow' : 'follow', { id })}
                    >
                      {follows ? (
                        <>
                          <UserCheck size={19} />
                          Відписатися
                        </>
                      ) : (
                        <>
                          <UserPlus size={19} />
                          Підписатися
                        </>
                      )}
                    </button>
                    <button
                      className="icon"
                      aria-label="Заблокувати"
                      onClick={() => need() && set('block')}
                    >
                      <Ban />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="stats">
              <button onClick={() => setTab(0)}>
                <b>{listings.length}</b>Оголошення
              </button>
              <button onClick={() => set('Підписники')}>
                <b>{followers.length}</b>Підписники
              </button>
              <button onClick={() => set('Підписки')}>
                <b>{following.length}</b>Підписки
              </button>
            </div>
          </div>
          <div className="segmented my-5">
            {['Оголошення', 'Публікації', 'Відгуки'].map((label, i) => (
              <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
                {label}
              </button>
            ))}
          </div>
          {!tab && (
            <Grid items={listings}>
              {mine && (
                <button className="primary" onClick={() => go('/create')}>
                  Подати оголошення
                </button>
              )}
            </Grid>
          )}
          {tab === 1 && (
            <div className="stack">
              {mine && (
                <Form
                  key={posts.length}
                  submit={async (f) => {
                    await action('post', { text: f.get('text') }, 'Допис опубліковано')
                  }}
                >
                  <textarea
                    name="text"
                    placeholder="Напишіть допис для профілю"
                    required
                    maxLength={1500}
                  />
                  <button className="primary self-end">Опублікувати допис</button>
                </Form>
              )}
              {posts.map((post) => (
                <div key={post.id} className="panel">
                  <div className="flex items-center gap-2 mb-3">
                    <Avatar user={p} size={34} />
                    <b>{p.name}</b>
                    <small className="muted">{day(post.created)}</small>
                    {mine && (
                      <button
                        className="ml-auto icon"
                        aria-label="Видалити допис"
                        onClick={() => action('remove_post', { id: post.id })}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap">{post.body}</p>
                </div>
              ))}
              {!posts.length && <Empty title="Публікацій поки немає" />}
            </div>
          )}
          {tab === 2 && (
            <div className="stack">
              <p>Залишити відгук можна після завершення угоди в чаті.</p>
              {reviews.map((r) => {
                const author = data.profiles.find((a) => a.id === r.actor)
                return (
                  <div className="panel" key={r.chat}>
                    <div className="flex items-center gap-2 mb-3">
                      <Avatar user={author} size={36} />
                      <b>{author?.name}</b>
                      <Star size={16} className="star" />
                      {r.stars}
                      <small className="muted ml-auto">{day(r.created)}</small>
                    </div>
                    <p>{r.body}</p>
                  </div>
                )
              })}
              {!reviews.length && <Empty title="Відгуків поки немає" />}
            </div>
          )}
        </div>
      </div>
      {modal === 'block' ? (
        <Block id={id} close={close} />
      ) : (
        modal && (
          <Dialog title={modal} close={close}>
            <People
              users={data.profiles.filter((u) =>
                (modal === 'Підписники' ? followers : following).includes(u.id),
              )}
            />
          </Dialog>
        )
      )}
    </>
  )
}

function SettingsForm({ me }: { me: Profile }) {
  const { data, action, notice } = useApp()
  const [avatar, setAvatar] = useState(me.avatar)
  const [busy, setBusy] = useState(false)
  async function update(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      setAvatar(await upload(file))
    } catch (e) {
      notice(explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Form
        className="panel stack"
        submit={async (f) => {
          await action('profile', { ...Object.fromEntries(f), avatar }, 'Профіль оновлено')
        }}
      >
        <div className="flex items-center gap-5">
          <Avatar user={{ ...me, avatar }} size={78} />
          <label className="secondary cursor-pointer">
            <Camera size={18} />
            Змінити фото
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => update(e.target.files?.[0])}
            />
          </label>
        </div>
        <label>
          Ім’я
          <input name="name" defaultValue={me.name} required minLength={2} maxLength={60} />
        </label>
        <label>
          Нікнейм
          <input
            name="handle"
            defaultValue={me.handle}
            required
            pattern="[a-zA-Z0-9_]{3,32}"
            title="Від 3 до 32 латинських літер, цифр або знаків підкреслення"
          />
        </label>
        <CityField value={me.city} />
        <button disabled={busy} className="primary">
          Зберегти зміни
        </button>
      </Form>
      <h3 className="my-5">Заблоковані користувачі</h3>
      <People blocked users={data.profiles.filter((u) => data.blocks.includes(u.id))} />
    </>
  )
}
function Deals({ chats }: { chats: Chat[] }) {
  const { data, go } = useApp()
  return chats.length ? (
    <div className="panel list">
      {chats.map((c) => {
        const item = data.listings.find((l) => l.id === c.item)
        const person = data.profiles.find((p) => p.id === other(c, data.me))
        return (
          <button key={c.id} onClick={() => go('/chats/' + c.id)}>
            {item && <img className="thumb" src={photo(item.photos[0])} alt="" />}
            <span className="flex-1">
              <b>{item?.title || 'Оголошення недоступне'}</b>
              <small className="block muted">
                {person?.name} · {c.state === 'done' ? 'Завершено' : 'У резерві'}
              </small>
            </span>
            {item && money(item.price)}
            <MessageCircle />
          </button>
        )
      })}
    </div>
  ) : (
    <Empty title="Угод поки немає" desc="Угоди, які ви погодите в чатах, з’являться тут." />
  )
}
export function Account({ section }: { section: string }) {
  const { me, data, action, go } = useApp()
  const [sent, setSent] = useState(false)
  const uid = me!.id
  const wide = section === 'items'
  return (
    <div className={wide ? '' : 'narrow'}>
      <PageTitle>{pages.find(([path]) => path === section)?.[1] || 'Особистий кабінет'}</PageTitle>
      {section === 'items' && (
        <>
          <button className="primary mb-6" onClick={() => go('/create')}>
            Створити оголошення
          </button>
          <Grid items={data.listings.filter((l) => l.seller === uid && l.status !== 'sold')} />
        </>
      )}
      {section === 'settings' && <SettingsForm me={me!} />}
      {section === 'following' && (
        <People
          users={data.profiles.filter((p) =>
            data.follows.some((f) => f.actor === uid && f.target === p.id),
          )}
        />
      )}
      {['purchases', 'sales'].includes(section) && (
        <Deals
          chats={data.chats.filter(
            (c) => c.state !== 'open' && c[section === 'sales' ? 'seller' : 'buyer'] === uid,
          )}
        />
      )}
      {section === 'help' && (
        <div className="panel stack">
          <h3>Як завершити угоду?</h3>
          <p>
            Домовтеся в чаті. Продавець пропонує угоду й резервує річ. Покупець підтверджує отримання тільки
            після перевірки товару. Оплата та доставка відбуваються поза TytTam.
          </p>
          <h3>Як поскаржитися?</h3>
          <p>Відкрийте товар, натисніть «Поскаржитися» і опишіть причину.</p>
          {sent ? (
            <b>Звернення збережено{!cloud ? ' у локальній базі демо' : ''}.</b>
          ) : (
            <Form
              submit={async (f) => {
                if (await action('ticket', { text: f.get('text') })) setSent(true)
              }}
            >
              <label>
                Звернення до підтримки
                <textarea
                  required
                  placeholder="Опишіть проблему без паролів і платіжних даних"
                  name="text"
                  minLength={5}
                  maxLength={2000}
                />
              </label>
              <button className="primary">Надіслати звернення</button>
            </Form>
          )}
        </div>
      )}
    </div>
  )
}
