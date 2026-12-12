# SHUHART backup and recovery

This repository is public. The D1 export contains account emails and password verifiers, so database backups are encrypted before they are uploaded as GitHub Actions artifacts. Never commit a plain SQL export to this repository.

## What is covered

- **Application code:** Git history on the `main` branch, including Pages Functions, Worker source, migrations, and Wrangler configuration.
- **D1 account database:** a scheduled encrypted export of `shuhart-auth`, retained as a GitHub Actions artifact for 30 days.
- **Cloudflare point-in-time recovery:** D1 Time Travel is enabled automatically by Cloudflare. On the Workers Free plan, its restore window is 7 days.
- **Cloudflare secret values:** these cannot be exported from Wrangler in readable form. Store the original values in a reputable password manager. Record secret names and where they are configured, but never put secret values in Git.

## One-time GitHub setup

Open the repository's **Settings → Secrets and variables → Actions → New repository secret** and add these secrets:

1. `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare Account ID that owns the D1 database.
2. `CLOUDFLARE_API_TOKEN` — a Cloudflare API token scoped to this account with **Account → D1 → Edit/Write** permission. D1 export requires write permission because the export operation temporarily locks the database while it runs.
3. `BACKUP_ENCRYPTION_KEY` — a unique random secret of at least 32 characters. Keep a separate copy in your password manager. If this key is lost, encrypted backup artifacts cannot be decrypted.

Do not paste any of these values into chat, commits, issue comments, or workflow files.

## Schedule and manual run

The workflow `.github/workflows/backup-d1.yml` runs daily at 21:30 UTC (02:30 Tashkent time the following day). You can also start it manually from **GitHub → Actions → SHUHART encrypted D1 backup → Run workflow**.

Each run exports the remote D1 database, gzip-compresses it, encrypts it with AES-256-CBC using PBKDF2, verifies that it decrypts correctly, and uploads only the encrypted file plus a non-sensitive manifest. Artifacts are retained for 30 days.

A failed workflow is not a successful backup. Check the latest run in GitHub Actions and confirm it is green.

## Restore procedure

1. Download the required `shuhart-d1-backup-<run-id>` artifact from GitHub Actions.
2. Keep the encrypted `.sql.gz.enc` file private. Set the original `BACKUP_ENCRYPTION_KEY` in your local terminal as an environment variable (do not put it in a script or command history).
3. Decrypt and decompress the file:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 \
     -in shuhart-auth-YYYY-MM-DD.sql.gz.enc \
     -out shuhart-auth.sql.gz \
     -pass env:BACKUP_ENCRYPTION_KEY
   gzip -dc shuhart-auth.sql.gz > shuhart-auth.sql
   ```

4. Prefer restoring to a newly created recovery D1 database first. Review the SQL file and confirm the target database before executing it:

   ```bash
   cd worker
   pnpm exec wrangler d1 execute <recovery-database-name> --remote --file=../shuhart-auth.sql
   ```

5. Verify the restored `users` and `sessions` tables and row counts before changing production bindings. Do not run a full export over the live production database without a separate, tested recovery plan.

## Secret inventory

The current Worker documentation lists `TMDB_API_KEY` and the optional `SESSION_SECRET`. Record each configured Pages/Worker secret and its destination in a password manager. Cloudflare does not reveal existing secret values after they have been stored, so a backup process cannot recover them automatically.

## Free-plan notes

- D1 Time Travel is available without extra charge and has a 7-day retention window on Workers Free.
- GitHub Free includes 500 MB of Actions artifact storage (shared with GitHub Packages). This workflow retains only 30 days of compressed, encrypted D1 dumps; monitor Actions storage usage.
- Standard GitHub-hosted runners are free for public repositories. Cloudflare D1 export and the daily workflow should still be monitored for product limits and platform changes.
