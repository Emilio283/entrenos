# Entrenos

Yearly workout counter for Dikran, Javo, Nemo and Fede. The interface is in Spanish.

- **Cómo vamos:** leaderboard for the year, with a button to log a workout for each person.
- **Por tipo:** table of workout types per person.
- **Historial:** workouts grouped by day; they can be edited or deleted.

## Data

Everything is stored in a single JSON file in a private Vercel Blob store
(`entrenos-datos`). Production uses `entrenos.json`; local and preview use
`dev/entrenos.json`, so testing never touches real data.

Each workout stores `id`, `person`, `type`, `date` (day of the workout) and
`createdAt` (when it was logged). Writes are conditional on the file's ETag, so two
people can log at the same time without overwriting each other. See `lib/store.ts`.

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
`.env.local` with a made-up PIN and a local data file:

```sh
APP_PIN=<any PIN>
LOCAL_DATA_FILE=.data/entrenos.json
```

`LOCAL_DATA_FILE` only works with `npm run dev`; builds always use Blob.

Run the tests with `npm test`.

## Deployment

Every push to `main` is deployed to production automatically by Vercel.
Other branches are not deployed, to stay within Vercel's daily deployment limit.

People and workout types are defined in `lib/data.ts`; photos live in `public/fotos`.
