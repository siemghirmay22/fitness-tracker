import { useMemo, useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useStore } from '../../store/useStore.js'
import {
  localDateStr, proteinHitOn, legacyProteinTargetG,
  weighInCalibration, calibrationSince, applyCalibration,
  CALIBRATION_MIN_WEIGHINS, CALIBRATION_MIN_DAYS,
} from '../../utils/nutrition.js'

// Two taps a day instead of a food log: "hit protein?" and a weigh-in.
// The weigh-in trend then tunes the calorie target (no intake logging needed).
export default function FuelCheckin({ targets, offset }) {
  const { profile, setProfile, nutritionLogs, setProteinHit, measurementHistory, addMeasurementEntry } = useStore()
  const today = localDateStr()
  const utcToday = new Date().toISOString().slice(0, 10)   // older weigh-ins were stored by UTC date
  const u = profile?.unit || 'kg'
  const [weight, setWeight] = useState('')

  const proteinDone = proteinHitOn(nutritionLogs[today], legacyProteinTargetG(profile))
  const todaysWeighIn = measurementHistory.find(r => r.metric === 'bodyweight' && (r.date === today || r.date === utcToday))

  const cal = useMemo(() => weighInCalibration(measurementHistory, {
    caloricMode: profile?.caloricMode || 'lean_bulk',
    unit: u,
    since: calibrationSince(profile),
  }), [measurementHistory, profile, u])

  const logWeight = () => {
    const v = parseFloat(weight)
    if (!(v > 0) || v > (u === 'lbs' ? 1100 : 500)) return
    const value = +v.toFixed(1)
    addMeasurementEntry({ id: uuidv4(), date: today, metric: 'bodyweight', value, unit: u })
    setProfile({ ...profile, bodyweight: value })
    setWeight('')
  }

  const setOffset = (calorieOffset) =>
    setProfile({ ...profile, fuel: { ...(profile.fuel || {}), calorieOffset, offsetSince: today } })

  const signed = (n, digits = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`
  const rowStyle = { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid var(--bg3)' }
  const pillBtn = (primary) => ({
    flexShrink: 0, padding: '7px 14px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
    border: primary ? 'none' : '1px solid var(--border)',
    background: primary ? 'var(--green)' : 'var(--bg3)',
    color: primary ? '#04110a' : 'var(--text2)',
  })

  return (
    <div style={{ marginTop: 10 }}>
      {/* Protein check */}
      <div style={rowStyle}>
        <span style={{ fontSize: '1.15rem' }}>🥩</span>
        {proteinDone ? (
          <>
            <div style={{ flex: 1, fontSize: '0.82rem', color: 'var(--green)', fontWeight: 700 }}>Protein hit today ✓ <span style={{ color: 'var(--text3)', fontWeight: 500 }}>+5 🪙</span></div>
            <button style={pillBtn(false)} onClick={() => setProteinHit(today, false)}>Undo</button>
          </>
        ) : (
          <>
            <div style={{ flex: 1, fontSize: '0.82rem', color: 'var(--text2)' }}>Hit <strong style={{ color: 'var(--text)' }}>{targets.protein}g protein</strong> today?</div>
            <button style={pillBtn(true)} onClick={() => setProteinHit(today, true)}>✓ Yes</button>
          </>
        )}
      </div>

      {/* Weigh-in */}
      <div style={rowStyle}>
        <span style={{ fontSize: '1.15rem' }}>⚖️</span>
        {todaysWeighIn ? (
          <div style={{ flex: 1, fontSize: '0.82rem', color: 'var(--text2)' }}>Weighed in: <strong style={{ color: 'var(--text)' }}>{todaysWeighIn.value} {u}</strong> ✓</div>
        ) : (
          <>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                aria-label={`Today's bodyweight in ${u}`}
                className="input"
                type="number"
                inputMode="decimal"
                placeholder={profile?.bodyweight ? String(profile.bodyweight) : 'Weight'}
                value={weight}
                onChange={e => setWeight(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') logWeight() }}
                style={{ width: 92, padding: '7px 10px', fontSize: '0.85rem' }}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text3)' }}>{u} this morning</span>
            </div>
            <button style={pillBtn(true)} onClick={logWeight} disabled={!(parseFloat(weight) > 0)}>Log</button>
          </>
        )}
      </div>

      {/* Weigh-in calibration */}
      <div style={{ ...rowStyle, alignItems: 'flex-start' }}>
        <span style={{ fontSize: '1.15rem' }}>📈</span>
        <div style={{ flex: 1, fontSize: '0.76rem', color: 'var(--text2)', lineHeight: 1.5 }}>
          {cal.status === 'collecting' && (() => {
            const moreWeighIns = Math.max(0, CALIBRATION_MIN_WEIGHINS - cal.count)
            const moreDays = Math.max(0, CALIBRATION_MIN_DAYS - cal.spanDays)
            return <>Auto-tuning calories from your weigh-ins: {moreWeighIns > 0
              ? `${moreWeighIns} more weigh-in${moreWeighIns > 1 ? 's' : ''}`
              : ''}{moreWeighIns > 0 && moreDays > 0 ? ' over ' : ''}{moreDays > 0 ? `${moreDays} more day${moreDays > 1 ? 's' : ''}` : ''} to go.</>
          })()}
          {cal.status === 'on_track' && <>Trend {signed(cal.perWeek, 2)} {u}/wk vs goal {signed(cal.goalPerWeek, 2)} — calories are on target.</>}
          {cal.status === 'adjust' && <>Trend {signed(cal.perWeek, 2)} {u}/wk vs goal {signed(cal.goalPerWeek, 2)}. Your real maintenance looks {cal.kcalAdj > 0 ? 'higher' : 'lower'} than the formula.</>}
          {offset !== 0 && (
            <div style={{ color: 'var(--text3)', marginTop: 2 }}>
              Targets include {signed(offset)} kcal from earlier weigh-ins ·{' '}
              <button onClick={() => setOffset(0)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text3)', textDecoration: 'underline', cursor: 'pointer', fontSize: 'inherit' }}>reset</button>
            </div>
          )}
        </div>
        {cal.status === 'adjust' && (
          <button style={pillBtn(true)} onClick={() => setOffset(applyCalibration(offset, cal.kcalAdj))}>
            {signed(cal.kcalAdj)} kcal
          </button>
        )}
      </div>
    </div>
  )
}
