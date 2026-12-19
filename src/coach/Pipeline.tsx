import { LoaderCircle, Plus, Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Field } from '@/components/shared/fields'
import { Panel, SectionHeading } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { STAGES, coachingApi, coachingErrorMessage, type FileSummary, type Stage } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'

/** The coach's pipeline: every person from first enquiry to active, one card each. */

export const STAGE_LABEL: Record<Stage, string> = {
  enquiry: 'Enquiry',
  counseling: 'Counseling',
  payment: 'Payment',
  fitness_test: 'Fitness test',
  active: 'Active',
  paused: 'Paused',
  ended: 'Ended',
}

const DAY = 24 * 60 * 60 * 1000
const today = () => new Date().toISOString().slice(0, 10)
const addDaysIso = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** "Renewal due" within 5 days of the paid-until date; "Overdue" after it. */
export function paidState(paidUntil: string | null): { text: string; tone: 'ok' | 'due' | 'over' } | null {
  if (!paidUntil) return null
  const t = today()
  if (paidUntil < t) return { text: `Overdue since ${paidUntil}`, tone: 'over' }
  if (paidUntil <= addDaysIso(t, 5)) return { text: `Renewal due ${paidUntil}`, tone: 'due' }
  return { text: `Paid until ${paidUntil}`, tone: 'ok' }
}

export function FileBadges({ file }: { file: FileSummary }) {
  const paid = paidState(file.paidUntil)
  return (
    <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold">
      {file.doctorFlag && (
        <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-warning">
          <Stethoscope className="size-3" aria-hidden />
          Doctor clearance
        </span>
      )}
      {file.hasAccount ? (
        <span className="rounded-full bg-muted px-2 py-0.5">{file.consentGiven ? 'Consent ✓' : 'No consent yet'}</span>
      ) : (
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">No account</span>
      )}
      {file.intakeDone && <span className="rounded-full bg-muted px-2 py-0.5">Intake ✓</span>}
      {paid && (
        <span className={cn('rounded-full px-2 py-0.5', paid.tone === 'ok' ? 'bg-success/15 text-success' : paid.tone === 'due' ? 'bg-warning/15 text-warning' : 'bg-destructive/15 text-destructive')}>
          {paid.text}
        </span>
      )}
    </div>
  )
}

function AddEnquiry({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', email: '', source: '', note: '' })
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function add() {
    setBusy(true)
    try {
      await coachingApi.addFile(form)
      setForm({ name: '', phone: '', email: '', source: '', note: '' })
      setOpen(false)
      onAdded()
      toast.success('Enquiry added.')
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Add enquiry
      </Button>
    )
  return (
    <Panel className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
      <Field label="Name" value={form.name} onChange={set('name')} placeholder="Aman Sharma" />
      <Field label="Phone" value={form.phone} onChange={set('phone')} placeholder="98765 43210" />
      <Field label="Email (for the invite)" value={form.email} onChange={set('email')} placeholder="aman@gmail.com" />
      <Field label="Came from" value={form.source} onChange={set('source')} placeholder="Instagram, referral…" />
      <Field label="Note" value={form.note} onChange={set('note')} placeholder="Wants fat loss before wedding" />
      <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
        <Button onClick={add} disabled={busy || !form.name.trim()}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          Add to Enquiry
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Panel>
  )
}

export function LivePipeline() {
  const [files, setFiles] = useState<FileSummary[] | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    coachingApi
      .files()
      .then((f) => !cancelled && setFiles(f))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [version])

  const days = (since: number) => Math.max(0, Math.floor((Date.now() - since) / DAY))

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <AddEnquiry onAdded={() => setVersion((v) => v + 1)} />
      </div>
      <SectionHeading title="Stages" description="Tap a card to open the client file: intake, notes, payments and stage." />
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
        {STAGES.map((stage) => {
          const inStage = (files ?? []).filter((f) => f.stage === stage)
          return (
            <div key={stage} className="glass w-60 shrink-0 rounded-2xl p-3">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-sm font-extrabold">{STAGE_LABEL[stage]}</span>
                <span className="text-xs font-bold text-muted-foreground tabular-nums">{inStage.length}</span>
              </div>
              <div className="mt-2 grid gap-2">
                {files === null ? (
                  <div className="px-2 py-4 text-center text-xs text-muted-foreground">Loading…</div>
                ) : inStage.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-2 py-5 text-center text-xs text-muted-foreground">No one here</div>
                ) : (
                  inStage.map((f) => (
                    <Link key={f.id} to={`/files/${f.id}`} className="rounded-xl bg-card-solid/70 p-2.5 shadow-sm ring-1 ring-border hover:ring-primary/50">
                      <span className="block text-sm font-bold">{f.name}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {days(f.stageSince)} day{days(f.stageSince) === 1 ? '' : 's'} here{f.source ? ` · ${f.source}` : ''}
                      </span>
                      <FileBadges file={f} />
                    </Link>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
