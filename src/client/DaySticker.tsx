import { cn } from '@/lib/utils'
import { LoaderCircle, Share2 } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { toast } from 'sonner'
import { WaxSeal } from '@/components/alive/WaxSeal'
import { Button } from '@/components/ui/button'
import { useLang, useT } from '@/i18n'
import { parseDay } from '@/lib/checkin-summary'
import { preloadShareCard, shareCardImage } from '@/lib/share-card-lazy'

/** A finished day as a sticker to keep or share. Only the date and the session: never weight, food or photos. */
export function DaySticker({ date, session }: { date: string; session: string | null }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const card = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  useEffect(preloadShareCard, [])
  const day = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(date))

  function tilt(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width - 0.5
    const y = (e.clientY - box.top) / box.height - 0.5
    if (card.current) card.current.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 16}deg)`
  }
  const level = () => {
    if (card.current) card.current.style.transform = ''
  }

  async function share() {
    if (!card.current) return
    level()
    setBusy(true)
    try {
      if ((await shareCardImage(card.current, `KAIRIX ${date}`, 'transparent')) === 'downloaded') toast.success(t('day.stickerSaved'))
    } catch {
      toast.error(t('day.stickerFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="touch-pan-y" style={{ perspective: 800 }} onPointerMove={tilt} onPointerLeave={level} onPointerUp={level}>
        <div
          ref={card}
          className="relative w-[272px] overflow-hidden rounded-[28px] border-[6px] border-white p-5 text-white transition-transform duration-200 ease-out"
          style={{ background: 'linear-gradient(155deg, #24513a, #0d1f16 70%)' }}
        >
          <p className="text-sm text-white/70">{day}</p>
          <p className={cn('mt-9 font-display font-medium', lang === 'hi' ? 'text-[27px] leading-[1.35]' : 'max-w-[9ch] text-[34px] leading-[1.08] tracking-[-0.03em]')}>{t('day.earned')}</p>
          <p className="mt-3 min-h-10 max-w-[60%] text-sm text-white/80">{session ?? t('day.rest')}</p>
          <p className="text-xs font-semibold tracking-wide text-white/60">KAIRIX</p>
          <WaxSeal size={84} className="absolute right-4 bottom-4" />
        </div>
      </div>
      <Button variant="outline" onClick={share} disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Share2 aria-hidden />}
        {t('day.share')}
      </Button>
    </div>
  )
}
