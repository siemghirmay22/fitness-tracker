import { describe, it, expect } from 'vitest'
import { workoutsToCsv, measurementsToCsv } from '../csvExport.js'

describe('CSV export', () => {
  it('writes one row per set, oldest first, quoting commas', () => {
    const csv = workoutsToCsv([
      { date: '2026-12-09T12:00:00Z', name: 'Push, heavy', duration: 50, exercises: [{ name: 'Bench', sets: [{ weight: 100, reps: 5, done: true }, { weight: 60, reps: 10, warmup: true }] }] },
      { date: '2026-12-01T12:00:00Z', name: 'Legs', exercises: [{ name: 'Squat', sets: [{ weight: 140, reps: 5 }] }] },
    ], 'kg')
    const lines = csv.trim().split('\n')
    expect(lines[0]).toBe('date,workout,exercise,set,weight_kg,reps,set_type,warmup,done,dumbbell_level,duration_min')
    expect(lines[1].startsWith('2026-12-01,Legs,Squat,1,140,5')).toBe(true)
    expect(lines[2]).toBe('2026-12-09,"Push, heavy",Bench,1,100,5,normal,,yes,,50')
    expect(lines[3]).toBe('2026-12-09,"Push, heavy",Bench,2,60,10,normal,yes,yes,,')
  })
  it('exports measurements', () => {
    expect(measurementsToCsv([{ date: '2026-12-02', metric: 'bodyweight', value: 180, unit: 'lbs' }]))
      .toBe('date,metric,value,unit\n2026-12-02,bodyweight,180,lbs\n')
  })
})
