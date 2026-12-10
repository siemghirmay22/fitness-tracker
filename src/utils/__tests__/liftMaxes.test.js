import { describe, it, expect } from 'vitest'
import { applySessionMaxes, recomputeLiftMaxes, setManualMax, repairInflatedLbsMaxes } from '../liftMaxes.js'

const bench = (id, e1rm) => ({ id, exercises: [{ exerciseId: 'bench_press', bestE1RM: e1rm }] })

describe('session-driven lift maxes', () => {
  const profile = { unit: 'lbs', liftMaxes: { bench: 200, squat: 300 } }

  it('raises a max in the profile unit (no kg→lbs double conversion)', () => {
    const p = applySessionMaxes(profile, bench('s1', 225))
    expect(p.liftMaxes.bench).toBe(225)
    expect(p.liftMaxBase.bench).toBe(200)
    expect(applySessionMaxes(profile, bench('s0', 180))).toBeNull()
  })

  it('rolls back to the baseline when the PR session is deleted', () => {
    const p = applySessionMaxes(profile, bench('s1', 225))
    const after = recomputeLiftMaxes(p, [bench('s2', 210)])
    expect(after.liftMaxes.bench).toBe(210)
    expect(recomputeLiftMaxes(p, []).liftMaxes.bench).toBe(200)
    expect(recomputeLiftMaxes(p, []).liftMaxes.squat).toBe(300)   // untouched
  })

  it('a hand-typed max stops being session-driven', () => {
    const p = setManualMax(applySessionMaxes(profile, bench('s1', 225)), 'bench', 215)
    expect(p.liftMaxes.bench).toBe(215)
    expect(recomputeLiftMaxes(p, [])).toBeNull()
  })

  it('repairs maxes inflated ×2.2 by the old conversion bug, once', () => {
    const sessions = [bench('s1', 225)]
    const bad = { unit: 'lbs', liftMaxes: { bench: +(225 * 2.2046).toFixed(1), squat: 315 } }
    const fixed = repairInflatedLbsMaxes(bad, sessions)
    expect(fixed.liftMaxes.bench).toBe(225)
    expect(fixed.liftMaxes.squat).toBe(315)
    expect(repairInflatedLbsMaxes(fixed, sessions)).toBeNull()
    expect(repairInflatedLbsMaxes({ ...bad, unit: 'kg' }, sessions)).toBeNull()
  })
})
