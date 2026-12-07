# Деплой Shengke Consulting

## 1. Репозиторий

Исходники — Next.js в основной ветке `main`.

```bash
npm install
npm run build
npm run start
```

## 2. Хостинг

Production собирается из `main` на Vercel.
Домен: `shengkeconsulting.kz` (www → apex).

Нужные переменные окружения в панели хостинга:

- `RESEND_API_KEY` — отправка писем по заявкам
- `RESEND_FROM` — отправитель (опционально)
- `LEADS_TO_EMAIL` — ящик для заявок (опционально)
- `APP_ADMIN_TOKEN` — вход в `/admin`
- `DATABASE_URL` — Postgres для хранения заявок (рекомендуется на production)

Без `DATABASE_URL` заявки живут в памяти процесса и сбрасываются при рестарте.

## 3. DNS

Apex и www должны указывать на Vercel.
Почтовые записи домена не трогать.

## 4. Языки

Код: `src/lib/constants.ts`

```ts
export const defaultLocale: Locale = "kk";
export const locales = ["kk", "ru", "en", "zh"];
```

Корневой URL `/` редиректит на `/kk`.
Переводы: `src/messages/{kk,ru,en,zh}.ts`

## 5. Обновление сайта

1. Внесите правки
2. `git commit` → `git push` в `main`
3. Дождитесь production-сборки
4. При кэше favicon обновите страницу с Ctrl+F5

## 6. Админ-панель

URL: `/admin`

Вход по `APP_ADMIN_TOKEN`.

Разделы:
- **Контент сайта** — тексты блоков (hero, stats, about, team, cases…) по языкам KK/RU/EN/ZH
- **Контакты** — телефоны, email, WeChat, адреса, 2ГИС
- **Заявки** — лиды с `/consultation`, статусы, WhatsApp/email

Правки пишутся в Postgres (`DATABASE_URL`) и сразу видны на сайте.

## 7. Формы и SEO

- Заявки: `/consultation` → `POST /api/consultation`
- Sitemap: `/sitemap.xml`
- Контакты сайта: `src/lib/constants.ts`
