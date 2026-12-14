import { forwardRef, type CSSProperties } from 'react'
import { EMBOSS, HeaderTile, K, ScoreOrb, SectionTitle, Sheet, bigValue, capLabel, clay } from '@/components/daily/DailyCard'
import { datesInMonth, datesInWeek, isoWeekNumber, monthKeyOfWeek, monthLabel, weekRangeLabel } from '@/lib/dates'
import { formatNumber, num, valueAsOf, withUnit } from '@/lib/metrics'
import { LOAD_ZONE, loadSummary, weightTrend } from '@/lib/load'
import { usePhotoUrl } from '@/lib/photos'
import { bodyChanges, highlights, instagramForMonth, periodTotals, personalRecords, scorecard, testsInPeriod, weeksOfMonth, type Rating } from '@/lib/report'
import type { Member, PhotoRef, WeekData } from '@/lib/types'
import { BODY_SLOTS, FACE_SLOTS } from '@/lib/types'

/**
 * The image that goes ahead of the PDF: one look at the period, in the same raised
 * "clay" style as the daily cards, so the coach gets the story and opens the full
 * report. The trainer's version is training, nutrition and body; the modeling coach's
 * adds the week's photos and Instagram.
 */

export type CoverAudience = 'trainer' | 'modeling'

const RATING_CHIP: Record<Rating, { word: string; color: string }> = {
  star: { word: '★ STAR', color: '#f5c451' },
  good: { word: 'ON TRACK', color: K.met },
  fair: { word: 'CLOSE', color: K.close },
  work: { word: 'NEEDS WORK', color: K.missed },
  none: { word: 'NO DATA', color: K.muted },
}

function Chip({ rating }: { rating: Rating }) {
  const c = RATING_CHIP[rating]
  const solid = rating !== 'none'
  return (
    <span
      style={{
        flexShrink: 0,
        padding: '4px 8px',
        borderRadius: 9,
        fontSize: 9.5,
        fontWeight: 900,
        letterSpacing: '0.07em',
        color: solid ? '#1a1311' : K.muted,
        background: solid ? `linear-gradient(180deg, ${c.color}, ${c.color}cc)` : 'rgba(255,255,255,0.06)',
        boxShadow: solid ? 'inset 0 1px 0 rgba(255,255,255,0.5), 0 2px 0 rgba(0,0,0,0.5)' : 'none',
      }}
    >
      {c.word}
    </span>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div style={{ ...clay(18), padding: '10px 12px 12px' }}>
      <div style={{ ...capLabel, fontSize: 10.5 }}>{label}</div>
      <div style={{ ...bigValue, fontSize: 21, marginTop: 3 }}>{value}</div>
      {note && <div style={{ marginTop: 2, fontSize: 10.5, fontWeight: 700, color: K.muted }}>{note}</div>}
    </div>
  )
}

function Photo({ photo, label, ratio }: { photo?: PhotoRef; label: string; ratio: string }) {
  const url = usePhotoUrl(photo?.id)
  if (!url) return null
  return (
    <div>
      <div style={{ ...clay(14), padding: 4 }}>
        <img src={url} alt={label} style={{ display: 'block', width: '100%', aspectRatio: ratio, objectFit: 'cover', borderRadius: 10 }} />
      </div>
      <div style={{ marginTop: 4, textAlign: 'center', fontSize: 10, fontWeight: 700, color: K.muted }}>{label}</div>
    </div>
  )
}

/** Tiny bar chart of daily steps, drawn as raised bars. */
function StepsBars({ values, goal }: { values: number[]; goal: number }) {
  const max = Math.max(goal, ...values, 1)
  const gap = values.length > 10 ? 2 : 6
  return (
    <div style={{ position: 'relative', height: 74, display: 'flex', alignItems: 'flex-end', gap }}>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: (goal / max) * 74, borderTop: `1.5px dashed ${K.label}88` }} />
      {values.map((v, i) => (
        <div
          key={i}
          style={{
            flex: 1,
            height: Math.max(3, (v / max) * 74),
            borderRadius: values.length > 10 ? 3 : 6,
            background: v >= goal ? `linear-gradient(180deg, ${K.met}, #23a06a)` : v ? `linear-gradient(180deg, ${K.orange}, ${K.orangeDeep})` : 'rgba(255,255,255,0.07)',
            boxShadow: v ? 'inset 0 1px 0 rgba(255,255,255,0.45), 0 2px 0 rgba(0,0,0,0.45)' : 'none',
          }}
        />
      ))}
    </div>
  )
}

const verdict = (score: number | null) =>
  score === null ? 'Not enough data yet' : score >= 90 ? 'Outstanding' : score >= 75 ? 'Strong' : score >= 55 ? 'Building' : 'Needs a push'

/** The latest week inside the period that has any body or face photo. */
function photoWeek(member: Member, weeks: string[]): WeekData | undefined {
  return weeks
    .map((k) => member.weeks[k])
    .filter((w): w is WeekData => Boolean(w))
    .reverse()
    .find((w) => [...BODY_SLOTS, ...FACE_SLOTS].some((s) => w.photos[s.id]))
}

export const ReportCover = forwardRef<
  HTMLDivElement,
  { member: Member; kind: 'weekly' | 'monthly'; periodKey: string; audience: CoverAudience }
>(function ReportCover({ member, kind, periodKey, audience }, ref) {
  const weekly = kind === 'weekly'
  const dates = weekly ? datesInWeek(periodKey) : datesInMonth(periodKey)
  const t = periodTotals(member, dates)
  const items = scorecard(member, kind, periodKey)
  const tests = testsInPeriod(member, dates)
  const body = bodyChanges(member, dates)
  const notes = highlights(items, body, personalRecords(tests))
  const weeks = weekly ? [periodKey] : weeksOfMonth(periodKey).filter((k) => monthKeyOfWeek(k) === periodKey)
  const lastWeek = weekly ? periodKey : (weeksOfMonth(periodKey).at(-1) ?? periodKey)

  const rated = items.filter((i) => i.pct !== null)
  const score = rated.length ? Math.round(rated.reduce((s, i) => s + Math.min(100, i.pct ?? 0), 0) / rated.length) : null
  const stars = items.filter((i) => i.rating === 'star').length
  const scoreColor = score === null ? K.muted : score >= 75 ? K.met : score >= 55 ? K.teal : score >= 40 ? K.close : K.missed

  // Only the days lived so far: a report opened midweek judges what has happened.
  const lived = t.daily.slice(0, t.daysElapsed)
  const avg = (pick: (d: (typeof lived)[number]) => number) => {
    const logged = lived.map(pick).filter((v) => v > 0)
    return logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : null
  }
  const steps = avg((d) => d.steps)
  const protein = avg((d) => d.protein)
  const intake = avg((d) => d.intake)
  const burn = avg((d) => d.burn)
  const trained = lived.filter((d) => d.trained).length
  const stepValues = lived.map((d) => d.steps)

  const periodEnd = dates[Math.min(t.daysElapsed, dates.length) - 1] ?? dates[dates.length - 1]
  const load = loadSummary(member, periodEnd)
  const zone = LOAD_ZONE[load.zone]
  const wt = weightTrend(member, periodEnd)
  const reflection = weekly ? member.weeks[periodKey]?.reflection : undefined
  const hasWords = Boolean(reflection && (reflection.win || reflection.obstacle || reflection.focus || reflection.rating !== undefined))

  const modeling = audience === 'modeling'
  // Comp-card stats: height, measurements as of the period, shoe, eyes, hair.
  const latest = (field: 'chest' | 'waist' | 'hip') => {
    const keys = Object.keys(member.weeks).filter((k) => k <= lastWeek).sort().reverse()
    for (const k of keys) {
      const v = num(member.weeks[k].physique[field])
      if (v !== null) return v
    }
    return null
  }
  const ms = member.modelStats ?? {}
  const compCard: [string, string][] = [
    ['Height', ms.height ? `${ms.height} cm` : '—'],
    ['Chest', latest('chest') !== null ? `${latest('chest')} cm` : '—'],
    ['Waist', latest('waist') !== null ? `${latest('waist')} cm` : '—'],
    ['Hips', latest('hip') !== null ? `${latest('hip')} cm` : '—'],
    ['Shoe', ms.shoe || '—'],
    ['Eyes', ms.eyes || '—'],
    ['Hair', ms.hair || '—'],
  ]
  const pw = modeling ? photoWeek(member, weeks) : undefined
  const ig = weekly
    ? (() => {
        const w = member.weeks[periodKey]?.instagram ?? {}
        return { followers: num(w.followers), change: null as number | null, views: num(w.views), viewers: num(w.reach), visits: num(w.visits), reels: num(w.reels), stories: num(w.stories) }
      })()
    : (() => {
        const m = instagramForMonth(member, periodKey)
        return {
          followers: m.followersEnd,
          change: m.followersStart !== null && m.followersEnd !== null ? m.followersEnd - m.followersStart : null,
          views: m.views,
          viewers: m.viewers,
          visits: m.visits,
          reels: m.reels,
          stories: m.stories,
        }
      })()
  const n0 = (v: number | null) => (v === null ? '—' : formatNumber(v, 0))

  const period = weekly ? `Week ${isoWeekNumber(periodKey)} · ${weekRangeLabel(periodKey)}` : `${monthLabel(periodKey)} · ${dates.length} days`
  const row: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '9px 0', borderTop: '1px solid rgba(255,255,255,0.07)' }

  return (
    <div ref={ref}>
      <Sheet>
        <HeaderTile
          member={member}
          kicker={weekly ? 'WEEKLY PERFORMANCE REPORT' : 'MONTHLY PERFORMANCE REPORT'}
          date={period}
          badge={modeling ? 'MODELING' : 'TRAINING'}
        />

        {/* Overall score */}
        <div style={{ ...clay(24), marginTop: 14, padding: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
          <ScoreOrb value={score} color={scoreColor} />
          <div>
            <div style={capLabel}>Overall score</div>
            <div style={{ marginTop: 2, fontSize: 25, fontWeight: 900, color: scoreColor, textShadow: EMBOSS }}>{verdict(score)}</div>
            <div style={{ marginTop: 4, fontSize: 15, fontWeight: 900, color: '#f5c451', textShadow: EMBOSS, letterSpacing: '0.05em' }}>{'★'.repeat(Math.min(stars, 8)) || '—'}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f4e6de' }}>
              {stars} of {items.length} areas at star level
            </div>
          </div>
        </div>

        {/* Body change */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
          {body.map((b) => {
            const good = b.change === null || b.change === 0 ? null : b.field === 'bf' ? b.change < 0 : null
            return (
              <div key={b.field} style={{ ...clay(20), padding: '12px 14px 13px' }}>
                <div style={capLabel}>{b.label}</div>
                <div style={{ ...bigValue, fontSize: 24, marginTop: 3 }}>{withUnit(b.end, b.unit)}</div>
                <div style={{ marginTop: 3, fontSize: 11.5, fontWeight: 800, color: good === null ? K.label : good ? K.met : K.missed }}>
                  {b.change === null ? 'Not enough measurements' : b.change === 0 ? 'No change' : `${b.change > 0 ? '▲ +' : '▼ −'}${withUnit(Math.abs(b.change), b.unit)} from ${withUnit(b.start, b.unit)}`}
                </div>
              </div>
            )
          })}
        </div>

        {modeling && pw && (
          <>
            <SectionTitle color={K.orange}>{weekly ? 'THIS WEEK’S LOOK' : 'LATEST LOOK'}</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {BODY_SLOTS.map((s) => (
                <Photo key={s.id} photo={pw.photos[s.id]} label={s.label.replace(' profile', '')} ratio="3 / 4" />
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
              {FACE_SLOTS.map((s) => (
                <Photo key={s.id} photo={pw.photos[s.id]} label={s.label.replace(' selfie', '')} ratio="1 / 1" />
              ))}
            </div>
          </>
        )}

        {modeling && (
          <div style={{ ...clay(18), marginTop: 12, padding: '10px 12px', display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
            {compCard.map(([label, value]) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.06em', color: K.label, textTransform: 'uppercase' }}>{label}</div>
                <div style={{ marginTop: 2, fontSize: 12.5, fontWeight: 900, textShadow: EMBOSS }}>{value}</div>
              </div>
            ))}
          </div>
        )}

        <SectionTitle color={K.teal}>TRAINING & NUTRITION</SectionTitle>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <Stat label="Trained" value={`${trained} / ${t.daysElapsed}`} note="days" />
          <Stat label="Steps" value={steps === null ? '—' : formatNumber(steps, 0)} note="a day" />
          <Stat label="Sleep" value={t.sleepAvg === null ? '—' : `${formatNumber(t.sleepAvg)} h`} note="a night" />
          <Stat label="Protein" value={protein === null ? '—' : `${protein} g`} note="a day" />
          <Stat label="Eaten" value={intake === null ? '—' : formatNumber(intake, 0)} note="kcal a day" />
          <Stat label="Burned" value={burn === null ? '—' : formatNumber(burn, 0)} note="kcal a day" />
          <Stat label="Load" value={load.logged ? formatNumber(load.acute, 0) : '—'} note="last 7 days" />
          <Stat label="Load ratio" value={load.ratio === null ? '—' : load.ratio.toFixed(2)} note={zone.label.toLowerCase()} />
          <Stat label="Weight avg" value={wt.avg === null ? '—' : `${formatNumber(wt.avg)} kg`} note={wt.change === null ? '7 mornings' : `${wt.change > 0 ? '+' : wt.change < 0 ? '−' : ''}${formatNumber(Math.abs(wt.change))} kg on last wk`} />
        </div>
        <div style={{ ...clay(20), marginTop: 10, padding: '12px 14px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={capLabel}>Steps by day</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: K.muted }}>dashed line = 10,000</span>
          </div>
          <StepsBars values={stepValues} goal={10000} />
        </div>

        {items.length > 0 && (
          <>
            <SectionTitle color={K.orange}>SCORECARD</SectionTitle>
            <div style={{ ...clay(20), padding: '4px 14px' }}>
              {items.map((item, i) => (
                <div key={item.id} style={{ ...row, borderTop: i ? row.borderTop : 'none' }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 800 }}>{item.label}</span>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: K.muted }}>
                      {item.actual} <span style={{ opacity: 0.7 }}>of {item.target}</span>
                    </span>
                  </span>
                  <Chip rating={item.rating} />
                </div>
              ))}
            </div>
          </>
        )}

        {modeling && (
          <>
            <SectionTitle color={K.missed}>INSTAGRAM</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <Stat
                label="Followers"
                value={n0(ig.followers)}
                note={ig.change === null ? undefined : `${ig.change >= 0 ? '+' : '−'}${formatNumber(Math.abs(ig.change), 0)} this month`}
              />
              <Stat label="Views" value={n0(ig.views)} />
              <Stat label="Viewers" value={n0(ig.viewers)} />
              <Stat label="Profile visits" value={n0(ig.visits)} />
              <Stat label="Reels" value={n0(ig.reels)} />
              <Stat label="Stories" value={n0(ig.stories)} />
            </div>
          </>
        )}

        {hasWords && reflection && (
          <>
            <SectionTitle color={K.orange}>IN MY WORDS</SectionTitle>
            <div style={{ ...clay(20), padding: '6px 16px' }}>
              {(
                [
                  ['Biggest win', reflection.win],
                  ['What got in the way', reflection.obstacle],
                  ['Focus for next week', reflection.focus],
                  ['My rating', reflection.rating === undefined ? undefined : `${reflection.rating} / 10`],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([label, v], i) => (
                  <div key={label} style={{ ...row, borderTop: i ? row.borderTop : 'none', alignItems: 'flex-start' }}>
                    <span style={{ ...capLabel, fontSize: 10.5, width: 110, flexShrink: 0, paddingTop: 2 }}>{label}</span>
                    <span style={{ flex: 1, textAlign: 'right', fontSize: 13, fontWeight: 800, lineHeight: 1.35 }}>{v}</span>
                  </div>
                ))}
            </div>
          </>
        )}

        {(notes.wentWell.length > 0 || notes.toImprove.length > 0) && (
          <>
            <SectionTitle color={K.met}>HIGHLIGHTS</SectionTitle>
            <div style={{ ...clay(20), padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 7 }}>
              {notes.wentWell.slice(0, 4).map((w) => (
                <div key={w} style={{ display: 'flex', gap: 8, fontSize: 12.5, fontWeight: 700, lineHeight: 1.4 }}>
                  <span style={{ color: K.met, fontWeight: 900 }}>✓</span>
                  {w}
                </div>
              ))}
              {notes.toImprove.slice(0, 3).map((w) => (
                <div key={w} style={{ display: 'flex', gap: 8, fontSize: 12.5, fontWeight: 700, lineHeight: 1.4, color: '#f4e6de' }}>
                  <span style={{ color: K.close, fontWeight: 900 }}>→</span>
                  {w}
                </div>
              ))}
            </div>
          </>
        )}

        <div
          style={{
            ...clay(20),
            marginTop: 18,
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: `linear-gradient(180deg, ${K.orange}, ${K.orangeDeep})`,
          }}
        >
          <span style={{ fontSize: 28 }}>📄</span>
          <span style={{ color: '#1a1311' }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 900 }}>Full report in the PDF</span>
            <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700 }}>
              Graphs, day-by-day training and nutrition, {modeling ? 'all photos, ' : ''}measurements and fitness tests.
            </span>
          </span>
        </div>
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12, fontWeight: 700, color: K.label }}>
          Weight {withUnit(valueAsOf(member, 'weight', lastWeek), 'kg')} · Sent from Fit Track
        </div>
      </Sheet>
    </div>
  )
})
