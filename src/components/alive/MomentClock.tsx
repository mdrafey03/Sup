import { Check, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Field } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { DEFAULT_MOMENTS, hourOf, MOMENTS, nextMoment, spanLabel, type MomentTimes } from '@/lib/alive'
import { dayIndexOf, weekKeyOf } from '@/lib/dates'
import { hasFoodLogged, hasTraining, num } from '@/lib/metrics'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'

const KEY = 'fittrack-moments'
const R = 150

function readTimes(): MomentTimes {
  try {
    return { ...DEFAULT_MOMENTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MomentTimes>) }
  } catch {
    return DEFAULT_MOMENTS
  }
}

/** Midnight at the bottom, noon at the top. */
const at = (hour: number, r: number) => {
  const a = (hour / 24) * Math.PI * 2 + Math.PI / 2
  return [200 + Math.cos(a) * r, 200 + Math.sin(a) * r] as const
}
const arc = (from: number, to: number) => {
  const [x1, y1] = at(from, R)
  const [x2, y2] = at(to, R)
  return `M${x1} ${y1}A${R} ${R} 0 ${to - from > 12 ? 1 : 0} 1 ${x2} ${y2}`
}

/** Today as one ring, with a light moving round it in real time, and what's still open today. */
export function MomentClock({ member }: { member: Member }) {
  const [now, setNow] = useState(() => new Date())
  const [times, setTimes] = useState(readTimes)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const week = member.weeks[weekKeyOf(now)]
  const day = dayIndexOf(now)
  const f = week?.fitness[day]
  const trained = hasTraining(f)
  const logged = [
    { label: 'Sleep', done: num(f?.sleep) !== null, to: '/fitness' },
    { label: 'Weight', done: num(f?.weight) !== null, to: '/check-in' },
    { label: 'Training', done: trained, to: '/fitness' },
    { label: 'Food', done: hasFoodLogged(week?.nutrition[day]), to: '/nutrition' },
    { label: 'Water', done: num(f?.checkIn?.water) !== null, to: '/check-in' },
  ]
  const count = logged.filter((l) => l.done).length
  const next = nextMoment(times, now)
  const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600
  const [x, y] = at(hour, R)
  const train = hourOf(times.train) ?? 18
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  const save = (key: keyof MomentTimes, value: string) => {
    const nextTimes = { ...times, [key]: value }
    setTimes(nextTimes)
    try {
      localStorage.setItem(KEY, JSON.stringify(nextTimes))
    } catch {
      /* private mode: kept for this visit only */
    }
  }

  return (
    <Panel className="mb-4 grid items-center gap-5 rounded-[26px] p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10 md:p-8">
      <svg viewBox="26 26 348 348" className="mx-auto w-full max-w-[290px]" role="img" aria-label={`${time}. ${spanLabel(next.minutes)} until ${next.label.toLowerCase()}`}>
        <circle cx="200" cy="200" r={R} fill="none" stroke="var(--line-2)" strokeWidth="14" />
        <path d={arc(0, Math.max(0.01, hour))} fill="none" stroke="var(--volt-dim)" strokeWidth="14" strokeLinecap="round" opacity="0.55" />
        {trained && <path d={arc(Math.max(0, train - 0.75), Math.min(23.99, train + 0.75))} fill="none" stroke="var(--volt)" strokeWidth="14" strokeLinecap="round" />}
        {MOMENTS.map(({ key, label, time: fallback }) => {
          const h = hourOf(times[key]) ?? hourOf(fallback)!
          const [cx, cy] = at(h, R)
          const [tx, ty] = at(h, 116)
          return (
            <g key={key}>
              <circle cx={cx} cy={cy} r="4.5" fill={h < hour ? 'var(--background)' : 'var(--foreground)'} />
              <text x={tx} y={ty + 5} textAnchor="middle" fontSize="15" fill={key === next.key ? 'var(--foreground)' : 'var(--muted-foreground)'}>
                {label}
              </text>
            </g>
          )
        })}
        <circle cx={x} cy={y} r="22" fill="var(--volt)" opacity="0.18" />
        <circle cx={x} cy={y} r="10" fill="var(--foreground)" />
        <text x="200" y="216" textAnchor="middle" fontSize="50" fontWeight="500" letterSpacing="-2" fill="var(--foreground)" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {time}
        </text>
      </svg>

      <div className="min-w-0">
        <h2 className="font-display text-[30px] leading-[1.05] font-medium tracking-[-0.03em] tabular-nums md:text-4xl">
          {trained && next.key === 'train' ? 'Your moment. Earned.' : `${spanLabel(next.minutes)} until ${next.label.toLowerCase()}`}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {count === logged.length ? 'Everything is in for today.' : `${count} of ${logged.length} logged today. Tap one to fill it in.`}
        </p>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {logged.map((l) => (
            <li key={l.label}>
              <Link
                to={l.to}
                className={cn(
                  'flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
                  l.done ? 'border-primary/35 text-primary' : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground',
                )}
              >
                {l.done && <Check className="size-3.5" aria-hidden />}
                {l.label}
                {l.done && <span className="sr-only">logged</span>}
              </Link>
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" className="mt-3 -ml-2" aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
          <SlidersHorizontal aria-hidden />
          {editing ? 'Done' : 'Set my times'}
        </Button>
        {editing && (
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {MOMENTS.map(({ key, label }) => (
              <Field key={key} label={label} type="time" value={times[key]} onChange={(v) => save(key, v)} />
            ))}
          </div>
        )}
      </div>
    </Panel>
  )
}
