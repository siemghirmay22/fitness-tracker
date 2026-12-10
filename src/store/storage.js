const KEYS = {
  PROFILE:     'ft_profile',
  SESSIONS:    'ft_sessions',
  CHECKINS:    'ft_checkins',
  GOALS:       'ft_goals',
  NUTRITION:   'ft_nutrition',
  MHISTORY:    'ft_mhistory',
  RECIPES:     'ft_recipes',
  CUSTOM_EX:   'ft_custom_exercises',
  ROUTINES:    'ft_routines',
  WEEK_SUMMARIES: 'ft_week_summaries',
  ACTIVE_WORKOUT: 'ft_active_workout',
}

function get(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

function set(key, val) {
  localStorage.setItem(key, JSON.stringify(val))
}

function sortSessionsNewestFirst(sessions) {
  return [...sessions].sort((a, b) => {
    const aTime = Date.parse(a.date)
    const bTime = Date.parse(b.date)
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0)
  })
}

export const storage = {
  getProfile: () => get(KEYS.PROFILE),
  setProfile: (p) => set(KEYS.PROFILE, p),

  getSessions: () => sortSessionsNewestFirst(get(KEYS.SESSIONS) || []),
  setSessions: (s) => set(KEYS.SESSIONS, sortSessionsNewestFirst(s)),
  addSession: (session) => {
    const sessions = storage.getSessions()
    storage.setSessions([...sessions, session])
  },
  updateSession: (id, updates) => {
    const sessions = storage.getSessions()
    const idx = sessions.findIndex(s => s.id === id)
    if (idx !== -1) {
      sessions[idx] = { ...sessions[idx], ...updates }
      storage.setSessions(sessions)
    }
  },
  deleteSession: (id) => {
    storage.setSessions(storage.getSessions().filter(s => s.id !== id))
  },

  getCheckins: () => get(KEYS.CHECKINS) || [],
  setCheckins: (c) => set(KEYS.CHECKINS, c),
  addCheckin: (checkin) => {
    const checkins = storage.getCheckins()
    const existing = checkins.findIndex(c => c.week === checkin.week)
    if (existing !== -1) checkins[existing] = checkin
    else checkins.push(checkin)
    checkins.sort((a,b) => a.week - b.week)
    storage.setCheckins(checkins)
  },

  getGoals: () => get(KEYS.GOALS) || {},
  setGoals: (g) => set(KEYS.GOALS, g),

  // Daily logs (synced as nutrition_logs): { [dateStr]: { proteinHit?, readiness?, _ts, meals?, extraActivities? } }
  // meals/extraActivities are legacy food-logger data
  getNutritionLogs: () => get(KEYS.NUTRITION) || {},
  setNutritionLogs: (all) => set(KEYS.NUTRITION, all),
  setNutritionLog: (dateStr, log) => {
    const all = get(KEYS.NUTRITION) || {}
    all[dateStr] = log
    set(KEYS.NUTRITION, all)
  },
  // Daily protein check: { proteinHit: true|false } merged into that day's log
  // (keeps any legacy meals from the old food logger intact).
  setProteinHit: (dateStr, hit) => {
    const all = get(KEYS.NUTRITION) || {}
    all[dateStr] = { ...(all[dateStr] || {}), proteinHit: hit, _ts: Date.now() }
    set(KEYS.NUTRITION, all)
  },

  // Measurement history: [{ id, date, metric, value, unit }]
  getMeasurementHistory: () => get(KEYS.MHISTORY) || [],
  setMeasurementHistory: (h) => set(KEYS.MHISTORY, h),
  addMeasurementEntry: (entry) => {
    const history = storage.getMeasurementHistory()
    history.push(entry)
    storage.setMeasurementHistory(history)
  },
  removeMeasurementEntry: (id) => {
    storage.setMeasurementHistory(storage.getMeasurementHistory().filter(e => e.id !== id))
  },

  // Daily readiness check lives in the same synced per-day log
  setReadiness: (dateStr, readiness) => {
    const all = get(KEYS.NUTRITION) || {}
    all[dateStr] = { ...(all[dateStr] || {}), readiness, _ts: Date.now() }
    set(KEYS.NUTRITION, all)
  },
  // One-time move of the old device-only 'ft_readiness' map into daily logs
  migrateReadiness: () => {
    const old = get('ft_readiness')
    if (!old || typeof old !== 'object') return false
    const all = get(KEYS.NUTRITION) || {}
    Object.entries(old).forEach(([d, r]) => { if (r && !all[d]?.readiness) all[d] = { ...(all[d] || {}), readiness: r } })
    set(KEYS.NUTRITION, all)
    localStorage.removeItem('ft_readiness')
    return true
  },

  // Recipes (legacy, read-only): kept so old data still syncs and exports
  getRecipes: () => get(KEYS.RECIPES) || [],
  setRecipes: (r) => set(KEYS.RECIPES, r),

  // Custom exercises: [{ id, name, primary, secondary, category, equipment, custom:true }]
  getCustomExercises: () => get(KEYS.CUSTOM_EX) || [],
  setCustomExercises: (c) => set(KEYS.CUSTOM_EX, c),
  addCustomExercise: (ex) => { const c = storage.getCustomExercises(); c.push(ex); set(KEYS.CUSTOM_EX, c) },

  // Routines: [{ id, name, emoji, exercises:[{exerciseId,name,primary,secondary,category,equipment,sets,reps}] }]
  getRoutines: () => get(KEYS.ROUTINES) || [],
  setRoutines: (a) => set(KEYS.ROUTINES, a),
  addRoutine: (r) => { const a = storage.getRoutines(); a.unshift(r); set(KEYS.ROUTINES, a) },
  deleteRoutine: (id) => set(KEYS.ROUTINES, storage.getRoutines().filter(x => x.id !== id)),

  // Weekly summaries archive: [{ week, label, headline, focus, sessionCount, volume, prs, onTrack, behind, proteinDays, ... }]
  getWeekSummaries: () => get(KEYS.WEEK_SUMMARIES) || [],
  setWeekSummaries: (s) => set(KEYS.WEEK_SUMMARIES, s),

  // In-progress (unsaved) workout: { name, sessionDate, exercises, startedAt, isCatchup, updatedAt }.
  // Written on every edit so leaving the tab, a reload or the OS killing the
  // PWA never loses a session. Device-local on purpose (not synced).
  getActiveWorkout: () => {
    const d = get(KEYS.ACTIVE_WORKOUT)
    return d && Array.isArray(d.exercises) ? d : null
  },
  setActiveWorkout: (d) => set(KEYS.ACTIVE_WORKOUT, { ...d, updatedAt: Date.now() }),
  clearActiveWorkout: () => localStorage.removeItem(KEYS.ACTIVE_WORKOUT),

  clearAll: () => Object.values(KEYS).forEach(k => localStorage.removeItem(k)),
}
