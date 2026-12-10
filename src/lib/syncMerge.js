// ════════════════════════════════════════════════════════════════════════════
//  Local ⇄ cloud merge. Replaces "cloud overwrites local", which silently
//  dropped anything saved while offline (or whose upload failed).
//
//  Per keyed collection we know, for this user on this device:
//    synced     — keys confirmed in the cloud at the last successful sync
//    tombstones — keys deleted here whose cloud delete may not have landed
//
//  Rules for each key:
//    both sides      → newer `_ts` wins (ties → cloud); upload if local wins
//    cloud only      → tombstoned here? delete it in the cloud : take it
//    local only      → was synced before? deleted elsewhere → drop : upload
// ════════════════════════════════════════════════════════════════════════════

const ts = (item) => Number(item?._ts) || 0

/**
 * @param {object[]} local
 * @param {object[]} remote
 * @param {(item) => string} keyOf
 * @param {{ synced?: string[], tombstones?: string[] }} state
 * @returns {{ merged: object[], upload: object[], deleteRemote: string[] }}
 */
export function mergeKeyed(local = [], remote = [], keyOf, { synced = [], tombstones = [] } = {}) {
  const syncedSet = new Set(synced.map(String))
  const tombSet = new Set(tombstones.map(String))
  const localMap = new Map(local.map(i => [String(keyOf(i)), i]))
  const remoteMap = new Map(remote.map(i => [String(keyOf(i)), i]))

  const merged = [], upload = [], deleteRemote = []

  for (const [k, r] of remoteMap) {
    const l = localMap.get(k)
    if (l) {
      if (ts(l) > ts(r)) { merged.push(l); upload.push(l) }
      else merged.push(r)
    } else if (tombSet.has(k)) {
      deleteRemote.push(k)
    } else {
      merged.push(r)
    }
  }
  for (const [k, l] of localMap) {
    if (remoteMap.has(k)) continue
    if (syncedSet.has(k)) continue          // deleted on another device
    merged.push(l); upload.push(l)          // never reached the cloud
  }
  return { merged, upload, deleteRemote }
}

/**
 * Whole-document values (goals, routines, custom exercises): newer edit wins,
 * even when that edit emptied it (e.g. deleted the last routine).
 * @param localTs  ms of the last local edit (0 = never edited on this device)
 * @param remoteTs ms the cloud copy was written (0 = no cloud copy)
 * @returns {{ value, upload: boolean }}
 */
export function mergeBlob(localValue, localTs, remoteValue, remoteTs, isEmpty = v => v == null) {
  if (localTs && localTs > (remoteTs || 0)) return { value: localValue, upload: true }
  if (!isEmpty(remoteValue)) return { value: remoteValue, upload: false }
  return { value: localValue, upload: !isEmpty(localValue) }
}

// ── Sync bookkeeping (localStorage) ──────────────────────────────────────────
//  synced[userId][collection]  keys confirmed in that user's cloud
//  tombstones[collection]      keys deleted on this device (any account), kept
//                              until the cloud delete is confirmed
//  blobTs[blob]                last local edit of a whole-document value
const SYNC_KEY = 'ft_sync'
export const COLLECTIONS = ['sessions', 'checkins', 'nutrition', 'measurements']

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(SYNC_KEY)) || {}
    return { synced: v.synced || {}, tombstones: v.tombstones || {}, blobTs: v.blobTs || {} }
  } catch { return { synced: {}, tombstones: {}, blobTs: {} } }
}
function write(v) { localStorage.setItem(SYNC_KEY, JSON.stringify(v)) }
const uniq = (a) => [...new Set(a.map(String))]

export const syncState = {
  synced(userId, collection) { return read().synced[userId]?.[collection] || [] },
  tombstones(collection) { return read().tombstones[collection] || [] },
  blobTs(blob) { return read().blobTs[blob] || 0 },

  setSynced(userId, collection, keys) {
    const v = read()
    v.synced[userId] = { ...(v.synced[userId] || {}), [collection]: uniq(keys) }
    write(v)
  },
  markSynced(userId, collection, keys) {
    syncState.setSynced(userId, collection, [...syncState.synced(userId, collection), ...keys])
  },
  markDeleted(collection, key) {
    const v = read(); const k = String(key)
    Object.keys(v.synced).forEach(uid => {
      if (v.synced[uid]?.[collection]) v.synced[uid][collection] = v.synced[uid][collection].filter(x => x !== k)
    })
    v.tombstones[collection] = uniq([...(v.tombstones[collection] || []), k])
    write(v)
  },
  clearTombstone(collection, key) {
    const v = read()
    v.tombstones[collection] = (v.tombstones[collection] || []).filter(x => x !== String(key))
    write(v)
  },
  touchBlob(blob) {
    const v = read(); v.blobTs[blob] = Date.now(); write(v)
  },
  clear() { localStorage.removeItem(SYNC_KEY) },
}
