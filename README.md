# Entrenos

Yearly workout counter for Dikran, Javo, Nemo and Fede. The interface supports Spanish and English.

- **Cómo vamos:** leaderboard for the year, with a button to log a workout for each person.
- **Por tipo:** table of workout types per person.
- **Historial:** workouts grouped by day; they can be edited or deleted.

## Data

Groups and shared workouts live in private `state.json`, with JPEGs under
`photos/`. Outside production, paths start with `dev/`. Until the first change,
the app converts `entrenos.json` on read. The original stays untouched.
Blob writes retry on ETag conflicts. See `lib/storage.ts` and `lib/state.ts`.

## Access

Google sign-in uses an OAuth web client. Register the callback at
`/api/auth/callback` on each trusted deployment origin. Set `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, a random `SESSION_SECRET` (at least 32 random bytes),
and `GROUP_CREATORS` (comma-separated email addresses) in the environment.
Anyone signed in can create up to five groups through the API; `GROUP_CREATORS`
decides who sees the button for now, and who takes over the original group while
it has no admin.
Use separate session secrets per deployment environment. Rotating the secret
signs everyone out. Membership is checked on every board request.

## Development

Use Node 24 and set `LOCAL_DATA_DIR=.data` in `.env.local`. Run these commands.

```sh
npm install
npm run sample -- 4
npm run dev
```

With local storage and no Google client ID, the sign-in button opens a chooser
of invented accounts. Choose `sample-0@example.test` for the board or
`guest@example.test` for no group. Start at `/?group=entrenos` and choose
the guest to test denied access. The chooser is also at `/?local=1` in local
development. Without a configured secret, local sessions last until restart.

The app only uses `LOCAL_DATA_DIR` in development. To replace local sample state
and seed a year of workouts with illustrated photos, run `npm run sample -- 4`
(Node 24). Use 4, 5, 8 or 12 people. The script defaults to `.data/dev/`
and overwrites local `state.json` and sample JPEGs.

Run the tests with `npm test`.

## Deployment

Every push to `main` is deployed to production automatically by Vercel.
Other branches are not deployed, to stay within Vercel's daily deployment limit.

People and workout types are defined in `lib/data.ts`; bundled portraits live in `private/faces` and are served only to people sharing a group.
