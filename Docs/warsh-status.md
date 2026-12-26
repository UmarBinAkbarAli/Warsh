# Warsh Current Status

**Status:** Active current-state source of truth
**Last verified:** 2026-10-22 for the 1.0.15 Play review and the Android reading-settings sheet fix (code only, Android unconfirmed); 2026-10-08 for the Warsh Studio curriculum editor; 2026-10-04 for Core 500 and the web loading logo; other entries retain their dated verification
**Repository:** `D:\Code\Warsh`
**Current phase:** Post-launch hardening

## Reminders never reached Android 13+ learners — fixed in code (2026-11-22, unreleased)

Found while checking Mixpanel: `notification_permission_result` had 0 events in 30 days. On Android 13+, expo-notifications reports a never-asked permission as `denied` (notifications stay off until `POST_NOTIFICATIONS` is granted), and `requestNotificationPermission` returned early on `denied`, so the system prompt was never shown and no reminder was ever scheduled for those learners. Evidence: a learner who signed up 2026-11-20 on Android 16 / 1.0.21 sent sign-up, session, commitment and lesson events but no permission event. Earlier device checks ran on the Tecno (Android 11, no runtime prompt), which is why it went unseen. The Settings reminder switches failed the same way.

A second defect stopped reminders for active learners: meeting the daily goal cancelled the repeating 20:00 reminder outright, and it came back only when the app was opened again.

Fix (app code, ships with the next release; not yet on a device):
- The prompt is asked when `canAskAgain` is true, not only when the status is `undetermined`.
- It is shown once, automatically, right after the first finished lesson, not on app entry. Learners who already finished a lesson are asked on their next app open. The Settings switches can still ask after a "no".
- The daily reminder is a week of one-off 20:00 alarms that skip today once the daily goal is met. Each app open and finished lesson renews them; the old repeating alarm is cancelled on upgrade.

Verify on a physical Android 13+ phone (the emulator skips notifications; the Tecno is Android 11): a fresh install is prompted after the first lesson, `notification_permission_result` reaches Mixpanel, and `dumpsys alarm` shows tomorrow's 20:00 reminder. Open follow-up: the streak-risk reminder still uses a repeating alarm under a date-tagged id.

## Mixpanel integration — complete (2026-11-03)

Complete as of 2026-11-03: Android 1.0.21 (45), website, web app and backend events are live and verified, with same-account identity merged across surfaces. Known limitations, not open work: a visitor who goes from the website straight to Play without signing in on web stays unlinked. The real in-app update prompt is checked with the next release. Android welcome slides need a signed-out phone. The entries below are the dated history.

- 2026-11-03: **1.0.21 (45) is approved and live** (Play Console: "App update published", 2026-11-02). On the Tecno KF8 with the Play-installed 45 (`installerPackageName=com.android.vending`), the owner account passed three checks. Google sign-out and sign-in returned to the same progress (Ch 72 L3) after only the account chooser. A cold start showed no false in-app update prompt and no update or billing errors in logcat; no newer build exists, so the real update flow is unexercised. A monthly license-tester subscription ("Test card, always approves", 5-minute test cycle) completed and showed ACTIVE under Manage subscription. That test subscription renews on the test schedule and then lapses by itself.
  Same day, same phone: the You tab and Noor redesign render correctly. Settings has no App language row. Lessons of every template open and advance cleanly: STANDARD, REVIEW (ch05 review), VERB_PATTERN (ch34-l02 conjugation table), SPOKEN_PHRASES (ch07-l05 Conversation Lab). So do the Ch 4 chapter test and Core 500 set and word views. Logcat had no FATAL or ReactNativeJS errors. In Mixpanel the 45 events carry `app_version` 1.0.21, `schema_version`, `session_id` and `ui_language`; `paywall_viewed` carries `source` (`manage_see_plans`). `chapter_test_started`, lesson, answer and audio events arrived live. Welcome slides on Android were not checked because they need a signed-out phone.
  Same-account identity is verified in Mixpanel. The owner's single user profile (distinct ID = Warsh account ID) has merged Android and web device IDs. Its events split by `surface` over the last 3 months: android 316, backend 14, web_app 9, website 2. Website, web app, Android and server-confirmed purchase events therefore resolve to one person. This closes the cross-device identity check. It does not change the limitation that a visitor who goes from the website straight to Play without signing in on web stays unlinked.

- 2026-11-02: **1.0.21 (45) submitted to Production for review** at a 100% rollout (bundle re-verified with `verify:release-api-url` and `verify:play-signing`; Play reported no device-support loss). The first upload attempt failed with Play's generic "Couldn't upload" and succeeded on retry. Play's pre-review checks passed; it is in Google review. Same day: Lexicon descriptions for all 83 events and a 2026-10-31 rollout annotation were added in `warsh - production`. The only remaining Mixpanel item is the Play-installed billing / in-app update / Google sign-in check on 45 once it is live.

- 2026-11-02: the scheduled analytics outbox delivery is verified. The four rows queued 2026-10-31 06:31–07:01 UTC (subscription grant, cancellation, expiry, Noor refund) were marked delivered at 2026-10-31 23:57:15 UTC; only `/api/cron/analytics-outbox` delivers rows, and a row is marked only after Mixpanel `/track` accepts the batch. Vercel fires this cron at about 23:57 UTC (04:57 PKT), not at the `15 4 * * *` in `vercel.json`; delivery still happens daily, inside the four-day window.

- 2026-10-31 (evening): `8946ed8` and the paywall `source` fix `b01ef78` are deployed (backend and web app by push, warsh-site by CLI); live warsh.app and app.warsh.app bundles contain `schema_version`. Mixpanel board **Warsh Journey** has five saved reports (free-plan cap): website-to-first-lesson, lesson drop-off, paywall-to-confirmed-purchase by `source`, retention after first lesson, feature adoption/tracking health. Version **1.0.21 (45)** AAB and APK were built from `e6249de`; backend gate (fixtures, Urdu audit, build, `content:check`), `verify:release-api-url` (AAB and APK) and `verify:play-signing` passed. An emulator pass of the APK against production found no crash or JS error: launch/resume, login/relaunch/logout, STANDARD lesson cards and audio, vocabulary search/detail/save/unsave, SRS, Noor, Quran page, paywall plan loading and the `warsh://` deep link passed. Not covered: SPOKEN_PHRASES/REVIEW/VERB_PATTERN players and chapter test, Core 500, billing, Play update, Google sign-in and Sentry test event. Not uploaded to Play.

- 2026-11-05: Studio's Show preview now runs the real lesson player inside a phone frame (design approved on the Claude Design canvas, board 3). `warsh-app/app/studio-preview.tsx` takes the lesson over postMessage from `warsh-backend/app/dashboard/PhonePreview.tsx`, so unsaved edits show live; it records no progress, XP or analytics. Chapter tests have no phone preview. Tested locally in Chrome; two word clips returned 503 to the browser during the test but load directly, cause unconfirmed.
- Later on 2026-10-31 (local, committed, not yet deployed or released): every app, website and backend event now carries `schema_version`, app/site version, a random 30-minute `session_id` and `ui_language`, and the app adds notification-permission, share, help, lesson-load-failure, streak-freeze and Core 500 set events. Dead preview/onboarding helpers were removed. App tsc/lint, the site build and backend tests (232 pass, 2 skipped) passed. The four purchase outbox rows queued 2026-10-31 06:31–07:01 UTC arrived after that day's 04:15 UTC cron, so the scheduled delivery is first testable on 2026-11-01. `Docs/proposals/mixpanel-complete-journey.md` now records the owner decisions and the remaining items.

- On 2026-10-31, a later Git-linked `warsh-web` production deployment had no Mixpanel token and compiled analytics initialization out. The production Vercel environment was configured with the existing token, `scripts/build-web.mjs` was changed to fail production builds if the token is missing from the environment or export, and the web app was redeployed. The missing-token guard rejected a test build, a production export passed, and the live bundle contained the expected token. In the fresh web test, the Mixpanel endpoint returned HTTP 200 to batches containing eligible-user session, screen and vocabulary topic events, and the topic event appeared in Mixpanel. A disposable adult on the version 44 emulator produced lesson start/steps/answers/completion, vocabulary topic/view/save, review start/rating/completion/exit, Quran Surah/page/bookmark, and Noor submit/sent/response events in Mixpanel; the account was deleted. On the Play-installed phone, topic, word, audio request/start/completion, review start and review exit events were observed. Chrome's Do Not Track was restored after the web test.

- On 2026-10-31, the Play-installed app restored a canceled test subscription, and `restore_started` and `subscription_restored` later appeared in Mixpanel for the adult account. A test Noor pack was refunded in Play Console with entitlement removal; the backend reduced the account balance to zero and queued `noor_credit_refunded`. A separate synthetic minor completed a Play test Noor purchase and received 20 credits; its backend analytics outbox had no rows and Mixpanel showed no matching events during the check. The synthetic account was deleted. Scheduled delivery of the newly queued cancellation and refund events remains unverified.

- On 2026-10-31, the purchase-tracking backend was already live from `ccfb11c`; the two missing outbox migrations were applied to production and Prisma reported the schema current. A Play license-tester subscription, two renewals, and a 20-message Noor purchase generated server-confirmed events in Mixpanel for the adult account. The outbox was manually delivered for the test; its scheduled cron has not yet been independently verified. A synthetic minor account exercised web and Play-installed Android navigation without matching Mixpanel events, and the account was deleted; isolated outbox and web identity/suppression tests also passed. Refund, cancellation, restore, and live minor purchase suppression remain unverified.

- Live verification on 2026-10-31 supersedes the earlier deployment and device notes below: website tracking and the web app tracking from `f17305b` are deployed. The site CSP fix in `841b7e1` allows Mixpanel ingestion while respecting Do Not Track. With an eligible adult account, Mixpanel recorded website events, an identify event linking the website device to the same Warsh account used by web and Android, and web/Android screen events under that account. A fresh Play-installed version 44 from a tagged website link produced `install_referrer_resolved` with the test `utm_source`.

- Local, undeployed work adds website page/link events with sanitized campaign tags, eligible-adult Android/web app events, a Play Install Referrer bridge, and a transactional purchase analytics outbox. The owner approved tracking website visitors whose age is unknown; app analytics remain suppressed for minors and unknown-age accounts.
- Play referrer currently carries campaign values only. It does not connect an anonymous website visitor to an Android account. On 2026-10-30, the signed-in Mixpanel project settings confirmed `warsh - production` uses US residency and Original ID Merge. The reconnected Mixpanel connector can read the project and its event catalog; live delivery and person-level stitching need verification.
- Production requires both outbox migrations, `MIXPANEL_TOKEN` on the backend and `NEXT_PUBLIC_MIXPANEL_TOKEN` at website build time, matching the intended production project. The app web deployment script requires its public token in `.env.release` or the environment. The outbox cron runs daily; rows older than four days are reported as `expired` for manual import rather than silently sent with a changed timestamp. Monitor this count and the cron response; Mixpanel `/track` does not accept events older than five days.
- Locally verified: site and backend builds, app TypeScript/lint, Android debug Kotlin compilation, website Play-link campaign handoff, backend tests and a local PostgreSQL outbox test for suppression, deduplication, rollback and retry. Web-account identity merging, Android Play-installed referrer and purchase lifecycle tests are outstanding. Website and backend tracking changes have not been deployed.
- Additional local events cover lesson selection/exit and hints, session/foreground, vocabulary topics/words/search, Quran page/Surah/bookmark/translation, notification opens, logout requests and purchase restoration. The web analytics policy test uses a fake SDK to exercise account identity, adult-to-adult switches, queued events and minor/unknown-age event and profile suppression. A real browser-level identity test was blocked when automatic command review rejected the isolated Expo server startup. Anonymous auth events are intentionally not sent because app age eligibility is unknown until sign-in.
- The latest local instrumentation also covers chapter-test attempts/results, audio requests/start/completion/failure, SRS early exits and failed reviews, tab selections and Noor quota/save actions. These additions remain unverified against live Mixpanel.
- Last-touch website campaign values are now replaced as a set, preventing fields from an earlier campaign being carried into a later Play Store referral. On 2026-10-30 the site build, app lint and TypeScript checks, and backend test suite passed; the database-backed outbox test was skipped without its isolated test database. No Android device was connected for this check.
- The isolated PostgreSQL outbox test was subsequently rerun and passed. Website-to-Android person-level handoff remains unimplemented: a Play referrer can be copied or shared, while Mixpanel Original ID Merge can permanently join identities. Do not treat a referrer alone as proof of identity. A Play-installed tester device is still needed for the end-to-end test.
- The owner selected the same-account path: a visitor signs in on the web app and then on Android with the same eligible adult Warsh account. Both SDKs identify with the account ID; an already-identified browser cookie for a different account is reset before identification. This still requires a real cross-device Mixpanel verification and does not link a visitor who goes directly from the website to Play without signing in on web. Production backend and website Mixpanel token variables were configured to match the production project; code and database migrations are not yet deployed.
- Version 1.0.20 (44) AAB and matching APK were built with production configuration; the AAB passed the release API/token and Play-signing checks, and the APK launched and loaded vocabulary content on the emulator. On 2026-10-31 the owner explicitly requested upload for Play testing and version 44 was published to the internal testing track, where Play shows it available to internal testers. The complete Android regression matrix, a Play-installed purchase and referrer test, and the live same-account identity journey remain outstanding. Website and backend tracking changes have not been deployed.
- Mixpanel live events showed session, screen, tab and install-referrer events around the emulator check; their source and app version were not verified from event properties. The connected TECNO KF8 is running Play-installed version 43; the version 44 emulator also opened a vocabulary detail screen. This is not a Play-installed version 44 test or evidence of website-to-app identity stitching.
- Additional version 44 emulator checks opened a lesson, advanced to a learning card, activated its audio control, exited the lesson, rendered a Quran page, and received a Noor response. The 16 KB alignment check passed for all 64-bit AAB libraries. Auth/account-linking, all lesson types, notifications, billing, Play update and non-production Sentry checks remain unverified; the full pre-upload matrix is not complete.

## How to use this file

Read this file to answer: what works now, what is being worked on next, and what
remains blocked or unverified.

Product decisions live in `Docs/warsh-product-spec.md`. Architecture and operations
live in `Docs/warsh-technical-spec.md`. Commands, invariants, and the release gate
live in `AGENTS.md`. When a statement here conflicts with the running code, verify
the code and correct this file in the same change.

Implementation history is in Git, not here. `Docs/archive/` is historical and
`Docs/proposals/` is designed-but-unapproved work; neither is a current requirement.

## Protected live website files

Live website/Google Play assets. Do not rename, move, delete, or change their URL
routing unless the owner explicitly requests it:

- `landing/index.html` — protected legacy landing-page source
- `Docs/privacy-policy.html` — protected legacy privacy policy previously used by Play

The canonical public implementation now lives in `warsh-site/`. The protected legacy
files remain release evidence.

## Current product reality

- Warsh is a Quranic Arabic learning product for Android and web. Android through
  Google Play is the primary launch platform.
- The Android app is live in full **Production** on Google Play as of 2026-08-26
  (confirmed live in Play Console via browser automation on 2026-08-27). It is
  publicly discoverable and installable by anyone.
- **Version 1.0.10 (versionCode 34) is live in Production (published by Google
  on 2026-09-15, same day as submission).** Confirmed in the Play Console via
  browser automation: "Latest release: 34 (1.0.10)", Active, 177 countries, 24
  installs within the first hour. Sentry `warsh-mobile` shows release
  `com.warsh.app@1.0.10+34` receiving events from a Play-delivered install
  (`Split APKs: true`; the device is Google's pre-launch crawler, a virtual
  OnePlus8Pro on Android 11 that backed out of the Google sign-in sheet — the one
  issue, `google_sign_in_incomplete:cancelled`, is that cancellation captured as a
  handled error, so a user dismissing the Google sheet now files a High-priority
  Sentry issue; downgrade it to a breadcrumb or drop it). Mixpanel
  `warsh - production` shows `login_completed` → `lesson_started` from the
  owner's Tecno KF8 on 1.0.10 (34), `environment: production`, so analytics reach
  Mixpanel from a real production device for the first time. Play's release
  dashboard still lists the edge-to-edge recommendation on 34 with the same five
  library APIs — expected, it cannot clear at app level (P0 #6 below) — and adds
  a new "DEX code optimization is below our threshold (Obfuscation 1%), fix by
  Feb 2027" issue: `minifyEnabled` is off in the release build
  (`android.enableProguardInReleaseBuilds` unset), so R8 never runs; enabling it
  needs a keep-rules pass and a Sentry source-map upload before it ships.
  Verified on the Tecno 2026-09-15: the delete-account dialog copy and the
  inset fixes (status-icon contrast, tab-bar clearance, sheet scrims). The named
  "Reminders" channel is **not** in this build (committed after the bundle was
  cut) and ships with 1.0.11. Still to check on the Tecno: the Speak mic
  re-prompt after Android revokes `RECORD_AUDIO`.
- **Version 1.0.12 (versionCode 36) released to Production on 2026-09-17,
  full rollout, all countries (owner treats the Play review as done).** A
  JS-only release carrying the two app fixes queued since 1.0.11: streak /
  freeze AsyncStorage keys scoped per account (`971b720`) and the Noor
  burst-limit "too quickly" error copy (`068508b`). Gate: fixtures, Urdu
  audit, `content:check`, backend build, app lint + tsc,
  `verify:release-api-url` (AAB and APK: `https://api.warsh.app`, Sentry DSN
  and Mixpanel token present, R8 mapping + Sentry ProGuard UUID `ac0d0ac6-…`,
  identical to 1.0.11 because no native code changed) and
  `verify:play-signing` all passed. Smoke-tested the matching APK on the
  API 34 AVD against production with a throwaway account (deleted after):
  login, Learn tab without the spurious streak modal, lesson intro with
  ayah audio, Vocabulary with the word-of-day illustration rendering, Noor.
  Play's device diff: 12,454 → 12,454, no device changes. Release notes
  (en-US): streak reminders stay with your own account on a shared phone;
  clearer message when Noor is asked too many questions at once; small
  fixes.
- **Version 1.0.11 (versionCode 35) is live in Production (published by Google
  on 2026-09-16, the day of submission — Play Console: "App update published",
  bundle 35 Active, 18.4 MB new-install size, 5.26 MB update size).** Submitted
  2026-09-16 14:53 UTC, full rollout, all 177 countries; no device-support
  change: 12,454 phones, 6,657 tablets, 0 dropped. The owner's Tecno KF8
  received it from Play the same evening (`installerPackageName=
  com.android.vending`, `versionCode=35`, updated 21:42 PKT). It is the first
  release built with R8 (Play's "DEX code optimization" requirement) and the
  first with Android Restore Credentials (Zero-Tap Sign-In); it also carries
  the named `Reminders` notification channel and stops filing a dismissed
  Google account sheet as a Sentry issue. The backend for it
  (`/api/auth/restore/*`, the `RestoreCredential` migration) is already live in
  production and `app.warsh.app` is redeployed. Artifacts:
  `warsh-app/android/app/build/outputs/bundle/release/app-release.aab` (43.7 MB)
  and the matching APK; `verify:release-api-url` (now also asserting the R8
  mapping and the Sentry ProGuard UUID `ac0d0ac6-…`), `verify:play-signing`,
  the 16 KB check, backend build/validators and `content:check` all pass.
  Play's App bundle explorer for 35: App optimization **Medium**, Obfuscation
  **75 %** (was 1 % on 34), total uncompressed DEX **10.6 MB** (was 34.7 MB), R8
  "Full Mode" with resource shrinking, "ReTrace mapping file" attached.
  Optimization and Shrinking percentages still read "–" an hour after upload;
  the bundle does embed `BUNDLE-METADATA/com.android.tools/r8.json` (AGP
  8.11.0) whose own stats are 58.4 % obfuscated / 58.0 % optimized / 58.2 %
  shrunk, all above the 25 % floor, and Play's panel suggests "Upgrade to AGP
  version 9.0" and "Repackage Classes" as the next steps. The dashes persisted
  after review; accepted as-is on 2026-09-17 (see Open items #1).
- Submitted to Production on 2026-09-15 at a 100% rollout (`4f9eaf2`). It carries every
  app change since 1.0.9: the Sentry DSN and Mixpanel token baked into the release
  bundle (`verify:release-api-url` confirmed both in the AAB and the APK), the mic
  permission re-prompt for Speak, audio-recognition clips, per-paragraph direction
  in Noor replies, the working monthly/yearly plan switch, and the honest "payment
  declined" message. Release gate passed in full; the APK was smoke-tested on the
  emulator against production. Play reported zero devices lost and only the
  expected missing-deobfuscation-file warning.
- **Version 1.0.9 (versionCode 33) was live in Production** — submitted 2026-09-12
  at a 100% rollout and published by Google the same day (submission #20,
  confirmed in the Console on 2026-09-14: "Latest release: 33 (1.0.9)", 177
  countries). It replaced versionCode 32 (1.0.8, live 2026-09-10). 1.0.9 carries
  every app change since 1.0.8: the neutral age check, the 70% lesson pass mark, the merged
  daily/streak goal, subscription health banners, Android 15 edge-to-edge insets,
  fold/split-screen survival, and the dropped overlay/storage permissions. Play
  reported zero devices lost and 34 → 32 permissions (`SYSTEM_ALERT_WINDOW` and
  the external-storage pair gone; `com.android.vending.CHECK_LICENSE` is injected
  by Play's own integrity protection, not by the app). Its only warning is the
  missing R8 deobfuscation file, expected while Sentry upload is disabled during
  the release build. The APK was smoke-tested on the emulator against the
  production API before upload.
- The Expo application supports `android` and `web`. Four tabs: Learn, Vocabulary,
  Noor, You.
- The backend is a Next.js API connected through Prisma to PostgreSQL (Neon).
- Production Android builds call `https://api.warsh.app` directly.
- The production web bundle calls same-origin `https://app.warsh.app/api/*`, which
  the `warsh-web` Vercel deployment rewrites to `https://api.warsh.app/api/*` before
  its SPA fallback. This prevents the API hostname's Security Checkpoint from
  breaking browser CORS preflights.
- The public website and legal/help routes deploy through the dedicated Vercel
  `warsh-site` project at `https://warsh.app` and `https://www.warsh.app`.

## Production ownership transfer

- The target production owner and recovery account is `trywarshapp@gmail.com`.
- Production ownership must move from personal accounts to that dedicated account
  across Google Cloud/Google Play, Vercel, Neon, Cloudflare/R2, Resend, Sentry,
  Mixpanel, Expo/EAS, OpenAI, domains/DNS, and every other service that can deploy,
  publish, bill, access production data, or recover access.
- Personal accounts must not remain the sole owner or sole recovery path. They may
  remain named collaborators only where required and approved.
- **Transfer complete (owner confirmed 2026-10-24).** Each service's owner/admin,
  billing, deployment, OAuth/Play signing, domain/DNS, webhook, environment, and
  recovery access was verified; the only personal-account holdouts are the two
  deliberate exceptions below (OpenAI, Namecheap). Never put passwords, tokens, or
  private keys in repository documentation.
- **OpenAI is a deliberate exception (2026-09-10).** There is only one OpenAI
  account for Warsh and the owner confirmed it is the account to use, including in
  production. Its key reports `openai-organization: personal-kpx1ub`. This is not a
  pending transfer item; revisit only if a Warsh-owned OpenAI org is ever created.
- **Google side is consolidated (2026-08-31).** Every Warsh resource now lives in
  Cloud project `warsh-production` (`695435119958`), where both accounts are Owner.
  RTDN was migrated out of the personal `umar-tools-27994` project and nothing
  belonging to Warsh remains there. Direction was forced, not chosen: the Google
  Sign-In OAuth client is owned by `warsh-production`, and an OAuth client cannot
  move between projects without a new client ID that every installed APK would fail
  against.
- **Non-Google services verified in each console (2026-09-14):**
  - Vercel — team `warshapp-projects`, Hobby: `trywarshapp@gmail.com` is the sole
    member and Owner. `warsh.app` is listed there as "Third Party" (registered
    elsewhere).
  - Neon — org "Warsh" (Free): `trywarshapp` Admin, personal account Editor.
  - Cloudflare — the only R2 bucket is in the Warsh account (`f1a41ae5…`); the
    personal account's bucket was deleted the same day.
  - Sentry — org `umar-bin-akbar-ali` (a display slug only): `trywarshapp` is the
    sole member and Owner; projects `warsh-backend` and `warsh-mobile`. 2FA
    enabled by the owner 2026-09-14.
  - Resend — team `trywarshapp`: sole member, Admin, MFA on; `warsh.app` verified.
  - Mixpanel — org "Warsh" (renamed from the leftover "Camera Lens World" on
    2026-09-14): `trywarshapp` sole Owner; projects `warsh - production`
    (4026851) and `warsh - Dev`, plus an unrelated `CLW-Project`. 2FA enabled by
    the owner 2026-09-14.
  - Expo — org `warshapp`: `trywarshapp` Owner, personal Admin; project "Warsh"
    lives there. 2FA enabled by the owner 2026-09-14. Android signing is local
    (`WARSH_UPLOAD_*`), not in EAS.
  - Domain `warsh.app` — nameservers are `registrar-servers.com`, i.e. Namecheap
    holds registration and DNS. **Owner decision 2026-09-14: it stays in the
    personal Namecheap account, a deliberate exception like OpenAI.** Not a
    pending transfer item; revisit only if a Warsh-owned registrar account is
    ever created.
  - Personal-only by design: OpenAI (see above) and Namecheap.
  **The ownership-transfer verification is complete**, and its follow-ups (2FA
  at Sentry, Mixpanel and Expo; Mixpanel org renamed) are done.
- **Found during the sweep: the Play build reports nothing to Sentry or Mixpanel.**
  `warsh - production` in Mixpanel has 0 events lifetime, and `warsh-mobile` in
  Sentry last heard from release 1.0.7 (29) on 2026-08-22. Inspecting the built
  artifacts proved it: neither the Sep 12 AAB (1.0.9) nor the Sep 14 APK contains
  a Sentry DSN or the Mixpanel token. `eas.json`, `start-warsh.ps1` and the
  release recipe export API URL, environment and the Google client ID — never
  `EXPO_PUBLIC_SENTRY_DSN` or `EXPO_PUBLIC_MIXPANEL_TOKEN` — and `warsh-app/.env`
  holds both blank (an interrupted Jul 24 build left the only copy in
  `.env.warsh-release-backup-38232`). So the app's crash reporting and analytics
  have been silently off in production; the backend's Sentry is unaffected.
  Fixed for the next build: the two client keys now live in the gitignored
  `warsh-app/.env.release`, `start-warsh.ps1` exports them (and refuses to build
  without the file), the release recipe (`Docs/warsh-release-runbook.md`) does the same, and
  `verify:release-api-url` fails any bundle that does not contain the exact
  values — it fails on the 1.0.9 AAB, as it should. Shipped in 1.0.10 (34) and
  confirmed live on 2026-09-15: Sentry has the release's first events from a
  Play install and Mixpanel has the owner's Tecno KF8 session on 1.0.10.

## Implemented in code

### Core product

- Account registration, login, logout, token refresh, password reset, password
  change, and persisted sessions
- Google sign-in for Android and web, including backend ID-token verification,
  new-account creation, secure password-confirmed linking for matching Warsh
  emails, and English/Urdu entry UI
- Preview/onboarding flow with English and Urdu support
- Chapter listing, lesson listing, backend-enforced locking, placement skipping,
  and progress tracking
- Lesson playback and completion with XP, streak, daily-goal, chapter-bonus, and
  achievement updates
- Chapter final-test flow with prerequisite locking, backend-authoritative grading,
  retry/pass results, and next-chapter unlocking; Chapter 1 is the implemented pilot
- Four lesson templates: `STANDARD`, `SPOKEN_PHRASES`, `REVIEW`, `VERB_PATTERN`
- Renderers for all 15 current exercise types
- Vocabulary browsing, search, word detail, favorites/hidden state, Word of the Day,
  and SM-2-style SRS review
- Tadabbur content and progression screens. The 11 Surahs were restored to
  production on 2026-09-10 with `content:restore-tadabbur`: `TadabburSurah` held
  zero rows, so `/api/tadabbur` returned an empty list with a null `focusSurahId`
  and the Learn tab's Tadabbur card silently stopped rendering. Same cause as the
  vocabulary loss below — `prisma/seed.cjs` deletes `tadabburSurah` early and
  re-seeds at the very end, and `content:restore-curriculum` does not cover it.
  All 68 declared word links now resolve. Seven had been dead since before the
  wipe because the seed spelled the key differently from the column it is looked
  up against — `الرحمن`/`الرحيم` carried the definite article where the rows are
  `رحمن`/`رحيم`, and `اله`/`اذا` dropped the hamza of `إله`/`إذا`. Stripping
  harakat folds neither, so each one silently resolved to null. Keys corrected in
  `prisma/tadabbur-seed.cjs` and the live rows repaired with
  `content:restore-tadabbur -- --relink --apply`, which rewrites `vocabId` on
  existing Surahs and leaves their text, order and publish state untouched.
- Quran reader (Pen section 27), free for every signed-in learner with no lesson
  or subscription gate: a Quran card on the Learn tab opens the last page read,
  and `/(app)/quran` lists surahs, juz and bookmarked pages. Pages follow the King
  Fahd Complex 15-line Madani layout line for line (604 pages; line and page
  numbers per word from the Quran.com v4 API). The text, layout and word-level
  tajweed markup are bundled in `warsh-app/data/quran/` (≈2.5 MB, loaded on first
  open), so reading needs no network. Rebuild with
  `node scripts/build-quran-data.mjs`; it measures every line with HarfBuzz
  against the bundled Amiri Quran font so each page gets the largest font size
  whose widest line fits. Optional tajweed colours (nasal rules, qalqalah, madd by
  length, silent letters; natural madd is left uncoloured) with a tap-a-word rule
  explanation in English and Urdu. Last page, bookmarks, tajweed and keep-awake
  are stored on the device only (`stores/quranStore.ts`). Not built yet: the 13-
  line IndoPak layout (shown as "coming soon"), recitation audio and tap-a-word
  meanings.
  Verified 2026-09-23 on a release APK on the `Warsh_API_34` emulator (list,
  page 2, the widest page 591, page 300, tajweed on/off, rule sheet, settings,
  bookmark, swipe direction, Learn card resume). Checked on web 2026-10-09 against
  staging at 1552px: surah list, resume card, Indo-Pak 15-line page with tajweed,
  page turn, settings sheet, parah label.
- Indo-Pak 15-line Mushaf (Pen section 28), the reader's default since
  2026-09-23; Madani stays selectable in Reading settings. 610 pages from the
  Qudratullah (Lahore) 15-line layout, which the owner confirmed matches the Taj
  Company 15-line print, with the QUL Indo-Pak word-by-word text and its Indo-Pak
  Nastaleeq font (`assets/fonts/IndoPakNastaleeq-Regular.ttf`). The QUL files
  need a free qul.tarteel.ai account and live in the
  gitignored `.quran-cache/qul/`; rebuild with
  `node scripts/build-quran-indopak-data.mjs`. Parahs use the Indo-Pak
  boundaries (4 at 3:92, 7 at 5:83, 11 at 9:94, 14 at 15:2, 20 at 27:60, 21 at
  29:45, 23 at 36:22), each checked by the build to open a page, and the Juz tab
  reads "Juz (Parah)" / "پارہ" with the parah names. A "Surah · Parah" button on
  every page opens the list. The place and bookmarks are stored as ayahs, so
  switching layout reopens at the same ayah. The owner holds no separate licence
  for the QUL layout or the Indo-Pak font (2026-09-23); both are the free QUL
  downloads and ship as they are.
- Indo-Pak 16-line Mushaf, selectable in Reading settings since 2026-09-23
  (device-tested by the owner 2026-10-09: correct): 548 pages from the QUL Taj Company 16-line
  layout (`taj-indopak-16-lines.db` in `.quran-cache/qul/`), built by the same
  script into `data/quran/indopak16/`, same text, font and parah checks. The
  print sets the basmala inside the surah header band, so those headers draw
  name and basmala on one line; on pages 529–530 the basmala takes its own line.
- Tajweed on the Indo-Pak pages (2026-09-23): `build-quran-indopak-data.mjs`
  fetches Quran.com's word-level Uthmani tajweed (cached in
  `.quran-cache/tajweed/`) and carries each rule onto the Indo-Pak spelling
  letter by letter (`scripts/quran-indopak-tajweed.mjs`: letter clusters aligned
  on a folded consonant skeleton). 46,035 of 46,036 coloured words map; three
  ayahs whose Indo-Pak text splits a word differently (2:181, 8:6, 13:37) stay
  plain. Colour runs are re-cut and sized with HarfBuzz against the Indo-Pak
  font exactly as on Madani pages. Tajweed is now available on every layout.
- Translation under the page (Pen section 30, 2026-09-23): Reading settings →
  "Translation under the page" = Off (default) / Urdu, Maulana Muhammad
  Junagarhi (owner's choice) / English, M. M. Pickthall. Both public domain,
  from Quran.com resources 54 and 19, with Junagarhi's tafsir footnote markers
  stripped; bundled by `scripts/build-quran-translations.mjs` (1.4 MB + 0.8 MB,
  loaded only when turned on). With a translation on, a strip peeks under the
  page and the page scrolls down to the ayahs that begin on it (plus the one it
  continues). Verified on web against staging (page 562 = Al-Mulk 1–10).
- Ustaad Noor chat with daily limits and consumable overage credits
- Subscription/paywall, purchase verification, restore flow, and the Google RTDN
  webhook, which has been reached by live notifications since 2026-08-29
- Quranic Core 500 — shipped 2026-09-07, published live 2026-09-10 (all 500 words
  `PUBLISHED`, each with generated audio in R2). Three ayah examples per word
  and resumable five-word set tests are deployed to the production API and web
  app as of 2026-10-04; details and remaining verification below.
- Vocabulary in production is 920 published words: the Core 500 plus 420 curriculum
  words restored on 2026-09-10. Every one carries generated audio. The curriculum set
  had been absent — `prisma/seed.cjs` calls `vocabularyWord.deleteMany()` before
  re-seeding and re-creates every row with a new id, and all 500 Core rows share a
  single `createdAt` of 2026-09-07 16:51, meaning the table was empty when
  `load-core-500.ts` ran. Recovery path, in order: `content:restore-curriculum`,
  `audio:prebuild-catalog:db`, `images:upload`, `content:publish-vocabulary`,
  `media:prune-orphans`. All 920 carry an illustration (2026-09-16).
- R2 vocabulary media was pruned on 2026-09-10: 3,634 objects stranded by earlier
  seed cycles were deleted, leaving `audio/words/` at exactly 920 reachable objects
  and `images/words/` at 582. Word illustrations are now 768px and under 100 KB.
- Noor was restored on 2026-09-10. It had served only its offline fallback since
  2026-08-11 because production `OPENAI_MODEL` held an id OpenAI answers with
  `400 invalid model ID`. A fallback reply no longer costs the user a daily message
  or a purchased credit — `getAssistantReply` throws instead of returning canned
  text, so `/api/chat` refunds and persists nothing.
- Chapter prefetch: chapters warm images and audio on WiFi, 12 MB cap
- Notifications, Mixpanel analytics, and Sentry integrations
- English and Urdu UI modes with Arabic content retained in Arabic script
- Responsive Expo web shell and production web deployment workflow

### Core 500 ayah examples and set tests — 2026-10-04

**Implemented and deployed:** `bf80623` is pushed to `origin/main`; the feature
is live on `api.warsh.app` and `app.warsh.app`. The rollout used a clean checkout
based on the previous production commit, excluding the shared checkout's five
unpublished curriculum commits and unrelated working-tree edits.

- **Word cards:** all 500 existing words have three distinct published ayah
  references (1,500 links across 1,183 ayahs). Expandable examples show canonical
  Arabic with the occurrence highlighted, English/Urdu translation, Surah/ayah
  reference and source attribution (no ayah audio in Core 500, by owner decision
  2026-10-05). Corpus lemma/prefix matching
  distinguishes inflected forms and attached prefixes; ayahs have no transliteration.
- **Five-word test:** after studying the cards, learners answer five shuffled
  multiple-choice meaning questions. The server grades option IDs and keeps the
  answer keys private. All five words must be correct to complete the set;
  missed words enter review and are the only words tested in the retry round.
  Saved language, questions, answers and round survive closing/reopening.
- **Progress safety:** server authentication and set locks apply to every test
  action. Completion/streak credit is transactional and safe under duplicate or
  concurrent requests. Practice preserves prior completion timestamps and existing
  SRS schedules, repetitions, favourites and hidden state. The old
  `POST .../complete` endpoint no longer completes a set or grants coverage (it
  would skip the test): it answers `409 test_required` until the set is passed and
  is a read-only summary afterwards. Wrong options never share a content word with
  the answer or each other (checked against all 100 sets in English and Urdu).
- **Implementation:** additive `Core500AyahExample` and `Core500Assessment`
  models, migration `20261004120000_core500_examples_assessments`, enhanced set
  GET responses, and GET/POST `/api/core500/sets/[setNumber]/assessment` for
  start/resume/answer/retry. Learner UI stays in the Core 500 route/component/service
  files, with matching English/Urdu keys. Studio review is at `/dashboard/core500`;
  scoped preparation, validation, export and import scripts preserve existing word
  IDs and refuse conflicting Studio edits. The new client requires assessment
  support and three published examples for every word before enabling a test.
- **Production data:** only the Core 500 migration and scoped example import
  were applied. Before/after fingerprints match exactly for 920 vocabulary words,
  72 chapters, 607 lessons and 11 Tadabbur Surahs. No curriculum seed, lesson sync,
  shared staging migration or media-key replacement occurred.
- **Verification:** 23 scoped domain/HTTP/streak tests, all 1,500 reference
  validations, backend build, app TypeScript/lint and production Urdu audit passed.
  Isolated Android/web previews verified cards, wrong answers, review/retry,
  force-stop resume, completion and unlocking in English/Urdu. Live API checks
  verified those server behaviours, duplicate answers and unchanged practice
  credit/SRS; the temporary live account and its dependent records were removed.
- **Production verification (2026-10-09):** through `app.warsh.app` (the browser origin) the
  assessment GET, start, answer, retry and complete calls all return 200 with no
  Security Checkpoint; a full run on set 1 (wrong answers, review, retry rounds,
  correct finish) completed the set with streak and coverage credit. The earlier 403
  was Vercel's transient IP-level checkpoint. The fixture mirror is current
  (`content:check`: 607 in sync, 0 missing, 0 conflicts) and `db:validate-fixtures`
  passes for all 607 lessons, so the earlier fixture-metadata and mirror gaps are
  closed. Installed Android clients need a separate Google Play release for the new
  screens (1.0.15 carries them).

The approved design, detailed implementation boundaries, content sources and
maintenance commands are recorded in
[Core 500 implementation record](proposals/core-500-ayah-examples-and-tests.md).

### Web loading logo — 2026-10-04

**Implemented, committed and live:** `0d4c7e7` replaces the temporary Arabic text
in `warsh-app/public/index.html` with the existing official transparent logo,
copied unchanged to `public/warsh-logo.png` and preloaded. The cream background,
loading-bar animation and application startup behaviour are unchanged. The owner
explicitly bypassed Pen review for this asset replacement only. Desktop/mobile
rendering, the production HTML/image response and exact image hash were verified;
the app proceeds normally to the authentication screen. Deployed through the
maintained `npm run deploy:web` script; no Android, backend or feature code changed.

### You tab and Noor redesign — 2026-10-22

**Implemented and committed; web verified, Android unverified.** Designed on the
Claude Design canvas (`https://claude.ai/artifact/5WWFV6ghnCynmqxiXB2wK1`) — the
owner skipped the Pen-first gate for these two screens as a trial of a Claude
Design-first workflow.

- **You tab** (`profile.tsx`): compact cream header (title row, initial, name,
  member since, trial/Premium pill), Monday–Sunday streak strip, one progress card
  (real level thresholds, six stats, "+N this week"), milestones with the next one
  in progress, and a Noor nudge drawn from the learner's numbers. Log out moved to
  Settings › Account. `GET /api/progress` adds `week`, `thisWeek`,
  `levelProgress`, `nextMilestone` (`lib/profileStats.ts`).
- **Noor** (`chat.tsx`): title row with a message meter, navy learner bubbles,
  white reply cards, a word card (large Arabic, transliteration and meaning,
  Listen, Save word) when a reply is about one vocabulary word, follow-up chips, a
  first-visit screen with starter questions, and every string in `en`/`ur`. The
  word comes from a `⟦word: …⟧` tag Noor is asked to append (stored, stripped for
  the app) or, failing that, the single Arabic word in the learner's question —
  `lib/noorHeadword.ts`.
- Android rendering of both screens verified on the Play-installed 1.0.21 (45),
  Tecno KF8, 2026-11-03. Still not checked: the Noor first-visit state and the
  word card on Android (the test question was typed in Latin letters, since adb
  cannot type Arabic, and that reply had no word card).
  Seen while testing (not caused by this change): Noor quoted a non-existent ayah,
  and replied in Urdu to an English-setting account with an Urdu history. The
  Urdu reply is by design (Noor answers in the meaning language, not the
  interface language). The invented ayah is fixed 2026-11-03 (`lib/noorAyah.ts`).
  Noor finds ayat with a `search_quran` tool over the bundled Mushaf text
  (`lib/data/quran-ayat.json`, rebuilt by `scripts/build-quran-ayat.mjs` from
  the app's `pages.json`) and quotes them with an `⟦ayah: S:A⟧` tag that the
  server swaps for the exact text and reference before storing. A reference that
  doesn't exist is dropped. A whole ayah, or a run of consecutive ayat, written
  out as plain text is replaced by the canonical quote, or removed if already
  tagged. In live gpt-4o-mini runs (EN/UR), 50:16 and 3:8 came back exact, and
  the "China" saying was refused as not an ayah. Partial ayat written from
  memory are not detected. Deployed (`96f19f2`) and verified on the
  Play-installed 45: one exact 50:16 quote with its reference, no duplicate and
  no visible tag.

### Play Store listing refresh — 2026-10-24

**Live on Google Play 2026-10-24** (new name and short description verified on
the public store page). Promo video added the same day: 33 s motion-graphics
promo (HyperFrames + GSAP + Three.js + Lottie, captions and SFX, no voice), unlisted
on the Warsh YouTube channel at https://youtu.be/ucZaAbG9TXs and linked as the
listing video (that one change sent for review). Source lives outside the repo in
the owner's marketing folder. Designed on the Claude Design canvas
"Warsh Play Store" (https://claude.ai/artifact/Rj1pTJBGzJV1kvPPM4J23W) and
approved by the owner. Seven listing changes: app name "Warsh: Learn Quranic
Arabic", new short and full description (Quran-understanding positioning, 7-day
trial), new feature graphic, 8 phone screenshots (1080×1920) and 8 portrait tablet
screenshots (1440×2560, the same set in the 7-inch and 10-inch slots, drawn at
7-inch tablet width because the app is portrait-only with no tablet layout). AI
asset declaration: "Don't label assets" (owner's answer). No Chromebook or XR
assets. Exports and a backup of the previous listing text live in the
gitignored `output/playstore/`.

### Shared bottom sheet — 2026-10-26

**Implemented, committed (`a78bc96`) and submitted to Play as 1.0.19 (43), 100 %
rollout, in review.** Every bottom card now uses `components/BottomSheetModal.tsx`:
the dimmed backdrop fades in place (it used to slide up with the card), tapping it
or dragging the card down closes it, and the card tracks the finger. Gate passed
(R8 mapping, API URL, Play signing) and the matching release APK was smoke-tested
on the emulator.

- RN's `Modal` wraps its content in a view that claims every touch at the start,
  and a responder above a view is never asked about moves, so the sheet must claim
  the touch itself (`onStartShouldSetPanResponder`). A move-only (capture) handler
  never ran on Android. Drag thresholds are in dp, not pixels.
- A drag that starts inside a scrolling list scrolls the list (native scroll view
  intercepts); closing by drag works from the handle, header and any non-list area.
- No real blur: it needs `expo-blur`, a native module, so the backdrop is dimmed only.
- Animations use the JS driver on purpose; the native driver was not verified for
  `setValue` during a drag.

### Welcome slides — 2026-10-30

**Designed on the Claude Design canvas (page "Welcome slides"), approved by the
owner, implemented.** The three welcome slides were placeholders (one "Learn to
recite" line repeated, an old Learn-screen mockup with a recitation badge the app
does not have). Each slide now shows one real feature with its own text, in
English and Urdu: understanding an ayah word by word, Conversation Lab (speaking),
and Vocabulary with Ustaad Noor. The phone welcome screen uses the full picture
(`onboarding-hero-1..3.png`); the laptop sign-in panel layers the phone and two
card images (`welcome-slide-N-phone/card1/card2.png`) and the cards drift by under
a degree and a few pixels, out of step, unless the system asks for reduced motion.
Images are exported from the canvas boards `WelcomeHero1-3` at 2x. Android picks
this up in the next Play release.

### App-language picker hidden — 2026-10-30

**Owner decision, design step skipped by the owner.** Production had 25 accounts on
the Urdu interface but only one active learner using it, so the interface-language
choice is hidden: the EN/UR pill on the welcome screen, the App language row in
Settings and the language cards in Edit profile are gone. New accounts use the
English interface (onboarding defaults `language` to `en` and sends it on sign-up;
the backend's `ur` fallback only applies to clients that send nothing). Meaning
language is unchanged: Settings row plus the first-visit prompt on Learn. Existing
Urdu-interface accounts keep Urdu; no data was changed. `i18n/ur.ts` and the
Settings sheet's app branch stay so the picker can return. Android picks this up
in the next Play release; web is live on push.

### Splash screen, "The pen stroke" — 2026-12-25 (branch, not released)

Approved in Figma (Screens > "Splash · pen stroke"). The first launch writes the
calligraphy logo (و, ر, ش, then the three dots and "Warsh"); later launches show it
finished. On Welcome the logo glides onto that screen's own logo, elsewhere the
splash fades. Reduced motion skips the writing.

- `components/splash/SplashOverlay.tsx` covers the app on Android.
  `app/index.tsx` waits for it before opening a screen.
- On web the drawing is inline in `public/index.html`, so it plays while the bundle
  downloads; `SplashOverlay.web.tsx` hands over. It replaces the 2026-10-04 web
  loading logo. The progress bar appears only after 3 seconds.
- On Android 12+ `MainActivity` sets the logo splash theme for every launch after
  the first. Android keeps that choice even when app data is cleared.
- The drawing exists in three places that must change together: `splashArt.ts`,
  `public/index.html` and `drawable/splashscreen_mark.xml`.
- Tested on Android 14 and 15 emulators (signed out) and on web. Not tested: a real
  phone, Android 11 or older, a signed-in launch on Android.

### Web dialogs — 2026-12-22

**Built on `feat/web-centred-dialogs`; not merged, not live.** Design approved in the
Warsh Figma file (Components › "Web dialog").

- On web from 768px up, `BottomSheetModal` opens as a centred dialog instead of a
  full-width sheet. Phones and native keep the bottom sheets.
- Two types, set with the `dialog` prop: `confirm` (420px, centred copy) and
  `content` (560px, left-aligned title); `dialogWidth` overrides the width.
  Shared parts are in `components/WebDialog.tsx`.
- The lesson exit and promo code popups have their own `Modal` and follow the same
  design.
- Checked in Chromium against a local database at 1440, 1024, 768 and 390px wide.
  Not checked: Android, and the interface in Urdu.

### Web layout and design-system tokens — 2026-10-29

**Implemented, merged to `main` (`4ca8e57`, `515a96f`, `7406cf2`) and live on
app.warsh.app.** The Warsh Design System artifact
(https://claude.ai/artifact/LtpUxEekKJzn1RxqmPgryY) is the source of truth for
styling values; `npm run design-sync` copies `warsh-app/design-system/tokens.json`
into `constants/tokens.generated.ts`, which `theme.ts` reads (never edit values by
hand; `-- --check` fails when stale). Full handover: `Docs/design-sync-context.md`.

- Web shell by width: phone layout below 768px, icon rail at 768–1023px, full
  sidebar from 1024px; lesson player and Quran reader have no shell.
- Every web screen uses one of four page types from `components/WebPage.tsx`
  (Dashboard, Collection, Reading, Focus), so all pages share one left edge
  (308px at 1440, 292px at 1024, 96px at 768). Collections become 2/3/4-column grids.
- Fixed from the web audit: lesson player close and progress, right-to-left Urdu,
  per-paragraph text direction in Noor, no back chevron on top-level pages,
  translated sidebar labels, chapter-lessons error state (title, Try again,
  All chapters). Chapter lessons page checked at 1440/1024/768; its progress
  card moves beside the lessons only from 1280px (it squeezed them to 334px at 1024).
- The Quran list keeps 3 columns at 1024px (owner checked and accepted, 2026-10-30).

### Claude Design canvas, whole app — 2026-10-23

**Implemented and committed; 1.0.18 (42) submitted to Play 2026-10-24 (100 % rollout,
queued behind Play's quick checks; gate and APK smoke test passed, 1.0.17 (41) was
already live without it).** The owner redesigned the whole
app on the same canvas (124 Android screens). Most boards reproduce today's app;
the screens whose design differs were implemented:

- **All chapters**: chapters grouped in tens (collapsible), a progress ring per
  row (adds `react-native-svg`), New / Updated badges from the lesson flags on
  `GET /api/chapters`, a sheet explaining a locked chapter, and a jump-to-chapter
  sheet.
- **Lesson player**: an instruction heading on every exercise ("True or false?",
  "Build this sentence in Arabic.", …); new leave popup; past the learning cards
  X leaves at once and the chapter page shows "Learning cards done … Resume" with
  that lesson marked "Practice next"; the retry screen lists the answers missed;
  pairs-matched counter; mini-dialogue and spoken-phrase intro restyled.
- **Quran**: reading settings (plainer layout descriptions, colour key under the
  tajweed switch, sources behind "About these Mushaf pages", translation list
  hidden until translations ship); bookmarks empty state and per-row remove;
  search with Cancel, result count, "N verses · page N"; tajweed rule sheet.
- **Core 500 set**: word card, progress dots, answers marked in place, review
  cards with the ayah, set-complete hero.
- **Sheets and dialogs**: log out / delete account (Play billing note), app and
  meaning language sheets (radio + confirm), Noor message pack, new-and-updated
  lessons, streak ended (hadith with source), update banner, trial reminder (the
  drawn face is replaced by an hourglass), Tadabbur word sheet, Milestones.

Deliberately not done, pending the owner: the canvas's new exercise *interactions*
(tap-a-letter harakat placement, free-typed Translate into Arabic, numbered
word-order slots) change difficulty and grading, so they stay as they are. The
canvas says Noor messages return "at 4 am"; the quota actually resets at PKT
midnight, so the copy says "tomorrow". The update banner stays at the top of the
screen rather than above the tab bar, where it would cover lesson buttons.

### Curriculum and content

- 72 curriculum chapters are represented in the authored fixture set.
- `warsh-backend/prisma/fixtures/` contains 392 JSON lesson fixtures, all referenced
  by the seed assembly.
- The shared lesson contract is implemented in `packages/lesson-schema` and vendored
  into the backend.
- Vocabulary records, Urdu metadata, audio URLs, image fields, and R2 upload/playback
  infrastructure exist.
- Audit exports exist for 585 vocabulary images and 1,203 discover-card word
  appearances.
- Lesson review runs on Warsh Studio's curriculum screen: each lesson shows Not
  reviewed / Needs fixing / Approved with automatic problem checks. Review state is
  stored separately from learner content. (The separate Content Review Desk was
  removed on 2026-10-31; it held no notes.)

### Backend and infrastructure

- 68 API route files under `warsh-backend/app/api/`
- 17 Prisma models in the current schema
- JWT sessions with expiry, refresh rotation, and password-version invalidation
- Production-only admin protection and explicit dashboard token support
- Cloudflare R2 integration for audio/images
- Resend password-reset email integration
- Google Play purchase verification and RTDN endpoint
- Cron endpoints for trial expiration and streak reset
- Daily voided-purchase reconciliation (`/api/cron/reconcile-voided-purchases`,
  03:30 UTC, 2026-09-11): replays Google's last seven days of refunds through
  `applyVoidedPurchase` in case the RTDN void was dropped.
- Daily production probe (`/api/cron/production-probe`, 03:00 UTC, 2026-09-11):
  asserts published-word, Core 500, Tadabbur and lesson counts stay above floors,
  HEADs one real R2 media URL plus the catalogue clips of the newest-edited lesson
  that has any (final tests and Quran-only lessons have none and are skipped), and
  round-trips a prompt through the real Noor path.
  Any failure emits a Sentry error event tagged `subsystem: probe` and answers 500,
  so Vercel's cron log records a failed run too. Logic lives in
  `lib/productionProbe.ts` and is covered by `tests/production-probe.test.ts`.
- Backend CORS allow-list with stable web origins
- EAS profiles for development, staging APK, production-preview APK, and production
  Android builds

## Active priority queue

### UX evaluation follow-up (2026-09-25)

### Release 1.0.15 (39) — live on Play (submitted 2026-10-05)

Android **1.0.15 (39)** submitted to Production (100 % roll-out) after the full
release gate (fixtures, Urdu audit, backend build, app lint + tsc,
`verify:release-api-url` incl. R8 mapping + Sentry UUID, `verify:play-signing`) and
an emulator smoke test of the matching APK (launches, production content loads, the
"New and updated lessons" notice shows). It carries Core 500 ayah examples and set
tests, the Ch 26–72 curriculum harvest, and the refreshed QUL Indo-Pak 15-line pages
(page 472 ayah marker; page 1 centred; page 443 was already correct in our build).
Web shipped with the push of `f7c787b` (warsh-web and warsh-site Production
deployments). Approved and live on Google Play.

Implemented from the 2026-09-24 UX evaluation (owner asked to implement
directly; Pen section 31 holds the proposals). Web ships with the push;
Android ships in **1.0.14 (38), submitted to Production 2026-09-25**: release
gate passed (fixtures, Urdu audit, backend build, app lint + tsc,
`verify:release-api-url` incl. R8 mapping + Sentry UUID, `verify:play-signing`);
the matching APK was smoke-tested on the API 34 emulator against production
(Learn tab, Vocabulary, a Chapter 21 lesson showing a new picture). Play: full
rollout, no errors or warnings on the release page; in review.

- One lesson-complete screen: result, Quran connection, this week and
  Continue. The separate reveal beat, the streak-celebration screen and the
  Learn-tab "goal complete" toast are gone; the one-time commitment prompt
  still follows (`services/commitmentPrompt.ts`). (H15)
- Word order: a placed tile leaves a dashed gap; tiles 56dp at 26pt. (H13)
- Matching is one pairing board with shuffled meanings; boards that pair
  Arabic with Arabic say "Tap an item, then its pair." (M2)
- Grammar parse says "Tag each word…"; scrolling exercises pad under the
  feedback panel; correct answers list one pair per line. (M1)
- `components/ScreenHeader.tsx` on every stack screen except the Quran reader.
  (M4)
- Chapters: whole card tappable, one status chip (Completed / Placed out /
  In progress / Not started / Locked); chapter detail header shows
  "Chapter N" and marks the "Up next" lesson. (M5)
- Streak: `services/streakWeek.ts` + `StreakWeekRow` feed both the completion
  screen and Streak detail (Streak detail used a mock week). Zero freezes
  now says how to earn one. (M7)
- Vocabulary tab shows placeholders and no longer waits for all 920 words
  before rendering; web shows a cream Warsh loader (`public/index.html`). (M9)
- Word detail: one "Save for review" action replaces the heart + "Mark for
  review". (M12)
- Edit profile: name is editable (`PATCH /api/users/me` accepts `name`,
  1–60 chars, `lib/displayName.ts`); avatar "coming soon" removed. (M13)
- Radii collapsed to 4/8/12/20 (+full); nothing under 12pt; product spec and
  Pen variables now say Inter, `#F8F4ED`, radius 12 for cards.

- Learn tab rebuilt to Pen section 31 Row E (owner-approved 2026-09-25,
  after a reference pass on the Qara'a home screen): one navy band for the
  current chapter, then its next three lessons (picture, title + Arabic,
  progress, one round action) with "Show all" expanding in place; the
  chapter test is a gold row with its pass rule. "Coming up" lists the next
  two chapters with "All 72 chapters"; Quran, Tadabbur, Core 500 and the
  word of the day are calm white rows. The avatar opens You. The navy hero,
  Today goal/word grid and "Chapter journey" card are gone
  (`components/learn/ChapterPath.tsx`, `components/learn/LearnRow.tsx`).
  Not in 1.0.14 — ships in the next build.

Still open from the evaluation:

- **Laptop web type (M18) — done 2026-10-09 (web only).** Owner-approved Pen
  section 32. At viewport ≥ 1024px the type scale in `constants/theme.ts`
  (`IS_DESKTOP_WEB`, `DesktopFontSizes`, `desktopFontSize()`) is larger (smallest
  text 13px, sidebar 16px, headings 21-34px); phone, tablet and narrow windows are
  unchanged. It is read once at load, so reload after resizing across 1024px.
  Applied to Learn, chapter lesson list, Vocabulary word detail, You, Quran list
  and the sidebar; the Quran reader page is a centred column capped at 760px.
  Tested on local web against staging with a Haiku 5.5 agent at 1440 and 900px.
  Android is unaffected.
- **Lesson player and Noor laptop type (M18 second pass) — done 2026-10-09 (web only).**
  Pen section 33 approved by the owner. Same ≥ 1024px switch and helpers as M18
  (`desktopFontSize` / `desktopLineHeight`); the fixed sizes in
  `lessons/[lessonId]/play.tsx`, `ShadowRepeatExercise`, `AnswerItConversation`,
  `ConversationLab`, Noor (`chat.tsx`, `NoorMessageText`) and the chapter test now
  scale (small text 12 → 14, 13 → 15, 14 → 16; Arabic and headings ×1.15). Layout,
  colours and copy are unchanged. Checked by the owner on local web (lesson
  ch72-l16: exercise, ayah and word beats readable, nothing clipped); the Haiku
  tester could not finish because the Chrome extension disconnected, so the other
  exercise types and the 900px window were re-checked on local web against staging
  (2026-10-09): verb-pattern table (smallest text 14px), tap-translation (15px), the
  spoken-phrase lab's listen and phrase steps and the lesson cards all scale at
  ≥ 1024px with nothing clipped; at 900px (an iframe, because the Chrome tool cannot
  hold a narrow viewport) the phone scale applies unchanged. Every style in the lab,
  shadow-repeat, answer-it and player files goes through `desktopFontSize`. Not
  exercised on screen: write/harakah (no published lesson uses them), grammar parse,
  conversation builder and the answer-it chat. Android is unaffected.
- **Word detail data (M12) — done in production 2026-10-09.** Roots 444 → 820,
  words with related words 179 → 481, words with a Quran example 55 → 642.
  Roots come from the Quranic Arabic Corpus (v0.4, GPL, not committed) for words
  that had none; an existing root is never overridden. The 500 Core words reuse
  their owner-approved first example; 87 other words appear 3+ times with an
  exact vowelled match and a verse of 12 words or fewer. Words with no root
  (particles, names) stay without one; about 40 words with only long verses
  have no example. Candidates: `warsh-backend/content/word-detail-candidates.json`
  (rebuild with `scripts/prepare-word-detail.ts`); written by
  `scripts/apply-word-detail.ts` (dry run by default, fills empty fields only,
  "no example" is stored as JSON null). Verified on the emulator against
  production (9 words). Reviewed 2026-10-09: the 90 loosely matched roots
  are standard except عَصا and عاد, whose roots were cleared (they show none;
  `scripts/clear-doubtful-roots.ts`). The جَمْع example was a sentence fragment and
  was replaced by 54:45 (`scripts/fix-jam-example.ts`). Nothing open here.
- **Quran translation under the page** is switched off by owner decision and stays
  that way (settled 2026-10-24; do not raise it again). It shows "Coming soon"; flag
  `QURAN_TRANSLATION_ENABLED` in `services/quran/translations.ts`) by owner decision.
  The web problem is fixed and verified with the flag on (2026-10-09): the peek strip
  is now a button that scrolls to the translation, and the page's scroller handles the
  mouse wheel itself (the inverted horizontal pager swallowed it). Turning it back on
  is the one-line flag change; Android has not been re-tested with the new strip button.
- **Reading settings sheet blank on Android — DONE 2026-10-24.** Fixed in code
  2026-10-22; the owner tested it on their phone with 1.0.18 (42), which is installed
  and working. Nothing open. Original report: on 1.0.15 the settings icon on the Quran tab dimmed the screen
  and showed no sheet (owner, on the Play build). `BottomSheet` in
  `components/quran/QuranSheets.tsx` now holds the sheet at the bottom of a
  backdrop with a pixel `maxHeight` (85 % of the window) instead of a
  `flex: 1` scrim above a percentage `maxHeight` — the layout the lesson sheet
  already uses on Android. Not reproduced here (no emulator in the cloud
  session; web never showed it); web is unchanged. Confirm on the APK that the
  sheet opens from the Quran tab and the reader, then check the translation
  options read "Coming soon".
- **Tadabbur Urdu — done in production 2026-10-09.** All 55 ayat of the 11 Tadabbur
  Surahs now carry the Junagarhi Urdu translation (the one the Mushaf reader
  ships), written by `npm run content:add-tadabbur-urdu -- --apply`. It fills
  only empty `translationUr` fields. A seed or `content:restore-tadabbur`
  recreates rows without Urdu, so re-run it afterwards.
- **Urdu RTL (H10) — done 2026-10-24.** The owner uses RTL mode daily and it reads
  fine; reopen only if they report an issue. Release 1.0.18 (42) is installed on the
  owner's Android phone and working.
- **Test with learners first:** hiding the SRS picture (M3).


### Open items (2026-09-18)

Everything below this list is either done and verified, or one of these:

1. ~~**R8 "–" percentages in Play Console**~~ — settled 2026-09-17: accept
   "App optimization: Medium" until the Expo SDK 55 / RN 0.82 upgrade happens
   for its own reasons. Bundle explorer for 35 shows Optimization and
   Shrinking as "–" with a warning, Obfuscation 75 %, R8 Full Mode + Resource
   Shrinking ticked, and "Upgrade to AGP version 9.0". The bundle's own
   `BUNDLE-METADATA/com.android.tools/r8.json` reports 58 % optimized / 58 %
   shrunk and the DEX went 34.7 → 10.6 MB, so the work is done and Play simply
   cannot read AGP 8.11 metadata for those two figures. "Medium" is a
   recommendation with no deadline; the DEX size requirement itself is met.
   AGP 9 is pinned out by React Native 0.81's Gradle plugin
   (`@react-native/gradle-plugin/gradle/libs.versions.toml`), so the fix is the
   SDK 55 / RN 0.82 upgrade — a multi-day workstream with regression risk
   across the R8 keep rules, native modules and the illustration pipeline —
   not worth it for a dashboard label. Do not list this as open again; take
   the upgrade when a feature needs it or SDK 54 loses support.
2. **Curriculum rebuild, Chapters 8 onward.** **Chapters 6 and 7 are live in
   production (promoted 2026-09-18** with `content:promote-chapter-six` and
   `content:promote-chapter-seven`, in that order; the promote scripts update
   `ch06-l01..l04` / `ch07-l01..l05` in place so learner progress stays
   attached, and only the review + final-test lessons are new ids). R2 audio
   audit after promotion: 3702/3702, missing 0. `content:check` clean. The
   only learner who had finished either chapter was the owner's test account,
   backfilled with `progress:backfill-skipped`. Deviations are listed at the
   end of each proposal. **Chapter 8 (`Docs/proposals/chapter-08-content-proposal.md`,
   feminine past verbs + `الَّتِي`) is live in production (promoted 2026-09-18**
   with `content:promote-chapter-eight -- --apply`; `ch08-l01..l04` rewritten in
   place so learner progress stays attached, `ch08-l05` review and `ch08-test`
   (12 MC, 80 %) new). Post-promotion: `content:backfill-new-lessons --
   --lesson-ids ch08-l05,ch08-test --apply` inserted 2 rows for the one learner
   who had finished the chapter (the owner's test account, which
   `progress:backfill-skipped` then reported at 420/420); R2 audio audit
   3721/3721, missing 0; `content:check` clean. Two player-driven content rules
   learned during the staging build are recorded in the proposal's
   implementation notes: any EN string the player renders without a forced
   direction (`MATCH_AYAH` options, hook `noor_intro`, reveal
   `noor_explanation`) must begin with English, and a `CONTRAST` card needs
   `concept.ar` or it renders blank.
   **Chapter 9 (`Docs/proposals/chapter-09-content-proposal.md`, plural nouns
   + `هٰؤُلَاءِ`) is live in production (promoted 2026-09-18** with
   `content:promote-chapter-nine -- --apply`; `ch09-l01..l04` rewritten in
   place, `ch09-l05` keeps its ID but is now the review — the `VERB_PATTERN`
   past-tense table is dropped — and `ch09-test` (12 MC, 80 %) is new).
   Post-promotion: `content:backfill-new-lessons -- --lesson-ids ch09-test
   --apply` inserted 1 row (the owner's test account, now 421/421);
   `content:baseline` re-recorded (it had not been refreshed after the
   Chapter 8 promotion, so `content:check` showed Chapter 8 as a false
   conflict — production matched Git byte for byte); R2 audio audit
   3737/3737, missing 0; `content:check` clean. The 22 Chapter 8
   `explanation_on_wrong` / `TRUE_FALSE` strings that opened with Arabic were
   rewritten and re-promoted with `content:promote-chapter-eight -- --apply`
   in the same session. The same Arabic-leading pattern remained in roughly
   1,400 strings across Chapters 1–72 (every chapter, counted 2026-09-18), so
   the durable fix went into the player the same day rather than into content:
   the exercise prompt (`TRUE_FALSE` statement, `FILL_BLANK` hint,
   `BUILD_SENTENCE` translation), wrong-answer explanation, hook `noor_intro`,
   close `noor_message`, spoken-phrases context body and every option label are
   now wrapped in `withDirectionMark`, the Unicode LRM/RLM prefix the Discover
   card already used (`writingDirection` is iOS-only, so a style alone does
   nothing on Android). Options that merely contain Arabic inside English
   prose render as left-to-right `Text`; only Arabic-only options keep the
   `ArabicText` font and right-to-left layout (`isArabicOnly`). Verified on
   the API 34 emulator with Chapter 1 Lesson 2: "ذَٰلِكَ points to something
   near you." and the Arabic-leading wrong-answer explanation both read
   left-to-right with the full stop on the right. Ships with the next Play
   build; the "start with English" authoring rule is now a style preference,
   not a rendering requirement. `reveal.noor_explanation` is not rendered by
   the player at all (283 Arabic-leading strings there are moot).
   **Chapter 10 (`Docs/proposals/chapter-10-content-proposal.md`, plural
   pronouns + `قَبْلَ / بَعْدَ`) is built, staging-verified (2026-09-18) and
   promoted to production 2026-09-19** on the owner's go-ahead:
   `content:promote-chapter-ten -- --apply` (4 in-place updates, 3 creates,
   chapter retitled, post-promotion verification passed);
   `content:backfill-new-lessons -- --lesson-ids ch10-l05,ch10-l06,ch10-test
   --apply` inserted 3 rows for the one learner who had finished the chapter
   (the owner's account, now 424/424; `progress:backfill-skipped` found
   nothing further); `content:baseline` re-recorded for 424 lessons;
   `content:check` clean (0 orphans); R2 audio audit 3762/3762, missing 0;
   production health 200 and the chapter lists all seven lessons in display
   order. `ch10-l01..l04` are rewritten in
   place (9 cards / 7 exercises each); `ch10-l05` (you all, display order 3),
   `ch10-l06` (review, 8 cards / 10 exercises) and `ch10-test` (12 MC, 80 %)
   are new. Fixture file numbers follow display order, as in Chapter 5, so
   `ch10-l03` (before) is file 04 and `ch10-l04` (after) is file 05 — the
   proposal's "keep file 03/04 for l03/l04" rule cannot coexist with the
   mirror's `(chapter, order)` keying and is recorded as a deviation in the
   proposal's implementation notes. Fixture/Quran/Urdu audits pass; 31
   catalogue clips generated (R2 3762/3762); `salah`, `dars`, `shams`,
   `rajaa` discover images copied from the dictionary set; five composite
   scenes tracked for the owner in `lesson-illustrations-needed.md`.
   Verified on the API 34 emulator against staging: lesson list order and
   titles, every card of all five lessons and the review (images + audio),
   Lesson 1 end to end with all seven exercise types, test intro and first
   question; through the API: test locked until the six lessons are
   complete, answer key stripped from the payload, 0/12 and 9/12 fail, 10/12
   and 12/12 pass, a repeated pass earns 0 XP, chapter completes, and a
   fresh second account sees 0/7 with the test locked. Note: deep-linking
   `warsh://lessons/{id}/play` while another lesson screen is mounted
   red-boxes the dev build (`ReactShadowNode.addChildAt` on null) and leaves
   a corrupted view tree — navigate through the list instead. After every
   chapter promotion that adds lesson ids, re-run `progress:backfill-skipped`
   for the owner's test account and `content:backfill-new-lessons` for
   everyone else.
   **Chapter 11 (`Docs/proposals/chapter-11-content-proposal.md`, family
   words, the ي of 'my', فِيهِ / فِيهَا and بُيُوتِكُمْ) is built,
   staging-verified and promoted to production 2026-09-19** on the owner's
   go-ahead: `content:promote-chapter-eleven -- --apply` (5 in-place updates,
   2 creates, post-promotion verification passed);
   `content:backfill-new-lessons -- --lesson-ids ch11-l06,ch11-test --apply`
   inserted 2 rows for the one learner who had finished the chapter (the
   owner's account, now 426/426; `progress:backfill-skipped` found nothing
   further); `content:baseline` re-recorded for 426 lessons; `content:check`
   clean (0 orphans); R2 audio audit 3778/3778; Urdu audit clean; production
   health 200 and the chapter lists all seven lessons in display order.
   `ch11-l01..l05` are rewritten in place (8 cards / 7
   exercises each, IDs and display orders unchanged); `ch11-l06` (review,
   8 cards / 10 exercises) and `ch11-test` (12 MC, 80 %) are new. Lesson 1
   now hooks on Al-Qasas 28:25 (contains أَبِي) and Lesson 4 on Al-Baqarah
   2:30 (فِيهَا with the feminine الْأَرْضِ on screen); the Lesson 1 parse is
   SUBJECT / PREPOSITION / PREDICATE; Urdu matching choices are distinct;
   every reveal declares `highlighted_words`. Fixture/Quran/Urdu audits
   pass; 19 catalogue clips generated (R2 3778/3778); `akh`, `ukht`,
   `matbakh`, `ard`, `aila` discover images copied from the dictionary set;
   no open illustration scenes. Verified on the API 34 emulator against
   staging: chapter card and lesson list, every card of all six lessons
   (images + audio), Lesson 1 end to end with all seven exercise types,
   test intro and first question; through the API on a fresh account: test
   locked until the six lessons are complete, answer key stripped, 0/12 and
   9/12 fail, 10/12 passes and completes the chapter, 12/12 repeat earns
   0 XP. `media:check-fixtures` reports three pre-existing Chapter 4
   relative-path image URLs (`/images/discover/ch04-*-v1.png`) that it cannot
   HEAD; they are not part of this work.
   **Chapter 12 (`Docs/proposals/chapter-12-content-proposal.md`,
   introductions: مَا اسْمُكَ؟, مِنْ أَيْنَ أَنْتَ؟, مَا مِهْنَتُكَ؟, past-tense
   recognition, classroom phrases) is built, staging-verified and promoted to
   production 2026-09-19** on the owner's go-ahead:
   `content:promote-chapter-twelve -- --apply` (5 in-place updates, 2 creates,
   post-promotion verification passed);
   `content:backfill-new-lessons -- --lesson-ids ch12-l06,ch12-test --apply`
   inserted 2 rows for the one learner who had finished the chapter (the
   owner's account, now 428/428; `progress:backfill-skipped` found nothing
   further); `content:baseline` re-recorded for 428 lessons; `content:check`
   clean (0 orphans); R2 audio audit 3802/3802; production health 200 and the
   chapter lists all seven lessons in display order. The first `content:check`
   and promote dry run died with `P1017 "Server has closed the connection"` —
   Neon's compute waking, not a data problem; the retry went through.
   `ch12-l01..l04` are rewritten in place (8 cards / 7–8
   exercises, IDs and display orders unchanged); `ch12-l05` keeps its phrases
   and audio and only gains the recognition-only scope note, plain phrase
   contexts, a natural dialogue order and a clean title; `ch12-l06` (review,
   8 cards / 10 exercises) and `ch12-test` (12 MC, 80 %) are new. Quran
   checkpoints now carry declared targets: 49:13 at لِتَعَارَفُوا (Lesson 1,
   review, test), Abasa 80:18 at مِنْ (Lesson 2), At-Tawbah 9:105 at
   عَمَلَكُمْ (Lesson 3), Al-Alaq 96:2 at the exact خَلَقَ (Lesson 4); the
   خَلَقْنَاكُم fill-in is gone and the bridge is one recognition-only CONTRAST
   card. Feminine address and profession forms are recognition only. The stale
   `reader_lecture_12_ta'aruf.md` source field was dropped. Fixture/Quran/Urdu
   audits pass; 16 catalogue clips generated; `tabib` and `tajir` discover
   images copied from the dictionary set (the dictionary asset under مُعَلِّم is
   a shop scene — flagged for the owner; teacher and engineer scenes listed in
   `lesson-illustrations-needed.md`). Verified on the API 34 emulator against
   staging: chapter card and lesson list, every card of Lessons 1–4 and the
   review with images and audio, Lesson 1 end to end with all seven exercise
   types (wrong-answer explanation included), the spoken lesson's scope note;
   through the API on a fresh account: test locked until the six lessons are
   complete, answer key stripped, 0/12 and 9/12 fail, 10/12 passes with the
   chapter bonus and unlocks Chapter 13, two repeat passes earn 0 XP, dialogue
   order A:p01 A:p02 A:p09 B:p08 B:p10 B:p12.
   **Found and fixed on the way (app):** `CONVERSATION_BUILDER` was never
   implemented for the schema-v1.0 shape — the player read only a legacy
   `conversation` field, so the exercise rendered blank with no options and
   no way forward. This is live today in production Chapter 12 Lesson 3
   (`ex06`) and Chapters 22, 60, 61, 71, 72. `play.tsx` now renders the
   opening line as the Arabic prompt with audio and the replies as an Arabic
   option grid (BUILD mode uses the tile builder); `lib/audioTargets.ts` counts
   the opening line as a catalogue clip (10 opening-line clips for Chapters
   22/60/61/71/72 generated so content-health stays clean); new i18n key
   `player.prompt.conversationReply` in en/ur. Verified on the emulator. Ships
   with the next Android release; the web export needs a redeploy.
   Fixed 2026-09-18 alongside the promotion: (a) `GET /api/lessons/{id}` no
   longer returns `assessment.questions[].correct_index` — the server graded
   already and the app never read it, but the answer key was visible to anyone
   inspecting the response (`stripChapterTestAnswers` in `lib/chapterTests.ts`,
   covered by `tests/chapterTests.test.ts`); (b) the chapter-test pass screen's
   "Continue to next chapter" navigated to `/chapters/{id}`, a route that does
   not exist, so every learner who passed a test and tapped Continue landed on
   expo-router's unmatched-route error — it now goes to `/lessons/{chapterId}`
   (owner hit this on the Chapter 1 test); (c) the chapter-test intro hero now
   prints the chapter's own `Chapter.titleAr` (served as `chapterTitleAr` on the
   lesson response) instead of the hard-coded `هَذَا • ذَٰلِكَ • هَذِهِ • تِلْكَ`
   strip — Pen frame 24, approved 2026-09-18. (b) and (c) ship with the next
   Android release; the web export was redeployed. Chapter 5's
   six composite-scene illustrations are owner deliverables tracked in
   `Docs/lesson-illustrations-needed.md` (+ `.csv` manifest; delivery lands via
   `npm run images:upload-lessons`, added 2026-09-17). From now on every chapter
   rebuild adds its missing card scenes to that file. The `لِمَنْ هَذَا؟` note at
   the end of the Chapter 5 proposal is settled 2026-09-17: stays as written.
   **Chapter 13 (`Docs/proposals/chapter-13-content-proposal.md`, renamed
   "Reading Plurals in the Quran": the three plural families applied to
   Quranic forms) is built, staging-verified and promoted to production
   2026-09-20** on the owner's "implement and promote, don't wait":
   `content:promote-chapter-thirteen -- --apply` (4 in-place updates, 2 creates,
   chapter renamed, post-promotion verification passed);
   `content:backfill-new-lessons -- --lesson-ids ch13-l05,ch13-test --apply`
   inserted 2 rows for the one learner who had finished the chapter (the
   owner's account, now 430/430; the first attempt died on a Neon connection
   drop and was re-run); `content:baseline` re-recorded for 430 lessons;
   `content:check` clean (0 orphans); R2 catalogue audit 3819/3819 (38 new
   clips); Quran audit 851/0; Urdu audit clean; legacy validator clean;
   production health 200. `ch13-l01..l04` are rewritten in place (8/8/9/8
   cards, 7/7/7/8 exercises, IDs and display orders unchanged): Lesson 1
   bridges from Chapter 9 instead of reteaching, keeps Al-Kafirun 109:1 with
   الْكَافِرُونَ declared, and presents مُتَّقِينَ as the encountered ـِينَ shape
   of the same family; Lesson 2 moves to an Al-Ahzab 33:35 excerpt whose
   declared token is وَالْمُؤْمِنَاتِ (index generated from the canonical
   text, وَ included) with long-ā transliterations; Lesson 3 moves to An-Nas
   114:5 at صُدُورِ (the old reveal index 4 on a four-token ayah highlighted
   nothing), drops ثَلَاثَةُ كُتُبٍ, keeps `ch13-l03-ex07` for the An-Nas
   Tadabbur coverage and uses unambiguous Urdu plurals; Lesson 4 is a new
   Plural Reading Lab on an Al-Baqarah 2:5 excerpt at الْمُفْلِحُونَ with the
   adjective-agreement objective removed entirely (Chapter 14 owns it).
   `ch13-l05` (review, 8 cards / 10 exercises) and `ch13-test` (12 MC, 80 %)
   are new. The stale `reader_lecture_13_jama_introduction.md` source is
   replaced by the proposal path in the chapter spec. No new images (existing
   dictionary scenes reused where a word had one).
   **Validator correction shipped with it:** `validate-curriculum.cjs` now
   bounds-checks `reveal.highlighted_word_indices` for every reveal, not only
   when `highlighted_words` is declared, and accepts an empty list (Chapter 2
   reading lessons highlight nothing on purpose). That surfaced 18 legacy
   reveals in Chapters 19–70 whose index points past the ayah (several also
   explain a word that is not in the excerpt); they are listed in
   `LEGACY_REVEAL_INDEX_DEFECTS` and reported as warnings so the gate stays
   green, and belong to the owner's Chapter 9–72 review — the list only
   shrinks, and any new out-of-range index anywhere is an error.
   `tests/reveal-validation.test.ts` proves index 4 fails a four-token ayah.
   **Player fact learned:** a discover card shows only `text.ar ?? concept.ar`
   as its hero and never renders `examples`, so every CONCEPT / CONTRAST card
   must carry its comparison in `concept.ar` (the first cut rendered a blank
   hero on the emulator; fixed before promotion). Verified on the API 34
   emulator against staging: chapter card, Lesson 1 hook, all eight cards with
   audio, and the exercise flow; through the API on a fresh account: test
   locked (fetch and submit) until the five lessons are complete, answer key
   stripped, every lesson serves its cards/exercises/declared reveal, 0/12 and
   9/12 fail, 10/12 passes with the chapter bonus and unlocks Chapter 14, a
   repeat pass earns 0 XP.
   **Chapter 14 (`Docs/proposals/chapter-14-content-proposal.md`, "Describing
   Plurals": adjective agreement with plural nouns) is built, staging-verified
   and promoted to production 2026-09-21** on the owner's "yes promote":
   `content:promote-chapter-fourteen -- --apply` (4 in-place updates, review
   moved to order 6, 2 creates, post-promotion verification passed);
   `content:backfill-new-lessons -- --lesson-ids ch14-l06,ch14-test --apply`
   inserted 2 rows for the one learner who had finished the chapter;
   `content:baseline` re-recorded for 432 lessons; `content:check` clean
   (0 orphans); R2 catalogue audit against production 3832/3832 (0 missing);
   production health 200; a fresh production account lists all seven lessons
   in display order 1–4, l06, l05, test and gets `chapter_locked` on lesson
   fetch. The owner's scholarly review of the grammar explanations and the
   Studio Urdu content-review pass were deferred past promotion at the
   owner's decision. Seven items: `ch14-l01..l04`
   rewritten in place (8/8/8/8 cards, 7/7/8/9 exercises, IDs and orders kept),
   `ch14-l06` is the new order-5 recognition lesson (7 cards / 6 exercises),
   the review `ch14-l05` keeps its ID and moves to order 6 (8 cards / 10
   exercises), `ch14-test` (12 MC, 80 % = 10/12) is order 7. Because fixtures
   map to rows by position, the order-5 file is
   `chapter-14-lesson-05-quranic-agreement.json` (row `ch14-l06`) and the
   review is `chapter-14-lesson-06-review.json` (row `ch14-l05`); both notes
   say so. Reveals are all declared: Al-Anbiya 21:26 excerpt at مُكْرَمُونَ
   (Lesson 1, test), Al-Ghashiyah 88:13 at مَرْفُوعَةٌ (Lesson 2, review),
   88:14 at مَوْضُوعَةٌ (Lesson 3), 88:15 at مَصْفُوفَةٌ (Lesson 4), Az-Zumar
   39:67 excerpt at مَطْوِيَّاتٌ (Lesson 5) — taught correctly as feminine
   plural, an attested variation to recognise while the feminine-singular
   default stays for production. Every proposal correction landed: the Al-Ma'un
   107:2/107:4 hooks (no agreement) are gone, phrase-versus-sentence has its own
   lesson bridging Chapter 4 Lesson 3, classification asks "does this plural
   refer to human beings?" (never "can it think?"), ة and noun shape are
   explicitly not decisive, الْأَرَضُونَ and جَنَّاتٌ تَجْرِي are out, Urdu uses
   جمع مکسر / عاقل جمع / غیر عاقل جمع / وصفی ترکیب, transliteration is one
   convention with -atun. Chapter spec, seed rows and
   `scripts/promote-chapter-fourteen.cjs` mirror Chapter 13; the stale
   `reader_lecture_14_wasf_jama.md` source is replaced by the proposal path.
   Verified: fixture/legacy/Urdu/Quran audits clean (855 ayah entries, 0
   issues), 175 tests, 36 new catalogue clips generated (fixtures 2806/2806;
   the `--from-db` audit against staging lists 640 `audio/words` gaps that are
   only staging's re-seeded vocabulary ids); API on fresh accounts: test
   locked (fetch and submit) until the six lessons complete, answer key
   stripped, 0/12 and 9/12 fail, 10/12 passes with +20 XP and the 50 XP
   chapter bonus and unlocks Chapter 15 (locked before, checked with
   `DEV_UNLOCK_ALL=false`), repeat pass earns 0; emulator (API 34, staging):
   Lesson 1 hook with recitation, all eight cards with catalogue audio, all
   seven exercise types answered, reveal highlights مُكْرَمُونَ, lesson
   complete +15. Not done: scholarly review of the grammar explanations (the
   proposal requires it before promotion), and Warsh Studio content-review
   pass in Urdu.
   **Chapters 15–19 (`Docs/proposals/chapter-15..19-content-proposal.md`) are
   built, staging-verified 2026-09-23 and promoted to production 2026-09-24**
   (`content:check` clean first — 0 DB-ahead, 0 conflicts; dry run then
   `--apply` for 15–19: 28 lessons updated in place, 5 `chNN-test` created,
   progress rows untouched; `content:baseline` → 441/441 in sync; live API
   serves the new lessons) via `scripts/promote-chapters-15-19.cjs`; no
   `content:backfill-new-lessons` — the `addedAt` trigger keeps finished
   learners unlocked). 15 "These and Those in Quranic Context" and 16 "School
   Life in Quranic Arabic" have four lessons, a review and a new `chNN-test`
   (order 6); 17 "Past Actions in Quranic Arabic", 18 "Reading Connected
   Descriptions" and 19 "Attached Pronouns in Context" have five lessons, the
   old order-6 lesson rebuilt as the REVIEW and a new `chNN-test` (order 7).
   Every existing ID and display order is kept; the old review/l06 files were
   renamed `-review.json`. Deviations from the proposals, all recorded in the
   fixture notes: Ch15 review — none; Ch16 L4 adds قُلْ (Tadabbur key قل);
   Ch17 uses Al-Mujadilah 58:21 كَتَبَ اللَّهُ instead of 2:187, teaches 2:249
   شَرِبَ honestly as "whoever drinks", keeps نَامَ / جَلَسَ as unassessed
   exposure and drops نَظَرَ; Ch18 authored examples use past verbs, not
   يَقْرَأُ / تَقْرَأُ (present tense not yet taught); Ch19 uses Hud 11:71
   وَامْرَأَتُهُ (Ibrahim's wife) instead of Al-Masad 111:4 and Maryam 19:16
   أَهْلِهَا for owner-in-context. Tadabbur coverage (enforced by
   `db:validate-fixtures`) was kept rather than weakened: the An-Nas words sit
   in Ch18 L1 and the Ch18 review; the Al-Falaq words (owner decision
   2026-09-23) are taught where their grammar fits — مَا (113:2) Ch18 L3,
   النَّفَّاثَاتِ / الْعُقَدِ (113:4) Ch18 L4, الْفَلَقِ Ch19 L1, غَاسِقٍ / إِذَا /
   وَقَبَ (113:3) Ch19 L2, حَاسِدٍ / حَسَدَ (113:5) Ch19 L3 — so the Ch19 review
   adds nothing new (it recalls 113:3 and 113:5) and the chapter test has none,
   as the proposal asked. The Arabic editor still has to confirm the مَا ↔
   الَّذِي and النَّفَّاثَاتِ ↔ الَّتِي framings (owner review doc, Claude Docs
   "Al-Falaq comparisons: Arabic editor review", 2026-09-24). Re-staged 2026-09-23 (Ch18 + Ch19
   applied; validators, Urdu audit, lesson-schema tests pass; 0 lesson clips
   missing; API serves the new lessons). `chapter-19-lesson-01.json`
   left the legacy reveal-defect list (its index is fixed). Verified:
   fixture/legacy/Urdu/Quran audits clean (869 ayah entries, 0 issues), 183
   tests, 172 new catalogue clips (fixtures 3817/3817, no Quran text
   synthesised); staging promote dry-run then apply for all five; API on a
   fresh account with `DEV_UNLOCK_ALL=false`: each chapter lists its items in
   order, the test is locked until the lessons are done, answer key stripped,
   every reveal highlight matches its word, 0/12 and 9/12 fail, 10/12 passes
   (+20 XP) and unlocks the next chapter, repeat pass 0 XP; a learner who
   finished the old Chapter 15 keeps Chapter 16 open and gets "Updated"
   notices; web player (staging): Ch15 L1 hook with recitation, cards, the
   new ayah card (Arabic + meaning, no transliteration, human recitation),
   tap/true-false/fill exercises. Not done: scholarly review of the grammar
   and Quran-context wording the proposals ask for, and an Android emulator
   pass.
   **Chapters 26–68: proposals reviewed 2026-10-01, awaiting owner approval —
   not built.** All 43 `Docs/proposals/chapter-NN-content-proposal.md` files
   were read against the fixtures, the map, the built Chapters 1–25 and each
   other, and every Quran reference (214 verses) was checked against the
   quran.com text. Each proposal now ends with "Review amendments
   (2026-10-01)" — the final order / ID / template / fixture table and the
   chapter's corrections — which override the body. Shared build rules
   (12-question test at 80 % as new `chNN-test`, never converting a completed
   row into the test, surplus rows to `DRAFT`, file names by display order,
   Updated-notice policy, illustrations, topic ownership, CL10–CL17
   placement) and six owner decisions (D1–D6) are in
   `Docs/proposals/chapters-26-68-review.md`. Proposals 69–72 are not part of this review.
   **Interim correctness pass, Chapters 26–72: live in production 2026-10-02.**
   Separate from those proposals (no new tests, no reordering, no CL labs):
   every existing lesson in Ch 26–72 was corrected in place — wrong grammar
   rules, invented or misquoted ayahs, broken keys and duplicate matching
   labels — one commit per chapter (`fix(content): Ch NN — …`), Urdu
   throughout. Ch 45–72 were rebuilt lesson by lesson (Ch 72: built vs
   accusative vocatives, أَيُّهَا + marfūʿ نعت, رَبِّ/رَبَّنَا/اللَّهُمَّ, 9:119
   quoted whole, review scoped to Ch 72). Published with `content:sync
   --content --git-ref=…` (content:check 452/452), titles with
   `scripts/sync-lesson-titles.cjs --all --apply` (63 rows), catalogue audio
   regenerated. `ch03-l07` (display order 4) differed only in
   `_meta.lesson_order` and was synced too. Not done: scholarly review of the Arabic/Urdu and
   an Android emulator pass; the full proposals above still await approval.
   **Correction (2026-10-02):** Chapters 26–29 had only received the earlier
   player-blocker hotfix (`8aaf06d`), not the per-chapter rebuild; Ch 26 still
   taught "رَبُّ رَبِّكُمْ — the Lord of your Lord" and Ch 29 the reversed إِنَّ
   rule. Both are fixed by the harvest below.
   **Proposal harvest, batch 1 (Chapters 26–30): live in production
   2026-10-02** on the owner's instruction to take what is unique and important
   from each proposal and discard the rest, five chapters per session
   (`Docs/proposals/proposal-harvest-tracker.md` holds the instructions and the
   per-batch results). Every lesson in Ch 26–30 was rebuilt to its proposal;
   each chapter gained a REVIEW and a 12-question `chNN-test` (80 %); new rows
   `ch26-l06`, `ch30-l07` and the five tests; `ch27-l05`, `ch28-l05`,
   `ch29-l06` became REVIEWs in place. Published with
   `scripts/promote-chapters-26-30.cjs` (staging first: 9/12 fails, 10/12
   passes and unlocks the next chapter, keys stripped, replay 0 XP), then
   `content:baseline` (459/459) and 161 catalogue clips (R2 3778/3778).
   106 new scenes requested in `Docs/lesson-illustrations-needed.md`.
   Discarded: the proposals' extra transfer/reading lessons (their jobs sit in
   the reviews), the separate Ch 28 feminine-forms lesson (taught inside each
   lesson), and all process text. Not done: scholarly review, Android pass.
   **Proposal harvest, batch 2 (Chapters 31–35): live in production
   2026-10-02.** Every lesson rebuilt to its proposal (they had only had the
   2026-10-02 critical fixes); each chapter gained a REVIEW and a 12-question
   `chNN-test` (80 %). Ch 31 common questions (هَلْ/أَ, مَنْ/مَا/مَاذَا, أَيْنَ/
   كَيْفَ, مَتَى/لِمَاذَا, كَمْ + ـًا with digit answers), new context lesson
   `ch31-l07`, and `ch31-l06` rebuilt in place as **CL10 Asking a Teacher**
   (asks a word's meaning, asks for an example with هَلْ عِنْدَكَ مِثَالٌ؟ — no
   imperative — and thanks; 10 new phrase clips); Ch 32 now teaches its map
   topic, إِذَا clauses (event, response, the two فَ of 94:7, 84:1/81:1 as
   event-only ayat); Ch 33 complete Al-Falaq, An-Nasr (110:2 now included) and,
   new, An-Nas (`ch33-l06`), with `ch33-l05` turned into the review; Ch 34 the
   imperfect on five core readings (تَـ by context), supplied stems, لَا vs
   'Do not!', with the old Al-Fatiha capstone `ch34-l07` kept as a **DRAFT row
   at order 8** so its completions never count as passing `ch34-test`; Ch 35
   سَـ / سَوْفَ without the near/far rule, past/command contrast, لَنْ
   recognition. Published with `scripts/promote-chapters-31-35.cjs` (staging
   first: 115-check API walk — order, test locked on fetch and submit, key
   stripped, 9/12 fails, 10/12 passes, replay 0 XP, ch34-l07 not served), then
   `content:baseline` (469/469), 235 catalogue clips (R2 3863/3863) and the 10
   CL10 phrase clips. Map entries for Ch 31–35 rewritten (S10). 128 new scenes
   requested in `Docs/lesson-illustrations-needed.md`. Discarded: the split of
   when/why into two lessons, the separate listening-task authoring process,
   reading-budget and approval text. The Conversation Labs roadmap's CL10 row
   still says "Provisional rebuild" — that file carries Codex's uncommitted
   edits and was left alone. Not done: scholarly review, Android pass.
   **Proposal harvest, batch 3 (Chapters 36–40): live in production
   2026-10-03.** Ch 36 rebuilt to its ten-item plan: maṣdar versus verb,
   Form I pairs (كَتَبَ ← كِتَابَةٌ, نَصَرَ ← نَصْرٌ), four selected Form II/IV
   pairs on تَفْعِيلٌ / إِفْعَالٌ, the maṣdar as a noun, new participle lessons
   (`ch36-l07` active, `ch36-l08` passive — nominal use, word type kept apart
   from sentence role), exact Quranic maṣdars (29:45, 110:1, 6:82), new
   integration lesson `ch36-l09`, REVIEW and `ch36-test`; the false
   "تَكْتَابٌ" Form II rule, misfiled إِقْرَارٌ / آمَنَ and stray CJK/Cyrillic
   text are gone. Ch 37–40 had already been corrected (2026-10-02), so their
   lessons were kept and only the gaps added: REVIEW + test in each chapter;
   Ch 38 **CL11 Daily Routine for Two** (`ch38-cl11`; owner decision D3 —
   built under the harvest instruction, unpublish it if unwanted; 8 phrase
   clips); Ch 40 the missing prepositional-phrase lesson (`ch40-l09`, 2:29
   بِكُلِّ شَيْءٍ with عَلِيمٌ) and the group-relative lesson `ch40-l08`
   (الَّذِينَ / اللَّاتِي / الَّتِي, 1:7), with `ch40-l06` rebuilt in place as
   **CL12 At the Mosque** (8 clips) at order 8. Patched: an "always ـانِ" line
   and an unsubmittable multi-word build tile in Ch 38, two lām-of-command lines
   in Ch 39 (Chapter 68's), the "adjective order can swap" and "a verb after two
   joined subjects is plural" rules in Ch 40. Published with
   `scripts/promote-chapters-36-40.cjs` (unchanged rows skipped, reorder-only
   rows touch only the order; staging first: API walk for all five chapters —
   order, test locked on submit, key stripped, 9/12 fails, 10/12 passes, replay
   0 XP), then `content:baseline` (484/484), 121 catalogue clips (3810 already in
   R2; nine Ch 43/44 clips failed on a transient OpenAI connection error and
   were retried) and the 16 CL11/CL12 phrase clips. Map entries
   for Ch 36–40 rewritten (S10). 58 new scenes requested in
   `Docs/lesson-illustrations-needed.md` (the cards of the older kept Ch 37–40
   lessons are not mapped yet). Discarded: the separate Ch 37 Quran lesson, the
   She/You split, a separate Ch 40 الَّذِينَ lesson, the dual relatives (Ch 56)
   and all process text. Not done: scholarly review, Android pass.
   **Proposal harvest, batch 4 (Chapters 41–45): live in production
   2026-10-03.** Ch 41 rebuilt in full (the old lessons were generic filler with
   errors): gist and order with ثُمَّ / بَعْدَ / قَبْلَ, descriptions and
   هُوَ / هِيَ references, place / time / company phrases, reading with evidence
   (2:3 plus a constructed text), new complete readings Al-Fil (`ch41-l06`) and
   Al-Qari'ah in two parts (`ch41-l07`, `ch41-l08`), the REVIEW and
   `ch41-test`. Ch 42 rebuilt: كَمْ, مَتَى, لِمَاذَا with لِأَنَّ, كَيْفَ (state
   versus manner) and mixed practice, new At-Takathur reading `ch42-l07`, review
   and test. Ch 43 lessons 1–2 rebuilt (time cue versus verb, sentence parts),
   new Al-Kawthar, Al-Humazah ×2 and Al-Ma'un ×2 readings, **CL13 Food and
   Hospitality** (`ch43-l04` converted in place), a rebuilt review and test —
   the complete Al-Ma'un reading follows the proposal's recommended owner option
   and was built under the harvest instruction (unpublish `ch43-l09` if
   unwanted). Ch 44 kept its lessons (reordered, review last, two Arabic title
   typos fixed, `ch44-l05` set to REVIEW) and gained `ch44-test`; Ch 45 kept
   its lessons and gained purpose `ch45-l08` (كَيْ / لِـ), the bounded 'until'
   lesson `ch45-l09` (حَتَّى) and `ch45-test`. Published with
   `scripts/promote-chapters-41-45.cjs` after a staging API walk (order, test
   locked until the lessons are done, key stripped, 9/12 fails, 10/12 passes,
   replay 0 XP); `content:check` 499/499 and `content:baseline` 499. **No TTS
   was generated** (owner rule, 2026-10-03): the 197 missing catalogue clips and
   the 10 CL13 phrase clips are listed in `Docs/lesson-audio-needed.md`. 86 new
   scenes for 150 cards requested in `Docs/lesson-illustrations-needed.md` (the
   cards of the kept Ch 44 lessons and Ch 45 lessons 1–7 are a later pass).
   Map entries for Ch 41–45 rewritten (S10). Not done: scholarly review, Android
   pass.
   **Proposal harvest, batch 10 (Chapters 71–72, the last): live in production
   2026-10-04.** Ch 71 had `ch71-l01`–`l06` rebuilt (a single-word state and its
   owner, a state clause, the noun that clears up a number or measure, the
   sentence-level clarifier, telling the four jobs of a word ending in -an apart,
   and one short integrated text) and gained all of Al-Fajr in three parts
   (`ch71-l08`–`l10`), a rebuilt review (`ch71-l07`) and a 16-question
   `ch71-test`. Ch 72 had `ch72-l01`–`l06` rebuilt (who is called, a name or a
   pointed-at word, يَا أَيُّهَا as a bridge, the noun or relative after it, calling
   Allah, and 9:119), gained the accusative kinds of call (`ch72-l09`), had
   `ch72-l07` converted in place to the CL18 Conversation Lab "A Visit to a
   Learning Centre", and gained all of An-Nazi'at in four parts (`ch72-l10`–`l13`)
   and An-Naba in three (`ch72-l14`–`l16`), a rebuilt review (`ch72-l08`) and a
   16-question `ch72-test`. Published with `scripts/promote-chapters-71-72.cjs`;
   `content:check` 607/607 (in sync, nothing ahead either way),
   `db:validate-fixtures` 607 and backend `npm test` 198 pass / 0 fail / 1 skipped.
   **No TTS was generated:** the missing catalogue list in
   `Docs/lesson-audio-needed.md` is now 1440 clips (171 new; the 23 CL18 phrase
   clips are listed separately, outside the catalogue audit). 66 new scenes for 120 cards are requested
   in `Docs/lesson-illustrations-needed.md` (every discover card of these chapters
   is mapped; no figures or faces). **The proposal harvest is finished: Ch 26–72 are
   all done.** Not done: scholarly review and the Android pass.
   **Proposal harvest, batch 5 (Chapters 46–50): live in production
   2026-10-03.** Ch 46 kept its six lessons (a line saying سَيَصْلَى "stays
   مَرْفُوع" in `ch46-l05` is corrected: its ending is hidden until Chapter 57)
   and gained the retrieval review `ch46-l07` and `ch46-test`; `ch46-l06` is now
   STANDARD as the proposal asks. Ch 47 kept its lessons and gained `ch47-test`.
   Ch 48 gained numbers 11–20 (`ch48-l06`), tens / compounds / 100 (`ch48-l07`),
   an hours-1–12 card in the clock lesson, the review `ch48-l08`, `ch48-test`
   and **CL14 Time and Travel Planning** (`ch48-l05` rebuilt in place; the old
   SP8 travel du'a phrases are gone) and was reordered to the nine-item plan.
   Ch 49 was rebuilt: layers of a sentence (`ch49-l01`), أَنَّ / كَأَنَّ
   (`ch49-l02`), the new لَكِنَّ / لَعَلَّ / لَيْتَ lesson (`ch49-l07`), which word
   a phrase belongs to (`ch49-l03`), relative clauses with their linking pronoun
   (`ch49-l04`), 67:1 kept (`ch49-l05`), review and test. Ch 50 rebuilt
   `ch50-l02` (pronouns and connectors, 18:23–24) and `ch50-l03` (24:25 in
   chunks), converted `ch50-l04` to **CL15 Asking for Help**, fixed `ch50-l05`'s
   hook (the Quran audit's 55:1 flag is gone), and gained Al-Adiyat in two parts
   (`ch50-l07`, `ch50-l08`), Az-Zalzalah (`ch50-l09`), the review and
   `ch50-test`. Published with `scripts/promote-chapters-46-50.cjs` after a
   staging API walk (order, test locked until the lessons are done, key
   stripped, 9/12 fails, 10/12 passes, replay 0 XP, all five chapters);
   `content:check` 514/514 and `content:baseline` 514. **No TTS was generated:**
   313 missing catalogue clips (116 new) and 19 phrase clips (CL13, CL14, CL15)
   are listed in `Docs/lesson-audio-needed.md`. 28 new scenes for 85 cards
   requested in `Docs/lesson-illustrations-needed.md` (the cards of the kept
   lessons are a later pass). Map entries for Ch 46–50 rewritten (S10). Not
   done: scholarly review, Android pass, the proposal's optional metric-unit
   bank (meter, kilometre, kilogram, litre) and a Studio read-through of the
   rebuilt Ch 49 / Ch 50 lessons.
   **Chapter 25 (`Docs/proposals/chapter-25-content-correction.md`) is
   corrected, staging-verified and promoted to production 2026-09-24** on the
   owner's instruction. The first rewrite was reviewed and fixed before
   promotion (section "Second pass"): two MATCH_AYAH items with non-meaning
   options, untaught words, thin lessons, an incorrect-Arabic example and a
   "layla" line. "لَيْسَ: Negating Nominal Sentences": l01–l05 rebuilt to 6
   cards / 8 exercises each on the 42:11 and 3:113 excerpts (2:173 in the
   إِنَّ contrast), one card teaches both word orders, and the noun and news of
   لَيْسَ are graded only when لَيْسَ comes first. `ch25-l06` is the REVIEW
   (`chapter-25-lesson-06-review.json`), `ch25-test` new at order 7 (12
   questions, 10/12 passes, closing ayah 42:11). 36 cards / 24 scenes listed
   for illustration. Verified: fixture validation, Urdu and Quran audits,
   exact-excerpt check, 183 backend tests, staging promote and a 22-check API
   walk; production `content:promote-chapter-twenty-five -- --apply` after a
   clean content:check, new baseline (452), catalogue audio. Not done:
   scholarly review of the Arabic/Urdu wording and an Android emulator pass.
   **Lesson illustrations, Chapters 14–20: delivered and published
   2026-09-24.** 191 owner scenes (Ch14–19 complete; Ch20 36 of 42, six still
   open) uploaded to `images/discover/`, plus the 40 reuse cards wired by
   `scripts/wire-reused-lesson-images.ts`; 301 cards across 42 lessons,
   published with a commit-scoped `content:sync --git-ref=HEAD^..HEAD`
   (media only); all 227 URLs answer 200. **2026-09-25:** the 73 faceless
   redraws (Ch5–20) and 35 new scenes (Ch1: 3, Ch20: last 6, Ch21: 26)
   checked for faces and published with `--replace`: 108 files, 149 cards,
   56 lessons, previous `contentUpdatedAt` restored (no "Updated" notices).
   Still to draw: one Ch21 scene, Ch22–25 and the open Ch1–11 scenes
   (`lesson-illustrations-needed.md`).
   **Chapter 24 (`Docs/proposals/chapter-24-content-proposal.md`) is built,
   staging-verified and promoted to production 2026-09-24** on the owner's
   instruction. The review confirmed the proposal's defects (Lesson 2 taught
   and scored the reversed case rule; 43:3 was credited to 6:12; a Numbers
   lesson; corrupted text) and the owner approved five amendments (section 8):
   numbers stay in Chapter 48, رَحِيمٌ is only "a second description", every
   card is listed for illustration (36 cards, 29 scenes), إِنَّنَا is taught as
   recognition, and progress is not reset. "إِنَّ and إِنَّا: Emphasis in
   Quranic Sentences": l01–l05 rewritten (anchors 2:173 closing words, 43:3
   excerpt, 108:1, plus 3:193 for إِنَّنَا), `ch24-l06` now REVIEW,
   `ch24-test` new at order 7 (12 questions, 10/12 passes). Verified: fixture
   and legacy validation, Urdu and Quran audits, exact-excerpt check, 183
   backend tests, staging promote and a 22-check API walk (test locked until
   l01–l06 done, key stripped, 0/12 and 9/12 fail, 10/12 passes, replay 0 XP);
   production `content:promote-chapter-twenty-four -- --apply` (content:check
   clean beforehand, progress untouched) and catalogue audio. Not done:
   scholarly review of the Arabic/Urdu wording and an Android emulator pass.
   **Chapters 20–23 (`Docs/proposals/chapter-20..23-content-proposal.md`) are
   built, staging-verified and promoted to production 2026-09-24** on the
   owner's instruction (review first, then build and promote without asking).
   A pre-build review found nine proposal issues; the owner approved the fixes,
   recorded in section 7 of each proposal: Ch20 uses 2:277 for ـهُمْ (2:5 is
   already Ch15 L4's), teaches ـهِمْ / ـهِنَّ after a kasra, uses 33:34 and 2:233
   instead of 33:33 and 60:12, and bridges from Ch10's pronouns and Ch11's
   بُيُوتِكُمْ; Ch21 treats دَخَلَ / رَجَعَ as Ch8 retrieval and anchors on 17:1,
   20:86, 2:164, 28:15 + 28:21 (not the 12:99 imperative); Ch22 adds 3:37 (قَالَ
   reporting a question, قَالَتْ its answer), 2:186 and 12:90, and promotes
   CL5's heard-only repair phrase to a spoken line; Ch23 uses 20:17–18 instead
   of 2:5. Items: 20 — l01–l05 rewritten, `ch20-l06` (application), `ch20-l07`
   (review), `ch20-test` (orders 6–8); 21 — l01–l04 rewritten, CL8 Finding
   Someone `ch21-cl08` at order 5, review `ch21-l05` moved to 6, `ch21-test` 7;
   22 — l01–l04 rewritten, CL9 Ask, Answer, Confirm `ch22-cl09` at 5, review
   `ch22-l05` to 6, `ch22-test` 7; 23 "Book 2 Reading Consolidation" — l01–l04
   rewritten, `ch23-l05` review, `ch23-test` (16 questions, 13/16 to pass).
   Tests for 20–22 are 12 questions at 80 %. The Conversation Labs roadmap's
   CL8 / CL9 entries were synchronised. Answer positions are shuffled per item
   (the player never shuffles). Verified: fixture validation (450), legacy
   curriculum, Urdu audit, Quran audit (885 hook/reveal entries) plus a
   stricter check of all 125 Quran excerpts in cards, match-the-ayah items and
   test prompts, 183 backend + 21 schema tests; audio 177 new catalogue clips
   (2815/2815) and 22 lab phrase clips; staging promote + an 88-check API
   walk-through (DEV_UNLOCK_ALL=false: order, test lock on fetch and submit,
   key stripped, 0/12 and 9/12 fail, 10/12 passes, 12/16 fails and 13/16
   passes for Ch23, each pass unlocks the next chapter, replay earns 0 XP; a
   learner who finished the old Ch21 keeps Ch22 open with New / Updated flags);
   web player on staging (Ch20 L1 hook and cards, CL8 dialogue). Production:
   the 19 existing Ch20–23 rows matched the sync baseline (no Studio edits),
   `promote-chapters-20-23.cjs --apply` for each chapter (27 rows updated or
   created, progress untouched, post-promotion verification passed), live API
   lists the new orders. Illustrations: 158 cards mapped — 133 new scenes and
   4 reuses — in `Docs/lesson-illustrations-needed.md` / `.csv`. Not done:
   scholarly review of the Arabic, Quran context and Urdu wording, and an
   Android emulator pass.
   **Conversation Labs CL1–CL6 are live in production (2026-09-23, owner's
   go-ahead).** CL6 (Chapter 11) went first; the owner then asked for the
   Mission to use a new photo and new people instead of repeating Answer it,
   and for CL1–CL5 to follow the same pattern. CL1 rebuilds `ch03-l05`
   (Chapter 3, position 6) and CL3 rebuilds `ch07-l05` in place, keeping their
   IDs, SP1/SP2 phrase ids and recordings; CL2 `ch05-cl07`, CL4 `ch09-cl05` and
   CL5 `ch10-cl06` are new rows before each chapter's review and test (those
   keep their IDs and move down one; fixtures renamed to match position).
   Each lab: 7–11 phrases (unscored forms `heard_only`), a 4–6 line dialogue,
   6 scored exercises, 3 Answer it turns that mirror the dialogue, and 3
   Mission turns with new people, objects or places. Deviations from the
   proposal, all to keep scored answers inside taught material:
   CL2 uses الْكُرْسِيّ instead of الْمَكْتَب (Chapter 6) and drops هَلْ / هُوَ;
   CL3 uses هَذَا الْأُسْتَاذُ instead of الْمُعَلِّمُ (Chapter 9); CL1 drops
   أَنَا طَالِبٌ and treats مَا اسْمُكَ؟ / مَا اسْمُكِ؟ as heard only (ـكَ is
   Chapter 7). Production steps run: `content:check` clean →
   `content:promote-chapter-{five,nine,ten} -- --apply` → `content:sync`
   (CL1, CL3) → titles → `content:backfill-new-lessons` (6 rows) →
   `content:check` 436/436 → `content:baseline`; 29 phrase clips
   (`audio:prebuild-fixtures`) + 12 catalogue clips (audit 3850/3850).
   Verified through the live API with the owner's test account. Still open:
   scholarly review of the Arabic in CL1–CL5; the Open items #7 notice for
   learners who had already finished those chapters (6 backfilled rows keep
   them unlocked); native Android needs 1.0.13 for the lab screens.
   Original pilot note: **CL6 Home and Family (Chapter 11 pilot) was built and
   staging-verified 2026-09-23.** Design: Pen section 25 (approved). Proposal:
   `Docs/proposals/conversation-labs-curriculum-proposal.md`. A lab is a
   `SPOKEN_PHRASES` lesson with a `spoken_phrases.lab` block
   (`@warsh/lesson-schema`: mission, goals, pattern note, speaking lines,
   mission turns, can-do list; phrases may be `heard_only`, and the schema
   rejects a heard-only form as a learner line, speaking target, mission
   answer or scored exercise answer). Player beats: scene → listen first +
   phrases → scored practice (existing exercise renderer, 70 % pass) → speak
   (`ShadowRepeatExercise`) + mission (retry, never scored) → close with the
   can-do card (`components/ConversationLab.tsx`). `ch11-cl06` sits at order
   6; the review `ch11-l06` and `ch11-test` keep their IDs and move to 7 and 8
   (fixtures renamed to `-lesson-07-review` / `-lesson-08-final-test` because
   fixtures map to rows by position). Chapter list shows a "New" badge and
   the Conversation Lab label instead of "Skipped by placement" for a
   backfilled lab. Fixed on the way: completing a lesson that was
   `SKIPPED_BY_PLACEMENT` re-paid the 50 XP chapter bonus and claimed "Next
   chapter unlocked" — it now only fires when that completion is what
   finishes the chapter. Audio: 10 phrase clips + 4 catalogue clips in R2
   (catalogue audit 3836/3836). Staging: `content:promote-conversation-lab-ch11
   -- --apply` + `content:backfill-new-lessons -- --lesson-ids ch11-cl06
   --apply` (9 learners); emulator walk-through of every step on the test
   account. Production steps when approved: `content:check`, the promotion
   script `--apply`, the backfill `--apply`, `content:baseline`, then
   commit and deploy the backend and `deploy:web`; the Android client needs a
   release before native learners see lab screens. Open: telling
   already-finished learners — settled as Open items #7;
   scene illustration (owner-supplied); scholarly review of the Arabic.
   **Answer it — the speech recognition part of the hold above — is built and
   staging-verified 2026-09-23.** Design: Pen section 26 (approved). Proposal:
   `Docs/proposals/spoken-answer-checking-proposal.md`. A lab may carry
   `spoken_phrases.lab.answer_it` (turns: a lesson phrase as the question,
   WORD/OPEN answer slots, a model answer, a tip); when present, lab step 5 is
   a chat (`components/AnswerItConversation.tsx`) instead of the Say-it lines.
   The device recogniser (`expo-speech-recognition`, `ar-SA`, Google on
   Android) turns speech into text; `services/answerMatch.ts` folds harakat
   and hamza/taa-marbuta spellings and checks words only — never
   pronunciation, never scored, Try again / Show answer / Skip always there,
   free pass after 3 misses. No recogniser → record-and-compare with the model
   answer in the same chat. OpenAI is deliberately not used. CL6 has 3 turns.
   Verified: schema tests (reject heard-only model answers, unknown phrases,
   turns with nothing to check), 11 matcher tests, Google's recogniser on the
   API 34 emulator fed the CL6 clips scored 8/8 (network; the emulator has no
   offline Arabic pack), and a walk-through of wrong → show answer → correct →
   all three turns → mission, Urdu mirroring and the fallback. The native
   module needs an app release (manifest `<queries>` for the speech service
   added by hand — the android/ folder is tracked). Both pre-release items are
   closed (2026-09-23): the privacy policy (`Docs/privacy-policy.html` and
   warsh.app/privacy) now says spoken answers go to the device's speech service
   (Google on Android) and never to Warsh, and the owner tested real-voice
   answers on a phone.
3. ~~**Speak mic re-prompt on the Tecno**~~ — **verified on hardware
   2026-09-17** on the Play-installed 1.0.11. The owner's account is on
   Chapter 2, so the check used a throwaway production account placed at
   `KNOWS_LETTERS` (Chapters 1-3 skipped by placement, which leaves Ch 3
   lessons openable as "Review lesson"), deep-linked via
   `warsh://lessons/ch03-l05/play`. With `RECORD_AUDIO` revoked by `pm
   revoke`, Listen first -> Speak showed the "Speaking practice - Enable
   microphone" sheet, then the system "Allow Warsh to record audio?" prompt,
   and after "While using the app" recording started at once with the live
   level meter - the phrase was never skipped. The throwaway was deleted
   (`DELETE /api/users/me` -> 200, its token 401 afterwards) and the app
   dropped cleanly to the login screen. The `Reminders` channel and both
   reminder alarms were already confirmed on 2026-09-16. Two side findings
   from the run, both fixed in `971b720` the same day: a brand-new account
   was greeted with the "Your streak ended" modal on first Learn-tab load
   because `warsh_last_streak` / `warsh_streak_ended_shown` /
   `warsh_freeze_banner_shown` were device-global (now suffixed with the
   user id like the onboarding keys; ships with the next Android build, live
   on app.warsh.app); and `/api/auth/register` let an unknown `goal` reach
   the Prisma enum insert and 500 (now 400 `bad_request`, verified on
   production after deploy).
4. **Restore Credentials on real hardware — cloud-backed key confirmed
   (2026-09-16):** the Tecno registered a production `RestoreCredential` at
   21:43 PKT (one minute after the Play install) with `cloudBackup: true`
   and transports `internal, hybrid` — the E2EE path Credential Manager
   documents, not the device-only fallback the emulator took. The owner's
   sign-out at 22:07 set `revokedAt` and the re-sign-in registered a fresh
   key, so revocation holds on hardware too. Still open: a real
   device-to-device transfer - needs a second phone, nothing else can close
   it (re-confirmed 2026-09-17) - see P0 #10.
5. ~~**Memory thresholds (Workstream B)**~~ — **done 2026-09-23** (owner:
   mark it done if nothing is wrong). Android vitals for 36 (1.0.12) still has
   no measured memory, crash or ANR data at 25 installs, so nothing is over any
   threshold; the two "Memory usage" cards are static-scan recommendations
   (bitmap downsampling inside a library, and the R8/AGP 9 item settled in #1).
   The local profile (P0 #11) sits at about 6 % of Google's thresholds.
6. Discussion items — all three settled with the owner on 2026-09-16:
   - ~~Play's edge-to-edge recommendation~~ — accepted as permanent noise.
     The inset defects were fixed in 1.0.10 and verified on the Tecno; the
     remaining Play warning names APIs called only inside React Native,
     react-native-screens, Expo and AndroidX (see P0 #6), which cannot be
     cleared at app level while those libraries support Android < 15. No
     deadline, does not block releases. Revisit only if Play attaches one.
   - ~~Refunded *subscriptions* keep entitlement until the next lazy refresh~~
     — settled 2026-09-16, no code change. The device caches no entitlement:
     every gated route checks the row per request and the Learn tab re-reads
     status on each load, so a refund is enforced on the next tap once the
     RTDN lands (~1 s, verified 2026-09-14). The only remaining window is a
     push Pub/Sub never delivers, bounded by the daily reconcile at ≤24 h.
     Closing that needs either hourly crons (Vercel Pro; the team is on
     Hobby, which caps crons at once a day) or a `subscriptionVerifiedAt`
     column with per-subscriber Google polling — both judged more than the
     exposure is worth. Revisit only if a refund abuse case actually appears.
   - ~~Noor rate limits rely on database message counting~~ — settled
     2026-09-16: `/api/chat` now has a burst limit (`068508b`, see the
     rate-limiting paragraph below). A global spend ceiling is deliberately
     not added until real traffic shows it is needed.
7. ~~**"New or updated lesson" notice for finished chapters**~~ — **built
   2026-09-23** (Pen section 20 revised; owner waived the approval gate).
   Server: a lesson published into a chapter after the learner finished it no
   longer blocks progression (`findLessonsAddedAfterFinish` in `lib/course.ts`:
   every lesson still outstanding went live after their last finish in that
   chapter); the chapter reads honestly incomplete (8/9), the lesson stays open,
   later chapters stay unlocked, and completing it pays no second chapter bonus.
   `Lesson.addedAt` / `Lesson.contentUpdatedAt` are stamped by a database trigger
   (migration `20260923120000`), so Studio, promote scripts and sync all set
   them; lessons live before the migration keep `addedAt` NULL and behave
   exactly as before. `GET /api/chapters` returns `lessonNotices` (new lessons
   in finished chapters, content changes to completed lessons, since
   `User.lessonNoticesSeenAt`) and per-lesson `isNew` / `isUpdated`;
   `POST /api/progress/lesson-notices` marks them seen. App: one non-blocking
   sheet on the Learn tab (Take a look / Later), New and Updated badges in the
   lesson list. `content:backfill-new-lessons` is no longer needed for new
   lessons. The CL labs of 2026-09-23 are seeded as new (ch05-cl07, ch09-cl05,
   ch10-cl06, ch11-cl06) and updated (ch03-l05, ch07-l05). Verified on staging
   (API walk-through + web UI).
8. ~~**Owner device test of 1.0.13 before any Play build**~~ — the owner tested
   the labs and Answer it on a real phone (2026-09-23) and asked for the Play
   build to follow the work above automatically. **1.0.13 (37) submitted to Production
   2026-09-23**: release gate passed (fixtures, Urdu audit, backend build, app
   lint + tsc, `verify:release-api-url`, `verify:play-signing`); the matching
   APK was smoke-tested on the API 34 emulator against production (Learn tab,
   Indo-Pak tajweed, Urdu translation under the page, page swipe, a Chapter 72
   lesson). Play: full rollout, 12,309 phones supported (no device loss),
   22.6 MB for new installs; in review.

### P0 — required verification and open gaps

1. **Refund handling is implemented for both packs and subscriptions, with a
   daily pull-side backstop (2026-09-11).** `lib/voidedPurchase.ts` (2026-08-31)
   already expired a voided subscription and clawed back voided Noor credits on
   the RTDN `voidedPurchaseNotification`; the earlier note that subscriptions
   were unhandled was stale. What remained was the push itself being droppable.
   `/api/cron/reconcile-voided-purchases` (03:30 UTC) now lists the last seven
   days of Google's `purchases.voidedpurchases` and replays each through the
   same idempotent handler; a manual run from the Vercel dashboard authenticated
   against Play and returned `found: 0` (no refunds in the window). Failures raise
   a Sentry error. **Exercised with real voids on 2026-09-14 (license-tester
   account, production API):** (a) a yearly renewal order refunded from Order
   management with "Remove entitlement" — Google sent a `subscription` RTDN
   that expired the row within ~1 s of the refund and then a `voided_purchase`
   RTDN that the handler treated as an idempotent no-op ("already expired");
   (b) a Noor pack bought with the "Test card, approves then charges back"
   instrument — the chargeback arrived ~8 min later as a `voided_purchase` and
   the handler clawed back `balanceFrom: 18 → balanceTo: 0` (floored, the two
   spent credits were not charged against the next pack); (c) the reconcile
   cron run by hand afterwards reported `found: 1, applied: 1` and the replay
   was a no-op on the already-expired row. Both push and pull paths hold.
   Cosmetic: the cron request shows at `error` level in Vercel logs only
   because `pg` prints its SSL-mode deprecation warning to stderr; the
   response is 200.
2. **Hard lockout after trial expiry: verified on staging (2026-09-11).** The
   staging account's trial had lapsed naturally on 2026-08-30 with the row still
   `trial`. Against the current backend: `/api/subscription/status` reported
   `expired`, `hasAccess: false`; lesson GET, lesson complete, `/api/chat`,
   `/api/chat/history`, `/api/tadabbur` and `/api/audio/catalog` all returned
   `402 subscription_required` (the gate runs before parameter validation), while
   `/api/vocabulary/words`, `/api/core500`, `/api/vocabulary/word-of-day` and the
   chapter map stayed 200. Running `expire-trials` flipped the row to `expired`
   with identical results, and moving `trialExpiresAt` one hour ahead restored
   access immediately — the window is decided by the timestamp, not the status.
3. **Silent-outage detection is live and verified (2026-09-11).** Three outages
   found by hand on 2026-09-10 (Noor on its offline fallback since 2026-08-11, all
   500 words `DRAFT`, Tadabbur Surahs missing) produced no 5xx, no Sentry event and
   no alert. `/api/cron/production-probe` now checks all three surfaces plus media
   and lesson counts daily and raises a Sentry error on failure. Verified in the
   consoles: the cron is registered in Vercel and a manual Run from the dashboard
   returned 200 in 4.6 s with outbound calls to R2 and OpenAI; Sentry's
   `warsh-backend` project alert "Send a notification for high priority issues"
   emails on every new high-priority issue (last fired 2026-09-05), which an
   error-level probe event creates. Caveat: an identical failure repeating daily
   reuses one issue and emails only on the first day and on regression.
4. **Age check shipped: ages 13–17 and adults (owner decision 2026-09-11,
   implemented and deployed the same day).** Pen section 21 was approved and
   built. Backend (`api.warsh.app`, migration applied to production):
   `User.dateOfBirth`, `lib/age.ts` (13 minimum, minor under 18, PKT calendar
   day), `/api/auth/register` and `/api/auth/google` refuse under-13 with
   `403 age_not_permitted` before writing a row, a new Google identity without
   a date gets `400 age_check_required` and the client retries with the same
   token, `PATCH /api/users/me` accepts the date once for legacy accounts, and
   Noor's system prompt carries a teen-safety line for minors. App: neutral
   `(auth)/age-check` (day/month/year, no defaults, threshold never shown),
   refusal state, in-app prompt for accounts with no date on next launch,
   Mixpanel fully suppressed for minors; every request now sends
   `X-Warsh-App-Version`. Verified on the emulator against the staging DB:
   under-13 refusal, 15-year-old sign-up with `isMinor: true`, legacy account
   prompted (Urdu RTL), backend rules by curl. Privacy and Terms carry a
   younger-learners section (live on warsh.app). Not exercised live: the
   Google-sign-up retry (needs a Google account on a device); it shares the
   register code path. Fixed 2026-09-11 (`e51801d`): a session whose persisted
   user still had `dateOfBirth: null` after the date was set from another device
   got `409 date_of_birth_locked` and bounced between the tabs and the age check
   forever; the screen now refreshes the profile before leaving. **Legacy window closed (2026-09-14):** while 1.0.8 was the live
   build, requests without the version header could sign up without a date.
   1.0.9 went live on 2026-09-12, so `ALLOW_LEGACY_SIGNUP_WITHOUT_DOB` in
   `lib/age.ts` is now `false` — every sign-up without a date is refused with
   `400 age_check_required`; existing dateless accounts are still prompted on
   next launch. Play distribution stays worldwide (177 countries); revisit
   EU/EEA, South Korea and Vietnam exclusion if EU sign-ups become meaningful.
5. **Physical-device QA run (2026-09-14) on a Tecno KF8, Android 11, 720×1600
   at 320 dpi, the Play-installed 1.0.9, production API, owner account.**
   `VERB_PATTERN` (ch09-l05) and `AUDIO_RECOGNITION` (ch04-l01) render, grade
   and complete server-side; `WRITE_ARABIC` and `HARAKAH_PLACEMENT` exist in the
   schema only — no published lesson uses either, so there is nothing to test
   until content does. Defects found, all fixed in `17abf0c`: (a) both
   `AUDIO_RECOGNITION` clips 404 — `lib/audioTargets.ts` had no case for the
   type, so the generator never made them and content-health never missed them;
   (b) back-to-back `MATCHING` exercises opened scrolled down with the first card
   hidden (native ScrollView reused across exercises); (c) the completion screen
   showed "+10 points" when the server awarded 0, and a lesson skipped by
   placement earned nothing when completed later; (d) on a 360 dp phone the goal
   card broke "Complete" mid-word and the streak pill read "1 days". Content
   observations (ch09-l05 Urdu gloss inconsistencies and unplayed per-row
   `audio_url`s; SP1's empty context screen) are folded into the owner's
   curriculum rebuild (P1 #2) and will be handled when it reaches Chapter 9.
   The share card's "511 words learned" after one lesson is
   fixed (2026-09-14, `cc0900a`, deployed): every Core 500 word carries
   `chapterIntroduced = 1` because the column is not nullable, and lesson
   completion seeded the whole chapter's words into the bank, so the first
   Chapter 1 lesson banked all 500 Core words plus the 11 curriculum ones.
   Seeding now excludes Core words (they enter through their set-complete route,
   whose upsert would otherwise have found a pre-seeded row and never marked
   them known). The 1,000 placeholder rows on the two affected accounts — none
   ever reviewed or favourited — were deleted from production; the owner's bank
   now reads 11. The word-detail screen still says "Introduced in Chapter 1" for
   a Core word; cosmetic, untouched.
6. **R2 consolidated onto the Warsh bucket (2026-09-14).** Production
   `R2_PUBLIC_URL` had pointed at the Warsh-owned bucket (`pub-66b79e…r2.dev`)
   since the 2026-08-13 repoint (`68e365a`), but `warsh-backend/.env` still held
   the personal bucket (`pub-3da71e…`), so every local upload since — the
   2026-09-10 word-media restore, the discover-image compression, today's clip —
   had landed in the old bucket: 34 lesson clips 404ed in production and all
   word media URLs pointed at the personal bucket. Fixed the same day with the
   owner's Warsh-bucket credentials: `scripts/r2-consolidate.ts` copied the
   1,561 referenced objects old → Warsh (local copy kept in
   `warsh-backend/exports/r2-personal-backup-2026-09-14/`, 53 MB, gitignored),
   re-pointed 920 word audio + 582 word image URLs, 17 lessons and 17 fixtures,
   and a HEAD sweep of all 4,440 media URLs production now references — every
   database reference plus every catalogue clip — returned 200 on the Warsh
   host. `content:check` passes. Local `.env` now targets the Warsh bucket, so
   future uploads land where production reads. Nothing was deleted from the
   personal bucket; it is no longer referenced and can be retired whenever the
   owner chooses (its API token was replaced, so this machine can no longer list
   it — a full listing needs the owner's old token or the dashboard).
   **Retired 2026-09-14.** Before deletion: zero production rows in any text/json
   column and no repo file (other than `scripts/r2-consolidate.ts`'s own
   constant) referenced `pub-3da71e`. The owner signed into the personal
   Cloudflare account (`e408f8cd…`) and the bucket was deleted there; the
   account's R2 overview now lists no buckets and 0 B, and the old public host
   answers 401 while the Warsh host still serves the same key 200. Cloudflare's
   own overview text confirms the free tier: 10 GB storage, 1M Class A and 10M
   Class B operations per month; both accounts show "$0.00 — no billable usage".
7. **Warsh bucket pruned to 170 MB (2026-09-14, owner target: stay well under
   the R2 free tier).** Before: 8,665 objects, 1,325 MB, of which only 4,440
   objects / 168 MB were referenced by any DB column, fixture, or catalogue key.
   Deleted 4,082 objects (1,154 MB): 1,237 stale-id word images (824 MB, from
   pre-seed generations), 595 raw 1–2 MB `images/discover/*.png` mirrors (268 MB)
   that `images:upload` wrote but nothing read — the live Discover refs are the
   23 `.webp` — 475 May-2026 beta octagon cards (36 MB), and 1,775 stale-id word
   clips (26 MB). Every deleted image was first proven byte-identical (MD5 =
   R2 ETag) to a file under `warsh-backend/exports/image-tests/` (the 738
   transparent PNG originals, 944 MB, plus `card-calligraphy-upload-ready/`),
   except 180 small re-encoded word JPGs that were downloaded to
   `exports/r2-words-orphans-2026-09-14/` (15 MB) before deletion. After: 4,583
   objects, 170.5 MB; all 4,440 referenced keys still listed and every word
   image/audio URL (1,164) HEADs 200. Left alone on purpose: 125 catalogue
   clips + 17 vocab clips (2.4 MB) no current lesson text hashes to, because
   `/api/audio/catalog` serves any text by hash. `images:upload` no longer
   mirrors to `images/discover/` and refuses a source over 200 KB, so re-running
   it against the raw originals cannot re-inflate the bucket.
   The high-quality originals live only on this machine (`exports/` is
   gitignored) — they are the source for any future re-upload, and must never go
   into R2 uncompressed.

7. **Register-then-login through the soft keyboard: verified, no mismatch
   (2026-09-11).** The 2026-08-29 suspicion (an account registered via synthetic
   ADB keystrokes later rejecting its password) was retested on the current release
   APK against production with the password entered key by key on Gboard — shift,
   letters and digits, masked field — for both register and login. Registration
   succeeded, `POST /api/auth/login` with the same string returned 200, the app's
   login screen signed in, and a one-character variation returned 401. The earlier
   failure was the synthetic text injection, not the app. QA account deleted.

### P0 — carried over from the retired Play policy and QA audits

These are the items that survived from `warsh-google-play-policy-audit-2026-07-19.md`
and `warsh-qa-issues-2026-07-16.md`. Both documents were retired on 2026-09-09: they
were written to win Production access, which was granted 2026-08-26, and their
remaining checkboxes were either achieved, superseded, or reduced to the list below.

1. **Over-declared Android permissions removed (2026-09-11, shipped in 1.0.9).**
   `SYSTEM_ALERT_WINDOW` came only from Warsh's own manifest (an Expo dev-overlay
   leftover); `READ_/WRITE_EXTERNAL_STORAGE` came from ours plus `expo-file-system`
   and `expo-image`. Nothing in the app touches shared storage — the audio cache and
   recordings live in `FileSystem.cacheDirectory`, sharing goes through
   `react-native-view-shot` → cache → `expo-sharing` FileProvider, and there is no
   picker or media library. All three are now stripped with `tools:node="remove"`
   and mirrored in `app.json` `android.blockedPermissions`. Verified on a fresh
   production release build: the merged manifest and `aapt dump permissions` on the
   APK carry none of them; lesson audio played and the share sheet rendered the
   captured card on the emulator with no storage errors. Ships with the next Play
   upload (bump `versionCode`). Mic recording could not be exercised: no lesson in
   the current content uses `SHADOW_REPEAT`, and `SPOKEN_PHRASES` starts at
   Chapter 3 — it records to the same app-private cache dir, so no permission
   dependency exists, but it stays on the physical-device list below.
2. **Raw audio never leaves the device — proven on the wire (2026-09-11); the
   Data safety form has three discrepancies to fix.** Emulator run with the
   emulator's own packet capture (`-tcpdump`, Wi-Fi disabled so traffic crossed
   the captured `eth0` path), debug APK against the local staging backend over
   `10.0.2.2:3000` (plain HTTP, so request bodies are readable), Chapter 3
   `SPOKEN_PHRASES` lesson `ch03-l05`, all six phrases recorded. Findings:
   - Each recording is an AAC file in app-private `cache/Audio/` (60–122 KB),
     played back locally and deleted on "Done"; the directory is empty
     afterwards. Between Speak and Done the only flows were an R2 *download* of
     the original clip (841 B out) and the Metro dev websocket (absent in
     release). Nothing outbound approached the recording's size.
   - `POST /api/lessons/ch03-l05/complete` body on the wire was 43 bytes:
     `{"exerciseResults":[],"phrasesCompleted":6}`.
   - Code agrees: `ShadowRepeatExercise.tsx` makes no network call, and no
     backend route accepts client audio (`/api/audio/catalog` is GET-only; the
     admin upload routes are Studio-only).
   - The in-app mic prompt already states "Your recording stays on this device.
     We don't upload, store, or analyse it." — now backed by measurement.

   Published form (read from the Console the same day): collects Email, User
   IDs, Purchase history, Other in-app messages, Voice or sound recordings, Crash
   logs, Diagnostics, App interactions, Device or other IDs; no data shared;
   encrypted in transit; account creation "Username and password"; delete URL
   `https://warsh.app/delete-account`. Discrepancies against measured behaviour:
   - **Name is collected but not declared** — `/api/auth/register` stores
     `name`; add "Name" (App functionality, Account management).
   - **Date of birth is collected but not declared** — the age check (P0 #4)
     stores `dateOfBirth`; add "Other info" (App functionality, Fraud
     prevention/security/compliance).
   - **Voice or sound recordings is declared but never transmitted** — Play's
     "collected" means sent off the device; on-device-only processing is exempt.
     Remove it, or keep as a deliberate over-declaration.
   - **Account creation should also tick "OAuth"** — Google sign-in exists.
   - Mixpanel was geolocating events from the IP (its default), which is
     "approximate location". Disabled in `services/analytics.ts`
     (`setUseIpAddressForGeolocation(false)`, `f42a0e5`); until that build ships,
     the live 1.0.8 build still does it. Mixpanel, Sentry and OpenAI are
     processors acting on Warsh's behalf, so "no data shared" stands.
   All four applied in the Console and submitted for review on 2026-09-11
   (owner-approved): Name added (App functionality, Account management), Other
   info added for date of birth (App functionality, Fraud prevention/security/
   compliance), Voice or sound recordings removed, OAuth ticked. **Published**
   (submission #19 "App Content", status Published — confirmed in Submission
   activity on 2026-09-14). The Data safety form now matches measured behaviour.
3. **Retention: nothing to enforce (checked 2026-09-12).** The published
   policy (`Docs/privacy-policy.html` §6) commits to no fixed period — records
   are "retained while your account is active" and deleted with the account,
   which the verified deletion path (#4) already honours. No retention job is
   owed until the policy publishes a period.
4. **Account deletion verified end to end on staging (2026-09-11).** A test
   account was given rows in every user-linked table (streak, progress, chat,
   achievements, 361 vocabulary rows, Core 500 set, Surah progress, a
   `StorePurchase`, a `PromoRedemption`, a linked subscription token).
   `DELETE /api/users/me` left zero rows in all nine tables plus the `User` row
   (password-reset fields live on it); the old JWT then returned 401 on every
   protected route, login returned 401, and the email could be re-registered.
   Client: `clearSession` wipes the SecureStore token and AsyncStorage auth blob,
   and the authenticated layout clears the Sentry user and resets Mixpanel when
   the token disappears. The external path `warsh.app/delete-account` is a
   `mailto:support@warsh.app` request and states that deletion does not cancel a
   Play subscription; the in-app confirmation dialog did not — added to `en.ts`
   and `ur.ts` (shipped in 1.0.10; dialog text confirmed on the Tecno
   2026-09-15). Not covered: whether OpenAI, Mixpanel
   or Sentry retain anything server-side after deletion; that is a policy
   disclosure, not a Warsh deletion step.
5. **Physical-device mic, notifications and sharing verified (2026-09-14, same
   Tecno KF8 run as P0 #5 above).** Mic: the SP1 record → level meter → playback
   → compare → done loop works on real hardware. One defect fixed (`17abf0c`):
   Android 11 had auto-revoked `RECORD_AUDIO`, the app trusted its cached
   "granted" flag, `startRecording()` threw and Speak skipped the phrase with no
   prompt; it now asks the OS first and re-prompts. Notifications: no runtime
   permission on Android 11; `dumpsys alarm` shows the 20:00 daily reminder and
   09:00 word-of-day alarms scheduled, the expo alarm fired at 09:00 today and
   yesterday, and `dumpsys notification` records one Warsh post on each day —
   delivery works. Polish fixed 2026-09-15 (ships with the next build): the
   channel was only created inside the permission prompt, so any device that had
   already granted skipped it and Android filed the reminders under
   "Miscellaneous"; `services/notifications.ts` now (re)creates the named
   `Reminders` channel on every scheduling path and every alarm targets it, and
   all reminder/milestone copy goes through `notifications.*` i18n keys (rebuilt
   on an interface-language change). **Not in 1.0.10** — the bundle was built
   at 11:33 on 2026-09-15 and the fix (`8d3b5e1`) landed at 12:04; confirmed on
   the Tecno the same evening, where the Play-installed 1.0.10 still registers
   only the `Miscellaneous` fallback channel while both alarms (09:00, 20:00)
   are scheduled. Ships with 1.0.11; verify the `Reminders` channel on the Tecno
   then (`expo-device` skips the whole path on the emulator). **Mic re-prompt
   verified on the emulator 2026-09-16** (debug build against staging, SP1
   `ch03-l05`): with `RECORD_AUDIO` granted, Speak records; after
   `pm revoke`, reopening the lesson and tapping Speak shows the "Speaking
   practice - Enable microphone" sheet, then the system prompt, then recording
   resumes - the phrase is never skipped. Sharing: the system chooser opened with the rendered stats
   card previewed (the FileProvider URI resolves from another process); not sent
   to any contact.
6. **Android 15 edge-to-edge: Play warning traced to dependencies; three real
   inset defects fixed (2026-09-11, shipped in 1.0.10; verified on the Tecno
   KF8 2026-09-15 — dark status icons on cream, light on the You tab, tab bar
   clear of the gesture area, sheet scrim reaching the status bar).** Play's
   "deprecated APIs or parameters for edge-to-edge" recommendation on release 32
   lists `Window.get/setStatusBarColor`, `Window.get/setNavigationBarColor` and
   `LAYOUT_IN_DISPLAY_CUTOUT_MODE_{DEFAULT,SHORT_EDGES}`. Disassembling the
   release APK's DEX shows every caller is a library — React Native 0.81
   (`WindowUtilKt`, `StatusBarModule`), react-native-screens
   (`ScreenWindowTraits`), expo-modules-core, AndroidX `activity`/`core`/
   `splashscreen` (Google's own `EdgeToEdge` helpers) and Material — all behind
   `SDK_INT` guards that Play's static scan cannot see; zero references under
   `com.warsh.app`. It is a recommendation with no deadline and cannot be cleared
   at app level while these libraries support Android < 15, so it is accepted.
   Running the release APK on the Android 15 AVD (`Warsh_API_35_16KB`) did find
   real defects, now fixed: (a) `StatusBar style="light"` painted white icons on
   the cream screens — invisible clock/battery everywhere except the You tab;
   root is now `dark` and the You tab flips to `light` while focused; (b) the tab
   bar's fixed `height: 64` discarded React Navigation's bottom inset, so labels
   sat under the gesture pill and, with 3-button navigation, the system buttons
   covered the tabs entirely — `insets.bottom` is added back; (c) none of the 16
   transparent `Modal`s set `navigationBarTranslucent`, so scrims stopped short
   of the status and navigation bars — all now set both, and the three bottom
   sheets that lacked it pad by `insets.bottom`. Verified on the Android 15 AVD in
   gesture and 3-button modes via Metro against production. **Large-screen and
   scaling pass done on emulators (2026-09-12)** — 7.6" fold-in foldable and
   Pixel Tablet AVDs on Android 15, plus the Pixel 7 AVD at "largest" display
   size (540 dpi) and 130 %/200 % font scale, debug build against the local
   staging DB. Three real defects, all fixed and verified in the same run:
   (a) folding, unfolding or entering split screen changed `smallestScreenSize`,
   which was not in the activity's `configChanges`, so Android recreated the
   activity, React Native mounted a fresh root and the learner was thrown out of
   a running lesson onto the Learn tab — `smallestScreenSize` is now handled
   in-process (`AndroidManifest.xml`) and the lesson survives fold → unfold →
   split screen with the layout reflowing; (b) the preview screen's hero art
   kept its full height and the horizontal slide list, the only shrinkable
   child, swallowed the slide title and body on short windows (large display
   size, small phones) — the art now yields the height the copy needs
   (`auth-options.tsx`); (c) an English discover explanation that opens with the
   Arabic word ("هَذَا means 'this'…") was laid out right-to-left by Android's
   first-strong rule, stranding the full stop on the left — the paragraph
   direction now follows the meaning language via a Unicode direction mark
   (`writingDirection` is iOS-only). Observed and accepted: on tablets and in
   split screen the portrait lock letterboxes the app in a centred column with
   Android's own "See and do more" tip (plan §D2, product decision); a font-scale
   or display-size change still recreates the activity, which resets navigation
   (rare mid-lesson, left as is); at 200 % on the folded 884-px width the
   discover beat needs a scroll to reach Next. Not reproduced: one SIGSEGV in
   ART on the first launch after switching to 200 %, gone on every relaunch.
   Emulator notes: fresh AVDs on the Android 17 (API 37) image never reach `adb`
   on this host, so the pass ran on API 35; Metro's file watcher misses edits
   under `app/(app)/lessons/[lessonId]/` and needs a restart per change. Landscape
   remains locked (plan §D2). The fuller plan is
   `Docs/proposals/android-quality-2027-implementation-plan.md`; DEX-optimization
   enforcement begins February 2027. All three fixes ship with the next Play
   upload.
7. **Play Console privacy and deletion URLs confirmed (2026-09-12).** App content →
   Privacy policy holds `https://warsh.app/privacy` (last edited 2026-08-19) and the
   Data safety form's "Delete account URL" holds `https://warsh.app/delete-account`;
   account-creation methods are declared as username+password and OAuth, which
   matches the app. All four public legal routes returned 200 on 2026-09-09. The
   account-level notice "Ensure your apps are registered for Android developer
   verification by Sep 30, 2026" needs no action: the Android developer
   verification page shows `com.warsh.app` **Registered** (2 keys, since
   2026-05-29) and the Identity tab populated from the developer account
   (checked 2026-09-14). The notice is Google's blanket reminder to every
   account.
8. **IAP lifecycle: grace period, account hold and pause are handled in code
   (reviewed 2026-09-12); only the live Play exercise remains.** Backend:
   `mapGoogleSubscriptionState` covers every `subscriptionsv2` state, access is
   `active`/`canceled`/`in_grace` inside the paid period only (Google extends
   `expiryTime` through the grace window), and `on_hold`/`paused`/`pending`
   never grant access. Every RTDN type other than `REVOKED` re-reads the
   snapshot, so `RECOVERED`, `RESTARTED` and `IN_GRACE_PERIOD` need no special
   casing. Gap closed the same day: `refreshLapsedStoreSubscription` only
   re-read rows that still claimed access, so a recovery whose push was dropped
   left an on-hold/paused subscriber locked out until they happened to reach the
   paywall's auto-restore. `/api/subscription/status` now also re-reads
   suspended rows (`includeSuspended`, bounded to that one read), and
   `/api/progress` — which the Learn tab takes its lock banner from — now runs
   the lapsed refresh too, so a missed renewal no longer shows "expired" on the
   Learn tab. Unit-tested in `tests/subscription-refresh.test.ts`. **Learn-tab
   subscription health banners shipped (Pen section 23 approved and built
   2026-09-12).** `components/SubscriptionBanner.tsx` shows one banner for
   `in_grace` (warm, with the date Google stops retrying), `on_hold` (dark
   lock), `paused` (sage) and `pending` (quiet, no CTA); the CTA opens Play's
   subscription page via the deep link shared with Manage subscription
   (`constants/subscription.ts`). On hold/paused the Continue card, journey
   row and Tadabbur card lock and route to Manage subscription, and every
   402 handler (lesson, Tadabbur, Noor) now asks `subscriptionRequiredRoute()`
   so a suspended paying subscriber lands on Manage subscription, not the
   paywall. "expired" is unchanged. Verified on the emulator against the
   staging DB in Urdu RTL for all four states plus the hold → Manage
   subscription routing from the hero and from Noor's 402. Shipped in 1.0.9.
   **Full lifecycle driven from a Play license-tester account on 2026-09-14**
   (emulator `Warsh_API_34`, release APK, production API, tester
   `trywarshapp@gmail.com`, throwaway Warsh account deleted afterwards; every
   state confirmed against Google via `play-diagnostics` and against the Vercel
   RTDN log, not read off the phone):
   - *Grace → hold → recovery.* Buying with "Test card, always approves" and
     then switching the subscription's payment method in the Play Store to
     "always declines" made the 5-minute test renewal fail: `in_grace` RTDN at
     +5 min, `on_hold` at +10 min, each landing within ~5 s and each written to
     the row by push alone (no `refresh=1`). Fixing the card in Play produced
     `RECOVERED` → `active` within a minute, including from a row the admin
     "revoke" action had set to `expired` (the paywall's auto-restore cannot do
     that one: Play's `queryPurchases` never returns an on-hold subscription).
     Server gating on hold: lesson, chat, Tadabbur and audio catalogue 402,
     vocabulary 200. App: grace banner with the retry date, hold banner with
     the hero locked, Noor's 402 lands on Manage subscription showing ON HOLD.
   - *Pause.* "Pause payments" in Play → `paused` at the next renewal, sage
     banner, "Resume in Google Play" deep link → resumed early → `active`.
   - *Plan switch — was broken, fixed.* "Change plan" → "Switch to Yearly"
     failed with `DEVELOPER_ERROR` "Invalid arguments provided to the API"
     before the Play sheet opened. Google only accepts `CHARGE_FULL_PRICE` and
     `WITHOUT_PRORATION` for a base-plan switch *within one subscription*;
     the app sent `WITH_TIME_PRORATION`, so plan switching had never worked.
     `services/iap.ts` now uses `WITHOUT_PRORATION` (3), which is also the
     base plans' Console default. Verified on the rebuilt APK: Play sheet shows
     "first charge will occur on <next billing date>", new token acknowledged,
     row re-keyed to `yearly`, `supersededToken` = the monthly token.
   - *Declined card — wrong copy, fixed.* Play returns `BILLING_UNAVAILABLE`
     for a declined payment; both purchase handlers folded it into "In-app
     purchases are not available on this build". They now say the payment did
     not go through and point at the Play Store payment method.
   - *Cancel* → `canceled`, `willCancel: true`; *expiry* (Google's test-renewal
     cap) → `expired` by RTDN.
   - Observed, by design: while the seven-day trial window is still open a
     suspended store state is masked — `subscriptionStatus` reports `trial`,
     access stays, no banner (`lib/subscription.ts`: nothing cuts the trial
     short). It cannot happen with real 30-day renewals; it only showed here
     because test renewals are five minutes.
   - Observed trap: bursts of API polling from one IP trip Vercel's System
     Mitigations (Security Checkpoint 403) for ~14 min; the app on that IP
     shows "Could not load your subscription" meanwhile.
   Still open: none of the lifecycle. Purchase (monthly and yearly), restore
   after reinstall, acknowledgement, the Noor consumable, cancellation, and expiry
   are all verified on a Play-installed build (2026-08-29). Duplicate-token and
   token-owned-by-another-account protection verified 2026-09-11 against the
   staging DB: a subscription token already linked to account A returns
   `409 conflict` for account B (`lastPurchaseToken` is unique) while A's own retry
   is idempotent; a Noor pack token already in `StorePurchase` returns
   `409 purchase_token_in_use` for another account before any Google call; and a
   token Google attributes to a different obfuscated account id is refused with
   `403 purchase_account_mismatch` (unit-tested for both product types). The pack
   route has no unverified opt-in and fails closed (503) without a service key.

9. **R8 release optimisation shipped in the 1.0.11 build (Workstream A,
   2026-09-16).** `android.enableProguardInReleaseBuilds=true` +
   `enableShrinkResourcesInReleaseBuilds=true` with
   `proguard-android-optimize.txt`. Keep rules (`app/proguard-rules.pro`) are
   limited to what broke or cannot be traced: the whole Expo Kotlin runtime
   (`expo.modules.**` - records are built through kotlin-reflect, and the
   first R8 build rendered every expo-image prop as "Cannot create a record of
   the type 'expo.modules.image.records.ImageTransition?'", so no illustration
   drew), Nitro core (`com.margelo.nitro.**`, JNI-instantiated), Sentry and
   `com.warsh.app.**`; everything else relies on the libraries' consumer rules
   (React Native, Hermes, expo-image/Glide, react-native-iap,
   nitro-google-signin, Play Core, kotlin-reflect). Gradle needed
   `-Xmx4096m -XX:MaxMetaspaceSize=1024m` (R8 + lint-vital exhausted 512 m).
   The Sentry Android Gradle plugin (5.8.0, auto-installation off) uploads the
   mapping to `warsh-mobile`; it needs `SENTRY_AUTH_TOKEN` in the shell (an
   org token created 2026-09-16, stored as a user environment variable on the
   build machine, never in Git), and `verify:release-api-url` now fails any
   bundle without the R8 mapping in `BUNDLE-METADATA/` or without the ProGuard
   UUID in `assets/sentry-debug-meta.properties`. Regression matrix on the
   optimized APK against production (emulator, 2026-09-16): cold/warm launch,
   password login, Google account sheet (Nitro), lesson with illustrations and
   ayah/word audio, exercises, Vocabulary, Noor reply + milestone, Settings,
   subscription screen with live Play prices (react-native-iap), sign-out - no
   `ClassNotFound`/`NoSuchMethod`, no Expo record errors. `start-warsh.ps1` now
   rebuilds when `build.gradle`, `proguard-rules.pro` or `gradle.properties`
   change. Play's report for the uploaded bundle: Obfuscation 75 %, DEX 10.6 MB,
   Optimization/Shrinking not yet computed (open item #1).
10. **Restore Credentials / Zero-Tap Sign-In implemented (Workstream C,
   2026-09-16; Play enforcement April 2027).** Design: a restore key is a FIDO2
   credential the device creates silently after sign-in; Google Backup or a
   device-to-device transfer carries it to the next phone, where the app signs
   the server's challenge on the splash, before routing, and receives an
   ordinary Warsh JWT - nothing about the token is backed up (it stays in
   SecureStore, which does not transfer). Backend: `RestoreCredential` (one row
   per device, `revokedAt` kept for audit) and `RestoreChallenge` (one-time,
   5-minute) tables; `lib/restoreCredential.ts` on `@simplewebauthn/server`
   with rpId `warsh.app` and the calling app as origin
   (`android:apk-key-hash:` of the Play app-signing, upload and debug
   certificates - no Digital Asset Links needed for restore keys);
   `POST /api/auth/restore/register/options` + `/register` (authenticated),
   `POST /api/auth/restore/options` + `/verify` (unauthenticated, rate-limited
   20/10 per minute), `DELETE /api/auth/restore` (sign-out revocation);
   password change and reset revoke every device's key alongside the JWTs;
   account deletion cascades. Unit tests (`tests/restore-credential.test.ts`, a
   software ES256 authenticator): success, challenge replay, expiry, wrong
   purpose/user, unknown key, revoked key, deleted account, wrong challenge,
   unknown signing certificate, cloned-key counter replay, cross-account claim.
   Android: `RestoreCredentialsModule.kt` over Credential Manager 1.6.0
   (cloud key first, documented `E2eeUnavailableException` fallback to a
   device-only key, `NoCredentialException` -> "none");
   `services/restoreCredentials.ts` registers once per device from the app
   layout, attempts the silent restore from `app/index.tsx` with an 8 s cap,
   and `clearSession` revokes server-side then clears the local key (every
   sign-out path - You tab, Settings delete, age-check, dead session - goes
   through it). Verified on staging (debug build, emulator): sign in -> key
   registered (device-only, the AVD has no E2EE backup); wipe SecureStore +
   AsyncStorage, relaunch -> signed in silently on the Learn tab
   (`/api/auth/restore/verify 200`); sign out -> `DELETE` revokes, Block Store
   cleared, next launch stays on onboarding. On production the release APK
   registered a key for the QA account and the account's deletion cascaded it.
   Migration applied to staging and production (`20260916120000`). Still owner
   hardware only: a cloud-backed key and a real device transfer (open item #4).
   Digital Asset Links, a BackupAgent tier and any new screen were not needed
   (silent flow, existing login as fallback), so the Pen gate was not triggered.
11. **Memory thresholds (Workstream B) - local baseline taken, Play data still
   absent (2026-09-16).** Play Console -> Android vitals -> Memory shows "-" for
   anonymous RSS + swap and bitmap P50/P90 (install base too small), so the
   official status stays unverified per the plan. Local profile of the 1.0.11
   optimized APK against production on the API 34 AVD (`/proc/<pid>/status`
   RssAnon + VmSwap, `dumpsys meminfo`): cold launch signed out 106 MB; Learn
   tab 119; Vocabulary 134 (115 after scrolling the list); Noor with a reply
   124; subscription and plans screens 129-130; backgrounded 126; cached after
   `am kill-all` 125. Java heap never exceeded 24 MB and native heap 50 MB, so
   bitmap memory is trivially under 200 MB. Google's thresholds are 2 GB
   foreground / 1 GB background on the 4 GB tier and 200 MB / 400 MB for
   bitmaps in background / cached - Warsh sits at roughly 6 % of them. A
   `Warsh_API_34_4GB` AVD (Pixel 7, 4096 MB, Play Store image) was created for
   repeat runs. Large-screen (D2): the owner's decision to keep portrait locked
   stands and is recorded as final; Play's "remove resizability and orientation
   restrictions" line remains a recommendation with no deadline.

### P1 — content quality and launch polish

1. **Illustration coverage is complete: 920 of 920 published words (2026-09-16).**
   History of how the gap closed, kept for the record. Word images were
   restored on 2026-09-10 by re-running `images:upload` against
   `exports/image-tests-compressed`; it matches a source file to a word by
   `transliteration` and covered 582 words. The remaining 338 have no source file at
   all and render without one, and 47 source files match no word. Decide whether the
   gap is filled, and with what. Checked again 2026-09-14 after the R2 prune: all 582
   links resolve; no earlier bucket generation held an image for any of the 338
   (every old object was a re-encode of a local source). Twelve of the 338 share an
   ASCII slug with a source file for a *different* word (nahar day/river, shay
   tea/thing, alim scholar/painful, …) and are correctly left blank. Three are
   duplicate entries of a word that does have an image — `jā'a` (he came) vs
   `jāʾa` (to come), `qāma` ×2, `ātā` (to give) vs `a'ṭā` (he gave) — and could
   reuse the twin's illustration — done 2026-09-14 on the owner's instruction
   (object copied to the word's own key, all three HEAD 200), so coverage is
   585 of 920. **Owner is drawing the rest (2026-09-14):** the full list — 335
   words, 16 curriculum + 319 Core 500, with an exact filename per word and the
   database id — is `Docs/vocabulary-illustrations-needed.md` (+ `.csv`). When
   the PNGs arrive: compress with `scripts/compress-images.cjs` to the ≤100 KB
   set, upload keyed by the CSV's `word_id` (not by slug matching — two pairs
   share a slug and meaning), HEAD every new URL, then update this count.
   **2026-09-15: the 16 curriculum PNGs arrived** in
   `exports/image-tests/curriculum-chapters-1-5/` and shipped via
   `images:upload --manifest=../Docs/vocabulary-illustrations-needed.csv`
   (the new flag keys on `word_id`; slug matching hit rajā/rajā' three ways).
   All 16 URLs HEAD 200; coverage was then 601 of 920.
   **2026-09-16: Core 500 Sets 1–70 arrived** (201 PNGs, 1254 px, in
   `exports/image-tests/core-500-sets-*/`, gathered into
   `core-500-sets-1-70-src/`), compressed to
   `exports/image-tests-compressed/core-500-sets-1-70/` (all ≤100 KB) and
   shipped the same way. All 201 URLs HEAD 200; coverage was then 802 of 920.
   **2026-09-16 (later): Core 500 Sets 71–100 arrived** (118 PNGs, 1254 px, in
   `exports/image-tests/core-500-sets-71-100/`), compressed to
   `exports/image-tests-compressed/core-500-sets-71-100/` (203 MB → 9 MB, all
   ≤100 KB) and shipped the same way. All 118 URLs HEAD 200; every published
   word now has an illustration — 920 of 920. Nothing remains on this item.
2. **Curriculum rebuild in progress (owner, in Studio).** The owner is
   rebuilding the curriculum chapter by chapter from Chapter 1; Chapters 1–4 are
   done. **Chapter 5 is implemented in isolated staging (2026-09-16)** from
   `Docs/proposals/chapter-05-content-proposal.md`: eight items in the approved
   order (`ch05-l01/l02/l03`, new `ch05-l06`, `ch05-l04`, new `ch05-l07`,
   `ch05-l05`, new `ch05-test`), fixtures validated, Quran/Urdu audits clean,
   36 new catalogue clips generated, every lesson and the 12-question test
   completed on the emulator in English and spot-checked in Urdu. **Promoted to
   production on 2026-09-16** (`content:promote-chapter-five -- --apply`: 4 updates,
   4 creates, learner progress untouched), `content:check` shows 414/414 in sync,
   baseline recorded, and the R2 audio audit reports 3677/3677 clips present, 0
   missing. Chapter 5 is live. Deviations from the
   proposal (file numbering = display order, STANDARD instead of VERB_PATTERN,
   PLACE_ZARF for "destination", six illustrations still owner-owned) are listed
   at the end of the proposal. The same pass fixed `seed.cjs`, which still loaded
   Chapters 3–4 by their pre-rebuild filenames and would have scrambled titles
   against content on any seeded (staging) database. The Chapter 9–72 review
   and the QA content observations above are absorbed into this pass. After each
   Studio session: `content:check` → `content:export` → commit, and regenerate
   audio for any edited Arabic (`audio:prebuild-catalog -- --from-db`).
   **Studio editor redesign smoke-tested (2026-10-08).** The Curriculum tab is now an
   overview table (all chapters, status, card/exercise counts) that opens a focused
   lesson editor: outline plus editing pane side by side, live learner preview,
   Content/English/Urdu/Media field tabs, audio status line, sticky save bar. Smoke
   test on Ch 1 L2–L3: open, edit, preview, validate, save and export all work, and
   Ch 1 L3 exercises 6–8 were corrected through it (matching pairs, Urdu
   consistency, answer-leaking gloss). Three defects found and fixed: save took
   2.5–3 min (the exercise-ID check loaded every lesson's content; now an indexed
   SQL lookup, ~2 s), the JSON view ignored unsaved Builder edits, and Matching
   left-column Urdu and the True/False example sentence had no form fields.
      Other exercise types may still lack fields; add them as found. **Verified on
   production (2026-10-08, `api.warsh.app`):** the fixes are live, a lesson save now
   takes ~1 s, the JSON view reflects unsaved edits, and opening a card no longer
   shows "Unsaved changes" (that was a `next dev` StrictMode quirk only). The Studio
   curriculum editor is done and ready for content editing.
3. **Token reconciliation done (2026-09-12).** Every colour literal outside
   `constants/theme.ts` is gone: 30 `rgba()`/hex values across 20 files now route
   through a new role-named `WarshAlpha` set (scrims, gold washes, on-navy tints,
   sage/warning tints) or the palette. Modal scrims are unified at ink 60% (spec-11
   §5.6) and bottom sheets at ink 45%. Six styles used `fontFamily: "Inter"`, a
   name that is not registered with `expo-font` (only `Inter-Regular/SemiBold/Bold`
   are), so they were silently falling back to the system font on Android — the
   Learn stat labels, the desktop-web greeting and the web sidebar; all font
   families now come from `Fonts`. Only the crash screen's `monospace` remains, by
   design.
4. **One commitment moment — shipped 2026-09-12 (Pen section 22, Option A,
   owner-approved).** The onboarding checklist's "Set a daily goal" (minutes/day)
   and the post-streak "Choose your streak goal" (days) were two commitments to two
   numbers, and the first was hollow: `dailyGoalMet` is `todayProgress >= 1`
   whatever the minutes said. Now there is one screen, `streak-commitment.tsx`
   ("Make your commitment"): the daily unit is shown as fixed information ("One
   lesson · about 10 minutes", `constants/commitment.ts`) and the learner picks
   only `streakGoalDays` (3/7/14/30). Reached from checklist step 3 (renamed,
   opens the screen directly; done = server `streakGoalDays != null`, replacing
   the local "goal touched" flag) and, as a fallback, once after a streak
   celebration for anyone with no goal on the server, with "Maybe later"
   (`warsh_commitment_prompt_shown_<userId>` guarantees it is never shown twice).
   Settings collapsed to one "Commitment" section (informational daily-unit row +
   streak-days picker); the Today card reads "1 lesson · about 10 min".
   `updateUserProfile` no longer accepts `dailyGoalMinutes`; the column and the
   `/api/progress` field stay so 1.0.8 clients keep working, and `PATCH
   /api/users/me` still validates it for them. Analytics: `commitment_set`
   `{days, source: checklist|celebration|settings}`. Streak-risk reminder copy is
   unchanged. Verified on the emulator against the local staging DB in English and
   Urdu: checklist → screen → step done; Today card; Settings; celebration →
   "Maybe later" → no second prompt.
5. **Lesson pass/fail is enforced server-side; pass mark is 70% (owner decision
   2026-09-11).** The client sends one boolean per answerable exercise in
   `exerciseResults`; `lib/lessonScoring.ts` computes score and pass/fail
   (`LESSON_PASS_PERCENT = 70`, `requiredCorrect = ceil(0.7 × totalScored)` —
   the same shape `lib/chapterTests.ts` already used), so a client-sent score is
   never trusted. Originally shipped 2026-08-26 (`3979af2`) with a fixed 3-wrong
   cutoff; switched to a percentage so 5- and 15-exercise lessons are held to the
   same standard. `SHADOW_REPEAT` / `SPOKEN_PHRASES` are excluded, and a lesson
   with no scored exercises cannot fail. On fail the route returns
   `passed: false` with `correctCount`, `totalScored`, `requiredCorrect`; no
   progress row, XP, streak or daily-goal credit is written (chapter tests
   additionally record `attempts`), so the chapter stays locked via
   `lib/course.ts`. XP stays at zero until the lesson is actually passed — a failed
   attempt banks nothing. The app shows the retry screen (Pen "Lesson Retry ·
   Proposed Redesign") with the server's `requiredCorrect` and restarts the lesson
   from the beginning. Unit-tested in `tests/lessonScoring.test.ts`.

### Later

- 13-line Indo-Pak Mushaf layout (owner decision 2026-10-09: other priorities first;
  it stays listed as "Coming soon" in Reading settings)
- iOS/App Store release
- Automatic pronunciation scoring
- Persistent Noor memory
- Social profiles, leaderboards, or family accounts

Rate limiting is stored in Postgres (2026-10-03). `lib/rateLimit.ts` upserts one
`RateLimitBucket` row per key (fixed window, one atomic statement per hit), replacing
the Upstash Redis limiter that went live 2026-09-15. Login, register,
forgot/reset-password, Google sign-in/link, restore, Noor burst and the admin session
route all share it. A database error logs and degrades to the in-process limiter
rather than failing open; `RATE_LIMIT_STORE=memory` forces that limiter (tests).
Migration `20261003120000_rate_limit_bucket` is applied to production and the
limiter is live (2026-10-04: 10 bad logins returned 401, the 11th 429). The
`warsh-rate-limit` Upstash resource and its `KV_*` / `REDIS_URL` env vars are
deleted from the `warsh` Vercel project.

`/api/chat` joined it on 2026-09-16 (`068508b`) with a burst limit distinct
from the daily quota: 15 messages/min per user and 60/min per IP, checked
before body parsing and any database or OpenAI work. The daily quota bounds
how many calls one account sends to OpenAI per day; nothing had bounded how
fast they arrived, so a credit-pack holder or a script minting throwaway
accounts could saturate the OpenAI concurrency for everyone. The per-IP
ceiling is loose on purpose because Pakistani carriers put many users behind
one CGNAT address. The response is `429` with code `rate_limited`, not the
quota's `too_many_requests`, and the chat screen shows a "too quickly" error
for it instead of the buy-credits modal (an app-side change, so installed
builds before the next release show the modal on a burst — rare, since the
client awaits each reply). Verified on production after deploy with a
throwaway account (deleted afterwards): 15 × `400` then `429 rate_limited`
with `Retry-After: 10`. `tests/noor-burst-limit.test.ts` covers both keys.

## Current risks

- **Content risk:** fixture validation proves structure, not scholarly or
  pedagogical correctness.
- **Store risk:** repository code cannot establish current Google Play approval or
  sandbox-product availability.
- **IAP risk:** purchase, restore, acknowledgement, consumable and
  cancellation/expiry are verified end to end on a Play-installed build
  (2026-08-29). What remains is refunded *subscriptions*, which keep entitlement
  until the next lazy refresh. The trial is 30 days of full access; Chapter 1
  completion is not a paywall trigger.
- **Config-value risk:** production environment variables are consumed with no
  validation in several places, and a bad value can disable a control silently
  rather than fail loudly. `AI_DAILY_MESSAGE_LIMIT` held a non-numeric value and
  removed the daily Noor cap entirely for every user, undetected, until it was
  exercised on device on 2026-08-29. **Numeric parsing audited 2026-09-12:** the
  backend reads exactly two numeric variables, `AI_DAILY_MESSAGE_LIMIT` and
  `DATABASE_POOL_MAX`; both now go through `lib/env.ts` `readIntEnv`, which
  rejects anything that is not an integer inside a documented range, falls back
  to the default and logs the variable name (never its value). The same NaN
  path in three query-param parses (`/api/vocabulary/words` page,
  `/api/vocabulary/my-words` limit/offset) is closed by `parseIntParam`. Every
  boolean flag (`ALLOW_UNAUTHENTICATED_ADMIN`, `ALLOW_UNVERIFIED_PURCHASES`,
  `ALLOW_UNAUTHENTICATED_WEBHOOK`, `DEV_UNLOCK_ALL`) compares strictly against
  `"true"` and fails closed. What remains unvalidated is string values (model
  ids, URLs, keys), which only the production probe can catch. The Noor outage
  found on 2026-09-10 was the same class of fault: production `OPENAI_MODEL` held a
  model id OpenAI answers with `400 invalid model ID`, and because a bad model is
  indistinguishable from a bad key from outside, it read for a month as a key
  problem. Every Vercel production variable is sensitivity-flagged and cannot be
  read back, so a wrong value can only be found by exercising the path.
- **Local-environment risk:** `warsh-backend/.env` `DATABASE_URL` points at the
  **production** Neon database, not a local or staging one. Any command run from
  that directory that writes — `npm run db:seed` above all — writes to production.
  Verify what a script targets before running it.
- **Duplicate deployment removed (2026-09-12).** The personal `umarbinakbarali`
  Vercel account used to hold a second `warsh` project building this repository
  with Cron Jobs enabled; its nightly runs failed `P1000` on stale database
  credentials, reached Sentry, and checked in under the shared
  `apicronreset-streaks` monitor slug, so the canonical job's health was
  unreadable there. The owner deleted that project. Verified in Sentry the same
  day: the last event tagged `-umarbinakbarali.vercel.app` is from 2026-09-08,
  the monitor has three consecutive `Okay` check-ins from `api.warsh.app`
  (2026-09-09 to 2026-09-11) and its "Cron failure" issue auto-resolved; the
  three duplicate-origin `PrismaClientKnownRequestError` issues were resolved by
  hand. The monitor now reflects production alone. Production is
  `warshapp-projects`; the Vercel CLI and browser session both authenticate as
  `warshapp`, which cannot see the personal account.
- **Deploy-drift risk:** `vercel --prod` ships the working tree, not `git HEAD`, so
  any uncommitted local edit reaches production silently. This happened on
  2026-08-29 with the `lib/openai.ts` fix.
- **Cron reliability risk:** Neon suspends its compute overnight, so the 04:00/05:00
  PKT crons can hit a sleeping database and die with `P1000`. Half of August's
  streak resets never ran. Since 2026-10-22 a missed night no longer skews
  streaks: `resolveMissedStreakDays` (`lib/streak.ts`) counts every missed day,
  spending one freeze per day or resetting, so the next run lands where nightly
  runs would have; the lesson path does the same. Each cron write is matched on
  the row it read, so a lesson finished between 04:00 PKT and the run is no
  longer overwritten (`skipped` in the response).
- **Asset risk (closed 2026-09-16):** illustration coverage is 920 of 920
  published words. The owner drew the remaining 335 (16 curriculum + 319 Core
  500) across 2026-09-15/16; each batch was compressed and uploaded keyed by
  `word_id` from `Docs/vocabulary-illustrations-needed.csv`.
- **Media-key risk:** `audio/words/{id}` and `images/words/{id}` are keyed by
  `VocabularyWord.id`, which `prisma/seed.cjs` changes on every run. A seed against
  production therefore silently unlinks every word's audio and image even when the
  objects themselves survive, and strands them in R2. 3,634 such objects were pruned
  on 2026-09-10. Re-link with `images:upload` and `audio:prebuild-catalog:db`.
- **Rate-limit risk:** Noor limits rely on database message counting; acceptable at
  current scale but should be measured under load.
- **Secret-exposure risk:** the repo is public, and this has surfaced at least two
  real leaked secrets over the project's history — treat any credential ever
  committed as compromised on discovery, even after the file is untracked.

## Update rule

Keep this document short and current:

1. Record only evidence-backed status.
2. Do not append implementation diaries. A completed item is removed from the queue,
   not narrated — Git history holds the detail.
3. Label external service state as needing live verification when it has not been
   checked in the current work.
4. Update this file in the same change whenever an active priority is completed or
   materially changed.
