# LunchPass

Sign in at `/scan` to check student QR codes. Use `/admin` to look up students, edit eligibility, and view audit history.

Create a PostgreSQL database, copy `.env.example` to `.env`, and set `DATABASE_URL`. Set the `INITIAL_*` credentials for the first admin and scanner.

```sh
npm ci
npx tsx --env-file=.env scripts/migrate.ts
npm run dev
```

For production, run `npm run build`, then `npm start`. Set `NODE_ENV=production`, `DATABASE_URL`, and any first-start credentials in the service environment. Serve over HTTPS for camera access.
