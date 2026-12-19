import { LoaderCircle, Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Field, TextAreaField } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { coachingApi, coachingErrorMessage, useSession, type IntakeData } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'

/**
 * The intake form: about you, goal, lifestyle, training, food, medical and the 7-question
 * health safety check. Filled in by the client (English or Hindi), saved any time, and
 * read by the coach before the counseling call. Stored sealed on the server.
 */

type Q =
  | { key: string; label: StringKey; kind: 'text' | 'long' | 'number'; unit?: string }
  | { key: string; label: StringKey; kind: 'choice'; options: [string, StringKey][] }

const SECTIONS: { id: string; title: StringKey; questions: Q[] }[] = [
  {
    id: 'about',
    title: 'intake.about',
    questions: [
      { key: 'age', label: 'intake.age', kind: 'number' },
      { key: 'gender', label: 'intake.gender', kind: 'text' },
      { key: 'height', label: 'intake.height', kind: 'number', unit: 'cm' },
      { key: 'weight', label: 'intake.weight', kind: 'number', unit: 'kg' },
      { key: 'job', label: 'intake.job', kind: 'text' },
      { key: 'hours', label: 'intake.hours', kind: 'text' },
      { key: 'city', label: 'intake.city', kind: 'text' },
    ],
  },
  {
    id: 'goal',
    title: 'intake.goal',
    questions: [
      {
        key: 'main',
        label: 'intake.goalMain',
        kind: 'choice',
        options: [
          ['fat', 'intake.goal.fat'],
          ['muscle', 'intake.goal.muscle'],
          ['strength', 'intake.goal.strength'],
          ['fitness', 'intake.goal.fitness'],
          ['event', 'intake.goal.event'],
        ],
      },
      { key: 'target', label: 'intake.target', kind: 'text' },
      { key: 'by', label: 'intake.by', kind: 'text' },
      { key: 'why', label: 'intake.why', kind: 'long' },
    ],
  },
  {
    id: 'lifestyle',
    title: 'intake.lifestyle',
    questions: [
      { key: 'sleep', label: 'intake.sleep', kind: 'number', unit: 'h' },
      { key: 'stress', label: 'intake.stress', kind: 'number' },
      { key: 'steps', label: 'intake.steps', kind: 'number' },
      {
        key: 'alcohol',
        label: 'intake.alcohol',
        kind: 'choice',
        options: [
          ['none', 'intake.alcohol.none'],
          ['some', 'intake.alcohol.some'],
          ['often', 'intake.alcohol.often'],
        ],
      },
      {
        key: 'smoking',
        label: 'intake.smoking',
        kind: 'choice',
        options: [
          ['no', 'common.no'],
          ['yes', 'common.yes'],
        ],
      },
      { key: 'travel', label: 'intake.travel', kind: 'text' },
    ],
  },
  {
    id: 'training',
    title: 'intake.training',
    questions: [
      {
        key: 'experience',
        label: 'intake.experience',
        kind: 'choice',
        options: [
          ['none', 'intake.exp.none'],
          ['lt1', 'intake.exp.lt1'],
          ['1to3', 'intake.exp.1to3'],
          ['gt3', 'intake.exp.gt3'],
        ],
      },
      { key: 'routine', label: 'intake.routine', kind: 'long' },
      {
        key: 'place',
        label: 'intake.place',
        kind: 'choice',
        options: [
          ['gym', 'intake.place.gym'],
          ['home', 'intake.place.home'],
          ['both', 'intake.place.both'],
        ],
      },
      { key: 'equipment', label: 'intake.equipment', kind: 'text' },
      { key: 'days', label: 'intake.days', kind: 'number' },
      { key: 'time', label: 'intake.time', kind: 'text' },
      { key: 'injuries', label: 'intake.injuries', kind: 'long' },
    ],
  },
  {
    id: 'food',
    title: 'intake.food',
    questions: [
      {
        key: 'diet',
        label: 'intake.diet',
        kind: 'choice',
        options: [
          ['veg', 'intake.diet.veg'],
          ['egg', 'intake.diet.egg'],
          ['nonveg', 'intake.diet.nonveg'],
          ['vegan', 'intake.diet.vegan'],
          ['jain', 'intake.diet.jain'],
        ],
      },
      { key: 'allergies', label: 'intake.allergies', kind: 'text' },
      { key: 'dislikes', label: 'intake.dislikes', kind: 'text' },
      { key: 'meals', label: 'intake.meals', kind: 'number' },
      { key: 'cooks', label: 'intake.cooks', kind: 'text' },
      { key: 'supplements', label: 'intake.supplements', kind: 'text' },
      { key: 'budget', label: 'intake.budget', kind: 'number' },
    ],
  },
  {
    id: 'medical',
    title: 'intake.medical',
    questions: [
      { key: 'conditions', label: 'intake.conditions', kind: 'long' },
      { key: 'medicines', label: 'intake.medicines', kind: 'text' },
      { key: 'surgeries', label: 'intake.surgeries', kind: 'text' },
      { key: 'other', label: 'intake.otherMedical', kind: 'long' },
    ],
  },
]

export const SCREEN_QUESTIONS: StringKey[] = ['intake.s1', 'intake.s2', 'intake.s3', 'intake.s4', 'intake.s5', 'intake.s6', 'intake.s7']
export { SECTIONS as INTAKE_SECTIONS }

function Choice({ value, options, onChange, label }: { value: string; options: [string, string][]; onChange: (v: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(value === v ? '' : v)}
          className={cn('min-h-10 rounded-xl border px-3 text-sm font-semibold', value === v ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-border hover:bg-accent')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function IntakePage() {
  const t = useT()
  const refresh = useSession((s) => s.refresh)
  const [data, setData] = useState<IntakeData | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    coachingApi
      .myIntake()
      .then((r) => !cancelled && setData(r.data ?? {}))
      .catch((e: unknown) => {
        if (!cancelled) {
          toast.error(coachingErrorMessage(e))
          setData({})
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!data) return <Panel>…</Panel>

  const get = (section: string, key: string) => data[section]?.[key]
  const set = (section: string, key: string, value: string | boolean) => setData((d) => ({ ...d, [section]: { ...(d?.[section] ?? {}), [key]: value } }))
  const flagged = Object.values(data.screen ?? {}).some((v) => v === true)

  async function save() {
    setBusy(true)
    try {
      await coachingApi.saveMyIntake(data!)
      await refresh()
      toast.success(t('common.saved'))
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <header className="mb-5">
        <h1 className="font-display text-4xl leading-none font-black tracking-tight">
          <span className="text-gradient">{t('intake.title')}</span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('intake.intro')}</p>
      </header>

      <div className="grid gap-4">
        {SECTIONS.map((section) => (
          <Panel key={section.id}>
            <h2 className="mb-3 font-display text-lg font-extrabold">{t(section.title)}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {section.questions.map((q) => {
                const value = String(get(section.id, q.key) ?? '')
                if (q.kind === 'choice')
                  return (
                    <div key={q.key} className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">{t(q.label)}</span>
                      <Choice label={t(q.label)} value={value} options={q.options.map(([v, k]) => [v, t(k)])} onChange={(v) => set(section.id, q.key, v)} />
                    </div>
                  )
                if (q.kind === 'long')
                  return <TextAreaField key={q.key} className="sm:col-span-2" label={t(q.label)} value={value} onChange={(v) => set(section.id, q.key, v)} />
                return <Field key={q.key} label={t(q.label)} numeric={q.kind === 'number'} unit={q.unit} value={value} onChange={(v) => set(section.id, q.key, v)} />
              })}
            </div>
          </Panel>
        ))}

        <Panel>
          <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
            <Stethoscope className="size-5 text-primary" aria-hidden />
            {t('intake.screen')}
          </h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">{t('intake.screenIntro')}</p>
          <div className="grid gap-3">
            {SCREEN_QUESTIONS.map((k, i) => {
              const key = `s${i + 1}`
              const v = data.screen?.[key]
              return (
                <div key={key} className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
                  <span className="text-sm">
                    {i + 1}. {t(k)}
                  </span>
                  <Choice
                    label={t(k)}
                    value={v === true ? 'yes' : v === false ? 'no' : ''}
                    options={[
                      ['no', t('common.no')],
                      ['yes', t('common.yes')],
                    ]}
                    onChange={(choice) => set('screen', key, choice === 'yes' ? true : choice === 'no' ? false : '')}
                  />
                </div>
              )
            })}
          </div>
          {flagged && <p className="mt-3 rounded-xl bg-warning/15 p-3 text-sm font-semibold text-warning">{t('intake.flag')}</p>}
        </Panel>

        <Button size="lg" onClick={save} disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          {t('intake.save')}
        </Button>
      </div>
    </>
  )
}
