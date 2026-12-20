# Step 5: client daily logging, photos, weekly and monthly check-ins and fitness tests: plan for approval

*20 Dec 2026 · branch `coaching-app` · nothing built yet · live site and your personal Fit Track untouched*

## Goal

Clients log their day in a couple of minutes, against the plan you published. Once a week they send a short check-in, and every 4 weeks a bigger monthly one with full measurements and side-by-side photos. You record their fitness tests. Your client board and weekly review screens (step 6) are built on top of this data.

## 1. Today (the client's daily log)

One screen, top to bottom, in English or Hindi:

- **Morning:** weight (fasted, after the toilet), sleep hours, and four quick 0–10 ratings: energy, sleep quality, soreness, stress.
- **Training:**
  - Today's session from their plan, with each exercise listed.
  - Per set they enter **weight × reps**, or tap **"Done as planned"** in one go. Last time's numbers show next to each exercise, so they can see progress.
  - Then **minutes** and **how hard (0–10)**, which gives the training load, the same method as your own app.
  - Rest days just show "Rest day".
- **Food:**
  - Each meal from their plan shows its options (A / B / C), and they tick what they ate.
  - **"Something else"** lets them type what they actually ate, with rough calories and protein if they know them.
  - Running totals show against the targets: calories, protein and the rest.
- **Water** (+250 ml / +500 ml buttons), **steps**, and a **note to coach**.
- **Daily score:** how much of the plan they followed (training done, meals on plan, steps, water). It's a simple percentage with no judgement, and it feeds your board in step 6.
- **Works in the gym without internet:** entries are saved on the phone and sent when the connection is back.
- **Past days:** they can fix yesterday's log. Older days are view-only.

## 2. Progress photos

- **Front, side and back**, plus an optional face photo. These are taken **only if the client ticked "photos" in their consent**; without that tick, photo upload stays off.
- **Shrunk on the phone** (about 150 KB each) and **encrypted on the server**, the same way as the intake. Shown only to that client and you, through a check on every view. There are never any public links.
- **Stored in Cloudflare KV.** No card needed on your Cloudflare account, and the free space holds thousands of photos. Moving to R2 later is possible.
- **Your views are logged:** every time you open a client's photo, it's recorded in the audit log.

## 3. Weekly check-in

- **Due on the day you choose per client** (default **Sunday**). Their Today screen shows "Check-in due".
- **They answer:**
  - biggest win
  - what got in the way
  - focus for next week
  - their rating of the week (0–10)
  - questions for you
- **Measurements:** waist, chest, hips, arms, thighs (optional).
- **Photos:** front, side and back (if they consented).
- **Attached automatically, so they don't type numbers twice:**
  - sessions done against planned
  - average steps and sleep
  - **7-day average weight** and its change from last week
  - how many days they hit calories and protein
  - training load
- **After submitting:** they see "Sent to Coach Rafey". Your reply comes with the weekly review in step 6.

## 3a. Monthly check-in

- **Due every 4 weeks from the client's plan start date** (you can change it per client). **In that week it replaces the weekly check-in**, so clients never fill in two.
- **They answer:**
  - biggest win of the month
  - what to change next month
  - goals for next month
  - how close they feel to their goal (0–10)
  - questions for you
- **Full measurements:** waist, chest, hips, arms, thighs, and body fat if they measure it.
- **Photos:** front, side and back, **shown next to last month's** (only with photo consent).
- **Month summary, attached automatically:**
  - **weight change over the month** (4-week averages, start against end)
  - measurement changes since last month
  - sessions done against planned (%)
  - average steps, sleep and daily score
  - calorie and protein days
  - the training-load trend
  - any fitness-test results from the month
- **After submitting:** "Sent to Coach Rafey". Your monthly review, plus any plan changes you publish, comes in step 6.

## 4. Fitness tests

- In the client file, a new **Fitness tests** tab, for you only: pick a date and enter results.
- **Tests:** a starter list (e.g. push-ups max, plank hold, squat 5-rep max, 1 km walk/run time, sit-and-reach), and you can add your own.
- **The client sees** the history under **Me → Fitness tests**, with personal bests marked.

## 5. Client progress and your quick view

- **Client "Progress" (inside Me):** 7-day average weight trend, check-in history, photos side by side (first against latest), fitness-test bests.
- **You:** a read-only **Logs** tab in the client file showing their daily logs and check-ins. The full board and weekly review with replies come in step 6.

## 6. How it's built (same safety rules)

- **New tables:**
  - `daily_logs` (one per client per day, encrypted)
  - `checkins` (weekly and monthly, encrypted)
  - `photos` (details only; the photo itself, encrypted, sits in KV)
  - `fitness_tests`
- **Who sees what:**
  - **Clients:** only their own logs, check-ins, photos and tests, only while consent is on record, and photos only with photo consent.
  - **You:** your own clients' data.
  - **Everyone else:** "not found".
- **New break-in tests:**
  - a client can't read or change another client's logs or photos, or edit days older than yesterday
  - no photos without photo consent
  - another coach can't reach your clients' data
  - stored logs and photos are unreadable without the key
- **Testing:** on this computer only. Nothing is deployed.

## Decisions for you

1. **Food logging:** tick the plan's meal options, plus "something else" (**recommended**, fast for clients), or a full food database with calories for every item? That would be bigger: Indian foods need their own data.
2. **Training logging:** weight × reps per set, with a "Done as planned" shortcut (**recommended**, shows strength progress), or just done / not done plus how hard?
3. **Photo storage:** Cloudflare KV, encrypted, no card needed (**recommended**), or R2 (needs a card on your Cloudflare account)?
4. **Check-in day:** **Sunday by default, changeable per client (recommended)**, or the same fixed day for everyone?
5. **Monthly check-in:** **every 4 weeks from the plan start, replacing that week's weekly check-in (recommended)**, or on the 1st of each calendar month?

## Done means

On this computer:
- a test client logs a day (training sets, meal ticks, water, weight), offline and then online
- they upload consented progress photos
- they send a Sunday check-in with the automatic numbers attached, and a monthly check-in with the month summary and photos next to last month
- you add a fitness test, and see their logs, check-in and photos in the Logs tab
- all break-in tests pass

Everything is committed on the branch only.
