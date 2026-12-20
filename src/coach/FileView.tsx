import { ArrowLeft, Copy, LoaderCircle, MessageCircle, Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { BRAND } from '@/brand'
import { INTAKE_SECTIONS, SCREEN_QUESTIONS } from '@/client/Intake'
import { Field, TextAreaField } from '@/components/shared/fields'
import { confirmAction } from '@/components/shared/confirm'
import { EmptyState, Panel } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n'
import {
  STAGES,
  coachingApi,
  coachingErrorMessage,
  type FileDetail,
  type IntakeData,
  type InviteCreated,
  type NoteView,
  type PaymentView,
  type Stage,
} from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { LogsTab, TestsTab } from './ClientLogs'
import { NutritionBuilder, TrainingBuilder } from './PlanBuilders'
import { FileBadges, STAGE_LABEL } from './Pipeline'

/** One client's file: stage and invite, intake, private notes and payments. */

type Tab = 'overview' | 'intake' | 'training' | 'nutrition' | 'logs' | 'tests' | 'notes' | 'payments'
const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const en = (k: Parameters<typeof translate>[1]) => translate('en', k)

function Overview({ file, reload }: { file: FileDetail; reload: () => void }) {
  const [stage, setStage] = useState<Stage>(file.stage)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState<InviteCreated | null>(null)

  async function move() {
    setBusy(true)
    try {
      await coachingApi.moveStage(file.id, stage, note)
      setNote('')
      reload()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function sendInvite() {
    try {
      setInvite(await coachingApi.inviteFile(file.id))
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }

  const message = invite
    ? `Hi ${file.name}, here's your invite to ${BRAND.appName} with ${BRAND.coachName}: ${invite.link}\nOpen it on your phone and create your account with this email: ${invite.email}. The link works once and is valid for 7 days.`
    : ''

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel>
        <h3 className="font-display text-base font-extrabold">Move stage</h3>
        <select
          className="mt-2 h-11 w-full rounded-xl border border-border bg-transparent px-3 text-sm"
          value={stage}
          onChange={(e) => setStage(e.target.value as Stage)}
          aria-label="Stage"
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
        <Field className="mt-2" label="Note (optional)" value={note} onChange={setNote} placeholder="Paid via UPI" />
        <Button className="mt-3" onClick={move} disabled={busy || stage === file.stage}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          Move to {STAGE_LABEL[stage]}
        </Button>
      </Panel>

      <Panel>
        <h3 className="font-display text-base font-extrabold">Account</h3>
        {file.hasAccount ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {file.name} has their own account.{' '}
            {file.consent && file.consent.withdrawnAt === null
              ? `Consent given ${when.format(new Date(file.consent.at))}; photos ${file.consent.photos ? 'allowed' : 'not allowed'}.`
              : file.consent?.withdrawnAt
                ? `Consent withdrawn ${when.format(new Date(file.consent.withdrawnAt))}.`
                : 'No consent yet: intake stays closed until they agree.'}
          </p>
        ) : file.email ? (
          <>
            <p className="mt-1 text-sm text-muted-foreground">No account yet. The invite goes to {file.email} and works once, within 7 days.</p>
            {invite ? (
              <div className="mt-3">
                <p className="rounded-lg bg-muted px-3 py-2 font-mono text-xs break-all">{invite.link}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(message)
                      toast.success('Copied. Paste it to them.')
                    }}
                  >
                    <Copy aria-hidden />
                    Copy message
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => window.open(`https://wa.me/${file.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')}>
                    <MessageCircle aria-hidden />
                    Send on WhatsApp
                  </Button>
                </div>
              </div>
            ) : (
              <Button className="mt-3" onClick={sendInvite}>
                Send invite
              </Button>
            )}
          </>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Add their email to send an invite.</p>
        )}
      </Panel>

      <Panel className="lg:col-span-2">
        <h3 className="font-display text-base font-extrabold">History</h3>
        <ol className="mt-2 grid gap-2">
          {[...file.history].reverse().map((h, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold">{h.from ? `${STAGE_LABEL[h.from]} → ${STAGE_LABEL[h.to]}` : `Started at ${STAGE_LABEL[h.to]}`}</span>
              <span className="text-xs text-muted-foreground">{when.format(new Date(h.at))}</span>
              {h.note && <span className="w-full text-xs text-muted-foreground">{h.note}</span>}
            </li>
          ))}
        </ol>
      </Panel>
      <ErasePanel file={file} reload={reload} />
    </div>
  )
}

/** The client's data: their delete request, automatic erase date, and erasing now. */
function ErasePanel({ file, reload }: { file: FileDetail; reload: () => void }) {
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const date = (ms: number) => when.format(new Date(ms))

  async function erase() {
    const ok = await confirmAction({
      title: `Erase ${file.name}'s data?`,
      description: 'Intake, notes, logs, check-ins, your replies, photos, tests and plans are deleted for good, and their account is closed. Stage history, consent record and payments stay. Backups drop it within 8 weeks.',
      confirmLabel: 'Erase for good',
    })
    if (!ok) return
    setBusy(true)
    try {
      const r = await coachingApi.eraseFile(file.id, confirm)
      toast.success(`Erased, including ${r.photos} photo${r.photos === 1 ? '' : 's'}. Let ${file.name.split(' ')[0]} know it's done.`)
      setConfirm('')
      reload()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (file.erasedAt) {
    return (
      <Panel className="lg:col-span-2">
        <h3 className="font-display text-base font-extrabold">Data and privacy</h3>
        <p className="mt-1 text-sm">Health data erased on {date(file.erasedAt)}. Only the stage history, consent record and payments remain.</p>
      </Panel>
    )
  }
  return (
    <Panel className={cn('lg:col-span-2', file.deleteRequestedAt && 'border-2 border-destructive/60')}>
      <h3 className="font-display text-base font-extrabold">Data and privacy</h3>
      {file.deleteRequestedAt && (
        <p className="mt-1 text-sm font-semibold">🗑️ {file.name} asked to delete their data on {date(file.deleteRequestedAt)}. Erase it, then tell them it's done.</p>
      )}
      {file.eraseDueAt && <p className="mt-1 text-sm text-muted-foreground">Erased automatically on {date(file.eraseDueAt)} (12 months after coaching ended).</p>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <Field label={`Type "${file.name}" to erase their data now`} value={confirm} onChange={setConfirm} className="min-w-56 flex-1" />
        <Button variant="destructive" onClick={erase} disabled={busy || confirm.trim().toLowerCase() !== file.name.trim().toLowerCase()}>
          Erase data
        </Button>
      </div>
    </Panel>
  )
}

function IntakeTab({ file }: { file: FileDetail }) {
  const [data, setData] = useState<IntakeData | null | undefined>(undefined)
  useEffect(() => {
    if (!file.consentGiven) return
    let cancelled = false
    coachingApi
      .fileIntake(file.id)
      .then((r) => !cancelled && setData(r.data))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [file.id, file.consentGiven])

  if (!file.consentGiven) return <EmptyState title="Closed until consent" description="Health answers open once the client agrees to the consent notice in their app." />
  if (data === undefined) return <Panel>Loading…</Panel>
  if (data === null) return <EmptyState title="Not filled in yet" description="The client fills this in from their app; it shows here as soon as they save." />

  const answer = (v: unknown, options?: [string, Parameters<typeof translate>[1]][]) => {
    if (v === undefined || v === '') return <span className="text-muted-foreground">—</span>
    const opt = options?.find(([value]) => value === v)
    return <span>{opt ? en(opt[1]) : String(v)}</span>
  }

  return (
    <div className="grid gap-4">
      {file.doctorFlag && (
        <p className="flex items-center gap-2 rounded-xl bg-warning/15 p-3 text-sm font-semibold text-warning">
          <Stethoscope className="size-4" aria-hidden />
          A health question was answered "yes": get a doctor’s clearance before training starts.
        </p>
      )}
      {INTAKE_SECTIONS.map((s) => (
        <Panel key={s.id}>
          <h3 className="font-display text-base font-extrabold">{en(s.title)}</h3>
          <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {s.questions.map((q) => (
              <div key={q.key}>
                <dt className="text-xs text-muted-foreground">{en(q.label)}</dt>
                <dd className="font-medium whitespace-pre-wrap">{answer(data[s.id]?.[q.key], q.kind === 'choice' ? q.options : undefined)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ))}
      <Panel>
        <h3 className="font-display text-base font-extrabold">{en('intake.screen')}</h3>
        <ol className="mt-2 grid gap-2 text-sm">
          {SCREEN_QUESTIONS.map((k, i) => {
            const v = data.screen?.[`s${i + 1}`]
            return (
              <li key={k} className="flex items-start justify-between gap-3">
                <span>
                  {i + 1}. {en(k)}
                </span>
                <span className={cn('shrink-0 font-bold', v === true ? 'text-warning' : v === false ? 'text-success' : 'text-muted-foreground')}>
                  {v === true ? 'Yes' : v === false ? 'No' : '—'}
                </span>
              </li>
            )
          })}
        </ol>
      </Panel>
    </div>
  )
}

function NotesTab({ file }: { file: FileDetail }) {
  const [notes, setNotes] = useState<NoteView[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    coachingApi
      .notes(file.id)
      .then((n) => !cancelled && setNotes(n))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [file.id])

  async function add() {
    setBusy(true)
    try {
      const note = await coachingApi.addNote(file.id, text)
      setNotes((n) => [note, ...(n ?? [])])
      setText('')
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <Panel>
        <TextAreaField label="New note (private: the client never sees notes in the app)" value={text} onChange={setText} placeholder="Call summary, things to remember…" />
        <Button className="mt-3" onClick={add} disabled={busy || !text.trim()}>
          Save note
        </Button>
      </Panel>
      {notes === null ? (
        <Panel>Loading…</Panel>
      ) : notes.length === 0 ? (
        <EmptyState title="No notes yet" />
      ) : (
        notes.map((n) => (
          <Panel key={n.id}>
            <p className="text-xs text-muted-foreground">{when.format(new Date(n.at))}</p>
            <p className="mt-1 text-sm whitespace-pre-wrap">{n.text}</p>
          </Panel>
        ))
      )}
    </div>
  )
}

function PaymentsTab({ file, reload }: { file: FileDetail; reload: () => void }) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [list, setList] = useState<PaymentView[] | null>(null)
  const [form, setForm] = useState({ amount: '10000', paidOn: today, method: 'upi' as PaymentView['method'], reference: '', periodStart: today, periodEnd: '', note: '' })
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    let cancelled = false
    coachingApi
      .payments(file.id)
      .then((p) => !cancelled && setList(p))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [file.id])

  async function add() {
    setBusy(true)
    try {
      const p = await coachingApi.addPayment(file.id, { ...form, amount: Number(form.amount) })
      setList((l) => [p, ...(l ?? [])])
      setForm((f) => ({ ...f, reference: '', note: '' }))
      reload()
      toast.success('Payment recorded.')
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <Panel className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Amount" numeric unit="₹" value={form.amount} onChange={set('amount')} />
        <Field label="Paid on" type="date" value={form.paidOn} onChange={set('paidOn')} />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Method</span>
          <Segmented<PaymentView['method']>
            label="Method"
            value={form.method}
            onChange={(v) => setForm((f) => ({ ...f, method: v }))}
            options={[
              { value: 'upi', label: 'UPI' },
              { value: 'bank', label: 'Bank' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
        </div>
        <Field label="Reference" value={form.reference} onChange={set('reference')} placeholder="UPI ref no." />
        <Field label="Covers from" type="date" value={form.periodStart} onChange={set('periodStart')} />
        <Field label="Covers until" type="date" value={form.periodEnd} onChange={set('periodEnd')} />
        <Field className="sm:col-span-2" label="Note" value={form.note} onChange={set('note')} />
        <div className="sm:col-span-2 lg:col-span-4">
          <Button onClick={add} disabled={busy || !form.periodEnd || !Number(form.amount)}>
            Record payment
          </Button>
          <span className="ml-3 text-xs text-muted-foreground">A record only: no money moves through the app.</span>
        </div>
      </Panel>
      {list === null ? (
        <Panel>Loading…</Panel>
      ) : list.length === 0 ? (
        <EmptyState title="No payments recorded" />
      ) : (
        <Panel className="divide-y divide-border p-0 md:p-0">
          {list.map((p) => (
            <div key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
              <span className="font-bold">₹{p.amount.toLocaleString('en-IN')}</span>
              <span className="text-muted-foreground">
                {p.periodStart} → {p.periodEnd}
              </span>
              <span className="text-xs text-muted-foreground">
                {p.method.toUpperCase()} {p.reference} · paid {p.paidOn}
              </span>
              {p.note && <span className="w-full text-xs text-muted-foreground">{p.note}</span>}
            </div>
          ))}
        </Panel>
      )}
    </div>
  )
}

export function FileView() {
  const { id = '' } = useParams()
  const [file, setFile] = useState<FileDetail | null>(null)
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => (params.get('tab') as Tab | null) ?? 'overview')
  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let cancelled = false
    coachingApi
      .file(id)
      .then((f) => !cancelled && setFile(f))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [id, version])

  if (!file) return <Panel>Loading…</Panel>

  return (
    <>
      <Link to="/pipeline" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Pipeline
      </Link>
      <header className="mb-4">
        <p className="eyebrow">{STAGE_LABEL[file.stage]}</p>
        <h1 className="mt-1 font-display text-4xl leading-none font-black tracking-tight">
          <span className="text-gradient">{file.name}</span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{[file.phone, file.email, file.source].filter(Boolean).join(' · ') || 'No contact details yet'}</p>
        <FileBadges file={file} />
      </header>
      <div className="mb-4 overflow-x-auto">
        <Segmented<Tab>
          label="Client file sections"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'intake', label: 'Intake' },
            { value: 'training', label: 'Training' },
            { value: 'nutrition', label: 'Nutrition' },
            { value: 'logs', label: 'Logs' },
            { value: 'tests', label: 'Fitness tests' },
            { value: 'notes', label: 'Notes' },
            { value: 'payments', label: 'Payments' },
          ]}
        />
      </div>
      {tab === 'overview' && <Overview file={file} reload={reload} />}
      {tab === 'intake' && <IntakeTab file={file} />}
      {tab === 'training' && <TrainingBuilder file={file} />}
      {tab === 'nutrition' && <NutritionBuilder file={file} />}
      {tab === 'logs' && <LogsTab file={file} />}
      {tab === 'tests' && <TestsTab file={file} />}
      {tab === 'notes' && <NotesTab file={file} />}
      {tab === 'payments' && <PaymentsTab file={file} reload={reload} />}
    </>
  )
}
