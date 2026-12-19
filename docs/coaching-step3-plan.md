# Step 3: pipeline, intake, counseling notes, payments and consent: plan for approval

*19 Dec 2026 · branch `coaching-app` · nothing built yet · live site and your personal Fit Track untouched*

## Goal

Your client journey, inside the app:

**Enquiry → Counseling call → Payment → Fitness test → Active** (plus **Paused** and **Ended**).

By the end of step 3:
- **Every person has a client file from their very first enquiry,** even before they have an account.
- **Clients give consent before any health data is collected.**
- **The intake form (lifestyle + health)** is filled in by the client (English or Hindi) and reviewed by you on the call.
- **You keep private counseling notes and a payment record** for each client.

## 1. Client files and the pipeline

- **"Add enquiry"** (Coach → Pipeline): name, phone, email, where they found you (Instagram, referral, other) and a short note. This creates a **client file** at **Enquiry**. No account is needed yet.
- **Pipeline board:** one column per stage, with a card per person showing name, days in the stage and the next step. **Move** a card to another stage, with a date and an optional note. The history is kept, e.g. "Counseling → Payment, 22 Dec, paid via UPI".
- **Invite from the file:** at Counseling or Payment, **Send invite** uses the file's email. When the client joins, their account is linked to that same file. The step 2 invite flow is kept; it just attaches to the file now.
- **Opening a file** shows tabs: **Overview** (contact, stage history) · **Intake** · **Notes** · **Payments** · **Consent**. Training and nutrition plans come in step 4, logs in step 5.

## 2. Consent first (India DPDP Act)

*Not legal advice. A lawyer should read the final wording before real clients sign it.*

- **Clients see the consent screen first,** in English or Hindi, on their first sign-in and before anything else. The notice is written in plain language and stands on its own, as the DPDP Rules notified in November 2025 require. It lists:
  - **What we collect, item by item:** contact details, body measurements, health answers, food and training logs, progress photos.
  - **Why:** to plan and adjust their coaching.
  - **Who sees it:** only you, never other clients. It's never sold, and never used for ads.
  - **How long it's kept:** see decision 3.
  - **Their rights:** see, correct or delete their data, withdraw consent, contact you with a complaint, and complain to the Data Protection Board of India.
- **Separate ticks:**
  - ☐ coaching data (required)
  - ☐ health information (required for safe coaching)
  - ☐ progress photos (optional; without it, photo upload stays off)
  - ☐ "I am 18 or older" (required)
- **Each consent is saved** with its version, language and time. If the wording changes later, clients are asked again.
- **Withdrawing is as easy as agreeing.** On **Me → Withdraw consent**, the client's file is paused, you're notified, and they're offered "delete my data".
- **The server enforces it:** no intake or other health data is accepted or shown, even to you, until consent is on record.

## 3. Intake form (the client fills it in; you review it on the call)

Filled in the client app in English or Hindi. It can be saved halfway and continued later. You see it before the call and can correct things during it.

- **About you:** age, gender, height, weight, job and working hours, city
- **Goal:** main goal (fat loss / muscle / strength / fitness / event), target and by when, why it matters to them
- **Lifestyle:** usual sleep, stress (0–10), daily steps, alcohol, smoking, travel
- **Training:** experience, current routine, gym or home, equipment, days and time available, injuries
- **Food:** veg / eggetarian / non-veg / vegan / Jain, allergies, foods they dislike, meals a day, who cooks, supplements, budget
- **Medical:** conditions, medicines, surgeries in the last 2 years, anything else you should know
- **Health safety check:** 7 yes/no questions in our own plain wording, covering the same ground as standard pre-exercise screening:
  - a heart condition or high blood pressure
  - chest pain at rest, in daily life or when active
  - dizziness or fainting in the last 12 months
  - another chronic condition
  - medicines for a chronic condition
  - a bone, joint or muscle problem that worsens when active
  - being told to exercise only under medical supervision

  **Any "yes" flags the file "Doctor clearance needed before training"**, shown on your pipeline card. *The official PAR-Q+ is copyrighted and must be used unchanged; its terms for in-app use are unclear, so we use our own wording by default.*
- **Extra protection:** intake answers and your notes are stored **encrypted with a separate key on the server**. A copy of the database alone can't be read.

## 4. Counseling notes and payments (coach-only)

- **Notes:** dated, private notes per client, e.g. a call summary or anything to remember. Clients don't see them in the app. Under the DPDP Act they are still the client's data, so they're included if the client asks for a copy.
- **Payments (a record only; no money moves through the app):**
  - amount in ₹, date, method (UPI / bank / cash), reference number, the period it covers (e.g. 1 Jan – 31 Jan), and a note
  - your file shows **"Paid until 31 Jan"**, and a card shows **"Renewal due"** within 5 days of the end date
  - the client app only shows "Your coaching is active until 31 Jan"

## 5. How it's built (same safety rules as step 2)

- **New database tables:** `client_files` (with stage), `stage_events`, `consents`, `intake` (encrypted), `notes` (encrypted), `payments`. The account joins its file when the invite is used.
- **One gatekeeper per file**, like `clientFor` in step 2:
  - **notes, payments, stages:** the coach only
  - **intake and consent:** the client or their coach, and **only after consent**
  - **everyone else:** "not found"
- **Coach views of intake and notes** are written to the audit log.
- **New break-in tests:**
  - a client can't read their notes, payments or stage history
  - another client's file is "not found"
  - there's no intake (not even for you) before consent
  - withdrawn consent stops new data
  - stored intake and notes are not readable without the key
  - another coach can't reach your files
- **Testing:** built and tested **on this computer only**, like step 2. The new encryption key is a secret you'd type in yourself later. Nothing is deployed.

## Decisions for you

1. **Health questions:** our own 7 plain-language questions (**recommended**), or the official PAR-Q+, once its terms for app use are confirmed?
2. **Who fills the intake:** the client in the app before the call, with you reviewing on the call (**recommended**), or you fill it during the call?
3. **How long to keep data after a client ends:** **12 months, then deleted automatically (recommended)**, or another period?
4. **Your notes:** hidden from clients in the app but included if they ask for their data (**recommended**), or visible to them?

## Done means

On this computer:
- you add an enquiry, move it through the stages, send the invite from the file
- the test client gives consent, fills the intake in Hindi or English, and a "yes" health answer flags the file
- you add a note and a payment, and see "Paid until …"
- all new break-in tests pass

Everything is committed on the branch only.

Sources: [PAR-Q+ (UBC journal)](https://hfjc.library.ubc.ca/index.php/HFJC/article/view/270), [PAR-Q+ form](https://vancouver.ca/files/cov/parq-plus.pdf), [DPDP Rules 2025, PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), [DPDP Rules notice (Rule 3)](https://www.dpdpa.com/dpdparules/rule3.html), [Khaitan & Co on DPDP Rules](https://www.khaitanco.com/sites/default/files/2025-11/ERGO%20-%20Digital%20Personal%20%20Data%20Protection%20Rules%20-%2015%20November%202025.pdf).
