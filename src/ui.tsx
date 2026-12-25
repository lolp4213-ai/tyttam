import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Heart, MapPin, SearchX, X } from 'lucide-react'
import { photo } from './api'
import { ago, money, type Listing, type Profile } from './domain'
import { useApp } from './state'

export function Avatar({ user, size = 44 }: { user?: Profile; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {user?.avatar ? <img src={photo(user.avatar)} alt="" /> : user?.name.charAt(0).toUpperCase() || 'Т'}
    </span>
  )
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { toast } = useApp()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      className={wide ? 'wide' : ''}
    >
      <div className="dialogContent">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2>{title}</h2>
          <button aria-label="Закрити" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
        {toast && (
          <div role="status" className="dialogNotice">
            {toast}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const { back } = useApp()
  return (
    <div className="pageTitle">
      <button className="icon" aria-label="Назад" onClick={back}>
        <ArrowLeft />
      </button>
      <h1 className="flex-1">{children}</h1>
      {action}
    </div>
  )
}
export function Empty({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <SearchX size={36} />
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children}
    </div>
  )
}
export function Form({
  submit,
  children,
  className = 'stack',
}: {
  submit: (form: FormData) => Promise<unknown>
  children: ReactNode
  className?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await submit(new FormData(e.currentTarget))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={onSubmit} className={className} aria-busy={busy}>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  )
}

export function Like({ item }: { item: Listing }) {
  const { data, action } = useApp()
  const liked = data.likes.includes(item.id)
  return (
    <button
      aria-label={liked ? 'Видалити з обраного' : 'Додати в обране'}
      aria-pressed={liked}
      className={'like ' + (liked ? 'liked' : '')}
      onClick={() => action(liked ? 'unlike' : 'like', { id: item.id })}
    >
      <Heart size={20} fill={liked ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Grid({
  items,
  empty = 'Оголошень поки немає',
  children,
}: {
  items: Listing[]
  empty?: string
  children?: ReactNode
}) {
  const { go } = useApp()
  const [count, setCount] = useState(30)
  if (!items.length) return <Empty title={empty}>{children}</Empty>
  return (
    <>
      <div className="products">
        {items.slice(0, count).map((l, i) => (
          <article className="product" key={l.id}>
            <a
              href={'/item/' + l.id}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey) {
                  e.preventDefault()
                  go(e.currentTarget.pathname)
                }
              }}
            >
              <div className="cover">
                <img loading={i < 10 ? 'eager' : 'lazy'} src={photo(l.photos[0])} alt={l.title} />
                {l.status !== 'active' && (
                  <span className="tag">{l.status === 'sold' ? 'Продано' : 'У резерві'}</span>
                )}
                {l.photos.length > 1 && (
                  <span className="dots">
                    {l.photos.map((p) => (
                      <i key={p} />
                    ))}
                  </span>
                )}
              </div>
              <div className="productText">
                <h3 title={l.title}>{l.title}</h3>
                <strong>{money(l.price)}</strong>
                <div className="meta">
                  <MapPin size={14} />
                  <span>{l.city}</span>
                  <b>·</b>
                  <time dateTime={l.created}>{ago(l.created)}</time>
                </div>
              </div>
            </a>
            <Like item={l} />
          </article>
        ))}
      </div>
      {items.length > count && (
        <button className="secondary mx-auto mt-8" onClick={() => setCount(count + 30)}>
          Показати ще
        </button>
      )}
    </>
  )
}
export function Gallery({ item }: { item: Listing }) {
  const [index, setIndex] = useState(0)
  const [large, setLarge] = useState(false)
  const paths = item.photos
  const move = (step: number) => setIndex((i) => (i + step + paths.length) % paths.length)
  const image = (
    <div
      className="galleryShot"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1)
        if (e.key === 'ArrowLeft') move(-1)
      }}
    >
      <button className="w-full" aria-label="Переглянути фото" onClick={() => setLarge(!large)}>
        <img src={photo(paths[index] || paths[0])} alt={item.title} />
      </button>
      {paths.length > 1 && (
        <>
          <button className="icon prev" aria-label="Попереднє фото" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button className="icon next" aria-label="Наступне фото" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </>
      )}
    </div>
  )
  return (
    <div>
      {image}
      {paths.length > 1 && (
        <div className="flex gap-2 mt-3 flex-wrap">
          {paths.map((p, i) => (
            <button
              key={p}
              aria-label={'Фото ' + (i + 1)}
              onClick={() => setIndex(i)}
              className={'thumb ' + (index === i ? 'selected' : '')}
            >
              <img src={photo(p)} alt="" />
            </button>
          ))}
        </div>
      )}
      {large && (
        <Dialog wide title={item.title} close={() => setLarge(false)}>
          {image}
        </Dialog>
      )}
    </div>
  )
}
