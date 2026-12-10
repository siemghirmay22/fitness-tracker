import { describe, it, expect } from 'vitest'
import {
  calculateBMR, calculateMacroTargets, calculateTDEE,
  dietaryFilter,
  localDateStr, dailyFuelTargets, proteinHitOn, countProteinDays, legacyProteinTargetG,
  weighInCalibration, calibrationSince, applyCalibration, MAX_CALORIE_OFFSET,
} from '../nutrition.js'
import { findClosestFoods, getSmartPicks, generateMealPlan } from '../mealPlanner.js'

describe('BMR & macro targets', () => {
  it('Mifflin-St Jeor for a male', () => {
    expect(calculateBMR(80, 180, 25, 'male')).toBe(Math.round(10*80 + 6.25*180 - 5*25 + 5))
  })
  it('protein scales with goal', () => {
    const cut = calculateMacroTargets(2500, 'fat_loss', 80, 'cut')
    const bulk = calculateMacroTargets(2500, 'muscle', 80, 'lean_bulk')
    expect(cut.protein).toBeGreaterThan(bulk.protein)   // 2.2 vs 1.8 g/kg
  })
  it('never returns negative carbs', () => {
    const t = calculateMacroTargets(1200, 'fat_loss', 120, 'cut')
    expect(t.carbs).toBeGreaterThanOrEqual(50)
  })
})

describe('TDEE does not double-count exercise', () => {
  it('NEAT base + logged training added on top', () => {
    const profile = { bodyweight: 80, height: 180, age: 25, gender: 'male', unit: 'kg', activityLevel: 'moderate' }
    const base = calculateTDEE(profile, [])
    const withWorkout = calculateTDEE(profile, [{ sessionType: 'standard', duration: 60 }])
    expect(withWorkout.total).toBeGreaterThan(base.total)
    expect(withWorkout.workoutBonus).toBeGreaterThan(0)
    // moderate NEAT multiplier should be modest (≤1.4), leaving room for added training
    expect(base.base / calculateBMR(80, 180, 25, 'male')).toBeLessThanOrEqual(1.45)
  })
})

describe('dietary filter', () => {
  const chicken = { name: 'Chicken Breast', category: 'protein', tags: ['high-protein'], per100g: {} }
  const tofu = { name: 'Tofu (firm)', category: 'protein', tags: ['vegan'], per100g: {} }
  const salmon = { name: 'Atlantic Salmon', category: 'protein', tags: [], per100g: {} }
  const bigmac = { name: 'Big Mac', category: 'fast_food', tags: [], per100g: { carbs: 40 } }
  it('vegan excludes animal foods', () => {
    expect(dietaryFilter(chicken, { diet: 'vegan' })).toBe(false)
    expect(dietaryFilter(tofu, { diet: 'vegan' })).toBe(true)
  })
  it('pescatarian allows fish but not meat', () => {
    expect(dietaryFilter(salmon, { diet: 'pescatarian' })).toBe(true)
    expect(dietaryFilter(chicken, { diet: 'pescatarian' })).toBe(false)
  })
  it('eat-clean excludes fast food', () => {
    expect(dietaryFilter(bigmac, { clean: true })).toBe(false)
    expect(dietaryFilter(chicken, { clean: true })).toBe(true)
  })
})

describe('macro finder (least-squares)', () => {
  it('returns foods that approximately match the target', () => {
    const res = findClosestFoods({ protein: 40, carbs: 60, fat: 10 }, {}, 5)
    expect(res.length).toBeGreaterThan(0)
    expect(res[0].err).toBeLessThan(res[res.length - 1].err + 0.01)  // sorted by error
    expect(res[0].grams).toBeGreaterThan(0)
  })
  it('respects dietary prefs', () => {
    const res = findClosestFoods({ protein: 30, carbs: 30, fat: 10 }, { diet: 'vegan' }, 5)
    res.forEach(r => expect(dietaryFilter(r.food, { diet: 'vegan' })).toBe(true))
  })
})

describe('smart picks', () => {
  it('returns nothing when no calories left', () => {
    expect(getSmartPicks({ kcal: 10, protein: 5, carbs: 0, fat: 0 })).toEqual([])
  })
  it('returns ranked picks within budget', () => {
    const picks = getSmartPicks({ kcal: 500, protein: 40, carbs: 30, fat: 15 }, {}, {}, 5)
    expect(picks.length).toBeGreaterThan(0)
    picks.forEach(p => expect(p.macros.kcal).toBeLessThanOrEqual(500 * 1.12))
  })
})

// Build daily weigh-ins ending today: value(dayIndex) where 0 = oldest
const today = new Date(2026, 11, 10)
function weighIns(days, valueAt, every = 1) {
  const out = []
  for (let i = 0; i < days; i += every) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i))
    out.push({ metric: 'bodyweight', date: localDateStr(d), value: valueAt(i) })
  }
  return out
}

describe('weigh-in calorie calibration', () => {
  it('collects data until there are enough weigh-ins over enough days', () => {
    const r = weighInCalibration(weighIns(7, () => 80), { today })
    expect(r.status).toBe('collecting')
    expect(r.count).toBe(7)
    expect(weighInCalibration([], { today }).status).toBe('collecting')
  })

  it('is on track when the trend matches the goal rate', () => {
    // lean bulk goal ≈ +0.3%/wk of 80 kg = 0.24 kg/wk
    const r = weighInCalibration(weighIns(21, i => 80 + i * (0.24 / 7)), { caloricMode: 'lean_bulk', unit: 'kg', today })
    expect(r.status).toBe('on_track')
    expect(r.perWeek).toBeCloseTo(0.24, 1)
  })

  it('suggests more calories when a bulk stalls, fewer when gaining too fast', () => {
    const flat = weighInCalibration(weighIns(21, () => 80), { caloricMode: 'lean_bulk', unit: 'kg', today })
    expect(flat.status).toBe('adjust')
    expect(flat.kcalAdj).toBeGreaterThan(0)

    const fast = weighInCalibration(weighIns(21, i => 80 + i * 0.15), { caloricMode: 'lean_bulk', unit: 'kg', today })
    expect(fast.kcalAdj).toBeLessThan(0)
    expect(fast.kcalAdj).toBeGreaterThanOrEqual(-300)   // one step is capped
  })

  it('suggests fewer calories when a cut is not losing weight', () => {
    const r = weighInCalibration(weighIns(21, () => 180, 2), { caloricMode: 'cut', unit: 'lbs', today })
    expect(r.status).toBe('adjust')
    expect(r.kcalAdj).toBeLessThan(0)
  })

  it('ignores weigh-ins from before the last calorie change', () => {
    const history = weighIns(21, () => 80)
    const since = localDateStr(new Date(2026, 11, 5))
    expect(weighInCalibration(history, { today, since }).status).toBe('collecting')
  })

  it('uses one point per day (latest entry wins)', () => {
    const history = [...weighIns(13, () => 80, 3), { metric: 'bodyweight', date: localDateStr(today), value: 81 }]   // days 12,9,6,3,0 + a second entry today
    expect(weighInCalibration(history, { today }).count).toBe(5)
  })

  it('calibrationSince picks the latest change, applyCalibration clamps', () => {
    expect(calibrationSince({})).toBeNull()
    expect(calibrationSince({ fuel: { offsetSince: '2026-11-01', modeSince: '2026-12-01' } })).toBe('2026-12-01')
    expect(applyCalibration(600, 300)).toBe(MAX_CALORIE_OFFSET)
    expect(applyCalibration(0, -200)).toBe(-200)
  })
})

describe('daily fuel targets', () => {
  const profile = { bodyweight: 80, height: 180, age: 25, gender: 'male', unit: 'kg', activityLevel: 'moderate', caloricMode: 'lean_bulk' }
  it('adds the weigh-in offset to the calorie target', () => {
    const base = dailyFuelTargets(profile).targets.kcal
    const tuned = dailyFuelTargets({ ...profile, fuel: { calorieOffset: 200 } })
    expect(tuned.offset).toBe(200)
    expect(tuned.targets.kcal).toBe(base + 200)
  })
  it('converts lbs bodyweight for protein', () => {
    const kg = dailyFuelTargets(profile).targets.protein
    const lbs = dailyFuelTargets({ ...profile, unit: 'lbs', bodyweight: 80 * 2.2046, height: 180 / 2.54 }).targets.protein
    expect(lbs).toBe(kg)
  })
})

describe('protein check', () => {
  it('uses the daily check when present, legacy food logs otherwise', () => {
    expect(proteinHitOn({ proteinHit: true }, 130)).toBe(true)
    expect(proteinHitOn({ proteinHit: false, meals: { l: [{ macros: { protein: 200 } }] } }, 130)).toBe(false)
    expect(proteinHitOn({ meals: { l: [{ macros: { protein: 140 } }] } }, 130)).toBe(true)
    expect(proteinHitOn({ meals: { l: [{ macros: { protein: 40 } }] } }, 130)).toBe(false)
    expect(proteinHitOn(undefined, 130)).toBe(false)
  })
  it('counts protein days over given dates', () => {
    const logs = { '2026-12-08': { proteinHit: true }, '2026-12-09': { proteinHit: false }, '2026-12-10': { proteinHit: true } }
    expect(countProteinDays(logs, ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'], 130)).toBe(2)
    expect(legacyProteinTargetG({ bodyweight: 176.4, unit: 'lbs' })).toBe(128)
  })
})

describe('meal plan generator', () => {
  it('populates every meal with valid items', () => {
    const plan = generateMealPlan({ kcal: 2800, protein: 180, carbs: 300, fat: 80, fiber: 38 })
    for (const meal of ['breakfast', 'lunch', 'dinner', 'snacks']) {
      expect(plan[meal].items.length).toBeGreaterThan(0)
    }
  })
})
