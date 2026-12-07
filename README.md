# Shengke Consulting Website

Корпоративный сайт **ТОО «Shengke Consulting»** — самостоятельная казахстанская компания (юридическое и бухгалтерско-налоговое сопровождение). Сотрудничество с китайской фирмой Shengke Law Firm упоминается только в блоках «О компании», «Партнёрская сеть в Китае» и в карточке Ло Чанци.

## Живые адреса

| Среда | URL |
|-------|-----|
| Продакшен | https://shengkeconsulting.kz |
| www | https://www.shengkeconsulting.kz → редирект на основной |

Язык по умолчанию: **казахский (KK)**. Также: RU / EN / 中文.

## Стек

- Next.js (App Router) + TypeScript
- Tailwind CSS
- 4 языка: `kk` / `ru` / `en` / `zh`
- Запись на консультацию (`/api/consultation`) с согласием на ПДн
- Админ-панель `/admin` для заявок
- WhatsApp / WeChat
- Политика конфиденциальности `/privacy`

## Запуск локально

```bash
npm install
npm run dev
```

Откроется редирект на `/kk`.

```bash
npm run build
npm start
```

Для админки локально задайте:

```bash
export APP_ADMIN_TOKEN='your-secret-token'
# опционально для постоянного хранения заявок
export DATABASE_URL='postgres://...'
```

## Структура страниц

- `/[locale]` — главная
- `/[locale]/about` — о компании
- `/[locale]/services` и `/[locale]/services/[slug]` — услуги
- `/[locale]/cases` — кейсы
- `/[locale]/team` — команда
- `/[locale]/contact` — контакты и реквизиты
- `/[locale]/consultation` — запись на консультацию
- `/[locale]/privacy` — политика конфиденциальности
- `/admin` — заявки + правка контактов и текстов сайта (закрыто токеном)

## Дизайн (бренд)

| Роль | Цвет |
|------|------|
| Основной | `#133269` |
| Акцент | `#2F5BD3` |
| Фон | `#EEF2F9` |
| Золото | `#C9A227` |

## Деплой

Production собирается из ветки `main`. Подробности: `docs/DEPLOY.md`.

Нужные env:

- `RESEND_API_KEY`, `RESEND_FROM`, `LEADS_TO_EMAIL` — письма по заявкам
- `APP_ADMIN_TOKEN` — вход в `/admin`
- `DATABASE_URL` — Postgres для заявок (рекомендуется)

## Формы

Заявки принимаются через `/consultation` → `/api/consultation`.
Письма уходят при наличии Resend-ключей. Заявки также видны в `/admin`.

## Контакты компании

См. `src/lib/constants.ts` → объект `contacts`.
