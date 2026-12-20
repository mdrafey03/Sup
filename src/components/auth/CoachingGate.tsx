import { SignIn, SignUp, useClerk } from '@clerk/react'
import { useEffect, useState, type ReactNode } from 'react'
import { BRAND } from '@/brand'
import { ConsentScreen } from '@/client/Consent'
import { Button } from '@/components/ui/button'
import { clearJoinCode, coachingApi, coachingErrorMessage, pendingJoinCode, useSession } from '@/lib/coaching-api'
import { PrivacyDisclosure } from '@/client/Privacy'
import { useMode } from '@/lib/mode'

/**
 * Coaching builds only. After sign-in, asks the coaching server who this person is and
 * opens the right side of the app: the coach (owner) gets their switch, a client gets
 * only the client app, and anyone else gets "No access yet". The server, not this
 * screen, is what keeps data private; this only picks which screens to show.
 */

function Card({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="max-w-sm text-center" role="status">
      <h1 className="font-display text-2xl font-bold uppercase">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}

export function CoachingGate({ screen, children }: { screen: (node: ReactNode) => ReactNode; children: ReactNode }) {
  const { signOut } = useClerk()
  const setRole = useMode((s) => s.setRole)
  const me = useSession((s) => s.me)
  const setMe = useSession((s) => s.setMe)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        let who = await coachingApi.me()
        const code = pendingJoinCode()
        if (!who.role && code) {
          who = await coachingApi.join(code)
          clearJoinCode()
        } else if (who.role && code) {
          clearJoinCode()
        }
        if (cancelled) return
        if (who.role) setRole(who.role === 'coach' ? 'owner' : 'client')
        setMe(who)
        setError(null)
      } catch (e) {
        if (!cancelled) setError(coachingErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [attempt, setMe, setRole])

  if (error)
    return screen(
      <Card title="Couldn’t open your account" body={error}>
        <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>,
    )
  if (!me) return screen(<Card title="Opening your account" body="One moment." />)
  if (!me.role)
    return screen(
      <Card title="No access yet" body={`Ask ${BRAND.coachName} for an invite link, then open it on this phone.`}>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>,
    )
  // Clients agree to the consent notice before anything else opens.
  if (me.role === 'client' && !me.consent) return <ConsentScreen />
  return <>{children}</>
}

/** Signed out with an invite link: "Coach Rafey invited you", then create an account. */
export function JoinSignUp() {
  const [haveAccount, setHaveAccount] = useState(false)
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="max-w-sm text-center">
        <h1 className="font-display text-2xl font-black">{BRAND.coachName} invited you</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {haveAccount ? 'Sign in with the email your coach invited.' : 'Create your account with the email your coach invited, and a password of your own.'}
        </p>
      </div>
      {haveAccount ? <SignIn routing="hash" forceRedirectUrl={window.location.pathname} /> : <SignUp routing="hash" forceRedirectUrl={window.location.pathname} />}
      <Button variant="ghost" size="sm" onClick={() => setHaveAccount((v) => !v)}>
        {haveAccount ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </Button>
      <PrivacyDisclosure className="glass max-w-sm rounded-2xl p-4" />
    </div>
  )
}
