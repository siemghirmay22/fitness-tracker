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

  // Nutrition logs: { [dateStr]: { proteinHit?, meals?, extraActivities? } } (meals/activities = legacy logger data)
  getNutritionLogs: () => get(KEYS.NUTRITION) || {},
  setNutritionLog: (dateStr, log) => {
    const all = get(KEYS.NUTRITION) || {}
    all[dateStr] = log
    set(KEYS.NUTRITION, all)
  },
  // Daily protein check: { proteinHit: true|false } merged into that day's log
  // (keeps any legacy meals from the old food logger intact).
  setProteinHit: (dateStr, hit) => {
    const all = get(KEYS.NUTRITION) || {}
    all[dateStr] = { ...(all[dateStr] || {}), proteinHit: hit }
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

  clearAll: () => Object.values(KEYS).forEach(k => localStorage.removeItem(k)),
}
