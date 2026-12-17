# FORTH Hub

FORTH's home on our iPhones for **Presentations**, **Proposals**, **Feedback** and **Invoices**, at **hub.forth.agency**. It's a web app you add to the Home Screen (a PWA), for Jeff and Chris only, never clients.

- **Now:** sign-in, and one tap into each tool.
- **Next:** an activity feed and push notifications ("proposal signed", "new comments on QuietID staging"), sent by each tool to the Hub; per-person notification settings; share buttons for client links.

Runs on Cloudflare Pages + Functions, like the other FORTH tools. No build step.

| Path | What it is |
| --- | --- |
| `public/index.html`, `app.js`, `app.css` | The app: sign-in and home screen |
| `public/manifest.webmanifest`, `public/icons/` | Home Screen name ("FORTH") and icon |
| `public/sw.js` | Service worker: keeps the app on the phone, later receives push notifications |
| `public/_headers` | Security headers |
| `functions/api/` | API: `login`, `logout`, `me` |
| `functions/_lib/auth.js` | Sign-in: users from the `HUB_USERS` secret, signed session cookies (180 days) |

## One-time setup

You need the Cloudflare account that runs the other FORTH tools.

### 1. Create the Pages project

Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → `jswaltergit/forth-hub`.
- Production branch: `main`
- Framework preset: **None**
- Build command: *(leave empty)*
- Build output directory: `public`

After this, every push to `main` goes live.

### 2. Add the secrets

Pages project → **Settings** → **Variables and Secrets** → Production → add each as a **Secret**:

- `HUB_USERS`: `jeff@forth.agency:a-long-password,chris@forth.agency:another-long-password`
- `SESSION_SECRET`: any long random string (on a Mac: `openssl rand -hex 32` in Terminal)

Then **Deployments** → latest → **Retry deployment** so they take effect.

### 3. Point hub.forth.agency at it

1. Pages project → **Custom domains** → **Set up a custom domain** → `hub.forth.agency`. Choose to add the DNS record yourself.
2. Namecheap → **Domain List** → forth.agency → **Manage** → **Advanced DNS** → **Add New Record**:
   - Type: `CNAME Record`
   - Host: `hub`
   - Value: `forth-hub-aet.pages.dev` (the project's own address; `forth-hub.pages.dev` belongs to someone else)
   - TTL: Automatic
3. Back in Cloudflare the domain turns **Active**, usually within a few minutes.

### 4. Put it on your iPhone

Open **hub.forth.agency** in **Safari**, sign in, tap **Share** → **Add to Home Screen** → **Add**. Open it from the Home Screen icon from then on (push notifications only work that way).

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev            # http://localhost:8790  (sign in as jeff@forth.agency / dev-password)
```
