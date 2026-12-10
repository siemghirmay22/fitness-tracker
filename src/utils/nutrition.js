
// ─── DIETARY FILTERING ────────────────────────────────────────────────────────
const FISH_RE = /salmon|tuna|fish|sardine|mackerel|anchov|cod|tilapia|halibut|trout|bass|mahi|haddock|snapper|swordfish|herring|catfish|shrimp|crab|lobster|scallop|oyster|clam|mussel|octopus|calamari|prawn/i
const DAIRY_EGG_RE = /egg|yogurt|cheese|whey|casein|cottage|milk|protein powder|skyr|kefir|ricotta|paneer/i

function isFlesh(food) { // meat or fish (not dairy/eggs/plant)
  if (food.tags?.includes('vegan')) return false
  if (food.category === 'fast_food') return /chicken|beef|steak|burger|bacon|sausage|fish|shrimp|pork|turkey|meat|wing|nugget|tender/i.test(food.name)
  if (food.category !== 'protein') return false
  if (DAIRY_EGG_RE.test(food.name)) return false
  return true
}
function isAnimal(food) {
  if (food.tags?.includes('vegan')) return false
  if (['protein', 'dairy'].includes(food.category)) return true
  if (['butter', 'ghee', 'niter_kibbeh'].includes(food.id)) return true
  if (food.category === 'fast_food') return true
  return false
}
function isFish(food) { return FISH_RE.test(food.name) }

export function dietaryFilter(food, prefs = {}) {
  const { diet = 'none', clean = false, avoidFastFood = false } = prefs
  if (diet === 'vegan'        && isAnimal(food)) return false
  if (diet === 'vegetarian'   && isFlesh(food)) return false
  if (diet === 'pescatarian'  && isFlesh(food) && !isFish(food)) return false
  if (avoidFastFood && food.category === 'fast_food') return false
  if (clean) {
    if (food.category === 'fast_food' || food.category === 'snack') return false
    if (food.category === 'drink' && food.per100g.carbs > 3) return false // sugary drinks
  }
  return true
}

export const DIET_OPTIONS = [
  { id: 'none',        label: 'No restriction' },
  { id: 'vegetarian',  label: 'Vegetarian' },
  { id: 'vegan',       label: 'Vegan' },
  { id: 'pescatarian', label: 'Pescatarian' },
]

// ─── TDEE & MACRO TARGETS ────────────────────────────────────────────────────

// NEAT-only multipliers — represent daily life EXCLUDING logged workouts.
// (Logged sessions + extra activities are added on top, so the standard
//  exercise-inclusive multipliers would double-count training.)
const ACTIVITY_MULTS = {
  sedentary:   1.2,
  light:       1.3,
  moderate:    1.375,
  active:      1.45,
  very_active: 1.55,
}

// MET values for exercise types (kcal/kg/hour = MET)
const SESSION_METS = {
  quick:       4.5,   // light supersets
  standard:    5.0,   // straight sets
  performance: 6.0,   // heavy compound
  superset:    5.5,
  circuit:     7.5,   // circuit conditioning
  deload:      3.5,
  default:     5.0,
}

/**
 * Mifflin-St Jeor BMR
 * @param {number} weightKg
 * @param {number} heightCm
 * @param {number} age (defaults to 25 if unknown)
 * @param {'male'|'female'} gender
 */
export function calculateBMR(weightKg, heightCm, age = 25, gender = 'male') {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return Math.round(gender === 'female' ? base - 161 : base + 5)
}

/** Calculate calorie burn for a single workout session */
function sessionBurn(session, weightKg) {
  const met  = SESSION_METS[session.sessionType] ?? SESSION_METS.default
  const mins = session.duration || 45
  return Math.round(met * weightKg * (mins / 60))
}

/**
 * Full TDEE for today, including:
 *  - Base: BMR × activity multiplier
 *  - Bonus: workout sessions logged today
 */
export function calculateTDEE(profile, todaySessions = []) {
  const bwKg  = profile.unit === 'kg' ? profile.bodyweight : profile.bodyweight / 2.2046
  const htCm  = profile.unit === 'kg' ? profile.height    : profile.height    * 2.54
  const age   = profile.age   || 25
  const bmr   = calculateBMR(bwKg, htCm, age, profile.gender || 'male')
  const mult  = ACTIVITY_MULTS[profile.activityLevel] ?? 1.55
  const base  = Math.round(bmr * mult)

  const workoutBonus = todaySessions.reduce((s, sess) => s + sessionBurn(sess, bwKg), 0)

  return { base, workoutBonus, total: base + workoutBonus }
}

/** Macro split based on goal and bodyweight */
export function calculateMacroTargets(tdee, goal, bwKg, caloricMode = 'lean_bulk') {
  // Caloric adjustment
  const calAdj = { aggressive_bulk: 500, lean_bulk: 200, maintenance: 0, cut: -400 }
  const targetKcal = Math.round(tdee + (calAdj[caloricMode] ?? 0))

  // Protein: g/kg based on goal
  const proteinRatio = goal === 'fat_loss' ? 2.2 : goal === 'strength' ? 2.0 : 1.8
  const protein = Math.round(bwKg * proteinRatio)

  // Fat: 25–30% of target kcal
  const fatPct  = caloricMode === 'cut' ? 0.28 : 0.25
  const fat     = Math.round((targetKcal * fatPct) / 9)

  // Carbs: remainder
  const carbs   = Math.round((targetKcal - protein * 4 - fat * 9) / 4)

  return { kcal: targetKcal, protein, carbs: Math.max(carbs, 50), fat, fiber: Math.round(targetKcal / 1000 * 14) }
}

// ─── DATES ───────────────────────────────────────────────────────────────────
/** YYYY-MM-DD in the user's local timezone, so an evening tap still counts for "today". */
export function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const toKg = (profile) => {
  const bw = profile?.bodyweight || 0
  return profile?.unit === 'lbs' ? bw / 2.2046 : bw
}

// ─── DAILY FUEL TARGETS ──────────────────────────────────────────────────────
export const MAX_CALORIE_OFFSET = 750
const clampOffset = (v) => Math.max(-MAX_CALORIE_OFFSET, Math.min(MAX_CALORIE_OFFSET, Math.round(Number(v) || 0)))

export function nutritionGoalFor(profile) {
  if (profile?.caloricMode === 'cut' || profile?.physiqueGoal === 'lean_athletic') return 'fat_loss'
  if (profile?.physiqueGoal === 'stronger_legs') return 'strength'
  return 'muscle'
}

/**
 * Today's targets: formula TDEE (plus today's training burn) corrected by the
 * weigh-in calibration offset (profile.fuel.calorieOffset), then the goal's
 * surplus/deficit and macro split. One source of truth for Today and Fuel.
 */
export function dailyFuelTargets(profile, todaySessions = []) {
  const bwKg = toKg(profile)
  const tdee = calculateTDEE(profile, todaySessions)
  const offset = clampOffset(profile?.fuel?.calorieOffset)
  const maintenance = Math.max(1200, tdee.total + offset)
  const targets = calculateMacroTargets(maintenance, nutritionGoalFor(profile), bwKg, profile?.caloricMode || 'lean_bulk')
  return { targets, tdee, offset, maintenance, bwKg }
}

// ─── PROTEIN CHECK ───────────────────────────────────────────────────────────
// A day counts when the user tapped "hit protein" (log.proteinHit). Days from
// the old food logger still count if their logged protein reached the target.
export function legacyProteinTargetG(profile) {
  return Math.round((toKg(profile) || 70) * 1.6)
}

export function proteinHitOn(log, legacyTargetG) {
  if (!log) return false
  if (typeof log.proteinHit === 'boolean') return log.proteinHit
  const grams = Object.values(log.meals || {}).flat().reduce((t, e) => t + (e?.macros?.protein || 0), 0)
  return grams > 0 && grams >= legacyTargetG
}

/** Protein days among the given YYYY-MM-DD keys. */
export function countProteinDays(nutritionLogs = {}, dateKeys = [], legacyTargetG) {
  return dateKeys.reduce((n, k) => n + (proteinHitOn(nutritionLogs[k], legacyTargetG) ? 1 : 0), 0)
}

// ─── WEIGH-IN CALIBRATION ────────────────────────────────────────────────────
// No food logging needed: if your weight trend misses the goal rate, your real
// maintenance differs from the formula, so suggest a kcal correction.
export const WEEKLY_GOAL_PCT = { aggressive_bulk: 0.5, lean_bulk: 0.3, maintenance: 0, cut: -0.6 }
export const CALIBRATION_MIN_WEIGHINS = 4
export const CALIBRATION_MIN_DAYS = 14
const MAX_STEP = 300

/**
 * @param since  only weigh-ins on/after this YYYY-MM-DD (the last applied change)
 * @returns {status:'collecting', count, spanDays}
 *        | {status:'on_track'|'adjust', perWeek, goalPerWeek, kcalAdj, count, spanDays}
 */
export function weighInCalibration(measurementHistory = [], { caloricMode = 'lean_bulk', unit = 'kg', since = null, today = new Date(), windowDays = 28 } = {}) {
  const todayStr = localDateStr(today)
  const windowStart = localDateStr(new Date(today.getTime() - windowDays * 86_400_000))
  const from = since && since > windowStart ? since : windowStart

  // One point per day (latest entry wins), within the window
  const byDate = {}
  measurementHistory
    .filter(r => r.metric === 'bodyweight' && r.value > 0 && r.date >= from && r.date <= todayStr)
    .forEach(r => { byDate[r.date] = Number(r.value) })
  const pts = Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ x: (Date.parse(date) - Date.parse(from)) / 86_400_000, y: v }))

  const count = pts.length
  const spanDays = count ? Math.round(pts[count - 1].x - pts[0].x) : 0
  if (count < CALIBRATION_MIN_WEIGHINS || spanDays < CALIBRATION_MIN_DAYS) return { status: 'collecting', count, spanDays }

  // Least-squares slope is far less noisy than first-vs-last
  const mx = pts.reduce((s, p) => s + p.x, 0) / count
  const my = pts.reduce((s, p) => s + p.y, 0) / count
  const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0)
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0)
  const perWeek = (sxx ? sxy / sxx : 0) * 7

  const goalPerWeek = (WEEKLY_GOAL_PCT[caloricMode] ?? 0.3) / 100 * my
  const kcalPerUnit = unit === 'lbs' ? 3500 : 7700
  const raw = Math.round(((goalPerWeek - perWeek) * kcalPerUnit / 7) / 50) * 50
  const kcalAdj = Math.max(-MAX_STEP, Math.min(MAX_STEP, raw))

  return {
    status: Math.abs(kcalAdj) < 100 ? 'on_track' : 'adjust',
    perWeek: +perWeek.toFixed(2),
    goalPerWeek: +goalPerWeek.toFixed(2),
    kcalAdj,
    count,
    spanDays,
  }
}

/**
 * Weigh-ins before the last calorie change (applied offset or new caloric
 * mode) reflect the old intake, so calibration only looks after that date.
 */
export function calibrationSince(profile) {
  const f = profile?.fuel || {}
  return [f.offsetSince, f.modeSince].filter(Boolean).sort().pop() || null
}

/** New stored offset after accepting a suggestion. */
export function applyCalibration(currentOffset, kcalAdj) {
  return clampOffset((currentOffset || 0) + kcalAdj)
}
