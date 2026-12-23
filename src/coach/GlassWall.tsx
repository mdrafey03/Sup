import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { MiniGlass } from '@/components/alive/MiniGlass'
import { Panel } from '@/components/shared/page'
import { buttonVariants } from '@/components/ui/button'
import type { BoardRow } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { daysSince, nudgeText, sandLeft, waLink } from './board-text'

const COLOR: Record<BoardRow['status'], string> = { green: 'var(--volt)', amber: 'var(--warning)', red: 'var(--destructive)', grey: 'var(--muted-foreground)' }

const quietText = (row: BoardRow, today: string) => {
  const quiet = daysSince(row.lastLog, today)
  if (quiet === null) return 'No log yet'
  return quiet <= 0 ? 'Logged today' : quiet === 1 ? 'Logged yesterday' : `Quiet for ${quiet} days`
}

/** Every active client as an hourglass. Logging turns it over; the sand runs down while they're quiet. */
export function GlassWall({ rows, today }: { rows: BoardRow[]; today: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const active = rows.filter((r) => r.status !== 'grey').sort((a, b) => sandLeft(a, today) - sandLeft(b, today))
  if (!active.length) return null
  const open = active.find((r) => r.fileId === openId)
  return (
    <Panel className="mb-4">
      <h2 className="font-display text-lg font-extrabold">Who needs you today</h2>
      <p className="text-sm text-muted-foreground">Logging fills a client’s glass. It runs down while they’re quiet. Tap one.</p>
      <div className="mt-4 grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-10">
        {active.map((r) => (
          <button
            key={r.fileId}
            type="button"
            aria-pressed={r.fileId === openId}
            aria-label={`${r.name}. ${quietText(r, today)}`}
            onClick={() => setOpenId(r.fileId === openId ? null : r.fileId)}
            className={cn('flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl px-1 py-3 transition-colors hover:bg-muted', r.fileId === openId && 'bg-muted')}
          >
            <MiniGlass level={sandLeft(r, today)} color={COLOR[r.status]} className="h-16" />
            <span className="w-full truncate text-center text-sm font-medium">{r.name.split(' ')[0]}</span>
          </button>
        ))}
      </div>
      {open && (
        <div className="mt-3 rounded-xl bg-muted/70 p-4">
          <p className="text-sm font-semibold">
            {open.name}. <span className="font-normal text-muted-foreground">{quietText(open, today)}</span>
          </p>
          <p className="mt-2 text-sm">{nudgeText(open, today)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={waLink(open.phone, nudgeText(open, today))} target="_blank" rel="noreferrer" className={buttonVariants({ size: 'sm' })}>
              <MessageCircle aria-hidden />
              Open in WhatsApp
            </a>
            <Link to={`/files/${open.fileId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Open file
            </Link>
          </div>
        </div>
      )}
    </Panel>
  )
}
