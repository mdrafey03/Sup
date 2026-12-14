import { useState } from 'react'
import { Panel } from '@/components/shared/page'
import { addDays, dayIndexOf, weekKeyOf } from '@/lib/dates'
import { bodyScore, daySnapshot, ratingBand } from '@/lib/checkin'
import { num } from '@/lib/metrics'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'

const short = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** The last seven daily check-ins for one person, newest first: what a coach scans each evening. */
export function CheckInHistory({ member }: { member: Member }) {
  const [today] = useState(() => new Date())
  const rows = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, -i)
    const week = weekKeyOf(date)
    const day = dayIndexOf(date)
    const checkIn = member.weeks[week]?.fitness[day]?.checkIn
    const snap = daySnapshot(member, week, day)
    const body = bodyScore(snap, checkIn?.ratings ?? {}, num(checkIn?.water))
    return { date, checkIn, snap, body }
  })

  const cell = (n: number | undefined, goodHigh = false) => {
    if (n === undefined) return <span className="text-muted-foreground">–</span>
    const band = ratingBand(n)
    const bad = goodHigh ? band === 'low' : band === 'high' || band === 'very high'
    return <span className={cn('font-semibold tabular-nums', bad && 'text-warning')}>{n}</span>
  }

  return (
    <Panel className="overflow-x-auto p-0 md:p-0">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-[11px] text-muted-foreground uppercase">
            {['Day', 'Body score', 'Intensity', 'Load', 'Energy', 'Sleep quality', 'Soreness', 'Fatigue', 'Stress', 'Water', 'Sleep', 'Sent'].map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ date, checkIn, snap, body }) => (
            <tr key={date.toDateString()} className="border-b border-border last:border-0">
              <th scope="row" className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                {short.format(date)}
              </th>
              <td className="px-3 py-2 font-black tabular-nums">{checkIn ? (body.score ?? '–') : '–'}</td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.intensity)}</td>
              <td className="px-3 py-2 tabular-nums">
                {checkIn?.ratings.intensity !== undefined && snap.minutes ? Math.round(checkIn.ratings.intensity * snap.minutes) : '–'}
              </td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.energy, true)}</td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.sleepQuality, true)}</td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.soreness)}</td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.fatigue)}</td>
              <td className="px-3 py-2">{cell(checkIn?.ratings.stress)}</td>
              <td className="px-3 py-2 tabular-nums">{checkIn?.water ? `${checkIn.water} L` : '–'}</td>
              <td className="px-3 py-2 tabular-nums">{snap.sleep !== null ? `${snap.sleep} h` : '–'}</td>
              <td className="px-3 py-2 text-xs">{checkIn?.sentAt ? <span className="font-semibold text-success">Sent</span> : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.some((r) => r.checkIn?.notes?.trim()) && (
        <ul className="flex flex-col gap-1 border-t border-border px-3 py-2 text-xs">
          {rows
            .filter((r) => r.checkIn?.notes?.trim())
            .map((r) => (
              <li key={r.date.toDateString()}>
                <span className="font-semibold">{short.format(r.date)}:</span> {r.checkIn!.notes}
              </li>
            ))}
        </ul>
      )}
    </Panel>
  )
}
