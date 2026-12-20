import { Camera, CheckCircle2, LoaderCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Field, TextAreaField } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { useLang, useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { addDaysIso, checkinDue, isoDay, parseDay, summarize, type Summary } from '@/lib/checkin-summary'
import {
  coachingApi,
  coachingErrorMessage,
  useSession,
  type CheckinData,
  type CheckinView,
  type DailyLogData,
  type NutritionPlan,
  type PhotoSlot,
  type PhotoView,
  type TrainingPlan,
} from '@/lib/coaching-api'
import { resizePhoto } from '@/lib/photo-resize'
import { cn } from '@/lib/utils'
import { usePlans } from './MyPlan'

/**
 * Weekly check-in, and every 4th week the monthly one instead: answers, measurements,
 * progress photos (only with photo consent) and the numbers worked out from the logs.
 */

const SLOTS: PhotoSlot[] = ['front', 'side', 'back']
/** When the client last saw a reply from the coach (ms). */
export const REPLY_SEEN = 'fittrack-reply-seen'
const MEASURES = ['waist', 'chest', 'hips', 'arms', 'thighs', 'bodyFat'] as const

/** A stored photo, fetched with the login (an <img src> can't carry it). */
export function PhotoImg({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    let made: string | null = null
    coachingApi
      .photoUrl(id)
      .then((u) => {
        made = u
        if (!cancelled) setUrl(u)
        else URL.revokeObjectURL(u)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [id])
  return url ? <img src={url} alt={alt} className={cn('rounded-xl object-cover', className)} /> : <div className={cn('animate-pulse rounded-xl bg-muted', className)} />
}

export function SummaryLines({ s }: { s: Summary }) {
  const t = useT()
  const v = (k: string) => (s[k] === null || s[k] === undefined ? '–' : String(s[k]))
  const lines = [
    t('sum.sessions', { done: v('sessionsDone'), planned: v('sessionsPlanned') }),
    t('sum.steps', { n: v('avgSteps') }),
    t('sum.sleep', { n: v('avgSleep') }),
    t('sum.weight', { n: v('avgWeight') }),
    s.weightChange !== null && s.weightChange !== undefined ? t('sum.weightChange', { n: `${Number(s.weightChange) > 0 ? '+' : ''}${v('weightChange')}` }) : null,
    t('sum.food', { kcal: v('kcalDays'), protein: v('proteinDays') }),
    s.avgScore !== null && s.avgScore !== undefined ? t('sum.score', { n: v('avgScore') }) : null,
  ].filter(Boolean)
  return (
    <ul className="grid gap-1 text-sm">
      {lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  )
}

export function CheckInPage() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const me = useSession((s) => s.me)
  const { plans } = usePlans()
  const [today] = useState(() => isoDay(new Date()))
  const [logs, setLogs] = useState<{ date: string; data: DailyLogData }[]>([])
  const [history, setHistory] = useState<CheckinView[]>([])
  const [photos, setPhotos] = useState<PhotoView[]>([])
  const [form, setForm] = useState<CheckinData>({})
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState<PhotoSlot | null>(null)
  const [version, setVersion] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const pendingSlot = useRef<PhotoSlot>('front')

  const training = (plans?.training?.data as TrainingPlan | undefined) ?? null
  const nutrition = (plans?.nutrition?.data as NutritionPlan | undefined) ?? null
  const schedule = me?.schedule
  const anchor = schedule?.monthlyAnchor ?? training?.startDate ?? null
  const due = schedule ? checkinDue(today, schedule.checkinDay, anchor) : null
  // Not due: an early weekly check-in for the last 7 days.
  const kind = due?.kind ?? 'weekly'
  const periodStart = due?.periodStart ?? addDaysIso(today, -6)
  const periodEnd = due?.dueOn ?? today
  const monthly = kind === 'monthly'

  useEffect(() => {
    let cancelled = false
    Promise.all([coachingApi.myLogs(addDaysIso(today, -62), today), coachingApi.myCheckins(), coachingApi.myPhotos()])
      .then(([l, c, p]) => {
        if (cancelled) return
        setLogs(l)
        setHistory(c)
        setPhotos(p)
      })
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [today, version])

  // Seeing the replies here clears the "replied" banner on Today.
  useEffect(() => {
    const latest = Math.max(0, ...history.map((c) => c.review?.reviewedAt ?? 0))
    if (latest > Number(localStorage.getItem(REPLY_SEEN) ?? 0)) localStorage.setItem(REPLY_SEEN, String(latest))
  }, [history])

  const summary = useMemo(() => summarize(logs, periodStart, periodEnd, training, nutrition), [logs, periodStart, periodEnd, training, nutrition])
  const sent = history.find((c) => c.kind === kind && c.periodStart === periodStart)
  const lastMonth = (slot: PhotoSlot) => photos.find((p) => p.slot === slot && p.takenOn < periodStart)

  async function addPhoto(file: File) {
    const slot = pendingSlot.current
    setUploading(slot)
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      const small = await resizePhoto(file, bitmap)
      bitmap.close()
      const saved = await coachingApi.uploadPhoto(slot, today, small)
      setPhotos((p) => [saved, ...p])
      setForm((f) => ({ ...f, photos: { ...f.photos, [slot]: saved.id } }))
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setUploading(null)
    }
  }

  async function send() {
    setBusy(true)
    try {
      await coachingApi.sendCheckin(kind, periodStart, { ...form, summary })
      toast.success(t('checkin.sent'))
      setVersion((v) => v + 1)
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const dayName = schedule ? t(`day.${['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][schedule.checkinDay]}` as StringKey) : ''
  const fmt = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short' })
  const text = (k: keyof CheckinData, label: StringKey) => (
    <TextAreaField label={t(label)} value={String(form[k] ?? '')} onChange={(v) => setForm((f) => ({ ...f, [k]: v }))} />
  )

  return (
    <>
      <header className="mb-4">
        <h1 className="font-display text-4xl leading-none font-black tracking-tight">
          <span className="text-gradient">{t('checkin.title')}</span>
        </h1>
        <p className="mt-2 text-sm font-semibold text-primary">
          {due ? t('checkin.due', { kind: t(monthly ? 'checkin.monthly' : 'checkin.weekly') }) : t('checkin.notDue', { day: dayName })}
        </p>
        <p className="text-xs text-muted-foreground">
          {fmt.format(parseDay(periodStart))} – {fmt.format(parseDay(periodEnd))}
        </p>
      </header>

      {sent && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-success/15 p-3 text-sm font-semibold text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          {t('checkin.sent')} · {fmt.format(new Date(sent.submittedAt))}
        </p>
      )}

      <div className="grid gap-4">
        <Panel className="grid gap-3">
          {monthly ? (
            <>
              {text('win', 'checkin.monthWin')}
              {text('obstacle', 'checkin.monthChange')}
              {text('focus', 'checkin.monthGoals')}
            </>
          ) : (
            <>
              {text('win', 'checkin.win')}
              {text('obstacle', 'checkin.obstacle')}
              {text('focus', 'checkin.focus')}
            </>
          )}
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-xs font-medium text-muted-foreground">
              {t(monthly ? 'checkin.closeness' : 'checkin.rating')}
              <b className="text-foreground">{form.rating ?? '–'}</b>
            </span>
            <input type="range" min={0} max={10} value={form.rating ?? 5} onChange={(e) => setForm((f) => ({ ...f, rating: Number(e.target.value) }))} className="accent-[var(--primary)]" />
          </label>
          {text('questions', 'checkin.questions')}
        </Panel>

        <Panel>
          <h2 className="mb-2 font-display text-base font-extrabold">{t('checkin.measurements')}</h2>
          <div className="grid grid-cols-3 gap-2">
            {MEASURES.filter((m) => monthly || m !== 'bodyFat').map((m) => (
              <Field
                key={m}
                label={t(`checkin.${m}` as StringKey)}
                numeric
                value={form.measurements?.[m] ?? ''}
                onChange={(v) => setForm((f) => ({ ...f, measurements: { ...f.measurements, [m]: v } }))}
              />
            ))}
          </div>
        </Panel>

        <Panel>
          <h2 className="mb-2 font-display text-base font-extrabold">{t('checkin.photos')}</h2>
          {!schedule?.photos ? (
            <p className="text-sm text-muted-foreground">{t('checkin.photosOff')}</p>
          ) : (
            <>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void addPhoto(f)
                }}
              />
              <div className="grid grid-cols-3 gap-2">
                {SLOTS.map((slot) => {
                  const id = form.photos?.[slot]
                  const before = monthly ? lastMonth(slot) : undefined
                  return (
                    <div key={slot} className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold">{t(`checkin.${slot}` as StringKey)}</span>
                      {id ? (
                        <PhotoImg id={id} alt={t(`checkin.${slot}` as StringKey)} className="aspect-[3/4] w-full" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            pendingSlot.current = slot
                            fileInput.current?.click()
                          }}
                          className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-xs text-muted-foreground"
                        >
                          {uploading === slot ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
                          {t('checkin.add')}
                        </button>
                      )}
                      {before && (
                        <>
                          <span className="text-[10px] text-muted-foreground">{t('checkin.lastMonth')}</span>
                          <PhotoImg id={before.id} alt={t('checkin.lastMonth')} className="aspect-[3/4] w-full opacity-90" />
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </Panel>

        <Panel>
          <h2 className="mb-2 font-display text-base font-extrabold">{t('checkin.auto')}</h2>
          <SummaryLines s={summary} />
        </Panel>

        <Button size="lg" onClick={send} disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          {t('checkin.send')}
        </Button>

        {history.length > 0 && (
          <Panel>
            <h2 className="mb-2 font-display text-base font-extrabold">{t('checkin.history')}</h2>
            <ul className="grid gap-1 text-sm">
              {history.map((c) => (
                <li key={c.id} className="border-b border-border pb-2 last:border-0 last:pb-0">
                  <b>{t(c.kind === 'monthly' ? 'checkin.monthly' : 'checkin.weekly')}</b> · {fmt.format(parseDay(c.periodStart))} · {c.data.win || '—'}
                  {c.review ? (
                    <div className="mt-1.5 rounded-xl bg-primary/10 p-3">
                      <p className="text-xs font-semibold text-primary">
                        {t('review.from')} · {fmt.format(new Date(c.review.reviewedAt))}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap">{c.review.text}</p>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">{t('review.waiting')}</p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}
