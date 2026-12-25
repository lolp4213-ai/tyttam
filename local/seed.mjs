export const demoId = (n) => 'aabbbccc-1234-4000-8000-' + String(n).padStart(12, '0')

const people = [
  ['Максим Бондар', 'max.b', 'Київ'],
  ['Софія Коваль', 'sofi.ko', 'Львів'],
  ['Андрій Мельник', 'andrii', 'Київ'],
  ['Олена Шевчук', 'olenka', 'Одеса'],
  ['Дмитро Савчук', 'dm.sav', 'Харків'],
  ['Ірина Левчук', 'ira.l', 'Дніпро'],
  ['Богдан Петренко', 'bohdan', 'Вінниця'],
  ['Аліна Мельник', 'alina', 'Київ'],
  ['Тарас Кравець', 'taras.k', 'Львів'],
]
const items = [
  [
    1,
    3,
    3,
    'iPhone 15 Pro 256 GB',
    34500,
    12,
    false,
    'Колір Natural Titanium. Батарея 93%. Носив у чохлі, екран без подряпин. Є коробка та кабель USB-C. Можна перевірити при зустрічі.',
  ],
  [
    2,
    2,
    2,
    'New Balance 2002R, 42',
    3800,
    34,
    true,
    'Нові кросівки з коробкою. Устілка 26,5 см. Не підійшов розмір. За запитом надішлю більше фото.',
  ],
  [
    4,
    4,
    1,
    'Шкіряна куртка oversize',
    2150,
    52,
    false,
    'Куртка з екошкіри на підкладці, розмір M. Довжина 62 см, ширина 58 см. Вдягала кілька разів.',
  ],
  [
    3,
    5,
    4,
    'AirPods Max Silver',
    14900,
    73,
    false,
    'Повнорозмірні навушники Apple у сріблястому кольорі. Чистий звук, шумозаглушення працює, у комплекті чохол.',
  ],
  [
    5,
    6,
    4,
    'Fujifilm X-T30 II',
    28900,
    98,
    false,
    'Компактна бездзеркальна камера. Об’єктив 15–45 мм, оригінальний акумулятор, зарядний пристрій і ремінець.',
  ],
  [
    9,
    8,
    6,
    'Крісло букле',
    4900,
    4,
    false,
    'М’яке крісло кремового кольору. Ширина 78 см. Самовивіз або доставка за домовленістю.',
  ],
  [
    6,
    7,
    4,
    'Sony PlayStation 5',
    16900,
    23,
    false,
    'Консоль з дисководом, геймпад і всі кабелі. Відмінно працює, можна протестувати.',
  ],
  [
    8,
    2,
    9,
    'Шкіряна сумка Mango',
    1450,
    40,
    true,
    'Сумка кольору темного шоколаду із застібкою та коротким ремінцем. Нова, з біркою.',
  ],
  [
    16,
    9,
    7,
    'Гірський велосипед Trek',
    23500,
    65,
    false,
    'Алюмінієва рама M, колеса 29 дюймів. Після техобслуговування.',
  ],
  [
    7,
    3,
    4,
    'MacBook Pro 14″ M1 Pro',
    42700,
    78,
    false,
    '16 ГБ оперативної пам’яті та SSD 512 ГБ. Працює тихо. Є коробка та зарядний пристрій.',
  ],
  [
    10,
    1,
    1,
    'Худі молочного кольору',
    980,
    113,
    false,
    'Щільне худі з бавовни в розмірі L. Без плям і пошкоджень.',
  ],
  [
    17,
    5,
    9,
    'Apple Watch Series 8',
    7200,
    137,
    false,
    'Годинник 45 мм, темний ремінець, у комплекті зарядний кабель.',
  ],
  [
    11,
    7,
    7,
    'Баскетбольний м’яч',
    650,
    185,
    true,
    'Новий м’яч для гри на майданчику, стандартний розмір 7.',
  ],
  [
    18,
    4,
    2,
    'Adidas Samba OG',
    3250,
    212,
    false,
    'Кросівки 39 розміру, натуральна шкіра. Взувала один раз.',
  ],
  [
    12,
    6,
    8,
    'Прогулянковий візочок',
    6200,
    245,
    false,
    'Легко складається, є великий кошик та накидка від дощу.',
  ],
  [
    13,
    9,
    5,
    'Легкосплавні диски R18',
    12500,
    301,
    false,
    'Комплект із чотирьох дисків 5×112. Рівні, без тріщин.',
  ],
  [14, 8, 9, 'Окуляри Ray-Ban', 2500, 410, false, 'Класична чорна оправа. Футляр та серветка додаються.'],
  [
    15,
    1,
    10,
    'Колекція платівок',
    1800,
    1480,
    false,
    'Вісім вінілових платівок з інструментальною музикою. Продаю разом.',
  ],
]

export const demoOrder = new Map(items.map(([pic], order) => [demoId(100 + pic), order]))
export async function seed(tx) {
  const q = (sql, ...args) => tx.query(sql, args)
  const image = async (uid, asset) => {
    const name = uid + '/' + asset + '.webp'
    await q("insert into storage.objects(bucket_id,name) values ('market',$1)", name)
    return name
  }
  for (const [i, [name, handle, city]] of people.entries()) {
    const id = demoId(i + 1)
    await q(
      "insert into auth.users(id,raw_user_meta_data,fixture) values ($1,jsonb_build_object('name',$2::text),true)",
      id,
      name,
    )
    await q(
      'update profiles set avatar=$1,city=$2,handle=$3 where id=$4',
      await image(id, 'person-' + (i + 1)),
      city,
      handle.replace('.', '_'),
      id,
    )
  }
  for (const [pic, owner, category, title, price, minutes, fresh, description] of items) {
    const seller = demoId(owner)
    await q(
      `insert into listings(id,seller,title,category,description,price,fresh,city,photos,created)
      values($1,$2,$3,$4,$5,$6,$7,$8,array[$9::text],now()-$10::int*interval '1 min')`,
      demoId(100 + pic),
      seller,
      title,
      category,
      description,
      price,
      fresh,
      people[owner - 1][2],
      await image(seller, 'item-' + pic),
      minutes,
    )
  }
  for (const [actor, target] of [
    [1, 2],
    [1, 3],
    [2, 1],
    [4, 1],
    [5, 1],
    [6, 2],
    [8, 3],
    [7, 3],
  ]) {
    await q('insert into follows values($1,$2)', demoId(actor), demoId(target))
  }
  await q('insert into likes values($1,$2),($1,$3)', demoId(1), demoId(102), demoId(108))
  for (const [buyer, seller, pic, messages] of [
    [1, 2, 2, ['Привіт! Кросівки ще є?', 'Привіт! Так, є в наявності 😊', 'Можу відправити сьогодні.']],
    [4, 1, 10, ['Добрий день, яка довжина рукава?', 'Вітаю! 64 см від плеча.', 'Дякую, мені підходить!']],
    [1, 3, 1, ['Вітаю! Чи можна оглянути телефон у Києві?', 'Так, давайте біля метро Золоті ворота.']],
  ]) {
    const chat = demoId(200 + pic)
    await q(
      'insert into chats(id,item,buyer,seller) values($1,$2,$3,$4)',
      chat,
      demoId(100 + pic),
      demoId(buyer),
      demoId(seller),
    )
    for (const [j, message] of messages.entries()) {
      const sender = j === 0 || (pic === 10 && j === 2) ? buyer : seller
      await q(
        `insert into messages(chat,sender,body,seen,created)
        values($1,$2,$3,$4,now()-$5::int*interval '1 min')`,
        chat,
        demoId(sender),
        message,
        pic === 1 || j !== messages.length - 1,
        4 + (pic === 1 ? 65 : pic * 3) - j,
      )
    }
  }
  for (const seller of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const buyer = demoId((seller % 9) + 1)
    const item = demoId(300 + seller),
      chat = demoId(400 + seller)
    await q(
      `insert into listings(id,seller,title,category,description,price,fresh,city,photos,status,created)
      select $1,seller,title,category,description,price,fresh,city,photos,'sold',now()-interval '10 days'
      from listings where seller=$2 limit 1`,
      item,
      demoId(seller),
    )
    await q(
      "insert into chats(id,item,buyer,seller,state,changed) values($1,$2,$3,$4,'done',now()-interval '9 days')",
      chat,
      item,
      buyer,
      demoId(seller),
    )
    await q(
      "insert into reviews values($1,$2,$3,5,$4,now()-interval '8 days')",
      chat,
      buyer,
      demoId(seller),
      seller % 2
        ? 'Стан повністю відповідає опису. Дякую за швидку відправку!'
        : 'Усе пройшло чудово, рекомендую!',
    )
  }
  await q(
    "insert into posts(actor,body) values ($1,'Звільняю місце в шафі. Пишіть, якщо потрібні додаткові заміри!')",
    demoId(1),
  )
}
