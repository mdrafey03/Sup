import { create } from 'zustand'
import type { ClientSummary, InviteCreated, InviteSummary, MeResponse } from '../../coaching-worker/src/protocol'

/**
 * Talks to the coaching server. Only used when the app is built with VITE_COACHING=1;
 * the live personal app never calls it. Each request carries the signed-in person's
 * Clerk login token, and the server decides what they may see.
 */

export const COACHING = import.meta.env.VITE_COACHING === '1'
const BASE = (import.meta.env.VITE_COACHING_API ?? '').replace(/\/$/, '')

export type { ClientSummary, InviteCreated, InviteSummary, MeResponse }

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
export const useSession = create<{ me: MeResponse | null; setMe: (me: MeResponse) => void }>((set) => ({
  me: null,
  setMe: (me) => set({ me }),
}))
