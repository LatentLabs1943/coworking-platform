# Free HTTPS email setup

Render Free blocks standard outbound SMTP ports. This app uses Brevo's HTTPS transactional API, which currently provides a Free allowance of 300 sends/day. Stay on Free without adding billing, buying a domain or enabling an upgrade for this demonstration. A sender must be verified and the transactional account approved. See [sender verification](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) and [API keys](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys).

In Windows PowerShell, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File scripts/configure-email.ps1
```

The helper supports Windows PowerShell5.1 and prompts privately for the API key (not the SMTP key) and verified sender email. The saved .coworking-email.xml uses Windows account encryption and is excluded from Git and Docker. Never put a key in chat or command-line arguments.

Set the existing Render service's runtime environment privately: MAIL_MAILER=brevo, BREVO_API_KEY, MAIL_FROM_ADDRESS, MAIL_FROM_NAME and COWORKING_EMAIL_ENABLED=true. Preserve all existing database and application-key settings. Deployment readiness checks do not expose any of these values. Leave COWORKING_EMAIL_ENABLED=false until sender verification and credentials are ready.

Confirmation and cancellation events are written in the reservation transaction, then attempted after it commits. The provider request times out after10seconds. Provider rejection leaves the reservation intact and the outbox event failed. Administrators can inspect the Email delivery panel and explicitly retry after confirming their current password; operators can run php artisan coworking:retry-mail --limit=20. No paid worker or scheduler is required. Retries are bounded, preserve a stable provider idempotency identifier, and can still duplicate an email if the provider accepted an earlier request without acknowledgement. “Accepted by provider” is not proof of inbox delivery. Cancelled bookings supersede unsent confirmations.

When email is disabled, no historical events are queued for later delivery. Reserved .test addresses are excluded. Demo emails identify the spaces as fictional and do not promise workspace access or payment. No external email is sent during automated tests.
