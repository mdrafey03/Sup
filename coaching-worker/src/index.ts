import { createClerkClient, verifyToken } from '@clerk/backend'
import { handle } from './handler'
import type { AuditRow, AuthService, CoachingStore, ConsentRow, FileRow, InviteRow, NoteRow, PaymentRow, PlanVersionRow, Sealer, StageEventRow, TemplateRow, UserRow } from './protocol'
import { aesSealer } from './seal'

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
  /** 32-byte base64 key that seals intake answers and notes: a Worker secret. */
  SEAL_KEY: string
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
  file_id: string | null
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
  fileId: r.file_id ?? null,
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
        .prepare('INSERT INTO invites (id, token_hash, coach_id, email, name, created_at, expires_at, file_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(i.id, i.tokenHash, i.coachId, i.email, i.name, i.createdAt, i.expiresAt, i.fileId)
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

    /* ----- Client files ----- */
    async createFile(f) {
      await db
        .prepare(
          'INSERT INTO client_files (id, coach_id, user_id, name, email, phone, source, stage, stage_since, doctor_flag, paid_until, created_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(f.id, f.coachId, f.userId, f.name, f.email, f.phone, f.source, f.stage, f.stageSince, f.doctorFlag ? 1 : 0, f.paidUntil, f.createdAt, f.endedAt)
        .run()
    },
    async getFile(id) {
      const r = await db.prepare('SELECT * FROM client_files WHERE id = ?').bind(id).first<FileDb>()
      return r ? file(r) : null
    },
    async fileForUser(userId) {
      const r = await db.prepare('SELECT * FROM client_files WHERE user_id = ?').bind(userId).first<FileDb>()
      return r ? file(r) : null
    },
    async listFiles(coachId) {
      const { results } = await db.prepare('SELECT * FROM client_files WHERE coach_id = ? ORDER BY stage_since DESC').bind(coachId).all<FileDb>()
      return results.map(file)
    },
    async updateFile(id, patch) {
      const columns: Record<string, string> = {
        userId: 'user_id',
        name: 'name',
        email: 'email',
        phone: 'phone',
        source: 'source',
        stage: 'stage',
        stageSince: 'stage_since',
        doctorFlag: 'doctor_flag',
        paidUntil: 'paid_until',
        endedAt: 'ended_at',
      }
      const entries = Object.entries(patch).filter(([k, v]) => columns[k] && v !== undefined)
      if (!entries.length) return
      const sets = entries.map(([k]) => `${columns[k]} = ?`).join(', ')
      const values = entries.map(([k, v]) => (k === 'doctorFlag' ? (v ? 1 : 0) : v))
      await db.prepare(`UPDATE client_files SET ${sets} WHERE id = ?`).bind(...values, id).run()
    },
    async addStageEvent(e: StageEventRow) {
      await db
        .prepare('INSERT INTO stage_events (file_id, from_stage, to_stage, at, note, actor_id) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(e.fileId, e.from, e.to, e.at, e.note, e.actorId)
        .run()
    },
    async listStageEvents(fileId) {
      const { results } = await db.prepare('SELECT * FROM stage_events WHERE file_id = ? ORDER BY at, id').bind(fileId).all<{ file_id: string; from_stage: string | null; to_stage: string; at: number; note: string; actor_id: string }>()
      return results.map((r) => ({ fileId: r.file_id, from: r.from_stage as StageEventRow['from'], to: r.to_stage as StageEventRow['to'], at: r.at, note: r.note, actorId: r.actor_id }))
    },
    async addConsent(c: ConsentRow) {
      await db
        .prepare('INSERT INTO consents (file_id, user_id, version, lang, coaching, health, photos, adult, at, withdrawn_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(c.fileId, c.userId, c.version, c.lang, +c.coaching, +c.health, +c.photos, +c.adult, c.at, c.withdrawnAt)
        .run()
    },
    async latestConsent(fileId) {
      const r = await db.prepare('SELECT * FROM consents WHERE file_id = ? ORDER BY at DESC, id DESC LIMIT 1').bind(fileId).first<Record<string, number | string | null>>()
      if (!r) return null
      return {
        fileId: r.file_id as string,
        userId: r.user_id as string,
        version: r.version as string,
        lang: r.lang as string,
        coaching: Boolean(r.coaching),
        health: Boolean(r.health),
        photos: Boolean(r.photos),
        adult: Boolean(r.adult),
        at: r.at as number,
        withdrawnAt: (r.withdrawn_at as number | null) ?? null,
      }
    },
    async withdrawConsent(fileId, at) {
      await db.prepare('UPDATE consents SET withdrawn_at = ? WHERE file_id = ? AND withdrawn_at IS NULL').bind(at, fileId).run()
    },
    async getIntake(fileId) {
      const r = await db.prepare('SELECT sealed, updated_at FROM intake WHERE file_id = ?').bind(fileId).first<{ sealed: string; updated_at: number }>()
      return r ? { sealed: r.sealed, updatedAt: r.updated_at } : null
    },
    async putIntake(fileId, sealed, at, by) {
      await db
        .prepare('INSERT INTO intake (file_id, sealed, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT (file_id) DO UPDATE SET sealed = excluded.sealed, updated_at = excluded.updated_at, updated_by = excluded.updated_by')
        .bind(fileId, sealed, at, by)
        .run()
    },
    async addNote(n: NoteRow) {
      await db.prepare('INSERT INTO notes (id, file_id, sealed, at, author_id) VALUES (?, ?, ?, ?, ?)').bind(n.id, n.fileId, n.sealed, n.at, n.authorId).run()
    },
    async listNotes(fileId) {
      const { results } = await db.prepare('SELECT * FROM notes WHERE file_id = ? ORDER BY at DESC').bind(fileId).all<{ id: string; file_id: string; sealed: string; at: number; author_id: string }>()
      return results.map((r) => ({ id: r.id, fileId: r.file_id, sealed: r.sealed, at: r.at, authorId: r.author_id }))
    },
    async addPayment(p: PaymentRow) {
      await db
        .prepare('INSERT INTO payments (id, file_id, amount, paid_on, method, reference, period_start, period_end, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(p.id, p.fileId, p.amount, p.paidOn, p.method, p.reference, p.periodStart, p.periodEnd, p.note, p.createdAt)
        .run()
    },
    async listPayments(fileId) {
      const { results } = await db.prepare('SELECT * FROM payments WHERE file_id = ? ORDER BY period_end DESC').bind(fileId).all<Record<string, string | number>>()
      return results.map((r) => ({
        id: r.id as string,
        fileId: r.file_id as string,
        amount: r.amount as number,
        paidOn: r.paid_on as string,
        method: r.method as PaymentRow['method'],
        reference: r.reference as string,
        periodStart: r.period_start as string,
        periodEnd: r.period_end as string,
        note: r.note as string,
        createdAt: r.created_at as number,
      }))
    },

    /* ----- Plans ----- */
    async getDraft(fileId, kind) {
      const r = await db.prepare('SELECT data, updated_at FROM plan_drafts WHERE file_id = ? AND kind = ?').bind(fileId, kind).first<{ data: string; updated_at: number }>()
      return r ? { data: r.data, updatedAt: r.updated_at } : null
    },
    async putDraft(fileId, kind, data, at) {
      await db
        .prepare('INSERT INTO plan_drafts (file_id, kind, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (file_id, kind) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
        .bind(fileId, kind, data, at)
        .run()
    },
    async listVersions(fileId, kind) {
      const { results } = await db.prepare('SELECT * FROM plan_versions WHERE file_id = ? AND kind = ? ORDER BY version').bind(fileId, kind).all<Record<string, string | number>>()
      return results.map((r) => ({
        fileId: r.file_id as string,
        kind: r.kind as PlanVersionRow['kind'],
        version: r.version as number,
        data: r.data as string,
        note: r.note as string,
        publishedAt: r.published_at as number,
        authorId: r.author_id as string,
      }))
    },
    async addVersion(v: PlanVersionRow) {
      // The primary key (file, kind, version) refuses a duplicate number.
      await db
        .prepare('INSERT INTO plan_versions (file_id, kind, version, data, note, published_at, author_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(v.fileId, v.kind, v.version, v.data, v.note, v.publishedAt, v.authorId)
        .run()
    },
    async listTemplates(coachId, kind) {
      const { results } = await db.prepare('SELECT * FROM plan_templates WHERE coach_id = ? AND kind = ? ORDER BY created_at DESC').bind(coachId, kind).all<Record<string, string | number>>()
      return results.map(template)
    },
    async getTemplate(id) {
      const r = await db.prepare('SELECT * FROM plan_templates WHERE id = ?').bind(id).first<Record<string, string | number>>()
      return r ? template(r) : null
    },
    async addTemplate(t: TemplateRow) {
      await db.prepare('INSERT INTO plan_templates (id, coach_id, kind, name, data, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(t.id, t.coachId, t.kind, t.name, t.data, t.createdAt).run()
    },
    async deleteTemplate(id) {
      await db.prepare('DELETE FROM plan_templates WHERE id = ?').bind(id).run()
    },
  }
}

const template = (r: Record<string, string | number>): TemplateRow => ({
  id: r.id as string,
  coachId: r.coach_id as string,
  kind: r.kind as TemplateRow['kind'],
  name: r.name as string,
  data: r.data as string,
  createdAt: r.created_at as number,
})

interface FileDb {
  id: string
  coach_id: string
  user_id: string | null
  name: string
  email: string
  phone: string
  source: string
  stage: FileRow['stage']
  stage_since: number
  doctor_flag: number
  paid_until: string | null
  created_at: number
  ended_at: number | null
}

const file = (r: FileDb): FileRow => ({
  id: r.id,
  coachId: r.coach_id,
  userId: r.user_id,
  name: r.name,
  email: r.email,
  phone: r.phone,
  source: r.source,
  stage: r.stage,
  stageSince: r.stage_since,
  doctorFlag: Boolean(r.doctor_flag),
  paidUntil: r.paid_until,
  createdAt: r.created_at,
  endedAt: r.ended_at,
})

// Made once per Worker instance, then reused.
let sealerPromise: Promise<Sealer> | null = null

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigins = list(env.ALLOWED_ORIGINS)
    sealerPromise ??= aesSealer(env.SEAL_KEY)
    return handle(request, {
      store: d1Store(env.DB),
      auth: clerkAuth(env, allowedOrigins),
      sealer: await sealerPromise,
      config: { allowedOrigins, ownerIds: list(env.OWNER_IDS), ownerName: env.OWNER_NAME, appUrl: env.APP_URL.replace(/\/$/, '') },
    })
  },
} satisfies ExportedHandler<Env>
