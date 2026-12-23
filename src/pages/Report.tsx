import { WaxSeal } from '@/components/alive/WaxSeal'
import { logoUrl } from '@/components/brand/Logo'
import { ChevronLeft, ChevronRight, Printer, RotateCcw, Stamp } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { DailyBarChart, LineTrendChart } from '@/components/charts/charts'
import { CoverSend } from '@/components/report/CoverSend'
import { ReflectionEditor } from '@/components/report/Reflection'
import { LOAD_ZONE, loadSummary, weekWeightTrend } from '@/lib/load'
import { PageHeader } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import {
  DAY_LONG,
  addDays,
  DAY_SHORT,
  datesInMonth,
  datesInWeek,
  fromDateKey,
  isoWeekNumber,
  monthKeyOfWeek,
  monthLabel,
  shiftMonth,
  weekRangeLabel,
} from '@/lib/dates'
import { prChange } from '@/lib/fitness-test'
import {
  dayCardioMinutes,
  dayDistance,
  dayExercises,
  dayMacros,
  daySupersets,
  dayWorkingSets,
  formatNumber,
  num,
  physiqueTimeline,
  round1,
  valueAsOf,
  withUnit,
} from '@/lib/metrics'
import { usePhotoUrl } from '@/lib/photos'
import {
  RATING_LABEL,
  bodyChanges,
  highlights,
  instagramForMonth,
  periodTotals,
  personalRecords,
  scorecard,
  testsInPeriod,
  weeksOfMonth,
  type PeriodTotals,
  type Rating,
  type ScoreItem,
} from '@/lib/report'
import type { FitnessTest, Member, PhotoRef, SupplementColumn, WeekData } from '@/lib/types'
import { BODY_SLOTS, CONTENT_SLOTS, DAY_INDEXES, FACE_SLOTS, INSTAGRAM_FIELDS, SUPPLEMENT_SLOTS, TEST_PHOTO_SLOTS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { mutate, useMember, useSelectedWeek, useWeekData, weekDraft } from '@/store/hub'

/* ---------- The sheet's palette: one colour per area, on a deep green page ---------- */

const C = {
  page: '#060a08',
  card: '#0d1511',
  line: 'rgba(255,255,255,0.08)',
  text: '#e8efe9',
  muted: '#8d9c93',
  fitness: '#c8f26a',
  cardio: '#7cc4ff',
  nutrition: '#6ee7b7',
  body: '#b4a7ff',
  goals: '#f2b45a',
  instagram: '#ff6fb5',
}

const RATING_STYLE: Record<Rating, { color: string; bg: string; mark: string }> = {
  star: { color: '#2b1d00', bg: '#f2b45a', mark: '★' },
  good: { color: '#6ee7b7', bg: 'rgba(110,231,183,0.14)', mark: '▲' },
  fair: { color: '#f2b45a', bg: 'rgba(242,180,90,0.14)', mark: '●' },
  work: { color: '#ff7a6b', bg: 'rgba(255,122,107,0.14)', mark: '!' },
  none: { color: '#8d9c93', bg: 'rgba(255,255,255,0.06)', mark: '–' },
}

const TH = 'border-b border-white/10 px-2 py-1.5 text-left text-[10px] font-bold tracking-wider text-[#8d9c93] uppercase'
const TD = 'border-b border-white/[0.06] px-2 py-1.5 align-top text-xs tabular-nums text-[#e8efe9]'

/* ---------- Building blocks ---------- */

function Section({ title, color, children, className }: { title: string; color: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('report-section mt-7', className)}>
      <h2 className="mb-3 flex items-center gap-2.5 font-display text-base font-black tracking-[0.12em] uppercase" style={{ color: C.text }}>
        <span aria-hidden className="h-4 w-1.5 rounded-full" style={{ background: color }} />
        {title}
      </h2>
      {children}
    </section>
  )
}

function Tile({ label, value, note, color }: { label: string; value: string; note?: string; color: string }) {
  return (
    <div
      className="relative overflow-hidden rounded-xl border p-3"
      style={{ borderColor: C.line, background: `linear-gradient(160deg, ${color}26, ${C.card} 55%)` }}
    >
      <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color }}>
        {label}
      </div>
      <div className="mt-1 font-display text-xl leading-tight font-black tabular-nums" style={{ color: C.text }}>
        {value}
      </div>
      {note && (
        <div className="mt-0.5 text-[10px]" style={{ color: C.muted }}>
          {note}
        </div>
      )}
    </div>
  )
}

function Tiles({ children, cols = 'sm:grid-cols-4' }: { children: ReactNode; cols?: string }) {
  return <div className={cn('grid grid-cols-2 gap-2', cols)}>{children}</div>
}

function Badge({ rating }: { rating: Rating }) {
  const s = RATING_STYLE[rating]
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap"
      style={{ color: s.color, background: s.bg }}
    >
      <span aria-hidden>{s.mark}</span>
      {RATING_LABEL[rating]}
    </span>
  )
}

function Bar({ pct, rating }: { pct: number | null; rating: Rating }) {
  const width = pct === null ? 0 : Math.min(100, Math.max(0, pct))
  const color = rating === 'star' ? '#f2b45a' : RATING_STYLE[rating].color
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${width}%`, background: color }} />
      </div>
      <span className="w-10 text-right text-[11px] tabular-nums" style={{ color: C.muted }}>
        {pct === null ? '—' : `${formatNumber(Math.round(pct), 0)}%`}
      </span>
    </div>
  )
}

function Table({ head, children, caption }: { head: string[]; children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: C.line, background: C.card }}>
      <table className="w-full border-collapse">
        {caption && (
          <caption className="px-2 pt-2 text-left text-[10px]" style={{ color: C.muted }}>
            {caption}
          </caption>
        )}
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function ReportPhoto({ photo, label, aspect = 'aspect-[3/4]' }: { photo?: PhotoRef; label: string; aspect?: string }) {
  const url = usePhotoUrl(photo?.id)
  return (
    <figure className="m-0">
      <div
        className={`${aspect} flex items-center justify-center overflow-hidden rounded-xl border p-1 text-center text-[10px]`}
        style={{ borderColor: C.line, background: C.card, color: C.muted }}
      >
        {url ? <img src={url} alt={label} className="size-full rounded-lg object-cover" /> : 'No photo'}
      </div>
      <figcaption className="mt-1 text-center text-[10px]" style={{ color: C.muted }}>
        {label}
      </figcaption>
    </figure>
  )
}

/** Overall score: the average of every rated item, capped at 100 each. */
function ScoreRing({ items }: { items: ScoreItem[] }) {
  const rated = items.filter((i) => i.pct !== null)
  const score = rated.length ? Math.round(rated.reduce((s, i) => s + Math.min(100, i.pct ?? 0), 0) / rated.length) : null
  const stars = items.filter((i) => i.rating === 'star').length
  const r = 34
  const circumference = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-3">
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={score === null ? 'No score yet' : `Overall score ${score}%`}>
        <defs>
          <linearGradient id="score-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c8f26a" />
            <stop offset="100%" stopColor="#8fb14a" />
          </linearGradient>
        </defs>
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke="url(#score-grad)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - (score ?? 0) / 100)}
          transform="rotate(-90 42 42)"
        />
        <text x="42" y="47" textAnchor="middle" fontSize="18" fontWeight="900" fill={C.text}>
          {score === null ? '—' : score}
        </text>
      </svg>
      <div>
        <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color: C.muted }}>
          Overall score
        </div>
        <div className="font-display text-sm font-black" style={{ color: '#f2b45a' }}>
          {'★'.repeat(Math.min(stars, 8)) || '—'}
        </div>
        <div className="text-[10px]" style={{ color: C.muted }}>
          {stars} star {stars === 1 ? 'area' : 'areas'} of {items.length}
        </div>
      </div>
    </div>
  )
}

function Scorecard({ items }: { items: ScoreItem[] }) {
  return (
    <Table head={['Area', 'Achieved', 'Target', 'Progress', 'Status']}>
      {items.map((item) => (
        <tr key={item.id}>
          <th scope="row" className={`${TD} text-left font-semibold`}>
            {item.label}
            {item.note && (
              <div className="text-[10px] font-normal" style={{ color: C.muted }}>
                {item.note}
              </div>
            )}
          </th>
          <td className={TD}>{item.actual}</td>
          <td className={TD}>{item.target}</td>
          <td className={`${TD} w-40`}>
            <Bar pct={item.pct} rating={item.rating} />
          </td>
          <td className={TD}>
            <Badge rating={item.rating} />
          </td>
        </tr>
      ))}
    </Table>
  )
}

function Highlights({ wentWell, toImprove }: { wentWell: string[]; toImprove: string[] }) {
  const column = (title: string, list: string[], color: string, empty: string, mark: string) => (
    <div className="rounded-xl border p-3" style={{ borderColor: `${color}55`, background: `linear-gradient(160deg, ${color}1f, ${C.card} 60%)` }}>
      <h3 className="mb-2 text-xs font-black tracking-wider uppercase" style={{ color }}>
        {title}
      </h3>
      {list.length ? (
        <ul className="flex flex-col gap-1.5">
          {list.map((text) => (
            <li key={text} className="flex gap-2 text-xs" style={{ color: C.text }}>
              <span aria-hidden className="font-bold" style={{ color }}>
                {mark}
              </span>
              {text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs" style={{ color: C.muted }}>
          {empty}
        </p>
      )}
    </div>
  )
  return (
    <div className="grid gap-2 md:grid-cols-2 print:grid-cols-2">
      {column('What went well', wentWell, '#6ee7b7', 'Log more of the period to see wins here.', '✓')}
      {column('What to improve', toImprove, '#c8f26a', 'Nothing flagged. Keep it up.', '→')}
    </div>
  )
}

function TestTables({ tests }: { tests: FitnessTest[] }) {
  if (!tests.length) return <p className="text-xs" style={{ color: C.muted }}>No fitness test in this period.</p>
  return (
    <div className="flex flex-col gap-3">
      {tests.map((test) => {
        const strength = test.strength.filter((e) => e.name.trim())
        const endurance = test.endurance.filter((e) => e.name.trim())
        return (
          <div key={test.id} className="flex flex-col gap-2">
            <Tiles>
              <Tile color={C.body} label="Test date" value={test.date || '—'} />
              <Tile color={C.body} label="Weight / body fat" value={`${test.weight || '—'} kg / ${test.bf || '—'}%`} />
              <Tile color={C.cardio} label="Resting HR" value={test.rhr || '—'} />
              <Tile color={C.cardio} label="VO2max" value={test.vo2 || '—'} />
            </Tiles>
            {strength.length > 0 && (
              <Table head={['Strength test', 'Sets × reps', 'Previous PR', 'Current PR', 'Change']}>
                {strength.map((e) => {
                  const c = prChange(e.pr, e.prevPr)
                  return (
                    <tr key={e.id}>
                      <th scope="row" className={`${TD} text-left font-semibold`}>
                        {e.name.trim()}
                      </th>
                      <td className={TD}>{e.sets || e.reps ? `${e.sets || '—'} × ${e.reps || '—'}` : '—'}</td>
                      <td className={TD}>{e.prevPr || '—'}</td>
                      <td className={TD}>{e.pr || '—'}</td>
                      <td className={TD} style={{ color: c && c > 0 ? '#6ee7b7' : c && c < 0 ? '#ff7a6b' : undefined }}>
                        {c === null ? '—' : c === 0 ? 'Same' : `${c > 0 ? '▲ +' : '▼ −'}${formatNumber(Math.abs(c))}`}
                      </td>
                    </tr>
                  )
                })}
              </Table>
            )}
            {endurance.length > 0 && (
              <Table head={['Endurance test', 'Time', 'Distance', 'Heart rate']}>
                {endurance.map((e) => (
                  <tr key={e.id}>
                    <th scope="row" className={`${TD} text-left font-semibold`}>
                      {e.name.trim()}
                    </th>
                    <td className={TD}>{e.time || '—'}</td>
                    <td className={TD}>{e.distance || '—'}</td>
                    <td className={TD}>{e.hr ? `${e.hr} bpm` : '—'}</td>
                  </tr>
                ))}
              </Table>
            )}
            <div className="grid grid-cols-4 gap-2">
              {TEST_PHOTO_SLOTS.map(({ id, label }) => (
                <ReportPhoto key={id} label={label} photo={test.photos[id]} />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function doseSummary(week: WeekData, day: (typeof DAY_INDEXES)[number], column: SupplementColumn) {
  const doses = week.nutrition[day]?.supplements[column.id]
  const parts = SUPPLEMENT_SLOTS.flatMap(({ id, short }) => {
    const dose = doses?.[id]?.trim()
    return dose ? [`${short}: ${dose}`] : []
  })
  return parts.join(', ') || '—'
}

function SupplementsTable({ member, week }: { member: Member; week: WeekData }) {
  const columns = member.supplements.filter((c) =>
    DAY_INDEXES.some((d) => Object.values(week.nutrition[d]?.supplements[c.id] ?? {}).some((dose) => dose?.trim())),
  )
  if (!columns.length) return <p className="text-xs" style={{ color: C.muted }}>No supplements logged this week.</p>
  return (
    <Table
      head={['Day', ...columns.map((c, i) => c.name.trim() || `Supplement ${i + 1}`)]}
      caption={SUPPLEMENT_SLOTS.map((s) => `${s.short}: ${s.label.toLowerCase()}`).join(' · ')}
    >
      {DAY_INDEXES.map((d) => (
        <tr key={d}>
          <th scope="row" className={`${TD} text-left font-semibold`}>
            {DAY_LONG[d - 1]}
          </th>
          {columns.map((c) => (
            <td key={c.id} className={TD}>
              {doseSummary(week, d, c)}
            </td>
          ))}
        </tr>
      ))}
    </Table>
  )
}

/** Tiles shared by both reports. */
function SummaryTiles({ t, member, asOf }: { t: PeriodTotals; member: Member; asOf: string }) {
  const perDay = (v: number) => formatNumber(Math.round(v / Math.max(1, t.foodDays)), 0)
  return (
    <Tiles cols="sm:grid-cols-5">
      <Tile color={C.fitness} label="Steps" value={formatNumber(t.steps, 0)} note={`≈ ${formatNumber(Math.round(t.steps / t.daysElapsed), 0)} a day`} />
      <Tile color={C.fitness} label="Calories burned" value={withUnit(t.burn, 'kcal')} />
      <Tile color={C.fitness} label="Training days" value={`${t.trainingDays} / ${t.daysElapsed}`} note={`${t.exercises} exercises · ${t.workingSets} sets`} />
      <Tile color={C.cardio} label="Cardio" value={`${formatNumber(round1(t.cardioMinutes))} min`} note={`${formatNumber(round1(t.distance))} km covered`} />
      <Tile color={C.nutrition} label="Calories eaten" value={withUnit(Math.round(t.intake), 'kcal')} note={t.foodDays ? `≈ ${perDay(t.intake)} kcal a logged day` : 'No food logged'} />
      <Tile color={C.nutrition} label="Protein" value={withUnit(round1(t.protein), 'g')} note={t.foodDays ? `≈ ${perDay(t.protein)} g a logged day` : undefined} />
      <Tile color={C.body} label="Weight" value={withUnit(valueAsOf(member, 'weight', asOf), 'kg')} />
      <Tile color={C.body} label="Body fat" value={withUnit(valueAsOf(member, 'bf', asOf), '%')} />
      <Tile color={C.cardio} label="Sleep" value={t.sleepAvg === null ? '—' : `${formatNumber(t.sleepAvg)} h`} note={t.sleepNights ? `a night · ${t.sleepNights} nights logged` : 'Not logged'} />
      <Tile color={C.cardio} label="Resting HR" value={t.rhrAvg === null ? '—' : `${t.rhrAvg} bpm`} note={t.rhrDays ? `average · ${t.rhrDays} mornings` : 'Not logged'} />
    </Tiles>
  )
}

function SheetHeader({ member, title, period, status }: { member: Member; title: string; period: string; status?: ReactNode }) {
  return (
    <header className="relative overflow-hidden rounded-2xl border p-5" style={{ borderColor: C.line, background: 'radial-gradient(120% 90% at 85% 0%, rgba(120,190,120,0.14), transparent 60%), linear-gradient(180deg, #0f1c14, #060a08)' }}>
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: '#c8f26a' }} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <img src={logoUrl} alt="KAIRIX" width={178} height={40} className="block" style={{ height: 40, width: 178 }} />
            <span className="ml-2 text-[10px] tracking-[0.08em] uppercase" style={{ color: C.muted, fontFamily: 'var(--font-mono)' }}>
              Your moment. Earned.
            </span>
          </div>
          <p className="text-[10px] font-bold tracking-[0.2em] uppercase" style={{ color: '#c8f26a' }}>
            {title}
          </p>
          <h1 className="mt-1 font-display text-3xl leading-none font-black tracking-tight" style={{ color: C.text }}>
            {member.name}
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: C.muted }}>
            {period}
          </p>
        </div>
        {status}
      </div>
    </header>
  )
}

/* ---------- Athlete's words, load and weight trend ---------- */

function WeekWords({ member, weekKey }: { member: Member; weekKey: string }) {
  const r = member.weeks[weekKey]?.reflection
  if (!r || !(r.win || r.obstacle || r.focus || r.rating !== undefined)) return null
  return (
    <Section title="In my words" color={C.goals}>
      <Tiles>
        <Tile color="#6ee7b7" label="Biggest win" value={r.win || '—'} />
        <Tile color={C.nutrition} label="What got in the way" value={r.obstacle || '—'} />
        <Tile color={C.goals} label="Focus for next week" value={r.focus || '—'} />
        <Tile color={C.body} label="My rating of the week" value={r.rating === undefined ? '—' : `${r.rating} / 10`} />
      </Tiles>
    </Section>
  )
}

/** Session load (RPE × minutes) to the week's last day, and the 7-day morning-weight average. */
function LoadAndWeight({ member, weekKey }: { member: Member; weekKey: string }) {
  const end = addDays(new Date(`${weekKey}T12:00:00`), 6)
  const load = loadSummary(member, end)
  const weight = weekWeightTrend(member, weekKey)
  if (load.logged === 0 && weight.count === 0) return null
  const zone = LOAD_ZONE[load.zone]
  return (
    <Section title="Load and weight trend" color={C.fitness}>
      <Tiles>
        <Tile color={C.fitness} label="Week load" value={formatNumber(load.acute, 0)} note="Intensity × minutes, summed" />
        <Tile color={C.fitness} label="Load ratio" value={load.ratio === null ? '—' : load.ratio.toFixed(2)} note={`${zone.label} · vs 4-week average ${formatNumber(load.chronic, 0)}`} />
        <Tile color={C.body} label="Morning weight, 7-day avg" value={withUnit(weight.avg, 'kg')} note={`${weight.count} of 7 mornings weighed`} />
        <Tile
          color={C.body}
          label="Change on last week"
          value={weight.change === null ? '—' : `${weight.change > 0 ? '+' : weight.change < 0 ? '−' : ''}${withUnit(Math.abs(weight.change), 'kg')}`}
          note={weight.prevAvg === null ? 'No average for last week' : `from ${withUnit(weight.prevAvg, 'kg')}`}
        />
      </Tiles>
    </Section>
  )
}

/* ---------- Weekly ---------- */

function WeeklyReport({ member, weekKey, week }: { member: Member; weekKey: string; week: WeekData }) {
  const dates = datesInWeek(weekKey)
  const t = periodTotals(member, dates)
  const items = scorecard(member, 'weekly', weekKey)
  const tests = testsInPeriod(member, dates)
  const body = bodyChanges(member, dates)
  const notes = highlights(items, body, personalRecords(tests))
  const physique = week.physique
  const pair = (a?: string, b?: string) => `${a || '—'} / ${b || '—'}`
  const cm = (v?: string) => (v ? `${v} cm` : '—')

  const days = DAY_INDEXES.map((d) => {
    const m = dayMacros(week.nutrition[d])
    return { label: DAY_SHORT[d - 1], cal: m.cal, pro: m.pro, carb: m.carb, fat: m.fat, fiber: m.fiber, steps: t.daily[d - 1].steps, burn: t.daily[d - 1].burn, cardio: t.daily[d - 1].cardio, sleep: t.daily[d - 1].sleep, rhr: t.daily[d - 1].rhr }
  })
  const timeline = physiqueTimeline(member)
    .filter(({ key }) => key <= weekKey)
    .slice(-12)
    .map(({ key: k, physique: p }) => ({ label: `W${isoWeekNumber(k)}`, weight: num(p.weight), bf: num(p.bf), waist: num(p.waist), chest: num(p.chest) }))

  return (
    <>
      <SheetHeader
        member={member}
        title="Weekly performance report"
        period={`Week ${isoWeekNumber(weekKey)} · ${weekRangeLabel(weekKey)}`}
        status={
          <div className="flex flex-col items-end gap-2">
            <ScoreRing items={items} />
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
              style={week.finalized ? { background: '#6ee7b7', color: '#04261b' } : { background: 'rgba(255,255,255,0.08)', color: C.muted }}
            >
              {week.finalized ? `Finalized ${week.finalizedAt ?? ''}` : 'Draft'}
            </span>
          </div>
        }
      />

      <div className="mt-5">
        <SummaryTiles t={t} member={member} asOf={weekKey} />
      </div>

      <Section title="Scorecard" color={C.goals}>
        <Scorecard items={items} />
        <p className="mt-1.5 text-[10px]" style={{ color: C.muted }}>
          ★ Star: 95% of target or more · On track: 75–95% · Getting there: 50–75% · Needs work: under 50%
        </p>
      </Section>

      <Section title="Highlights" color="#6ee7b7">
        <Highlights {...notes} />
      </Section>

      <WeekWords member={member} weekKey={weekKey} />

      <LoadAndWeight member={member} weekKey={weekKey} />

      <Section title="Training, day by day" color={C.fitness}>
        <Table head={['Day', 'Focus', 'Exercises', 'Sets', 'Supersets', 'Cardio', 'Burn', 'Steps', 'Sleep', 'RHR', 'Recovery']}>
          {DAY_INDEXES.map((d) => {
            const f = week.fitness[d]
            const trained = t.daily[d - 1].trained
            return (
              <tr key={d}>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  <span className="mr-1.5" style={{ color: trained ? '#6ee7b7' : C.muted }} aria-hidden>
                    {trained ? '●' : '○'}
                  </span>
                  {DAY_LONG[d - 1]}
                </th>
                <td className={TD}>{f?.type || '—'}</td>
                <td className={TD}>{dayExercises(f) || '—'}</td>
                <td className={TD}>{dayWorkingSets(f) || '—'}</td>
                <td className={TD}>{daySupersets(f) || '—'}</td>
                <td className={TD}>
                  {dayCardioMinutes(f) ? `${formatNumber(dayCardioMinutes(f))} min` : '—'}
                  {dayDistance(f) ? ` · ${formatNumber(dayDistance(f))} km` : ''}
                </td>
                <td className={TD}>{f?.burn || '—'}</td>
                <td className={TD}>{f?.steps ? formatNumber(num(f.steps), 0) : '—'}</td>
                <td className={TD}>{t.daily[d - 1].sleep === null ? '—' : `${formatNumber(t.daily[d - 1].sleep)} h`}</td>
                <td className={TD}>{t.daily[d - 1].rhr ?? '—'}</td>
                <td className={TD}>
                  {f?.recovery ? `${f.recovery}%` : '—'}
                  {f?.hrv ? <span style={{ color: C.muted }}>{` · HRV ${f.hrv}`}</span> : null}
                </td>
              </tr>
            )
          })}
        </Table>
      </Section>

      <Section title="Nutrition, day by day" color={C.nutrition}>
        <Table head={['Day', 'Calories', 'Protein', 'Carbs', 'Fat', 'Fiber']}>
          {DAY_INDEXES.map((d) => {
            const m = dayMacros(week.nutrition[d])
            return (
              <tr key={d}>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  {DAY_LONG[d - 1]}
                </th>
                <td className={TD}>{m.cal ? formatNumber(round1(m.cal)) : '—'}</td>
                <td className={TD}>{m.pro ? `${formatNumber(round1(m.pro))} g` : '—'}</td>
                <td className={TD}>{m.carb ? `${formatNumber(round1(m.carb))} g` : '—'}</td>
                <td className={TD}>{m.fat ? `${formatNumber(round1(m.fat))} g` : '—'}</td>
                <td className={TD}>{m.fiber ? `${formatNumber(round1(m.fiber))} g` : '—'}</td>
              </tr>
            )
          })}
        </Table>
        <div className="mt-3">
          <SupplementsTable member={member} week={week} />
        </div>
      </Section>

      <Section title="Physique" color={C.body}>
        <Tiles>
          <Tile color={C.body} label="Weight" value={withUnit(valueAsOf(member, 'weight', weekKey), 'kg')} />
          <Tile color={C.body} label="Body fat" value={withUnit(valueAsOf(member, 'bf', weekKey), '%')} />
          <Tile color={C.body} label="Lean mass" value={physique.lean ? `${physique.lean} kg` : '—'} />
          <Tile color={C.body} label="BMI / BP" value={`${physique.bmi || '—'} / ${physique.bp || '—'}`} />
          <Tile color={C.body} label="Chest" value={cm(physique.chest)} />
          <Tile color={C.body} label="Waist" value={cm(physique.waist)} />
          <Tile color={C.body} label="Hip" value={cm(physique.hip)} />
          <Tile color={C.body} label="Abdomen" value={cm(physique.abd)} />
          <Tile color={C.body} label="Arm L / R" value={pair(physique.armL, physique.armR)} note="cm" />
          <Tile color={C.body} label="Forearm L / R" value={pair(physique.foreL, physique.foreR)} note="cm" />
          <Tile color={C.body} label="Thigh L / R" value={pair(physique.thighL, physique.thighR)} note="cm" />
          <Tile color={C.body} label="Calf L / R" value={pair(physique.calfL, physique.calfR)} note="cm" />
        </Tiles>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {BODY_SLOTS.map(({ id, label }) => (
            <ReportPhoto key={id} label={label} photo={week.photos[id]} />
          ))}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {FACE_SLOTS.map(({ id, label }) => (
            <ReportPhoto key={id} label={label} aspect="aspect-square" photo={week.photos[id]} />
          ))}
        </div>
      </Section>

      <Section title="Fitness test" color={C.cardio}>
        <TestTables tests={tests} />
      </Section>

      <Section title="Instagram" color={C.instagram}>
        <Tiles cols="sm:grid-cols-3">
          {INSTAGRAM_FIELDS.map(({ key, label }) => (
            <Tile key={key} color={C.instagram} label={label} value={week.instagram[key] ? formatNumber(num(week.instagram[key]), 0) : '—'} />
          ))}
        </Tiles>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {CONTENT_SLOTS.map(({ id, label }) => (
            <ReportPhoto key={id} label={label} aspect="aspect-[9/16]" photo={week.content[id]?.photo} />
          ))}
        </div>
      </Section>

      <Section title="Performance graphs" color={C.goals}>
        <div className="grid gap-2 md:grid-cols-2 print:grid-cols-2">
          <DailyBarChart theme="report" height={150} title="Steps" subtitle="Daily total" data={days} series={[{ key: 'steps', name: 'Steps' }]} target={10000} />
          <DailyBarChart theme="report" height={150} title="Calories burned" subtitle="Daily, kcal" unit="kcal" data={days} series={[{ key: 'burn', name: 'Burned', slot: 0 }]} />
          <DailyBarChart theme="report" height={150} title="Sleep" subtitle="Daily, hours" unit="h" data={days} series={[{ key: 'sleep', name: 'Sleep', slot: 1 }]} target={7} />
          <LineTrendChart theme="report" height={150} title="Resting heart rate" subtitle="Daily, bpm; lower usually means better recovered" unit="bpm" data={days} series={[{ key: 'rhr', name: 'Resting HR', slot: 0 }]} />
          <DailyBarChart theme="report" height={150} title="Calories eaten" subtitle="Daily, kcal" unit="kcal" data={days} series={[{ key: 'cal', name: 'Eaten', slot: 2 }]} />
          <DailyBarChart
            theme="report"
            height={150}
            title="Macros"
            subtitle="Daily protein, carbs and fat, grams"
            unit="g"
            data={days}
            series={[
              { key: 'pro', name: 'Protein', slot: 2 },
              { key: 'carb', name: 'Carbs', slot: 4 },
              { key: 'fat', name: 'Fat', slot: 3 },
            ]}
          />
          <LineTrendChart theme="report" height={150} title="Weight" subtitle="Last 12 weeks, kg" unit="kg" data={timeline} series={[{ key: 'weight', name: 'Weight', slot: 1 }]} />
          <LineTrendChart theme="report" height={150} title="Body fat" subtitle="Last 12 weeks, %" unit="%" data={timeline} series={[{ key: 'bf', name: 'Body fat', slot: 3 }]} />
        </div>
      </Section>
    </>
  )
}

/* ---------- Monthly ---------- */

function MonthlyReport({ member, month }: { member: Member; month: string }) {
  const dates = datesInMonth(month)
  const t = periodTotals(member, dates)
  const items = scorecard(member, 'monthly', month)
  const tests = testsInPeriod(member, dates)
  const body = bodyChanges(member, dates)
  const notes = highlights(items, body, personalRecords(tests))
  const ig = instagramForMonth(member, month)
  const lastWeek = weeksOfMonth(month).at(-1)!

  const weekRows = weeksOfMonth(month).map((key) => {
    const inMonth = datesInWeek(key).filter((d) => d.getMonth() === fromDateKey(`${month}-01`).getMonth())
    const w = periodTotals(member, inMonth)
    return { key, w, days: inMonth.length }
  })

  const daily = t.daily.map((d) => ({ label: d.label, steps: d.steps, burn: d.burn, cal: d.intake, pro: d.protein, sleep: d.sleep, rhr: d.rhr }))
  const weekly = weekRows.map(({ key, w }) => ({
    label: `W${isoWeekNumber(key)}`,
    weight: valueAsOf(member, 'weight', key),
    bf: valueAsOf(member, 'bf', key),
    training: w.trainingDays,
  }))
  const followersChange = ig.followersStart !== null && ig.followersEnd !== null ? ig.followersEnd - ig.followersStart : null

  return (
    <>
      <SheetHeader
        member={member}
        title="Monthly performance report"
        period={`${monthLabel(month)} · ${dates.length} days · ${weekRows.length} weeks`}
        status={<ScoreRing items={items} />}
      />

      <div className="mt-5">
        <SummaryTiles t={t} member={member} asOf={lastWeek} />
      </div>

      <Section title="Monthly scorecard" color={C.goals}>
        <Scorecard items={items} />
        <p className="mt-1.5 text-[10px]" style={{ color: C.muted }}>
          ★ Star: 95% of target or more · On track: 75–95% · Getting there: 50–75% · Needs work: under 50%
        </p>
      </Section>

      <Section title="Highlights of the month" color="#6ee7b7">
        <Highlights {...notes} />
      </Section>

      <Section title="Body change" color={C.body}>
        <Tiles cols="sm:grid-cols-2">
          {body.map((b) => (
            <Tile
              key={b.field}
              color={C.body}
              label={b.label}
              value={`${withUnit(b.start, b.unit)} → ${withUnit(b.end, b.unit)}`}
              note={b.change === null ? 'Not enough measurements yet' : b.change === 0 ? 'No change' : `${b.change > 0 ? '+' : '−'}${withUnit(Math.abs(b.change), b.unit)} this month`}
            />
          ))}
        </Tiles>
      </Section>

      <Section title="Week by week" color={C.fitness}>
        <Table head={['Week', 'Training', 'Steps', 'Burn', 'Cardio', 'Avg kcal eaten', 'Avg protein', 'Weight', 'Body fat']}>
          {weekRows.map(({ key, w, days }) => (
            <tr key={key}>
              <th scope="row" className={`${TD} text-left font-semibold`}>
                W{isoWeekNumber(key)}
                <div className="text-[10px] font-normal" style={{ color: C.muted }}>
                  {weekRangeLabel(key, { year: false })}
                </div>
              </th>
              <td className={TD}>
                {w.trainingDays} / {days}
              </td>
              <td className={TD}>{formatNumber(w.steps, 0)}</td>
              <td className={TD}>{formatNumber(w.burn, 0)}</td>
              <td className={TD}>{w.cardioMinutes ? `${formatNumber(round1(w.cardioMinutes))} min` : '—'}</td>
              <td className={TD}>{w.foodDays ? formatNumber(Math.round(w.intake / w.foodDays), 0) : '—'}</td>
              <td className={TD}>{w.foodDays ? `${formatNumber(Math.round(w.protein / w.foodDays), 0)} g` : '—'}</td>
              <td className={TD}>{withUnit(valueAsOf(member, 'weight', key), 'kg')}</td>
              <td className={TD}>{withUnit(valueAsOf(member, 'bf', key), '%')}</td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="Nutrition averages" color={C.nutrition}>
        <Tiles cols="sm:grid-cols-5">
          {(
            [
              ['Calories', t.intake, 'kcal'],
              ['Protein', t.protein, 'g'],
              ['Carbs', t.carbs, 'g'],
              ['Fat', t.fat, 'g'],
              ['Fiber', t.fiber, 'g'],
            ] as const
          ).map(([label, total, unit]) => (
            <Tile
              key={label}
              color={C.nutrition}
              label={label}
              value={t.foodDays ? withUnit(Math.round(total / t.foodDays), unit) : '—'}
              note="per logged day"
            />
          ))}
        </Tiles>
        <p className="mt-1.5 text-[10px]" style={{ color: C.muted }}>
          Food logged on {t.foodDays} of {t.daysElapsed} days · supplements on {t.supplementDays}
        </p>
      </Section>

      <Section title="Fitness tests this month" color={C.cardio}>
        <TestTables tests={tests} />
      </Section>

      <Section title="Instagram this month" color={C.instagram}>
        <Tiles cols="sm:grid-cols-3">
          <Tile
            color={C.instagram}
            label="Followers"
            value={ig.followersEnd === null ? '—' : formatNumber(ig.followersEnd, 0)}
            note={followersChange === null ? undefined : `${followersChange >= 0 ? '+' : '−'}${formatNumber(Math.abs(followersChange), 0)} this month`}
          />
          <Tile color={C.instagram} label="Views" value={formatNumber(ig.views, 0)} note="sum of weekly views" />
          <Tile color={C.instagram} label="Viewers" value={formatNumber(ig.viewers, 0)} note="sum of weekly viewers" />
          <Tile color={C.instagram} label="Profile visits" value={formatNumber(ig.visits, 0)} />
          <Tile color={C.instagram} label="Reels published" value={formatNumber(ig.reels, 0)} />
          <Tile color={C.instagram} label="Stories published" value={formatNumber(ig.stories, 0)} />
        </Tiles>
      </Section>

      <Section title="Performance graphs" color={C.goals}>
        <div className="grid gap-2 md:grid-cols-2 print:grid-cols-2">
          <DailyBarChart theme="report" height={150} title="Steps" subtitle="Each day of the month" data={daily} series={[{ key: 'steps', name: 'Steps' }]} target={10000} />
          <DailyBarChart theme="report" height={150} title="Calories burned" subtitle="Each day, kcal" unit="kcal" data={daily} series={[{ key: 'burn', name: 'Burned', slot: 0 }]} />
          <DailyBarChart theme="report" height={150} title="Sleep" subtitle="Each day, hours" unit="h" data={daily} series={[{ key: 'sleep', name: 'Sleep', slot: 1 }]} target={7} />
          <LineTrendChart theme="report" height={150} title="Resting heart rate" subtitle="Each day, bpm; lower usually means better recovered" unit="bpm" data={daily} series={[{ key: 'rhr', name: 'Resting HR', slot: 0 }]} />
          <DailyBarChart theme="report" height={150} title="Calories eaten" subtitle="Each day, kcal" unit="kcal" data={daily} series={[{ key: 'cal', name: 'Eaten', slot: 2 }]} />
          <DailyBarChart theme="report" height={150} title="Protein" subtitle="Each day, grams" unit="g" data={daily} series={[{ key: 'pro', name: 'Protein', slot: 2 }]} />
          <LineTrendChart theme="report" height={150} title="Weight" subtitle="By week, kg" unit="kg" data={weekly} series={[{ key: 'weight', name: 'Weight', slot: 1 }]} />
          <LineTrendChart theme="report" height={150} title="Body fat" subtitle="By week, %" unit="%" data={weekly} series={[{ key: 'bf', name: 'Body fat', slot: 3 }]} />
        </div>
      </Section>
    </>
  )
}

/* ---------- Page ---------- */

export function ReportPage() {
  const member = useMember()
  const key = useSelectedWeek()
  const week = useWeekData()
  const [kind, setKind] = useState<'weekly' | 'monthly'>('weekly')
  const [month, setMonth] = useState(() => monthKeyOfWeek(key))

  function finalize(finalized: boolean) {
    mutate((m) => {
      const draft = weekDraft(m, key)
      draft.finalized = finalized
      draft.finalizedAt = finalized ? new Date().toLocaleString('en-GB') : null
    })
  }

  return (
    <>
      <div className="no-print">
        <PageHeader
          eyebrow={kind === 'weekly' ? 'Weekly report' : 'Monthly report'}
          title="Report"
          description="A scored summary for coaches and clients. Print it or save it as a PDF."
          actions={
            <>
              {kind === 'weekly' &&
                (week.finalized ? (
                  <Button variant="outline" onClick={() => finalize(false)}>
                    <RotateCcw aria-hidden />
                    Reopen
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => finalize(true)}>
                    <Stamp aria-hidden />
                    Finalize week
                  </Button>
                ))}
              <Button onClick={() => window.print()}>
                <Printer aria-hidden />
                Print / save PDF
              </Button>
            </>
          }
        />
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Segmented
            label="Report type"
            options={[
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
            ]}
            value={kind}
            onChange={(v) => {
              if (v === 'monthly') setMonth(monthKeyOfWeek(key))
              setKind(v)
            }}
          />
          {kind === 'monthly' && (
            <div className="glass inline-flex items-center gap-1 rounded-xl p-1">
              <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
                <ChevronLeft aria-hidden />
              </Button>
              <span className="min-w-36 text-center text-sm font-bold">{monthLabel(month)}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
                <ChevronRight aria-hidden />
              </Button>
            </div>
          )}
        </div>
      </div>

      {kind === 'weekly' && week.finalized && (
        <div className="no-print mb-5 flex items-center gap-4">
          <WaxSeal />
          <div className="min-w-0">
            <p className="font-display text-xl font-medium tracking-[-0.02em]">This week is sealed</p>
            <p className="text-sm text-muted-foreground">{week.finalizedAt ? `Finalized ${week.finalizedAt}` : 'Finalized'}</p>
          </div>
        </div>
      )}

      {kind === 'weekly' && <ReflectionEditor member={member} weekKey={key} />}
      <CoverSend member={member} kind={kind} periodKey={kind === 'weekly' ? key : month} />

      <article
        className="report-paper rounded-3xl p-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] md:p-7"
        style={{ background: C.page, color: C.text }}
      >
        {kind === 'weekly' ? <WeeklyReport member={member} weekKey={key} week={week} /> : <MonthlyReport member={member} month={month} />}
        <footer className="mt-8 border-t pt-3 text-center text-[10px]" style={{ borderColor: C.line, color: C.muted }}>
          KAIRIX · Personal performance report for {member.name} · Prepared for coach, nutritionist and client review
        </footer>
      </article>
    </>
  )
}
