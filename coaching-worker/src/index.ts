import { createClerkClient, verifyToken } from '@clerk/backend'
import { handle } from './handler'
import type { AuditRow, AuthService, CoachingStore, InviteRow, UserRow } from './protocol'

interface Env {
  DB: D1Database
  /** Comma-separated: the app's own web addresses. */
  ALLOWED_ORIGINS: string
  /** Comma-separated Clerk user IDs of the coach(es). */
  OWNER_IDS: string
  OWNER_NAME: string
  APP_URL: string
  /** Clerk secret key: a Worker secret, typed in by the owner, never in a file. */
  CLERK_SECRET_KEY: string
  /** Optional: Clerk's PEM public key, for checking tokens without a network call. */
  CLERK_JWT_KEY?: string
}

const list = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

function clerkAuth(env: Env, allowedOrigins: string[]): AuthService {
  const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
  return {
    async verify(token) {
      try {
        // Signature, expiry and issuer, and that the token was made for our own site.
        const payload = await verifyToken(token, {
          secretKey: env.CLERK_SECRET_KEY,
          jwtKey: env.CLERK_JWT_KEY || undefined,
          authorizedParties: allowedOrigins,
        })
        return payload.sub ? { userId: payload.sub } : null
      } catch {
        return null
      }
    },
    async verifiedEmails(userId) {
      const user = await clerk.users.getUser(userId)
      return user.emailAddresses.filter((e) => e.verification?.status === 'verified').map((e) => e.emailAddress.trim().toLowerCase())
    },
  }
}

interface UserDb {
  id: string
  role: 'coach' | 'client'
  coach_id: string | null
  name: string
  email: string
  status: UserRow['status']
  created_at: number
}

interface InviteDb {
  id: string
  token_hash: string
  coach_id: string
  email: string
  name: string
  created_at: number
  expires_at: number
  used_at: number | null
  used_by: string | null
  revoked_at: number | null
}

const user = (r: UserDb): UserRow => ({ id: r.id, role: r.role, coachId: r.coach_id, name: r.name, email: r.email, status: r.status, createdAt: r.created_at })
const invite = (r: InviteDb): InviteRow => ({
  id: r.id,
  tokenHash: r.token_hash,
  coachId: r.coach_id,
  email: r.email,
  name: r.name,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
  usedAt: r.used_at,
  usedBy: r.used_by,
  revokedAt: r.revoked_at,
})

function d1Store(db: D1Database): CoachingStore {
  return {
    async getUser(id) {
      const r = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserDb>()
      return r ? user(r) : null
    },
    async createUser(u) {
      await db
        .prepare('INSERT INTO users (id, role, coach_id, name, email, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(u.id, u.role, u.coachId, u.name, u.email, u.status, u.createdAt)
        .run()
    },
    async listClients(coachId) {
      const { results } = await db.prepare("SELECT * FROM users WHERE role = 'client' AND coach_id = ? ORDER BY created_at").bind(coachId).all<UserDb>()
      return results.map(user)
    },
    async createInvite(i) {
      await db
        .prepare('INSERT INTO invites (id, token_hash, coach_id, email, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(i.id, i.tokenHash, i.coachId, i.email, i.name, i.createdAt, i.expiresAt)
        .run()
    },
    async getInvite(id) {
      const r = await db.prepare('SELECT * FROM invites WHERE id = ?').bind(id).first<InviteDb>()
      return r ? invite(r) : null
    },
    async findInviteByHash(tokenHash) {
      const r = await db.prepare('SELECT * FROM invites WHERE token_hash = ?').bind(tokenHash).first<InviteDb>()
      return r ? invite(r) : null
    },
    async listInvites(coachId) {
      const { results } = await db.prepare('SELECT * FROM invites WHERE coach_id = ? ORDER BY created_at DESC').bind(coachId).all<InviteDb>()
      return results.map(invite)
    },
    async claimInvite(id, userId, at) {
      // Only flips an unused invite, so two sign-ups can never share one link.
      const result = await db.prepare('UPDATE invites SET used_at = ?, used_by = ? WHERE id = ? AND used_at IS NULL').bind(at, userId, id).run()
      return result.meta.changes === 1
    },
    async revokeInvite(id, at) {
      await db.prepare('UPDATE invites SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').bind(at, id).run()
    },
    async audit(row: AuditRow) {
      await db
        .prepare('INSERT INTO audit_log (at, actor_id, action, subject_id, detail) VALUES (?, ?, ?, ?, ?)')
        .bind(row.at, row.actorId, row.action, row.subjectId, row.detail)
        .run()
    },
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigins = list(env.ALLOWED_ORIGINS)
    return handle(request, {
      store: d1Store(env.DB),
      auth: clerkAuth(env, allowedOrigins),
      config: { allowedOrigins, ownerIds: list(env.OWNER_IDS), ownerName: env.OWNER_NAME, appUrl: env.APP_URL.replace(/\/$/, '') },
    })
  },
} satisfies ExportedHandler<Env>
