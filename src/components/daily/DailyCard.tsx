import { forwardRef, type CSSProperties, type ReactNode } from 'react'
import { markUrl } from '@/components/brand/Logo'
import type { BodyScore, DaySnapshot } from '@/lib/checkin'
import { ratingBand } from '@/lib/checkin'
import type { DayReview, GoalRow, GoalStatus } from '@/lib/daily'
import type { CheckInRating, DailyPlan, Member } from '@/lib/types'
import { CHECKIN_RATINGS } from '@/lib/types'

/**
 * The images sent to the trainer, in the "clay" style the owner chose: a dark espresso
 * backdrop, chunky raised tiles lit on the top edge and shaded underneath, peach capital
 * labels and big white numbers. Fixed width and colours, because the card is exported.
 */

export const K = {
  bg: '#1a1311',
  tileTop: '#3b2d29',
  tileBottom: '#271d1a',
  ink: '#fff7f2',
  label: '#f2c7a5',
  muted: '#b99f94',
  orange: '#ff9a3c',
  orangeDeep: '#f36b2b',
  teal: '#2fc2b0',
  met: '#3fd08a',
  close: '#ffb63a',
  missed: '#ff6352',
}

const DISPLAY = "'Plus Jakarta Sans Variable', 'Montserrat Variable', system-ui, sans-serif"

/** Embossed text: a crisp dark shadow under, a faint light edge on top. */
export const EMBOSS = '0 2px 0 rgba(0,0,0,0.55), 0 4px 10px rgba(0,0,0,0.45)'

const STATUS: Record<GoalStatus, { color: string; word: string }> = {
  hit: { color: K.met, word: 'MET' },
  close: { color: K.close, word: 'CLOSE' },
  missed: { color: K.missed, word: 'MISSED' },
  open: { color: K.muted, word: 'TO DO' },
}

/** A chunky raised tile: lit from above, shaded below, with a deep soft shadow. */
export const clay = (radius = 22): CSSProperties => ({
  position: 'relative',
  borderRadius: radius,
  background: `linear-gradient(180deg, ${K.tileTop} 0%, ${K.tileBottom} 100%)`,
  boxShadow: [
    'inset 0 2px 1px rgba(255,255,255,0.13)',
    'inset 0 -4px 8px rgba(0,0,0,0.45)',
    '0 2px 0 rgba(0,0,0,0.55)',
    '0 14px 24px -8px rgba(0,0,0,0.75)',
  ].join(', '),
})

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
        background: `radial-gradient(120% 60% at 20% 0%, #2c201d 0%, ${K.bg} 60%), ${K.bg}`,
      }}
    >
      {children}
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
            fontWeight: 900,
            letterSpacing: '0.08em',
            color: '#1a1311',
            background: `linear-gradient(180deg, ${K.orange}, ${K.orangeDeep})`,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), 0 3px 0 rgba(0,0,0,0.5)',
          }}
        >
          {badge}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img src={markUrl} alt="" style={{ width: 46, height: 46, borderRadius: 13, boxShadow: '0 6px 12px rgba(0,0,0,0.5)' }} />
        <span
          style={{
            fontSize: 32,
            fontWeight: 900,
            letterSpacing: '-0.02em',
            color: K.orange,
            textShadow: `0 2px 0 ${K.orangeDeep}, 0 5px 12px rgba(0,0,0,0.55)`,
          }}
        >
          Fit Track
        </span>
      </div>
      <div style={{ marginTop: 10, fontSize: 18, fontWeight: 900, letterSpacing: '0.02em', color: K.orange, textShadow: EMBOSS }}>{kicker}</div>
      <div style={{ marginTop: 2, fontSize: 36, lineHeight: 1.05, fontWeight: 900, letterSpacing: '-0.02em', textShadow: EMBOSS }}>{member.name || 'Client'}</div>
      <div style={{ marginTop: 6, fontSize: 15, fontWeight: 700, color: '#f4e6de', textShadow: EMBOSS }}>{date}</div>
    </div>
  )
}

export function SectionTitle({ children, color }: { children: ReactNode; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 4px 10px' }}>
      <span style={{ width: 6, height: 18, borderRadius: 6, background: color, boxShadow: `0 0 10px ${color}66` }} />
      <span style={{ fontSize: 16, fontWeight: 900, letterSpacing: '0.02em', textShadow: EMBOSS }}>{children}</span>
    </div>
  )
}

export function AutoLabel() {
  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 800,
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
          <b style={{ color: K.label }}>AUTO</b> targets are calculated by Fit Track, not typed. {basis.replace(/^Auto targets are worked out from /, 'They come from ')}
        </div>
      )}
      <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, fontWeight: 700, color: K.label, textShadow: EMBOSS }}>{line}</div>
    </>
  )
}

export const capLabel: CSSProperties = { fontSize: 12.5, fontWeight: 800, letterSpacing: '0.04em', color: K.label, textTransform: 'uppercase' }
export const bigValue: CSSProperties = { fontSize: 27, fontWeight: 900, letterSpacing: '-0.01em', color: K.ink, textShadow: EMBOSS, lineHeight: 1.1 }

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
              <div style={{ marginTop: 3, fontSize: 17, fontWeight: 800, lineHeight: 1.3, textShadow: EMBOSS }}>{plan.focus.trim()}</div>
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
                  <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 15.5, fontWeight: 700, textShadow: EMBOSS }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        flexShrink: 0,
                        borderRadius: 7,
                        border: `3px solid ${K.teal}`,
                        background: 'rgba(47,194,176,0.10)',
                        boxShadow: 'inset 0 2px 2px rgba(0,0,0,0.4), 0 2px 0 rgba(0,0,0,0.5)',
                      }}
                    />
                    {h.label}
                  </div>
                ))}
              </div>
            </>
          )}

          <Footnote basis={review.basis} line="Report at night with how each one went · Fit Track" />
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
        fontWeight: 900,
        letterSpacing: '0.08em',
        color: status === 'open' ? K.muted : '#1a1311',
        background: status === 'open' ? 'rgba(255,255,255,0.06)' : `linear-gradient(180deg, ${s.color}, ${s.color}cc)`,
        boxShadow: status === 'open' ? 'none' : 'inset 0 1px 0 rgba(255,255,255,0.5), 0 2px 0 rgba(0,0,0,0.5)',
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
        <span style={{ textAlign: 'right', fontSize: 12, fontWeight: 700, color: K.muted, lineHeight: 1.35 }}>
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
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0, borderRadius: 999, boxShadow: '0 12px 22px -6px rgba(0,0,0,0.8)' }}>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0 }}>
        <circle cx={size / 2} cy={size / 2} r={r + stroke / 2 + 1} fill={K.tileTop} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={stroke} />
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
        <ellipse cx={size / 2} cy={size * 0.32} rx={size * 0.22} ry={size * 0.08} fill="rgba(255,255,255,0.08)" />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 900, textShadow: EMBOSS }}>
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
            <div style={{ marginTop: 2, fontSize: 24, fontWeight: 900, color: scoreColor, textShadow: EMBOSS }}>{body.label}</div>
            <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: '#f4e6de' }}>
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
                <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 15, fontWeight: 700, color: h.done ? K.ink : K.muted, textShadow: EMBOSS }}>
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
                      fontWeight: 900,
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
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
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
            <div style={{ marginTop: 2, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 13, lineHeight: 1.45, fontStyle: 'italic', color: '#f4e6de' }}>
              “{notes.trim()}”
            </div>
          )}
        </div>

        {body.advice.length > 0 && (
          <>
            <SectionTitle color={K.met}>FOR TOMORROW</SectionTitle>
            <div style={{ ...clay(20), padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {body.advice.map((a) => (
                <div key={a} style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.45 }}>
                  {a}
                </div>
              ))}
            </div>
          </>
        )}

        <Footnote basis={review?.basis ?? null} line="Sent from Fit Track" />
      </Sheet>
    </div>
  )
})
