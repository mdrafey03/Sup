import { Minus, Plus, Timer, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { create } from 'zustand'
import { Button } from '@/components/ui/button'

const KEY = 'fittrack-rest-seconds'
const DEFAULT_REST = 90

function readDefault() {
  try {
    const n = Number(localStorage.getItem(KEY))
    return n >= 15 && n <= 600 ? n : DEFAULT_REST
  } catch {
    return DEFAULT_REST
  }
}

interface RestStore {
  endsAt: number | null
  /** The length the next rest starts with; adjusting a running rest remembers it. */
  seconds: number
  start: () => void
  adjust: (delta: number) => void
  stop: () => void
}

/** Rest between sets: starts when a set (or a superset round) is ticked off. */
export const useRest = create<RestStore>((set, get) => ({
  endsAt: null,
  seconds: readDefault(),
  start: () => set({ endsAt: Date.now() + get().seconds * 1000 }),
  adjust(delta) {
    const seconds = Math.min(600, Math.max(15, get().seconds + delta))
    try {
      localStorage.setItem(KEY, String(seconds))
    } catch {
      // Not remembered; still applies now.
    }
    const endsAt = get().endsAt
    set({ seconds, endsAt: endsAt ? Math.max(Date.now() + 1000, endsAt + delta * 1000) : null })
  },
  stop: () => set({ endsAt: null }),
}))

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Floats above the tab bar while resting; buzzes (where the phone allows) when it's time. */
export function RestTimer() {
  const { endsAt, seconds, adjust, stop } = useRest()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    const tick = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= endsAt) {
        stop()
        navigator.vibrate?.([180, 80, 180])
        toast('Rest over. Next set.', { icon: <Timer className="size-4" /> })
      }
    }, 250)
    return () => clearInterval(tick)
  }, [endsAt, stop])

  const left = endsAt ? endsAt - now : 0
  const pct = endsAt ? Math.max(0, Math.min(1, left / (seconds * 1000))) : 0

  return (
    <AnimatePresence>
      {endsAt && (
        <motion.div
          role="timer"
          aria-live="off"
          aria-label={`Rest, ${clock(left)} left`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="no-print glass-strong fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+76px)] z-40 mx-auto flex max-w-sm items-center gap-2 overflow-hidden rounded-2xl p-2 pl-4 lg:right-6 lg:bottom-6 lg:left-auto lg:mx-0"
        >
          <span aria-hidden className="absolute inset-y-0 left-0 bg-train/15" style={{ width: `${pct * 100}%` }} />
          <Timer className="relative size-4 shrink-0 text-train" aria-hidden />
          <span className="relative mr-auto font-display text-xl font-black tabular-nums">{clock(left)}</span>
          <Button variant="ghost" size="icon-sm" className="relative" aria-label="15 seconds less" onClick={() => adjust(-15)}>
            <Minus aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" className="relative" aria-label="15 seconds more" onClick={() => adjust(15)}>
            <Plus aria-hidden />
          </Button>
          <Button variant="outline" size="sm" className="relative" onClick={stop}>
            <X aria-hidden />
            Skip
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
