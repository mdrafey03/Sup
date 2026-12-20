import { create } from 'zustand'
import type { CheckinData, CheckinView, ClientSummary, DailyLogData, FileDetail, FileSummary, InviteCreated, InviteSummary, MeResponse, MyPlans, NoteView, NutritionPlan, PaymentView, PhotoSlot, PhotoView, PlanKind, PublishedPlan, Stage, TestView, TrainingPlan } from '../../coaching-worker/src/protocol'
export { CONSENT_VERSION } from '../../coaching-worker/src/files'
export { STAGES, WEEKDAYS } from '../../coaching-worker/src/protocol'
import type { BoardRow } from '../../coaching-worker/src/shared/board'
import type { ReviewQueueItem } from '../../coaching-worker/src/reviews'
import type { ReviewView } from '../../coaching-worker/src/protocol'
export type { BoardFlag, BoardRow } from '../../coaching-worker/src/shared/board'
export type { ReviewQueueItem, ReviewView }

/**
 * Talks to the coaching server. Only used when the app is built with VITE_COACHING=1;
 * the live personal app never calls it. Each request carries the signed-in person's
 * Clerk login token, and the server decides what they may see.
 */

export const COACHING = import.meta.env.VITE_COACHING === '1'
const BASE = (import.meta.env.VITE_COACHING_API ?? '').replace(/\/$/, '')

export type { CheckinData, CheckinView, DailyLogData, PhotoSlot, PhotoView, TestView }
export type { ClientSummary, FileDetail, FileSummary, InviteCreated, InviteSummary, MeResponse, MyPlans, NoteView, NutritionPlan, PaymentView, PlanKind, PublishedPlan, Stage, TrainingPlan }

export interface PlanTemplate {
  id: string
  kind: PlanKind
  name: string
  createdAt: number
  data: unknown
}

/** The intake answers: sections of free text and choices, plus the 7 yes/no health questions. */
export type IntakeData = Record<string, Record<string, string | number | boolean | undefined>>

export class CoachingApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

interface ClerkGlobal {
  session?: { getToken(): Promise<string | null> } | null
}

async function token() {
  const clerk = (window as unknown as { Clerk?: ClerkGlobal }).Clerk
  const t = await clerk?.session?.getToken()
  if (!t) throw new CoachingApiError(401, 'signed_out')
  return t
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await token()}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof CoachingApiError) throw error
    throw new CoachingApiError(0, 'offline')
  }
  const text = await res.text()
  const data: unknown = text ? JSON.parse(text) : null
  if (!res.ok) throw new CoachingApiError(res.status, (data as { error?: string } | null)?.error ?? 'server')
  return data as T
}

export const coachingApi = {
  me: () => request<MeResponse>('GET', '/v1/me'),
  join: (code: string) => request<MeResponse>('POST', '/v1/join', { code }),
  clients: () => request<ClientSummary[]>('GET', '/v1/clients'),
  invites: () => request<InviteSummary[]>('GET', '/v1/invites'),
  invite: (name: string, email: string) => request<InviteCreated>('POST', '/v1/invites', { name, email }),
  revokeInvite: (id: string) => request<null>('DELETE', `/v1/invites/${encodeURIComponent(id)}`),

  /* Client: their own file */
  consent: (body: { version: string; lang: string; coaching: boolean; health: boolean; photos: boolean; adult: boolean }) => request<{ ok: true }>('POST', '/v1/me/consent', body),
  withdrawConsent: () => request<{ ok: true }>('POST', '/v1/me/consent/withdraw'),
  myIntake: () => request<{ data: IntakeData | null; updatedAt: number | null }>('GET', '/v1/me/intake'),
  saveMyIntake: (data: IntakeData) => request<{ ok: true }>('PUT', '/v1/me/intake', { data }),

  /* Coach: client files */
  files: () => request<FileSummary[]>('GET', '/v1/files'),
  addFile: (body: { name: string; email?: string; phone?: string; source?: string; note?: string }) => request<FileSummary>('POST', '/v1/files', body),
  file: (id: string) => request<FileDetail>('GET', `/v1/files/${encodeURIComponent(id)}`),
  moveStage: (id: string, stage: Stage, note: string) => request<FileSummary>('POST', `/v1/files/${encodeURIComponent(id)}/stage`, { stage, note }),
  inviteFile: (fileId: string) => request<InviteCreated>('POST', '/v1/invites', { fileId }),
  fileIntake: (id: string) => request<{ data: IntakeData | null; updatedAt: number | null }>('GET', `/v1/files/${encodeURIComponent(id)}/intake`),
  notes: (id: string) => request<NoteView[]>('GET', `/v1/files/${encodeURIComponent(id)}/notes`),
  addNote: (id: string, text: string) => request<NoteView>('POST', `/v1/files/${encodeURIComponent(id)}/notes`, { text }),
  payments: (id: string) => request<PaymentView[]>('GET', `/v1/files/${encodeURIComponent(id)}/payments`),
  addPayment: (id: string, body: Omit<PaymentView, 'id' | 'createdAt'>) => request<PaymentView>('POST', `/v1/files/${encodeURIComponent(id)}/payments`, body),

  /* Plans */
  draft: (id: string, kind: PlanKind) => request<{ data: unknown; updatedAt: number | null; fromVersion: number | null }>('GET', `/v1/files/${encodeURIComponent(id)}/plans/${kind}/draft`),
  saveDraft: (id: string, kind: PlanKind, data: unknown) => request<{ ok: true }>('PUT', `/v1/files/${encodeURIComponent(id)}/plans/${kind}/draft`, { data }),
  publish: (id: string, kind: PlanKind, note: string) => request<{ version: number }>('POST', `/v1/files/${encodeURIComponent(id)}/plans/${kind}/publish`, { note }),
  versions: (id: string, kind: PlanKind) => request<PublishedPlan[]>('GET', `/v1/files/${encodeURIComponent(id)}/plans/${kind}/versions`),
  templates: (kind: PlanKind) => request<PlanTemplate[]>('GET', `/v1/templates?kind=${kind}`),
  addTemplate: (kind: PlanKind, name: string, data: unknown) => request<{ id: string }>('POST', '/v1/templates', { kind, name, data }),
  deleteTemplate: (id: string) => request<null>('DELETE', `/v1/templates/${encodeURIComponent(id)}`),
  myPlans: () => request<MyPlans>('GET', '/v1/me/plans'),

  /* Logs, check-ins, photos, tests */
  myLogs: (from: string, to: string) => request<{ date: string; updatedAt: number; data: DailyLogData }[]>('GET', `/v1/me/logs?from=${from}&to=${to}`),
  saveLog: (date: string, data: DailyLogData) => request<{ ok: true }>('PUT', `/v1/me/logs/${date}`, { data }),
  myCheckins: () => request<CheckinView[]>('GET', '/v1/me/checkins'),
  sendCheckin: (kind: 'weekly' | 'monthly', periodStart: string, data: CheckinData) => request<{ ok: true }>('POST', '/v1/me/checkins', { kind, periodStart, data }),
  myPhotos: () => request<PhotoView[]>('GET', '/v1/me/photos'),
  uploadPhoto: (slot: PhotoSlot, takenOn: string, blob: Blob) => upload<PhotoView>('/v1/me/photos', blob, { 'X-Slot': slot, 'X-Taken-On': takenOn }),
  myTests: () => request<TestView[]>('GET', '/v1/me/tests'),
  fileLogs: (id: string, from: string, to: string) => request<{ date: string; updatedAt: number; data: DailyLogData }[]>('GET', `/v1/files/${encodeURIComponent(id)}/logs?from=${from}&to=${to}`),
  fileCheckins: (id: string) => request<CheckinView[]>('GET', `/v1/files/${encodeURIComponent(id)}/checkins`),
  filePhotos: (id: string) => request<PhotoView[]>('GET', `/v1/files/${encodeURIComponent(id)}/photos`),
  exportMyData: () => download('/v1/me/export'),
  requestDelete: () => request<{ deleteRequestedAt: number }>('POST', '/v1/me/delete-request'),
  eraseFile: (id: string, confirm: string) => request<{ erasedAt: number; photos: number }>('POST', `/v1/files/${encodeURIComponent(id)}/erase`, { confirm }),
  board: (today: string) => request<{ today: string; rows: BoardRow[]; upcomingErase: { fileId: string; name: string; on: number }[] }>('GET', `/v1/board?today=${today}`),
  reviews: () => request<ReviewQueueItem[]>('GET', '/v1/reviews'),
  reviewCheckin: (fileId: string, checkinId: string, text: string) =>
    request<ReviewView>('POST', `/v1/files/${encodeURIComponent(fileId)}/checkins/${encodeURIComponent(checkinId)}/review`, { text }),
  fileTests: (id: string) => request<TestView[]>('GET', `/v1/files/${encodeURIComponent(id)}/tests`),
  addTest: (id: string, date: string, results: TestView['results']) => request<TestView>('POST', `/v1/files/${encodeURIComponent(id)}/tests`, { date, results }),
  deleteTest: (id: string, testId: string) => request<null>('DELETE', `/v1/files/${encodeURIComponent(id)}/tests/${encodeURIComponent(testId)}`),
  setSchedule: (id: string, checkinDay: number, monthlyAnchor: string | null) => request<{ checkinDay: number }>('POST', `/v1/files/${encodeURIComponent(id)}/schedule`, { checkinDay, monthlyAnchor }),
  /** A photo as a local object URL (the request carries the login, so <img src> can't). */
  photoUrl: async (photoId: string) => URL.createObjectURL(await download(`/v1/photos/${encodeURIComponent(photoId)}`)),
}

async function upload<T>(path: string, blob: Blob, extra: Record<string, string>): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': blob.type, ...extra }, body: blob })
  } catch (error) {
    if (error instanceof CoachingApiError) throw error
    throw new CoachingApiError(0, 'offline')
  }
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new CoachingApiError(res.status, (data as { error?: string } | null)?.error ?? 'server')
  return data as T
}

async function download(path: string): Promise<Blob> {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${await token()}` } }).catch(() => {
    throw new CoachingApiError(0, 'offline')
  })
  if (!res.ok) throw new CoachingApiError(res.status, 'server')
  return res.blob()
}

/** Plain-language messages for the server's answers. */
export function coachingErrorMessage(error: unknown) {
  const code = error instanceof CoachingApiError ? error.code : 'server'
  return (
    {
      offline: 'Can’t reach the server. Check your internet and try again.',
      signed_out: 'You’ve been signed out. Sign in again.',
      invite_invalid: 'This invite link is no longer valid. Ask your coach for a new one.',
      invite_email_mismatch: 'This invite was sent to a different email. Sign in with the email your coach invited.',
      already_member: 'You’re already linked to a coach.',
      consent_required: 'Please give consent first.',
      consent_outdated: 'The consent wording has changed. Please read and agree again.',
      too_large: 'That’s too much text. Please shorten it.',
      no_draft: 'Save a draft first, then publish.',
      log_locked: 'Only today and yesterday can be changed.',
      confirm_name: 'Type the client’s name exactly as shown to confirm.',
      too_many: 'Too many requests. Wait a minute and try again.',
      photo_consent_required: 'Photos are off: you didn’t allow photos in your consent.',
      no_access: 'This account doesn’t have access yet.',
      bad_request: 'Please check the details and try again.',
    }[code] ?? 'Something went wrong. Please try again.'
  )
}

/* ---------- Invite code from the link, kept through sign-up ---------- */

const JOIN_KEY = 'fittrack-join-code'

/** Saves the code from a #/join/<code> link before sign-up's own steps change the address. */
export function captureJoinCode() {
  const match = window.location.hash.match(/^#\/join\/([\w-]{10,200})/)
  if (match) {
    try {
      sessionStorage.setItem(JOIN_KEY, match[1])
    } catch {
      /* ignore */
    }
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }
}

export const pendingJoinCode = () => {
  try {
    return sessionStorage.getItem(JOIN_KEY)
  } catch {
    return null
  }
}

export const clearJoinCode = () => {
  try {
    sessionStorage.removeItem(JOIN_KEY)
  } catch {
    /* ignore */
  }
}

/** The signed-in person, as the coaching server sees them. */
export const useSession = create<{ me: MeResponse | null; setMe: (me: MeResponse) => void; refresh: () => Promise<void> }>((set) => ({
  me: null,
  setMe: (me) => set({ me }),
  refresh: async () => set({ me: await coachingApi.me() }),
}))
