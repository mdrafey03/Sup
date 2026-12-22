import { ArrowDown, ArrowUp, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, Panel, StatTile } from '@/components/shared/page'
import { buttonVariants } from '@/components/ui/button'
import { isoDay, parseDay } from '@/lib/checkin-summary'
import { coachingApi, coachingErrorMessage, type BoardFlag, type BoardRow } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { STAGE_LABEL } from './Pipeline'

/**
 * The coach's morning view: one card per client, the people who need you first.
 * Colours and flags are worked out on the server (shared/board.ts), so they match the tests.
 */

type Filter = 'all' | 'attention' | 'review' | 'paused'

const DOT: Record<BoardRow['status'], string> = {
  green: 'bg-primary shadow-[0_0_8px_var(--volt)]',
  amber: 'bg-[#f2b45a]',
  red: 'bg-[#ff7a6b]',
  grey: 'bg-muted-foreground/40',
}

const STATUS_TEXT: Record<BoardRow['status'], string> = {
  green: 'Logged today',
  amber: 'Nothing yet today',
  red: 'Quiet',
  grey: 'Not active',
}

const FLAG_ICON: Record<BoardFlag['key'], string> = {
  erase: '🗑️',
  doctor: '🩺',
  renewal: '💸',
  load: '⚡',
  weight: '📈',
  sleep: '😴',
  strain: '🤕',
  questions: '❓',
  note: '📝',
}

const CHECKIN_TEXT = { due: 'Check-in due', overdue: 'Check-in overdue', review: 'Check-in to review' } as const

const daysSince = (from: string | null, today: string) => (from ? Math.round((parseDay(today).getTime() - parseDay(from).getTime()) / 86_400_000) : null)

/** WhatsApp link: Indian 10-digit numbers get +91; no number opens the contact picker. */
export function waLink(phone: string, text: string) {
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = `91${digits}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function nudgeText(row: BoardRow, today: string) {
  const first = row.name.split(' ')[0]
  const quiet = daysSince(row.lastLog, today)
  if (row.status === 'red')
    return quiet === null
      ? `Hi ${first}, haven't seen your first log yet. All good? Even a quick one (weight, water, steps) helps me coach you.`
      : `Hi ${first}, haven't seen your log for ${quiet} days. All good? Even a quick one helps me keep your plan on track.`
  if (row.checkin === 'overdue' || row.checkin === 'due') return `Hi ${first}, your check-in is waiting in the app. 5 minutes, and I'll reply with next week's changes.`
  return `Hi ${first}, quick reminder to log today. You've got this.`
}

const needsAttention = (r: BoardRow) => r.status === 'red' || r.checkin === 'overdue' || r.checkin === 'review' || r.flags.length > 0

function ClientCard({ row, today }: { row: BoardRow; today: string }) {
  const quiet = daysSince(row.lastLog, today)
  const facts = [
    row.todayScore !== null ? `Today ${row.todayScore}%` : null,
    row.avgScore7 !== null ? `7-day ${row.avgScore7}%` : null,
    row.streak > 1 ? `${row.streak}-day streak` : null,
    row.sessionsPlanned ? `Sessions ${row.sessionsDone}/${row.sessionsPlanned}` : null,
  ].filter(Boolean)
  const nudge = row.status === 'red' || row.status === 'amber' || row.checkin === 'overdue' || row.checkin === 'due'
  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', DOT[row.status])} />
            <Link to={`/files/${row.fileId}`} className="truncate font-display text-lg font-extrabold hover:underline">
              {row.name}
            </Link>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {row.status === 'grey' ? STAGE_LABEL[row.stage] : STATUS_TEXT[row.status]}
            {row.status === 'red' && (quiet === null ? ' · no logs yet' : ` ${quiet} days`)}
          </p>
        </div>
        {row.weightAvg7 !== null && (
          <p className="shrink-0 text-right">
            <span className="font-display text-lg font-extrabold tabular-nums">{row.weightAvg7} kg</span>
            {row.weightTrend !== null && row.weightTrend !== 0 && (
              <span className="flex items-center justify-end gap-0.5 text-xs text-muted-foreground tabular-nums">
                {row.weightTrend > 0 ? <ArrowUp className="size-3" aria-label="up" /> : <ArrowDown className="size-3" aria-label="down" />}
                {Math.abs(row.weightTrend)} kg vs last week
              </span>
            )}
          </p>
        )}
      </div>

      {facts.length > 0 && <p className="text-sm tabular-nums">{facts.join(' · ')}</p>}

      {(row.checkin || row.flags.length > 0) && (
        <ul className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {row.checkin && (
            <li className={cn('rounded-full px-2.5 py-1', row.checkin === 'due' ? 'bg-muted' : 'bg-primary/15 text-primary')}>{CHECKIN_TEXT[row.checkin]}</li>
          )}
          {row.flags.map((f) => (
            <li key={f.key} className="rounded-full bg-muted px-2.5 py-1" title={f.text}>
              <span aria-hidden>{FLAG_ICON[f.key]} </span>
              {f.text}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap gap-2">
        <Link to={`/files/${row.fileId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Open
        </Link>
        {row.checkin === 'review' && (
          <Link to={`/reviews/${row.fileId}`} className={buttonVariants({ size: 'sm' })}>
            Review check-in
          </Link>
        )}
        {nudge && row.status !== 'grey' && (
          <a href={waLink(row.phone, nudgeText(row, today))} target="_blank" rel="noreferrer" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <MessageCircle aria-hidden />
            Nudge on WhatsApp
          </a>
        )}
      </div>
    </Panel>
  )
}

export function ClientBoard() {
  const [today] = useState(() => isoDay(new Date()))
  const [rows, setRows] = useState<BoardRow[] | null>(null)
  const [upcoming, setUpcoming] = useState<{ fileId: string; name: string; on: number }[]>([])
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    let cancelled = false
    coachingApi
      .board(today)
      .then((b) => {
        if (cancelled) return
        setRows(b.rows)
        setUpcoming(b.upcomingErase)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setRows([])
        toast.error(coachingErrorMessage(e))
      })
    return () => {
      cancelled = true
    }
  }, [today])

  if (rows === null) return <Panel>Loading your clients…</Panel>
  if (rows.length === 0) return <EmptyState title="No clients on the board yet" description="Clients appear here once they join with their invite." />

  const active = rows.filter((r) => r.status !== 'grey')
  const shown = rows.filter((r) =>
    filter === 'attention' ? needsAttention(r) : filter === 'review' ? r.checkin === 'review' : filter === 'paused' ? r.status === 'grey' : true,
  )
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: rows.length },
    { value: 'attention', label: 'Needs attention', count: rows.filter(needsAttention).length },
    { value: 'review', label: 'Check-ins to review', count: rows.filter((r) => r.checkin === 'review').length },
    { value: 'paused', label: 'Paused or not started', count: rows.filter((r) => r.status === 'grey').length },
  ]

  return (
    <section aria-label="Client board">
      {upcoming.length > 0 && (
        <Panel className="mb-4 border border-primary/40">
          <p className="text-sm font-semibold">Data erased automatically soon (12 months after coaching ended)</p>
          <ul className="mt-1 text-sm">
            {upcoming.map((u) => (
              <li key={u.fileId}>
                <Link to={`/files/${u.fileId}`} className="font-semibold hover:underline">
                  {u.name}
                </Link>{' '}
                · {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(u.on))}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Active clients" value={String(active.length)} />
        <StatTile label="Logged today" value={String(rows.filter((r) => r.status === 'green').length)} note={`of ${active.length}`} />
        <StatTile label="Quiet 2+ days" value={String(rows.filter((r) => r.status === 'red').length)} note="send a nudge" />
        <StatTile label="Check-ins to review" value={String(rows.filter((r) => r.checkin === 'review').length)} />
      </div>
      <div role="group" aria-label="Show" className="mt-4 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors',
              filter === f.value ? 'bg-brand-gradient text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {f.label} <span className="tabular-nums opacity-80">{f.count}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No one here right now.</p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <ClientCard key={r.fileId} row={r} today={today} />
          ))}
        </div>
      )}
    </section>
  )
}
