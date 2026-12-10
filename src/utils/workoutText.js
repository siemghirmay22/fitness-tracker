import { EXERCISES } from '../data/exercises.js'
import { kgToLbs, lbsToKg } from './calculations.js'
import { dumbbellLevelWeight } from './dumbbellLevels.js'

function normalizeExerciseName(value) {
  return value
    .toLowerCase()
    .replace(/\bdb\b/g, 'dumbbell')
    .replace(/\bbb\b/g, 'barbell')
    .replace(/[^a-z0-9]/g, '')
}

function findExercise(name, customExercises) {
  const catalog = [...EXERCISES, ...customExercises]
  const needle = normalizeExerciseName(name)
  const exact = catalog.filter(ex => normalizeExerciseName(ex.name) === needle)
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) return null

  const partial = catalog.filter(ex => normalizeExerciseName(ex.name).startsWith(needle))
  return partial.length === 1 ? partial[0] : null
}

function parseWeight(loadText, exercise, unit) {
  if (!loadText) return { weight: 0 }

  const levelMatch = loadText.match(/^(?:level|lvl)\s*(\d+)$/i)
  if (levelMatch) {
    if (exercise.equipment !== 'dumbbell') {
      return { error: 'Dumbbell levels can only be used with a dumbbell exercise.' }
    }
    const level = Number(levelMatch[1])
    const weight = dumbbellLevelWeight(level, unit)
    if (weight == null) return { error: 'Choose a dumbbell level from 1 to 15.' }
    return { weight, dumbbellLevel: level }
  }

  const match = loadText.match(/^(\d+(?:\.\d+)?)\s*(kg|kgs|lb|lbs|pounds?)?$/i)
  if (!match) return { error: 'Use a number with an optional kg/lb unit, or a dumbbell level.' }

  const value = Number(match[1])
  const sourceUnit = match[2]?.toLowerCase().startsWith('kg') ? 'kg'
    : match[2] ? 'lbs' : unit
  const weight = sourceUnit === unit
    ? value
    : sourceUnit === 'kg' ? kgToLbs(value) : lbsToKg(value)
  return { weight: +weight.toFixed(1) }
}

export function parseWorkoutText(text, { customExercises = [], unit = 'lbs' } = {}) {
  const exercisesById = new Map()
  const errors = []
  const lines = text.split(/\r?\n/).map((value, index) => ({ value: value.trim(), lineNumber: index + 1 }))
    .filter(line => line.value && !line.value.startsWith('#'))

  for (const { value, lineNumber } of lines) {
    const scheme = value.match(/(\d+)\s*(?:sets?\s*(?:x|×|by)\s*|[x×])\s*(\d+)\s*(?:reps?)?(?:\s*(?:@|at)\s*(.+))?$/i)
    if (!scheme) {
      errors.push({ lineNumber, text: value, message: 'Add sets and reps, for example: 3x10 @ 20 lb.' })
      continue
    }

    const name = value.slice(0, scheme.index).trim().replace(/[:\-–—]\s*$/, '').trim()
    const exercise = findExercise(name, customExercises)
    if (!exercise) {
      errors.push({ lineNumber, text: value, message: `Could not match "${name}" to one exercise. Use its full name from the exercise list.` })
      continue
    }

    const load = parseWeight(scheme[3]?.trim() || '', exercise, unit)
    if (load.error) {
      errors.push({ lineNumber, text: value, message: load.error })
      continue
    }

    const entry = exercisesById.get(exercise.id) || {
      id: `parsed-${lineNumber}`,
      exerciseId: exercise.id,
      name: exercise.name,
      equipment: exercise.equipment,
      primaryMuscle: exercise.primary,
      secondaryMuscles: exercise.secondary || [],
      sets: [],
    }
    const setCount = Number(scheme[1])
    const reps = Number(scheme[2])
    if (setCount < 1 || setCount > 30 || reps < 1 || reps > 100) {
      errors.push({ lineNumber, text: value, message: 'Sets must be 1–30 and reps must be 1–100.' })
      continue
    }
    for (let index = 0; index < setCount; index++) {
      entry.sets.push({
        id: `parsed-${lineNumber}-${index + 1}`,
        weight: load.weight,
        reps,
        restSeconds: 90,
        done: true,
        ...(load.dumbbellLevel ? { dumbbellLevel: load.dumbbellLevel } : {}),
      })
    }
    exercisesById.set(exercise.id, entry)
  }

  return { exercises: [...exercisesById.values()], errors }
}
