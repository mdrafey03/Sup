import { WaxSeal } from '@/components/alive/WaxSeal'
import { Copy, Image as ImageIcon, LoaderCircle, MessageCircle } from 'lucide-react'
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { whatsappLink } from '@/lib/checkin'
import { preloadShareCard, shareCardImage } from '@/lib/share-card-lazy'
import { mutate, useMember } from '@/store/hub'

/**
 * The card preview and the ways to send it: as an image (the designed card) or as
 * WhatsApp text. Whichever is used, the day is marked sent.
 */
export function SendBar({
  card,
  text,
  fileName,
  sentAt,
  onSent,
  what,
}: {
  /** A card component that forwards its ref to the element to capture. */
  card: (ref: React.Ref<HTMLDivElement>) => ReactElement
  text: string
  fileName: string
  sentAt?: string
  onSent: () => void
  what: string
}) {
  const member = useMember()
  const trainer = member.trainer
  const ref = useRef<HTMLDivElement>(null)
  useEffect(preloadShareCard, [])
  const [busy, setBusy] = useState(false)
  const first = trainer?.name?.trim().split(/\s+/)[0]

  const setTrainer = (key: 'name' | 'whatsapp', value: string) =>
    mutate((m) => {
      m.trainer ??= { name: '', whatsapp: '' }
      m.trainer[key] = value
    })

  async function sendImage() {
    if (!ref.current) return
    setBusy(true)
    try {
      const outcome = await shareCardImage(ref.current, fileName)
      if (outcome === 'shared') onSent()
      if (outcome === 'downloaded') {
        onSent()
        toast.success('Card saved as an image. Attach it in your trainer’s WhatsApp chat.')
      }
    } catch (error) {
      console.error(error)
      toast.error('Couldn’t make the image. Send it as text instead.')
    } finally {
      setBusy(false)
    }
  }

  function sendText() {
    window.open(whatsappLink(text, trainer?.whatsapp), '_blank', 'noopener')
    onSent()
  }

  async function copy() {
    await navigator.clipboard.writeText(text)
    onSent()
    toast.success('Copied. Paste it to your trainer.')
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
      {/* The preview is the exact card that gets sent; it scrolls sideways on very small screens. */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="w-[440px] shrink-0 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.6)]" style={{ borderRadius: 24 }}>
          {card(ref)}
        </div>
      </div>
      <Panel className="flex flex-col gap-4">
        <div>
          <h3 className="font-display text-lg font-extrabold">Send {what}</h3>
          <p className="text-sm text-muted-foreground">
            <b>Send as image</b> shares this card: on your phone pick WhatsApp, then {first ? `${first}'s` : 'your trainer’s'} chat. On a computer it
            downloads, ready to attach.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Trainer's name" value={trainer?.name ?? ''} onChange={(v) => setTrainer('name', v)} />
          <Field
            label="Trainer's WhatsApp"
            placeholder="91 98765 43210"
            hint="With country code, for the text message."
            value={trainer?.whatsapp ?? ''}
            onChange={(v) => setTrainer('whatsapp', v)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="lg" onClick={sendImage} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <ImageIcon aria-hidden />}
            Send as image
          </Button>
          <Button size="lg" variant="outline" onClick={sendText}>
            <MessageCircle aria-hidden />
            WhatsApp text{first ? ` to ${first}` : ''}
          </Button>
          <Button size="lg" variant="ghost" onClick={copy}>
            <Copy aria-hidden />
            Copy text
          </Button>
        </div>
        {sentAt && (
          <p className="flex items-center gap-3 text-sm font-semibold text-success">
            <WaxSeal size={52} />
            Sent {new Date(sentAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
          </p>
        )}
      </Panel>
    </div>
  )
}
