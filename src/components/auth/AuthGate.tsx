import { ClerkFailed, ClerkProvider, SignIn, useAuth, useClerk, useUser } from '@clerk/react'
import { useEffect, useState, type ReactNode } from 'react'
import { Ambient } from '@/components/brand/Ambient'
import { LogoStacked, stackedUrl } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { COACHING, captureJoinCode, pendingJoinCode } from '@/lib/coaching-api'
import { CoachingGate, JoinSignUp } from './CoachingGate'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

// Coaching builds: keep an invite link's code before sign-up changes the address.
if (COACHING) captureJoinCode()

/** Clerk's sign-in card, dressed in the hub's own colours and fonts. */
const appearance = {
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorBackground: 'var(--card-solid)',
    colorForeground: 'var(--foreground)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorInput: 'var(--background-2)',
    colorInputForeground: 'var(--foreground)',
    colorDanger: 'var(--destructive)',
    colorRing: 'var(--ring)',
    colorBorder: 'var(--border)',
    borderRadius: 'var(--radius)',
    fontFamily: 'var(--font-sans)',
  },
  // Clerk v6 calls this "options" (it was "layout" before).
  options: {
    // Clerk needs a full address for its logo.
    logoImageUrl: new URL(stackedUrl, window.location.href).href,
    logoPlacement: 'inside' as const,
  },
  elements: {
    logoBox: { height: 'auto', justifyContent: 'center', marginBottom: '8px' },
    // The K about 100 px tall, the wordmark and tagline under it.
    logoImage: { height: '250px', width: 'auto', maxWidth: '100%' },
    headerTitle: { fontFamily: 'var(--font-display)', fontWeight: 600 },
    // The hub has a single owner, so there is no public sign-up.
    footerAction: { display: 'none' },
  },
} as const

/** Gate screens: the large KAIRIX logo above, unless Clerk's card already shows it. */
function Screen({ children, logo = true }: { children: ReactNode; logo?: boolean }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center gap-8 p-6">
      <Ambient />
      {logo && <LogoStacked width="min(320px, 70vw)" className="relative" />}
      <div className="relative">{children}</div>
    </div>
  )
}

function Message({ title, body, retry }: { title: string; body: string; retry?: boolean }) {
  return (
    <div className="max-w-sm text-center" role={retry ? 'alert' : 'status'}>
      <h1 className="font-display text-2xl font-bold uppercase">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      {retry && (
        <Button className="mt-4" onClick={() => window.location.reload()}>
          Try again
        </Button>
      )}
    </div>
  )
}

/**
 * SHA-256 of the owner's emails allowed in, lower-cased. Stored as hashes so the addresses
 * are not published in this public repository. The Clerk allowlist is the server-side lock;
 * this check makes sure any other account that does sign in sees nothing.
 */
const OWNER_EMAIL_SHA256 = [
  '4d75e08d2531e2b0d8c767b8f1386743288fd1b66431884c5006121baa3963b9',
  '23f1f0e9aa3ec4c53a6fd664b160ae23ef214d0bf9cbdeecbe2861f8f6a27777',
]

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Lets only the owner's verified email through; anyone else is told and can sign out. */
function OwnerOnly({ children }: { children: ReactNode }) {
  const { user } = useUser()
  const { signOut } = useClerk()
  const [allowed, setAllowed] = useState<boolean | null>(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    // Clerk has already proved the address used to sign in, and its allowlist blocks any
    // other address, so every email on the account is checked (Google sign-ins don't
    // always report a "verified" status on the client).
    const emails = user.emailAddresses.map((e) => e.emailAddress.trim().toLowerCase())
    void Promise.all(emails.map(sha256Hex)).then((hashes) => {
      if (!cancelled) setAllowed(hashes.some((h) => OWNER_EMAIL_SHA256.includes(h)))
    })
    return () => {
      cancelled = true
    }
  }, [user])

  if (allowed) return <>{children}</>

  return (
    <Screen>
      {allowed === false ? (
        <div className="max-w-sm text-center" role="alert">
          <h1 className="font-display text-2xl font-bold uppercase">Not allowed</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This hub is private. The account you signed in with doesn't have access.
          </p>
          {user?.primaryEmailAddress && (
            <p className="mt-3 text-sm font-semibold break-all">
              Signed in as {user.primaryEmailAddress.emailAddress}
            </p>
          )}
          <Button className="mt-4" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      ) : (
        <Message title="Checking access" body="One moment." />
      )}
    </Screen>
  )
}

function Gate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()

  if (isSignedIn) {
    // Coaching builds ask the coaching server who this is; the live build stays owner-only.
    if (COACHING) return <CoachingGate screen={(node) => <Screen>{node}</Screen>}>{children}</CoachingGate>
    return <OwnerOnly>{children}</OwnerOnly>
  }

  return (
    <Screen logo={!isLoaded}>
      <ClerkFailed>
        <Message
          title="Can't reach sign-in"
          body="The login service didn't load. Check your internet connection and try again."
          retry
        />
      </ClerkFailed>
      {isLoaded ? (
        COACHING && pendingJoinCode() ? (
          <JoinSignUp />
        ) : (
          // Hash routing keeps every sign-in step on this one static page (GitHub Pages).
          <SignIn routing="hash" forceRedirectUrl={window.location.pathname} />
        )
      ) : (
        <Message title="Checking sign-in" body="One moment." />
      )}
    </Screen>
  )
}

/**
 * Local previews only: `npm run dev` with VITE_AUTH_BYPASS=1 in `.env.development.local`
 * (git-ignored) skips sign-in. `import.meta.env.DEV` is false in every published build,
 * so this branch is removed from the live site entirely.
 */
const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS === '1' && !COACHING

/** Nothing in the hub renders until the owner has signed in with Clerk. */
export function AuthGate({ children }: { children: ReactNode }) {
  if (DEV_BYPASS && PUBLISHABLE_KEY) {
    // Still inside Clerk, so the account button in the top bar can render.
    return (
      <ClerkProvider publishableKey={PUBLISHABLE_KEY} appearance={appearance}>
        {children}
      </ClerkProvider>
    )
  }

  if (!PUBLISHABLE_KEY) {
    return (
      <Screen>
        <Message
          title="Sign-in isn't set up"
          body="VITE_CLERK_PUBLISHABLE_KEY is missing from this build."
        />
      </Screen>
    )
  }

  return (
    <ClerkProvider publishableKey={PUBLISHABLE_KEY} appearance={appearance} afterSignOutUrl={window.location.pathname}>
      <Gate>{children}</Gate>
    </ClerkProvider>
  )
}
