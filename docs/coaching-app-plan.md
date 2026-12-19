# Coaching app plan: for approval, nothing built yet

*19 Dec 2026, updated · branch `coaching-app` (local only, not pushed) · **one app** at rafeysupermodel.in · your own Fit Track stays exactly as it is · nothing new to buy*

## What exists today

- **Clerk is wired up, but only in the app.** It shows a sign-in screen and lets in just your two email addresses. **The Worker (the server) never checks Clerk.** It trusts any device that has the 20-character sync code, and stores one encrypted blob per code in D1, with photos in KV.
- That model is private, but it's built for one person. A coach can't see a client's data unless the client hands over their sync code, which also gives full control of their account. So it isn't suitable for paying clients.
- **Backups today:** only the manual "Download backup" file.
- **Deploys:** only pushes to `main` publish rafeysupermodel.in, so work on this branch can't reach the live site.

## The design in one line

**One app, one address (rafeysupermodel.in), one code base.** People sign in, the server checks that sign-in on every request, and who you are decides what you see:

- **You (owner):** a switch at the top, **My Fit Track | Coach**.
  - **My Fit Track** is exactly today's app: same screens, same data, same sending.
  - **Coach** is your clients: board, plans, reviews.
- **Client:** only their own simple client view. They never see the switch or your data.

Client data goes on new, separate Cloudflare resources (its own server, database and photo store). Your own data stays where it is today (see 5a), so nothing about your Fit Track changes.

## 1. Accounts and security

- **Sign-in:** Clerk email one-time code, plus Google, both free. **Phone OTP:** Clerk's SMS needs a paid plan and Indian SMS has a per-message cost, so I suggest email first and phone later. *(I'll confirm current Clerk pricing before we build.)*
- **Roles:** stored in Clerk, settable only by the server, never by the app. **No public sign-up:** clients join only through an invite you send (Clerk invitations).
- **New Worker `coaching-api`:** checks the Clerk login token on every request. The rules are tested in code:
  - A client can only read and write their own rows.
  - A coach can only reach clients assigned to them.
  - Every coach view of client data is written to an audit log.
- **Data:** a new D1 database `coaching`, separate from `fittrack-sync`. It's readable by the server, because the coach needs to see it, and encrypted on disk by Cloudflare. The intake/health form and counseling notes get an extra layer of encryption with a Worker secret key.
- **Photos:** a private R2 bucket, never public. They are shown only through the Worker after the access check.
- **Free tier:** Workers, D1, R2 (10 GB, no download fees) and Clerk's free plan cover far more than 1–20 clients. I'll check today's exact limits before we build.

## 2. Client side (English + Hindi)

- **Today:** food, training (with session minutes and intensity), water, sleep, morning weight, plus quick "done" ticks for the plan.
- **My plan:** your current training and nutrition plan, read-only, with your comments on it.
- **Weekly check-in:** win, obstacle, next week's focus, a 0–10 rating, measurements, and front/side/back photos.
- **Fitness test results**, and **My data** (download or delete request).

These reuse Fit Track's existing logging screens, simplified.

## 3. Coach side (English)

- **Clients board:** each client shows:
  - logged today (yes/no)
  - quiet for 2+ days (red)
  - check-in due
  - load and weight trend flags
- **Pipeline:** Enquiry → Counseling → Payment → Fitness test → Active, plus Paused/Ended. You move clients between stages, with a date and note for each move.
- **Intake form and counseling notes:** lifestyle, goals, food habits, schedule, injuries, plus a **PAR-Q+ health screen**. If any answer is flagged, it prompts "get doctor clearance before training".
- **Payment record:** amount, date, UPI/bank reference. This is only a record; the app takes no payments (Razorpay can come later).
- **Fitness test:** reuses Fit Track's fitness test page, per client.
- **Plan builder:**
  - **Training:** days, exercises, sets × reps, notes.
  - **Nutrition:** calories and macros (auto-suggested from weight, as today), meals and options.
  - Plans are saved as versions, so you can see what changed.
- **Weekly review:** the client's week next to their plan, side-by-side photos, and your feedback, which the client sees in the app.

## 4. Privacy, consent and backups (India DPDP Act)

*Not legal advice; a lawyer should read the final privacy notice.*

- **Consent:** a plain-language consent screen at sign-up, in English and Hindi. It covers:
  - what is collected, and why
  - who sees it (you only)
  - how long it's kept
  - how to withdraw consent

  Separate ticks for health data and for photos. Each consent is stored with its date and version.
- **Client rights in the app:**
  - see and download all their data
  - correct it
  - ask for deletion
  - withdraw consent

  Deletion removes their data and photos within 30 days.
- **Clients:** 18+ only. Minors need verified parental consent under the Act, so we don't take them.
- **Other safeguards:**
  - a grievance contact (your email)
  - a breach-response note: tell affected clients and the Data Protection Board
  - collect only what the coaching needs
- **Backups:**
  - D1's built-in point-in-time restore
  - a nightly encrypted export to a separate private R2 location
  - a "download this client's data" button for you

## 5. Branding and hosting (nothing new to buy)

- **Name and look:** **Fit Track**, same logo and look, with "Coach Rafey" shown on client screens. It all sits in one brand file, so a new name can be added later in minutes.
- **Address:** **rafeysupermodel.in**, the same one you use today. Clients install it from there with "Add to Home Screen".
- **Testing before it goes live:** the branch is previewed on a free test address, with test clients only. It merges into the live site only with your OK.

## 5a. Your own Fit Track does not change

- **"My Fit Track" is today's app, unchanged:** same screens, same data, same sync code, same way of sending to your trainer. Your data stays on today's system at first, so nothing can break for you.
- **Client data never mixes with yours.** It lives in the new, separate database and photo store.
- **Today's "Coach" page** (the client profiles inside your account) stays until the new Coach side replaces it. Then it's moved or removed only with your OK.
- **Optional, later:** move your own data onto the new secure server too, with the same screens and your OK. Until then you keep using your sync code as now.
- **Why one app is not double work:** one code base, one address, one install. Client screens reuse your Fit Track screens, so every improvement helps both.

## 6. Build order (each step only after your OK)

1. **Foundation (branch only):** brand file; the **My Fit Track | Coach** switch for you; the client view and its navigation; Hindi/English text setup. My Fit Track is left exactly as it is. No server.
2. **Sign-in and server:** Clerk roles and invites, the `coaching-api` Worker, the `coaching` database, the R2 bucket, and access-rule tests. **Creating these Cloudflare resources and deploying a test Worker needs your OK.**
3. Pipeline, intake with PAR-Q+, counseling notes, consent.
4. Plan builder and the client's "My plan".
5. Client daily logging, photos, weekly check-in, measurements, fitness test.
6. Coach board, weekly review and comments.
7. Backups, export/delete, privacy notice, and a trial with one real client on the test address. Then **merge into rafeysupermodel.in only with your OK**, after checking that My Fit Track still works exactly as before.

## What I need from you

1. **Email code first** (phone OTP later as a paid add-on): OK?
2. OK to start **step 1** on this branch (no server, nothing deployed). The goal is to be ready to take clients from January 2027.
