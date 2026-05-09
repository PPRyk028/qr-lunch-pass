# LunchPass

Sign in at `/scan` and enter a student number to check eligibility.

Create a PostgreSQL database, copy `.env.example` to `.env`, and set `DATABASE_URL`. Set the `INITIAL_*` credentials for the first admin and scanner.

```sh
npm ci
npx tsx --env-file=.env scripts/migrate.ts
npm run dev
```
