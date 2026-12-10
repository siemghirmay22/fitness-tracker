import { lbsToKg } from './calculations.js'

export const ADJUSTABLE_DUMBBELL_LEVELS = [
  { level: 1, plates: '2.76', pounds: 10.5 },
  { level: 2, plates: '3.3', pounds: 11.5 },
  { level: 3, plates: '4.4', pounds: 14 },
  { level: 4, plates: '5.5', pounds: 16 },
  { level: 5, plates: '2.76 + 3.3', pounds: 17 },
  { level: 6, plates: '2.76 + 4.4', pounds: 19 },
  { level: 7, plates: '3.3 + 4.4', pounds: 20.5 },
  { level: 8, plates: '2.76 + 5.5', pounds: 21.5 },
  { level: 9, plates: '3.3 + 5.5', pounds: 22.5 },
  { level: 10, plates: '4.4 + 5.5', pounds: 25 },
  { level: 11, plates: '2.76 + 3.3 + 4.4', pounds: 26 },
  { level: 12, plates: '2.76 + 3.3 + 5.5', pounds: 28 },
  { level: 13, plates: '2.76 + 4.4 + 5.5', pounds: 30 },
  { level: 14, plates: '3.3 + 4.4 + 5.5', pounds: 31.5 },
  { level: 15, plates: '2.76 + 3.3 + 4.4 + 5.5', pounds: 37 },
]

export function dumbbellLevelWeight(level, unit = 'lbs') {
  const setting = ADJUSTABLE_DUMBBELL_LEVELS.find(item => item.level === Number(level))
  if (!setting) return null
  const weight = unit === 'kg' ? lbsToKg(setting.pounds) : setting.pounds
  return +weight.toFixed(1)
}

export function dumbbellLevelLabel(level) {
  const setting = ADJUSTABLE_DUMBBELL_LEVELS.find(item => item.level === Number(level))
  if (!setting) return null
  return `~${setting.pounds} lb each · ~${setting.pounds * 2} lb pair`
}

