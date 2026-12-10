import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { useStore } from '../../store/useStore.js'
import { parseWorkoutText } from '../../utils/workoutText.js'
import { dumbbellLevelLabel } from '../../utils/dumbbellLevels.js'

export default function CatchupLog({ onCancel, onReview, onManual }) {
  const { customExercises = [], profile } = useStore()
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const unit = profile?.unit || 'kg'
  const today = format(new Date(), 'yyyy-MM-dd')
  const parsed = useMemo(
    () => parseWorkoutText(text, { customExercises, unit }),
    [text, customExercises, unit]
  )
  const totalSets = parsed.exercises.reduce((total, exercise) => total + exercise.sets.length, 0)
  const canReview = text.trim() && parsed.exercises.length > 0 && parsed.errors.length === 0

  return (
    <div className="page fade-in">
      <div className="page-header">
        <button className="btn btn-ghost" onClick={onCancel} style={{ marginBottom: 8 }}>← Workout Log</button>
        <h1>Log a Past Workout</h1>
        <p>Paste your notes, check the parsed draft, then edit before saving.</p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="grid-2" style={{ marginBottom: 14 }}>
          <div>
            <label htmlFor="catchup-date">Workout date</label>
            <input id="catchup-date" className="input" type="date" required value={date} max={today} onChange={e => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="catchup-name">Workout name (optional)</label>
            <input id="catchup-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Push day" />
          </div>
        </div>

        <label htmlFor="catchup-text">Workout notes</label>
        <textarea
          id="catchup-text"
          className="input"
          value={text}
          onChange={e => setText(e.target.value)}
          rows={7}
          spellCheck="false"
          placeholder={'One exercise per line:\nDumbbell Bench Press: 3x10 @ level 7\nBarbell Squat: 4x8 @ 135 lb\nPush-Up: 3x12'}
          style={{ width: '100%', resize: 'vertical', lineHeight: 1.5, marginTop: 6 }}
        />
        <p style={{ fontSize: '0.75rem', color: 'var(--text3)', marginTop: 8, lineHeight: 1.5 }}>
          Use “Exercise: sets×reps @ weight” (kg/lb optional). For your adjustable dumbbells, use “@ level 1–15”.
          Parsing happens on this device; nothing is saved until you review the workout.
        </p>
      </div>

      {text.trim() && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 12 }}>
            <h2 style={{ fontSize: '1rem' }}>Draft preview</h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--text3)' }}>
              {parsed.exercises.length} exercises · {totalSets} sets
            </span>
          </div>

          {parsed.errors.map(error => (
            <div key={`${error.lineNumber}-${error.text}`} role="alert" style={{ color: 'var(--red)', background: 'rgba(239,68,68,0.08)', borderRadius: 8, padding: 10, marginBottom: 8, fontSize: '0.8rem' }}>
              Line {error.lineNumber}: {error.message}
            </div>
          ))}

          {parsed.exercises.map(exercise => (
            <div key={exercise.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{exercise.name}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {exercise.sets.map(set => (
                  <span key={set.id} className="badge badge-blue" style={{ fontSize: '0.68rem' }}>
                    {set.weight > 0 ? `${set.weight} ${unit}` : 'Bodyweight'} × {set.reps}
                    {set.dumbbellLevel && ` · L${set.dumbbellLevel} (${dumbbellLevelLabel(set.dumbbellLevel)})`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-secondary" style={{ flex: 1 }} disabled={!date} onClick={() => onManual(date)}>
          Enter workout manually
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!canReview || !date}
          onClick={() => onReview({ date, name: name.trim() || 'Workout', exercises: parsed.exercises })}
        >
          Review parsed workout
        </button>
      </div>
    </div>
  )
}
