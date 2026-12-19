# Step 2: secure client accounts and the coaching server: plan for approval

*19 Dec 2026 · branch `coaching-app` · nothing built yet · live site and your personal Fit Track untouched*

## Goal

Real accounts with clean separation:
- Each client signs up with **their own email and password**, only through **your invite link**.
- The server checks every request and lets each client see only themselves.
- You, as coach, see only your own clients.

At the end of step 2 you can invite a test client, they can sign up and land in the client app, and you see them on your Clients page. Logging, plans and photos come in later steps.

## Design

**Who's who lives in our own database, not in Clerk settings.** Clerk only proves *who* someone is. Our server decides *what they may see*. This means we don't depend on paid Clerk features: the email allowlist and role tools are Pro-plan features.

**1. Sign-in (Clerk, free plan).**
- Email + password, with the email confirmed once by a one-time code. A one-time code to sign in also works.
- Clerk's free plan now covers up to 50,000 retained users per app ([Clerk changelog, Feb 2026](https://clerk.com/changelog/2026-02-05-new-plans-more-value)).
- **Testing uses Clerk's development instance**, the one your local previews already use. Its settings are separate from the live production instance, so the live login doesn't change.

**2. New server `coaching-api`** (a Cloudflare Worker, separate from today's `fittrack-sync`).
- **Every request must carry a Clerk login token.** The server checks its signature with Clerk's official library and Clerk's public key, plus its expiry, its issuer, and that it came from our own site ([Clerk docs](https://clerk.com/docs/guides/sessions/manual-jwt-verification)). Anything else gets "signed out".
- **It then looks the person up in our database.** They are either:
  - **coach:** you, set once by your Clerk user ID
  - **client:** linked to one coach
  - **nobody:** "No access yet; ask your coach for an invite link"
- **One gatekeeper function serves all client data.** It allows the client themselves, or that client's own coach. Everyone else gets "not found", so no one can even learn that another client exists. Every later step (logs, plans, photos) goes through this same function.
- **Audit log:** every time the coach opens a client's data, it's recorded.
- **Basic protections:**
  - requests only accepted from our own web addresses
  - size limits on every request
  - invite codes are random 128-bit values, stored only as a hash, and are single-use and time-limited

**3. New database `coaching`** (Cloudflare D1, free plan: 5 GB, 100,000 server requests a day).
- `users`: Clerk ID, role, coach, name, email, status, joined date
- `invites`: hashed code, coach, the client's email and name, expiry (7 days), used, revoked
- `audit_log`: who, what, which client, when

Tables for intake, plans, logs and photos are added in their own steps.

**4. Invite flow.**
1. **Coach → Clients → Invite client.** Enter their name and email, and you get a link like `…/#/join/<code>`, with **Copy** and **Send on WhatsApp** buttons.
2. **Client opens the link.** They see "Coach Rafey invited you" and create an account (email + password, confirmed by a code).
3. **The server accepts the invite** only if the code is valid, unused, not expired, not revoked, and the **signed-in email matches the invited email**. That email check uses Clerk's server API with a secret key the server keeps. The client is then linked to you.
4. **Pending invites** show on your Clients page, where you can **revoke** one.

**5. App changes (branch only).**
- In the coaching build, the app asks the server "who am I?" after sign-in, and shows your switch, the client app, or "No access yet".
- **The live build keeps today's owner-only lock** until go-live (step 7), so rafeysupermodel.in behaves exactly as now.
- Coach Clients page: invite form, pending invites, and a real client list (name, email, joined).
- Client Me page: their real email, and their coach's name.
- **My Fit Track and your sync code are untouched.**

## Proving the separation (automated tests, run on every change)

The server logic runs in tests against an in-memory copy of the database, the same way today's sync server is tested. Each of these must be **refused**:
- Client A reads client B (profile, and later logs, plans and photos).
- A client calls any coach-only action: client list, invites, other clients.
- A second coach reaches your clients.
- A signed-out visitor, or a forged, expired or other-website token, does anything.
- An invite that is expired, already used, revoked, a guessed code, or used from a different email than invited.

## What needs your OK or your hands (nothing happens without it)

| Action | Who |
|---|---|
| Cloudflare login on your account (the one that hosts the sync server), so I can create the `coaching` database and deploy a **test** `coaching-api` at a free `*.workers.dev` address | You click **Allow** in the browser; I run the rest **after you say yes** |
| Put the Clerk **development** secret key into the test server | **You** type it into the command I give you (it never goes into chat) |
| In Clerk's dashboard, **development** instance: turn on email + password and email-code verification | You, with my click-by-click steps |
| Test with throwaway client accounts, e.g. an alias like `yourname+client1@gmail.com` | You or me, test data only, no real clients |

**Not in step 2:** real clients, the production Clerk instance, any change to rafeysupermodel.in or to `main`, photos/R2 (step 5), backups (step 7).

## Cost

Free: Clerk free plan, Workers free (100,000 requests a day), D1 free (5 GB). The coaching server is separate, so it can't use up your personal sync server's limits.

## Done means

On the test setup:
- you invite a test client, they sign up with email and password, and they see only the client app
- you see them in your Clients page
- a second test client can't see the first, in the app or by calling the server directly

All isolation tests pass. Everything is on the branch, nothing is on the live site.
