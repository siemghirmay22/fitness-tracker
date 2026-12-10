import { beforeEach, describe, expect, it, vi } from 'vitest'

const { supabase } = vi.hoisted(() => ({ supabase: { from: vi.fn() } }))
vi.mock('../supabase.js', () => ({ supabase }))

import { hasRemoteData, loadUserData, uploadLocalData } from '../db.js'

function queryWith(result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    upsert: vi.fn(() => query),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  }
  return query
}

const emptyRemote = {
  profile: null,
  sessions: [],
  checkins: [],
  goals: {},
  nutritionLogs: {},
  measurementHistory: [],
  recipes: [],
  customExercises: [],
  routines: [],
}

describe('Supabase data synchronization', () => {
  beforeEach(() => supabase.from.mockReset())

  it('rejects when any remote collection query returns an error', async () => {
    const error = { message: 'permission denied' }
    supabase.from.mockImplementation(table => queryWith({
      data: table === 'profiles' ? null : [],
      error: table === 'profiles' ? error : null,
    }))

    await expect(loadUserData('user-1')).rejects.toThrow('Failed to load profile from Supabase: permission denied')
  })

  it('recognizes remote data stored outside profiles and workout sessions', () => {
    expect(hasRemoteData({ ...emptyRemote, nutritionLogs: { '2026-12-10': {} } })).toBe(true)
    expect(hasRemoteData({ ...emptyRemote, recipes: [{ id: 'recipe-1' }] })).toBe(true)
    expect(hasRemoteData(emptyRemote)).toBe(false)
  })

  it('rejects when a local-data upload fails instead of resolving as successful', async () => {
    const error = { message: 'network unavailable' }
    supabase.from.mockReturnValue(queryWith({ data: null, error }))

    await expect(uploadLocalData('user-1', {
      profile: { name: 'Athlete' },
      sessions: [],
      checkins: [],
      goals: {},
      nutritionLogs: {},
    })).rejects.toEqual(error)
  })
})
