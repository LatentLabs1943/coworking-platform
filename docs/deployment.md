# Free deployment

Use a Render **Free** Docker web service and a dedicated Neon **Free** PostgreSQL project. Keep both accounts card-free; do not select trials, paid plans or upgrades. Render’s free instance and build quotas are shared with other services; sleeping/cold starts and quota suspensions are expected. Neon’s Free quota also applies.

1. Create a dedicated empty Neon project in Frankfurt. The connection role needs access only to this project/database, including schema migrations. Use its direct PostgreSQL connection with SSL; do not share the URL in chat, commit it, or paste it into a terminal command.
Before deployment on Windows, run `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File scripts/configure-hosting.ps1` from the checkout. The helper supports the built-in Windows PowerShell 5.1; PowerShell 7 is not required. The command permits local scripts only for that process; it does not change the saved execution policy. Use the direct connection URL and your chosen first administrator credentials. The helper stores `.coworking-hosting.xml` with Windows account encryption; it is ignored by both Git and Docker. It never prints credentials. Tell Codex **hosting configured** when done. Credentials are used for this dedicated Render service and database provisioning only. Keep a copy of the generated APP_KEY in your own secret manager after deployment; the encrypted file can be removed after the hosted environment is verified.

2. Publish the reviewed implementation branch, then create a Render Free Docker service from it in Frankfurt. Supply secrets through Render’s Environment page. Do not publish a broken placeholder or claim deployment before the health check succeeds.
3. Configure these environment variables:

| Variable | Value |
| --- | --- |
| APP_ENV | production |
| APP_DEBUG | false |
| DEMO_CATALOG | true for the labeled portfolio demonstration |
| APP_URL | The service’s HTTPS URL |
| APP_KEY | A persistent generated Laravel encryption key (keep private) |
| SANCTUM_STATEFUL_DOMAINS | The service hostname, without protocol |
| SESSION_SECURE_COOKIE | true |
| SESSION_COOKIE | coworking_session |
| DB_CONNECTION | pgsql |
| DB_URL | Dedicated Neon PostgreSQL URL with sslmode=require |
| LOG_CHANNEL | stderr |
| SESSION_DRIVER | database |
| CACHE_STORE | database |
| MAIL_MAILER | brevo after verified HTTPS setup; leave log while disabled |

The image intentionally fails startup without APP_KEY, APP_URL or DB_URL. Startup runs additive migrations, caches configuration/views and execs Supervisor. Nginx serves public port80 and proxies HTTP to Apache on loopback8081 and WebSockets to Reverb on loopback8080. See [self-hosted real-time setup](realtime.md). Free Render does not offer the paid pre-deploy hook; migrations must therefore remain backward compatible. Liveness path: `/up`. Database readiness: `/ready`; configure Render HTTP Health Check Path to `/ready` after release. A blank service health path uses TCP and will not test database access. Do not seed demo accounts in production. Provision the first real administrator through a secure operator terminal using the Artisan command, then add spaces and assign managers from the UI.

For a deployment without a remote shell, use a one-time **local operator** invocation of the same Artisan command with a dedicated, temporary untracked environment file pointing to the deployment database. Do not pass credentials as arguments; remove that local file when provisioning is complete. Keep APP_KEY consistent with the service. Do not expose an administrator bootstrap endpoint.

4. Verify `/up`, catalog responses, secure session cookies and login. Create a synthetic reservation through a dedicated test member, verify its persistence after a restart, then cancel it. Confirm unauthorized management requests are rejected. Follow [HTTPS email setup](email.md) before relying on recovery; standard SMTP ports are blocked on Render Free.

Current provider references: [Render Free](https://render.com/docs/free), [Neon Free](https://neon.com/pricing). Render local files are ephemeral and its Free Postgres expires after 30 days; the external database avoids that expiry. This is a free demonstration deployment, subject to provider quotas and cold starts.

Operational findings, read-only checks and recovery boundaries: [operational review](operational-review.md).
