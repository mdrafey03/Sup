/**
 * Shapes shared by the coaching server, its database layer and its tests. No Cloudflare
 * or Clerk imports here, so the same logic runs in tests against an in-memory store.
 */

export type Role = 'coach' | 'client'
export type ClientStatus = 'active' | 'paused' | 'ended'

export interface UserRow {
  /** Clerk user ID. */
  id: string
  role: Role
  /** Set for clients only: the one coach who may see their data. */
  coachId: string | null
  name: string
  email: string
  status: ClientStatus
  createdAt: number
}

export interface InviteRow {
  id: string
  tokenHash: string
  coachId: string
  email: string
  name: string
  createdAt: number
  expiresAt: number
  usedAt: number | null
  usedBy: string | null
  revokedAt: number | null
}

export interface AuditRow {
  at: number
  actorId: string
  action: string
  subjectId: string | null
  detail: string | null
}

export interface CoachingStore {
  getUser(id: string): Promise<UserRow | null>
  createUser(user: UserRow): Promise<void>
  listClients(coachId: string): Promise<UserRow[]>
  createInvite(invite: InviteRow): Promise<void>
  getInvite(id: string): Promise<InviteRow | null>
  findInviteByHash(tokenHash: string): Promise<InviteRow | null>
  listInvites(coachId: string): Promise<InviteRow[]>
  /** Marks an invite used, only if it is still unused. False if someone got there first. */
  claimInvite(id: string, userId: string, at: number): Promise<boolean>
  revokeInvite(id: string, at: number): Promise<void>
  audit(row: AuditRow): Promise<void>
}

/** Who a request comes from, once Clerk's login token has been checked. */
export interface Identity {
  userId: string
}

export interface AuthService {
  /** Checks a Clerk session token (signature, expiry, issuer, our site). Null if not valid. */
  verify(token: string): Promise<Identity | null>
  /** The person's email addresses that Clerk has verified, lower-case. */
  verifiedEmails(userId: string): Promise<string[]>
}

/* ---------- What the app receives ---------- */

export interface MeResponse {
  role: Role | null
  name: string | null
  email: string | null
  /** For clients: their coach. */
  coach: { name: string } | null
}

export interface ClientSummary {
  id: string
  name: string
  email: string
  status: ClientStatus
  joinedAt: number
}

export interface InviteSummary {
  id: string
  email: string
  name: string
  createdAt: number
  expiresAt: number
}

export interface InviteCreated extends InviteSummary {
  /** The one-time link to send. Shown once; only its hash is stored. */
  link: string
}

/* ---------- In-memory store for tests ---------- */

export function memoryCoachingStore(): CoachingStore & { auditLog: AuditRow[] } {
  const users = new Map<string, UserRow>()
  const invites = new Map<string, InviteRow>()
  const auditLog: AuditRow[] = []
  const copy = <T>(v: T | undefined) => (v ? { ...v } : null)
  return {
    auditLog,
    async getUser(id) {
      return copy(users.get(id))
    },
    async createUser(user) {
      if (users.has(user.id)) throw new Error('user exists')
      users.set(user.id, { ...user })
    },
    async listClients(coachId) {
      return [...users.values()].filter((u) => u.role === 'client' && u.coachId === coachId).map((u) => ({ ...u }))
    },
    async createInvite(invite) {
      invites.set(invite.id, { ...invite })
    },
    async getInvite(id) {
      return copy(invites.get(id))
    },
    async findInviteByHash(tokenHash) {
      return copy([...invites.values()].find((i) => i.tokenHash === tokenHash))
    },
    async listInvites(coachId) {
      return [...invites.values()].filter((i) => i.coachId === coachId).map((i) => ({ ...i }))
    },
    async claimInvite(id, userId, at) {
      const invite = invites.get(id)
      if (!invite || invite.usedAt !== null) return false
      invite.usedAt = at
      invite.usedBy = userId
      return true
    },
    async revokeInvite(id, at) {
      const invite = invites.get(id)
      if (invite && invite.revokedAt === null) invite.revokedAt = at
    },
    async audit(row) {
      auditLog.push({ ...row })
    },
  }
}
