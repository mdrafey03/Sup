import { beforeEach, describe, expect, it } from 'vitest'
import { handle, type Config } from '../../coaching-worker/src/handler'
import { memoryCoachingStore, memoryPhotoBytes, type AuthService, type ClientSummary, type InviteCreated, type MeResponse, type Sealer } from '../../coaching-worker/src/protocol'
import { aesSealer, newSealKey } from '../../coaching-worker/src/seal'

/**
 * Proves the coaching server's privacy rules. Each "token" stands for a Clerk login;
 * the real server checks Clerk's signature, these tests check what happens after.
 */

const APP = 'http://localhost:5200'
const people = {
  coach: { token: 'tok-coach', id: 'user_coach', emails: ['coach@example.com'] },
  coach2: { token: 'tok-coach2', id: 'user_coach2', emails: ['other.coach@example.com'] },
  aman: { token: 'tok-aman', id: 'user_aman', emails: ['aman@example.com'] },
  bina: { token: 'tok-bina', id: 'user_bina', emails: ['bina@example.com'] },
  stranger: { token: 'tok-stranger', id: 'user_stranger', emails: ['stranger@example.com'] },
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
let clock: number
let config: Config
let sealer: Sealer
let photos: ReturnType<typeof memoryPhotoBytes>

beforeEach(async () => {
  sealer = await aesSealer(newSealKey())
  photos = memoryPhotoBytes()
  store = memoryCoachingStore()
  clock = Date.UTC(2027, 0, 5)
  config = { allowedOrigins: [APP], ownerIds: [people.coach.id, people.coach2.id], ownerName: 'Coach Rafey', appUrl: APP, now: () => clock }
})

async function call(who: Who | null, method: string, path: string, body?: unknown, origin: string | null = APP) {
  const headers: Record<string, string> = {}
  if (who) headers.Authorization = `Bearer ${people[who].token}`
  if (origin) headers.Origin = origin
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await handle(new Request(`https://api.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { store, auth, sealer, photos, config })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

const codeOf = (link: string) => link.split('/#/join/')[1]

async function invite(coach: Who, name: string, email: string) {
  const res = await call(coach, 'POST', '/v1/invites', { name, email })
  expect(res.status).toBe(201)
  return res.body as InviteCreated
}

async function join(who: Who, link: string) {
  return call(who, 'POST', '/v1/join', { code: codeOf(link) })
}

/** Coach invites Aman and Bina; both join. */
async function twoClients() {
  await join('aman', (await invite('coach', 'Aman', 'aman@example.com')).link)
  await join('bina', (await invite('coach', 'Bina', 'Bina@Example.com')).link)
}

describe('who am I', () => {
  it('creates the owner as coach on first visit', async () => {
    const me = (await call('coach', 'GET', '/v1/me')).body as MeResponse
    expect(me).toMatchObject({ role: 'coach', name: 'Coach Rafey', email: 'coach@example.com' })
  })

  it('gives a signed-in stranger no role and no data', async () => {
    expect((await call('stranger', 'GET', '/v1/me')).body).toEqual({ role: null, name: null, email: null, coach: null })
    expect((await call('stranger', 'GET', '/v1/clients')).status).toBe(403)
  })

  it('refuses signed-out and forged logins, and other websites', async () => {
    expect((await call(null, 'GET', '/v1/me')).status).toBe(401)
    const forged = await handle(new Request('https://api.test/v1/me', { headers: { Authorization: 'Bearer forged', Origin: APP } }), { store, auth, sealer, photos, config })
    expect(forged.status).toBe(401)
    expect((await call('coach', 'GET', '/v1/me', undefined, 'https://evil.example')).status).toBe(403)
  })
})

describe('invites', () => {
  it('lets an invited client join, linked to their coach', async () => {
    const created = await invite('coach', 'Aman', 'Aman@Example.com')
    expect(created.link).toMatch(new RegExp(`^${APP}/#/join/[\\w-]{20,}$`))
    const joined = await join('aman', created.link)
    expect(joined.status).toBe(200)
    expect(joined.body).toMatchObject({ role: 'client', name: 'Aman', coach: { name: 'Coach Rafey' }, consent: null, intakeDone: false })
    expect(((await call('coach', 'GET', '/v1/clients')).body as ClientSummary[]).map((c) => c.name)).toEqual(['Aman'])
  })

  it('stores only a hash of the code', async () => {
    const created = await invite('coach', 'Aman', 'aman@example.com')
    const [row] = await store.listInvites(people.coach.id)
    expect(row.tokenHash).not.toContain(codeOf(created.link))
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('works once only', async () => {
    const { link } = await invite('coach', 'Aman', 'aman@example.com')
    expect((await join('aman', link)).status).toBe(200)
    // Even someone else with the same email can't reuse it.
    people.stranger.emails = ['aman@example.com']
    expect((await join('stranger', link)).status).toBe(410)
    people.stranger.emails = ['stranger@example.com']
  })

  it('refuses a different email, a guessed code, an expired or a revoked link', async () => {
    const forAman = await invite('coach', 'Aman', 'aman@example.com')
    expect((await join('stranger', forAman.link)).status).toBe(403)
    expect((await call('aman', 'POST', '/v1/join', { code: 'guess-guess-guess-guess' })).status).toBe(410)

    const expiring = await invite('coach', 'Bina', 'bina@example.com')
    clock += 8 * 24 * 60 * 60 * 1000
    expect((await join('bina', expiring.link)).status).toBe(410)

    const revoked = await invite('coach', 'Bina', 'bina@example.com')
    expect((await call('coach', 'DELETE', `/v1/invites/${revoked.id}`)).status).toBe(204)
    expect((await join('bina', revoked.link)).status).toBe(410)
  })

  it('lists only open invites, and only the coach’s own', async () => {
    await invite('coach', 'Aman', 'aman@example.com')
    const used = await invite('coach', 'Bina', 'bina@example.com')
    await join('bina', used.link)
    await invite('coach2', 'Zed', 'zed@example.com')
    expect(((await call('coach', 'GET', '/v1/invites')).body as { name: string }[]).map((i) => i.name)).toEqual(['Aman'])
  })

  it('stops another coach revoking your invite', async () => {
    const mine = await invite('coach', 'Aman', 'aman@example.com')
    expect((await call('coach2', 'DELETE', `/v1/invites/${mine.id}`)).status).toBe(404)
    expect((await join('aman', mine.link)).status).toBe(200)
  })
})

describe('clients never see each other', () => {
  it('a client sees their own profile only', async () => {
    await twoClients()
    expect((await call('aman', 'GET', `/v1/clients/${people.aman.id}`)).body).toMatchObject({ name: 'Aman' })
    expect((await call('aman', 'GET', `/v1/clients/${people.bina.id}`)).status).toBe(404)
    expect((await call('bina', 'GET', `/v1/clients/${people.aman.id}`)).status).toBe(404)
  })

  it('a client gets "not found" for every coach action', async () => {
    await twoClients()
    expect((await call('aman', 'GET', '/v1/clients')).status).toBe(404)
    expect((await call('aman', 'GET', '/v1/invites')).status).toBe(404)
    expect((await call('aman', 'POST', '/v1/invites', { name: 'X', email: 'x@example.com' })).status).toBe(404)
  })

  it('a client can’t learn whether another client exists', async () => {
    await twoClients()
    const real = await call('aman', 'GET', `/v1/clients/${people.bina.id}`)
    const fake = await call('aman', 'GET', '/v1/clients/user_nobody')
    expect([real.status, real.body]).toEqual([fake.status, fake.body])
  })

  it('a client can’t join a second time or switch coach', async () => {
    await twoClients()
    const other = await invite('coach2', 'Aman', 'aman@example.com')
    expect((await join('aman', other.link)).status).toBe(409)
    expect((await call('coach2', 'GET', '/v1/clients')).body).toEqual([])
  })
})

describe('coaches see only their own clients', () => {
  it('another coach can’t list or open your clients', async () => {
    await twoClients()
    expect((await call('coach2', 'GET', '/v1/clients')).body).toEqual([])
    expect((await call('coach2', 'GET', `/v1/clients/${people.aman.id}`)).status).toBe(404)
  })

  it('the coach opens their client, and it’s written to the audit log', async () => {
    await twoClients()
    expect((await call('coach', 'GET', `/v1/clients/${people.bina.id}`)).body).toMatchObject({ name: 'Bina', email: 'bina@example.com' })
    expect(store.auditLog.filter((a) => a.action === 'viewed_client')).toEqual([
      expect.objectContaining({ actorId: people.coach.id, subjectId: people.bina.id }),
    ])
  })
})

describe('request hygiene', () => {
  it('rejects oversized and malformed bodies', async () => {
    expect((await call('coach', 'POST', '/v1/invites', { name: 'x'.repeat(5000), email: 'a@b.co' })).status).toBe(413)
    expect((await call('coach', 'POST', '/v1/invites', { name: 'Aman', email: 'not-an-email' })).status).toBe(400)
  })

  it('answers the browser’s pre-flight for our site only', async () => {
    const ok = await handle(new Request('https://api.test/v1/me', { method: 'OPTIONS', headers: { Origin: APP } }), { store, auth, sealer, photos, config })
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(APP)
  })
})

/* ---------- Step 3: client files, consent, intake, notes, payments ---------- */

const CONSENT = { version: '2026-12-v1', lang: 'en', coaching: true, health: true, photos: false, adult: true }
const INTAKE = { about: { age: 28 }, food: { diet: 'veg' }, screen: { s1: false, s2: false, s3: false, s4: false, s5: false, s6: false, s7: false } }

/** Coach adds an enquiry, invites from the file, the client joins. Returns the file id. */
async function fileWithClient(who: Who, name: string, email: string) {
  const file = await call('coach', 'POST', '/v1/files', { name, email, phone: '98765 43210', source: 'Instagram', note: 'DM about fat loss' })
  expect(file.status).toBe(201)
  const inv = await call('coach', 'POST', '/v1/invites', { fileId: file.body.id })
  expect(inv.status).toBe(201)
  expect((await join(who, (inv.body as InviteCreated).link)).status).toBe(200)
  return file.body.id as string
}

describe('pipeline', () => {
  it('starts a file at Enquiry and records each move', async () => {
    const created = await call('coach', 'POST', '/v1/files', { name: 'Aman', phone: '98765 43210', source: 'Instagram' })
    expect(created.body).toMatchObject({ name: 'Aman', stage: 'enquiry', hasAccount: false })
    const id = created.body.id
    clock += 1000
    await call('coach', 'POST', `/v1/files/${id}/stage`, { stage: 'counseling', note: 'Call booked Mon 7pm' })
    clock += 1000
    await call('coach', 'POST', `/v1/files/${id}/stage`, { stage: 'payment' })
    const detail = (await call('coach', 'GET', `/v1/files/${id}`)).body
    expect(detail.stage).toBe('payment')
    expect(detail.history.map((h: { to: string }) => h.to)).toEqual(['enquiry', 'counseling', 'payment'])
    expect(detail.history[1].note).toBe('Call booked Mon 7pm')
    expect((await call('coach', 'POST', `/v1/files/${id}/stage`, { stage: 'vip' })).status).toBe(400)
  })

  it('links the joining account to the file the invite came from', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    expect((await call('coach', 'GET', `/v1/files/${id}`)).body).toMatchObject({ hasAccount: true, consentGiven: false })
    // Inviting a file that already has an account is refused.
    expect((await call('coach', 'POST', '/v1/invites', { fileId: id })).status).toBe(409)
  })

  it('an invite without a file creates one at Counseling', async () => {
    await invite('coach', 'Bina', 'bina@example.com')
    const files = (await call('coach', 'GET', '/v1/files')).body as { name: string; stage: string }[]
    expect(files).toEqual([expect.objectContaining({ name: 'Bina', stage: 'counseling' })])
  })
})

describe('consent comes first', () => {
  it('blocks intake for the client and the coach until consent is on record', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'PUT', '/v1/me/intake', { data: INTAKE })).status).toBe(403)
    expect((await call('aman', 'GET', '/v1/me/intake')).status).toBe(403)
    expect((await call('coach', 'GET', `/v1/files/${id}/intake`)).status).toBe(403)
  })

  it('needs every required tick and the current wording', async () => {
    await fileWithClient('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'POST', '/v1/me/consent', { ...CONSENT, health: false })).status).toBe(400)
    expect((await call('aman', 'POST', '/v1/me/consent', { ...CONSENT, adult: false })).status).toBe(400)
    expect((await call('aman', 'POST', '/v1/me/consent', { ...CONSENT, version: 'old' })).status).toBe(409)
    expect((await call('aman', 'POST', '/v1/me/consent', CONSENT)).status).toBe(200)
    expect((await call('aman', 'GET', '/v1/me')).body).toMatchObject({ consent: { version: '2026-12-v1', photos: false }, intakeDone: false })
  })

  it('withdrawing stops health data and pauses the file', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    expect((await call('aman', 'PUT', '/v1/me/intake', { data: INTAKE })).status).toBe(200)
    expect((await call('aman', 'POST', '/v1/me/consent/withdraw')).status).toBe(200)
    expect((await call('aman', 'PUT', '/v1/me/intake', { data: INTAKE })).status).toBe(403)
    expect((await call('coach', 'GET', `/v1/files/${id}/intake`)).status).toBe(403)
    expect((await call('coach', 'GET', `/v1/files/${id}`)).body).toMatchObject({ stage: 'paused', consentGiven: false })
  })
})

describe('intake', () => {
  it('the client fills it, the coach reads it, and a "yes" flags the doctor check', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    await call('aman', 'PUT', '/v1/me/intake', { data: { ...INTAKE, screen: { ...INTAKE.screen, s2: true } } })
    const read = await call('coach', 'GET', `/v1/files/${id}/intake`)
    expect(read.body.data.food.diet).toBe('veg')
    expect((await call('coach', 'GET', `/v1/files/${id}`)).body).toMatchObject({ doctorFlag: true, intakeDone: true })
    expect(store.auditLog.some((a) => a.action === 'viewed_intake' && a.subjectId === id)).toBe(true)
  })

  it('is stored sealed: the database copy alone is unreadable', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    await call('aman', 'PUT', '/v1/me/intake', { data: { ...INTAKE, medical: { conditions: 'asthma' } } })
    const raw = store.raw.intakes.get(id)!.sealed
    expect(raw).toMatch(/^v1:/)
    expect(raw).not.toContain('asthma')
    // A server with a different key can't open it either.
    const other = await aesSealer(newSealKey())
    await expect(other.open(raw)).rejects.toThrow()
  })

  it('rejects an oversized intake', async () => {
    await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    expect((await call('aman', 'PUT', '/v1/me/intake', { data: { notes: 'x'.repeat(20000) } })).status).toBe(413)
  })
})

describe('notes and payments are the coach’s only', () => {
  it('stores notes sealed and lists them newest first', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('coach', 'POST', `/v1/files/${id}/notes`, { text: 'Works night shifts; train mornings' })
    clock += 1000
    await call('coach', 'POST', `/v1/files/${id}/notes`, { text: 'Knee niggle, no jumps' })
    const notes = (await call('coach', 'GET', `/v1/files/${id}/notes`)).body as { text: string }[]
    expect(notes.map((n) => n.text)).toEqual(['Knee niggle, no jumps', 'Works night shifts; train mornings'])
    expect(store.raw.notes.every((n) => !n.sealed.includes('Knee'))).toBe(true)
  })

  it('records payments and keeps "paid until" at the latest period end', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    const pay = { amount: 10000, paidOn: '2027-01-01', method: 'upi', reference: 'UPI123', periodStart: '2027-01-01', periodEnd: '2027-01-31' }
    expect((await call('coach', 'POST', `/v1/files/${id}/payments`, pay)).status).toBe(201)
    await call('coach', 'POST', `/v1/files/${id}/payments`, { ...pay, periodStart: '2027-02-01', periodEnd: '2027-02-28' })
    expect((await call('coach', 'GET', `/v1/files/${id}`)).body.paidUntil).toBe('2027-02-28')
    expect((await call('aman', 'GET', '/v1/me')).body.activeUntil).toBe('2027-02-28')
    expect((await call('coach', 'POST', `/v1/files/${id}/payments`, { ...pay, amount: -5 })).status).toBe(400)
    expect((await call('coach', 'POST', `/v1/files/${id}/payments`, { ...pay, periodEnd: '2026-12-01' })).status).toBe(400)
  })

  it('a client can’t reach their own notes, payments, stages or file', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    for (const path of [`/v1/files/${id}`, `/v1/files/${id}/notes`, `/v1/files/${id}/payments`, `/v1/files/${id}/intake`, '/v1/files']) {
      expect((await call('aman', 'GET', path)).status, path).toBe(404)
    }
    expect((await call('aman', 'POST', `/v1/files/${id}/stage`, { stage: 'active' })).status).toBe(404)
  })
})

describe('files never cross between clients or coaches', () => {
  it('another client and another coach get "not found" for everything', async () => {
    const amanFile = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await fileWithClient('bina', 'Bina', 'bina@example.com')
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    await call('aman', 'PUT', '/v1/me/intake', { data: INTAKE })
    // Bina's own intake routes only ever reach Bina's file.
    await call('bina', 'POST', '/v1/me/consent', CONSENT)
    expect((await call('bina', 'GET', '/v1/me/intake')).body.data).toBeNull()
    for (const path of [`/v1/files/${amanFile}`, `/v1/files/${amanFile}/intake`, `/v1/files/${amanFile}/notes`, `/v1/files/${amanFile}/payments`]) {
      expect((await call('bina', 'GET', path)).status, `bina ${path}`).toBe(404)
      expect((await call('coach2', 'GET', path)).status, `coach2 ${path}`).toBe(404)
    }
    expect((await call('coach2', 'GET', '/v1/files')).body).toEqual([])
    expect((await call('coach2', 'POST', `/v1/files/${amanFile}/stage`, { stage: 'ended' })).status).toBe(404)
  })

  it('a stranger with no file has no /v1/me routes', async () => {
    expect((await call('stranger', 'POST', '/v1/me/consent', CONSENT)).status).toBe(403)
  })
})

/* ---------- Step 4: plans ---------- */

const TRAINING = { startDate: '2027-01-04', weeks: '8', progression: 'Add 2.5 kg at the top of the range', note: 'Form first', days: { mon: { name: 'Push', rest: false, warmup: '', exercises: [{ id: 'e1', name: 'Bench press', sets: '3', reps: '8-10', rest: '90 s', effort: '2 RIR', note: '', video: '' }], cardio: '' } } }
const NUTRITION = { targets: { kcal: '2100', protein: '150', carbs: '220', fat: '60', fiber: '30', water: '3', steps: '10000' }, basis: 'From intake', meals: [], supplements: [], guidelines: '', note: '' }

async function clientWithConsent(who: Who, name: string, email: string) {
  const id = await fileWithClient(who, name, email)
  await call(who, 'POST', '/v1/me/consent', CONSENT)
  return id
}

describe('plans: draft, publish, versions', () => {
  it('the client sees nothing until the coach publishes, then the published version', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('coach', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: TRAINING })
    expect((await call('aman', 'GET', '/v1/me/plans')).body).toEqual({ training: null, nutrition: null, history: [] })
    const pub = await call('coach', 'POST', `/v1/files/${id}/plans/training/publish`, { note: 'First plan' })
    expect(pub.status).toBe(201)
    const mine = (await call('aman', 'GET', '/v1/me/plans')).body
    expect(mine.training).toMatchObject({ version: 1, note: 'First plan', data: { days: { mon: { name: 'Push' } } } })
  })

  it('keeps old versions unchanged and tells the client what changed', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('coach', 'PUT', `/v1/files/${id}/plans/nutrition/draft`, { data: NUTRITION })
    await call('coach', 'POST', `/v1/files/${id}/plans/nutrition/publish`, { note: 'Start' })
    clock += 1000
    // The coach edits the draft: the client still sees version 1 until it is published.
    await call('coach', 'PUT', `/v1/files/${id}/plans/nutrition/draft`, { data: { ...NUTRITION, targets: { ...NUTRITION.targets, carbs: '250' } } })
    expect((await call('aman', 'GET', '/v1/me/plans')).body.nutrition.data.targets.carbs).toBe('220')
    await call('coach', 'POST', `/v1/files/${id}/plans/nutrition/publish`, { note: 'More carbs on training days' })
    const mine = (await call('aman', 'GET', '/v1/me/plans')).body
    expect(mine.nutrition).toMatchObject({ version: 2, data: { targets: { carbs: '250' } } })
    expect(mine.history.map((h: { note: string }) => h.note)).toEqual(['More carbs on training days', 'Start'])
    const versions = (await call('coach', 'GET', `/v1/files/${id}/plans/nutrition/versions`)).body
    expect(versions.map((v: { version: number; data: { targets: { carbs: string } } }) => [v.version, v.data.targets.carbs])).toEqual([
      [2, '250'],
      [1, '220'],
    ])
  })

  it('publishing needs a draft, and a new draft starts from the latest version', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    expect((await call('coach', 'POST', `/v1/files/${id}/plans/training/publish`, { note: '' })).status).toBe(409)
    await call('coach', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: TRAINING })
    await call('coach', 'POST', `/v1/files/${id}/plans/training/publish`, { note: 'v1' })
    expect((await call('coach', 'GET', `/v1/files/${id}/plans/training/draft`)).body).toMatchObject({ data: { note: 'Form first' } })
    expect((await call('coach', 'GET', `/v1/files/${id}/plans/cardio/draft`)).status).toBe(404)
  })
})

describe('plans stay private', () => {
  it('a client can’t read drafts, versions, templates or change a plan', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('coach', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: TRAINING })
    for (const [m, p] of [
      ['GET', `/v1/files/${id}/plans/training/draft`],
      ['GET', `/v1/files/${id}/plans/training/versions`],
      ['GET', '/v1/templates?kind=training'],
    ] as const) {
      expect((await call('aman', m, p)).status, p).toBe(404)
    }
    expect((await call('aman', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: TRAINING })).status).toBe(404)
    expect((await call('aman', 'POST', `/v1/files/${id}/plans/training/publish`, { note: 'hacked' })).status).toBe(404)
  })

  it('another client sees only their own plan; another coach sees nothing', async () => {
    const amanFile = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await clientWithConsent('bina', 'Bina', 'bina@example.com')
    await call('coach', 'PUT', `/v1/files/${amanFile}/plans/training/draft`, { data: TRAINING })
    await call('coach', 'POST', `/v1/files/${amanFile}/plans/training/publish`, { note: 'Aman v1' })
    expect((await call('bina', 'GET', '/v1/me/plans')).body.training).toBeNull()
    expect((await call('coach2', 'GET', `/v1/files/${amanFile}/plans/training/draft`)).status).toBe(404)
    expect((await call('coach2', 'GET', `/v1/files/${amanFile}/plans/training/versions`)).status).toBe(404)
  })

  it('no plans without consent, and none after it is withdrawn', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'GET', '/v1/me/plans')).status).toBe(403)
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    await call('coach', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: TRAINING })
    await call('coach', 'POST', `/v1/files/${id}/plans/training/publish`, { note: 'v1' })
    expect((await call('aman', 'GET', '/v1/me/plans')).status).toBe(200)
    await call('aman', 'POST', '/v1/me/consent/withdraw')
    expect((await call('aman', 'GET', '/v1/me/plans')).status).toBe(403)
  })

  it('templates belong to their coach only', async () => {
    const created = await call('coach', 'POST', '/v1/templates', { kind: 'training', name: 'Fat loss, 4 days', data: TRAINING })
    expect(created.status).toBe(201)
    expect((await call('coach', 'GET', '/v1/templates?kind=training')).body.map((t: { name: string }) => t.name)).toEqual(['Fat loss, 4 days'])
    expect((await call('coach2', 'GET', '/v1/templates?kind=training')).body).toEqual([])
    expect((await call('coach2', 'DELETE', `/v1/templates/${created.body.id}`)).status).toBe(404)
    expect((await call('coach', 'DELETE', `/v1/templates/${created.body.id}`)).status).toBe(204)
  })

  it('rejects an oversized plan', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    expect((await call('coach', 'PUT', `/v1/files/${id}/plans/training/draft`, { data: { note: 'x'.repeat(70000) } })).status).toBe(413)
  })
})

/* ---------- Step 5: logs, check-ins, photos, tests ---------- */

const day = (offset = 0) => new Date(clock + offset * 86_400_000).toISOString().slice(0, 10)
const LOG = { weight: '70.2', sleep: '7', ratings: { energy: 7 }, training: { done: true, minutes: '60', intensity: 7 }, water: '2.5', steps: '9000' }

async function rawCall(who: Who, method: string, path: string, body: BodyInit, extra: Record<string, string>) {
  const res = await handle(
    new Request(`https://api.test${path}`, { method, headers: { Authorization: `Bearer ${people[who].token}`, Origin: APP, ...extra }, body }),
    { store, auth, sealer, photos, config },
  )
  return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()), type: res.headers.get('Content-Type') }
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8])
const uploadPhoto = (who: Who, slot = 'front') => rawCall(who, 'POST', '/v1/me/photos', JPEG, { 'Content-Type': 'image/jpeg', 'X-Slot': slot, 'X-Taken-On': day() })

describe('daily logs', () => {
  it('the client logs today, the coach reads it, and it is stored sealed', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'PUT', `/v1/me/logs/${day()}`, { data: LOG })).status).toBe(200)
    const mine = (await call('aman', 'GET', `/v1/me/logs?from=${day(-6)}&to=${day()}`)).body
    expect(mine).toEqual([expect.objectContaining({ date: day(), data: LOG })])
    const seen = (await call('coach', 'GET', `/v1/files/${id}/logs?from=${day(-6)}&to=${day()}`)).body
    expect(seen[0].data.weight).toBe('70.2')
    expect([...store.raw.logs.values()][0].sealed).not.toContain('70.2')
    expect(store.auditLog.some((a) => a.action === 'viewed_logs' && a.subjectId === id)).toBe(true)
  })

  it('yesterday can be fixed, older days are locked', async () => {
    await clientWithConsent('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'PUT', `/v1/me/logs/${day(-1)}`, { data: LOG })).status).toBe(200)
    expect((await call('aman', 'PUT', `/v1/me/logs/${day(-5)}`, { data: LOG })).status).toBe(403)
    expect((await call('aman', 'PUT', `/v1/me/logs/${day(+5)}`, { data: LOG })).status).toBe(403)
  })

  it('no logs without consent, and nobody else can read them', async () => {
    const amanFile = await fileWithClient('aman', 'Aman', 'aman@example.com')
    expect((await call('aman', 'PUT', `/v1/me/logs/${day()}`, { data: LOG })).status).toBe(403)
    await call('aman', 'POST', '/v1/me/consent', CONSENT)
    await call('aman', 'PUT', `/v1/me/logs/${day()}`, { data: LOG })
    await clientWithConsent('bina', 'Bina', 'bina@example.com')
    expect((await call('bina', 'GET', `/v1/me/logs?from=${day(-6)}&to=${day()}`)).body).toEqual([])
    expect((await call('bina', 'GET', `/v1/files/${amanFile}/logs`)).status).toBe(404)
    expect((await call('coach2', 'GET', `/v1/files/${amanFile}/logs`)).status).toBe(404)
  })
})

describe('check-ins', () => {
  it('weekly and monthly check-ins are kept apart, and a resubmit updates the same one', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'Hit protein', rating: 7 } })
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'Hit protein daily', rating: 8 } })
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'monthly', periodStart: day(-27), data: { win: 'Down 2 kg', summary: { weightChange: -2 } } })
    const list = (await call('coach', 'GET', `/v1/files/${id}/checkins`)).body as { kind: string; data: { win: string } }[]
    expect(list.map((c) => `${c.kind}:${c.data.win}`).sort()).toEqual(['monthly:Down 2 kg', 'weekly:Hit protein daily'])
    expect(store.raw.checkins.every((c) => !c.sealed.includes('protein'))).toBe(true)
  })

  it('another client or coach can’t see them', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'x' } })
    await clientWithConsent('bina', 'Bina', 'bina@example.com')
    expect((await call('bina', 'GET', '/v1/me/checkins')).body).toEqual([])
    expect((await call('coach2', 'GET', `/v1/files/${id}/checkins`)).status).toBe(404)
  })
})

describe('progress photos', () => {
  it('need photo consent to upload', async () => {
    await clientWithConsent('aman', 'Aman', 'aman@example.com') // photos: false
    expect((await uploadPhoto('aman')).status).toBe(403)
  })

  it('are stored sealed and shown only to the client and their coach', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', { ...CONSENT, photos: true })
    const up = await uploadPhoto('aman', 'side')
    expect(up.status).toBe(201)
    const photoId = JSON.parse(new TextDecoder().decode(up.bytes)).id
    expect([...photos.raw.values()][0]).toMatch(/^v1:/)
    const own = await rawCall('aman', 'GET', `/v1/photos/${photoId}`, null as unknown as BodyInit, {})
    expect([own.status, own.type, [...own.bytes]]).toEqual([200, 'image/jpeg', [...JPEG]])
    expect((await rawCall('coach', 'GET', `/v1/photos/${photoId}`, null as unknown as BodyInit, {})).status).toBe(200)
    expect(store.auditLog.some((a) => a.action === 'viewed_photo' && a.subjectId === id)).toBe(true)
    await clientWithConsent('bina', 'Bina', 'bina@example.com')
    expect((await rawCall('bina', 'GET', `/v1/photos/${photoId}`, null as unknown as BodyInit, {})).status).toBe(404)
    expect((await rawCall('coach2', 'GET', `/v1/photos/${photoId}`, null as unknown as BodyInit, {})).status).toBe(404)
  })

  it('stop showing once consent is withdrawn, and reject non-images', async () => {
    await fileWithClient('aman', 'Aman', 'aman@example.com')
    await call('aman', 'POST', '/v1/me/consent', { ...CONSENT, photos: true })
    const up = await uploadPhoto('aman')
    const photoId = JSON.parse(new TextDecoder().decode(up.bytes)).id
    expect((await rawCall('aman', 'POST', '/v1/me/photos', 'hello', { 'Content-Type': 'text/plain', 'X-Slot': 'front' })).status).toBe(400)
    await call('aman', 'POST', '/v1/me/consent/withdraw')
    expect((await rawCall('coach', 'GET', `/v1/photos/${photoId}`, null as unknown as BodyInit, {})).status).toBe(403)
  })
})

describe('fitness tests and schedule', () => {
  it('the coach records tests; the client sees them; others can’t', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    const t = await call('coach', 'POST', `/v1/files/${id}/tests`, { date: day(), results: [{ name: 'Push-ups max', result: '25', unit: 'reps' }, { name: '', result: 'x' }] })
    expect(t.status).toBe(201)
    expect(t.body.results).toEqual([{ name: 'Push-ups max', result: '25', unit: 'reps' }])
    expect((await call('aman', 'GET', '/v1/me/tests')).body[0].results[0].name).toBe('Push-ups max')
    expect((await call('aman', 'POST', `/v1/files/${id}/tests`, { date: day(), results: [{ name: 'X', result: '1' }] })).status).toBe(404)
    expect((await call('coach2', 'GET', `/v1/files/${id}/tests`)).status).toBe(404)
  })

  it('the coach sets the check-in day and monthly start; the client sees it', async () => {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    expect((await call('coach', 'POST', `/v1/files/${id}/schedule`, { checkinDay: 1, monthlyAnchor: '2027-01-04' })).status).toBe(200)
    expect((await call('aman', 'GET', '/v1/me')).body.schedule).toEqual({ checkinDay: 1, monthlyAnchor: '2027-01-04', photos: false })
    expect((await call('coach', 'POST', `/v1/files/${id}/schedule`, { checkinDay: 9 })).status).toBe(400)
  })
})

describe('step 6: client board', () => {
  const activate = (id: string) => call('coach', 'POST', `/v1/files/${id}/stage`, { stage: 'active', note: '' })

  it('shows each active client with a colour, quiet ones first; only to their coach', async () => {
    const aman = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    const bina = await clientWithConsent('bina', 'Bina', 'bina@example.com')
    await activate(aman)
    await activate(bina)
    await call('aman', 'PUT', `/v1/me/logs/${day()}`, { data: { ...LOG, note: 'Knee a bit sore' } })
    const res = await call('coach', 'GET', `/v1/board?today=${day()}`)
    expect(res.status).toBe(200)
    const rows = res.body.rows as { name: string; status: string; flags: { key: string }[] }[]
    expect(rows.map((r) => `${r.name}:${r.status}`)).toEqual(['Bina:red', 'Aman:green'])
    expect(rows[1].flags.map((f) => f.key)).toContain('note')
    expect(store.auditLog.some((a) => a.action === 'viewed_board')).toBe(true)
    expect((await call('coach2', 'GET', '/v1/board')).body.rows).toEqual([])
    expect((await call('aman', 'GET', '/v1/board')).status).toBe(404)
    expect((await call('stranger', 'GET', '/v1/board')).status).toBe(403)
  })

  it('shows no health data for a client without consent', async () => {
    const id = await fileWithClient('aman', 'Aman', 'aman@example.com')
    await activate(id)
    const row = (await call('coach', 'GET', '/v1/board')).body.rows[0]
    expect(row).toMatchObject({ name: 'Aman', status: 'grey', lastLog: null, checkin: null })
  })
})

describe('step 6: check-in reviews', () => {
  async function sent() {
    const id = await clientWithConsent('aman', 'Aman', 'aman@example.com')
    await call('coach', 'POST', `/v1/files/${id}/stage`, { stage: 'active', note: '' })
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'All sessions', questions: 'Can I swap rice for roti?' } })
    const queue = (await call('coach', 'GET', '/v1/reviews')).body
    return { id, queue, checkinId: queue[0]?.checkinId as string }
  }

  it('a sent check-in waits in the queue; the reply reaches the client and clears it', async () => {
    const { id, queue, checkinId } = await sent()
    expect(queue).toEqual([expect.objectContaining({ fileId: id, name: 'Aman', kind: 'weekly', hasQuestions: true })])
    const board = (await call('coach', 'GET', '/v1/board')).body.rows[0]
    expect(board.checkin).toBe('review')
    expect(board.flags.map((f: { key: string }) => f.key)).toContain('questions')

    const reply = await call('coach', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: 'Great week. Yes, 2 rotis instead of the rice.' })
    expect(reply.status).toBe(201)
    expect((await call('coach', 'GET', '/v1/reviews')).body).toEqual([])
    const mine = (await call('aman', 'GET', '/v1/me/checkins')).body
    expect(mine[0].review.text).toBe('Great week. Yes, 2 rotis instead of the rice.')
    expect(store.raw.reviews[0].sealed).not.toContain('rotis')
    expect(store.auditLog.some((a) => a.action === 'reviewed_checkin' && a.subjectId === id)).toBe(true)
  })

  it('a check-in re-sent after the reply goes back in the queue, the old reply stays visible', async () => {
    const { id, checkinId } = await sent()
    await call('coach', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: 'Nice' })
    clock += 60_000
    await call('aman', 'POST', '/v1/me/checkins', { kind: 'weekly', periodStart: day(-6), data: { win: 'All sessions + 10k steps' } })
    expect((await call('coach', 'GET', '/v1/reviews')).body).toHaveLength(1)
    expect((await call('aman', 'GET', '/v1/me/checkins')).body[0].review.text).toBe('Nice')
  })

  it('nobody else can reply or read the reply; empty replies are refused', async () => {
    const { id, checkinId } = await sent()
    await clientWithConsent('bina', 'Bina', 'bina@example.com')
    expect((await call('coach2', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: 'x' })).status).toBe(404)
    expect((await call('aman', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: 'x' })).status).toBe(404)
    expect((await call('coach', 'POST', `/v1/files/${id}/checkins/nope/review`, { text: 'x' })).status).toBe(404)
    expect((await call('coach', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: '   ' })).status).toBe(400)
    expect((await call('coach2', 'GET', '/v1/reviews')).body).toEqual([])
    expect((await call('bina', 'GET', '/v1/reviews')).status).toBe(404)
    await call('coach', 'POST', `/v1/files/${id}/checkins/${checkinId}/review`, { text: 'Private reply' })
    expect(JSON.stringify((await call('bina', 'GET', '/v1/me/checkins')).body)).not.toContain('Private reply')
    expect((await call('coach2', 'GET', `/v1/files/${id}/checkins`)).status).toBe(404)
  })
})
