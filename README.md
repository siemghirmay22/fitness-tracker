# FitTrack

FitTrack is a mobile-first progressive web app for strength training. You log your workouts, and it works out how much each muscle has been trained, recommends the next session, and turns your progress into an RPG-style game.

It is built with React, Vite, Supabase (PostgreSQL) and Three.js. It works offline without an account, and signing in adds cloud sync and leaderboards.

| Home | 3D muscle map | Session planner | Hunter status |
|---|---|---|---|
| ![Home screen with rank and daily quests](docs/screenshots/home.png) | ![3D body coloured by weekly training volume](docs/screenshots/body.png) | ![Recommended sessions for the rest of the week](docs/screenshots/auto.png) | ![Six-attribute character sheet](docs/screenshots/hunter.png) |

_Screenshots use sample data._

## Features

- **Workout logging:** set types, rest timer, plate calculator, saved routines, and a parser that turns pasted workout notes into a session. An unfinished workout is saved as you go and can be resumed after a reload.
- **Training recommendations:** weekly volume per muscle is compared with published volume targets to suggest what to train next, when to take a lighter week, and how to spread work over the days left.
- **12-week program:** a push/pull/legs plan that adjusts to a daily readiness check and moves missed days.
- **3D muscle map:** a rotatable body, coloured by how much each muscle was trained that week.
- **Progress analytics:** estimated one-rep max trends, plateau detection, body composition estimates and training-load warnings.
- **Game layer:** XP, ranks, daily quests, achievements, a coin shop, a global leaderboard and friend leagues with join codes.
- **Data export:** JSON and CSV.

The app includes a library of 768 exercises.

## Tech stack

| Area | Tools |
|---|---|
| Front end | React 18, Vite 5, CSS |
| 3D and charts | Three.js, React Three Fiber, Recharts |
| Back end | Supabase: PostgreSQL, authentication, row-level security |
| Offline support | localStorage, service worker through `vite-plugin-pwa` |
| Tests | Vitest |

## How it works

**Local first.** Every change is saved to localStorage and then sent to Supabase if you are signed in. If an upload fails, the data stays on the device and the app offers a retry.

**Sync that keeps offline work.** Signing in merges local and cloud records one by one. The newer edit wins, records that never reached the cloud are uploaded, and deletions are tracked so that another copy cannot bring them back. See [`src/lib/syncMerge.js`](src/lib/syncMerge.js).

**Per-user access rules.** Row-level security policies in PostgreSQL limit profiles, workouts, check-ins, goals, daily logs and measurements to the account that owns them. Leaderboard and league tables are readable by everyone, and only the owner can change their own entries. Bodyweight is kept out of them.

**Smaller first load.** Most tabs, along with the 3D body, are loaded only when they are opened.

```
src/
  components/   Screens and UI, grouped by feature
  store/        Global state, localStorage and sync
  lib/          Supabase client, queries and merge logic
  utils/        Training, nutrition and game calculations
  data/         Exercise, food and muscle data
supabase-schema*.sql   Database tables and access policies
```

## Run it locally

You need Node.js 20 or later.

1. Install the dependencies:

   ```bash
   git clone https://github.com/siemghirmay22/fitness-tracker.git
   cd fitness-tracker
   npm install
   ```

2. Create a file named `.env` in the project folder:

   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

   These placeholder values are enough to use the app without an account.

3. Start the app with `npm run dev` and open http://localhost:5173.

To use accounts and sync, create a Supabase project and put its URL and anon key in `.env`. Then run `supabase-schema.sql` in the Supabase SQL editor, followed by the `v2` to `v6` files in order.

## Tests

```bash
npm test
```

The suite has 94 tests covering the training and nutrition calculations, program logic, game rules, storage, sync merging and the workout-note parser.

## Current limitation

Reminders appear only while the app is open or was recently in the background. Scheduled delivery would need a push server.
