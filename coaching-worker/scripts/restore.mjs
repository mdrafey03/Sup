#!/usr/bin/env node
/**
 * Restore the coaching database (and photos) from a weekly backup in COACH_BACKUPS.
 *
 *   1. Pull one backup to a folder:
 *        node scripts/restore.mjs pull 2027-01-03 ./restore-2027-01-03 [--local]
 *   2. Turn it into SQL for an EMPTY database (run the migrations on it first):
 *        node scripts/restore.mjs sql ./restore-2027-01-03 > restore.sql
 *        npx wrangler d1 execute coaching --file restore.sql [--local]
 *   3. Put the photos back:
 *        node scripts/restore.mjs photos ./restore-2027-01-03 > photos.json
 *        npx wrangler kv bulk put photos.json --binding COACH_PHOTOS [--local]
 *
 * Everything sensitive stays sealed throughout; the same SEAL_KEY must be set on the
 * restored server. Delete the folder and files afterwards.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [mode, a, b, flag] = process.argv.slice(2)
const where = [flag, b].includes('--local') ? '--local' : '--remote'
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function kv(...args) {
  return execFileSync(npx, ['wrangler', 'kv', ...args, '--binding', 'COACH_BACKUPS', where], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: process.platform === 'win32' })
}

function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL'
  if (typeof v === 'boolean') return v ? '1' : '0'
  return `'${String(v).replace(/'/g, "''")}'`
}

if (mode === 'pull') {
  const [day, dir] = [a, b]
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '') || !dir) throw new Error('usage: pull <YYYY-MM-DD> <folder> [--local]')
  mkdirSync(join(dir, 'db'), { recursive: true })
  mkdirSync(join(dir, 'photo'), { recursive: true })
  const manifest = JSON.parse(kv('key', 'get', `db/${day}/manifest`))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1))
  for (const [table, chunks] of Object.entries(manifest.tables))
    for (let n = 0; n < chunks; n++) writeFileSync(join(dir, 'db', `${table}.${n}.json`), kv('key', 'get', `db/${day}/${table}/${n}`))
  const photos = JSON.parse(kv('key', 'list', '--prefix', 'photo/'))
  for (const { name } of photos) writeFileSync(join(dir, 'photo', name.slice('photo/'.length)), kv('key', 'get', name))
  console.error(`Pulled backup ${day}: ${Object.keys(manifest.tables).length} tables, ${photos.length} photos.`)
} else if (mode === 'sql') {
  const dir = a
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  const out = ['PRAGMA defer_foreign_keys = true;']
  for (const [table, chunks] of Object.entries(manifest.tables)) {
    for (let n = 0; n < chunks; n++) {
      for (const row of JSON.parse(readFileSync(join(dir, 'db', `${table}.${n}.json`), 'utf8'))) {
        const cols = Object.keys(row)
        out.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlValue(row[c])).join(', ')});`)
      }
    }
  }
  process.stdout.write(out.join('\n') + '\n')
} else if (mode === 'photos') {
  const dir = a
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  const ids = []
  for (let n = 0; n < (manifest.tables.photos ?? 0); n++) ids.push(...JSON.parse(readFileSync(join(dir, 'db', `photos.${n}.json`), 'utf8')).map((r) => r.id))
  const bulk = []
  for (const id of ids) {
    try {
      bulk.push({ key: `photo:${id}`, value: readFileSync(join(dir, 'photo', id), 'utf8') })
    } catch {
      console.error(`Missing photo copy: ${id}`)
    }
  }
  process.stdout.write(JSON.stringify(bulk))
} else {
  console.error('usage: restore.mjs pull <day> <folder> [--local] | sql <folder> | photos <folder>')
  process.exit(1)
}
