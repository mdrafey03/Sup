import { Copy, ExternalLink, LoaderCircle, RefreshCw, Share2, Unlink, Watch } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { confirmAction } from '@/components/shared/confirm'
import { useSync } from '@/lib/sync/runtime'
import { AUTO_SYNC_MS, WHOOP_MESSAGES, WhoopFailure, applyWhoopDays, createWhoopLink, fetchWhoopDays, removeWhoopLink } from '@/lib/whoop'
import { mutate, useHub } from '@/store/hub'

/** Pulls the last two weeks from WHOOP into one person's days. Returns days changed. */
export async function syncWhoop(memberId: string, { quiet = false } = {}) {
  const link = useHub.getState().doc.members[memberId]?.whoop
  if (!link) return 0
  try {
    const { name, days, cycles } = await fetchWhoopDays(link.linkId)
    let changed = 0
    mutate((_, doc) => {
      const member = doc.members[memberId]
      if (!member?.whoop) return
      changed = applyWhoopDays(member, days)
      member.whoop.lastSync = new Date().toISOString()
      member.whoop.needsReconnect = false
      member.whoop.missingCycles = cycles === false
      member.whoop.lastReport = {
        days: days.length,
        sleep: days.filter((d) => d.sleep).length,
        steps: days.filter((d) => d.steps).length,
        burn: days.filter((d) => d.burn).length,
        latest: days.at(-1)?.date ?? null,
      }
      if (name) member.whoop.name = name
    })
    if (!quiet) toast.success(changed ? `WHOOP synced: ${days.length} days updated` : 'WHOOP is up to date')
    return changed
  } catch (error) {
    const kind = error instanceof WhoopFailure ? error.kind : 'server'
    if (kind === 'reauthorize') {
      mutate((_, doc) => {
        const w = doc.members[memberId]?.whoop
        if (w) w.needsReconnect = true
      })
    }
    if (!quiet || kind === 'reauthorize') toast.error(WHOOP_MESSAGES[kind])
    return 0
  }
}

/** Keeps every linked person's WHOOP data fresh, at most every two hours. */
export function useWhoopAutoSync() {
  const syncOn = useSync((s) => s.code !== null)
  useEffect(() => {
    if (!syncOn) return
    const run = () => {
      const members = Object.values(useHub.getState().doc.members)
      for (const m of members) {
        if (!m.whoop || m.whoop.needsReconnect) continue
        const last = m.whoop.lastSync ? Date.parse(m.whoop.lastSync) : 0
        if (Date.now() - last > AUTO_SYNC_MS) void syncWhoop(m.id, { quiet: true })
      }
    }
    run()
    const onVisible = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [syncOn])
}

const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Connect, sync or disconnect one person's WHOOP band. */
export function WhoopPanel({ memberId, isClient = false }: { memberId: string; isClient?: boolean }) {
  const member = useHub((s) => s.doc.members[memberId])
  const syncOn = useSync((s) => s.code !== null)
  const [busy, setBusy] = useState(false)
  const link = member?.whoop
  if (!member) return null

  const firstName = member.name.trim().split(/\s+/)[0] || 'this client'

  async function connect() {
    setBusy(true)
    try {
      const { linkId, authUrl } = await createWhoopLink()
      mutate((_, doc) => {
        const m = doc.members[memberId]
        if (m) m.whoop = { linkId, authUrl, createdAt: new Date().toISOString() }
      })
      if (!isClient) window.open(authUrl, '_blank', 'noopener')
    } catch (error) {
      toast.error(WHOOP_MESSAGES[error instanceof WhoopFailure ? error.kind : 'server'])
    } finally {
      setBusy(false)
    }
  }

  async function sync() {
    setBusy(true)
    await syncWhoop(memberId)
    setBusy(false)
  }

  async function disconnect() {
    if (!link) return
    const ok = await confirmAction({
      title: 'Disconnect WHOOP?',
      description: 'Fit Track stops receiving sleep and recovery from this band. Numbers already synced stay.',
      confirmLabel: 'Disconnect',
    })
    if (!ok) return
    setBusy(true)
    try {
      await removeWhoopLink(link.linkId)
    } catch {
      // Forget it here regardless; the server copy is removed next time it can be reached.
    }
    mutate((_, doc) => {
      const m = doc.members[memberId]
      if (m) delete m.whoop
    })
    setBusy(false)
  }

  async function shareLink() {
    if (!link) return
    const text = `Hi ${firstName}, please connect your WHOOP to Fit Track so I can track your sleep and recovery: ${link.authUrl}`
    const nav: Navigator = navigator
    if (typeof nav.share === 'function') {
      await nav.share({ title: 'Connect WHOOP to Fit Track', text }).catch(() => {})
    } else {
      await nav.clipboard.writeText(text)
      toast.success('Link copied. Send it to your client.')
    }
  }

  const connected = Boolean(link?.lastSync || link?.name)

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
          <Watch className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-extrabold">WHOOP</h3>
          <p className="text-sm text-muted-foreground">
            {!syncOn
              ? 'Turn on sync across devices first: the WHOOP connection runs through it.'
              : !link
                ? `Bring in ${isClient ? `${firstName}'s` : 'your'} sleep, resting heart rate, HRV, recovery, steps and calories automatically.`
                : link.needsReconnect
                  ? 'WHOOP access ended. Disconnect, then connect again.'
                  : link.missingCycles
                    ? 'Syncing sleep and recovery. To add steps and calories too, Disconnect and Connect WHOOP again (one more permission).'
                  : connected
                    ? `Connected${link.name ? ` as ${link.name}` : ''}${link.lastSync ? ` · last synced ${when.format(new Date(link.lastSync))}` : ''}`
                    : isClient
                      ? `Send ${firstName} the approval link. They sign in to WHOOP and tap Allow; then press Sync.`
                      : 'Approve Fit Track in the WHOOP tab that opened, then press Sync.'}
          </p>
          {link?.lastReport && (
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Last sync received {link.lastReport.days} days
              {link.lastReport.latest ? ` (up to ${link.lastReport.latest})` : ''}: sleep on {link.lastReport.sleep}, steps on{' '}
              {link.lastReport.steps}, calories on {link.lastReport.burn}.
              {link.missingCycles ? ' Steps and calories need a reconnect.' : ''}
            </p>
          )}
        </div>
      </div>
      {syncOn && (
        <div className="flex flex-wrap gap-2">
          {!link && (
            <Button onClick={connect} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Watch aria-hidden />}
              Connect WHOOP
            </Button>
          )}
          {link && !connected && (
            <>
              {isClient ? (
                <Button onClick={shareLink}>
                  {'share' in navigator ? <Share2 aria-hidden /> : <Copy aria-hidden />}
                  Send approval link
                </Button>
              ) : (
                <Button variant="outline" onClick={() => window.open(link.authUrl, '_blank', 'noopener')}>
                  <ExternalLink aria-hidden />
                  Open WHOOP approval
                </Button>
              )}
            </>
          )}
          {link && (
            <Button variant={connected ? 'default' : 'outline'} onClick={sync} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
              Sync now
            </Button>
          )}
          {link && (
            <Button variant="ghost" onClick={disconnect} disabled={busy}>
              <Unlink aria-hidden />
              Disconnect
            </Button>
          )}
        </div>
      )}
    </Panel>
  )
}
