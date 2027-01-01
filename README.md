# Entrenos

Yearly workout counter for Dikran, Javo, Nemo and Fede. The interface is in Spanish.

- **Cómo vamos:** leaderboard for the year, with a button to log a workout for each person.
- **Por tipo:** table of workout types per person.
- **Historial:** workouts grouped by day; they can be edited or deleted.

## Data

Groups and shared workouts live in private `state.json`, with JPEGs under
`photos/`. Outside production, paths start with `dev/`. Until the first change,
the app converts `entrenos.json` on read. The original stays untouched.
Blob writes retry on ETag conflicts. See `lib/storage.ts` and `lib/state.ts`.

## Access

The whole app sits behind a shared PIN, set in the `APP_PIN` environment variable.
Each device enters it once. Changing `APP_PIN` signs everyone out. Without it the app
refuses to load. See `lib/auth.ts`.

## Development

```sh
npm install
vercel link
vercel env pull .env.local
npm run dev
```

Without access to the Vercel project, skip the `vercel` commands and create
`.env.local` with a made-up PIN and a local data directory:

```sh
APP_PIN=<any PIN>
LOCAL_DATA_DIR=.data
```

The app only uses `LOCAL_DATA_DIR` in development. To replace local sample state
and seed a year of workouts with illustrated photos, run `npm run sample -- 4`
(Node 24). Use 4, 5, 8 or 12 people. The script defaults to `.data/dev/`
and overwrites local `state.json` and sample JPEGs.

Run the tests with `npm test`.

## Deployment

Every push to `main` is deployed to production automatically by Vercel.

People and workout types are defined in `lib/data.ts`; photos live in `public/fotos`.
