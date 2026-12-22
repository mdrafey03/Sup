import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Field } from '@/components/shared/fields'
import { PageHeader, Panel, SectionHeading } from '@/components/shared/page'
import { ProgressRing } from '@/components/shared/ProgressRing'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { COACH_WINDOWS, DROP_FLAG, checkIn, rankClients, type ClientRow, type CoachWindow } from '@/lib/coach'
import { shiftWeek, weekKeyOf, weekRangeLabel } from '@/lib/dates'
import { blankMember } from '@/lib/factory'
import { formatNumber, withUnit } from '@/lib/metrics'
import { usePhotoUrl } from '@/lib/photos'
import { RATING_LABEL, type Rating, type ScoreItem } from '@/lib/report'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { mutate, useHub } from '@/store/hub'
import { WhoopPanel } from '@/components/whoop/WhoopPanel'
import { CheckInHistory } from '@/components/checkin/CheckInHistory'

const RATING_TONE: Record<Rating, string> = {
  star: 'text-[var(--fuel)]',
  good: 'text-[var(--fuel)]',
  fair: 'text-amber-500',
  work: 'text-destructive',
  none: 'text-muted-foreground',
}

const RING_COLOR: Record<Rating, string> = {
  star: 'var(--fuel)',
  good: 'var(--fuel)',
  fair: '#f2b45a',
  work: 'var(--train)',
  none: 'var(--muted-foreground)',
}

const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n)}%`)

function ChangeTag({ change, flagged }: { change: number | null; flagged: boolean }) {
  if (change === null) return <span className="text-xs text-muted-foreground">No earlier data</span>
  const rounded = Math.round(change * 100)
  const Icon = rounded < 0 ? ArrowDown : ArrowUp
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
        flagged ? 'bg-destructive/15 text-destructive' : rounded < 0 ? 'bg-muted text-muted-foreground' : 'bg-[var(--fuel)]/15 text-[var(--fuel)]',
      )}
    >
      {rounded !== 0 && <Icon aria-hidden className="size-3" />}
      {rounded > 0 ? '+' : ''}
      {rounded}% vs previous
    </span>
  )
}

function PartBar({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <div className="min-w-0">
      <div className="flex justify-between gap-2 text-[11px] font-semibold text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">{pct(value)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </div>
    </div>
  )
}

function RenameForm({ member, onDone }: { member: Member; onDone: () => void }) {
  const [name, setName] = useState(member.name)
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        const trimmed = name.trim()
        if (trimmed && trimmed !== member.name) {
          mutate((_, draft) => void (draft.members[member.id].name = trimmed))
          toast.success(`Renamed to ${trimmed}`)
        }
        onDone()
      }}
    >
      <Input aria-label={`New name for ${member.name}`} value={name} onChange={(e) => setName(e.target.value)} autoFocus className="h-9" />
      <Button type="submit" size="icon-sm" variant="outline" aria-label="Save name">
        <Check aria-hidden />
      </Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Cancel rename" onClick={onDone}>
        <X aria-hidden />
      </Button>
    </form>
  )
}

function ClientCard({
  row,
  days,
  active,
  selected,
  onOpen,
  onCheckIn,
}: {
  row: ClientRow
  days: number
  active: boolean
  selected: boolean
  onOpen: () => void
  onCheckIn: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const { member, current } = row
  return (
    <li className={cn('glass rounded-2xl p-4', row.flagged && 'ring-2 ring-destructive/50', selected && 'ring-2 ring-primary/60')}>
      <div className="flex items-start gap-4">
        <div className="flex flex-col items-center gap-1">
          <span className="font-display text-xs font-black text-muted-foreground">#{row.rank}</span>
          <ProgressRing value={current.score} size={68} stroke={7} label={`${member.name} compliance over ${days} days`} color={RING_COLOR[row.rating]}>
            <span className="font-display text-lg leading-none font-black tabular-nums">{current.score}</span>
          </ProgressRing>
        </div>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <RenameForm member={member} onDone={() => setRenaming(false)} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-display text-lg font-extrabold">{member.name || 'Unnamed'}</h3>
              {active && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary uppercase">Open now</span>}
              {row.flagged && (
                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-bold text-destructive uppercase">
                  <AlertTriangle aria-hidden className="size-3" />
                  Dropped
                </span>
              )}
            </div>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className={cn('text-xs font-semibold', RATING_TONE[row.rating])}>{RATING_LABEL[row.rating]}</span>
            <ChangeTag change={row.change} flagged={row.flagged} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <PartBar label={`Train ${current.trainingDays}/${current.trainingTarget}`} value={current.parts.training} color="var(--train)" />
            <PartBar label={`Food ${current.foodDays}/${days}`} value={current.parts.food} color="var(--fuel)" />
            <PartBar
              label={current.parts.supplements === null ? 'No stack' : `Supps ${current.supplementDays}/${days}`}
              value={current.parts.supplements}
              color="var(--body)"
            />
          </div>
        </div>
      </div>
      {!renaming && (
        <div className="mt-3 flex flex-wrap justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => setRenaming(true)}>
            <Pencil aria-hidden />
            Rename
          </Button>
          <Button variant={selected ? 'default' : 'outline'} size="sm" onClick={onCheckIn} aria-pressed={selected}>
            <ClipboardCheck aria-hidden />
            Check-in
          </Button>
          <Button variant="outline" size="sm" onClick={onOpen}>
            {active ? 'Go to Today' : 'Switch to'}
          </Button>
        </div>
      )}
    </li>
  )
}

function AddClient({ onAdded }: { onAdded: (id: string) => void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const trimmed = name.trim()
        if (!trimmed) return
        const member = blankMember(trimmed)
        mutate((_, draft) => void (draft.members[member.id] = member))
        setName('')
        toast.success(`${trimmed} added as a client`)
        onAdded(member.id)
      }}
    >
      <Field label="New client name" className="flex-1" value={name} onChange={setName} />
      <Button type="submit" variant="outline" disabled={!name.trim()} className="h-11">
        <Plus aria-hidden />
        Add client
      </Button>
    </form>
  )
}

/* ---------- Weekly check-in ---------- */

function FrontPhoto({ id, label }: { id?: string; label: string }) {
  const url = usePhotoUrl(id)
  return url ? (
    <img src={url} alt={`Front profile, ${label}`} loading="lazy" decoding="async" className="aspect-[3/4] w-full rounded-xl object-cover" />
  ) : (
    <div className="flex aspect-[3/4] w-full items-center justify-center rounded-xl bg-muted p-3 text-center text-xs text-muted-foreground">
      No front photo for {label.toLowerCase()}
    </div>
  )
}

function Delta({ change, unit, lowerIsBetter }: { change: number | null; unit: string; lowerIsBetter?: boolean }) {
  if (change === null || change === 0) return <span className="text-muted-foreground">{change === 0 ? '0' : '—'}</span>
  const good = lowerIsBetter ? change < 0 : change > 0
  return (
    <span className={cn('font-semibold tabular-nums', good ? 'text-[var(--fuel)]' : 'text-[var(--train)]')}>
      {change > 0 ? '+' : ''}
      {withUnit(change, unit)}
    </span>
  )
}

/** Measurements where going down is the win for a fat-loss client. */
const LOWER_IS_BETTER = new Set(['weight', 'bf', 'bmi', 'abd', 'waist', 'hip'])

function ScoreRow({ last, current }: { last?: ScoreItem; current?: ScoreItem }) {
  const item = current ?? last!
  return (
    <tr className="border-b border-border/60 last:border-0">
      <th scope="row" className="py-2 pr-2 text-left font-medium">{item.label}</th>
      <td className="py-2 pr-2 text-right tabular-nums">
        {last ? last.actual : '—'}
        <div className={cn('text-[11px]', RATING_TONE[last?.rating ?? 'none'])}>{last ? RATING_LABEL[last.rating] : ''}</div>
      </td>
      <td className="py-2 text-right tabular-nums">
        {current ? current.actual : '—'}
        <div className={cn('text-[11px]', RATING_TONE[current?.rating ?? 'none'])}>{current ? RATING_LABEL[current.rating] : ''}</div>
      </td>
    </tr>
  )
}

function CheckInView({ member }: { member: Member }) {
  const thisWeek = weekKeyOf()
  const [week, setWeek] = useState(thisWeek)
  const c = checkIn(member, week)
  const lastLabel = weekRangeLabel(c.previousWeek, { year: false })
  const currentLabel = weekRangeLabel(week, { year: false })
  const measures = c.measures.filter((m) => m.last !== null || m.current !== null)
  const ids = [...new Set([...c.scores.last, ...c.scores.current].map((s) => s.id))]

  return (
    <section className="mt-8">
      <SectionHeading
        title={`${member.name || 'Unnamed'}: weekly check-in`}
        description="This week next to the week before."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" aria-label="Earlier week" onClick={() => setWeek(shiftWeek(week, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-32 text-center text-sm font-semibold tabular-nums">{currentLabel}</span>
            <Button variant="outline" size="icon-sm" aria-label="Later week" disabled={week >= thisWeek} onClick={() => setWeek(shiftWeek(week, 1))}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['Last week', lastLabel, c.photos.last],
                ['This week', currentLabel, c.photos.current],
              ] as const
            ).map(([title, range, photo]) => (
              <div key={title}>
                <div className="mb-1.5 text-xs font-bold text-[var(--body)] uppercase">{title}</div>
                <div className="mb-2 text-[11px] text-muted-foreground">{range}</div>
                <FrontPhoto id={photo} label={title} />
              </div>
            ))}
          </div>
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel>
            <h3 className="mb-2 text-sm font-bold text-[var(--body)]">Body</h3>
            {measures.length === 0 ? (
              <p className="text-sm text-muted-foreground">No measurements logged in Body log for these two weeks.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-muted-foreground uppercase">
                    <th className="pb-1 text-left font-bold">Measure</th>
                    <th className="pb-1 text-right font-bold">Last</th>
                    <th className="pb-1 text-right font-bold">This</th>
                    <th className="pb-1 text-right font-bold">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {measures.map((m) => (
                    <tr key={m.key} className="border-b border-border/60 last:border-0">
                      <th scope="row" className="py-1.5 pr-2 text-left font-medium">{m.label}</th>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{withUnit(m.last, m.unit)}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{withUnit(m.current, m.unit)}</td>
                      <td className="py-1.5 text-right">
                        <Delta change={m.change} unit={m.unit} lowerIsBetter={LOWER_IS_BETTER.has(m.key)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
          <Panel>
            <h3 className="mb-2 text-sm font-bold text-[var(--train)]">Scorecard</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] text-muted-foreground uppercase">
                  <th className="pb-1 text-left font-bold">Habit</th>
                  <th className="pb-1 text-right font-bold">Last week</th>
                  <th className="pb-1 text-right font-bold">This week</th>
                </tr>
              </thead>
              <tbody>
                {ids.map((id) => (
                  <ScoreRow key={id} last={c.scores.last.find((s) => s.id === id)} current={c.scores.current.find((s) => s.id === id)} />
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      </div>
    </section>
  )
}

export function CoachPage() {
  const doc = useHub((s) => s.doc)
  const navigate = useNavigate()
  const [days, setDays] = useState<CoachWindow>(7)
  const [selectedId, setSelectedId] = useState(doc.activeId)
  const rows = rankClients(doc, days)
  const flagged = rows.filter((r) => r.flagged)
  const selected = doc.members[selectedId] ?? doc.members[doc.activeId]
  const average = rows.length ? Math.round(rows.reduce((a, r) => a + r.current.score, 0) / rows.length) : 0

  function open(id: string) {
    if (id !== doc.activeId) {
      mutate((_, draft) => void (draft.activeId = id))
      toast.success(`Switched to ${doc.members[id].name}`)
    }
    void navigate('/')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Coach mode"
        title="Clients"
        description={`Ranked by compliance: training days, food logged and supplements taken. A client is flagged when compliance falls ${DROP_FLAG * 100}% or more against the previous ${days} days.`}
        actions={
          <Segmented
            label="Compliance window"
            value={String(days)}
            onChange={(v) => setDays(Number(v) as CoachWindow)}
            options={COACH_WINDOWS.map((d) => ({ value: String(d), label: `${d} days` }))}
          />
        }
      />

      <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <Panel className="flex items-center gap-4">
          <ProgressRing value={average} size={96} stroke={9} label={`Average client compliance over ${days} days`} />
          <div>
            <div className="text-xs font-semibold text-muted-foreground">Average compliance</div>
            <div className="font-display text-2xl font-black tabular-nums">{formatNumber(rows.length, 0)} clients</div>
            <div className="text-xs text-muted-foreground">Last {days} days</div>
          </div>
        </Panel>
        <Panel className={cn(flagged.length > 0 && 'ring-2 ring-destructive/40')}>
          <div className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle aria-hidden className={cn('size-4', flagged.length ? 'text-destructive' : 'text-muted-foreground')} />
            {flagged.length ? `${flagged.length} need${flagged.length === 1 ? 's' : ''} a check-in` : 'Nobody has dropped off'}
          </div>
          {flagged.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {flagged.map((r) => (
                <li key={r.member.id}>
                  <Button variant="outline" size="sm" onClick={() => setSelectedId(r.member.id)}>
                    {r.member.name} {r.previous.score} → {r.current.score}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Every client is within {DROP_FLAG * 100}% of their previous {days} days.</p>
          )}
        </Panel>
      </div>

      <section className="mt-8">
        <SectionHeading title="Ranking" description={`Best compliance over the last ${days} days first.`} />
        <ol className="grid gap-3 lg:grid-cols-2">
          {rows.map((row) => (
            <ClientCard
              key={row.member.id}
              row={row}
              days={days}
              active={row.member.id === doc.activeId}
              selected={row.member.id === selected.id}
              onOpen={() => open(row.member.id)}
              onCheckIn={() => setSelectedId(row.member.id)}
            />
          ))}
        </ol>
        <Panel className="mt-3">
          <AddClient onAdded={setSelectedId} />
        </Panel>
      </section>

      <CheckInView key={selected.id} member={selected} />

      <section className="mt-8">
        <SectionHeading
          title={`${selected.name || 'Client'}: daily check-ins`}
          description="Last seven days of post-training reports. Amber marks a high soreness, fatigue or stress, or low energy."
        />
        <CheckInHistory member={selected} />
      </section>

      <section className="mt-8">
        <SectionHeading title={`${selected.name || 'Client'}: devices`} description="Sleep, resting heart rate, HRV and recovery from their WHOOP band." />
        <WhoopPanel key={selected.id} memberId={selected.id} isClient />
      </section>
    </div>
  )
}
