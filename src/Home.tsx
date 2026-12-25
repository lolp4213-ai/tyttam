import { useState } from 'react'
import {
  ArrowDownUp,
  Bell,
  Check,
  ChevronDown,
  Heart,
  House,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { defaults, useApp } from './state'
import { categories, cities, shortNames, isUnread, other, ago } from './domain'
import { Avatar, Dialog, Grid, Empty } from './ui'

export function Header() {
  const { go, show, need, filter, change, me, data, path } = useApp()
  const unread = data.messages.some((m) => isUnread(m, data.me))
  const home = () => {
    go('/')
    change(defaults)
  }
  return (
    <header>
      <div className="wrap headerInner">
        <button className="brand" onClick={home} title="Купуй. Продавай. Легко.">
          <img alt="" src="/mark.svg" />
          TytTam
        </button>
        <form
          className="search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            go('/')
            ;(document.activeElement as HTMLElement)?.blur()
          }}
        >
          <Search size={21} />
          <input
            aria-label="Пошук"
            placeholder="Що шукаєте?"
            value={filter.query}
            onChange={(e) => {
              change({ query: e.target.value })
              if (path !== '/') go('/')
            }}
          />
          {filter.query && (
            <button type="button" aria-label="Очистити пошук" onClick={() => change({ query: '' })}>
              <X size={18} />
            </button>
          )}
          <button type="button" className="location" onClick={() => show('city')}>
            <MapPin size={19} />
            <span>{filter.city || 'Вся Україна'}</span>
            <ChevronDown size={16} />
          </button>
        </form>
        <button className="primary newListing" onClick={() => need() && go('/create')}>
          <Plus size={21} />
          Подати оголошення
        </button>
        <button className="bell" aria-label="Сповіщення" onClick={() => need() && show('notifications')}>
          <Bell size={24} />
          {unread && <i />}
        </button>
        <button
          className="account"
          aria-label={me ? 'Мій профіль' : 'Увійти'}
          onClick={() => (me ? go('/profile') : show('auth'))}
        >
          {me ? <Avatar user={me} size={42} /> : <UserRound />}
        </button>
      </div>
    </header>
  )
}
export function Dock() {
  const { path, go, need, change, data } = useApp()
  const unread = data.messages.filter((m) => isUnread(m, data.me)).length
  return (
    <nav className="dock" aria-label="Основна навігація">
      {[House, MessageCircle, Plus, Heart, UserRound].map((Icon, i) => {
        const url = ['/', '/chats', '/create', '/likes', '/profile'][i]
        const label = ['Головна', 'Чати', 'Створити оголошення', 'Лайки', 'Профіль'][i]
        const active = path === url || (i === 1 && path.startsWith('/chats/'))
        return (
          <button
            key={label}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={i === 2 ? 'add' : ''}
            onClick={() => {
              if (i === 0) {
                change(defaults)
                go('/')
              } else if (need()) go(url)
            }}
          >
            <span>
              <Icon
                size={i === 2 ? 29 : 23}
                strokeWidth={i === 2 ? 2.4 : 2}
                fill={active && !i ? 'currentColor' : 'none'}
              />
              {i === 1 && unread > 0 && <b>{unread}</b>}
            </span>
            {i !== 2 && label}
          </button>
        )
      })}
    </nav>
  )
}
export function Home() {
  const { data, filter: f, change, show, go, need } = useApp()
  const { query, category, city, condition, min, max, sort, tab } = f
  const [order, setOrder] = useState(false)
  const active = [city, condition, min || max].filter(Boolean).length
  const likedCategories = data.listings.filter((l) => data.likes.includes(l.id)).map((l) => l.category)
  const following = data.follows.filter((v) => v.actor === data.me).map((v) => v.target)
  const rank = (item: (typeof data.listings)[number]) => {
    const age = (Date.now() - Date.parse(item.created)) / 60000
    if (age < 3) return 100000 - age
    if (item.demoOrder !== undefined) return -10000 - item.demoOrder
    return (
      (following.includes(item.seller) ? 400 : 0) +
      (likedCategories.includes(item.category) ? 150 : 0) -
      age / 60
    )
  }
  const items = data.listings
    .filter(
      (l) =>
        l.status === 'active' &&
        (!category || l.category === category) &&
        (!city || city.toLowerCase() === l.city.toLowerCase()) &&
        (!min || l.price >= +min) &&
        (!max || l.price <= +max) &&
        (!condition || l.fresh === (condition === 'new')) &&
        query
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((word) =>
            [l.title, l.description, categories[l.category], shortNames[l.category]]
              .join(' ')
              .toLowerCase()
              .includes(word),
          ),
    )
    .sort((a, b) =>
      sort === 'cheap'
        ? a.price - b.price
        : sort === 'pricey'
          ? b.price - a.price
          : tab
            ? Date.parse(b.created) - Date.parse(a.created)
            : rank(b) - rank(a),
    )
  return (
    <>
      <section className="categories" aria-label="Категорії">
        {shortNames.map((name, i) => (
          <button
            key={name}
            title={categories[i]}
            aria-label={categories[i]}
            aria-pressed={i === category}
            onClick={(e) => {
              change({ category: i === category ? 0 : i })
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
            }}
          >
            <span>
              {i === 0 ? (
                <LayoutGrid size={34} strokeWidth={2} />
              ) : (
                <img draggable={false} src={'/images/category-' + i + '.webp'} alt="" />
              )}
            </span>
            {name}
          </button>
        ))}
      </section>
      <section className="feed">
        <div className="toolbar">
          <div className="tabs">
            {['Для тебе', 'Нові оголошення'].map((label, i) => (
              <button key={label} aria-pressed={i === tab} onClick={() => change({ tab: i, sort: '' })}>
                {!i && <Sparkles size={21} />}
                {label}
              </button>
            ))}
          </div>
          <div className="tools">
            <button
              className={'tool ' + (active ? 'accent' : '')}
              aria-label="Фільтри"
              onClick={() => show('filter')}
            >
              <SlidersHorizontal size={18} />
              <span>Фільтри</span>
              {active || null}
            </button>
            <div className="relative">
              <button
                className={'tool ' + (sort ? 'accent' : '')}
                aria-label="Сортування"
                onClick={() => setOrder(!order)}
              >
                <ArrowDownUp size={18} />
                <span>
                  {sort === 'cheap'
                    ? 'Спочатку дешевші'
                    : sort === 'pricey'
                      ? 'Спочатку дорожчі'
                      : 'Сортування'}
                </span>
                <ChevronDown className="sortArrow" size={16} />
              </button>
              {order && (
                <>
                  <button
                    className="fixed inset-0 z-10"
                    aria-label="Закрити сортування"
                    onClick={() => setOrder(false)}
                  />
                  <div className="dropdown">
                    {[
                      ['', tab ? 'Спочатку нові' : 'Рекомендовані'],
                      ['cheap', 'Спочатку дешевші'],
                      ['pricey', 'Спочатку дорожчі'],
                    ].map(([id, name]) => (
                      <button
                        key={id}
                        onClick={() => {
                          change({ sort: id })
                          setOrder(false)
                        }}
                      >
                        {name}
                        {sort === id && <Check size={17} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        {(active > 0 || query || category > 0) && (
          <div className="flex items-center flex-wrap gap-3 mb-5 text-sm">
            <b>Знайдено {items.length}</b>
            {category > 0 && <span>{categories[category]}</span>}
            {city && <span>{city}</span>}
            <button className="link" onClick={() => change(defaults)}>
              Скинути все
            </button>
          </div>
        )}
        {!data.listings.some(item=>item.status==='active') && !query && !category && !active ? (
          <div className="panel empty">
            <img src="/mark.svg" alt="" width={55}/>
            <h2>Купуй. Продавай. Легко.</h2>
            <p>Поки що тут немає оголошень. Додайте першу річ і знайдіть для неї покупця.</p>
            <button className="primary" onClick={()=>need() && go('/create')}><Plus size={20}/>Створити перше оголошення</button>
          </div>
        ) : <Grid items={items} empty="Нічого не знайдено">
          <button className="secondary" onClick={() => change(defaults)}>
            Очистити фільтри
          </button>
        </Grid>}
      </section>
    </>
  )
}

export function Filters() {
  const { filter, change, popup, show, go, data } = useApp()
  const [local, set] = useState(filter)
  const [query, setQuery] = useState('')
  const close = () => show('')
  const locations = Array.from(new Set([...cities, ...data.listings.map((l) => l.city)]))
  if (popup === 'city')
    return (
      <Dialog title="Оберіть місто" close={close}>
        <input placeholder="Знайти місто" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="list max-h-80 overflow-auto mt-3">
          {['', ...locations.filter((c) => c.toLowerCase().includes(query.toLowerCase().trim()))].map(
            (city) => (
              <button
                key={city}
                onClick={() => {
                  change({ city })
                  go('/')
                }}
              >
                <MapPin />
                {city || 'Вся Україна'}
                {city === filter.city && <Check className="accent ml-auto" />}
              </button>
            ),
          )}
        </div>
      </Dialog>
    )
  return (
    <Dialog title="Фільтри" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          change(local)
          go('/')
        }}
      >
        <label>
          Категорія
          <select value={local.category} onChange={(e) => set({ ...local, category: +e.target.value })}>
            {categories.map((c, i) => (
              <option key={c} value={i}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          Місто
          <select value={local.city} onChange={(e) => set({ ...local, city: e.target.value })}>
            <option value="">Вся Україна</option>
            {locations.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Ціна, ₴
          <span className="flex gap-3">
            <input
              type="number"
              min="0"
              max={local.max || 999999999}
              placeholder="Від"
              value={local.min}
              onChange={(e) => set({ ...local, min: e.target.value })}
            />
            <input
              type="number"
              min={local.min || 0}
              placeholder="До"
              value={local.max}
              onChange={(e) => set({ ...local, max: e.target.value })}
            />
          </span>
        </label>
        <div>
          <b>Стан</b>
          <div className="segmented mt-2">
            {[
              ['', 'Будь-який'],
              ['new', 'Новий'],
              ['used', 'Вживаний'],
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={local.condition === key}
                onClick={() => set({ ...local, condition: key })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button className="primary">Застосувати</button>
        <button type="button" className="link" onClick={() => set(defaults)}>
          Скинути фільтри
        </button>
      </form>
    </Dialog>
  )
}

export function Notifications() {
  const { data, go, show } = useApp()
  const list = data.messages.filter((m) => isUnread(m, data.me)).reverse()
  return (
    <Dialog title="Сповіщення" close={() => show('')}>
      <div className="list">
        {list.map((m) => {
          const chat = data.chats.find((c) => c.id === m.chat)!
          const person = data.profiles.find((p) => p.id === other(chat, data.me))
          return (
            <button key={m.id} onClick={() => go('/chats/' + m.chat)}>
              <Avatar user={person} />
              <span className="flex-1 min-w-0">
                <b>{person?.name}</b>
                <span className="block muted truncate">{m.body || 'Фото'}</span>
              </span>
              <small>{ago(m.created)}</small>
            </button>
          )
        })}
      </div>
      {!list.length && <Empty title="Нових повідомлень немає" />}
    </Dialog>
  )
}
