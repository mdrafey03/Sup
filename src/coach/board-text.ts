import { parseDay } from '@/lib/checkin-summary'
import type { BoardRow } from '@/lib/coaching-api'

/** Words and numbers shared by the board's cards and its wall of hourglasses. */

export const daysSince = (from: string | null, today: string) => (from ? Math.round((parseDay(today).getTime() - parseDay(from).getTime()) / 86_400_000) : null)

/** Sand left in a client's glass: full on a day they logged, then running down with each quiet day. */
export function sandLeft(row: BoardRow, today: string) {
  const quiet = daysSince(row.lastLog, today)
  return quiet === null ? 0.04 : ([1, 0.55, 0.28, 0.14][Math.max(0, quiet)] ?? 0.04)
}

/** WhatsApp link: Indian 10-digit numbers get +91; no number opens the contact picker. */
export function waLink(phone: string, text: string) {
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = `91${digits}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export function nudgeText(row: BoardRow, today: string) {
  const first = row.name.split(' ')[0]
  const quiet = daysSince(row.lastLog, today)
  if (row.status === 'red')
    return quiet === null
      ? `Hi ${first}, haven't seen your first log yet. All good? Even a quick one (weight, water, steps) helps me coach you.`
      : `Hi ${first}, haven't seen your log for ${quiet} days. All good? Even a quick one helps me keep your plan on track.`
  if (row.checkin === 'overdue' || row.checkin === 'due') return `Hi ${first}, your check-in is waiting in the app. 5 minutes, and I'll reply with next week's changes.`
  if (row.status === 'green') return `Hi ${first}, saw today's log. Nice work, keep it going.`
  return `Hi ${first}, quick reminder to log today. You've got this.`
}
