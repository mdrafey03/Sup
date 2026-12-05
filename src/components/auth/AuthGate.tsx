import { ClerkFailed, ClerkProvider, SignIn, useAuth } from '@clerk/react'
import type { ReactNode } from 'react'
import { Ambient } from '@/components/brand/Ambient'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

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
  elements: {
    headerTitle: { fontFamily: 'var(--font-display)', fontWeight: 800 },
    // The hub has a single owner, so there is no public sign-up.
    footerAction: { display: 'none' },
  },
} as const

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center gap-8 p-6">
      <Ambient />
      <div className="relative flex items-center gap-3">
        <LogoMark />
        <Wordmark height={26} />
      </div>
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

function Gate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()

  if (isSignedIn) return <>{children}</>

  return (
    <Screen>
      <ClerkFailed>
        <Message
          title="Can't reach sign-in"
          body="The login service didn't load. Check your internet connection and try again."
          retry
        />
      </ClerkFailed>
      {isLoaded ? (
        // Hash routing keeps every sign-in step on this one static page (GitHub Pages).
        <SignIn routing="hash" forceRedirectUrl={window.location.pathname} />
      ) : (
        <Message title="Checking sign-in" body="One moment." />
      )}
    </Screen>
  )
}

/** Nothing in the hub renders until the owner has signed in with Clerk. */
export function AuthGate({ children }: { children: ReactNode }) {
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
