import { TrainingCalendar } from '@/components/alive/TrainingCalendar'
import { ArrowDown, ArrowUp, Camera, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { LineTrendChart } from '@/components/charts/charts'
import { EmptyState, PageHeader, Panel, SectionHeading } from '@/components/shared/page'
import { ProgressRing } from '@/components/shared/ProgressRing'
import { Segmented } from '@/components/shared/Segmented'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, fromDateKey, isoWeekNumber } from '@/lib/dates'
import { strengthHistory } from '@/lib/fitness-test'
import { bodyHero, bodySeries } from '@/lib/insights'
import { formatNumber, num, physiqueTimeline } from '@/lib/metrics'
import { usePhotoUrl } from '@/lib/photos'
import type { Member, PhysiqueKey, WeekKey } from '@/lib/types'
import { BODY_SLOTS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useMember } from '@/store/hub'

/** Raw readings with a 4-reading rolling average, so one noisy weigh-in doesn't steer the story. */
function withTrend(series: { week: WeekKey; value: number }[]) {
  return series.map((point, i) => {
    const window = series.slice(Math.max(0, i - 3), i + 1)
    return {
      label: `W${isoWeekNumber(point.week)}`,
      raw: point.value,
      trend: Math.round((window.reduce((a, p) => a + p.value, 0) / window.length) * 10) / 10,
    }
  })
}

type Pose = (typeof BODY_SLOTS)[number]['id']

/** Before and after in one frame: drag the handle to reveal the newer photo. */
function CompareSlider({ before, after, labels }: { before?: string; after?: string; labels: [string, string] }) {
  const [split, setSplit] = useState(50)
  const beforeUrl = usePhotoUrl(before)
  const afterUrl = usePhotoUrl(after)
  if (!beforeUrl || !afterUrl) {
    return (
      <div className="flex aspect-[3/4] items-center justify-center rounded-2xl bg-muted p-6 text-center text-sm text-muted-foreground">
        Add this pose's photo in Body log on two different weeks to compare them here.
      </div>
    )
  }
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-black select-none">
      <img src={afterUrl} alt={`After, ${labels[1]}`} className="absolute inset-0 size-full object-cover" />
      <img
        src={beforeUrl}
        alt={`Before, ${labels[0]}`}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      />
      <div aria-hidden className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.6)]" style={{ left: `${split}%` }} />
      <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">{labels[0]}</span>
      <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">{labels[1]}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label="Drag to compare before and after"
        className="absolute inset-x-4 bottom-4 accent-white"
      />
    </div>
  )
}

function PhotoCompare({ member }: { member: Member }) {
  const [pose, setPose] = useState<Pose>('front')
  const weeks = Object.keys(member.weeks)
    .sort()
    .filter((k) => member.weeks[k].photos[pose])
  const first = weeks[0]
  const last = weeks[weeks.length - 1]
  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label="Pose"
          value={pose}
          onChange={setPose}
          options={BODY_SLOTS.map((s) => ({ value: s.id, label: s.label.replace(' profile', '') }))}
        />
        <span className="text-xs text-muted-foreground">
          {weeks.length} {weeks.length === 1 ? 'week' : 'weeks'} with this pose
        </span>
      </div>
      <CompareSlider
        before={first && first !== last ? member.weeks[first].photos[pose]?.id : undefined}
        after={last ? member.weeks[last].photos[pose]?.id : undefined}
        labels={[first ? `W${isoWeekNumber(first)}` : 'Before', last ? `W${isoWeekNumber(last)}` : 'Now']}
      />
    </Panel>
  )
}

const MEASUREMENTS: { key: PhysiqueKey; label: string }[] = [
  { key: 'waist', label: 'Waist' },
  { key: 'abd', label: 'Abdomen' },
  { key: 'hip', label: 'Hip' },
  { key: 'chest', label: 'Chest' },
  { key: 'armR', label: 'Arm (right)' },
  { key: 'thighR', label: 'Thigh (right)' },
  { key: 'neck', label: 'Neck' },
]

function Measurements({ member }: { member: Member }) {
  const timeline = physiqueTimeline(member)
  const rows = MEASUREMENTS.map(({ key, label }) => {
    const values = timeline.map((t) => num(t.physique[key])).filter((v): v is number => v !== null)
    return { label, first: values[0] ?? null, last: values[values.length - 1] ?? null }
  }).filter((r) => r.first !== null)
  if (!rows.length) return <EmptyState title="No measurements yet" description="Log waist, chest and more in Body log." />
  return (
    <Panel className="divide-y divide-border p-0 md:p-0">
      {rows.map((r) => {
        const change = r.first !== null && r.last !== null ? Math.round((r.last - r.first) * 10) / 10 : 0
        const Icon = change < 0 ? ArrowDown : ArrowUp
        return (
          <div key={r.label} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-sm font-semibold">{r.label}</span>
            <span className="flex items-center gap-3 text-sm tabular-nums">
              <span className="text-muted-foreground">
                {formatNumber(r.first)} → <span className="font-bold text-foreground">{formatNumber(r.last)} cm</span>
              </span>
              {change !== 0 && (
                <span className="flex w-16 items-center justify-end gap-0.5 text-xs font-bold text-body">
                  <Icon className="size-3" aria-hidden />
                  {formatNumber(Math.abs(change))}
                </span>
              )}
            </span>
          </div>
        )
      })}
    </Panel>
  )
}

export function ProgressPage() {
  const member = useMember()
  const hero = bodyHero(member)
  const bf = withTrend(bodySeries(member, 'bf'))
  const weight = withTrend(bodySeries(member, 'weight'))
  const { rows: prs } = strengthHistory(member.fitnessTests)
  const timeline = physiqueTimeline(member)
  const since = timeline[0]?.key

  return (
    <>
      <PageHeader
        eyebrow="Progress"
        title="The journey"
        description="Body fat, weight, photos and strength over time, compared only with where you started."
      />

      <TrainingCalendar member={member} />

      <Panel className="mb-8 flex flex-col items-center gap-6 rounded-3xl p-6 md:flex-row md:p-8">
        <ProgressRing value={hero.pct ?? 0} size={176} stroke={14} color="var(--body)" label="Body-fat goal progress">
          <div className="text-center">
            <div className="font-display text-4xl leading-none font-black tabular-nums">{hero.value}%</div>
            <div className="mt-1 text-[11px] font-semibold text-muted-foreground">body fat now</div>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1 text-center md:text-left">
          <p className="eyebrow" style={{ color: 'var(--body)' }}>
            {hero.pct === null ? 'Set your start' : `${Math.round(hero.pct)}% of the way`}
          </p>
          <h2 className="mt-1 font-display text-3xl leading-tight font-black tracking-tight md:text-4xl">
            {hero.start ?? '—'}% <span className="text-muted-foreground">→</span> {hero.goal}%
          </h2>
          <p className="mt-2 text-base font-semibold">{hero.action}</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-left">
            {[
              ['Pace', hero.projection ? `${hero.projection.perWeek > 0 ? '+' : '−'}${formatNumber(Math.abs(hero.projection.perWeek), 2)}% / week` : '—'],
              ['Started', since ? formatDate(fromDateKey(since)) : '—'],
              ['Readings', String(bf.length)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-muted p-3">
                <dt className="text-[11px] font-semibold text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-sm font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Panel>

      <section className="mb-8">
        <SectionHeading title="Trends" description="Thin line: each week's reading. Bold line: the 4-week average, which smooths out noisy days." />
        <div className="grid gap-3 lg:grid-cols-2">
          <LineTrendChart
            title="Body fat"
            subtitle="%, by week"
            unit="%"
            data={bf}
            series={[
              { key: 'raw', name: 'Reading', slot: 4 },
              { key: 'trend', name: '4-week average', slot: 3 },
            ]}
          />
          <LineTrendChart
            title="Weight"
            subtitle="kg, by week"
            unit="kg"
            data={weight}
            series={[
              { key: 'raw', name: 'Reading', slot: 4 },
              { key: 'trend', name: '4-week average', slot: 1 },
            ]}
          />
        </div>
      </section>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionHeading title="Before and after" />
          <PhotoCompare member={member} />
        </section>
        <section>
          <SectionHeading title="Measurements" description="First reading → latest." />
          <Measurements member={member} />
        </section>
      </div>

      <section>
        <SectionHeading
          title="Strength records"
          description="Best result per lift across your fitness tests."
          actions={
            <Link to="/fitness-test" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Fitness test
            </Link>
          }
        />
        {prs.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {prs.map((row) => (
              <Panel key={row.key} className="flex flex-col gap-1">
                <Trophy className={cn('size-4', 'text-[#f2b45a]')} aria-hidden />
                <span className="truncate text-sm font-semibold">{row.name}</span>
                <span className="font-display text-2xl font-black tabular-nums">{row.best}</span>
              </Panel>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No records yet"
            description="Your best lifts appear here after a fitness test."
            action={
              <Link to="/fitness-test" className={buttonVariants({ size: 'sm' })}>
                <Camera aria-hidden />
                Open fitness test
              </Link>
            }
          />
        )}
      </section>
    </>
  )
}
