import { describe, expect, it } from 'vitest'
import { ADJUSTABLE_DUMBBELL_LEVELS, dumbbellLevelLabel, dumbbellLevelWeight } from '../dumbbellLevels.js'
import { parseWorkoutText } from '../workoutText.js'

describe('adjustable dumbbell levels', () => {
  it('contains the provided 15 settings and shows per-dumbbell and pair weights', () => {
    expect(ADJUSTABLE_DUMBBELL_LEVELS).toHaveLength(15)
    expect(dumbbellLevelWeight(7, 'lbs')).toBe(20.5)
    expect(dumbbellLevelLabel(7)).toBe('~20.5 lb each · ~41 lb pair')
  })

  it('converts level weights for metric profiles', () => {
    expect(dumbbellLevelWeight(15, 'kg')).toBeCloseTo(16.8, 1)
  })
})

describe('workout text parser', () => {
  it('parses exercises, repeated sets, explicit units, and dumbbell levels', () => {
    const result = parseWorkoutText([
      'Dumbbell Bench Press: 3x10 @ level 7',
      'Barbell Bench Press - 3 sets x 8 reps @ 60 kg',
      'Push-Up: 2x12',
    ].join('\n'), { unit: 'lbs' })

    expect(result.errors).toEqual([])
    expect(result.exercises).toHaveLength(3)
    expect(result.exercises[0].sets[0]).toMatchObject({ weight: 20.5, reps: 10, dumbbellLevel: 7, done: true })
    expect(result.exercises[1].sets[0].weight).toBeCloseTo(132.3, 1)
    expect(result.exercises[2].sets[0].weight).toBe(0)
    expect(result.exercises[0].sets).toHaveLength(3)
  })

  it('reports malformed or unmatched lines instead of silently dropping them', () => {
    const result = parseWorkoutText('Dumbbell Bench Press: 3x10 @ level 16\nNot An Exercise: 3x8')

    expect(result.exercises).toHaveLength(0)
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0].message).toContain('1 to 15')
    expect(result.errors[1].message).toContain('Could not match')
  })

  it('accepts DB shorthand and merges repeated exercise lines', () => {
    const result = parseWorkoutText('DB Bench Press: 2x8 @ 15 lbs\nDumbbell Bench Press: 1x10 @ 15 lbs')

    expect(result.errors).toEqual([])
    expect(result.exercises).toHaveLength(1)
    expect(result.exercises[0].sets).toHaveLength(3)
  })
})
