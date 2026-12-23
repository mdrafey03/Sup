import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Panel } from '@/components/shared/page'
import { comingMoments, DEFAULT_MOMENTS, MOMENTS, spanLabel, type MomentTimes } from '@/lib/alive'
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

/** A point on the dial: `turn` 0 is 12 o'clock, 0.25 is 3 o'clock. */
const at = (turn: number, r: number) => {
  const a = turn * Math.PI * 2 - Math.PI / 2
  return [200 + Math.cos(a) * r, 200 + Math.sin(a) * r] as const
}

/** The rim from one point clockwise to another; `span` is the share of the dial between them. */
const arc = (from: number, span: number) => {
  const [x1, y1] = at(from, R)
  const [x2, y2] = at(from + span, R)
  return `M${x1} ${y1}A${R} ${R} 0 ${span > 0.5 ? 1 : 0} 1 ${x2} ${y2}`
}

const HALF_DAY = 720
const clockTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

/** The day on a real clock face: each moment sits at its own hour, and the arc is the time left until the next one. */
export function MomentClock({ member }: { member: Member }) {
  const [now, setNow] = useState(() => new Date())
  const [times, setTimes] = useState(readTimes)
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
  const coming = comingMoments(times, now, trained)
  const next = coming[0]
  const seconds = now.getSeconds()
  const minute = now.getMinutes() + seconds / 60
  const hour = (now.getHours() % 12) + minute / 60
  const time = clockTime.format(now)
  // The dial holds twelve hours, so it shows what's coming in the next twelve.
  const onDial = coming.filter((m) => m.minutes < HALF_DAY)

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
      <svg viewBox="26 26 348 348" className="mx-auto w-full max-w-[320px]" role="img" aria-label={`${time}. ${spanLabel(next.minutes)} until ${next.label.toLowerCase()}`}>
        <circle cx="200" cy="200" r={R} fill="none" stroke="var(--line-2)" strokeWidth="12" />
        {Array.from({ length: 60 }, (_, n) => {
          const [x1, y1] = at(n / 60, 138)
          const [x2, y2] = at(n / 60, n % 5 ? 134 : 130)
          return <line key={n} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--foreground)" strokeOpacity={n % 5 ? 0.22 : 0.7} strokeWidth={n % 5 ? 1 : 2} />
        })}
        {Array.from({ length: 12 }, (_, n) => {
          const [x, y] = at((n + 1) / 12, 111)
          return (
            <text key={n} x={x} y={y + 7.5} textAnchor="middle" fontSize="21" fontWeight="500" fill="var(--foreground)" fillOpacity={(n + 1) % 3 ? 0.6 : 1}>
              {n + 1}
            </text>
          )
        })}
        {next.minutes < HALF_DAY && <path d={arc(hour / 12, next.minutes / HALF_DAY)} fill="none" stroke="var(--volt)" strokeWidth="12" strokeLinecap="round" />}
        {onDial.map((m) => {
          const [x, y] = at(hour / 12 + m.minutes / HALF_DAY, R)
          const first = m.key === next.key
          return (
            <g key={m.key}>
              {first && <circle cx={x} cy={y} r="17" fill="var(--volt)" opacity="0.22" />}
              <circle cx={x} cy={y} r={first ? 10 : 5} fill={first ? 'var(--foreground)' : 'var(--volt)'} />
            </g>
          )
        })}
        <g strokeLinecap="round">
          <line x1="200" y1="200" x2={at(hour / 12, 66)[0]} y2={at(hour / 12, 66)[1]} stroke="var(--foreground)" strokeWidth="8" />
          <line x1="200" y1="200" x2={at(minute / 60, 98)[0]} y2={at(minute / 60, 98)[1]} stroke="var(--foreground)" strokeWidth="5" />
          <line x1={at(seconds / 60 + 0.5, 20)[0]} y1={at(seconds / 60 + 0.5, 20)[1]} x2={at(seconds / 60, 122)[0]} y2={at(seconds / 60, 122)[1]} stroke="var(--volt)" strokeWidth="2" />
        </g>
        <circle cx="200" cy="200" r="7" fill="var(--volt)" />
        <circle cx="200" cy="200" r="2.5" fill="var(--background)" />
      </svg>

      <div className="min-w-0">
        <p className="text-sm text-muted-foreground tabular-nums">{time}</p>
        <h2 className="mt-1 font-display text-[30px] leading-[1.05] font-medium tracking-[-0.03em] tabular-nums md:text-4xl">
          {spanLabel(next.minutes)} until {next.label.toLowerCase()}
        </h2>
        {trained && <p className="mt-2 text-sm font-semibold text-primary">Trained today. Your moment. Earned.</p>}

        <ul className="mt-4 divide-y divide-border border-y border-border">
          {MOMENTS.map(({ key, label, time: usual }) => (
            <li key={key}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <span aria-hidden className={cn('size-2 shrink-0 rounded-full', key === next.key ? 'bg-primary' : 'bg-foreground/20')} />
                <span className={cn('flex flex-1 items-center gap-1.5 font-medium', key === next.key && 'text-primary')}>
                  {label}
                  {key === 'train' && trained && <Check className="size-4 text-primary" aria-label="done" />}
                </span>
                <input
                  type="time"
                  aria-label={`${label} time`}
                  value={times[key] || usual}
                  onChange={(e) => e.target.value && save(key, e.target.value)}
                  className="min-h-11 cursor-pointer rounded-lg bg-transparent text-right text-base font-medium tabular-nums [&::-webkit-calendar-picker-indicator]:opacity-60 [&::-webkit-calendar-picker-indicator]:invert"
                />
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Tap a time to change it.</p>

        <p className="mt-5 text-sm text-muted-foreground">
          {count === logged.length ? 'Everything is in for today.' : `${count} of ${logged.length} logged today. Tap one to fill it in.`}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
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
      </div>
    </Panel>
  )
}
