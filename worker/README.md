# Vi-Play Private Streaming Worker (`vplay-api`)

The private Cloudflare Worker backend for Vi-Play, powered by the self-contained `@vyla-entertainment/sdk` and TMDB discovery proxies.

> **Notice**: For educational and entertainment purposes only. Does not store or host any media files.

---

## Features

- **Self-Contained Streaming Backend**: Runs multi-provider video scraping directly within `workerd` (Cloudflare Workers) across 48+ sources without an external VPS or Node.js server.
- **Server-Sent Events (SSE)**: Streams real-time progressive sources and subtitle tracks for `/movie` and `/tv`.
- **Live TMDB Discovery Engine**: Proxies trending, popular, multi-search, and details queries directly to TMDB with Japanese anime filtering.
- **Edge Caching & Performance**: Integrates Cloudflare CDN caching (`cf: { cacheTtl, cacheEverything }`) and standard `Cache-Control` headers for sub-10ms repeat queries.
- **Abuse Protection**: Sliding-window IP rate limits for discovery, streams, and account login attempts. User passwords are PBKDF2-SHA-256 hashes with per-user random salts; 30-day sessions use HttpOnly, Secure, SameSite cookies whose hashes are stored in D1.
- **Private Service Binding**: Deployed with `workers_dev: false` — never exposed publicly on the internet; invoked securely by Cloudflare Pages Functions via `env.VYLA_WORKER`.
- **HLS / MP4 Stream Proxy**: Handles CORS stripping, playlist URI rewriting, and segment piping (`/api?url=...`).

---

## Package Management

The worker uses **pnpm** (specifically pinned to `pnpm@10.11.1` to match Cloudflare's build environment).

```bash
cd worker
pnpm install
```

> **Note**: The `@vyla-entertainment/sdk` is automatically patched on install using pnpm's native `patchedDependencies` feature configured in `worker/pnpm-workspace.yaml` (`patches/@vyla-entertainment__sdk.patch`). This resolves runtime timer restrictions in the Cloudflare Workers `workerd` environment.

---

## SHUHART Accounts (D1)

Username/password registration requires a Cloudflare D1 database. The Worker expects the D1 binding name `AUTH_DB`.

1. Create a D1 database named `shuhart-auth` in Cloudflare.
2. Add the database to `worker/wrangler.jsonc` under `d1_databases` with binding `AUTH_DB`, database name `shuhart-auth`, and the database ID shown by Cloudflare.
3. Apply the initial schema from `worker/migrations/0001_auth.sql` and the email-column migration from `worker/migrations/0002_add_email.sql`:
   ```bash
   cd worker
   npx wrangler d1 migrations apply shuhart-auth --remote
   ```
4. Deploy the Worker:
   ```bash
   cd worker
   pnpm run deploy
   ```

The Pages project already forwards API requests to this private Worker using the `VYLA_WORKER` Service Binding. After the Worker and D1 binding are live, remove the old Cloudflare Access path rules for `/watch/*` and `/pcloud`; SHUHART now authenticates those playback routes using its own account session.

Account routes:
- `GET /api/auth/salt?identifier=...` — returns the password salt (or a random dummy salt) for browser-side password derivation.
- `POST /api/auth/register` — create an email/username/password account and start a session.
- `POST /api/auth/login` — verify a username or email plus browser-derived password key and start a session.
- `GET /api/auth/me` — return the current account.
- `POST /api/auth/logout` — revoke the current session.

Every new account requires a valid email address, a unique username, and a password. Email addresses and usernames are unique case-insensitively. Login accepts either username or email. Passwords are derived in the browser using Web Crypto PBKDF2-SHA-256 with 600,000 iterations; the Worker stores and compares the resulting 256-bit salted verifier without performing this CPU-intensive derivation. Passwords must be 8–128 characters. Usernames are 3–24 characters and may contain letters, numbers, dots, underscores, and hyphens. Email is stored but is not verified by email code in this password-only flow. Sessions expire after 30 days. The catalogue remains public; stream resolution and video delivery require a valid account session.

## Configuration & Secrets

Set your TMDB API Key in secrets (or `.dev.vars` for local dev):

```bash
# In production
npx wrangler secret put TMDB_API_KEY

# Optional session secret (fallback defaults to internal edge salt)
npx wrangler secret put SESSION_SECRET
```

For local testing, place variables in `worker/.dev.vars`:
```ini
TMDB_API_KEY=b7a308c99dc64382f38b48c737424b75
```

---

## Local Development
 
Run the worker locally on port `8787`:
 
```bash
cd worker
pnpm dev
```
 
The worker starts at `http://127.0.0.1:8787`. The Vi-Play Vite frontend automatically connects to this port in development mode.
 
---
 
## Deployment
 
Deploy directly to your Cloudflare account:
 
```bash
cd worker
pnpm run deploy
```

The worker deploys with `workers_dev = false`. Cloudflare Pages connects to it through the Service Binding configured in the root `wrangler.toml`:

```toml
[[services]]
binding = "VYLA_WORKER"
service = "vplay-api"
```
