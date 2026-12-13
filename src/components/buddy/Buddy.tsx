import { X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { planFor } from '@/components/daily/MorningPlan'
import { Button } from '@/components/ui/button'
import { buddyMessage, goalHitMessage, useBuddy, type BuddyMessage } from '@/lib/buddy'
import { actualFor, autoTargets, effectiveTarget, reviewDay } from '@/lib/daily'
import { dayIndexOf, todayKey, weekKeyOf } from '@/lib/dates'
import type { DailyTargetKey, Member } from '@/lib/types'
import { useMember } from '@/store/hub'
import { BuddyFigure } from './BuddyFigure'

/** What he'd say right now, from today's real plan and logs (not the week being viewed). */
function currentMessage(member: Member): BuddyMessage {
  const now = new Date()
  const week = weekKeyOf(now)
  const day = dayIndexOf(now)
  const { plan } = planFor(member, week, day)
  const review = reviewDay(member, week, day, plan, false)
  const auto = autoTargets(member, week, day)
  const left = (key: DailyTargetKey) => {
    const target = effectiveTarget(plan, auto, key)
    return target ? target - (actualFor(member, week, day, key) ?? 0) : undefined
  }
  const f = member.weeks[week]?.fitness[day]
  return buddyMessage({
    name: member.name,
    trainer: member.trainer?.name ?? '',
    hour: now.getHours(),
    planSent: Boolean(f?.plan?.sentAt),
    reportSent: Boolean(f?.checkIn?.sentAt),
    review,
    left: { steps: left('steps'), protein: left('protein'), water: left('water') },
  })
}

/** Today's met goals and ticked habits, to spot the moment a new one lands. */
function todaysHits(member: Member) {
  const now = new Date()
  const week = weekKeyOf(now)
  const day = dayIndexOf(now)
  const review = reviewDay(member, week, day, planFor(member, week, day).plan, false)
  const items = [
    ...review.rows.filter((r) => r.status === 'hit').map((r) => ({ key: `t:${r.key}`, label: r.label })),
    ...review.habits.filter((h) => h.done).map((h) => ({ key: `h:${h.label}`, label: h.label })),
  ]
  return { date: todayKey(), items, done: review.done, total: review.total }
}

const HITS = 'fittrack-buddy-hits'
function readHits(): { date: string; keys: string[] } | null {
  try {
    return JSON.parse(localStorage.getItem(HITS) ?? 'null')
  } catch {
    return null
  }
}
function writeHits(h: ReturnType<typeof todaysHits>) {
  try {
    localStorage.setItem(HITS, JSON.stringify({ date: h.date, keys: h.items.map((i) => i.key) }))
  } catch {
    /* ignore */
  }
}

// One visit per 20 minutes, and never the same message twice in one sitting.
const GAP_MS = 20 * 60 * 1000
const LAST = 'fittrack-buddy-last'
const SEEN = 'fittrack-buddy-seen'
const session = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      sessionStorage.setItem(k, v)
    } catch {
      /* ignore */
    }
  },
}

const WALK_S = 2.6
const TALK_MS = 15000
const OFFSTAGE = 240

type Phase = 'off' | 'in' | 'talk' | 'out'

export function BuddyHost() {
  const member = useMember()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const enabled = useBuddy((s) => s.enabled)
  const hiddenOn = useBuddy((s) => s.hiddenOn)
  const summon = useBuddy((s) => s.summon)
  const hideFor = useBuddy((s) => s.hideFor)
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<Phase>('off')
  const [msg, setMsg] = useState<BuddyMessage | null>(null)
  const [bubble, setBubble] = useState(true)
  const memberRef = useRef(member)
  const phaseRef = useRef(phase)
  useEffect(() => {
    memberRef.current = member
    phaseRef.current = phase
  })

  const show = useCallback((force: boolean, given?: BuddyMessage) => {
    if (phaseRef.current !== 'off') return
    const next = given ?? currentMessage(memberRef.current)
    const seen = new Set((session.get(SEEN) ?? '').split(',').filter(Boolean))
    const last = Number(session.get(LAST) ?? 0)
    if (!force && (Date.now() - last < GAP_MS || seen.has(next.id))) return
    seen.add(next.id)
    session.set(SEEN, [...seen].join(','))
    session.set(LAST, String(Date.now()))
    setMsg(next)
    setBubble(true)
    setPhase('in')
  }, [])

  // Pops in a moment after the app opens or the page changes, if it's his turn.
  useEffect(() => {
    if (!enabled || hiddenOn === todayKey()) return
    const t = window.setTimeout(() => show(false), 1800)
    return () => window.clearTimeout(t)
  }, [pathname, enabled, hiddenOn, show])

  // A goal just turned done (steps reached, protein hit, a habit ticked): he dances.
  useEffect(() => {
    const hits = todaysHits(member)
    const stored = readHits()
    writeHits(hits)
    // First look at today (new day or new device): remember, don't celebrate old news.
    if (!stored || stored.date !== hits.date) return
    const fresh = hits.items.filter((h) => !stored.keys.includes(h.key))
    if (!fresh.length || !enabled || hiddenOn === todayKey()) return
    const t = window.setTimeout(() => {
      // If he's mid-visit, the next goal will still get its dance later in the day.
      show(true, goalHitMessage(fresh.map((h) => h.label), hits.done, hits.total, memberRef.current.name))
    }, 700)
    return () => window.clearTimeout(t)
  }, [member, enabled, hiddenOn, show])

  // Settings → "Show him now".
  useEffect(() => {
    if (summon) show(true)
  }, [summon, show])

  // Says his piece, then walks off.
  useEffect(() => {
    if (phase !== 'talk') return
    const t = window.setTimeout(() => setPhase('out'), TALK_MS)
    return () => window.clearTimeout(t)
  }, [phase])

  if (phase === 'off' || !msg) return null
  const talking = phase === 'talk'

  return (
    <div
      className="no-print pointer-events-none fixed right-1 z-[45] bottom-[calc(max(12px,env(safe-area-inset-bottom))+70px)] lg:right-4 lg:bottom-3"
      aria-live="polite"
    >
      <motion.div
        className="relative"
        initial={reduced ? { opacity: 0 } : { x: OFFSTAGE }}
        animate={reduced ? { opacity: phase === 'out' ? 0 : 1 } : { x: phase === 'out' ? OFFSTAGE : 0 }}
        transition={{ duration: reduced ? 0.3 : WALK_S, ease: 'linear' }}
        onAnimationComplete={() => {
          if (phaseRef.current === 'in') setPhase('talk')
          else if (phaseRef.current === 'out') setPhase('off')
        }}
      >
        <AnimatePresence>
          {talking && bubble && (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, scale: 0.85, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              style={{ transformOrigin: 'bottom right' }}
              className="glass-strong pointer-events-auto absolute right-[64px] bottom-[112px] w-[min(250px,calc(100vw-96px))] rounded-2xl rounded-br-md p-3 shadow-xl"
            >
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPhase('out')}
                className="absolute top-1.5 right-1.5 rounded-full p-1 text-muted-foreground hover:bg-accent"
              >
                <X className="size-3.5" aria-hidden />
              </button>
              <p className="pr-5 text-sm leading-snug font-semibold">{msg.text}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {msg.action && (
                  <Button
                    size="sm"
                    onClick={() => {
                      navigate(msg.action!.to)
                      setPhase('out')
                    }}
                  >
                    {msg.action.label}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    hideFor(todayKey())
                    setPhase('out')
                  }}
                >
                  Hide for today
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button
          type="button"
          aria-label={talking ? 'Show or hide what he said' : 'Fit Track buddy'}
          onClick={() => talking && setBubble((b) => !b)}
          className="pointer-events-auto block w-[88px] drop-shadow-[0_10px_14px_rgba(0,0,0,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <BuddyFigure pose={talking ? msg.pose : 'walk'} className="block h-auto w-full" />
        </button>
      </motion.div>
    </div>
  )
}
