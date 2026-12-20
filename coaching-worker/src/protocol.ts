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
  /** The client file the new account joins. */
  fileId: string | null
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

  /* Client files (step 3) */
  createFile(file: FileRow): Promise<void>
  getFile(id: string): Promise<FileRow | null>
  fileForUser(userId: string): Promise<FileRow | null>
  listFiles(coachId: string): Promise<FileRow[]>
  updateFile(id: string, patch: Partial<Omit<FileRow, 'id' | 'coachId' | 'createdAt'>>): Promise<void>
  addStageEvent(event: StageEventRow): Promise<void>
  listStageEvents(fileId: string): Promise<StageEventRow[]>
  addConsent(consent: ConsentRow): Promise<void>
  latestConsent(fileId: string): Promise<ConsentRow | null>
  withdrawConsent(fileId: string, at: number): Promise<void>
  getIntake(fileId: string): Promise<{ sealed: string; updatedAt: number } | null>
  putIntake(fileId: string, sealed: string, at: number, by: string): Promise<void>
  addNote(note: NoteRow): Promise<void>
  listNotes(fileId: string): Promise<NoteRow[]>
  addPayment(payment: PaymentRow): Promise<void>
  listPayments(fileId: string): Promise<PaymentRow[]>

  /* Plans (step 4) */
  getDraft(fileId: string, kind: PlanKind): Promise<{ data: string; updatedAt: number } | null>
  putDraft(fileId: string, kind: PlanKind, data: string, at: number): Promise<void>
  listVersions(fileId: string, kind: PlanKind): Promise<PlanVersionRow[]>
  /** Adds the next version; fails if that number already exists. */
  addVersion(row: PlanVersionRow): Promise<void>
  listTemplates(coachId: string, kind: PlanKind): Promise<TemplateRow[]>
  getTemplate(id: string): Promise<TemplateRow | null>
  addTemplate(row: TemplateRow): Promise<void>
  deleteTemplate(id: string): Promise<void>

  /* Logs, check-ins, photos, tests (step 5) */
  getLog(fileId: string, date: string): Promise<{ sealed: string; updatedAt: number } | null>
  putLog(fileId: string, date: string, sealed: string, at: number): Promise<void>
  listLogs(fileId: string, from: string, to: string): Promise<{ date: string; sealed: string; updatedAt: number }[]>
  upsertCheckin(row: CheckinRow): Promise<void>
  listCheckins(fileId: string): Promise<CheckinRow[]>
  addPhoto(row: PhotoRow): Promise<void>
  listPhotos(fileId: string): Promise<PhotoRow[]>
  getPhoto(id: string): Promise<PhotoRow | null>
  addTest(row: TestRow): Promise<void>
  listTests(fileId: string): Promise<TestRow[]>
  deleteTest(id: string): Promise<void>
  /* Step 6 */
  putReview(row: ReviewRow): Promise<void>
  listReviews(fileId: string): Promise<ReviewRow[]>
  /* Step 7 */
  /** Every file, all coaches: for the daily retention job only. */
  listAllFiles(): Promise<FileRow[]>
  /** Deletes a file's health data (intake, notes, logs, check-ins, replies, photos, tests, plans). Returns the photo ids. */
  eraseFileData(fileId: string): Promise<string[]>
  setUserStatus(id: string, status: ClientStatus): Promise<void>
  /** Removes invites that were never used and expired before this time. Returns how many. */
  deleteOldInvites(expiredBefore: number): Promise<number>
}

/** Where sealed photo bytes live (KV in production, a Map in tests). */
export interface PhotoBytes {
  put(id: string, sealed: string): Promise<void>
  get(id: string): Promise<string | null>
  delete(id: string): Promise<void>
}

export function memoryPhotoBytes(): PhotoBytes & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return {
    raw,
    async put(id, sealed) {
      raw.set(id, sealed)
    },
    async get(id) {
      return raw.get(id) ?? null
    },
    async delete(id) {
      raw.delete(id)
    },
  }
}

/* ---------- Logs, check-ins, photos, tests (step 5) ---------- */

export interface CheckinRow {
  id: string
  fileId: string
  kind: 'weekly' | 'monthly'
  periodStart: string
  sealed: string
  submittedAt: number
}

/** The coach's reply to a check-in (sealed). */
export interface ReviewRow {
  checkinId: string
  fileId: string
  sealed: string
  reviewedAt: number
  coachId: string
}

export interface ReviewView {
  text: string
  reviewedAt: number
}

export const PHOTO_SLOTS = ['front', 'side', 'back', 'face'] as const
export type PhotoSlot = (typeof PHOTO_SLOTS)[number]

export interface PhotoRow {
  id: string
  fileId: string
  slot: PhotoSlot
  takenOn: string
  contentType: string
  size: number
  createdAt: number
}

export interface TestRow {
  id: string
  fileId: string
  date: string
  /** JSON list of { name, result, unit }. */
  data: string
  createdAt: number
  authorId: string
}

/** One day of a client's log. Everything is optional: they fill in what they can. */
export interface DailyLogData {
  weight?: string
  sleep?: string
  ratings?: Partial<Record<'energy' | 'sleepQuality' | 'soreness' | 'stress', number>>
  training?: {
    /** true = "Done as planned"; false = skipped; absent = not said. */
    done?: boolean
    /** Per plan exercise id: the sets done. */
    sets?: Record<string, { w: string; r: string }[]>
    minutes?: string
    intensity?: number
  }
  food?: Record<string, { option?: string; other?: string; kcal?: string; protein?: string }>
  water?: string
  steps?: string
  note?: string
}

export interface CheckinData {
  win?: string
  obstacle?: string
  focus?: string
  rating?: number
  questions?: string
  measurements?: Partial<Record<'waist' | 'chest' | 'hips' | 'arms' | 'thighs' | 'bodyFat', string>>
  /** Photo ids sent with this check-in. */
  photos?: Partial<Record<PhotoSlot, string>>
  /** Numbers worked out by the app from the logs, attached at submit time. */
  summary?: Record<string, string | number | null>
}

export interface CheckinView {
  id: string
  kind: 'weekly' | 'monthly'
  periodStart: string
  submittedAt: number
  data: CheckinData
  /** The coach's reply, once they have reviewed it (and the client hasn't re-sent since). */
  review: ReviewView | null
}

export type PhotoView = Omit<PhotoRow, 'fileId'>

export interface TestView {
  id: string
  date: string
  results: { name: string; result: string; unit: string }[]
}

/* ---------- Plans (step 4) ---------- */

export const PLAN_KINDS = ['training', 'nutrition'] as const
export type PlanKind = (typeof PLAN_KINDS)[number]

export interface PlanVersionRow {
  fileId: string
  kind: PlanKind
  version: number
  /** JSON of TrainingPlan or NutritionPlan. */
  data: string
  note: string
  publishedAt: number
  authorId: string
}

export interface TemplateRow {
  id: string
  coachId: string
  kind: PlanKind
  name: string
  data: string
  createdAt: number
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export interface PlanExercise {
  id: string
  name: string
  sets: string
  reps: string
  rest: string
  effort: string
  note: string
  video: string
}

export interface TrainingDay {
  name: string
  rest: boolean
  warmup: string
  exercises: PlanExercise[]
  cardio: string
}

export interface TrainingPlan {
  startDate: string
  weeks: string
  progression: string
  note: string
  days: Record<Weekday, TrainingDay>
}

export interface NutritionTargetsPlan {
  kcal: string
  protein: string
  carbs: string
  fat: string
  fiber: string
  water: string
  steps: string
}

export interface MealOption {
  id: string
  text: string
  kcal: string
  protein: string
}

export interface PlanMeal {
  id: string
  name: string
  options: MealOption[]
}

export interface NutritionPlan {
  targets: NutritionTargetsPlan
  /** How the targets were worked out, shown to the client. */
  basis: string
  meals: PlanMeal[]
  supplements: { id: string; name: string; amount: string; when: string }[]
  guidelines: string
  note: string
}

export interface PublishedPlan {
  version: number
  note: string
  publishedAt: number
  data: unknown
}

export interface MyPlans {
  training: PublishedPlan | null
  nutrition: PublishedPlan | null
  /** Every published change, newest first, for "what changed". */
  history: { kind: PlanKind; version: number; note: string; publishedAt: number }[]
}


/* ---------- Client files (step 3) ---------- */

export const STAGES = ['enquiry', 'counseling', 'payment', 'fitness_test', 'active', 'paused', 'ended'] as const
export type Stage = (typeof STAGES)[number]

export interface FileRow {
  id: string
  coachId: string
  /** Set once the person joins with their invite. */
  userId: string | null
  name: string
  email: string
  phone: string
  source: string
  stage: Stage
  stageSince: number
  /** A "yes" on the health safety check. */
  doctorFlag: boolean
  /** YYYY-MM-DD: the last day coaching is paid for. */
  paidUntil: string | null
  createdAt: number
  endedAt: number | null
  /** Weekly check-in weekday, 0 = Sunday. */
  checkinDay: number
  /** YYYY-MM-DD the 4-week monthly check-ins count from; null = plan start or file start. */
  monthlyAnchor: string | null
  /** When the client asked for their data to be deleted. */
  deleteRequestedAt: number | null
  /** When their health data was erased (on request, or after the retention period). */
  erasedAt: number | null
}

export interface StageEventRow {
  fileId: string
  from: Stage | null
  to: Stage
  at: number
  note: string
  actorId: string
}

export interface ConsentRow {
  fileId: string
  userId: string
  version: string
  lang: string
  coaching: boolean
  health: boolean
  photos: boolean
  adult: boolean
  at: number
  withdrawnAt: number | null
}

export interface NoteRow {
  id: string
  fileId: string
  /** Sealed (encrypted) text. */
  sealed: string
  at: number
  authorId: string
}

export interface PaymentRow {
  id: string
  fileId: string
  /** Whole rupees. */
  amount: number
  /** YYYY-MM-DD */
  paidOn: string
  method: 'upi' | 'bank' | 'cash' | 'other'
  reference: string
  periodStart: string
  periodEnd: string
  note: string
  createdAt: number
}

/** Encrypts intake and notes with a key only the server holds. */
export interface Sealer {
  seal(text: string): Promise<string>
  open(sealed: string): Promise<string>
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
  /** For clients: their consent on record (current wording), or null. */
  consent?: { version: string; photos: boolean } | null
  /** For clients: whether the intake form has been filled in. */
  intakeDone?: boolean
  /** For clients: last paid day, YYYY-MM-DD. */
  activeUntil?: string | null
  /** For clients: when check-ins are due. */
  schedule?: { checkinDay: number; monthlyAnchor: string | null; photos: boolean }
  /** For clients: when they asked for their data to be deleted, if they did. */
  deleteRequestedAt?: number | null
}

export interface FileSummary {
  id: string
  name: string
  email: string
  phone: string
  source: string
  stage: Stage
  stageSince: number
  doctorFlag: boolean
  paidUntil: string | null
  hasAccount: boolean
  consentGiven: boolean
  intakeDone: boolean
  createdAt: number
  checkinDay: number
  monthlyAnchor: string | null
  deleteRequestedAt: number | null
  erasedAt: number | null
  /** When an ended client's data will be erased automatically. */
  eraseDueAt: number | null
}

export interface FileDetail extends FileSummary {
  history: { from: Stage | null; to: Stage; at: number; note: string }[]
  consent: { version: string; at: number; photos: boolean; withdrawnAt: number | null } | null
}

export interface NoteView {
  id: string
  text: string
  at: number
}

export type PaymentView = Omit<PaymentRow, 'fileId'>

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

export function memoryCoachingStore(): CoachingStore & {
  auditLog: AuditRow[]
  raw: { intakes: Map<string, { sealed: string; updatedAt: number }>; notes: NoteRow[]; logs: Map<string, { date: string; sealed: string; updatedAt: number; fileId: string }>; checkins: CheckinRow[]; reviews: ReviewRow[] }
} {
  const users = new Map<string, UserRow>()
  const invites = new Map<string, InviteRow>()
  const auditLog: AuditRow[] = []
  const files = new Map<string, FileRow>()
  const events: StageEventRow[] = []
  const consents: ConsentRow[] = []
  const intakes = new Map<string, { sealed: string; updatedAt: number }>()
  const notes: NoteRow[] = []
  const payments: PaymentRow[] = []
  const drafts = new Map<string, { data: string; updatedAt: number }>()
  const versions: PlanVersionRow[] = []
  const templates = new Map<string, TemplateRow>()
  const logs = new Map<string, { date: string; sealed: string; updatedAt: number; fileId: string }>()
  const checkins: CheckinRow[] = []
  const photos: PhotoRow[] = []
  const tests: TestRow[] = []
  const reviews: ReviewRow[] = []
  const copy = <T>(v: T | undefined) => (v ? { ...v } : null)
  return {
    auditLog,
    raw: { intakes, notes, logs, checkins, reviews },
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
    async createFile(file) {
      if (file.userId && [...files.values()].some((f) => f.userId === file.userId)) throw new Error('user already has a file')
      files.set(file.id, { ...file })
    },
    async getFile(id) {
      return copy(files.get(id))
    },
    async fileForUser(userId) {
      return copy([...files.values()].find((f) => f.userId === userId))
    },
    async listFiles(coachId) {
      return [...files.values()].filter((f) => f.coachId === coachId).map((f) => ({ ...f }))
    },
    async updateFile(id, patch) {
      const file = files.get(id)
      if (!file) return
      if (patch.userId && [...files.values()].some((f) => f.id !== id && f.userId === patch.userId)) throw new Error('user already has a file')
      Object.assign(file, patch)
    },
    async addStageEvent(event) {
      events.push({ ...event })
    },
    async listStageEvents(fileId) {
      return events.filter((e) => e.fileId === fileId).map((e) => ({ ...e }))
    },
    async addConsent(consent) {
      consents.push({ ...consent })
    },
    async latestConsent(fileId) {
      return copy(consents.filter((c) => c.fileId === fileId).at(-1))
    },
    async withdrawConsent(fileId, at) {
      for (const c of consents) if (c.fileId === fileId && c.withdrawnAt === null) c.withdrawnAt = at
    },
    async getIntake(fileId) {
      return copy(intakes.get(fileId))
    },
    async putIntake(fileId, sealed, at) {
      intakes.set(fileId, { sealed, updatedAt: at })
    },
    async addNote(note) {
      notes.push({ ...note })
    },
    async listNotes(fileId) {
      return notes.filter((n) => n.fileId === fileId).map((n) => ({ ...n }))
    },
    async addPayment(payment) {
      payments.push({ ...payment })
    },
    async listPayments(fileId) {
      return payments.filter((p) => p.fileId === fileId).map((p) => ({ ...p }))
    },
    async getDraft(fileId, kind) {
      return copy(drafts.get(`${fileId}:${kind}`))
    },
    async putDraft(fileId, kind, data, at) {
      drafts.set(`${fileId}:${kind}`, { data, updatedAt: at })
    },
    async listVersions(fileId, kind) {
      return versions.filter((v) => v.fileId === fileId && v.kind === kind).map((v) => ({ ...v }))
    },
    async addVersion(row) {
      if (versions.some((v) => v.fileId === row.fileId && v.kind === row.kind && v.version === row.version)) throw new Error('version exists')
      versions.push({ ...row })
    },
    async listTemplates(coachId, kind) {
      return [...templates.values()].filter((t) => t.coachId === coachId && t.kind === kind).map((t) => ({ ...t }))
    },
    async getTemplate(id) {
      return copy(templates.get(id))
    },
    async addTemplate(row) {
      templates.set(row.id, { ...row })
    },
    async deleteTemplate(id) {
      templates.delete(id)
    },
    async getLog(fileId, date) {
      const l = logs.get(`${fileId}:${date}`)
      return l ? { sealed: l.sealed, updatedAt: l.updatedAt } : null
    },
    async putLog(fileId, date, sealed, at) {
      logs.set(`${fileId}:${date}`, { fileId, date, sealed, updatedAt: at })
    },
    async listLogs(fileId, from, to) {
      return [...logs.values()]
        .filter((l) => l.fileId === fileId && l.date >= from && l.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((l) => ({ date: l.date, sealed: l.sealed, updatedAt: l.updatedAt }))
    },
    async upsertCheckin(row) {
      const i = checkins.findIndex((c) => c.fileId === row.fileId && c.kind === row.kind && c.periodStart === row.periodStart)
      if (i >= 0) checkins[i] = { ...row, id: checkins[i].id }
      else checkins.push({ ...row })
    },
    async listCheckins(fileId) {
      return checkins.filter((c) => c.fileId === fileId).map((c) => ({ ...c }))
    },
    async addPhoto(row) {
      photos.push({ ...row })
    },
    async listPhotos(fileId) {
      return photos.filter((p) => p.fileId === fileId).map((p) => ({ ...p }))
    },
    async getPhoto(id) {
      return copy(photos.find((p) => p.id === id))
    },
    async addTest(row) {
      tests.push({ ...row })
    },
    async listTests(fileId) {
      return tests.filter((t) => t.fileId === fileId).map((t) => ({ ...t }))
    },
    async deleteTest(id) {
      const i = tests.findIndex((t) => t.id === id)
      if (i >= 0) tests.splice(i, 1)
    },
    async putReview(row) {
      const i = reviews.findIndex((r) => r.checkinId === row.checkinId)
      if (i >= 0) reviews[i] = { ...row }
      else reviews.push({ ...row })
    },
    async listReviews(fileId) {
      return reviews.filter((r) => r.fileId === fileId).map((r) => ({ ...r }))
    },
    async listAllFiles() {
      return [...files.values()].map((f) => ({ ...f }))
    },
    async eraseFileData(fileId) {
      const drop = <T extends { fileId: string }>(list: T[]) => {
        for (let i = list.length - 1; i >= 0; i--) if (list[i].fileId === fileId) list.splice(i, 1)
      }
      const photoIds = photos.filter((p) => p.fileId === fileId).map((p) => p.id)
      intakes.delete(fileId)
      drop(notes)
      for (const [k, l] of logs) if (l.fileId === fileId) logs.delete(k)
      drop(reviews)
      drop(checkins)
      drop(photos)
      drop(tests)
      drop(versions)
      for (const k of [...drafts.keys()]) if (k.startsWith(`${fileId}:`)) drafts.delete(k)
      return photoIds
    },
    async setUserStatus(id, status) {
      const u = users.get(id)
      if (u) u.status = status
    },
    async deleteOldInvites(expiredBefore) {
      let n = 0
      for (const [id, i] of invites) {
        if (i.usedAt !== null || i.expiresAt >= expiredBefore) continue
        invites.delete(id)
        n++
      }
      return n
    },
  }
}
