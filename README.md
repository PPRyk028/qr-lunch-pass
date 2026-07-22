# LunchPass

Sign in at `/scan` to check student QR codes. Use `/admin` to look up students, edit eligibility, and view audit history. Camera access requires HTTPS outside localhost.

Create a PostgreSQL database, copy `.env.example` to `.env`, and set `DATABASE_URL`. Set the `INITIAL_*` credentials for the first admin and scanner.

```sh
npm ci
npx tsx --env-file=.env scripts/migrate.ts
npm run dev
```
