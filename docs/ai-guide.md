# Space guide and reviewed listing drafts

The reloadable `/guide` workspace provides two opt-in features. A signed-in member can ask a question about the published catalog or booking rules. Gemini selects up to four source IDs; the server returns its original source cards, never a model-written factual answer. Unknown/repeated IDs, malformed/incomplete responses and a catalog changed during generation are rejected. Selection relevance can still be wrong. This is not a search-quality benchmark or a general chatbot.

Assigned managers and administrators can draft wording for an active published listing they manage. The model returns a short headline/paragraph with source references. Numeric claims, contact/link patterns, markup, invalid output and stale permissions/data are rejected. These checks do not establish semantic truth: every generated claim needs human review. Drafts remain editable in browser memory; copying requires an explicit review checkbox, and editing resets it. Nothing is automatically saved or published. The ordinary listing editor remains the only publishing path.

## Boundaries and privacy

Source material is limited to the first eight active spaces, bounded name/location/description/amenities, two catalog-available meeting rooms per space and five server-owned policy cards. Room capacity/equipment are catalog facts, not live slot availability. Explicit contact fields, manager identities, account data, reservations/notes and payment records are not added. Published descriptions may themselves contain information entered by an operator. A listing draft sends only that listing's bounded facts and chosen tone, not the other spaces or policies.

Each request requires visible, explicit consent before sending the question/facts to Google. Users must not type secrets, payment references or personal/private information into a question. Google's Free tier may use content to improve its products; the consent text links to its terms. The guide/draft workflow stores neither questions, drafts nor model responses. The separately consented feedback workflow stores the member comment, rating and validated sentiment/evidence until the author deletes it; see [feedback privacy](calendar-feedback.md). Quota metadata contains only window keys, used counts and expiry timestamps; user keys use a hash of the internal identifier. Expired quota windows are pruned lazily during a later request after a grace day, not on a guaranteed background schedule. Browser drafts disappear on navigation/reload.

The model has no tools, external web grounding, file upload, conversation history or database-writing action. It cannot book/cancel, change rates, grant roles, confirm availability/payments or publish content. All bookings and full-duration quotes retain their existing authoritative paths. The published reference remains readable when AI is disconnected; it is labeled as reference content, never a fake AI answer.

## Free usage and provider

Only `gemini-3.5-flash-lite` at the hardcoded Google Generative Language HTTPS endpoint is used. December17,2026 official documentation lists its text input/output as Free tier and recommends current models for new projects; access to2.5Flash-Lite is limited to existing users. There is no paid/model fallback, automatic retry, browser key, search/tool call or new paid worker.

Use a dedicated Google AI Studio project with **Cloud billing disabled**, not a trial or another project's key. Free status is an owner confirmation: an API key/model-metadata read cannot independently prove billing status. Keep billing disabled in Google Cloud. App limits are conservative ceilings, not a promise of provider quota:12 shared attempts/day,4/account/day and2/shared minute, reset by EAT windows. They can only be lowered through configuration; network/provider/validation failures still count. A database transaction reserves the shared allowance before the network call; an independent-process race proves only one request reserves the last slot. Provider429/timeouts fail closed with sanitized messages. Guide input is at most600characters, feedback comments1600characters, context26000bytes and output2048tokens. No live load tests are authorized.

## Secure setup after implementation checks

1. In [Google AI Studio](https://aistudio.google.com/api-keys), create a **dedicated Coworking project/key** with Cloud billing disabled. Restrict the key to the Generative Language API. No OAuth/account-administration, wallet, payment or other-project credential is needed.
2. Create a temporary key in [Render API settings](https://dashboard.render.com/u/settings?add-api-key) for **Basliel Amsalu's Workspace** (`tea-csprf8i3esus73albt20`), granting only **Services Read** and **Environment variables/secret files Write**. Clear all other permissions; no deploy, environment-read or database scope is needed.
3. Run from PowerShell:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "C:\Users\Hp\Desktop\AI_Projects\random_forest\coworking-platform\scripts\configure-ai.ps1"
```

Enter keys only in hidden prompts. Type `FREE` only after confirming that Cloud billing is disabled. The helper verifies model metadata without generating content, encrypts the Gemini key in ignored `.coworking-ai.xml`, verifies the exact existing Render Free service/branch/workspace, and directly uploads only `COWORKING_GEMINI_API_KEY` and `COWORKING_AI_FREE_ONLY=true`. It never displays secrets, saves the temporary Render key, enables AI, replaces unrelated settings or starts a deployment. If upload fails after saving, rerunning reuses the encrypted configuration. Updating an existing Gemini key requires an explicit configuration change; don't delete the saved file casually.

4. Revoke the temporary Render key and reply **coworking AI configured**. Do not paste keys or private data. Codex can then merge the enable flag through the existing connector, follow its single deployment, and verify two small synthetic guide/draft requests. Existing database, Brevo, Reverb and Local/Polar settings must be preserved. Never print decrypted credentials to tool output.

## Verification and remaining work

Automated provider fixtures cover authentication/consent, bounded public context, source validation, stale catalog/role changes, unpublished drafts, free budgets, malformed output and error redaction. React tests cover sign-in, disconnected reference, explicit consent, no-source/failure states and reviewed copy. The isolated browser uses a disposable SQLite database and fake provider responses; its successful source/draft journey is not external model verification. The separate completed-visit feedback workflow now supports optional comment-only sentiment analysis with exact supporting quotes. It shares this same fixed provider and Free allowance, and never infers sentiment from booking notes or other private records.

The owner completed the dedicated Free-only setup. Runtime `79cec96` is enabled on the existing Free service as deployment `dep-dchuf22jnfac73c5nko0`. Two actual hosted requests passed: a calendar-cancellation question selected the correct policy and returned original source text; a calm listing draft returned three supporting source cards and required review. The stored listing was unchanged, allowance decreased exactly twice, and the paid subscription/Local/Polar/Brevo/Reverb configuration remained intact. No draft was published, reservation changed, payment made or email sent. The verification session signed out.

These are two illustrative integration examples, not a relevance, accuracy or draft-factuality benchmark. Automated adversarial/error/budget tests remain fixture-based. No additional live generation is needed to repeat the already-verified flow. The fictional demo is not commercially production-ready; Free hosting sleeps and quotas can be exhausted.

References checked December17,2026: [model and Free pricing](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [GenerateContent API](https://aistudio.google.com/api-reference/generate-content/generate-content), [structured output](https://aistudio.google.com/docs/structured-output), [provider terms](https://aistudio.google.com/docs/terms), [Render scoped keys](https://render.com/docs/api-keys).
