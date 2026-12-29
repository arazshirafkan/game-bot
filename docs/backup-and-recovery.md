# Encrypted offsite backups and recovery

The server always keeps a private local SQLite snapshot for each day and retains the latest seven. An optional S3-compatible destination (including Cloudflare R2) adds an encrypted offsite copy.

## Configure an offsite destination

1. Create a **private** bucket dedicated to this application's backups.
2. Create an access key restricted to writing objects in that bucket. Do not grant public access.
3. Generate a separate 32-byte encryption key:

   ```sh
   openssl rand -hex 32
   ```

4. Set these environment variables in the server's secret manager (not in Git):

   - `BACKUP_S3_ENDPOINT`: HTTPS origin, e.g. `https://<account-id>.r2.cloudflarestorage.com`
   - `BACKUP_S3_BUCKET`: private bucket name
   - `BACKUP_S3_ACCESS_KEY_ID`
   - `BACKUP_S3_SECRET_ACCESS_KEY`
   - `BACKUP_S3_REGION`: `auto` for R2; otherwise the provider's S3 region
   - `BACKUP_S3_PREFIX`: optional object prefix, default `game-bot`
   - `BACKUP_ENCRYPTION_KEY`: the 64-character hexadecimal key from step 3

If any S3 setting is supplied, the endpoint, bucket, access key, secret key, and encryption key are all required. The server rejects a partial or non-HTTPS configuration at startup. Secrets are never logged.

The server uploads `game-YYYY-MM-DD.db.enc` after creating the local daily snapshot. The file is encrypted with AES-256-GCM before it leaves the server and uploaded using AWS Signature Version 4. A private marker is written only after a successful upload. If the upload fails, the website and bot keep running; the next hourly housekeeping pass retries it.

The local directory is mode `0700`, database and marker files are mode `0600`, and the local retention window is seven days. Configure a bucket lifecycle rule (30 days is a sensible starting point) to expire remote objects and control storage use. Keep the encryption key in a separate secret manager or offline recovery store. A bucket credential without the encryption key cannot decrypt a backup, and the encryption key without the object cannot restore one.

## Restore a backup

1. Stop the application and download the required `.db.enc` object to a trusted machine.
2. Set the original `BACKUP_ENCRYPTION_KEY` and decrypt it:

   ```sh
   BACKUP_ENCRYPTION_KEY='<64-hex-key>' node scripts/decrypt-backup.mjs game-2026-12-29.db.enc restored-game.db
   ```

   The command refuses to overwrite an existing output file and writes the restored database with mode `0600`.

3. Verify the database before replacing the live file. With a SQLite CLI installed:

   ```sh
   sqlite3 restored-game.db 'PRAGMA integrity_check;'
   ```

   The expected result is `ok`.

4. Preserve a copy of the current database, then place the verified file at `DATA_DIR/game.db`, set its owner and permissions to the service account and `0600`, and restart the service.
5. Check `/healthz`, sign in with a test account, and verify that expected users and game records are present before reopening access.

Do not store the bucket credentials and encryption key together in the same repository or backup bucket. Test the recovery procedure on a non-production copy before relying on it.
