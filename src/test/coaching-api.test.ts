import { beforeEach, describe, expect, it } from 'vitest'
import { handle, type Config } from '../../coaching-worker/src/handler'
import { memoryCoachingStore, type AuthService, type ClientSummary, type InviteCreated, type MeResponse } from '../../coaching-worker/src/protocol'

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

beforeEach(() => {
  store = memoryCoachingStore()
  clock = Date.UTC(2027, 0, 5)
  config = { allowedOrigins: [APP], ownerIds: [people.coach.id, people.coach2.id], ownerName: 'Coach Rafey', appUrl: APP, now: () => clock }
})

async function call(who: Who | null, method: string, path: string, body?: unknown, origin: string | null = APP) {
  const headers: Record<string, string> = {}
  if (who) headers.Authorization = `Bearer ${people[who].token}`
  if (origin) headers.Origin = origin
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await handle(new Request(`https://api.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { store, auth, config })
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
    const forged = await handle(new Request('https://api.test/v1/me', { headers: { Authorization: 'Bearer forged', Origin: APP } }), { store, auth, config })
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
    expect(joined.body).toMatchObject({ role: 'client', name: 'Aman', coach: { name: 'Coach Rafey' } })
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
    const ok = await handle(new Request('https://api.test/v1/me', { method: 'OPTIONS', headers: { Origin: APP } }), { store, auth, config })
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(APP)
  })
})
