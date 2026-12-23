import { Credits } from '@/components/shared/Credits'
import { useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { Accented } from '@/components/shared/page'
import { CONSENT_VERSION } from '@/lib/coaching-api'

/**
 * The privacy notice: what the consent screen says, plus where data is stored, backups,
 * safety and how to complain. Shown on its own page (Me → Privacy notice), from the
 * consent screen and from the invite sign-up.
 */

const SECTIONS: [StringKey, StringKey][] = [
  ['consent.collectTitle', 'consent.collect'],
  ['consent.whyTitle', 'consent.why'],
  ['consent.whoTitle', 'consent.who'],
  ['privacy.whereTitle', 'privacy.where'],
  ['privacy.safeTitle', 'privacy.safe'],
  ['consent.keepTitle', 'consent.keep'],
  ['privacy.backupTitle', 'privacy.backup'],
  ['consent.rightsTitle', 'consent.rights'],
  ['privacy.contactTitle', 'privacy.contact'],
]

export function PrivacyNotice() {
  const t = useT()
  return (
    <div className="grid gap-3 text-sm">
      {SECTIONS.map(([title, body]) => (
        <section key={title}>
          <h3 className="font-display text-base font-extrabold">{t(title)}</h3>
          <p className="mt-0.5 text-muted-foreground">{t(body)}</p>
        </section>
      ))}
      <p className="text-xs text-muted-foreground">{t('privacy.version', { version: CONSENT_VERSION })}</p>
    </div>
  )
}

/** A closed "Read the full privacy notice" that opens in place. */
export function PrivacyDisclosure({ className }: { className?: string }) {
  const t = useT()
  return (
    <details className={className}>
      <summary className="cursor-pointer text-sm font-semibold text-primary">{t('privacy.open')}</summary>
      <div className="mt-3">
        <PrivacyNotice />
      </div>
    </details>
  )
}

export function PrivacyPage() {
  const t = useT()
  return (
    <>
      <h1 className="mb-4 font-display text-4xl leading-none font-black tracking-tight">
        <Accented text={t('privacy.title')} />
      </h1>
      <PrivacyNotice />
      <Credits />
    </>
  )
}
