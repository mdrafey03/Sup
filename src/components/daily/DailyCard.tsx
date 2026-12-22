import { logoUrl } from '@/components/brand/Logo'
import { forwardRef, type CSSProperties, type ReactNode } from 'react'
import type { BodyScore, DaySnapshot } from '@/lib/checkin'
import { ratingBand } from '@/lib/checkin'
import type { DayReview, GoalRow, GoalStatus } from '@/lib/daily'
import type { CheckInRating, DailyPlan, Member } from '@/lib/types'
import { CHECKIN_RATINGS } from '@/lib/types'

/**
 * The images sent to the trainer, in the app's look since the Dec 2026 redesign: a deep
 * green page, flat panels with thin lines, mono labels, one lime accent, the name in the
 * italic serif. Fixed width and colours, because the card is exported as an image.
 */

export const K = {
  bg: '#060a08',
  tileTop: '#111b16',
  tileBottom: '#0d1511',
  line: '#1c2a22',
  ink: '#e8efe9',
  label: '#8d9c93',
  muted: '#8d9c93',
  soft: '#a9b8ae',
  orange: '#c8f26a',
  orangeDeep: '#8fb14a',
  teal: '#6ee7b7',
  met: '#c8f26a',
  close: '#f2b45a',
  missed: '#ff7a6b',
}

const DISPLAY = "'Geist Variable', system-ui, sans-serif"
const MONO = "'Geist Mono Variable', ui-monospace, monospace"
const SERIF = "'Instrument Serif', Georgia, serif"

/** Embossed text: a crisp dark shadow under, a faint light edge on top. */
export const EMBOSS = 'none'

const STATUS: Record<GoalStatus, { color: string; word: string }> = {
  hit: { color: K.met, word: 'MET' },
  close: { color: K.close, word: 'CLOSE' },
  missed: { color: K.missed, word: 'MISSED' },
  open: { color: K.muted, word: 'TO DO' },
}

/** A flat panel with a thin line, like the app's cards. */
export const clay = (radius = 18): CSSProperties => ({
  position: 'relative',
  borderRadius: Math.min(radius, 18),
  background: `linear-gradient(180deg, ${K.tileTop} 0%, ${K.tileBottom} 100%)`,
  border: `1px solid ${K.line}`,
})

/** The logo, bottom-right on every exported card. */
function CardFooterLogo() {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 18, paddingTop: 12, borderTop: `1px solid ${K.line}` }}>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: K.label }}>Your moment. Earned.</span>
      <img src={logoUrl} alt="KAIRIX" width={120} height={27} style={{ display: 'block', height: 27, width: 120 }} />
    </div>
  )
}

export function Sheet({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: 'relative',
        width: 440,
        padding: '20px 18px 18px',
        overflow: 'hidden',
        fontFamily: DISPLAY,
        color: K.ink,
        background: `radial-gradient(120% 55% at 85% 0%, rgba(120,190,120,0.14) 0%, ${K.bg} 60%), ${K.bg}`,
      }}
    >
      {children}
      <CardFooterLogo />
    </div>
  )
}

export function HeaderTile({ member, kicker, date, badge }: { member: Member; kicker: string; date: string; badge?: string }) {
  return (
    <div style={{ ...clay(28), padding: '18px 20px 20px' }}>
      {badge && (
        <div
          style={{
            position: 'absolute',
            top: 18,
            right: 18,
            padding: '5px 10px',
            borderRadius: 10,
            fontSize: 10.5,
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: '#0d1606',
            background: K.orange,
          }}
        >
          {badge}
        </div>
      )}
      <img src={logoUrl} alt="KAIRIX" width={142} height={32} style={{ display: 'block', height: 32, width: 142 }} />
      <div style={{ marginTop: 16, fontFamily: MONO, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: K.orange }}>{kicker}</div>
      <div style={{ marginTop: 4, fontFamily: SERIF, fontStyle: 'italic', fontSize: 44, lineHeight: 1, letterSpacing: '-0.01em', color: '#dff5c4' }}>{member.name || 'Client'}</div>
      <div style={{ marginTop: 8, fontSize: 14, color: K.soft }}>{date}</div>
    </div>
  )
}

export function SectionTitle({ children, color }: { children: ReactNode; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 4px 10px' }}>
      <span style={{ width: 6, height: 6, borderRadius: 6, background: color, boxShadow: `0 0 8px ${color}` }} />
      <span style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: K.label }}>{children}</span>
    </div>
  )
}

export function AutoLabel() {
  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 500,
        letterSpacing: '0.12em',
        color: K.muted,
        border: `1px solid ${K.muted}66`,
        borderRadius: 6,
        padding: '1px 5px',
      }}
    >
      AUTO
    </span>
  )
}

function Footnote({ basis, line }: { basis: string | null; line: string }) {
  return (
    <>
      {basis && (
        <div style={{ ...clay(16), marginTop: 18, padding: '10px 14px', fontSize: 10.5, lineHeight: 1.5, color: K.muted }}>
          <b style={{ color: K.label }}>AUTO</b> targets are calculated by KAIRIX, not typed. {basis.replace(/^Auto targets are worked out from /, 'They come from ')}
        </div>
      )}
      <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, fontWeight: 500, color: K.label, textShadow: EMBOSS }}>{line}</div>
    </>
  )
}

export const capLabel: CSSProperties = { fontFamily: MONO, fontSize: 10.5, letterSpacing: '0.08em', color: K.label, textTransform: 'uppercase' }
export const bigValue: CSSProperties = { fontSize: 28, fontWeight: 500, letterSpacing: '-0.03em', color: K.ink, lineHeight: 1.1 }

/* ---------- Morning ---------- */

export const PlanCard = forwardRef<HTMLDivElement, { member: Member; date: string; plan: DailyPlan; review: DayReview }>(
  function PlanCard({ member, date, plan, review }, ref) {
    return (
      <div ref={ref}>
        <Sheet>
          <HeaderTile member={member} kicker="TODAY'S GOALS" date={date} />

          {plan.focus?.trim() && (
            <div style={{ ...clay(20), marginTop: 14, padding: '12px 16px' }}>
              <div style={capLabel}>Focus</div>
              <div style={{ marginTop: 3, fontSize: 17, fontWeight: 500, lineHeight: 1.3, textShadow: EMBOSS }}>{plan.focus.trim()}</div>
            </div>
          )}

          <SectionTitle color={K.orange}>TARGETS</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {review.rows.map((row) => (
              <div key={row.key} style={{ ...clay(20), padding: '12px 14px 14px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={capLabel}>{row.label}</span>
                  {row.auto && <AutoLabel />}
                </div>
                <div style={{ ...bigValue, marginTop: 'auto', paddingTop: 4 }}>{row.target}</div>
              </div>
            ))}
          </div>

          {review.habits.length > 0 && (
            <>
              <SectionTitle color={K.teal}>HABITS</SectionTitle>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: '0 4px' }}>
                {review.habits.map((h) => (
                  <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 15.5, fontWeight: 500, textShadow: EMBOSS }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        flexShrink: 0,
                        borderRadius: 7,
                        border: `1.5px solid ${K.teal}`,
                        background: 'rgba(110,231,183,0.10)',
                      }}
                    />
                    {h.label}
                  </div>
                ))}
              </div>
            </>
          )}

          <Footnote basis={review.basis} line="Report at night with how each one went · KAIRIX" />
        </Sheet>
      </div>
    )
  },
)

/* ---------- Night ---------- */

function StatusChip({ status }: { status: GoalStatus }) {
  const s = STATUS[status]
  return (
    <span
      style={{
        padding: '4px 9px',
        borderRadius: 9,
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.08em',
        color: status === 'open' ? K.muted : '#0d1606',
        background: status === 'open' ? 'rgba(255,255,255,0.06)' : `linear-gradient(180deg, ${s.color}, ${s.color}cc)`,
        boxShadow: 'none',
      }}
    >
      {s.word}
    </span>
  )
}

function GoalTile({ row }: { row: GoalRow }) {
  const gapColor = row.gapTone === 'good' ? K.met : row.gapTone === 'bad' ? K.missed : K.muted
  return (
    <div style={{ ...clay(20), padding: '12px 14px 13px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={capLabel}>{row.label}</span>
          {row.auto && <AutoLabel />}
        </span>
        <StatusChip status={row.status} />
      </div>
      <div style={{ marginTop: 4, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <span style={bigValue}>{row.actual}</span>
        <span style={{ textAlign: 'right', fontSize: 12, fontWeight: 500, color: K.muted, lineHeight: 1.35 }}>
          goal {row.target}
          {row.gap && (
            <>
              <br />
              <span style={{ color: gapColor }}>{row.gap}</span>
            </>
          )}
        </span>
      </div>
    </div>
  )
}

/** A raised clay dial for the body score. */
export function ScoreOrb({ value, color }: { value: number | null; color: string }) {
  const size = 104
  const stroke = 11
  const r = (size - stroke) / 2 - 2
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0, borderRadius: 999, boxShadow: 'none' }}>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0 }}>
        <circle cx={size / 2} cy={size / 2} r={r + stroke / 2 + 1} fill={K.tileTop} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1c2a22" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value ?? 0)) / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <circle cx={size / 2} cy={size / 2} r={r - stroke / 2 - 2} fill={K.tileBottom} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 500, letterSpacing: '-0.03em' }}>
        {value ?? '—'}
      </div>
    </div>
  )
}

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
  const scoreColor = body.score === null ? K.muted : body.score >= 75 ? K.met : body.score >= 55 ? K.teal : body.score >= 40 ? K.close : K.missed
  const stats: [string, string][] = [
    ['Recovery', snap.recovery !== null ? `${snap.recovery}%` : '—'],
    ['Sleep', snap.sleep !== null ? `${snap.sleep} h` : '—'],
    ['Rest HR', snap.rhr !== null ? `${snap.rhr}` : '—'],
    ['HRV', snap.hrv !== null ? `${snap.hrv}` : '—'],
    ['Water', water !== null ? `${water} L` : '—'],
    ['Sets', snap.trained ? String(snap.sets) : 'Rest'],
    ['Load', ratings.intensity !== undefined && snap.minutes ? `${Math.round(ratings.intensity * snap.minutes)}` : '—'],
    ['Weight', snap.morningWeight !== null ? `${snap.morningWeight} kg` : '—'],
    ['Protein meals', snap.proteinMeals ? `${snap.proteinHits}/${snap.proteinMeals}` : '—'],
  ]
  return (
    <div ref={ref}>
      <Sheet>
        <HeaderTile member={member} kicker="DAILY REPORT" date={date} />

        <div style={{ ...clay(24), marginTop: 14, padding: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
          <ScoreOrb value={body.score} color={scoreColor} />
          <div>
            <div style={capLabel}>Body score</div>
            <div style={{ marginTop: 2, fontSize: 24, fontWeight: 600, color: scoreColor, textShadow: EMBOSS }}>{body.label}</div>
            <div style={{ marginTop: 4, fontSize: 13, fontWeight: 500, color: K.soft }}>
              {review && review.total > 0 ? `${review.done} of ${review.total} goals met` : `Load ${body.load}`}
            </div>
          </div>
        </div>

        {review && review.rows.length > 0 && (
          <>
            <SectionTitle color={K.orange}>GOALS VS ACTUAL</SectionTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {review.rows.map((row) => (
                <GoalTile key={row.key} row={row} />
              ))}
            </div>
          </>
        )}

        {review && review.habits.length > 0 && (
          <>
            <SectionTitle color={K.teal}>HABITS</SectionTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, padding: '0 4px' }}>
              {review.habits.map((h) => (
                <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 15, fontWeight: 500, color: h.done ? K.ink : K.muted, textShadow: EMBOSS }}>
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      flexShrink: 0,
                      borderRadius: 7,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 600,
                      color: '#0f2b27',
                      border: `3px solid ${h.done ? K.teal : K.muted}`,
                      background: h.done ? K.teal : 'transparent',
                      boxShadow: '0 2px 0 rgba(0,0,0,0.5)',
                    }}
                  >
                    {h.done ? '✓' : ''}
                  </span>
                  {h.label}
                </div>
              ))}
            </div>
          </>
        )}

        <SectionTitle color={K.teal}>RECOVERY & EFFORT</SectionTitle>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          {stats.map(([label, value]) => (
            <div key={label} style={{ ...clay(18), padding: '10px 12px 12px' }}>
              <div style={{ ...capLabel, fontSize: 11 }}>{label}</div>
              <div style={{ ...bigValue, fontSize: 21, marginTop: 3 }}>{value}</div>
            </div>
          ))}
        </div>

        <SectionTitle color={K.orange}>HOW I FEEL</SectionTitle>
        <div style={{ ...clay(20), padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {CHECKIN_RATINGS.map((r) => {
            const n = ratings[r.key]
            const warn = n !== undefined && (r.goodHigh ? n <= 3 : n >= 7)
            return (
              <div key={r.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 500 }}>
                  <span>{r.label}</span>
                  <span style={{ color: n === undefined ? K.muted : warn ? K.missed : K.label }}>{n === undefined ? 'not rated' : `${n}/10 · ${ratingBand(n)}`}</span>
                </div>
                <div style={{ marginTop: 5, height: 9, borderRadius: 9, background: 'rgba(0,0,0,0.45)', boxShadow: 'inset 0 2px 3px rgba(0,0,0,0.6)' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${((n ?? 0) / 10) * 100}%`,
                      borderRadius: 9,
                      background: `linear-gradient(180deg, ${warn ? K.missed : K.orange}, ${warn ? '#d9412f' : K.orangeDeep})`,
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
                    }}
                  />
                </div>
              </div>
            )
          })}
          {notes.trim() && (
            <div style={{ marginTop: 2, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 13, lineHeight: 1.45, fontStyle: 'italic', color: K.soft }}>
              “{notes.trim()}”
            </div>
          )}
        </div>

        {body.advice.length > 0 && (
          <>
            <SectionTitle color={K.met}>FOR TOMORROW</SectionTitle>
            <div style={{ ...clay(20), padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {body.advice.map((a) => (
                <div key={a} style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.45 }}>
                  {a}
                </div>
              ))}
            </div>
          </>
        )}

        <Footnote basis={review?.basis ?? null} line="Sent from KAIRIX" />
      </Sheet>
    </div>
  )
})
