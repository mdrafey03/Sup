import { ChevronLeft, ChevronRight, Dumbbell, Moon } from 'lucide-react'
import { useState, type ReactNode, type SVGProps } from 'react'
import { Panel, SectionHeading } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { firstMonth, monthDays, type MonthDay } from '@/lib/alive'
import { dayIndexOf, fromDateKey, monthLabel, shiftMonth, todayKey, weekKeyOf } from '@/lib/dates'
import { daySteps, formatNumber, num } from '@/lib/metrics'
import { setLabel } from '@/lib/session'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { MoveStage } from './MoveStage'

const full = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A running person (Tabler Icons, MIT). */
const Runner = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M12 4a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M4 17l5 1l.75 -1.5M15 21v-4l-4 -3l1 -6M7 12v-3l5 -1l3 3l3 1" />
  </svg>
)

const wordFor = (d: MonthDay) =>
  d.strength && d.cardio ? 'Strength and cardio' : d.strength ? 'Strength' : d.cardio ? 'Cardio' : d.recovery ? 'Recovery day' : d.future ? 'Still to come' : 'Nothing logged'

/** The month as a calendar: what you did on each date, and that day in full when you tap it. */
export function TrainingCalendar({ member }: { member: Member }) {
  const today = todayKey()
  const thisMonth = today.slice(0, 7)
  const first = firstMonth(member, today)
  const [month, setMonth] = useState(thisMonth)
  const [picked, setPicked] = useState<string | null>(null)
  const days = monthDays(member, month, today)
  const count = (key: 'strength' | 'cardio' | 'recovery') => days.filter((d) => d[key]).length
  const trained = days.filter((d) => d.strength || d.cardio).length
  // Until a date is tapped: the last day you trained this month, else the last recovery day.
  const shown = days.find((d) => d.date === picked) ?? days.findLast((d) => d.strength || d.cardio) ?? days.findLast((d) => d.recovery)
  const lead = (fromDateKey(days[0].date).getDay() + 6) % 7

  return (
    <section className="mb-8">
      <SectionHeading title="Days you showed up" description="Tap a date to see what you did." />
      <Panel className="overflow-hidden rounded-3xl p-0 md:p-0">
        <div className="lg:grid lg:grid-cols-[1.25fr_1fr]">
          <div className="p-4 md:p-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-medium md:text-2xl">{monthLabel(month)}</h3>
                <p className="text-sm text-muted-foreground">{trained === 1 ? '1 training day' : `${trained} training days`}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="icon" aria-label="Previous month" disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))}>
                  <ChevronLeft aria-hidden />
                </Button>
                <Button variant="outline" size="icon" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))}>
                  <ChevronRight aria-hidden />
                </Button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5 md:gap-2">
              {WEEKDAYS.map((d) => (
                <span key={d} className="text-center text-xs text-muted-foreground">
                  {d}
                </span>
              ))}
              {days.map((d, i) => (
                <button
                  key={d.date}
                  type="button"
                  disabled={d.future}
                  aria-pressed={d.date === shown?.date}
                  aria-label={`${full.format(fromDateKey(d.date))}: ${wordFor(d)}`}
                  onClick={() => setPicked(d.date)}
                  style={i ? undefined : { gridColumnStart: lead + 1 }}
                  className={cn(
                    'flex h-13 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-medium tabular-nums transition-colors disabled:cursor-default md:h-15',
                    d.strength
                      ? 'bg-primary text-primary-foreground'
                      : d.cardio
                        ? 'bg-cardio text-background'
                        : d.recovery
                          ? 'bg-body/15 text-body'
                          : d.future
                            ? 'text-muted-foreground/45'
                            : 'text-muted-foreground hover:bg-muted',
                    d.date === today && !d.strength && !d.cardio && 'border border-foreground/50 text-foreground',
                    d.date === shown?.date && 'outline-2 outline-offset-2 outline-foreground',
                  )}
                >
                  {Number(d.date.slice(8))}
                  {(d.strength || d.cardio || d.recovery) && (
                    <span className="flex gap-0.5" aria-hidden>
                      {d.strength && <Dumbbell className="size-4" />}
                      {d.cardio && <Runner className="size-4" />}
                      {d.recovery && <Moon className="size-4" />}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Key icon={<Dumbbell className="size-4 text-primary" aria-hidden />} label="Strength" n={count('strength')} />
              <Key icon={<Runner className="size-4 text-cardio" aria-hidden />} label="Cardio" n={count('cardio')} />
              <Key icon={<Moon className="size-4 text-body" aria-hidden />} label="Recovery" n={count('recovery')} />
            </ul>
          </div>
          {shown && <DayDetail member={member} day={shown} />}
        </div>
      </Panel>
    </section>
  )
}

const Key = ({ icon, label, n }: { icon: ReactNode; label: string; n: number }) => (
  <li className="flex items-center gap-1.5">
    {icon}
    {label} <span className="font-semibold tabular-nums">{n}</span>
  </li>
)

function DayDetail({ member, day }: { member: Member; day: MonthDay }) {
  const date = fromDateKey(day.date)
  const fit = member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]
  const lines = [
    ...(fit?.strength ?? [])
      .filter((x) => x.name.trim())
      .map((x) => {
        // The heaviest set says the most about a lift.
        const top = x.sets.filter((s) => s.r || s.w || s.d || s.t).sort((a, b) => (num(b.w) ?? 0) - (num(a.w) ?? 0))[0]
        return { name: x.name.trim(), note: top ? setLabel(top, x.kind ?? 'strength') : '', kg: num(top?.w) }
      }),
    ...(fit?.cardio ?? [])
      .filter((x) => x.activity.trim() || num(x.duration))
      .map((x) => ({ name: x.activity.trim() || 'Cardio', note: [num(x.distance) && `${x.distance} km`, num(x.duration) && `${x.duration} min`].filter(Boolean).join(', '), kg: null })),
  ]
  const facts = [
    num(fit?.recovery) !== null && ['Recovery', `${fit?.recovery}%`],
    num(fit?.sleep) !== null && ['Sleep', `${fit?.sleep} h`],
    daySteps(fit) > 0 && ['Steps', formatNumber(daySteps(fit), 0)],
  ].filter((x): x is [string, string] => Boolean(x))
  const figure = day.recovery ? 'Recovery' : lines[0]?.name
  return (
    <div className="border-t border-border lg:border-t-0 lg:border-l">
      {figure && <MoveStage name={figure} kg={lines[0]?.kg ?? null} className="h-56 rounded-none md:h-64" />}
      <div className="p-4 md:p-6" aria-live="polite">
        <p className="text-sm text-muted-foreground">{full.format(date)}</p>
        <h3 className="font-display text-xl font-medium">{wordFor(day)}</h3>
        {day.recovery && <p className="mt-1 text-sm text-muted-foreground">No training. This is when the work you did turns into strength.</p>}
        {lines.length > 0 && (
          <ul className="mt-3 grid gap-1.5 text-sm">
            {lines.map((x, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{x.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{x.note}</span>
              </li>
            ))}
          </ul>
        )}
        {facts.length > 0 && (
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-display text-lg font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  )
}
