# LunchPass

Sign in at `POST /api/login` with `username` and `password`. Send `studentNumber` to `POST /api/verify` with the login cookies and the returned `csrf` in the `X-CSRF-Token` header.

Create a PostgreSQL database, copy `.env.example` to `.env`, and set `DATABASE_URL`. Set the `INITIAL_*` credentials for the first admin and scanner.

```sh
npm ci
npx tsx --env-file=.env scripts/migrate.ts
npm run dev
```
