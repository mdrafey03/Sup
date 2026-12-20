# Step 6: your client board and weekly/monthly reviews: plan for approval

*20 Dec 2026 · branch `coaching-app` · nothing built yet · live site and your personal Fit Track untouched*

## Goal

Open the app in the morning and see in 10 seconds who's on track, who's gone quiet and what needs you. Then work through check-ins one by one, reply, and adjust plans, all in a few minutes per client.

## 1. Client board (Coach → Clients)

**One card per client**, sorted so the people who need you come first:

- **Colour:**
  - 🟢 logged today
  - 🟡 nothing yet today
  - 🔴 **quiet 2+ days** (no log)
  - ⚪ paused / not active yet
- **Numbers:**
  - today's score and the 7-day average score
  - logging streak
  - 7-day weight average with its trend arrow
  - sessions this week against the plan
- **Check-in status:** due, **overdue**, or **waiting for your review**.
- **Flags** (small chips; each says why):
  - 🩺 doctor clearance needed (from intake)
  - 💸 renewal due / overdue
  - ⚡ **training-load spike**: last 7 days well above their 4-week average
  - 📈 weight moving the wrong way for their goal 2 weeks running
  - 😴 average sleep under 6 h this week
  - 🤕 soreness or stress 8+ on 2 or more days
  - ❓ unanswered questions in a check-in
  - 📝 a note to you in today's log
- **Filters:** All · **Needs attention** · **Check-ins to review** · Paused.
- **Buttons on each card:**
  - **Open** (their file)
  - **Review check-in**
  - **Nudge on WhatsApp**: opens WhatsApp with a friendly message ready to send ("Hi Neha, haven't seen your log for 2 days. All good?"). You press send yourself.
- **Top-line numbers:** active clients, logged today, quiet 2+ days, check-ins waiting.

## 2. Reviews (Coach → Reviews)

- **The queue:** every check-in waiting for you, **oldest first**, with monthly ones marked.
- **Review screen**, everything on one page:
  - **Their words:** win, what got in the way, focus, rating, and **their questions highlighted**.
  - **The numbers:** sessions done against planned, steps, sleep, weight average and change, calorie and protein days, daily score, training load. Plus a 4-week mini chart of weight, score and steps.
  - **Measurements against last time** (e.g. waist 78 → 76.5, −1.5).
  - **Photos side by side with their previous ones**, with a slider to compare.
  - **Monthly reviews add** the month summary against last month, and every fitness test from the month.
- **Your reply:**
  - **One reply box**, plus quick starters you can insert and edit, e.g. "Great week:", "Let's change:", "Focus for next week:".
  - **Adjust plan:** jumps to their Training or Nutrition tab; publishing there still asks "what changed", as now.
  - **Send reply** marks the check-in reviewed, and it leaves your queue.
- **Your replies are stored encrypted,** like everything else health-related.

## 3. What the client sees

- **A banner on Today:** "Coach Rafey replied to your check-in". Tapping it opens the reply.
- **Check-in history** shows each check-in with your reply under it.
- **Optional:** a **Share on WhatsApp** button on your side as well, if you also want to send the reply there.

## 4. How it's built (same safety rules)

- **New table:** `checkin_reviews` (your reply, encrypted; when; by whom).
- **New route:** **one board request** that works out every card on the server, so the board opens fast even with many clients.
- **Shared numbers:** the summary maths (score, averages, load) moves into one shared place, so your board, the client's check-in and the tests all use exactly the same numbers.
- **Who sees what:**
  - **You:** only your own clients.
  - **A client:** only replies to their own check-ins.
  - **Everyone else:** "not found".
- **Logging:** opening a review or the board is recorded in the audit log.
- **New tests:**
  - flags and colours for sample clients (quiet, load spike, weight wrong way, sleep, renewal)
  - the review flow: reply → client sees it, queue empties
  - privacy: another coach or client can't read replies or the board
- **Testing:** on this computer only. Nothing is deployed.

## Decisions for you

1. **"Quiet":** no log for **2+ days (recommended)**, or 3+?
2. **Reply style:** **one reply box with quick starters (recommended)**, or a fixed form (went well / change / focus)?
3. **Where clients get your reply:** **in the app, plus an optional WhatsApp share button for you (recommended)**, or in the app only?
4. **Flags:** **all eight listed above (recommended)**, or fewer to start?

## Done means

On this computer:
- with 2–3 test clients in different states (on track, quiet, load spike, check-in waiting), the board shows the right colours, flags and order
- you review a check-in with photos side by side and reply
- the client sees "Coach Rafey replied" and the reply in their history
- all tests pass

Everything is committed on the branch only.
