import { Image as ImageIcon, LoaderCircle, Printer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Panel, SectionHeading } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { preloadShareCard, shareCardImage } from '@/lib/share-card-lazy'
import type { Member } from '@/lib/types'
import { ReportCover, type CoverAudience } from './ReportCover'

/**
 * Send the cover image first, then the PDF: the image tells the story at a glance,
 * the PDF has the detail.
 */
export function CoverSend({ member, kind, periodKey }: { member: Member; kind: 'weekly' | 'monthly'; periodKey: string }) {
  const [audience, setAudience] = useState<CoverAudience>('trainer')
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(preloadShareCard, [])
  const who = audience === 'trainer' ? 'trainer' : 'modeling coach'

  async function send() {
    if (!ref.current) return
    setBusy(true)
    try {
      const name = `${(member.name || 'report').toLowerCase().replace(/\s+/g, '-')}-${kind}-${periodKey}-${audience}`
      const outcome = await shareCardImage(ref.current, name)
      if (outcome === 'downloaded') toast.success(`Image saved. Attach it in your ${who}’s chat, then the PDF.`)
    } catch (error) {
      console.error(error)
      toast.error('Couldn’t make the image. Try again, or send the PDF on its own.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="no-print mb-8">
      <SectionHeading
        title="Cover image for your coaches"
        description="Send this picture first so they see the whole period at a glance, then the PDF for the detail."
      />
      <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="w-[440px] shrink-0 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.6)]">
            <ReportCover ref={ref} member={member} kind={kind} periodKey={periodKey} audience={audience} />
          </div>
        </div>
        <Panel className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div>
            <h3 className="font-display text-lg font-extrabold">Who is it for?</h3>
            <p className="text-sm text-muted-foreground">
              <b>Trainer</b>: training, nutrition, body and scorecard. <b>Modeling coach</b>: all of that plus your body and face photos and
              Instagram.
            </p>
          </div>
          <Segmented<CoverAudience>
            label="Cover for"
            value={audience}
            onChange={setAudience}
            options={[
              { value: 'trainer', label: 'Trainer' },
              { value: 'modeling', label: 'Modeling coach' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg" onClick={send} disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <ImageIcon aria-hidden />}
              Send image to {who}
            </Button>
            <Button size="lg" variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden />
              Then save the PDF
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            On your phone, pick WhatsApp and the chat. On a computer the image downloads, ready to attach.
          </p>
        </Panel>
      </div>
    </section>
  )
}
