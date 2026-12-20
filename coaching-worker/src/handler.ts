import { CONSENT_VERSION, consentOk, createFile, fileForCoach, handleFiles } from './files'
import { HttpError, base64url, json, notFound, readJson, sha256Hex, str } from './http'
import { handleLogs } from './logs'
import { handlePlans } from './plans'
import { handleReviews } from './reviews'
import { handlePrivacy } from './privacy'
import type {
  AuthService,
  ClientSummary,
  CoachingStore,
  InviteCreated,
  InviteRow,
  InviteSummary,
  MeResponse,
  PhotoBytes,
  Sealer,
  UserRow,
} from './protocol'

/**
 * The coaching server's rules, with no Cloudflare or Clerk code in it, so tests run the
 * exact same logic against an in-memory store.
 *
 * Every request needs a valid Clerk login token. Who may see what is decided here, from
 * the coaching database, never by the app:
 *   - a client sees only themselves;
 *   - a coach sees only their own clients;
 *   - anyone else gets "not found", so they can't even learn that a client exists.
 */

export interface Config {
  allowedOrigins: string[]
  /** Clerk user IDs of the coach(es) who own this app. */
  ownerIds: string[]
  ownerName: string
  /** The app's address, for invite links, e.g. https://rafeysupermodel.in */
  appUrl: string
  /** How long an invite link stays valid. */
  inviteTtlMs?: number
  /** The consent wording clients must have agreed to. */
  consentVersion?: string
  now?: () => number
  randomBytes?: (n: number) => Uint8Array
}

export interface Deps {
  store: CoachingStore
  auth: AuthService
  sealer: Sealer
  photos: PhotoBytes
  config: Config
  /** Optional per-login request cap (Cloudflare's rate-limit binding in production). */
  limiter?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const DAY = 24 * 60 * 60 * 1000
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function cors(origin: string | null, config: Config): Record<string, string> {
  if (!origin || !config.allowedOrigins.includes(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Slot, X-Taken-On',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

const toClient = (u: UserRow): ClientSummary => ({ id: u.id, name: u.name, email: u.email, status: u.status, joinedAt: u.createdAt })
const toInvite = (i: InviteRow): InviteSummary => ({ id: i.id, email: i.email, name: i.name, createdAt: i.createdAt, expiresAt: i.expiresAt })

/**
 * The gatekeeper: the only way to reach a client's account. Returns the client if the
 * actor is that client, or that client's own coach. Everyone else gets "not found".
 */
export async function clientFor(store: CoachingStore, actor: UserRow, clientId: string): Promise<UserRow> {
  const client = await store.getUser(clientId)
  if (!client || client.role !== 'client') throw notFound()
  if (actor.id === client.id) return client
  if (actor.role === 'coach' && client.coachId === actor.id) return client
  throw notFound()
}

export async function handle(request: Request, { store, auth, sealer, photos, config, limiter }: Deps): Promise<Response> {
  const origin = request.headers.get('Origin')
  const headers = cors(origin, config)
  // A browser on any other website is turned away before anything else happens.
  if (origin && !config.allowedOrigins.includes(origin)) return json({ error: 'forbidden_origin' }, 403, {})
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

  const now = config.now ?? Date.now
  const random = config.randomBytes ?? ((n: number) => crypto.getRandomValues(new Uint8Array(n)))
  const consentVersion = config.consentVersion ?? CONSENT_VERSION

  try {
    const url = new URL(request.url)
    const path = url.pathname

    // Everything needs a valid Clerk login token.
    const header = request.headers.get('Authorization') ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    const identity = token ? await auth.verify(token) : null
    if (!identity) {
      // Bad or missing tokens are capped per network address, so guessing can't flood us.
      const ip = request.headers.get('CF-Connecting-IP')
      if (limiter && ip && !(await limiter.limit({ key: `ip:${ip}` })).success) throw new HttpError(429, 'too_many')
      throw new HttpError(401, 'signed_out')
    }
    // A cap per login, so one stuck app or stolen token can't flood the server.
    if (limiter && !(await limiter.limit({ key: identity.userId })).success) throw new HttpError(429, 'too_many')

    let me = await store.getUser(identity.userId)

    // The owner's coach account is created on their first visit.
    if (!me && config.ownerIds.includes(identity.userId)) {
      const [email = ''] = await auth.verifiedEmails(identity.userId)
      me = { id: identity.userId, role: 'coach', coachId: null, name: config.ownerName, email, status: 'active', createdAt: now() }
      await store.createUser(me)
    }

    /** What the app needs to know about the signed-in person. */
    const describe = async (user: UserRow): Promise<MeResponse> => {
      const coach = user.coachId ? await store.getUser(user.coachId) : null
      const base: MeResponse = { role: user.role, name: user.name, email: user.email, coach: coach ? { name: coach.name } : null }
      if (user.role !== 'client') return base
      const file = await store.fileForUser(user.id)
      if (!file) return { ...base, consent: null, intakeDone: false, activeUntil: null }
      const consent = await store.latestConsent(file.id)
      return {
        ...base,
        consent: (await consentOk(store, file, consentVersion)) && consent ? { version: consent.version, photos: consent.photos } : null,
        intakeDone: (await store.getIntake(file.id)) !== null,
        activeUntil: file.paidUntil,
        schedule: { checkinDay: file.checkinDay, monthlyAnchor: file.monthlyAnchor, photos: Boolean(consent?.photos && consent.withdrawnAt === null) },
        deleteRequestedAt: file.deleteRequestedAt,
      }
    }

    /* ----- Who am I ----- */
    if (path === '/v1/me' && request.method === 'GET') {
      if (!me) return json({ role: null, name: null, email: null, coach: null } satisfies MeResponse, 200, headers)
      return json(await describe(me), 200, headers)
    }

    /* ----- Joining with an invite link ----- */
    if (path === '/v1/join' && request.method === 'POST') {
      const body = await readJson(request)
      const code = str(body.code, 200)
      if (me) throw new HttpError(409, 'already_member')
      if (!code) throw new HttpError(400, 'bad_request')
      const invite = await store.findInviteByHash(await sha256Hex(code))
      // Wrong, used, revoked and expired codes all look the same from outside.
      if (!invite || invite.usedAt !== null || invite.revokedAt !== null || invite.expiresAt <= now()) throw new HttpError(410, 'invite_invalid')
      const emails = await auth.verifiedEmails(identity.userId)
      if (!emails.includes(invite.email)) throw new HttpError(403, 'invite_email_mismatch')
      if (!(await store.claimInvite(invite.id, identity.userId, now()))) throw new HttpError(410, 'invite_invalid')
      const client: UserRow = {
        id: identity.userId,
        role: 'client',
        coachId: invite.coachId,
        name: invite.name,
        email: invite.email,
        status: 'active',
        createdAt: now(),
      }
      await store.createUser(client)
      // The new account joins the client file the invite was sent from.
      if (invite.fileId) {
        const file = await store.getFile(invite.fileId)
        if (file && file.coachId === invite.coachId && file.userId === null) await store.updateFile(file.id, { userId: client.id })
      }
      await store.audit({ at: now(), actorId: client.id, action: 'joined', subjectId: client.id, detail: invite.id })
      return json(await describe(client), 200, headers)
    }

    // Everything below is for people with access only.
    if (!me) throw new HttpError(403, 'no_access')
    if (me.role === 'client' && me.status === 'ended') throw new HttpError(403, 'no_access')

    /* ----- Client files, pipeline, consent, intake, notes, payments ----- */
    const filesDeps = { store, sealer, now, random, consentVersion, headers }
    const privacyResponse = await handlePrivacy(request, path, me, { ...filesDeps, photos })
    if (privacyResponse) return privacyResponse
    const reviewResponse = await handleReviews(request, path, me, filesDeps)
    if (reviewResponse) return reviewResponse
    const logResponse = await handleLogs(request, path, me, { ...filesDeps, photos })
    if (logResponse) return logResponse
    const planResponse = await handlePlans(request, path, me, filesDeps)
    if (planResponse) return planResponse
    const fileResponse = await handleFiles(request, path, me, filesDeps)
    if (fileResponse) return fileResponse

    /* ----- One client's profile: the client themselves, or their coach ----- */
    const one = path.match(/^\/v1\/clients\/([\w-]{1,100})$/)
    if (one && request.method === 'GET') {
      const client = await clientFor(store, me, one[1])
      if (me.id !== client.id) await store.audit({ at: now(), actorId: me.id, action: 'viewed_client', subjectId: client.id, detail: null })
      return json(toClient(client), 200, headers)
    }

    // The rest is coach-only. A client gets "not found", as if it didn't exist.
    if (me.role !== 'coach') throw notFound()

    if (path === '/v1/clients' && request.method === 'GET') {
      const clients = await store.listClients(me.id)
      return json(clients.map(toClient), 200, headers)
    }

    if (path === '/v1/invites' && request.method === 'GET') {
      const open = (await store.listInvites(me.id)).filter((i) => i.usedAt === null && i.revokedAt === null && i.expiresAt > now())
      return json(open.map(toInvite), 200, headers)
    }

    if (path === '/v1/invites' && request.method === 'POST') {
      const body = await readJson(request)
      const fileId = str(body.fileId, 40)
      let email = str(body.email, 200).toLowerCase()
      let name = str(body.name, 80)
      let file = fileId ? await fileForCoach(store, me, fileId) : null
      if (file) {
        email ||= file.email
        name ||= file.name
        if (file.userId) throw new HttpError(409, 'already_member')
      }
      if (!EMAIL.test(email) || !name) throw new HttpError(400, 'bad_request')
      // An invite without a file starts one, at the counseling stage.
      file ??= await createFile(store, me, { name, email, phone: '', source: '', note: 'Invited' }, 'counseling', now(), base64url(random(9)))
      if (file.email !== email) await store.updateFile(file.id, { email })
      const code = base64url(random(16))
      const invite: InviteRow = {
        id: base64url(random(9)),
        tokenHash: await sha256Hex(code),
        coachId: me.id,
        email,
        name,
        createdAt: now(),
        expiresAt: now() + (config.inviteTtlMs ?? 7 * DAY),
        usedAt: null,
        usedBy: null,
        revokedAt: null,
        fileId: file.id,
      }
      await store.createInvite(invite)
      await store.audit({ at: now(), actorId: me.id, action: 'invited', subjectId: file.id, detail: invite.id })
      return json({ ...toInvite(invite), link: `${config.appUrl}/#/join/${code}` } satisfies InviteCreated, 201, headers)
    }

    const inviteMatch = path.match(/^\/v1\/invites\/([\w-]{1,40})$/)
    if (inviteMatch && request.method === 'DELETE') {
      const invite = await store.getInvite(inviteMatch[1])
      if (!invite || invite.coachId !== me.id) throw notFound()
      await store.revokeInvite(invite.id, now())
      await store.audit({ at: now(), actorId: me.id, action: 'revoked_invite', subjectId: null, detail: invite.id })
      return new Response(null, { status: 204, headers })
    }

    throw notFound()
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code }, error.status, headers)
    console.error(error)
    return json({ error: 'server' }, 500, headers)
  }
}
