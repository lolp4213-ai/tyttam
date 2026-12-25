import { createRoot } from 'react-dom/client'
import { AppProvider, useApp } from './state'
import { Home, Header, Dock, Filters, Notifications } from './Home'
import { Item, Publish } from './Items'
import { Account, Auth, ProfilePage } from './Profile'
import { Chats } from './Chats'
import { Empty, Grid, PageTitle } from './ui'
import { cloud } from './api'
import '@fontsource-variable/manrope'
import './style.css'
import './pages.css'

function Route() {
  const { data, me, path, show, go } = useApp()
  const [, section, id] = path.split('/')
  const item = data.listings.find((l) => l.id === id)
  if (!section) return <Home />
  if (section === 'item' && item) return <Item item={item} />
  if (section === 'user' && data.profiles.some((p) => p.id === id)) return <ProfilePage id={id} />
  if (!me)
    return (
      <Empty title="Увійдіть, щоб продовжити">
        <button className="primary" onClick={() => show('auth')}>
          Увійти
        </button>
      </Empty>
    )
  if (section === 'profile') return <ProfilePage id={me.id} />
  if (section === 'create') return <Publish />
  if (section === 'edit' && item?.seller === me.id && item.status === 'active')
    return <Publish item={item} />
  if (section === 'likes')
    return (
      <>
        <PageTitle>Обране</PageTitle>
        <Grid
          items={data.listings.filter((l) => data.likes.includes(l.id))}
          empty="Додавайте улюблені товари сердечком"
        >
          <button className="secondary" onClick={() => go('/')}>
            До оголошень
          </button>
        </Grid>
      </>
    )
  if (section === 'chats') return <Chats id={id} />
  if (section === 'account') return <Account section={id} />
  return (
    <Empty title="Сторінка недоступна">
      <button className="primary" onClick={() => go('/')}>
        На головну
      </button>
    </Empty>
  )
}
function App() {
  const { popup, path, ready, error, refresh } = useApp()
  const chat = path.startsWith('/chats/')
  return (
    <div className={chat ? 'reading' : ''}>
      <Header />
      <main className="wrap">
        {error && (
          <div className="error my-5">
            {error}{' '}
            <button className="link" onClick={refresh}>
              Спробувати ще
            </button>
          </div>
        )}
        {ready ? <Route key={path} /> : !error && <div className="loading" aria-label="Завантаження" />}
      </main>
      {!path.startsWith('/chats') && (
        <footer className="wrap">
          <span>TytTam · Купуй. Продавай. Легко.</span>
          <span>{cloud ? 'Beta' : 'Локальне демо · Beta'}</span>
        </footer>
      )}
      <Dock />
      {popup === 'auth' && <Auth />}
      {popup === 'notifications' && <Notifications />}
      {(popup === 'city' || popup === 'filter') && <Filters />}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <AppProvider>
    <App />
  </AppProvider>,
)
