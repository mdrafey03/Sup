import { forwardRef } from 'react'
import { markUrl } from '@/components/brand/Logo'
import type { BodyScore, DaySnapshot } from '@/lib/checkin'
import { ratingBand } from '@/lib/checkin'
import type { DayReview, GoalStatus } from '@/lib/daily'
import type { CheckInRating, DailyPlan, Member } from '@/lib/types'
import { CHECKIN_RATINGS } from '@/lib/types'

/**
 * The card sent to the trainer, morning (plan) or night (report). Fixed width and
 * fixed colours so the saved image looks the same on every phone, in either theme.
 */

const C = {
  page: '#120c0b',
  card: '#1d1513',
  line: 'rgba(255,255,255,0.09)',
  text: '#fbeee8',
  muted: '#bfa69d',
  coral: '#ff7a66',
  green: '#3fd0a4',
  blue: '#5aa9ff',
  violet: '#b79cff',
  gold: '#f5c451',
  amber: '#ffb020',
  red: '#ff6b6b',
}

const STATUS: Record<GoalStatus, { color: string; label: string }> = {
  hit: { color: C.green, label: 'Hit' },
  close: { color: C.amber, label: 'Close' },
  missed: { color: C.red, label: 'Missed' },
  open: { color: C.muted, label: 'To do' },
}

const BAND_COLOR = { none: C.muted, low: C.green, moderate: C.blue, high: C.amber, 'very high': C.coral } as const

function Ring({ value, color, size = 86, children }: { value: number; color: string; size?: number; children: React.ReactNode }) {
  const r = (size - 10) / 2
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={8} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </div>
    </div>
  )
}

function Section({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ width: 4, height: 14, borderRadius: 4, background: color }} />
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.text }}>{title}</span>
      </div>
      {children}
    </div>
  )
}

function Header({ member, title, date }: { member: Member; title: string; date: string }) {
  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 18,
        padding: '16px 18px',
        background: 'linear-gradient(135deg, #2a1511, #120c0b 70%)',
        border: `1px solid ${C.line}`,
      }}
    >
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, background: 'linear-gradient(90deg, #ef564b, #f3a275, #f7ee9f)' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src={markUrl} alt="" style={{ width: 26, height: 26, borderRadius: 7 }} />
        <span style={{ fontSize: 13, fontWeight: 800, background: 'linear-gradient(110deg,#ef564b,#f7ee9f)', WebkitBackgroundClip: 'text', color: 'transparent' }}>
          Fit Track
        </span>
      </div>
      <div style={{ marginTop: 12, fontSize: 10, fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#f3a275' }}>{title}</div>
      <div style={{ marginTop: 4, fontSize: 26, fontWeight: 900, lineHeight: 1.05, color: C.text }}>{member.name || 'Client'}</div>
      <div style={{ marginTop: 4, fontSize: 12, color: C.muted }}>{date}</div>
    </div>
  )
}

const sheet: React.CSSProperties = {
  width: 420,
  padding: 18,
  background: C.page,
  color: C.text,
  fontFamily: "'Plus Jakarta Sans Variable', system-ui, sans-serif",
  borderRadius: 24,
}

/** Morning: what I've committed to today. */
export const PlanCard = forwardRef<HTMLDivElement, { member: Member; date: string; plan: DailyPlan; review: DayReview }>(
  function PlanCard({ member, date, plan, review }, ref) {
    return (
      <div ref={ref} style={sheet}>
        <Header member={member} title="Today's goals" date={date} />
        {plan.focus?.trim() && (
          <div style={{ marginTop: 14, borderRadius: 14, padding: '12px 14px', background: 'rgba(245,196,81,0.1)', border: `1px solid rgba(245,196,81,0.35)` }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.gold }}>Focus</div>
            <div style={{ marginTop: 4, fontSize: 15, fontWeight: 700, color: C.text }}>{plan.focus.trim()}</div>
          </div>
        )}
        <Section title="Targets" color={C.coral}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {review.rows.map((row) => (
              <div key={row.key} style={{ borderRadius: 12, padding: '10px 12px', background: C.card, border: `1px solid ${C.line}` }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{row.label}</div>
                <div style={{ marginTop: 2, fontSize: 18, fontWeight: 900, color: C.text }}>{row.target}</div>
              </div>
            ))}
          </div>
        </Section>
        {review.habits.length > 0 && (
          <Section title="Habits" color={C.green}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {review.habits.map((h) => (
                <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.text }}>
                  <span style={{ width: 16, height: 16, borderRadius: 5, border: `2px solid ${C.green}`, flexShrink: 0 }} />
                  {h.label}
                </div>
              ))}
            </div>
          </Section>
        )}
        <div style={{ marginTop: 16, fontSize: 10, color: C.muted, textAlign: 'center' }}>Report at night with how each one went · Fit Track</div>
      </div>
    )
  },
)

/** Night: goals checked against the day, plus how the body feels. */
export const ReportCard = forwardRef<
  HTMLDivElement,
  {
    member: Member
    date: string
    review: DayReview | null
    snap: DaySnapshot
    body: BodyScore
    ratings: Partial<Record<CheckInRating, number>>
    water: number | null
    notes: string
  }
>(function ReportCard({ member, date, review, snap, body, ratings, water, notes }, ref) {
  const bodyColor = body.score === null ? C.muted : body.score >= 75 ? C.green : body.score >= 55 ? C.blue : body.score >= 40 ? C.amber : C.red
  const goalsPct = review?.score ?? null
  const tiles: [string, string, string][] = [
    ['Steps', snap.steps !== null ? Math.round(snap.steps).toLocaleString('en-IN') : '—', C.coral],
    ['Burned', snap.burn !== null ? `${Math.round(snap.burn).toLocaleString('en-IN')} kcal` : '—', C.coral],
    ['Sleep', snap.sleep !== null ? `${snap.sleep} h` : '—', C.blue],
    ['Recovery', snap.recovery !== null ? `${snap.recovery}%` : '—', C.green],
    ['Water', water !== null ? `${water} / ${body.hydrationTarget} L` : '—', C.blue],
    ['Protein', snap.protein ? `${Math.round(snap.protein)} g` : '—', C.green],
  ]
  return (
    <div ref={ref} style={sheet}>
      <Header member={member} title="Daily report" date={date} />

      <div style={{ marginTop: 14, display: 'flex', gap: 10 }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, background: C.card, border: `1px solid ${C.line}` }}>
          <Ring value={body.score ?? 0} color={bodyColor} size={72}>
            <span style={{ fontSize: 20, fontWeight: 900, color: C.text }}>{body.score ?? '—'}</span>
          </Ring>
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.muted }}>Body score</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: bodyColor }}>{body.label}</div>
            <div style={{ fontSize: 11, color: C.muted, textTransform: 'capitalize' }}>Load: {body.load}</div>
          </div>
        </div>
        {review && review.total > 0 && (
          <div style={{ width: 128, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 16, padding: 10, background: C.card, border: `1px solid ${C.line}` }}>
            <Ring value={goalsPct ?? 0} color={C.gold} size={64}>
              <span style={{ fontSize: 15, fontWeight: 900, color: C.text }}>
                {review.done}/{review.total}
              </span>
            </Ring>
            <div style={{ marginTop: 4, fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: C.muted }}>Goals hit</div>
          </div>
        )}
      </div>

      {review && review.rows.length > 0 && (
        <Section title="Goals vs actual" color={C.gold}>
          <div style={{ borderRadius: 14, overflow: 'hidden', border: `1px solid ${C.line}`, background: C.card }}>
            {review.rows.map((row, i) => (
              <div
                key={row.key}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 13 }}
              >
                <span style={{ flex: 1, fontWeight: 700, color: C.text }}>{row.label}</span>
                <span style={{ color: C.text, fontWeight: 700 }}>{row.actual}</span>
                <span style={{ color: C.muted, fontSize: 11, minWidth: 84, textAlign: 'right' }}>goal {row.target}</span>
                <span
                  style={{
                    minWidth: 52,
                    textAlign: 'center',
                    fontSize: 10,
                    fontWeight: 800,
                    borderRadius: 999,
                    padding: '3px 8px',
                    color: row.status === 'open' ? C.muted : '#120c0b',
                    background: row.status === 'open' ? 'rgba(255,255,255,0.08)' : STATUS[row.status].color,
                  }}
                >
                  {STATUS[row.status].label}
                </span>
              </div>
            ))}
          </div>
          {review.habits.length > 0 && (
            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {review.habits.map((h) => (
                <span
                  key={h.id}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    borderRadius: 999,
                    padding: '4px 10px',
                    color: h.done ? '#04261b' : C.muted,
                    background: h.done ? C.green : 'rgba(255,255,255,0.07)',
                    textDecoration: h.done ? 'none' : 'line-through',
                  }}
                >
                  {h.done ? '✓ ' : ''}
                  {h.label}
                </span>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title="The day" color={C.coral}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {tiles.map(([label, value, color]) => (
            <div key={label} style={{ borderRadius: 12, padding: '8px 10px', background: `linear-gradient(160deg, ${color}26, ${C.card} 60%)`, border: `1px solid ${C.line}` }}>
              <div style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color }}>{label}</div>
              <div style={{ marginTop: 2, fontSize: 13, fontWeight: 900, color: C.text }}>{value}</div>
            </div>
          ))}
        </div>
        {snap.trained && (
          <div style={{ marginTop: 6, fontSize: 11, color: C.muted }}>
            {snap.focus ? `${snap.focus} · ` : ''}
            {snap.exercises} exercises · {snap.sets} sets{snap.supersets ? ` · ${snap.supersets} supersets` : ''}
            {snap.cardioMinutes ? ` · ${Math.round(snap.cardioMinutes)} min cardio` : ''}
          </div>
        )}
      </Section>

      <Section title="How I feel" color={C.violet}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {CHECKIN_RATINGS.map((r) => {
            const n = ratings[r.key]
            const band = n === undefined ? null : ratingBand(n)
            const color = band ? BAND_COLOR[band] : C.muted
            return (
              <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span style={{ width: 120, color: C.text, fontWeight: 600 }}>{r.label}</span>
                <span style={{ flex: 1, height: 7, borderRadius: 7, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${((n ?? 0) / 10) * 100}%`, background: color, borderRadius: 7 }} />
                </span>
                <span style={{ width: 70, textAlign: 'right', color: n === undefined ? C.muted : C.text, fontWeight: 700 }}>
                  {n === undefined ? '–' : `${n} · ${band}`}
                </span>
              </div>
            )
          })}
        </div>
        {notes.trim() && (
          <div style={{ marginTop: 10, borderRadius: 12, padding: '10px 12px', background: C.card, border: `1px solid ${C.line}`, fontSize: 12, color: C.text }}>
            <span style={{ color: C.muted, fontWeight: 700 }}>Notes: </span>
            {notes.trim()}
          </div>
        )}
      </Section>

      {body.advice.length > 0 && (
        <Section title="For tomorrow" color={C.green}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {body.advice.map((a) => (
              <div key={a} style={{ display: 'flex', gap: 8, fontSize: 12, color: C.text }}>
                <span style={{ color: C.green, fontWeight: 800 }}>→</span>
                {a}
              </div>
            ))}
          </div>
        </Section>
      )}
      <div style={{ marginTop: 16, fontSize: 10, color: C.muted, textAlign: 'center' }}>
        0 none · 1–3 low · 4–6 moderate · 7–8 high · 9–10 very high · Fit Track
      </div>
    </div>
  )
})
