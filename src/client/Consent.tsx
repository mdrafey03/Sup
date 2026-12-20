import { LoaderCircle, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Ambient } from '@/components/brand/Ambient'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { useLang, useT, type Lang } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { CONSENT_VERSION, coachingApi, coachingErrorMessage, useSession } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { PrivacyDisclosure } from './Privacy'

/**
 * The first thing a client sees: a plain-language notice of what is collected, why, who
 * sees it, how long it's kept and their rights (DPDP Act), with separate ticks. Nothing
 * else opens, and the server accepts no health data, until they agree.
 */

const SECTIONS: [StringKey, StringKey][] = [
  ['consent.collectTitle', 'consent.collect'],
  ['consent.whyTitle', 'consent.why'],
  ['consent.whoTitle', 'consent.who'],
  ['consent.keepTitle', 'consent.keep'],
  ['consent.rightsTitle', 'consent.rights'],
]

function Tick({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2 text-sm hover:bg-accent/60">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function ConsentScreen() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const setLang = useLang((s) => s.setLang)
  const refresh = useSession((s) => s.refresh)
  const [ticks, setTicks] = useState({ coaching: false, health: false, photos: false, adult: false })
  const [busy, setBusy] = useState(false)
  const ready = ticks.coaching && ticks.health && ticks.adult
  const set = (key: keyof typeof ticks) => (v: boolean) => setTicks((s) => ({ ...s, [key]: v }))

  async function agree() {
    setBusy(true)
    try {
      await coachingApi.consent({ version: CONSENT_VERSION, lang, ...ticks })
      await refresh()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-dvh px-4 py-6">
      <Ambient />
      <div className="relative mx-auto max-w-xl">
        <div className="mb-5 flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <Wordmark height={17} />
          </span>
          <div role="group" aria-label={t('lang.label')} className="glass inline-flex rounded-xl p-1">
            {(['en', 'hi'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
                className={cn('min-h-9 rounded-lg px-3 text-sm font-bold', lang === l ? 'bg-brand-gradient text-primary-foreground' : 'text-muted-foreground')}
              >
                {l === 'en' ? 'EN' : 'हिं'}
              </button>
            ))}
          </div>
        </div>

        <h1 className="flex items-center gap-2 font-display text-3xl font-black">
          <ShieldCheck className="size-7 text-success" aria-hidden />
          {t('consent.title')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('consent.intro')}</p>

        <div className="glass mt-5 grid gap-4 rounded-2xl p-4">
          {SECTIONS.map(([title, body]) => (
            <section key={title}>
              <h2 className="font-display text-base font-extrabold">{t(title)}</h2>
              <p className="mt-1 text-sm leading-relaxed">{t(body)}</p>
            </section>
          ))}
          <PrivacyDisclosure />
        </div>

        <div className="glass mt-4 grid gap-1 rounded-2xl p-2">
          <Tick checked={ticks.coaching} onChange={set('coaching')}>
            {t('consent.tickCoaching')}
          </Tick>
          <Tick checked={ticks.health} onChange={set('health')}>
            {t('consent.tickHealth')}
          </Tick>
          <Tick checked={ticks.photos} onChange={set('photos')}>
            {t('consent.tickPhotos')}
          </Tick>
          <Tick checked={ticks.adult} onChange={set('adult')}>
            {t('consent.tickAdult')}
          </Tick>
        </div>

        <Button size="lg" className="mt-5 w-full" disabled={!ready || busy} onClick={agree}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          {t('consent.agree')}
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">{t('consent.version', { version: CONSENT_VERSION })}</p>
      </div>
    </div>
  )
}
