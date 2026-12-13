import { create } from 'zustand'
import type { DayReview } from './daily'

/**
 * The cartoon buddy: what he says and how he stands, worked out from today's real
 * numbers and the time of day. Pure, so it's tested without the screen.
 */

export type BuddyPose = 'idle' | 'walk' | 'wave' | 'cheer' | 'dance' | 'point' | 'watch' | 'sleepy' | 'proud'

export interface BuddyMessage {
  /** Same id = same message; used to avoid repeating it in one sitting. */
  id: string
  pose: BuddyPose
  text: string
  action?: { label: string; to: string }
}

export interface BuddyInput {
  name: string
  trainer: string
  /** 0–23, local time. */
  hour: number
  planSent: boolean
  reportSent: boolean
  review: DayReview
  /** What's still left today for each target; 0 or less means done. */
  left: { steps?: number; protein?: number; water?: number }
}

const first = (name: string) => name.trim().split(/\s+/)[0] || 'there'
const n = (v: number) => Math.round(v).toLocaleString('en-IN')

export function buddyMessage(i: BuddyInput): BuddyMessage {
  const who = first(i.name)
  const trainer = i.trainer.trim() || 'your trainer'
  const { done, total } = i.review
  const checkIn = (label: string) => ({ label, to: '/check-in' })

  if (i.hour >= 23 || i.hour < 5)
    return i.reportSent
      ? { id: 'sleep', pose: 'sleepy', text: `Report's in. Lights out now, ${who}. Sleep is where today's work pays off.` }
      : { id: 'sleep-report', pose: 'sleepy', text: `It's late. Send today's report to ${trainer}, then straight to bed.`, action: checkIn('Send report') }

  if (i.hour < 11 && !i.planSent)
    return { id: 'plan', pose: 'wave', text: `Good morning, ${who}! Send today's plan to ${trainer} and let's get going.`, action: checkIn('Send plan') }

  if (total > 0 && done === total)
    return { id: 'all-done', pose: 'dance', text: `${done} of ${total}. Every goal done today. You did great! 🔥` }

  if (i.hour >= 20 && !i.reportSent)
    return { id: 'report', pose: 'watch', text: `It's ${i.hour > 12 ? i.hour - 12 : i.hour} pm. Time to send today's report to ${trainer}.`, action: checkIn('Open report') }

  const steps = i.left.steps ?? 0
  if (i.hour >= 12 && steps >= 500)
    return { id: 'steps', pose: 'point', text: `${n(steps)} steps to go. A ${Math.ceil(steps / 110)}-minute walk gets you there.` }

  const protein = i.left.protein ?? 0
  if (i.hour >= 14 && protein >= 15)
    return { id: 'protein', pose: 'point', text: `Protein is ${n(protein)} g short. A shake or some eggs closes the gap.` }

  const water = i.left.water ?? 0
  if (i.hour >= 12 && water >= 0.5)
    return { id: 'water', pose: 'idle', text: `Drink up: ${Math.round(water * 10) / 10} L of water left for today.` }

  if (total > 0 && done / total >= 0.5)
    return { id: 'half', pose: 'proud', text: `${done} of ${total} done. Keep it going, ${who}!` }

  return { id: 'default', pose: 'wave', text: `You've got this, ${who}. One goal at a time.` }
}

/**
 * A goal just flipped to done: he dances. `labels` are the goals newly met
 * (targets or habits), in the order they appear.
 */
export function goalHitMessage(labels: string[], done: number, total: number, name: string): BuddyMessage {
  const what = labels.length === 1 ? `${labels[0]}, done!` : `${labels.length} goals done!`
  if (total > 0 && done >= total)
    return { id: `hit-all-${done}`, pose: 'dance', text: `${done} of ${total}. Every goal done today. You did great, ${first(name)}! 🔥` }
  return { id: `hit-${labels.join('|')}`, pose: 'dance', text: `${what} 🎉 ${done} of ${total} goals done.` }
}

/* ---------- On/off and "hide for today", kept on this device ---------- */

const ENABLED = 'fittrack-buddy'
const HIDDEN = 'fittrack-buddy-hidden'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode: fine, it just won't stick */
  }
}

interface BuddyStore {
  enabled: boolean
  /** Date key the buddy was hidden for, if any. */
  hiddenOn: string | null
  /** Bumped to make him appear right now (Settings "Show him now"). */
  summon: number
  setEnabled: (on: boolean) => void
  hideFor: (dateKey: string | null) => void
  call: () => void
}

export const useBuddy = create<BuddyStore>((set) => ({
  enabled: read(ENABLED) !== 'off',
  hiddenOn: read(HIDDEN),
  summon: 0,
  setEnabled: (on) => {
    write(ENABLED, on ? 'on' : 'off')
    set({ enabled: on })
  },
  hideFor: (dateKey) => {
    write(HIDDEN, dateKey ?? '')
    set({ hiddenOn: dateKey })
  },
  call: () => set((s) => ({ summon: s.summon + 1, enabled: true, hiddenOn: null })),
}))
