import { Copy, LoaderCircle, MessageCircle, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BRAND } from '@/brand'
import { Field } from '@/components/shared/fields'
import { EmptyState, Panel, SectionHeading, StatTile } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { coachingApi, coachingErrorMessage, type ClientSummary, type InviteCreated, type InviteSummary } from '@/lib/coaching-api'

/** The Clients page on a coaching build: invite clients, see open invites and your clients. */

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

function inviteMessage(invite: InviteCreated) {
  return `Hi ${invite.name}, here's your invite to ${BRAND.appName} with ${BRAND.coachName}: ${invite.link}\nOpen it on your phone and create your account with this email: ${invite.email}. The link works once and is valid for 7 days.`
}

export function LiveClients() {
  const [clients, setClients] = useState<ClientSummary[] | null>(null)
  const [invites, setInvites] = useState<InviteSummary[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<InviteCreated | null>(null)

  // Bumped after any change, to fetch the lists again.
  const [version, setVersion] = useState(0)
  const load = () => setVersion((v) => v + 1)

  useEffect(() => {
    let cancelled = false
    Promise.all([coachingApi.clients(), coachingApi.invites()])
      .then(([c, i]) => {
        if (cancelled) return
        setClients(c)
        setInvites(i)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(coachingErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [version])

  async function send() {
    if (!name.trim() || !email.trim()) return
    setBusy(true)
    try {
      const invite = await coachingApi.invite(name.trim(), email.trim())
      setCreated(invite)
      setName('')
      setEmail('')
      load()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function revoke(id: string) {
    try {
      await coachingApi.revokeInvite(id)
      toast.success('Invite cancelled. That link no longer works.')
      if (created?.id === id) setCreated(null)
      load()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Clients" value={clients ? String(clients.filter((c) => c.status === 'active').length) : '—'} />
        <StatTile label="Open invites" value={String(invites.length)} />
        <StatTile label="Logged today" value="—" note="with daily logging (step 5)" />
        <StatTile label="Quiet 2+ days" value="—" note="with daily logging (step 5)" />
      </div>

      <section className="mt-6">
        <SectionHeading title="Invite a client" description="They get a one-time link for their own account. It only works with this email, once, within 7 days." />
        <Panel className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Name" placeholder="Aman Sharma" value={name} onChange={setName} />
          <Field label="Email" placeholder="aman@gmail.com" value={email} onChange={setEmail} />
          <Button onClick={send} disabled={busy || !name.trim() || !email.trim()}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
            Create invite
          </Button>
        </Panel>
        {created && (
          <Panel className="mt-3 border border-primary/40">
            <p className="text-sm font-semibold">Invite for {created.name} is ready. Send this link:</p>
            <p className="mt-1 rounded-lg bg-muted px-3 py-2 font-mono text-xs break-all">{created.link}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteMessage(created))
                  toast.success('Copied. Paste it to them.')
                }}
              >
                <Copy aria-hidden />
                Copy message
              </Button>
              <Button variant="outline" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(inviteMessage(created))}`, '_blank', 'noopener')}>
                <MessageCircle aria-hidden />
                Send on WhatsApp
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">This link is shown only now. If it gets lost, cancel it and create a new one.</p>
          </Panel>
        )}
      </section>

      {invites.length > 0 && (
        <section className="mt-6">
          <SectionHeading title="Open invites" />
          <Panel className="divide-y divide-border p-0 md:p-0">
            {invites.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{i.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {i.email} · valid until {day.format(new Date(i.expiresAt))}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void revoke(i.id)}>
                  <X aria-hidden />
                  Cancel
                </Button>
              </div>
            ))}
          </Panel>
        </section>
      )}

      <section className="mt-6">
        <SectionHeading title="Your clients" />
        {clients === null ? (
          <Panel>Loading…</Panel>
        ) : clients.length === 0 ? (
          <EmptyState title="No clients yet" description="Once someone opens your invite and creates their account, they appear here." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {clients.map((c) => (
              <Panel key={c.id}>
                <p className="font-display text-lg font-extrabold">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">{c.email}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Joined {day.format(new Date(c.joinedAt))} · <span className="capitalize">{c.status}</span>
                </p>
              </Panel>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
