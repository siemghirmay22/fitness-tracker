import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storage } from '../storage.js'

describe('session storage ordering', () => {
  let values

  beforeEach(() => {
    values = new Map()
    vi.stubGlobal('localStorage', {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: key => values.delete(key),
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('keeps backdated workouts in newest-first order after adding or editing dates', () => {
    storage.setSessions([
      { id: 'old', date: '2026-12-01T12:00:00.000Z' },
      { id: 'new', date: '2026-12-10T12:00:00.000Z' },
    ])
    storage.addSession({ id: 'catchup', date: '2026-12-05T12:00:00.000Z' })

    expect(storage.getSessions().map(session => session.id)).toEqual(['new', 'catchup', 'old'])

    storage.updateSession('new', { date: '2026-11-30T12:00:00.000Z' })
    expect(storage.getSessions().map(session => session.id)).toEqual(['catchup', 'old', 'new'])
  })

  it('records the daily protein check without dropping legacy food-log data', () => {
    storage.setNutritionLog('2026-12-09', { meals: { lunch: [{ id: 'a', macros: { protein: 40 } }] } })
    storage.setProteinHit('2026-12-09', true)
    storage.setProteinHit('2026-12-10', true)
    storage.setProteinHit('2026-12-10', false)

    const logs = storage.getNutritionLogs()
    expect(logs['2026-12-09'].proteinHit).toBe(true)
    expect(logs['2026-12-09'].meals.lunch).toHaveLength(1)
    expect(logs['2026-12-10']).toMatchObject({ proteinHit: false })
    expect(logs['2026-12-10']._ts).toBeGreaterThan(0)   // stamped for sync merge
  })
})
