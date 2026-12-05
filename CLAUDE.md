# Fit Track: working rules

## Publish every change straight away

The owner wants every change they ask for to go live without being asked again. When a requested change to the site is finished:

1. Run `npm test` and `npm run build`. If either fails, fix it. If it can't be fixed, stop and report; never push a failing change.
2. `git add -A`, commit with a short message that describes the change, and `git push` to `main`.
3. Watch the deploy (`gh run watch <id> -R mdrafey03/Sup --exit-status`). Report it as live only once the run is green, and give the link https://rafeysupermodel.in.

Push once per finished request, not after every file edit. Never force-push, and never commit secrets (`worker/.env`, tokens).

Changes inside `worker/` (the sync service) do not go live through a push. They need `npx wrangler deploy` with a Cloudflare token (see "The sync service" in `README.md`), so ask the owner before deploying the worker.

## Facts

- Repo: https://github.com/mdrafey03/Sup, branch `main`. Every push to `main` triggers `.github/workflows/deploy.yml` (tests, build, deploy to GitHub Pages).
- Live site: https://rafeysupermodel.in (custom domain on the Sup Pages site).
- Node 24 is installed in `%LOCALAPPDATA%\Programs\nodejs`. GitHub CLI is signed in as mdrafey03.
