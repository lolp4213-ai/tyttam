import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { empty, type Data, type Profile, type Op, type Fields, type AuthMode, type Message } from './domain'
import { auth, cloud, execute, explain, snapshot } from './api'

export type Filter = {
  category: number
  city: string
  query: string
  condition: string
  min: string
  max: string
  sort: string
  tab: number
}
export const defaults: Filter = {
  category: 0,
  query: '',
  city: '',
  condition: '',
  min: '',
  max: '',
  sort: '',
  tab: 0,
}
type Popup = 'auth' | 'notifications' | 'city' | 'filter' | ''
interface Store {
  data: Data
  me?: Profile
  path: string
  go: (url: string, replace?: boolean) => void
  back: () => void
  action: (op: Op, body: Fields, success?: string) => Promise<string | boolean>
  login: (mode: AuthMode, fields?: Parameters<typeof auth>[1]) => Promise<boolean>
  notice: (message: string) => void
  popup: Popup
  show: (v: Popup) => void
  need: () => boolean
  filter: Filter
  change: (f: Partial<Filter>) => void
  refresh: () => Promise<void>
  ready: boolean
  error: string
  toast: string
}
const Context = createContext<Store>(null!)
export const useApp = () => useContext(Context)
export function AppProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(location.pathname)
  const [filter, setFilter] = useState(defaults)
  const [popup, show] = useState<Popup>(new URLSearchParams(location.search).has('recovery') ? 'auth' : '')
  const [data, setData] = useState(empty)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [toast, setToast] = useState('')
  const timer = useRef(0)
  const count = useRef(0)
  const me = data.profiles.find((p) => p.id === data.me)
  const notice = useCallback((m: string) => {
    setToast(m)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3500)
  }, [])
  const refresh = useCallback(async () => {
    const version = ++count.current
    try {
      const updated = await snapshot()
      if (version === count.current) {
        setData(updated)
        setReady(true)
        setError('')
      }
    } catch (e) {
      if (version === count.current) setError(explain(e))
    }
  }, [])
  useEffect(() => {
    void refresh()
    const onFocus = () => {
      if (!document.hidden) void refresh()
    }
    const interval = window.setInterval(onFocus, cloud ? 60000 : path.startsWith('/chats') ? 3000 : 20000)
    const listener = cloud?.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') show('auth')
      if (event === 'SIGNED_OUT') setData(empty)
      if (event !== 'INITIAL_SESSION') window.setTimeout(refresh, 0)
    })
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(interval)
      listener?.data.subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [refresh, path.startsWith('/chats')])
  useEffect(() => {
    const client = cloud
    if (!client || !data.me) return
    const userId = data.me
    const merge = ({ new: row }: { new: Message }) => {
      setData((current) => {
        if (current.me !== userId || !current.chats.some((c) => c.id === row.chat)) return current
        const messages = current.messages.filter((m) => m.id !== row.id)
        messages.push(row)
        messages.sort((a, b) => Date.parse(a.created) - Date.parse(b.created))
        return { ...current, messages }
      })
    }
    const channel = client
      .channel('inbox-' + userId)
      .on<Message>('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, merge)
      .on<Message>('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, merge)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chats' }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chats' }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void refresh()
      })
    return () => {
      void client.removeChannel(channel)
    }
  }, [data.me, refresh])
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const pop = () => {
      show('')
      setPath(location.pathname)
      const y = history.state?.y || 0
      requestAnimationFrame(() => window.scrollTo(0, y))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  function go(url: string, replace = false) {
    show('')
    if (!replace) history.replaceState({ ...history.state, y: window.scrollY }, '')
    if (url !== location.pathname || location.search || replace) {
      if (replace) history.replaceState({ depth: history.state?.depth || 0 }, '', url)
      else history.pushState({ depth: (history.state?.depth || 0) + 1 }, '', url)
      setPath(url)
    }
    window.scrollTo(0, 0)
  }
  const back = () => (history.state?.depth ? history.back() : go('/', true))
  const need = () => {
    if (!me) show('auth')
    return !!me
  }
  async function action(op: Op, body: Fields, success?: string) {
    if (!need()) return false
    try {
      const result = await execute(op, body)
      await refresh()
      if (success) notice(success)
      return result || true
    } catch (e) {
      notice(explain(e))
      return false
    }
  }
  const login: Store['login'] = async (mode, fields) => {
    try {
      const ok = await auth(mode, fields)
      if (mode === 'forgot' || !ok) return false
      setData(empty)
      setReady(false)
      setFilter(defaults)
      go('/', true)
      await refresh()
      notice(
        mode === 'logout'
          ? 'Ви вийшли з акаунта'
          : mode === 'reset'
            ? 'Пароль оновлено'
            : 'Вітаємо в TytTam!',
      )
      return true
    } catch (e) {
      throw Error(explain(e))
    }
  }
  return (
    <Context.Provider
      value={{
        data,
        me,
        path,
        go,
        back,
        action,
        login,
        notice,
        show,
        popup,
        need,
        filter,
        toast,
        change: (part) => setFilter((f) => ({ ...f, ...part })),
        refresh,
        ready,
        error,
      }}
    >
      {children}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </Context.Provider>
  )
}
