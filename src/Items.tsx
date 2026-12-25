import { useState } from 'react'
import {
  ArrowRight,
  Ban,
  Camera,
  Check,
  ChevronRight,
  Flag,
  MapPin,
  MessageCircle,
  Pencil,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { categories, cities, clock, day, money, score, type Listing } from './domain'
import { explain, photo, upload } from './api'
import { defaults, useApp } from './state'
import { Avatar, Dialog, Form, Gallery, Grid, Like, PageTitle } from './ui'

export function CityField({ value = '' }: { value?: string }) {
  return (
    <label>
      Місто
      <input
        name="city"
        placeholder="Наприклад, Львів"
        required
        minLength={2}
        maxLength={64}
        defaultValue={value}
        list="cities"
      />
      <datalist id="cities">
        {cities.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
    </label>
  )
}
export function Publish({ item }: { item?: Listing }) {
  const { me, go, change, action, notice } = useApp()
  const [photos, setPhotos] = useState(item?.photos || [])
  const [loading, setLoading] = useState(false)
  const [fresh, setFresh] = useState(item?.fresh || false)
  async function add(files: File[]) {
    if (files.length + photos.length > 8) {
      notice('Додайте до 8 фотографій')
      return
    }
    setLoading(true)
    try {
      for (const file of files) {
        const path = await upload(file)
        setPhotos((p) => [...p, path])
      }
    } catch (e) {
      notice(explain(e))
    } finally {
      setLoading(false)
    }
  }
  const submit = async (form: FormData) => {
    if (!photos.length) throw Error('Додайте хоча б одне фото')
    const ok = await action(
      item ? 'edit' : 'create',
      { ...Object.fromEntries(form), id: item?.id, photos, fresh },
      item ? 'Зміни збережено' : 'Оголошення опубліковано',
    )
    if (ok) {
      change(defaults)
      go(item ? '/item/' + item.id : '/', true)
    }
  }
  return (
    <div className="narrow">
      <PageTitle>{item ? 'Редагувати оголошення' : 'Нове оголошення'}</PageTitle>
      <Form submit={submit} className="panel stack">
        <div>
          <b>Фотографії · {photos.length}/8</b>
          <p className="hint mt-1">Перше фото стане обкладинкою. JPEG, PNG або WebP до 5 МБ.</p>
          <div className="flex flex-wrap gap-3 mt-4">
            {photos.map((p, i) => (
              <div className="uploadThumb" key={p}>
                <button
                  type="button"
                  title="Зробити обкладинкою"
                  onClick={() => setPhotos([p, ...photos.filter((t) => t !== p)])}
                >
                  <img src={photo(p)} alt={'Фото ' + (i + 1)} />
                </button>
                <button
                  type="button"
                  aria-label="Прибрати фото"
                  onClick={() => setPhotos(photos.filter((t) => t !== p))}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            {photos.length < 8 && (
              <label className="uploadBtn">
                <Camera size={24} />
                {loading ? 'Обробка…' : 'Додати фото'}
                <input
                  className="sr-only"
                  type="file"
                  disabled={loading}
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    void add(Array.from(e.target.files || []))
                    e.target.value = ''
                  }}
                />
              </label>
            )}
          </div>
        </div>
        <label>
          Назва товару
          <input
            name="title"
            defaultValue={item?.title}
            minLength={3}
            maxLength={100}
            required
            placeholder="Що продаєте?"
          />
        </label>
        <label>
          Категорія
          <select name="category" required defaultValue={item?.category || ''}>
            <option value="" disabled>
              Оберіть категорію
            </option>
            {categories.slice(1).map((c, i) => (
              <option key={c} value={i + 1}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          Опис
          <textarea
            name="description"
            defaultValue={item?.description}
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            placeholder="Опишіть річ, її особливості та стан"
          />
        </label>
        <div className="formRow">
          <label>
            Ціна, ₴
            <input
              name="price"
              defaultValue={item?.price}
              required
              type="number"
              inputMode="numeric"
              min={1}
              max={999999999}
              placeholder="0"
            />
          </label>
          <CityField value={item?.city || me?.city} />
        </div>
        <div>
          <b>Стан товару</b>
          <div className="segmented mt-2">
            {['Вживаний', 'Новий'].map((t, i) => (
              <button type="button" aria-pressed={fresh === !!i} onClick={() => setFresh(!!i)} key={t}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <button disabled={loading} className="primary">
          {item ? 'Зберегти зміни' : 'Опублікувати'}
          <ArrowRight size={19} />
        </button>
      </Form>
    </div>
  )
}

export function Item({ item }: { item: Listing }) {
  const { data, me, go, action, notice, need } = useApp()
  const [modal, setModal] = useState('')
  const owner = me?.id === item.seller
  const seller = data.profiles.find((p) => p.id === item.seller)!
  const others = data.listings.filter(
    (l) => l.status === 'active' && l.id !== item.id && l.category === item.category,
  )
  const close = () => setModal('')
  async function contact() {
    const id = await action('chat', { id: item.id })
    if (typeof id === 'string') go('/chats/' + id)
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ url: location.href, title: item.title })
      else {
        await navigator.clipboard.writeText(location.href)
        notice('Посилання скопійовано')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setModal('share')
    }
  }
  return (
    <>
      <PageTitle
        action={
          <button className="icon" aria-label="Поділитися" onClick={share}>
            <Share2 size={20} />
          </button>
        }
      >
        {categories[item.category]}
      </PageTitle>
      <div className="itemLayout">
        <Gallery item={item} />
        <section className="panel stack">
          <div className="flex gap-4 items-start">
            <h1 className="flex-1">{item.title}</h1>
            <Like item={item} />
          </div>
          <strong className="price">{money(item.price)}</strong>
          <div className="flex items-center flex-wrap gap-2 muted text-sm">
            <MapPin size={16} />
            {item.city} · {day(item.created)}, {clock(item.created)} · {item.fresh ? 'Новий' : 'Вживаний'}
          </div>
          {item.status !== 'active' ? (
            <div className="secondary">{item.status === 'sold' ? 'Продано' : 'У резерві'}</div>
          ) : owner ? (
            <div className="flex gap-3">
              <button className="primary flex-1" onClick={() => go('/edit/' + item.id)}>
                <Pencil size={18} />
                Редагувати
              </button>
              <button className="secondary danger" aria-label="Видалити" onClick={() => setModal('delete')}>
                <Trash2 size={19} />
              </button>
            </div>
          ) : (
            <button className="primary" onClick={contact}>
              <MessageCircle size={20} />
              Написати продавцю
            </button>
          )}
          <button className="seller" onClick={() => go('/user/' + seller.id)}>
            <Avatar user={seller} size={50} />
            <span className="text-left flex-1">
              <b>{seller.name}</b>
              <span className="flex items-center gap-1 text-sm muted">
                <Star size={15} className="star" />
                {score(data, seller.id)} · @{seller.handle}
              </span>
            </span>
            <ChevronRight />
          </button>
          <div>
            <h3 className="mb-2">Опис</h3>
            <p className="whitespace-pre-wrap">{item.description}</p>
          </div>
          {!owner && (
            <div className="flex flex-wrap gap-5 muted text-sm">
              <button className="textButton" onClick={() => need() && setModal('report')}>
                <Flag size={16} />
                Поскаржитися
              </button>
              <button className="textButton" onClick={() => need() && setModal('block')}>
                <Ban size={16} />
                Заблокувати
              </button>
            </div>
          )}
        </section>
      </div>
      {!!others.length && (
        <>
          <h2 className="my-6">Схожі оголошення</h2>
          <Grid items={others} />
        </>
      )}
      {modal === 'share' && (
        <Dialog title="Поділитися" close={close}>
          <input value={location.href} readOnly onFocus={(e) => e.target.select()} />
        </Dialog>
      )}
      {modal === 'report' && (
        <Dialog title="Скарга на оголошення" close={close}>
          <Form
            submit={async (f) => {
              if (
                await action(
                  'report',
                  { id: item.id, text: f.get('text') },
                  'Скаргу збережено для розгляду',
                )
              )
                close()
            }}
          >
            <label>
              Причина
              <textarea
                required
                minLength={3}
                maxLength={1000}
                name="text"
                placeholder="Що не так із цим оголошенням?"
              />
            </label>
            <button className="primary">Надіслати скаргу</button>
          </Form>
        </Dialog>
      )}
      {modal === 'delete' && (
        <Dialog title="Видалити оголошення?" close={close}>
          <p className="mb-5">«{item.title}» зникне з каталогу та профілю.</p>
          <button
            className="primary w-full"
            onClick={async () => {
              if (await action('delete', { id: item.id }, 'Оголошення видалено')) go('/', true)
            }}
          >
            Видалити оголошення
          </button>
        </Dialog>
      )}
      {modal === 'block' && <Block id={seller.id} close={close} />}
    </>
  )
}
export function Block({ id, close }: { id: string; close: () => void }) {
  const { action, go } = useApp()
  return (
    <Dialog title="Заблокувати користувача?" close={close}>
      <p className="mb-5">
        Оголошення та діалоги зникнуть із вашого списку, а резерв буде скасовано. Розблокувати користувача
        можна в налаштуваннях.
      </p>
      <button
        className="primary w-full"
        onClick={async () => {
          if (await action('block', { id }, 'Користувача заблоковано')) {
            close()
            go('/', true)
          }
        }}
      >
        <Check />
        Заблокувати
      </button>
    </Dialog>
  )
}
