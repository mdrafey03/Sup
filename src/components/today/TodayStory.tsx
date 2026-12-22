import { ArrowUpRight, Check, Dumbbell } from 'lucide-react'
import { Suspense, lazy, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FitLine, RollingNumber } from '@/components/motion/motion'
import { Accented } from '@/components/shared/page'
import { buttonVariants } from '@/components/ui/button'
import { reviewDay } from '@/lib/daily'
import { dayIndexOf, formatDayMonth, fromDateKey, greeting, mondayOf, toDateKey, todayKey, weekKeyOf } from '@/lib/dates'
import { dayMacros } from '@/lib/metrics'
import { muscleLevels, muscleVolume } from '@/lib/muscles'
import { allDays, average, bodyFatRoad, coverStory, lastDays, latestSession, liftRows, roadProgress, type LiftRow } from '@/lib/today-story'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'

/** The redesigned top of Today: cover line, body scan, stats, road to the goal, plan, lifts. */

const BodyScan = lazy(() => import('./BodyScan'))

const kg = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} kg`
const hm = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}
const daysAgo = (date: string, today: string) => {
  const d = Math.round((fromDateKey(today).getTime() - fromDateKey(date).getTime()) / 86_400_000)
  if (d <= 0) return 'Today'
  if (d === 1) return 'Yesterday'
  if (d < 14) return `${d} days ago`
  return `${Math.round(d / 7)} wk ago`
}

function Sentence({ story, today }: { story: ReturnType<typeof coverStory>; today: string }) {
  const { lift, sleep, recovery, session } = story
  if (!session || !lift)
    return <>Log your first session in Train and this space tells its story: today’s lift against last time, with the sleep you had before it.</>
  const vs =
    lift.change === null
      ? ', the first time logged at these reps.'
      : lift.change > 0
        ? `, up from ${kg(lift.top.w - lift.change)} last time at the same reps.`
        : lift.change === 0
          ? ', the same as last time at these reps.'
          : `, ${kg(-lift.change)} under last time at these reps.`
  return (
    <>
      <strong className="font-medium text-foreground">
        {lift.name} · {kg(lift.top.w)} for {lift.top.r} reps
      </strong>
      {vs}
      {sleep !== null && (
        <>
          {' '}
          You slept <strong className="font-medium text-foreground">{hm(sleep)}</strong>
          {recovery !== null && (
            <>
              {' '}
              and recovered <strong className="font-medium text-foreground">{Math.round(recovery)}%</strong>
            </>
          )}{' '}
          before {story.isToday ? 'this session' : `that session (${daysAgo(session.date, today).toLowerCase()})`}.
        </>
      )}
    </>
  )
}

export function TodayHero({ member }: { member: Member }) {
  const today = todayKey()
  const days = useMemo(() => allDays(member), [member])
  const story = useMemo(() => coverStory(days, today, greeting()), [days, today])
  const road = useMemo(() => bodyFatRoad(member, today), [member, today])
  const [range, setRange] = useState<'week' | 'today'>('week')
  const levels = useMemo(() => {
    const from = range === 'week' ? toDateKey(mondayOf(fromDateKey(today))) : today
    return muscleLevels(muscleVolume(days, from, today))
  }, [days, range, today])
  const firstName = member.name.trim().split(/\s+/)[0] || 'there'
  const lastSession = story.session
  const sets = lastSession?.fitness?.strength.reduce((n, e) => n + e.sets.filter((s) => Number(s.r) > 0).length, 0) ?? 0

  return (
    <section
      aria-label="Today"
      className="relative mb-4 grid overflow-hidden rounded-[26px] border border-border md:min-h-[470px] md:grid-cols-[1.05fr_0.95fr]"
      style={{ background: 'radial-gradient(700px 420px at 72% 50%, rgb(140 220 160 / 0.10), transparent 65%), linear-gradient(180deg, #0c1611, #08100c)' }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse at 70% 50%, #000 20%, transparent 70%)',
        }}
      />
      <div className="relative z-10 flex flex-col p-6 md:p-11">
        <p className="eyebrow flex items-center gap-2.5">
          <span aria-hidden className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_var(--volt)]" />
          {[member.whoop ? 'Strong × WHOOP' : null, road ? `Day ${road.day} of the road to ${road.goal}%` : formatDayMonth(fromDateKey(today))].filter(Boolean).join(' · ')}
        </p>
        <h1 className="mt-6 font-display text-[56px] leading-[0.92] font-semibold tracking-[-0.045em] md:text-[84px]">
          {story.title},
          <span className="serif-accent block text-[62px] md:text-[92px]">{firstName}.</span>
        </h1>
        <p className="mt-5 max-w-[470px] text-[15px] leading-relaxed text-muted-foreground">
          <Sentence story={story} today={today} />
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link to="/fitness" className={buttonVariants()}>
            <Dumbbell aria-hidden />
            {story.isToday ? 'Open today’s session' : 'Log a session'}
          </Link>
          <Link to="/check-in" className={buttonVariants({ variant: 'outline' })}>
            Today’s plan
            <ArrowUpRight aria-hidden />
          </Link>
        </div>
        {lastSession && (
          <p className="label-mono mt-auto flex gap-3 pt-6">
            <span>{daysAgo(lastSession.date, today)}</span>
            <span>/</span>
            <span>
              {sets} sets{lastSession.fitness?.minutes ? ` · ${lastSession.fitness.minutes} min` : ''}
            </span>
          </p>
        )}
      </div>

      <div className="relative z-0 h-[400px] md:h-auto">
        <div className="absolute top-6 left-6 z-10 grid gap-2.5 md:top-9 md:left-2">
          {[
            ['Trained hard', 'bg-primary'],
            ['Worked', 'bg-[var(--volt-dim)] opacity-70'],
            ['Rested', 'bg-muted-foreground opacity-50'],
          ].map(([label, tone]) => (
            <span key={label} className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <i aria-hidden className={cn('h-px w-5', tone)} />
              {label}
            </span>
          ))}
        </div>
        <Suspense fallback={null}>
          <BodyScan levels={levels} className="absolute inset-0 size-full touch-pan-y" />
        </Suspense>
        <div role="group" aria-label="Show muscles trained" className="absolute right-5 bottom-5 z-10 flex rounded-full border border-[var(--line-2)] bg-[rgb(10_18_14/0.8)] p-[3px]">
          {(['week', 'today'] as const).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={cn('rounded-full px-3 py-1.5 text-xs font-medium', range === r ? 'bg-foreground text-background' : 'text-muted-foreground')}
            >
              {r === 'week' ? 'This week' : 'Today'}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function Bars({ values, unitMax }: { values: (number | null)[]; unitMax: number }) {
  const last = values.length - 1
  return (
    <div aria-hidden className="mt-3 flex h-[26px] items-end gap-[3px]">
      {values.map((v, i) => (
        <span
          key={i}
          className={cn('flex-1 rounded-[2px]', v === null ? 'bg-[var(--line-2)] opacity-40' : i === last ? 'bg-primary' : i === last - 1 ? 'bg-[var(--volt-dim)]' : 'bg-[var(--line-2)]')}
          style={{ height: `${v === null ? 18 : Math.max(14, Math.min(100, (v / unitMax) * 100))}%` }}
        />
      ))}
    </div>
  )
}

function Stat({ label, tag, children }: { label: string; tag: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-[18px] p-[18px_20px]">
      <div className="flex items-center justify-between">
        <span className="label-mono">{label}</span>
        <span className="label-mono">{tag}</span>
      </div>
      {children}
    </div>
  )
}

const Big = ({ children }: { children: React.ReactNode }) => (
  <FitLine className="mt-3.5 font-display text-[40px] leading-none font-medium tracking-[-0.03em] tabular-nums">{children}</FitLine>
)
const Roll = ({ n }: { n: number }) => <RollingNumber text={n.toLocaleString('en-IN')} />
const Small = ({ children }: { children: React.ReactNode }) => <small className="ml-1 text-[15px] font-normal tracking-normal text-muted-foreground">{children}</small>

export function TodayStats({ member }: { member: Member }) {
  const today = todayKey()
  const days = allDays(member)
  const recovery = lastDays(days, today, 7, 'recovery')
  const sleep = lastDays(days, today, 7, 'sleep')
  const recToday = recovery.at(-1) ?? recovery.at(-2) ?? null
  const recAvg = average(recovery.slice(0, -1))
  const sleepToday = sleep.at(-1) ?? null
  const road = bodyFatRoad(member, today)
  const week = weekKeyOf()
  const day = dayIndexOf()
  const plan = member.weeks[week]?.fitness[day]?.plan
  const protein = Math.round(dayMacros(member.weeks[week]?.nutrition[day]).pro)
  const proteinTarget = plan ? parseFloat(reviewDay(member, week, day, plan, false).rows.find((r) => r.key === 'protein')?.target ?? '') || null : null
  const quality = member.weeks[week]?.fitness[day]?.checkIn?.ratings.sleepQuality

  return (
    <section aria-label="Today in numbers" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Recovery" tag={member.whoop ? 'WHOOP' : 'Today'}>
        <Big>{recToday === null ? '—' : <><Roll n={Math.round(recToday)} /><Small>/100</Small></>}</Big>
        <Bars values={recovery} unitMax={100} />
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          {recToday !== null && recAvg !== null ? (
            <>
              <span className={recToday >= recAvg ? 'text-primary' : 'text-warning'}>
                {recToday >= recAvg ? '+' : '−'}
                {Math.abs(Math.round(recToday - recAvg))}
              </span>{' '}
              on your 7-day average
            </>
          ) : (
            'Connect WHOOP in Settings to fill this in'
          )}
        </p>
      </Stat>
      <Stat label="Sleep" tag="Last night">
        <Big>
          {sleepToday === null ? '—' : (
            <>
              <Roll n={Math.floor(sleepToday)} />
              <Small>h</Small> <RollingNumber text={String(Math.round((sleepToday % 1) * 60)).padStart(2, '0')} />
              <Small>m</Small>
            </>
          )}
        </Big>
        <Bars values={sleep} unitMax={9} />
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          {quality ? `Quality ${quality}/10 · ` : ''}
          {average(sleep) !== null ? `7-day average ${hm(average(sleep)!)}` : 'No sleep logged this week'}
        </p>
      </Stat>
      <Stat label="Body fat" tag="Latest">
        <Big>{road ? <><RollingNumber text={String(road.current)} /><Small>%</Small></> : '—'}</Big>
        {road ? (
          <>
            <div className="relative mt-3.5 h-[18px]" aria-hidden>
              <span className="absolute inset-x-0 top-2 h-0.5 rounded bg-[var(--line-2)]" />
              <span className="absolute top-2 left-0 h-0.5 rounded bg-gradient-to-r from-[var(--volt-dim)] to-primary" style={{ width: `${roadProgress(road) * 100}%` }} />
              <span
                className="absolute top-[3px] size-3 rounded-full bg-primary shadow-[0_0_0_4px_rgb(200_242_106/0.15)]"
                style={{ left: `calc(${roadProgress(road) * 100}% - 6px)` }}
              />
            </div>
            <div className="mt-1 flex justify-between">
              <span className="label-mono">{road.start}%</span>
              <span className="label-mono">{road.goal}% goal</span>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[12.5px] text-muted-foreground">Add a body-fat reading in Body log</p>
        )}
      </Stat>
      <Stat label="Protein" tag="Today">
        <Big>
          <Roll n={protein} />
          {proteinTarget ? <Small>/ {proteinTarget} g</Small> : <Small>g</Small>}
        </Big>
        <div className="mt-4 h-1 overflow-hidden rounded bg-[var(--line-2)]" aria-hidden>
          <b className="block h-full bg-primary" style={{ width: `${proteinTarget ? Math.min(100, (protein / proteinTarget) * 100) : 0}%` }} />
        </div>
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          {proteinTarget ? (protein >= proteinTarget ? 'Target reached' : `${proteinTarget - protein} g to go`) : 'Set a protein target in Daily'}
        </p>
      </Stat>
    </section>
  )
}

export function RoadCard({ member }: { member: Member }) {
  const today = todayKey()
  const road = bodyFatRoad(member, today)
  if (!road || road.points.length < 2)
    return (
      <div className="glass rounded-[18px] p-5">
        <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">
          <Accented text={`Road to ${road?.goal ?? 12}%`} />
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">Two body-fat readings in Body log start the line and the forecast.</p>
      </div>
    )
  const W = 700
  const H = 220
  const hi = Math.max(road.start, road.current) + 0.5
  const lo = Math.min(road.goal, road.current) - 0.5
  const t0 = fromDateKey(road.points[0].date).getTime()
  const end = road.forecast ? fromDateKey(road.forecast).getTime() : fromDateKey(road.points.at(-1)!.date).getTime()
  const span = Math.max(1, end - t0)
  const x = (date: string) => ((fromDateKey(date).getTime() - t0) / span) * (W - 20)
  const y = (bf: number) => 12 + ((hi - bf) / (hi - lo)) * (H - 24)
  const line = road.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.bf).toFixed(1)}`).join(' ')
  const last = road.points.at(-1)!
  const lx = x(last.date)
  const ly = y(last.bf)

  return (
    <div className="glass rounded-[18px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">
          <Accented text={`Road to ${road.goal}%`} />
        </h2>
        <span className="label-mono">Weekly · body fat</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-2.5 h-[200px] w-full" role="img" aria-label={`Body fat from ${road.start}% to ${road.current}%, goal ${road.goal}%`}>
        <defs>
          <linearGradient id="road-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#c8f26a" stopOpacity=".26" />
            <stop offset="1" stopColor="#c8f26a" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={y(road.goal)} y2={y(road.goal)} stroke="#6f8076" strokeDasharray="4 6" />
        <path d={`${line} L${lx} ${H} L0 ${H} Z`} fill="url(#road-fill)" />
        <path d={line} fill="none" stroke="#c8f26a" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {road.forecast && <path d={`M${lx} ${ly} L${x(road.forecast)} ${y(road.goal)}`} stroke="#c8f26a" strokeWidth="2" strokeDasharray="3 6" opacity=".55" vectorEffect="non-scaling-stroke" />}
        <circle cx={lx} cy={ly} r="6" fill="#c8f26a" />
      </svg>
      <div className="mt-1 flex justify-between">
        <span className="label-mono">{road.start}% · {formatDayMonth(fromDateKey(road.points[0].date))}</span>
        <span className="label-mono">Goal {road.goal}%</span>
      </div>
      <p className="mt-2 text-[12.5px] text-muted-foreground">
        {road.start > road.current ? `Down ${(road.start - road.current).toFixed(1)} points in ${road.day} days. ` : ''}
        {road.forecast ? (
          <>
            At this pace you reach {road.goal}% around{' '}
            <span className="text-primary">{fromDateKey(road.forecast).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</span>.
          </>
        ) : (
          'The forecast appears once the trend is heading down.'
        )}
      </p>
    </div>
  )
}

export function PlanCard({ member }: { member: Member }) {
  const week = weekKeyOf()
  const day = dayIndexOf()
  const plan = member.weeks[week]?.fitness[day]?.plan
  const review = plan ? reviewDay(member, week, day, plan, false) : null
  const items = review
    ? [
        ...review.rows.map((r) => ({ label: r.label, value: r.actual ? `${r.actual}${r.target ? ` / ${r.target}` : ''}` : r.target, done: r.status === 'hit' })),
        ...review.habits.map((h) => ({ label: h.label, value: '', done: !!h.done })),
      ]
    : []
  return (
    <div className="glass rounded-[18px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">
          <Accented text="Today’s plan" />
        </h2>
        {review && (
          <span className="label-mono">
            {review.done} of {review.total}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No plan for today yet.{' '}
          <Link to="/check-in" className="text-primary hover:underline">
            Set this morning’s plan
          </Link>
        </p>
      ) : (
        <ul className="mt-2">
          {items.map((it) => (
            <li key={it.label} className={cn('grid grid-cols-[22px_1fr_auto] items-center gap-3 border-t border-border py-3 text-sm first:border-t-0', it.done && 'text-muted-foreground')}>
              <span className={cn('grid size-[18px] place-items-center rounded-md border', it.done ? 'border-primary bg-primary' : 'border-[var(--line-2)]')}>
                {it.done && <Check className="size-3 text-primary-foreground" strokeWidth={3} aria-hidden />}
              </span>
              {it.label}
              <span className="text-[13px] text-muted-foreground">{it.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Spark({ row }: { row: LiftRow }) {
  const ws = row.history.map((h) => h.w)
  if (ws.length < 2) return <span className="label-mono">First time</span>
  const lo = Math.min(...ws)
  const hi = Math.max(...ws)
  const pts = ws.map((w, i) => `${(i / (ws.length - 1)) * 100},${hi === lo ? 11 : 20 - ((w - lo) / (hi - lo)) * 16}`).join(' ')
  const tone = (row.change ?? 0) > 0 ? '#c8f26a' : (row.change ?? 0) < 0 ? '#f2b45a' : '#6f8076'
  return (
    <svg viewBox="0 0 100 22" className="h-[22px] w-full" aria-hidden>
      <polyline points={pts} fill="none" stroke={tone} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function StrengthCard({ member }: { member: Member }) {
  const today = todayKey()
  const days = useMemo(() => allDays(member), [member])
  const session = latestSession(days, today)
  const rows = session ? liftRows(days, session) : []
  const [open, setOpen] = useState(0)
  if (!session) return null
  return (
    <section className="glass mb-8 rounded-[18px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[22px] font-medium tracking-[-0.02em]">
          <Accented text="Strength progression" />
        </h2>
        <span className="label-mono">
          {daysAgo(session.date, today)} · same reps, compared over time
        </span>
      </div>
      <div className="mt-3.5" role="table" aria-label="Lifts in the latest session">
        <div role="row" className="grid grid-cols-[1.6fr_0.9fr_0.8fr] gap-3 border-b border-border px-3.5 py-3 md:grid-cols-[1.6fr_0.8fr_0.6fr_0.8fr]">
          <span role="columnheader" className="label-mono">Exercise</span>
          <span role="columnheader" className="label-mono">Top set</span>
          <span role="columnheader" className="label-mono hidden md:block">Trend</span>
          <span role="columnheader" className="label-mono text-right">Change</span>
        </div>
        {rows.map((row, i) => (
          <div key={row.name}>
            <button
              type="button"
              role="row"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? -1 : i)}
              className={cn('grid w-full grid-cols-[1.6fr_0.9fr_0.8fr] items-center gap-3 border-b border-border px-3.5 py-3 text-left text-sm md:grid-cols-[1.6fr_0.8fr_0.6fr_0.8fr]', open === i && 'border-b-0 bg-[rgb(200_242_106/0.04)]')}
            >
              <span role="cell" className="truncate">{row.name}</span>
              <span role="cell" className="font-mono text-[13px]">
                {row.top.w} kg × {row.top.r}
              </span>
              <span role="cell" className="hidden md:block">
                <Spark row={row} />
              </span>
              <span role="cell" className={cn('text-right font-mono text-[12.5px]', row.change === null ? 'text-muted-foreground' : row.change > 0 ? 'text-primary' : row.change < 0 ? 'text-warning' : 'text-muted-foreground')}>
                {row.change === null ? 'new' : `${row.change > 0 ? '+' : row.change < 0 ? '−' : ''}${Math.abs(row.change)} kg`}
              </span>
            </button>
            {open === i && (
              <div className="flex flex-wrap gap-2 border-b border-border bg-[rgb(200_242_106/0.04)] px-3.5 pt-1 pb-4">
                {row.history.map((h, j) => {
                  const now = j === row.history.length - 1
                  return (
                    <div key={h.date + j} className={cn('min-w-[110px] flex-1 rounded-xl border bg-card px-3 py-2.5', now ? 'border-primary' : 'border-[var(--line-2)]')}>
                      <span className={cn('label-mono', now && 'text-primary')}>{now && session.date === today ? 'Today' : daysAgo(h.date, today)}</span>
                      <div className="mt-1.5 font-mono text-[15px]">
                        {h.w} × {h.r}
                      </div>
                      <div className="mt-1 text-[11.5px] text-muted-foreground">{h.sleep !== null ? `${hm(h.sleep)} sleep` : 'Sleep not logged'}</div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

