export const categories = [
  'Усі категорії',
  'Одяг',
  'Взуття',
  'Телефони',
  'Комп’ютери та техніка',
  'Автомобільні товари',
  'Дім та інтер’єр',
  'Спорт',
  'Дитячі товари',
  'Аксесуари',
  'Інше',
]
export const shortNames = [
  'Усі',
  'Одяг',
  'Взуття',
  'Телефони',
  'Техніка',
  'Авто',
  'Для дому',
  'Спорт',
  'Дитяче',
  'Аксесуари',
  'Інше',
]
export const cities = [
  'Київ',
  'Львів',
  'Одеса',
  'Харків',
  'Дніпро',
  'Вінниця',
  'Запоріжжя',
  'Івано-Франківськ',
  'Тернопіль',
  'Полтава',
  'Луцьк',
  'Житомир',
  'Чернівці',
  'Черкаси',
  'Суми',
  'Чернігів',
  'Рівне',
  'Миколаїв',
  'Кривий Ріг',
  'Ужгород',
  'Хмельницький',
  'Кропивницький',
  'Херсон',
]
export interface Profile {
  id: string
  name: string
  handle: string
  city: string
  avatar: string | null
}
export interface Listing {
  id: string
  seller: string
  title: string
  category: number
  price: number
  photos: string[]
  description: string
  city: string
  created: string
  fresh: boolean
  status: 'active' | 'reserved' | 'sold'
  demoOrder?: number
}
export interface Chat {
  id: string
  item: string
  buyer: string
  seller: string
  changed: string
  state: 'open' | 'offered' | 'done'
}
export interface Message {
  id: string
  chat: string
  sender: string
  kind: 'text' | 'photo' | 'voice' | 'video'
  media: string | null
  body: string
  seen: boolean
  created: string
}
interface Post {
  actor: string
  id: string
  body: string
  created: string
}
interface Review {
  actor: string
  target: string
  chat: string
  stars: number
  body: string
  created: string
}
interface Follow {
  actor: string
  target: string
}
export interface Data {
  me?: string
  profiles: Profile[]
  listings: Listing[]
  likes: string[]
  chats: Chat[]
  messages: Message[]
  follows: Follow[]
  blocks: string[]
  posts: Post[]
  reviews: Review[]
}
export const empty: Data = {
  profiles: [],
  listings: [],
  likes: [],
  chats: [],
  messages: [],
  follows: [],
  blocks: [],
  posts: [],
  reviews: [],
}
export const money = (price: number) => price.toLocaleString('uk-UA') + ' ₴'
export const clock = (date: string) =>
  new Date(date).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
export const day = (date: string) =>
  new Date(date).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })
export function ago(date: string) {
  const d = new Date(date)
  const minutes = Math.floor((Date.now() - d.getTime()) / 60000)
  if (minutes < 1) return 'щойно'
  if (minutes < 60) return minutes + ' хв тому'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' год тому'
  return day(date)
}
export const other = (c: Chat, id?: string) => (c.buyer === id ? c.seller : c.buyer)
export const score = (data: Data, id: string) => {
  const ratings = data.reviews.filter((r) => r.target === id)
  return ratings.length ? (ratings.reduce((s, r) => s + r.stars, 0) / ratings.length).toFixed(1) : '—'
}
export const isUnread = (m: Message, me?: string) => !m.seen && m.sender !== me
export type Op =
  | 'like'
  | 'unlike'
  | 'follow'
  | 'unfollow'
  | 'block'
  | 'unblock'
  | 'chat'
  | 'send'
  | 'read'
  | 'post'
  | 'remove_post'
  | 'offer'
  | 'cancel'
  | 'complete'
  | 'report'
  | 'review'
  | 'ticket'
  | 'profile'
  | 'edit'
  | 'create'
  | 'delete'
export type Fields = Record<string, unknown>
export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'demo' | 'logout'
