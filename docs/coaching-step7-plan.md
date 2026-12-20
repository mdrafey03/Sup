# Step 7: backups, privacy, trial and go-live: plan for approval

*20 Dec 2026 · branch `coaching-app` · nothing built or deployed yet · live site and your personal Fit Track untouched*

## Goal

Make the coaching app safe to run with real clients' health data, prove it with **one real client**, and only then open it up. Every step that touches the internet, your accounts or the live site waits for your "yes" at that moment.

## Part A: built and tested on this computer (no OK needed beyond this plan)

**1. Privacy notice, in the app (English + Hindi)**
- A plain-language page, linked from sign-up, consent and Me:
  - what is collected and why
  - who sees it (you and the client only)
  - where it's stored and for how long
  - their rights, and how to complain
- It matches the consent screen they already tick.

**2. Client's own data controls (Me page)**
- **Download my data:** one file with their intake, logs, check-ins, your replies, tests and plans. Photos are included as images.
- **Ask to delete my data:**
  - The request lands on your board as a flag.
  - You press **Delete** and confirm, and their intake, logs, check-ins, replies, photos and tests are erased.
  - Payment records are kept only as long as tax law needs, without any health data.
  - The account is closed.
- Every download and deletion is written to the audit log.

**3. Keeping data only as long as needed**
- **When a client ends:** their health data is deleted **12 months** after they end (decision 3). You get a reminder a week before.
- **Leftover invites:** expired invites and unused enquiry files are cleaned up automatically.

**4. Backups** *(built: R2 needs a payment card, so copies go to a second free KV store, COACH_BACKUPS)*
- **Database:** the database's own 30-day "rewind" (D1 Time Travel), plus a **weekly copy of every table** (Sundays 04:00 UTC), kept 8 weeks.
- **Backups stay encrypted:** everything sensitive is already sealed in the database, so the copies are encrypted too.
- **Photos:** each photo is copied once. A copy is removed as soon as its photo is erased, so erased data never comes back from a backup.
- **Restore:** `coaching-worker/scripts/restore.mjs` (pull → sql → photos; the steps are in the file). The drill passed on this computer: backup → restore into an empty database → same rows, same sealed values, same photo.
- **The encryption key (SEAL_KEY):** the one thing that must never be lost. You save it in your password manager. Without it, nobody can read the data, including us.

**5. Safety checks before go-live**
- **Limits:** a cap on how fast one login can call the server, to stop abuse and runaway apps.
- **Errors:** you get an alert if the server starts failing (Cloudflare's own notifications).
- **Review:** one full security pass over the branch. I fix what it finds.

**6. Tests** for export, delete, retention, the backup job and the limits. Plus an on-screen check of steps 6 and 7 together once Clerk lets test accounts through (or with you signed in as coach).

## Part B: switching it on (each step asks you first, at that moment)

| # | What | What you do | Undo |
|---|------|-------------|------|
| B1 | **Clerk production setup:** a live login service for clients. Needs a few DNS records on rafeysupermodel.in | You create the production instance and paste the keys into the secret prompts yourself; I give exact steps | Delete the instance |
| B2 | **Cloudflare:** create the coaching database, photo store and backup storage; run migrations; set secrets; deploy the coaching server | You approve each command; secrets are typed by you | Delete the resources |
| B3 | **Phone test on the real server:** your coach login, plus one test client on your own second email. Checks the invite link on a real phone (we saw a redirect issue in Clerk's development mode) | You tap the invite on your phone | — |
| B4 | **Go-live of the app:** merge `coaching-app` into `main` and deploy. You still see your personal Fit Track and the My Fit Track / Coach switch; invited clients see only their space; strangers get no access | Your "yes" to merge | Revert the merge commit; the live site goes back to today's version |
| B5 | **Trial: one real client for 2 weeks**, free or at a trial price. A short checklist each day; we fix what they trip on | Pick the person; send the invite | Pause their file |
| B6 | **Open up** to paying clients after the trial | Your call | — |

**Found in the on-screen check (20 Dec):** Clerk's development setup refuses Indian (+91) phone numbers outright. Production sign-up must be **email + password only, no phone** (decision 1), or Indian clients can't sign up at all. The check also confirmed the invite is tied to its email: a typo in the email ("eha+…" for "neha+…") was refused with "This invite was sent to a different email".

## Not code, but needed before paying clients (yours to arrange)

- **A lawyer's read** of the consent and privacy notice, against India's DPDP Act and Rules.
- **A native Hindi speaker** to check the Hindi wording.
- **Your terms:** fees, refunds, pauses, and a medical disclaimer. I can draft them for the lawyer.

## Decisions for you

1. **Client sign-up in production:** **email + password, with an email code (recommended)**, or also phone + username as in development? Phone codes to India can cost money per SMS, and clients find usernames confusing.
2. **Backups:** **30-day rewind + weekly encrypted copy kept 8 weeks (recommended)**, or the 30-day rewind only?
3. **Keep data after a client ends:** **12 months, then delete (recommended)**, or 6, or 24?
4. **Server address:** **the free Cloudflare address for the trial (recommended)**, moving to `api.rafeysupermodel.in` later, or the custom address from day one? The custom address only works if rafeysupermodel.in's DNS is on Cloudflare.
5. **Trial:** **one client, 2 weeks, before anyone else pays (recommended)**, or go straight to paying clients?

## Cost (at your size)

- **Cloudflare** (server, database, photos, backups): free tier.
- **Clerk:** free up to its monthly-user limit. I'll confirm the current limit when we set it up.
- **SMS:** costs only if you choose phone codes.

## Done means

- **Part A:** built and tested on this computer, and committed on the branch.
- **Part B:** each step done only after your yes, ending with one real client using the app for 2 weeks without problems.
