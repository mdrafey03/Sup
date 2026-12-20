import { beforeEach, describe, expect, it } from 'vitest'
import { handle, type Config } from '../../coaching-worker/src/handler'
import { memoryCoachingStore, memoryPhotoBytes, type AuthService, type InviteCreated, type Sealer } from '../../coaching-worker/src/protocol'
import { aesSealer, newSealKey } from '../../coaching-worker/src/seal'
import { RETAIN_MS, runMaintenance } from '../../coaching-worker/src/privacy'
import { runBackup, type BackupKv } from '../../coaching-worker/src/backup'

/** Step 7: export, delete request, erase, retention, rate limit and backups. */

const APP = 'http://localhost:5200'
const DAY = 86_400_000
const people = {
  coach: { token: 'tok-coach', id: 'user_coach', emails: ['coach@example.com'] },
  coach2: { token: 'tok-coach2', id: 'user_coach2', emails: ['other.coach@example.com'] },
  aman: { token: 'tok-aman', id: 'user_aman', emails: ['aman@example.com'] },
  bina: { token: 'tok-bina', id: 'user_bina', emails: ['bina@example.com'] },
}
type Who = keyof typeof people
const auth: AuthService = {
  async verify(token) {
    const p = Object.values(people).find((x) => x.token === token)
    return p ? { userId: p.id } : null
  },
  async verifiedEmails(userId) {
    return Object.values(people).find((x) => x.id === userId)?.emails ?? []
  },
}

let store: ReturnType<typeof memoryCoachingStore>
let photos: ReturnType<typeof memoryPhotoBytes>
let sealer: Sealer
let clock: number
let config: Config

beforeEach(async () => {
  sealer = await aesSealer(newSealKey())
  photos = memoryPhotoBytes()
  store = memoryCoachingStore()
  clock = Date.UTC(2027, 0, 5)
  config = { allowedOrigins: [APP], ownerIds: [people.coach.id, people.coach2.id], ownerName: 'Coach Rafey', appUrl: APP, now: () => clock }
})

async function call(who: Who, method: string, path: string, body?: unknown, extra: Record<string, string> = {}, raw?: BodyInit) {
  const headers: Record<string, string> = { Authorization: `Bearer ${people[who].token}`, Origin: APP, ...extra }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await handle(new Request(`https://api.test${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), { store, auth, sealer, photos, config })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers }
}

const day = (offset = 0) => new Date(clock + offset * DAY).toISOString().slice(0, 10)
const CONSENT = { version: '2026-12-v1', lang: 'en', coaching: true, health: true, photos: true, adult: true }

async function client(who: Who, name: string, email: string) {
  const file = await call('coach', 'POST', '/v1/files', { name, email, phone: '98765 43210', source: 'Instagram', note: '' })
  const inv = await call('coach', 'POST', '/v1/invites', { fileId: file.body.id })
  await call(who, 'POST', '/v1/join', { code: (inv.body as InviteCreated).link.split('/#/join/')[1] })
  await call(who, 'POST', '/v1/me/consent', CONSENT)
  return file.body.id as string
}

/** Aman with a log, a check-in with a reply, a photo and a fitness test. */
async function amanWithData() {
  const id = await client('aman', 'Aman Verma', 'aman@example.com')
  await call('aman', 'PUT', `/v1/me/logs/${day()}`, { data: { weight: '70.2', note: 'knee ok' } })
  await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'All sessions' } })
  const [c] = (await call('coach', 'GET', `/v1/files/${id}/checkins`)).body
  await call('coach', 'POST', `/v1/files/${id}/checkins/${c.id}/review`, { text: 'Great week' })
  await call('aman', 'POST', '/v1/me/photos', undefined, { 'Content-Type': 'image/jpeg', 'X-Slot': 'front', 'X-Taken-On': day() }, new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]))
  await call('coach', 'POST', `/v1/files/${id}/tests`, { date: day(), results: [{ name: 'Push-ups', result: '20', unit: 'reps' }] })
  await call('coach', 'POST', `/v1/files/${id}/notes`, { text: 'Prefers mornings' })
  return id
}

describe('download my data', () => {
  it('gives the client everything held about them, photos included; nobody else', async () => {
    await amanWithData()
    const res = await call('aman', 'GET', '/v1/me/export')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toContain('attachment')
    expect(res.body.dailyLogs[0].data.weight).toBe('70.2')
    expect(res.body.checkins[0].review.text).toBe('Great week')
    expect(res.body.fitnessTests[0].results[0].name).toBe('Push-ups')
    expect(res.body.photos[0].image).toMatch(/^data:image\/jpeg;base64,/)
    expect(store.auditLog.some((a) => a.action === 'exported_data')).toBe(true)

    await client('bina', 'Bina', 'bina@example.com')
    const bina = await call('bina', 'GET', '/v1/me/export')
    expect(JSON.stringify(bina.body)).not.toContain('70.2')
    expect((await call('coach', 'GET', '/v1/me/export')).status).toBe(404)
  })
})

describe('asking to delete, and erasing', () => {
  it('the request reaches the coach as a flag', async () => {
    const id = await amanWithData()
    expect((await call('aman', 'POST', '/v1/me/delete-request')).status).toBe(200)
    expect((await call('aman', 'GET', '/v1/me')).body.deleteRequestedAt).toBe(clock)
    expect((await call('coach', 'GET', `/v1/files/${id}`)).body.deleteRequestedAt).toBe(clock)
    const row = (await call('coach', 'GET', '/v1/board')).body.rows[0]
    expect(row.flags[0]).toMatchObject({ key: 'erase' })
  })

  it('only their coach can erase, by typing the name; everything health-related goes', async () => {
    const id = await amanWithData()
    expect((await call('coach', 'POST', `/v1/files/${id}/erase`, { confirm: 'Aman' })).status).toBe(400)
    expect((await call('coach2', 'POST', `/v1/files/${id}/erase`, { confirm: 'Aman Verma' })).status).toBe(404)
    expect((await call('aman', 'POST', `/v1/files/${id}/erase`, { confirm: 'Aman Verma' })).status).toBe(404)

    const res = await call('coach', 'POST', `/v1/files/${id}/erase`, { confirm: ' aman verma ' })
    expect(res.status).toBe(200)
    expect(res.body.photos).toBe(1)
    expect(store.raw.logs.size + store.raw.checkins.length + store.raw.reviews.length + store.raw.notes.length + store.raw.intakes.size).toBe(0)
    expect(photos.raw.size).toBe(0)
    const file = (await call('coach', 'GET', `/v1/files/${id}`)).body
    expect(file).toMatchObject({ stage: 'ended', erasedAt: clock })
    expect((await call('coach', 'GET', `/v1/files/${id}/tests`)).body).toEqual([])
    expect((await call('aman', 'GET', '/v1/me/logs')).status).toBe(403)
    expect(store.auditLog.some((a) => a.action === 'erased_file' && a.subjectId === id)).toBe(true)
  })
})

describe('daily retention job', () => {
  it('erases 12 months after ending, old unused enquiries and stale invites; nothing else', async () => {
    const old = await amanWithData()
    const recent = await client('bina', 'Bina', 'bina@example.com')
    await store.updateFile(old, { stage: 'ended', endedAt: clock - RETAIN_MS - DAY })
    await store.updateFile(recent, { stage: 'ended', endedAt: clock - 30 * DAY })
    const lead = (await call('coach', 'POST', '/v1/files', { name: 'Old lead', email: '', phone: '', source: 'DM', note: '' })).body.id
    const freshLead = (await call('coach', 'POST', '/v1/files', { name: 'New lead', email: '', phone: '', source: 'DM', note: '' })).body.id
    await store.updateFile(lead, { stageSince: clock - RETAIN_MS - DAY })
    await call('coach', 'POST', '/v1/invites', { name: 'Never joined', email: 'nj@example.com' })

    // The board warns a week ahead.
    await store.updateFile(recent, { endedAt: clock - RETAIN_MS + 3 * DAY })
    expect((await call('coach', 'GET', '/v1/board')).body.upcomingErase.map((u: { name: string }) => u.name)).toEqual(['Aman Verma', 'Bina'])
    await store.updateFile(recent, { endedAt: clock - 30 * DAY })

    clock += 40 * DAY // the invite (7 days) has been expired for more than 30 days
    const result = await runMaintenance(store, photos, clock)
    expect(result.erased.sort()).toEqual([lead, old].sort())
    expect(result.invitesRemoved).toBe(1)
    expect((await store.getFile(recent))?.erasedAt).toBeNull()
    expect((await store.getFile(freshLead))?.erasedAt).toBeNull()
    expect((await runMaintenance(store, photos, clock)).erased).toEqual([])
  })
})

describe('rate limit', () => {
  it('turns away a login that sends too many requests', async () => {
    let used = 0
    const limiter = { limit: async () => ({ success: ++used <= 2 }) }
    const send = () => handle(new Request('https://api.test/v1/me', { headers: { Authorization: 'Bearer tok-coach', Origin: APP } }), { store, auth, sealer, photos, config, limiter })
    expect((await send()).status).toBe(200)
    expect((await send()).status).toBe(200)
    const third = await send()
    expect(third.status).toBe(429)
    expect(await third.json()).toEqual({ error: 'too_many' })
  })

  it('caps bad tokens per network address', async () => {
    const keys: string[] = []
    const limiter = { limit: async ({ key }: { key: string }) => (keys.push(key), { success: keys.length <= 1 }) }
    const send = () => handle(new Request('https://api.test/v1/me', { headers: { Authorization: 'Bearer forged', Origin: APP, 'CF-Connecting-IP': '203.0.113.9' } }), { store, auth, sealer, photos, config, limiter })
    expect((await send()).status).toBe(401)
    expect((await send()).status).toBe(429)
    expect(keys).toEqual(['ip:203.0.113.9', 'ip:203.0.113.9'])
  })
})

describe('weekly backup', () => {
  function memoryKv(): BackupKv & { data: Map<string, string> } {
    const data = new Map<string, string>()
    return {
      data,
      async get(k) {
        return data.get(k) ?? null
      },
      async put(k, v) {
        data.set(k, v)
      },
      async delete(k) {
        data.delete(k)
      },
      async list({ prefix }) {
        return { keys: [...data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }
      },
    }
  }

  it('copies every table and new photos, drops erased photos and copies older than 8 weeks', async () => {
    const tables: Record<string, Record<string, unknown>[]> = {
      users: [{ id: 'u1', name: 'Aman' }],
      photos: [{ id: 'p1', file_id: 'f1' }],
      daily_logs: Array.from({ length: 4500 }, (_, i) => ({ file_id: 'f1', date: `d${i}`, sealed: 'v1:xx' })),
    }
    const db = { rows: async (t: string) => tables[t] ?? [] }
    const backups = memoryKv()
    backups.data.set('db/2026-10-01/users/0', '[]') // more than 8 weeks old
    backups.data.set('photo/gone', 'v1:old') // a photo that was erased since
    const photoKv = { get: async (k: string) => (k === 'photo:p1' ? 'v1:sealedbytes' : null) }

    const r = await runBackup(db, backups, photoKv, clock)
    const manifest = JSON.parse(backups.data.get(`db/${r.day}/manifest`)!)
    expect(manifest.tables.daily_logs).toBe(3)
    expect(JSON.parse(backups.data.get(`db/${r.day}/daily_logs/2`)!)).toHaveLength(500)
    expect(Object.keys(manifest.tables)).toHaveLength(17)
    expect(backups.data.get('photo/p1')).toBe('v1:sealedbytes')
    expect(backups.data.has('photo/gone')).toBe(false)
    expect(backups.data.has('db/2026-10-01/users/0')).toBe(false)
    expect(r).toMatchObject({ photosAdded: 1, photosRemoved: 1, keysPruned: 1 })
  })
})
