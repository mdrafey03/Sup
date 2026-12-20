/**
 * The weekly backup: every table of the coaching database, plus photo bytes, copied into
 * a separate KV store (COACH_BACKUPS). Sensitive fields are already sealed in the
 * database, so the copies stay encrypted; without SEAL_KEY nobody can read them.
 *
 *   db/<YYYY-MM-DD>/manifest          { createdAt, tables: { name: chunkCount } }
 *   db/<YYYY-MM-DD>/<table>/<n>       JSON rows, at most CHUNK rows each
 *   photo/<id>                        sealed photo bytes (copied once)
 *
 * Copies older than 8 weeks are deleted; photo copies go as soon as the photo is erased,
 * so erased data never comes back from a backup.
 */

/** Restore order: parents before children (foreign keys). */
export const TABLES = [
  'users',
  'client_files',
  'invites',
  'audit_log',
  'stage_events',
  'consents',
  'intake',
  'notes',
  'payments',
  'plan_drafts',
  'plan_versions',
  'plan_templates',
  'daily_logs',
  'checkins',
  'checkin_reviews',
  'photos',
  'fitness_tests',
] as const

const CHUNK = 2000
const KEEP_MS = 56 * 24 * 60 * 60 * 1000

export interface BackupKv {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
  list(options: { prefix: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>
}

export interface BackupDb {
  rows(table: string): Promise<Record<string, unknown>[]>
}

async function allKeys(kv: BackupKv, prefix: string) {
  const names: string[] = []
  let cursor: string | undefined
  do {
    const page = await kv.list({ prefix, cursor })
    names.push(...page.keys.map((k) => k.name))
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return names
}

export async function runBackup(db: BackupDb, backups: BackupKv, photoKv: { get(key: string): Promise<string | null> }, now: number) {
  const day = new Date(now).toISOString().slice(0, 10)
  const manifest: { createdAt: string; tables: Record<string, number> } = { createdAt: new Date(now).toISOString(), tables: {} }
  let photoIds: string[] = []
  for (const table of TABLES) {
    const rows = await db.rows(table)
    if (table === 'photos') photoIds = rows.map((r) => String(r.id))
    const chunks = Math.max(1, Math.ceil(rows.length / CHUNK))
    for (let n = 0; n < chunks; n++) await backups.put(`db/${day}/${table}/${n}`, JSON.stringify(rows.slice(n * CHUNK, (n + 1) * CHUNK)))
    manifest.tables[table] = chunks
  }
  // The manifest goes last: a backup without one is incomplete and ignored.
  await backups.put(`db/${day}/manifest`, JSON.stringify(manifest))

  // Photos: copy new ones; drop copies of photos that no longer exist (erased).
  const live = new Set(photoIds)
  const copied = new Set((await allKeys(backups, 'photo/')).map((k) => k.slice('photo/'.length)))
  let added = 0
  for (const id of live) {
    if (copied.has(id)) continue
    const sealed = await photoKv.get(`photo:${id}`)
    if (!sealed) continue
    await backups.put(`photo/${id}`, sealed)
    added++
  }
  let removed = 0
  for (const id of copied) {
    if (live.has(id)) continue
    await backups.delete(`photo/${id}`)
    removed++
  }

  // Database copies older than 8 weeks.
  const cutoff = new Date(now - KEEP_MS).toISOString().slice(0, 10)
  let pruned = 0
  for (const key of await allKeys(backups, 'db/')) {
    const keyDay = key.slice(3, 13)
    if (keyDay >= cutoff) continue
    await backups.delete(key)
    pruned++
  }
  return { day, rows: manifest.tables, photosAdded: added, photosRemoved: removed, keysPruned: pruned }
}
