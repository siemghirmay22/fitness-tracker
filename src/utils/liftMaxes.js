// ════════════════════════════════════════════════════════════════════════════
//  Key-lift maxes (profile.liftMaxes) driven by logged sessions.
//
//  Logging can raise a max. The first time a lift is raised by a session we
//  remember the value it had before (profile.liftMaxBase), so editing or
//  deleting that session can roll the max back to max(baseline, best still
//  logged). A max the user types in by hand is respected as-is.
//
//  All values are in the profile's unit (sets are logged in that unit).
// ════════════════════════════════════════════════════════════════════════════

export const LIFT_EXERCISES = {
  squat:    ['squat', 'barbell_squat'],
  bench:    ['bench_press', 'db_bench'],
  deadlift: ['deadlift', 'conventional_deadlift'],
  row:      ['barbell_row', 'db_row', 'pendlay_row'],
  ohp:      ['ohp', 'db_ohp'],
}

function bestInSession(session, lift) {
  const ids = LIFT_EXERCISES[lift]
  let best = 0
  for (const ex of session?.exercises || []) {
    if (ids.includes(ex.exerciseId) && ex.bestE1RM > best) best = ex.bestE1RM
  }
  return best
}

export function bestLiftFromSessions(sessions = [], lift) {
  return sessions.reduce((m, s) => Math.max(m, bestInSession(s, lift)), 0)
}

/** Raise maxes from one session. Returns the updated profile, or null if unchanged. */
export function applySessionMaxes(profile, session) {
  if (!profile) return null
  const liftMaxes = { ...(profile.liftMaxes || {}) }
  const liftMaxBase = { ...(profile.liftMaxBase || {}) }
  let changed = false
  for (const lift of Object.keys(LIFT_EXERCISES)) {
    const best = +bestInSession(session, lift).toFixed(1)
    if (best > 0 && best > (liftMaxes[lift] || 0)) {
      if (liftMaxBase[lift] === undefined) liftMaxBase[lift] = liftMaxes[lift] || 0
      liftMaxes[lift] = best
      changed = true
    }
  }
  return changed ? { ...profile, liftMaxes, liftMaxBase } : null
}

/** After an edit/delete: session-driven lifts = max(baseline, best remaining). */
export function recomputeLiftMaxes(profile, sessions = []) {
  if (!profile?.liftMaxBase) return null
  const liftMaxes = { ...(profile.liftMaxes || {}) }
  let changed = false
  for (const [lift, base] of Object.entries(profile.liftMaxBase)) {
    const value = +Math.max(base || 0, bestLiftFromSessions(sessions, lift)).toFixed(1)
    if (value !== liftMaxes[lift]) { liftMaxes[lift] = value; changed = true }
  }
  return changed ? { ...profile, liftMaxes } : null
}

/** A max typed by the user wins and stops being session-driven. */
export function setManualMax(profile, lift, value) {
  const liftMaxBase = { ...(profile.liftMaxBase || {}) }
  delete liftMaxBase[lift]
  return { ...profile, liftMaxes: { ...(profile.liftMaxes || {}), [lift]: value }, liftMaxBase }
}

/**
 * One-time repair: older versions converted an lbs e1RM as if it were kg
 * (×2.2046) when a session raised a max. A max within 1% of best×2.2046 is
 * exactly that bug, so put it back to the logged best.
 */
export function repairInflatedLbsMaxes(profile, sessions = []) {
  if (!profile || profile.unit !== 'lbs' || profile.liftMaxFix) return null
  const liftMaxes = { ...(profile.liftMaxes || {}) }
  const liftMaxBase = { ...(profile.liftMaxBase || {}) }
  for (const lift of Object.keys(LIFT_EXERCISES)) {
    const best = bestLiftFromSessions(sessions, lift)
    const cur = liftMaxes[lift]
    if (best > 0 && cur > 0 && Math.abs(cur - best * 2.2046) / (best * 2.2046) < 0.01) {
      liftMaxes[lift] = +best.toFixed(1)
      if (liftMaxBase[lift] === undefined) liftMaxBase[lift] = 0
    }
  }
  return { ...profile, liftMaxes, liftMaxBase, liftMaxFix: 1 }
}
