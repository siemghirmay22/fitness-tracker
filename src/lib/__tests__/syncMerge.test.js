import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeKeyed, mergeBlob, syncState } from '../syncMerge.js'

const key = x => x.id

describe('mergeKeyed', () => {
  it('keeps a workout saved offline instead of letting the cloud overwrite it', () => {
    const local = [{ id: 'a' }, { id: 'offline', _ts: 5 }]
    const remote = [{ id: 'a' }]
    const r = mergeKeyed(local, remote, key, { synced: ['a'] })
    expect(r.merged.map(key).sort()).toEqual(['a', 'offline'])
    expect(r.upload.map(key)).toEqual(['offline'])
  })

  it('takes new items from the cloud', () => {
    const r = mergeKeyed([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }], key, { synced: ['a'] })
    expect(r.merged.map(key).sort()).toEqual(['a', 'b'])
    expect(r.upload).toEqual([])
  })

  it('newer _ts wins a conflict; ties go to the cloud', () => {
    const newerLocal = mergeKeyed([{ id: 'a', v: 'local', _ts: 9 }], [{ id: 'a', v: 'cloud', _ts: 3 }], key)
    expect(newerLocal.merged[0].v).toBe('local')
    expect(newerLocal.upload).toHaveLength(1)
    const tie = mergeKeyed([{ id: 'a', v: 'local' }], [{ id: 'a', v: 'cloud' }], key)
    expect(tie.merged[0].v).toBe('cloud')
    expect(tie.upload).toHaveLength(0)
  })

  it('re-sends a delete made here that never reached the cloud', () => {
    const r = mergeKeyed([], [{ id: 'gone' }], key, { tombstones: ['gone'] })
    expect(r.merged).toEqual([])
    expect(r.deleteRemote).toEqual(['gone'])
  })

  it('drops an item that was synced before and has since been deleted on another device', () => {
    const r = mergeKeyed([{ id: 'x' }], [], key, { synced: ['x'] })
    expect(r.merged).toEqual([])
    expect(r.upload).toEqual([])
  })

  it('compares keys as strings (numeric check-in weeks)', () => {
    const r = mergeKeyed([{ week: 2 }], [{ week: 2 }], x => x.week, { synced: ['2'] })
    expect(r.merged).toHaveLength(1)
  })
})

describe('mergeBlob', () => {
  it('local edit newer than the cloud wins, even when it emptied the value', () => {
    expect(mergeBlob([], 200, [{ id: 'r' }], 100, v => !v?.length)).toEqual({ value: [], upload: true })
  })
  it('cloud wins otherwise; local-only value is uploaded', () => {
    expect(mergeBlob([{ id: 'l' }], 0, [{ id: 'r' }], 100, v => !v?.length).value).toEqual([{ id: 'r' }])
    expect(mergeBlob([{ id: 'l' }], 0, [], 0, v => !v?.length)).toEqual({ value: [{ id: 'l' }], upload: true })
  })
})

describe('syncState', () => {
  let values
  beforeEach(() => {
    values = new Map()
    vi.stubGlobal('localStorage', {
      getItem: k => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, String(v)),
      removeItem: k => values.delete(k),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('tracks synced keys per user and device-level tombstones', () => {
    syncState.markSynced('u1', 'sessions', ['a', 'b'])
    syncState.markDeleted('sessions', 'a')
    expect(syncState.synced('u1', 'sessions')).toEqual(['b'])
    expect(syncState.tombstones('sessions')).toEqual(['a'])
    syncState.clearTombstone('sessions', 'a')
    expect(syncState.tombstones('sessions')).toEqual([])
    expect(syncState.synced('u2', 'sessions')).toEqual([])
  })
})
