import { useState, useEffect, useCallback, useRef } from 'react'
import { storage } from './storage.js'
import { StoreContext } from './useStore.js'
import { supabase } from '../lib/supabase.js'
import {
  loadUserData,
  saveProfile, saveSession, removeSession,
  saveCheckin, saveGoals, saveNutritionLog,
  saveMeasurementEntries, removeMeasurementEntry as removeMeasurementRemote,
  upsertLeaderboardStats, saveRecipes,
  saveCustomExercises, saveRoutines,
} from '../lib/db.js'
import { mergeKeyed, mergeBlob, syncState } from '../lib/syncMerge.js'
import { applySessionMaxes, recomputeLiftMaxes, repairInflatedLbsMaxes } from '../utils/liftMaxes.js'
import { computeLeaderboardStats } from '../utils/leaderboard.js'
import { gameStats, openMysteryBox, THEMES } from '../utils/gamification.js'
import { archiveCompletedWeeks } from '../utils/weekly.js'

export function StoreProvider({ children }) {
  const [profile,            setProfileState]         = useState(null)
  const [sessions,           setSessionsState]        = useState([])
  const [checkins,           setCheckinsState]        = useState([])
  const [goals,              setGoalsState]           = useState({})
  const [nutritionLogs,      setNutritionLogsState]   = useState({})
  const [measurementHistory, setMeasurementHistoryState] = useState([])
  const [recipes,            setRecipesState]         = useState([])
  const [customExercises,    setCustomExercisesState] = useState([])
  const [routines,           setRoutinesState]        = useState([])
  const [weekSummaries,      setWeekSummariesState]   = useState([])
  const [loaded,             setLoaded]               = useState(false)
  const [user,               setUser]                 = useState(null)
  const [syncStatus,         setSyncStatus]           = useState('idle')
  const [syncFailCount,      setSyncFailCount]        = useState(0)

  const userRef    = useRef(null)
  const stateRef   = useRef({}) // live snapshot for leaderboard pushes

  // Keep stateRef current
  useEffect(() => {
    stateRef.current = { profile, sessions, checkins, measurementHistory }
  }, [profile, sessions, checkins, measurementHistory])

  // ── 1. Load localStorage immediately ──────────────────────────────────────
  useEffect(() => {
    storage.migrateReadiness()
    const repaired = repairInflatedLbsMaxes(storage.getProfile(), storage.getSessions())
    if (repaired) storage.setProfile({ ...repaired, _ts: Date.now() })
    setProfileState(storage.getProfile())
    setSessionsState(storage.getSessions())
    setCheckinsState(storage.getCheckins())
    setGoalsState(storage.getGoals())
    setNutritionLogsState(storage.getNutritionLogs())
    setMeasurementHistoryState(storage.getMeasurementHistory())
    setRecipesState(storage.getRecipes())
    setCustomExercisesState(storage.getCustomExercises())
    setRoutinesState(storage.getRoutines())
    setWeekSummariesState(storage.getWeekSummaries())
    setLoaded(true)
  }, [])

  // ── Auto-archive any newly-completed program weeks (silent) ────────────────
  useEffect(() => {
    if (!loaded || !profile?.startDate) return
    const existing = storage.getWeekSummaries()
    const updated = archiveCompletedWeeks(profile, sessions, nutritionLogs, existing)
    if (updated !== existing) {
      storage.setWeekSummaries(updated)
      setWeekSummariesState(updated)
    }
  }, [loaded, profile?.startDate, sessions, nutritionLogs])

  // ── 2. Auth listener ───────────────────────────────────────────────────────
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user ?? null
      setUser(u); userRef.current = u
      if (u) handleSignIn(u.id)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user ?? null
      setUser(u); userRef.current = u
      if (event === 'SIGNED_IN')  handleSignIn(u.id)
      if (event === 'SIGNED_OUT') setSyncStatus('idle')
    })
    return () => subscription.unsubscribe()
  }, []) // eslint-disable-line

  // ── 3. Sync: merge local and cloud (never overwrite unsynced local data) ──
  // Each collection merges by key: local-only items that never reached the
  // cloud are uploaded, items deleted here are deleted there, items deleted on
  // another device are dropped here, and conflicts go to the newer `_ts`.
  const syncingRef = useRef(null)
  function handleSignIn(userId) {
    if (!syncingRef.current) {
      syncingRef.current = runSync(userId).finally(() => { syncingRef.current = null })
    }
    return syncingRef.current
  }

  async function runSync(userId) {
    setSyncStatus('syncing')
    try {
      const remote = await loadUserData(userId)
      const ops = []
      const track = (promise, onOk) => ops.push(promise.then(() => onOk?.()))

      // Profile — newer _ts wins
      const localP = storage.getProfile()
      if (remote.profile && (!localP?._ts || (remote.profile._ts || 0) >= localP._ts)) {
        storage.setProfile(remote.profile); setProfileState(remote.profile)
      } else if (localP) {
        track(saveProfile(userId, localP))
      }

      // Workout sessions (by id)
      const ses = mergeKeyed(storage.getSessions(), remote.sessions, x => x.id,
        { synced: syncState.synced(userId, 'sessions'), tombstones: syncState.tombstones('sessions') })
      storage.setSessions(ses.merged); setSessionsState(storage.getSessions())
      ses.upload.forEach(x => track(saveSession(userId, x)))
      ses.deleteRemote.forEach(id => track(removeSession(userId, id), () => syncState.clearTombstone('sessions', id)))

      // Check-ins (by week)
      const chk = mergeKeyed(storage.getCheckins(), remote.checkins, x => x.week,
        { synced: syncState.synced(userId, 'checkins') })
      const checkinsMerged = [...chk.merged].sort((a, b) => a.week - b.week)
      storage.setCheckins(checkinsMerged); setCheckinsState(checkinsMerged)
      chk.upload.forEach(x => track(saveCheckin(userId, x)))

      // Nutrition logs / protein checks (by date)
      const asItems = (logs) => Object.entries(logs || {}).map(([date, log]) => ({ date, log, _ts: log?._ts || 0 }))
      const nut = mergeKeyed(asItems(storage.getNutritionLogs()), asItems(remote.nutritionLogs), x => x.date,
        { synced: syncState.synced(userId, 'nutrition') })
      const logsMerged = Object.fromEntries(nut.merged.map(x => [x.date, x.log]))
      storage.setNutritionLogs(logsMerged); setNutritionLogsState(logsMerged)
      nut.upload.forEach(x => track(saveNutritionLog(userId, x.date, x.log)))

      // Measurement history (by id)
      const mh = mergeKeyed(storage.getMeasurementHistory(), remote.measurementHistory, x => x.id,
        { synced: syncState.synced(userId, 'measurements'), tombstones: syncState.tombstones('measurements') })
      const mhMerged = [...mh.merged].sort((a, b) => String(a.date).localeCompare(String(b.date)))
      storage.setMeasurementHistory(mhMerged); setMeasurementHistoryState(mhMerged)
      if (mh.upload.length) track(saveMeasurementEntries(userId, mh.upload.map(({ id, date, metric, value, unit }) => ({ id, date, metric, value, unit }))))
      mh.deleteRemote.forEach(id => track(removeMeasurementRemote(userId, id), () => syncState.clearTombstone('measurements', id)))

      // Whole-document values — newer edit wins
      const emptyObj = v => !v || Object.keys(v).length === 0
      const emptyArr = v => !v?.length
      const g = mergeBlob(storage.getGoals(), syncState.blobTs('goals'), remote.goals, remote.blobTs?.goals, emptyObj)
      storage.setGoals(g.value || {}); setGoalsState(g.value || {})
      if (g.upload) track(saveGoals(userId, g.value))
      const cx = mergeBlob(storage.getCustomExercises(), syncState.blobTs('customExercises'), remote.customExercises, remote.blobTs?.customExercises, emptyArr)
      storage.setCustomExercises(cx.value || []); setCustomExercisesState(cx.value || [])
      if (cx.upload) track(saveCustomExercises(userId, cx.value))
      const rt = mergeBlob(storage.getRoutines(), syncState.blobTs('routines'), remote.routines, remote.blobTs?.routines, emptyArr)
      storage.setRoutines(rt.value || []); setRoutinesState(rt.value || [])
      if (rt.upload) track(saveRoutines(userId, rt.value))
      // Recipes are legacy/read-only: keep the cloud copy, or upload a local-only one
      const rc = mergeBlob(storage.getRecipes(), 0, remote.recipes, 0, emptyArr)
      storage.setRecipes(rc.value || []); setRecipesState(rc.value || [])
      if (rc.upload) track(saveRecipes(userId, rc.value))

      await Promise.all(ops)

      // Everything merged is now in the cloud
      syncState.setSynced(userId, 'sessions', ses.merged.map(x => x.id))
      syncState.setSynced(userId, 'checkins', chk.merged.map(x => x.week))
      syncState.setSynced(userId, 'nutrition', nut.merged.map(x => x.date))
      syncState.setSynced(userId, 'measurements', mh.merged.map(x => x.id))

      setSyncStatus('synced'); setSyncFailCount(0)
      pushLeaderboard(userId)
    } catch (err) {
      console.error('[sync]', err)
      setSyncStatus('error'); setSyncFailCount(n => n + 1)
    }
  }

  // ── 4. Leaderboard push (debounced) ───────────────────────────────────────
  const lbTimerRef = useRef(null)
  function scheduleLeaderboardPush() {
    if (!userRef.current) return
    clearTimeout(lbTimerRef.current)
    lbTimerRef.current = setTimeout(() => pushLeaderboard(userRef.current.id), 3000)
  }
  function pushLeaderboard(userId) {
    const { profile: p, sessions: s, checkins: c, measurementHistory: mh } = stateRef.current
    if (!p) return
    const stats = computeLeaderboardStats(p, s || [], c || [], mh || [])
    const name  = p.name || `Athlete`
    upsertLeaderboardStats(userId, name, stats).catch(e => console.warn('[lb]', e))
  }

  // ── 5. Fire-and-forget helper (surfaces sync failures) ─────────────────────
  // A failed write isn't lost: the item stays unsynced locally and the next
  // sync (Retry, sign-in, reopening the app) uploads it.
  function push(fn, onOk) {
    if (!userRef.current) return
    const uid = userRef.current.id
    fn(uid)
      .then(() => { onOk?.(uid); setSyncStatus(s => (s === 'error' ? 'synced' : s)); setSyncFailCount(0) })
      .catch(e => { console.warn('[push]', e); setSyncStatus('error'); setSyncFailCount(n => n + 1) })
  }

  const retrySync = useCallback(() => {
    if (!userRef.current) return
    handleSignIn(userRef.current.id)
  }, [])

  // ── 6. Store actions ───────────────────────────────────────────────────────
  const setProfile = useCallback((p) => {
    const isNew = !storage.getProfile()
    const withBonus = isNew
      ? { ...p, game: { ...(p.game || {}), questCoins: ((p.game?.questCoins) || 0) + 50 } }
      : p
    const stamped = { ...withBonus, _ts: Date.now() }
    storage.setProfile(stamped); setProfileState(stamped)
    push(uid => saveProfile(uid, stamped))
    scheduleLeaderboardPush()
  }, [])

  const addSession = useCallback((raw) => {
    const session = { ...raw, _ts: Date.now() }
    storage.addSession(session)
    setSessionsState(storage.getSessions())
    push(uid => saveSession(uid, session), uid => syncState.markSynced(uid, 'sessions', [session.id]))
    scheduleLeaderboardPush()
  }, [])

  const updateSession = useCallback((id, updates) => {
    storage.updateSession(id, { ...updates, _ts: Date.now() })
    const all = storage.getSessions(); setSessionsState(all)
    const updated = all.find(s => s.id === id)
    if (updated) push(uid => saveSession(uid, updated), uid => syncState.markSynced(uid, 'sessions', [id]))
    // An edit can raise a max or undo the PR that set one
    const p = storage.getProfile()
    const raised = applySessionMaxes(p, updated) || p
    const next = recomputeLiftMaxes(raised, all) || (raised !== p ? raised : null)
    if (next) setProfile(next)
    scheduleLeaderboardPush()
  }, [setProfile])

  const deleteSession = useCallback((id) => {
    storage.deleteSession(id); setSessionsState(storage.getSessions())
    syncState.markDeleted('sessions', id)   // remembered even if offline / signed out
    push(uid => removeSession(uid, id), () => syncState.clearTombstone('sessions', id))
    // Roll back a max this session had set
    const next = recomputeLiftMaxes(storage.getProfile(), storage.getSessions())
    if (next) setProfile(next)
    scheduleLeaderboardPush()
  }, [setProfile])

  const addCheckin = useCallback((raw) => {
    const checkin = { ...raw, _ts: Date.now() }
    storage.addCheckin(checkin); setCheckinsState(storage.getCheckins())
    push(uid => saveCheckin(uid, checkin), uid => syncState.markSynced(uid, 'checkins', [checkin.week]))
    scheduleLeaderboardPush()
  }, [])

  const setGoals = useCallback((g) => {
    storage.setGoals(g); setGoalsState(g); syncState.touchBlob('goals')
    push(uid => saveGoals(uid, g))
  }, [])

  const setProteinHit = useCallback((dateStr, hit) => {
    storage.setProteinHit(dateStr, hit)
    const logs = storage.getNutritionLogs(); setNutritionLogsState(logs)
    push(uid => saveNutritionLog(uid, dateStr, logs[dateStr]), uid => syncState.markSynced(uid, 'nutrition', [dateStr]))
  }, [])

  const setReadiness = useCallback((dateStr, readiness) => {
    storage.setReadiness(dateStr, readiness)
    const logs = storage.getNutritionLogs(); setNutritionLogsState(logs)
    push(uid => saveNutritionLog(uid, dateStr, logs[dateStr]), uid => syncState.markSynced(uid, 'nutrition', [dateStr]))
  }, [])

  // Measurement history
  const addMeasurementEntry = useCallback((entry) => {
    storage.addMeasurementEntry(entry)
    const history = storage.getMeasurementHistory()
    setMeasurementHistoryState(history)
    push(uid => saveMeasurementEntries(uid, [entry]), uid => syncState.markSynced(uid, 'measurements', [entry.id]))
    scheduleLeaderboardPush()
  }, [])

  // Delete one history entry (e.g. a mistyped weigh-in). If it was the latest
  // bodyweight, the profile falls back to the previous one.
  const removeMeasurementEntry = useCallback((id) => {
    const before = storage.getMeasurementHistory()
    const entry = before.find(e => e.id === id); if (!entry) return
    storage.removeMeasurementEntry(id)
    const history = storage.getMeasurementHistory(); setMeasurementHistoryState(history)
    syncState.markDeleted('measurements', id)
    push(uid => removeMeasurementRemote(uid, id), () => syncState.clearTombstone('measurements', id))
    if (entry.metric === 'bodyweight') {
      const p = storage.getProfile()
      const latest = history.filter(e => e.metric === 'bodyweight').sort((a, b) => String(a.date).localeCompare(String(b.date))).pop()
      if (p && latest && p.bodyweight === entry.value) setProfile({ ...p, bodyweight: latest.value })
    }
    scheduleLeaderboardPush()
  }, [setProfile])

  const addCustomExercise = useCallback((ex) => {
    storage.addCustomExercise(ex)
    const c = storage.getCustomExercises()
    setCustomExercisesState(c); syncState.touchBlob('customExercises')
    push(uid => saveCustomExercises(uid, c))
  }, [])

  const addRoutine = useCallback((r) => { storage.addRoutine(r); const a = storage.getRoutines(); setRoutinesState(a); syncState.touchBlob('routines'); push(uid => saveRoutines(uid, a)) }, [])
  const deleteRoutine = useCallback((id) => { storage.deleteRoutine(id); const a = storage.getRoutines(); setRoutinesState(a); syncState.touchBlob('routines'); push(uid => saveRoutines(uid, a)) }, [])

  // ── Gamification actions (mutate profile.game) ─────────────────────────────
  const completeQuest = useCallback((dateStr, quest) => {
    const p = storage.getProfile(); if (!p) return
    const game = { ...(p.game || {}) }
    const log = { ...(game.questLog || {}) }
    const done = log[dateStr] || []
    if (done.includes(quest.id)) return
    log[dateStr] = [...done, quest.id]
    game.questLog = log
    game.questCoins = (game.questCoins || 0) + quest.reward
    setProfile({ ...p, game })
  }, [setProfile])

  // Record the level the user has acknowledged + grant a level-up bonus
  const markLevelSeen = useCallback((level) => {
    const p = storage.getProfile(); if (!p) return
    const game = { ...(p.game || {}) }
    if ((game.seenLevel || 1) >= level) return
    game.seenLevel = level
    game.questCoins = (game.questCoins || 0) + 30   // level-up bonus
    setProfile({ ...p, game })
  }, [setProfile])

  const useStreakShield = useCallback((dateStr) => {
    const p = storage.getProfile(); if (!p) return false
    const game = { ...(p.game || {}) }
    if ((game.shields || 0) <= 0) return false
    const covered = game.shieldDates || []
    if (covered.includes(dateStr)) return false
    game.shields -= 1
    game.shieldDates = [...covered, dateStr]
    setProfile({ ...p, game })
    return true
  }, [setProfile])

  const equipTheme = useCallback((themeId) => {
    const p = storage.getProfile(); if (!p) return
    const game = p.game || {}
    if (themeId !== 'green' && !(game.owned || []).some(id => id === `theme_${themeId}`)) return
    setProfile({ ...p, game: { ...game, theme: themeId } })
  }, [setProfile])

  const buyShopItem = useCallback((item) => {
    const p = storage.getProfile(); if (!p) return { ok: false, message: 'No profile' }
    const stats = gameStats(p, storage.getSessions(), storage.getMeasurementHistory(), storage.getNutritionLogs())
    const owned = p.game?.owned || []
    if (!item.repeatable && owned.includes(item.id)) return { ok: false, message: 'Already owned' }
    if (stats.coins < item.price) return { ok: false, message: `Need ${item.price - stats.coins} more coins` }
    const game = { ...(p.game || {}) }
    game.spent = (game.spent || 0) + item.price
    let message = `Purchased ${item.name}`
    if (item.kind === 'theme')      { game.owned = [...owned, item.id]; game.theme = item.themeId; message = `${THEMES[item.themeId].name} unlocked & equipped!` }
    else if (item.kind === 'title') { game.owned = [...owned, item.id]; game.title = item.title; message = `Title "${item.title}" equipped!` }
    else if (item.kind === 'shield')  { game.shields = (game.shields || 0) + 1; message = `🛡️ Streak Shield added (${game.shields} owned)` }
    else if (item.kind === 'mystery') { const box = openMysteryBox(); game.questCoins = (game.questCoins || 0) + box.amount; message = `🎁 ${box.label === 'JACKPOT 🎉' ? box.label + ' ' : 'You won '}${box.amount} coins!` }
    setProfile({ ...p, game })
    return { ok: true, message }
  }, [setProfile])

  // Convert ALL stored weights/lengths when the user switches kg↔lbs
  const convertAllUnits = useCallback((toUnit) => {
    const p = storage.getProfile()
    if (!p || (p.unit || 'kg') === toUnit) return
    const wf = toUnit === 'lbs' ? 2.2046 : 1 / 2.2046   // weight factor
    const lf = toUnit === 'lbs' ? 1 / 2.54 : 2.54        // length factor (cm↔in)
    const cw = v => (v ? +(v * wf).toFixed(1) : v)
    const cl = v => (v ? +(v * lf).toFixed(1) : v)
    const mapO = (o, fn) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(v)])) : o)

    const now = Date.now()   // stamp so converted copies win the next sync merge
    const np = { ...p, unit: toUnit, _ts: now,
      bodyweight: cw(p.bodyweight), height: cl(p.height), wrist: cl(p.wrist), ankle: cl(p.ankle), neck: cl(p.neck),
      measurements: mapO(p.measurements, cl), liftMaxes: mapO(p.liftMaxes, cw), liftMaxBase: mapO(p.liftMaxBase, cw),
      milestones: (p.milestones || []).map(m => ({ ...m, bodyweight: cw(m.bodyweight), measurements: mapO(m.measurements, cl), liftMaxes: mapO(m.liftMaxes, cw) })),
    }
    storage.setProfile(np); setProfileState(np)

    const sess = storage.getSessions().map(s => ({ ...s, _ts: now, totalVolume: cw(s.totalVolume),
      exercises: (s.exercises || []).map(ex => ({ ...ex, bestE1RM: cw(ex.bestE1RM),
        sets: (ex.sets || []).map(st => ({ ...st, weight: cw(st.weight) })) })) }))
    storage.setSessions(sess); setSessionsState(sess)

    const cks = storage.getCheckins().map(c => ({ ...c, _ts: now, bodyweight: cw(c.bodyweight), measurements: mapO(c.measurements, cl), liftMaxes: mapO(c.liftMaxes, cw) }))
    storage.setCheckins(cks); setCheckinsState(cks)

    const WMETRICS = new Set(['bodyweight', 'bench', 'squat', 'deadlift', 'row', 'ohp'])
    const mh = storage.getMeasurementHistory().map(r => ({ ...r, value: WMETRICS.has(r.metric) ? cw(r.value) : cl(r.value), unit: toUnit }))
    storage.setMeasurementHistory(mh); setMeasurementHistoryState(mh)

    if (userRef.current) {
      const uid = userRef.current.id
      saveProfile(uid, np).catch(() => {})
      sess.forEach(s => saveSession(uid, s).catch(() => {}))
      cks.forEach(c => saveCheckin(uid, c).catch(() => {}))
      if (mh.length) saveMeasurementEntries(uid, mh).catch(() => {})
    }
    scheduleLeaderboardPush()
  }, [])

  const resetApp = useCallback(async () => {
    storage.clearAll()
    syncState.clear()
    setProfileState(null); setSessionsState([]); setCheckinsState([])
    setGoalsState({}); setNutritionLogsState({}); setMeasurementHistoryState([]); setRecipesState([]); setCustomExercisesState([]); setRoutinesState([]); setWeekSummariesState([])
    if (userRef.current) { await supabase.auth.signOut(); setUser(null); userRef.current = null }
    localStorage.removeItem('ft_auth_skipped')
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setUser(null); userRef.current = null; setSyncStatus('idle')
    localStorage.removeItem('ft_auth_skipped')
  }, [])

  return (
    <StoreContext.Provider value={{
      profile, setProfile,
      sessions, addSession, updateSession, deleteSession,
      checkins, addCheckin,
      goals, setGoals,
      nutritionLogs, setProteinHit, setReadiness,
      measurementHistory, addMeasurementEntry, removeMeasurementEntry,
      recipes,
      customExercises, addCustomExercise,
      routines, addRoutine, deleteRoutine,
      weekSummaries,
      convertAllUnits,
      completeQuest, equipTheme, buyShopItem, useStreakShield, markLevelSeen,
      loaded, resetApp,
      user, syncStatus, syncFailCount, retrySync, signOut,
    }}>
      {children}
    </StoreContext.Provider>
  )
}
