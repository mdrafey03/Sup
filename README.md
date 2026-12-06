# Rafey Personal Performance Hub

Training, nutrition, supplements, physique, goals, Instagram and a printable weekly report, in one site. There is no login: it opens straight to the dashboard.

## Where data lives

Everything saves first in the browser on the device being used, in IndexedDB, so the site opens instantly and works offline.

**Sync across devices** (Settings) keeps the same data on every phone, laptop and browser. Turning it on makes a 20-character sync code; typing that code on another device links it. There are no accounts: the code is the key.

- Each device derives two things from the code: a token for the sync service, which stores only a hash of it, and an AES-256 key that never leaves the device. Entries and photos are encrypted on the device before upload, so the service, and anyone with access to the Cloudflare account, holds only ciphertext.
- Data syncs as small records (one per member, week and fitness test). Edits made on two devices at the same time are merged field by field, so neither is lost.
- Photos upload once and download on another device when first shown.
- Anyone who has the code can see and change the data. Losing every device and the code means losing the cloud copy too, so **Settings → Download backup** is still worth doing now and then.

Without sync, nothing leaves the device, and the public link shows each visitor only their own copy.

Backups from the old single-file tracker (v14) restore directly: press **Backup Data** in the old file, then **Restore backup** here.

## Run it locally

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests for goals, dates, backups, the v14 import, fitness test PRs and two-device sync |
| `npm run lint` | Lint |
| `npm run build` | Type-check and build to `dist/` |

## Live site

**https://rafeysupermodel.in**

Every push to `main` runs the tests, builds, and publishes there through `.github/workflows/deploy.yml`, usually within two minutes. The code lives at https://github.com/mdrafey03/Sup.

## Domain setup

The domain is registered at GoDaddy and set as the custom domain under **Settings → Pages** in this repository. Its DNS records at GoDaddy:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `mdrafey03.github.io` |

Changing domain again needs no code change: the build uses relative paths and hash routes. Browser storage belongs to a web address, though, so saved data does not follow to a new domain. Download a backup on the old address and restore it on the new one.

## The sync service

`worker/` is a Cloudflare Worker on the Fit Track Cloudflare account: D1 holds the encrypted records and KV the encrypted photos (1 GB free; binding an R2 bucket as `PHOTOS` would switch photos to R2). It accepts at most `MAX_VAULTS` sync codes, so strangers cannot use it as free storage.

```bash
cd worker
npm install
npm run migrate:local && npm run dev   # local service on 127.0.0.1:8787, used by `npm run dev` of the site
npx wrangler deploy                    # publish changes to the Worker
```

### WHOOP

Settings → Devices (for you) and Coach → a client's devices connect a WHOOP band. Sleep, resting heart rate, HRV and recovery then fill in by themselves (every two hours while the app is open, or with Sync now). It needs sync switched on, because the Worker holds the WHOOP access and answers only to this hub's sync login. Tokens are stored encrypted in D1 (`migrations/0002_whoop.sql`).

One-time setup:

1. At https://developer-dashboard.whoop.com create a Team, then an app with scopes `read:recovery`, `read:sleep`, `read:profile` and the Redirect URL `https://fittrack-sync.fittrack-sync.workers.dev/whoop/callback` (exactly).
2. Put the app's Client ID in `worker/wrangler.jsonc` as `WHOOP_CLIENT_ID`.
3. With the Cloudflare token set (see below), in `worker/`: `npx wrangler secret put WHOOP_CLIENT_SECRET` (paste the Client Secret when asked), `npm run migrate:remote`, then `npx wrangler deploy`.

New WHOOP apps allow 10 members (Sandbox tier) until WHOOP reviews them; `MAX_WHOOP_LINKS` matches that.

The site finds the service through `VITE_SYNC_URL`: `.env.development` points at the local one, `.env.production` at the deployed Worker.

## Stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Zustand, Recharts, and a service worker for offline use. Sync runs on Cloudflare Workers, D1 and R2.
