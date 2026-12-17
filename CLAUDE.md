# forth-hub: notes for Claude

FORTH Hub (hub.forth.agency): a PWA for Jeff and Chris that launches into Presentations, Proposals, Feedback and Invoices, with an activity feed and push notifications planned. README.md explains the setup.

- Cloudflare Pages + Functions, no build step. Static app in `public/`, API in `functions/api/`. Deploys from `main` on push.
- Only Jeff and Chris ever use it. Users come from the `HUB_USERS` secret; first names from `TEAM` in wrangler.toml. Every `/api` route except `/api/login` requires a session (`functions/api/_middleware.js`).
- Secrets (`HUB_USERS`, `SESSION_SECRET`) live only in Cloudflare and local `.dev.vars`. Never commit or paste them.
- FORTH look: Safiro, black and white, green #00cb73. Touch targets at least 44px; inputs at 16px+ so iOS doesn't zoom.
- `public/_headers` sets a strict CSP: no inline styles or scripts, nothing from other origins. Keep it that way.
- After changing anything the phone caches, bump `CACHE` in `public/sw.js`.
- Test locally before pushing: `npm run dev`, then a headless browser at 390×844 through sign-in, home, and sign-out.
- Plan: (2) Proposals events → feed + push, (3) Feedback events, (4) Presentations events (new deck, copy published; no view tracking), (5) notification settings per person (all on by default) and share buttons.
- Commit as `git -c user.name="Jeff Walter" -c user.email="jswaltergit@users.noreply.github.com" commit`.
