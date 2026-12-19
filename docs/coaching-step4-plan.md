# Step 4: training and nutrition plan builder, and the client's "My plan": plan for approval

*20 Dec 2026 · branch `coaching-app` · nothing built yet · live site and your personal Fit Track untouched*

## Goal

After the counseling call and fitness test, you build each client's **training plan** and **nutrition plan** in the app and press **Publish**. The client sees it right away under **My plan** (English or Hindi screens), including today's session. When you change it later, they see what changed and why.

## 1. Training plan

- **The week:** pick which days are training days and name each session. For example Mon *Push*, Tue *Pull*, Wed *Rest / walk*, Thu *Legs*, Fri *Upper*, Sat *Conditioning*, Sun *Rest*.
- **Each session:**
  - an optional warm-up note
  - a list of exercises, each with **sets × reps** (e.g. 3 × 8–10), **rest** (e.g. 90 s), **effort** (e.g. "2 reps in reserve"), a **note** (e.g. "pause at the bottom") and an optional **video link**
  - an optional cardio/finisher line
- **Exercise list:** a built-in list of about 80 common gym and home exercises with type-ahead, and you can type any other name.
- **Plan details:** start date, length in weeks, a progression note ("add 2.5 kg when you hit the top of the rep range") and a coach's note to the client.

## 2. Nutrition plan

- **Daily targets**, worked out for you from their intake and editable:
  - **Calories:** from height, weight, age and gender (Mifflin–St Jeor formula), times an activity level from their steps and training days, then adjusted for their goal: about 20% under for fat loss, about 10% over for muscle gain, maintenance otherwise.
  - **Protein:** about 2.0 g per kg, or 2.2 g per kg for fat loss.
  - **Fat:** about 25% of calories; **carbs:** the rest.
  - **Fiber:** about 14 g per 1,000 kcal.
  - **Water:** 35 ml per kg, plus extra on training days.
  - **Steps:** a daily target.

  Each number shows how it was worked out, and you can type over any of them.
- **Meals:** breakfast, lunch, snack, pre-workout, post-workout, dinner, each with **2–3 options** the client can choose between. For example: *Option A: 4 egg whites + 2 rotis + sabzi*. Macros per option are optional.
- **Their diet stays in view:** while you build the plan, their **diet type, allergies and dislikes** from the intake (e.g. Jain, no peanuts) are pinned at the top.
- **Supplements:** name, amount, when.
- **Guidelines:** eating out, festivals, travel days, and so on.

## 3. Drafts, Publish and versions

- **The client never sees half-finished work.** You edit a **draft**; nothing reaches them until you press **Publish**.
- **Publishing asks for a short "what changed" note**, e.g. "More carbs on training days". The client sees "Updated 3 Jan: More carbs on training days".
- **Every published version is kept,** so you can look back and say "in January it was 2,100 kcal".
- **Templates:** save any plan as a template ("Fat loss, veg, 4 days gym") and start a new client from it in one click.

## 4. Client: My plan

- **Training:** **Today's session** at the top. Each exercise shows sets × reps, rest, effort, your note and the video link. Below that is the week at a glance; tap any day to see it.
- **Nutrition:** target cards (calories, protein, carbs, fat, fiber, water, steps), then meals with their options, supplements and guidelines.
- **Coach's note** and **what changed, and when.**
- **Language:** the screens are in English or Hindi, and the plan itself is shown in the words you write it in (English, Hindi or Hinglish).
- **Offline:** the app keeps the latest plan, so it opens without internet in the gym.
- **Not yet:** ticking off sets and meals comes in **step 5** (daily logging). The plan is built so logging can check against it.

## 5. How it's built (same safety rules)

- **New tables:**
  - `plans`: per client file; training or nutrition; draft or published; version number; date; "what changed" note; the plan's contents
  - `plan_templates`: your saved templates
- **Who sees what:**
  - **You (coach):** your clients' plans and your own templates only.
  - **Clients:** only their own **published** plans, never drafts or templates, and only while consent is on record.
  - **Everyone else:** "not found".
- **New break-in tests:**
  - a client can't see drafts, templates or another client's plan
  - a client can't change their plan
  - another coach can't read your plans or templates
  - publishing keeps old versions unchanged
  - the target calculator gets the right numbers for sample people
- **Testing:** on this computer only. Nothing is deployed.

## Decisions for you

1. **Training week:** named days of the week, like *Mon Push / Tue Pull* (**recommended**: easiest for clients), or a rotating split (*Day A / Day B / Day C*) they follow in order?
2. **Nutrition style:** targets **plus** meal options (**recommended**), exact fixed meals only, or targets only?
3. **Exercise videos:** links you paste, e.g. your own Instagram/YouTube demos (**recommended**), or none for now?
4. **Templates:** include them now (**recommended**), or later?

## Done means

On this computer:
- you build a training and nutrition plan for a test client (targets pre-filled from their intake), save it as a draft, then publish it with a note
- the test client sees **My plan**: today's session, targets and meal options, in English and Hindi
- you change one target and republish, and the client sees "what changed" while the earlier version stays in history
- all break-in tests pass

Everything is committed on the branch only.
