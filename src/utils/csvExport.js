// CSV exports for spreadsheets (Excel / Google Sheets). One row per set, and
// one row per measurement, in the user's unit.

const cell = (v) => {
  if (v == null) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const row = (arr) => arr.map(cell).join(',')

export function workoutsToCsv(sessions = [], unit = 'kg') {
  const lines = [row(['date', 'workout', 'exercise', 'set', `weight_${unit}`, 'reps', 'set_type', 'warmup', 'done', 'dumbbell_level', 'duration_min'])]
  const ordered = [...sessions].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  for (const s of ordered) {
    const date = String(s.date || '').slice(0, 10)
    for (const ex of s.exercises || []) {
      ;(ex.sets || []).forEach((st, i) => {
        lines.push(row([date, s.name || 'Workout', ex.name, i + 1, st.weight ?? '', st.reps ?? '', st.type || 'normal',
          st.warmup ? 'yes' : '', st.done === false ? 'no' : 'yes', st.dumbbellLevel || '', i === 0 && ex === s.exercises[0] ? (s.duration ?? '') : '']))
      })
    }
  }
  return lines.join('\n') + '\n'
}

export function measurementsToCsv(history = []) {
  const lines = [row(['date', 'metric', 'value', 'unit'])]
  ;[...history].sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .forEach(r => lines.push(row([r.date, r.metric, r.value, r.unit || ''])))
  return lines.join('\n') + '\n'
}

/** Trigger a browser download of a text file. */
export function downloadText(filename, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
