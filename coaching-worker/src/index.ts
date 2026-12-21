import { createClerkClient, verifyToken } from '@clerk/backend'
import { handle } from './handler'
import type { AuditRow, AuthService, CheckinRow, CoachingStore, ConsentRow, FileRow, InviteRow, NoteRow, PaymentRow, PhotoBytes, PhotoRow, PlanVersionRow, Sealer, StageEventRow, TemplateRow, TestRow, UserRow, ReviewRow } from './protocol'
import { aesSealer } from './seal'
import { TABLES, runBackup } from './backup'
import { runMaintenance } from './privacy'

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
  /** Sealed progress photos (KV: free, no card needed). */
  COACH_PHOTOS: KVNamespace
  /** Weekly backup copies (KV: free, no card needed). */
  COACH_BACKUPS: KVNamespace
  /** Requests per login per minute (Cloudflare rate-limit binding). */
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const list = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

function clerkAuth(env: Env, allowedOrigins: string[]): AuthService {
  const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
  // The email Clerk puts in the signed login token (session token claim "email").
  // Sign-up requires a verified email, so this needs no call to Clerk's API.
  const tokenEmails = new Map<string, string>()
  return {
    async verify(token) {
      try {
        // Signature, expiry and issuer, and that the token was made for our own site.
        const payload = await verifyToken(token, {
          secretKey: env.CLERK_SECRET_KEY,
          jwtKey: env.CLERK_JWT_KEY || undefined,
          authorizedParties: allowedOrigins,
        })
        const email = (payload as { email?: unknown }).email
        if (payload.sub && typeof email === 'string' && email.includes('@')) tokenEmails.set(payload.sub, email.trim().toLowerCase())
        return payload.sub ? { userId: payload.sub } : null
      } catch (error) {
        // The reason only (e.g. wrong key, wrong site, expired), never the token itself.
        const e = error as { reason?: string; message?: string }
        console.warn('login token rejected:', e.reason ?? '', (e.message ?? '').slice(0, 200))
        return null
      }
    },
    async verifiedEmails(userId) {
      const fromToken = tokenEmails.get(userId)
      if (fromToken) return [fromToken]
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
        checkinDay: 'checkin_day',
        monthlyAnchor: 'monthly_anchor',
        deleteRequestedAt: 'delete_requested_at',
        erasedAt: 'erased_at',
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

    /* ----- Logs, check-ins, photos, tests ----- */
    async getLog(fileId, date) {
      const r = await db.prepare('SELECT sealed, updated_at FROM daily_logs WHERE file_id = ? AND date = ?').bind(fileId, date).first<{ sealed: string; updated_at: number }>()
      return r ? { sealed: r.sealed, updatedAt: r.updated_at } : null
    },
    async putLog(fileId, date, sealed, at) {
      await db
        .prepare('INSERT INTO daily_logs (file_id, date, sealed, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (file_id, date) DO UPDATE SET sealed = excluded.sealed, updated_at = excluded.updated_at')
        .bind(fileId, date, sealed, at)
        .run()
    },
    async listLogs(fileId, from, to) {
      const { results } = await db.prepare('SELECT date, sealed, updated_at FROM daily_logs WHERE file_id = ? AND date BETWEEN ? AND ? ORDER BY date').bind(fileId, from, to).all<{ date: string; sealed: string; updated_at: number }>()
      return results.map((r) => ({ date: r.date, sealed: r.sealed, updatedAt: r.updated_at }))
    },
    async upsertCheckin(c: CheckinRow) {
      await db
        .prepare('INSERT INTO checkins (id, file_id, kind, period_start, sealed, submitted_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (file_id, kind, period_start) DO UPDATE SET sealed = excluded.sealed, submitted_at = excluded.submitted_at')
        .bind(c.id, c.fileId, c.kind, c.periodStart, c.sealed, c.submittedAt)
        .run()
    },
    async listCheckins(fileId) {
      const { results } = await db.prepare('SELECT * FROM checkins WHERE file_id = ? ORDER BY submitted_at DESC').bind(fileId).all<Record<string, string | number>>()
      return results.map((r) => ({ id: r.id as string, fileId: r.file_id as string, kind: r.kind as CheckinRow['kind'], periodStart: r.period_start as string, sealed: r.sealed as string, submittedAt: r.submitted_at as number }))
    },
    async addPhoto(p: PhotoRow) {
      await db
        .prepare('INSERT INTO photos (id, file_id, slot, taken_on, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(p.id, p.fileId, p.slot, p.takenOn, p.contentType, p.size, p.createdAt)
        .run()
    },
    async listPhotos(fileId) {
      const { results } = await db.prepare('SELECT * FROM photos WHERE file_id = ? ORDER BY taken_on DESC, created_at DESC').bind(fileId).all<Record<string, string | number>>()
      return results.map(photo)
    },
    async getPhoto(id) {
      const r = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first<Record<string, string | number>>()
      return r ? photo(r) : null
    },
    async addTest(t: TestRow) {
      await db.prepare('INSERT INTO fitness_tests (id, file_id, date, data, created_at, author_id) VALUES (?, ?, ?, ?, ?, ?)').bind(t.id, t.fileId, t.date, t.data, t.createdAt, t.authorId).run()
    },
    async listTests(fileId) {
      const { results } = await db.prepare('SELECT * FROM fitness_tests WHERE file_id = ? ORDER BY date').bind(fileId).all<Record<string, string | number>>()
      return results.map((r) => ({ id: r.id as string, fileId: r.file_id as string, date: r.date as string, data: r.data as string, createdAt: r.created_at as number, authorId: r.author_id as string }))
    },
    async deleteTest(id) {
      await db.prepare('DELETE FROM fitness_tests WHERE id = ?').bind(id).run()
    },
    async putReview(r: ReviewRow) {
      await db
        .prepare('INSERT INTO checkin_reviews (checkin_id, file_id, sealed, reviewed_at, coach_id) VALUES (?, ?, ?, ?, ?) ON CONFLICT (checkin_id) DO UPDATE SET sealed = excluded.sealed, reviewed_at = excluded.reviewed_at, coach_id = excluded.coach_id')
        .bind(r.checkinId, r.fileId, r.sealed, r.reviewedAt, r.coachId)
        .run()
    },
    async listAllFiles() {
      const { results } = await db.prepare('SELECT * FROM client_files').all<FileDb>()
      return results.map(file)
    },
    async eraseFileData(fileId) {
      const { results } = await db.prepare('SELECT id FROM photos WHERE file_id = ?').bind(fileId).all<{ id: string }>()
      // One batch = one transaction: all of it goes, or none of it.
      await db.batch(
        ['intake', 'notes', 'daily_logs', 'checkin_reviews', 'checkins', 'photos', 'fitness_tests', 'plan_drafts', 'plan_versions'].map((t) =>
          db.prepare(`DELETE FROM ${t} WHERE file_id = ?`).bind(fileId),
        ),
      )
      return results.map((r) => r.id)
    },
    async setUserStatus(id, status) {
      await db.prepare('UPDATE users SET status = ? WHERE id = ?').bind(status, id).run()
    },
    async deleteOldInvites(expiredBefore) {
      const r = await db.prepare('DELETE FROM invites WHERE used_at IS NULL AND expires_at < ?').bind(expiredBefore).run()
      return r.meta.changes ?? 0
    },
    async listReviews(fileId) {
      const { results } = await db.prepare('SELECT * FROM checkin_reviews WHERE file_id = ?').bind(fileId).all<Record<string, string | number>>()
      return results.map((r) => ({ checkinId: r.checkin_id as string, fileId: r.file_id as string, sealed: r.sealed as string, reviewedAt: r.reviewed_at as number, coachId: r.coach_id as string }))
    },
  }
}

const photo = (r: Record<string, string | number>): PhotoRow => ({
  id: r.id as string,
  fileId: r.file_id as string,
  slot: r.slot as PhotoRow['slot'],
  takenOn: r.taken_on as string,
  contentType: r.content_type as string,
  size: r.size as number,
  createdAt: r.created_at as number,
})

const kvPhotos = (kv: KVNamespace): PhotoBytes => ({
  put: (id, sealed) => kv.put(`photo:${id}`, sealed),
  get: (id) => kv.get(`photo:${id}`),
  delete: (id) => kv.delete(`photo:${id}`),
})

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
  checkin_day: number
  monthly_anchor: string | null
  delete_requested_at: number | null
  erased_at: number | null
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
  checkinDay: r.checkin_day ?? 0,
  monthlyAnchor: r.monthly_anchor ?? null,
  deleteRequestedAt: r.delete_requested_at ?? null,
  erasedAt: r.erased_at ?? null,
})

const BACKUP_CRON = '0 4 * * SUN'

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
      photos: kvPhotos(env.COACH_PHOTOS),
      config: { allowedOrigins, ownerIds: list(env.OWNER_IDS), ownerName: env.OWNER_NAME, appUrl: env.APP_URL.replace(/\/$/, '') },
      limiter: env.LIMITER,
    })
  },

  /** Daily (03:00 UTC): retention and clean-up. Sundays (04:00 UTC): the weekly backup. */
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const now = Date.now()
    if (event.cron === BACKUP_CRON) {
      const db = { rows: async (t: string) => (TABLES.includes(t as (typeof TABLES)[number]) ? (await env.DB.prepare(`SELECT * FROM ${t}`).all<Record<string, unknown>>()).results : []) }
      const result = await runBackup(db, env.COACH_BACKUPS, env.COACH_PHOTOS, now)
      console.log('backup', JSON.stringify(result))
      return
    }
    const result = await runMaintenance(d1Store(env.DB), kvPhotos(env.COACH_PHOTOS), now)
    console.log('maintenance', JSON.stringify(result))
  },
} satisfies ExportedHandler<Env>
