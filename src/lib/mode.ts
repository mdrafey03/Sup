import { create } from 'zustand'

/**
 * Who is using the app and, for the owner, which side they're on.
 *
 * - owner: Rafey. Switches between "My Fit Track" (the personal app, unchanged) and
 *   "Coach" (clients).
 * - client: a coaching client. Sees only the client app, never the switch.
 *
 * Until client accounts exist on the server (step 2), only the owner can sign in, so the
 * role is always "owner" on the live site. Local previews can show the client app with
 * localStorage "fittrack-preview-role" = "client" (development builds only).
 */

export type AppRole = 'owner' | 'client'
export type OwnerView = 'personal' | 'coach'

const VIEW_KEY = 'fittrack-owner-view'
const PREVIEW_KEY = 'fittrack-preview-role'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function initialRole(): AppRole {
  return import.meta.env.DEV && read(PREVIEW_KEY) === 'client' ? 'client' : 'owner'
}

interface ModeStore {
  role: AppRole
  view: OwnerView
  setView: (view: OwnerView) => void
  /** Set from the coaching server's answer after sign-in (coaching builds only). */
  setRole: (role: AppRole) => void
}

export const useMode = create<ModeStore>((set) => ({
  role: initialRole(),
  setRole: (role) => set({ role }),
  view: read(VIEW_KEY) === 'coach' ? 'coach' : 'personal',
  setView: (view) => {
    try {
      localStorage.setItem(VIEW_KEY, view)
    } catch {
      /* private mode: the choice just won't stick */
    }
    // Each side has its own pages, so start the other side at its home page.
    window.location.hash = '#/'
    set({ view })
  },
}))
