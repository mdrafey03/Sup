import { BedDouble, Check, Copy, Droplets, Dumbbell, Flame, Footprints, HeartPulse, MessageCircle, Send, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { DayTabs, useDaySelection } from '@/components/shared/DayTabs'
import { Field, TextAreaField } from '@/components/shared/fields'
import { PageHeader, Panel, SectionHeading } from '@/components/shared/page'
import { ProgressRing } from '@/components/shared/ProgressRing'
import { Button } from '@/components/ui/button'
import { bodyScore, daySnapshot, ratingBand, reportText, whatsappLink, type Band } from '@/lib/checkin'
import { formatNumber, num } from '@/lib/metrics'
import type { CheckInRating, DailyCheckIn } from '@/lib/types'
import { CHECKIN_RATINGS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { fitnessDraft, mutate, useMember, useSelectedWeek, useWeekData } from '@/store/hub'

const BAND_STYLE: Record<Band, string> = {
  none: 'bg-foreground text-background',
  low: 'bg-fuel text-white',
  moderate: 'bg-cardio text-white',
  high: 'bg-[#e8a33d] text-[#2b1d00]',
  'very high': 'bg-train text-white',
}

/** Eleven tap targets for one 0–10 rating (0 = none), coloured by the trainer's bands. */
function RatingRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint: string
  value: number | undefined
  onChange: (n: number | undefined) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-bold">{label}</div>
          <div className="text-xs text-muted-foreground">{hint}</div>
        </div>
        {value !== undefined && (
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', BAND_STYLE[ratingBand(value)])}>
            {value} · {ratingBand(value)}
          </span>
        )}
      </div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, i) => i).map((n) => {
          const selected = value === n
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${n}, ${ratingBand(n)}`}
              onClick={() => onChange(selected ? undefined : n)}
              className={cn(
                'h-10 cursor-pointer rounded-lg text-xs font-bold tabular-nums transition-colors sm:text-sm',
                selected ? BAND_STYLE[ratingBand(n)] : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Auto({ icon: Icon, label, value, color }: { icon: typeof Flame; label: string; value: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/70 p-3">
      <Icon className="size-5 shrink-0" style={{ color }} aria-hidden />
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
        <div className="truncate font-display text-lg leading-tight font-black tabular-nums">{value}</div>
      </div>
    </div>
  )
}

export function CheckInPage() {
  const member = useMember()
  const week = useSelectedWeek()
  const data = useWeekData()
  const [day, setDay] = useDaySelection(week)
  const snap = daySnapshot(member, week, day)
  const checkIn: DailyCheckIn = data.fitness[day]?.checkIn ?? { ratings: {} }
  const water = num(checkIn.water)
  const body = bodyScore(snap, checkIn.ratings, water)
  const trainer = member.trainer

  const edit = (recipe: (c: DailyCheckIn) => void) =>
    mutate((m) => {
      const f = fitnessDraft(m, week, day)
      f.checkIn ??= { ratings: {} }
      recipe(f.checkIn)
    })
  const setRating = (key: CheckInRating, n: number | undefined) =>
    edit((c) => {
      if (n === undefined) delete c.ratings[key]
      else c.ratings[key] = n
    })
  const addWater = (litres: number) =>
    edit((c) => {
      c.water = String(Math.round(((num(c.water) ?? 0) + litres) * 100) / 100)
    })
  const setTrainer = (key: 'name' | 'whatsapp', value: string) =>
    mutate((m) => {
      m.trainer ??= { name: '', whatsapp: '' }
      m.trainer[key] = value
    })
  const markSent = () => edit((c) => void (c.sentAt = new Date().toISOString()))

  const text = reportText(member, snap, checkIn.ratings, water, checkIn.notes ?? '')

  function sendWhatsApp() {
    window.open(whatsappLink(text, trainer?.whatsapp), '_blank', 'noopener')
    markSent()
  }
  async function share() {
    const nav: Navigator = navigator
    if (typeof nav.share === 'function') {
      await nav.share({ title: 'Daily fitness check-in', text }).then(markSent).catch(() => {})
    } else {
      await copy()
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(text)
    markSent()
    toast.success('Check-in copied. Paste it to your trainer.')
  }

  const scoreColor =
    body.score === null ? 'var(--muted-foreground)' : body.score >= 75 ? 'var(--success)' : body.score >= 55 ? 'var(--cardio)' : body.score >= 40 ? 'var(--warning)' : 'var(--destructive)'
  const sentToday = checkIn.sentAt ? new Date(checkIn.sentAt) : null

  return (
    <>
      <PageHeader
        eyebrow="Daily check-in"
        title="Post-training report"
        description="After training, or before bed: rate how you feel, add water, and send it to your trainer. Training, steps, calories and sleep fill in by themselves."
      />

      <DayTabs week={week} value={day} onChange={setDay} label="Day of the week" isLogged={(d) => Boolean(data.fitness[d]?.checkIn?.sentAt)} />

      <Panel className="mb-6 flex flex-col items-center gap-5 rounded-3xl p-5 sm:flex-row md:p-6">
        <ProgressRing value={body.score ?? 0} size={132} stroke={11} color={scoreColor} label="Body score">
          <div className="text-center">
            <div className="font-display text-3xl leading-none font-black tabular-nums">{body.score ?? '—'}</div>
            <div className="text-[10px] font-semibold text-muted-foreground">body score</div>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="eyebrow" style={{ color: scoreColor }}>
            {snap.label}
          </p>
          <h2 className="mt-1 font-display text-3xl leading-tight font-black tracking-tight">{body.label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Training load: <span className="font-semibold text-foreground capitalize">{body.load}</span>
            {body.parts.length > 0 && ` · from ${body.parts.map((p) => p.label.toLowerCase()).join(', ')}`}
          </p>
          {body.advice.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 text-left text-sm">
              {body.advice.map((a) => (
                <li key={a} className="flex gap-2">
                  <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <section className="mb-6">
        <SectionHeading title="Filled in for you" description="From your Train log and WHOOP. Edit them on Train if something's off." />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Auto
            icon={Dumbbell}
            label="Training"
            color="var(--train)"
            value={snap.trained ? `${snap.exercises} ex · ${snap.sets} sets` : 'Rest day'}
          />
          <Auto icon={Flame} label="Calories burned" color="var(--train)" value={snap.burn !== null ? `${formatNumber(snap.burn, 0)} kcal` : '—'} />
          <Auto icon={Footprints} label="Steps" color="var(--train)" value={snap.steps !== null ? formatNumber(snap.steps, 0) : '—'} />
          <Auto icon={BedDouble} label="Sleep" color="var(--cardio)" value={snap.sleep !== null ? `${snap.sleep} h` : '—'} />
          <Auto
            icon={HeartPulse}
            label="WHOOP recovery"
            color="var(--success)"
            value={snap.recovery !== null ? `${snap.recovery}%` : '—'}
          />
          <Auto
            icon={HeartPulse}
            label="Resting HR · HRV"
            color="var(--train)"
            value={snap.rhr !== null ? `${snap.rhr}${snap.hrv !== null ? ` · ${snap.hrv} ms` : ''}` : '—'}
          />
          <Auto icon={Flame} label="Protein eaten" color="var(--fuel)" value={snap.protein ? `${Math.round(snap.protein)} g` : '—'} />
          <Auto icon={Dumbbell} label="Cardio" color="var(--cardio)" value={snap.cardioMinutes ? `${formatNumber(snap.cardioMinutes)} min` : '—'} />
        </div>
      </section>

      <section className="mb-6">
        <SectionHeading title="Hydration" description={`Target ${body.hydrationTarget} L: 35 ml per kg of body weight${snap.trained ? ', plus 0.5 L for training' : ''}.`} />
        <Panel className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            className="sm:w-48"
            label="Water today"
            numeric
            unit="litres"
            value={checkIn.water ?? ''}
            onChange={(v) => edit((c) => void (c.water = v))}
          />
          <div className="flex flex-wrap gap-2">
            {[0.25, 0.5, 1].map((l) => (
              <Button key={l} variant="outline" onClick={() => addWater(l)}>
                <Droplets aria-hidden />+{l < 1 ? `${l * 1000} ml` : '1 L'}
              </Button>
            ))}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted sm:mb-4 sm:w-auto sm:flex-1">
            <div className="h-full rounded-full bg-cardio" style={{ width: `${Math.min(100, ((water ?? 0) / body.hydrationTarget) * 100)}%` }} />
          </div>
        </Panel>
      </section>

      <section className="mb-6">
        <SectionHeading title="How you feel" description="0 none · 1–3 low · 4–6 moderate · 7–8 high · 9–10 very high. Tap again to clear." />
        <Panel className="grid gap-5 md:grid-cols-2">
          {CHECKIN_RATINGS.map((r) => (
            <RatingRow key={r.key} label={r.label} hint={r.hint} value={checkIn.ratings[r.key]} onChange={(n) => setRating(r.key, n)} />
          ))}
          <TextAreaField
            className="md:col-span-2"
            label="Additional feedback"
            placeholder="Any soreness, fatigue, stress or discomfort: where and how it feels"
            value={checkIn.notes ?? ''}
            onChange={(v) => edit((c) => void (c.notes = v))}
          />
        </Panel>
      </section>

      <section className="mb-4">
        <SectionHeading title="Send to trainer" description="Opens WhatsApp with the whole report written out. Your trainer's number is saved for next time." />
        <Panel className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Trainer's name" value={trainer?.name ?? ''} onChange={(v) => setTrainer('name', v)} />
            <Field
              label="Trainer's WhatsApp"
              placeholder="91 98765 43210"
              hint="With country code. Leave empty to choose the chat in WhatsApp."
              value={trainer?.whatsapp ?? ''}
              onChange={(v) => setTrainer('whatsapp', v)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg" onClick={sendWhatsApp}>
              <MessageCircle aria-hidden />
              Send on WhatsApp{trainer?.name ? ` to ${trainer.name.split(' ')[0]}` : ''}
            </Button>
            <Button size="lg" variant="outline" onClick={share}>
              <Share2 aria-hidden />
              Share
            </Button>
            <Button size="lg" variant="ghost" onClick={copy}>
              <Copy aria-hidden />
              Copy
            </Button>
            {sentToday && (
              <span className="flex items-center gap-1 text-sm font-semibold text-success">
                <Check className="size-4" aria-hidden />
                Sent {sentToday.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <details className="rounded-xl bg-muted/60 p-3 text-sm">
            <summary className="flex cursor-pointer items-center gap-2 font-semibold">
              <Send className="size-4" aria-hidden />
              Preview the message
            </summary>
            <pre className="mt-3 font-sans text-xs whitespace-pre-wrap text-muted-foreground">{text}</pre>
          </details>
        </Panel>
      </section>
    </>
  )
}
