# FitTrack / ARISE: how the app works, and what's missing

_Snapshot from 2026-12-10 (commit `5b70e38e` plus uncommitted catch-up and dumbbell work). Written as a reference to come back to._

---

## 1. What it is

FitTrack (branded **ARISE** in the UI) is a mobile-first **PWA strength-training tracker** with an RPG layer on top. You log workouts. The app then:

- works out **per-muscle weekly volume** (EMG-weighted, so secondary muscles count partly),
- compares it to research volume landmarks (**MEV / MAV / MRV**, from the RP model),
- **recommends what to train next**, or runs a **12-week periodized PPL program**,
- estimates body composition, genetic ceiling and strength standards,
- turns everything into a game: **XP, levels, coins, Hunter rank (E→Monarch), daily quests, an aura/streak system, a shop, achievements and leaderboards**.

It works fully offline and signed-out (localStorage). Signing in to Supabase adds cloud sync, a leaderboard and friend leagues.

## 2. Tech stack

| Layer | What |
|---|---|
| UI | React 18 with Vite 5, plain CSS (`src/index.css`) plus lots of inline styles |
| 3D | three.js, `@react-three/fiber`, `drei` (procedural body heatmap, lazy-loaded) |
| Charts | Recharts |
| Data | localStorage first (`src/store/storage.js`), mirrored to Supabase (`src/lib/db.js`) |
| PWA | `vite-plugin-pwa` (autoUpdate, skipWaiting, 4 MB precache limit) |
| Tests | Vitest: 8 files, **69 tests, all passing** (math, nutrition, gamification, program, storage, db, workout-text parser) |
| Static data | `data/exercises.js` (~770 exercises with muscles, equipment, pattern, difficulty and notes), `data/foods.js` (~1,700 lines), imported from the spreadsheets in `extra info/` by `scripts/import_*.py` |

Run it with `npm run dev` (port 5173, also in `.claude/launch.json`). Tests: `npm test`.

## 3. Architecture

```
main.jsx → App.jsx
  └─ StoreProvider (global state + all mutations + sync)
       └─ AppInner
            ├─ loading spinner      (until localStorage is read)
            ├─ AuthGate             (if not signed in and not "skipped")
            ├─ Onboarding           (if no profile)
            └─ 5 tabs (one mounted at a time) + Nav
```

### State and persistence (`store/StoreProvider.jsx`)
- **One context** holds profile, sessions, checkins, goals, nutritionLogs, measurementHistory, recipes, customExercises, routines and weekSummaries, plus auth and sync status.
- **Every write** goes to localStorage synchronously, then React state, then a fire-and-forget Supabase upsert (`push()`). A failed push sets `syncStatus='error'` and shows a red banner with Retry.
- **On sign-in**: if the cloud has any data, it **replaces** local data per collection. The profile is the only exception: it uses the newer `_ts`. If the cloud is empty, local data is uploaded.
- Leaderboard stats are recomputed and pushed (3 s debounce) after most writes.
- **Gamification state lives in `profile.game`**: `questCoins`, `spent`, `owned`, `theme`, `title`, `shields`, `shieldDates`, `questLog`, `seenLevel`, `seenRankIdx`, `hunterSnap`.
- **Coins/XP are derived, not stored**: `gamification.deriveEarned()` recomputes them from sessions, PRs, lift milestones, protein days, weigh-ins, volume and achievements. Balance = earned + quest coins − spent.
- Unit switching (kg↔lbs) rewrites **every** stored weight and length (`convertAllUnits`).

### Supabase tables
`profiles`, `workout_sessions`, `checkins`, `goals`, `nutrition_logs`, `measurement_history`, `recipes`, `custom_exercises`, `routines`, `leaderboard_stats`, `leagues`, `league_members`. Most rows are `{user_id, data: jsonb}` blobs. Schema files: `supabase-schema*.sql` (v1–v5).

## 4. Screens and how you use them

Bottom nav (mobile) or sidebar (desktop): **Home · Stats · [Begin ⚔] · Plan · Goals**

### First run
1. **AuthGate**: email/password sign-in or sign-up, or "skip" (stored as `ft_auth_skipped`).
2. **Onboarding**, 8 steps: Welcome (name, units), Body stats (weight, height, age, sex, activity), Frame (wrist/ankle/neck), Measurements, Segments (femur/torso/arm for leverage), Lift maxes (squat/bench/deadlift/row/OHP 1RM), Goal (physique preset), Timeline (program length). Finishing grants 50 starting coins.

### Home tab (`Dashboard.jsx`): six sub-tabs
| Sub-tab | What it shows |
|---|---|
| **Home** (`Today.jsx`) | Greeting, HeroBanner (level, XP, coins), **The System** daily quests (seeded per day, adapt to momentum and readiness: overload / volume / boss / finisher), notification opt-in, today's program workout with readiness adjustment, fuel targets, streak + shield button, latest PR, weigh-in nudge, level-up modal |
| **Status** (`HunterStatus.jsx`) | RPG character sheet: Hunter rank and power level from real training, a 6-attribute hex chart, "+X this week" deltas, strongest attribute / what to train next. Rank-ups trigger the full-screen **ARISE** cinematic |
| **Body** | Weekly summaries (live and archived), imbalance warnings, a **program-week navigator**, the **3D body heatmap** (tap a muscle to see MEV/MAV/MRV bars), push:pull, quad:ham and rotator-cuff ratios, per-muscle volume list |
| **Week** | 7-day calendar with split-coloured dots, tap a day for its sessions, weekly totals |
| **Arena** (`Compete.jsx`) | Global leaderboard (Most Active, Streak, Volume King, …), friend leagues (5-char join codes), Achievements (13), **Shop** (accent themes, streak shield, mystery box, titles). Needs sign-in |
| **Stats** (`BodyStatsPanel.jsx`) | Body comp, FFMI, Casey Butt LBM ceiling, Reeves ideal proportions, leverage profile, strength tiers |

The **⚙ gear** in the header opens **Settings**: profile, units, activity, adjustable dumbbells (uncommitted), fibre/volume-tolerance profile, JSON export, sign out, reset.

### Begin / Log tab (`WorkoutLog.jsx` → `WorkoutSession.jsx`)
- **List view**: Start New Session, **Log a Past Workout** (uncommitted `CatchupLog`: paste notes, a parser builds a draft, you review it), saved **Routines** (build, start, delete), and history (tap to view, edit, delete or **Repeat**).
- **Active session**:
  - Exercise picker: search, multi-select equipment filter, create a custom exercise.
  - Per set: weight and reps, set type (normal/drop/AMRAP/failure), warm-up flag.
  - Helpers: "fill from last" with progressive-overload target, auto warm-up ramp, %-of-1RM chips, per-side **plate calculator**, adjustable-dumbbell level picker (uncommitted).
  - Rest timer per exercise.
  - **Shadow Duel**: live comparison against your last performance of that exercise.
  - Effective-load physics for machines and bodyweight (`effectiveLoad.js`).
- **On save**: e1RM per exercise, volume and TUT are computed, `profile.liftMaxes` is raised if a key lift PRs, coach feedback is generated, and the **VictoryScreen** shows PRs, the coin reward and a coach headline.

### Stats tab (`Progress.jsx`)
Streak, sessions this week, program progress bar, natural muscle ceiling, caloric strategy (aggressive bulk / lean bulk / maintenance / cut), then sub-tabs:
- **Body**: bodyweight and measurement charts against milestone targets, inline ✏️ edit (adds a history entry), weekly check-in modal.
- **Lifts**: 1RM charts against milestones.
- **Comp**: lean vs fat mass from the Navy BF% formula.
- **Insights**: DOTS strength score, ACWR injury-risk gauge, e1RM trend + 8-week projection, plateau detection, bodyweight rate of change, weekly volume, PR board, recent PRs, per-exercise detail modal, 1RM calculator.
- Milestone timeline.

### Plan tab (`Recommendations.jsx`)
Toggle between **⚡ Auto Session** and **📋 3-Month Program**.
- **Auto**:
  - Deload alerts when muscles sit above MAV/MRV for weeks.
  - Session types: standard, superset, circuit, deload, etc.
  - **Rest-of-week planner** (`WeekPlanner`, `weekPlanner.js`): spreads the remaining volume over the remaining days.
  - A recommended workout card: equipment toggles, **swap exercise** (grouped alternatives with muscle-delta preview), "no cables today", complementary add-ons, "Why this session?" reasoning, **Start** (preloads the logger).
  - Weekly challenge, training insights, volume urgency per muscle.
  - **Fuel** card: kcal/macro targets with training/rest-day carb periodization, protein per meal, food picks, a generated meal plan.
- **Program** (`Program.jsx`): 12-week PPL (Foundation → Deload → Volume → Deload → Intensity), a daily readiness check (sleep, soreness, energy) that scales the load, an adaptive schedule that moves missed days, a "today" override (push/pull/legs/rest), the full 12-week view, and starting a new block when done.

### Goals tab (`Goals.jsx`)
Pick a physique preset, then fine-tune a 0.5–2× priority slider per muscle (front and back). This drives volume targets everywhere.

## 5. Key logic modules (`src/utils`)

| Module | Job |
|---|---|
| `recommendations.js` | Session generator, session types, equipment profiles, deload detection, week schedule |
| `weekPlanner.js` | Rest-of-week distribution, fibre-type volume-tolerance profiles |
| `program.js` | 12-week PPL generator, readiness score and adjustment, schedule resolution |
| `involvement.js` | EMG-based per-exercise muscle involvement leading to effective sets |
| `heatmap.js`, `balance.js` | Volume status per muscle, imbalance and structural-risk score |
| `calculations.js`, `strength.js` | 1RM (blended), Navy BF, FFMI, BMR/TDEE, Casey Butt, Reeves, DOTS, ACWR |
| `analytics.js`, `coach.js` | Trends, plateaus, PRs, projections, post-session feedback |
| `nutrition.js`, `mealPlanner.js` | Targets, **adaptive TDEE (needs food logs)**, meal plans, picks |
| `gamification.js`, `achievements.js`, `system.js`, `hunter.js`, `aura.js`, `streak.js` | The game layer |
| `weekly.js`, `milestones.js` | Program weeks, archived summaries, milestone targets |
| `leaderboard.js` | Leaderboard stats and anti-cheat caps |
| `workoutText.js`, `dumbbellLevels.js` | (uncommitted) note parser, 15-level adjustable dumbbell table |
| `notify.js` | Local notification nudges (only while the app is open or backgrounded) |

---

## 6. What's missing or broken, ranked

> **Update 2026-12-10: #1 resolved by choosing "no food log".** Today's Fuel card now has a one-tap **"Hit protein today?"** check (`nutritionLogs[date].proteinHit`) and a **quick weigh-in**. **Weigh-in calibration** (`weighInCalibration` in `utils/nutrition.js`) compares the least-squares weight trend (≥4 weigh-ins over ≥14 days, since the last calorie change) with the goal rate and offers a ±kcal correction, stored in `profile.fuel.calorieOffset` and used by Today and Fuel via `dailyFuelTargets`. Coins, achievements and weekly summaries count protein check-offs (legacy food-log days still count). Adaptive TDEE from intake, extra activities, recipe actions and food-pattern detection were removed. Old recipe data still syncs and exports.

### 🔴 1. Food logging was removed, but a lot still depends on it
Commit `2b946704` ("Fuel replaces Nutrition") deleted `Nutrition.jsx` and `FoodPickerModal.jsx`. **Nothing in the UI calls `addFoodEntry`, `removeFoodEntry`, `addExtraActivity`, `addRecipe` or `deleteRecipe` any more.** These still read `nutritionLogs`, so they are now dead or frozen:
- **Adaptive TDEE** (Today, Fuel). It needs intake vs. weight trend, so it is stuck on the formula estimate.
- **Protein-day coins** in `deriveEarned`, and any nutrition-based achievements.
- **"Protein days"** in weekly summaries.
- Recipes, extra activities, `detectFoodPatterns`, "copy yesterday", the macro coaching and per-meal protein-check utils.
- The Shop footer still says "earn coins by … logging nutrition".

Fuel now only tells you *what to eat*, never *what you ate*. **This is most likely the "something missing" you're feeling.** Options:
- **(a)** Bring back a lightweight logger: quick-add kcal/protein, a recent foods list, recipes.
- **(b)** Commit to "no tracking" and remove the dead paths (adaptive TDEE, protein coins, recipes) so nothing promises features that don't exist.

### 🔴 2. An in-progress workout is lost if you leave the tab
`WorkoutSession` keeps the whole session in component `useState`. App only mounts the active tab, so tapping Home or Stats mid-workout, or a page reload, iOS killing the PWA, or a refresh after a new version (autoUpdate with skipWaiting) **wipes the session with no warning**. There is no draft saved to localStorage and no resume prompt. For a gym app this is the biggest usability risk.

### 🔴 3. Sync "Retry" can overwrite unsynced local data
`retrySync` calls `handleSignIn`, which **replaces local sessions, check-ins and logs with the cloud copy** whenever the cloud has any data. A workout saved while offline (its push failed) disappears when you tap Retry or sign in again on that device. Deletions don't propagate either. Needs a merge by id + timestamp, or a pending-writes queue.

### 🟠 4. Smaller data gaps
- You **can't delete a measurement or weigh-in** (`removeMeasurementEntry` exists but nothing calls it). A typo'd bodyweight stays in charts and the TDEE calculation forever.
- **Readiness** (`ft_readiness`) is outside the storage layer. It isn't synced, exported or cleared by Reset.
- `liftMaxes` only go **up** from sessions. Editing or deleting the PR session doesn't revert them, and the lift-milestone coins stay.
- Notifications only fire while the app is alive. There are no real push reminders.

### 🟡 5. Usability and polish
- **Navigation is crowded and confusing.** Home has 6 sub-tabs, one of which is also called "Home", and the Dashboard's "Stats" sub-tab is different from the bottom-nav "Stats" tab. Settings hides behind an unlabeled gear. Consider: Today as the real Home; Body, Week and Stats merged into the Stats tab; Arena and Status as a "Hunter" tab.
- **Hardcoded "kg" labels** even in lbs mode: Dashboard "Volume kg" stat and Week-day detail, Progress Comp tab "Lean Mass / Fat Mass", BodyStatsPanel LBM rows.
- There are two independent planners (Auto vs Program), plus the rest-of-week planner and Today's program workout. It's not obvious which one is "the plan".
- No exercise demos or how-to beyond one-line `notes`.
- No onboarding tour of the game systems (coins vs XP vs power vs aura).
- `BodySilhouette.jsx` is unused (dead code).
- No history search or filter, and no CSV export (JSON only).

### 🟢 6. Housekeeping
- `dist/` and `node_modules/` are already listed in `.gitignore`, but ~24k files from them were committed before that, so they still show up in git status. Fix with `git rm -r --cached dist node_modules`.
- The uncommitted work (CatchupLog, workoutText parser, adjustable dumbbells, new tests) is tested (69/69 pass) but not committed.
- Most styling is inline. Hard to theme or keep consistent.

---

> **Update 2026-12-10 (second pass): most of the list above is now done.**
> - **Workout drafts.** A new or catch-up session autosaves to `ft_active_workout` on every change. Log reopens it after a reload or tab switch and shows a "Workout in progress" banner (Resume / Discard). The nav shows a dot while a draft exists. Starting a different session asks before discarding the draft.
> - **Sync no longer overwrites.** Sign-in and Retry merge by id or key (`src/lib/syncMerge.js`): where both sides have a record, the newer `_ts` wins; anything that exists only locally and was never synced gets uploaded; local deletions are tombstoned so the other side can't bring them back. Goals, custom exercises and routines merge by `updated_at`.
> - **Data fixes.**
>   - Weigh-ins and measurements can be deleted (Stats → Body → "edit history").
>   - Readiness lives in the daily log, so it syncs, exports and resets. The old `ft_readiness` key is migrated.
>   - Lift maxes roll back when a PR session is edited or deleted (`utils/liftMaxes.js`).
>   - Fixed a bug where lbs users' maxes were ×2.2. It is repaired once on load.
>   - "kg" labels now follow the unit setting.
> - **Navigation.**
>   - Home = Today only.
>   - Stats = Training (week calendar, heatmap, balance) · Body · Lifts · Physique · Insights.
>   - Plan = Program · Auto · Goals.
>   - Hunter = Status · Arena (leaderboards, achievements, shop). Guests can use achievements and the shop.
> - **Nice-to-haves.**
>   - Per-exercise "How to" with a form-demo link.
>   - History search and muscle filter.
>   - Workouts/measurements CSV export in Settings.
>   - A "How the game works" explainer, shown once and available from Hunter.
>   - Reminders are now shown through the service worker, which works on Android and lets a tap open the app. The time can be set in Settings, and reminders re-arm when the app comes back to the foreground.
>
> **Still open:**
> - True background push. Reminders only fire if the app is open or recently backgrounded; scheduled delivery needs a push server (Supabase Edge Function + Web Push/VAPID).
> - `measurement_history` has no RLS UPDATE policy, so upserting edited rows can fail.
> - Measurement lengths are stored with the weight unit.
> - Most date keys are still UTC.

## 7. Suggested order of attack
1. **Persist the active workout** to localStorage and offer "Resume workout?" (small change, big payoff).
2. **Fix sync merge** so local-only items survive a pull.
3. **Decide on nutrition**: restore a quick logger, or strip the dead paths.
4. Measurement delete, readiness into the storage layer, kg-label fixes.
5. Navigation simplification.
