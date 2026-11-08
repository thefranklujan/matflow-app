# MatFlow security, data-integrity and payment-path audit

Repo: `/Users/franklujan/Crafted & Company/Code/matflow-app`, branch `codex/matflow-academy-readiness` (HEAD 0c3856c), compared with production `main` at 5f64206 (12 commits behind).
Date: 2026-11-08. Method: read-only code review plus local `npm audit`, `npm run lint` and `tsc`. No server was started, no test suite was run, nothing remote was touched.
Scope key: **Both** means the code is the same in production and on the branch. **Prod** means production only (fixed on the branch). **Branch** means it was introduced on the branch.

None of the findings below came from a live exploit. Each one is traced through the code with line references. The items marked "verify" still need a request-level test against a preview deployment.

---

## Findings ranked by severity

| # | Sev | Area | Finding | Scope | One-line fix |
|---|---|---|---|---|---|
| C1 | **Critical** | Platform admin / auth | Platform admin is decided only by the `email` claim in the session, and anyone can register a Student account with any email (no verification). Signing up as `matflow@craftedsystems.io` (or any address in `PLATFORM_ADMIN_EMAILS`) gives full `/platform` power: impersonate any gym, export any academy, delete gyms or students, send campaigns. | Both | Grant platform admin through a server-side flag on a verified identity (a DB column such as `Member.isPlatformAdmin` or a separate table, matched by id rather than email), and add email verification. |
| C2 | **Critical** | Impersonation | `POST /api/platform/{impersonate,impersonate-student,demo-mode}/exit` have no session check. They mint an **admin** session for the first Member whose email equals a cookie the client sets (`view_gym_origin`, `view_student_origin`, `demo_mode_origin`). Anyone who knows a member's email can take over that account, and the result is admin of that member's gym. Middleware only checks that a `matflow-session` cookie exists, and any value passes. | Both | Store the origin admin id in a signed JWT claim (not a raw cookie), require a valid current session whose `impersonatorId` matches, and restore by id. |
| C3 | **Critical** | Account takeover | `registerMember` (`POST /api/auth/join`) overwrites the existing Student's `passwordHash` with whatever password the caller submits, before any check. This lets anyone take over any student account by email, including one that already has an active membership (the "already active" error is thrown *after* the overwrite). For an owner email it creates a Student with the attacker's password, which feeds C1 and breaks the owner's password reset. | Both | Never update credentials on an existing identity from an unauthenticated route. If the email exists, require sign-in (use the join-session flow). |
| H1 | **High** | Tenant isolation | `/app/leaderboard` (any member) and the whole legacy `/members/*` portal read across **all gyms**: other academies' member names, belt ranks, attendance, competition results, goals, announcements, schedules, events, commitments and published videos. | Both | Add `gymId` to every query in `src/app/app/leaderboard/page.tsx` and `src/app/members/**`, or delete `/members/*` and redirect it to `/student` or `/app`. |
| H2 | **High** | Crons | `/api/cron/*` is not in the middleware `publicPaths`. Vercel Cron sends no cookie, so both jobs (trial-expiring emails, class reminders) are redirected to `/sign-in` and never run. | Both | Add `"/api/cron"` to `publicPaths`. The routes already check `CRON_SECRET`. |
| H3 | **High** | Email compliance | The unsubscribe link and the open/click tracking signatures never verify: the signature is computed over the URL-encoded email, but the check uses the decoded value. Every unsubscribe returns 403. One-click `List-Unsubscribe-Post` hits a GET-only route (405). Campaigns go to scraped Google-Maps leads and all students with no postal address in the footer. | Both | Sign and verify the same (decoded) value, add a `POST` handler, add a physical address, and pause `campaigns/[id]/send` until this is fixed. |
| H4 | **High** | Auth hardening | There is no rate limiting anywhere: login (6-character minimum password, bcrypt cost 10), forgot-password (sends real email), join and student-signup (send welcome emails to any address), leads, kiosk and drop-in. | Both | Add Vercel Firewall rate-limit rules or an Upstash limiter on `/api/auth/*`, `/api/leads`, `/api/kiosk/*` and `/api/dropin/*`, and raise the minimum password to 10 or more. |
| H5 | **High** | Sessions | Sessions are 7-day stateless JWTs with role, gymId and memberId baked in. There is no revocation: logout only deletes the cookie, a password reset leaves old sessions valid, a removed or deactivated member keeps gym access (`requireMember` does not re-check the Member row), and account deletion does not kill tokens. `/api/auth/token` hands the raw JWT to page JavaScript, so any XSS becomes a 7-day token theft. | Both | Add a `sessionVersion` (or a sessions table) checked in `getSession`, bump it on reset, logout-all and delete, re-read Member `active` in `requireMember`, and shorten the token TTL with refresh. |
| H6 | **High** (verify) | Platform admin | All 18 `/platform/**` pages rely on the layout-only guard in `src/app/platform/layout.tsx`. Only `gyms/page.tsx` and `gyms/[id]/page.tsx` check again. Next.js warns that layout checks can be skipped on partial (RSC) renders. `platform/students`, `sales`, `nominations` and `campaigns/[id]` query Prisma directly. | Both | Call a shared `requirePlatformAdmin()` inside every platform page (and move the check into middleware). |
| H7 | **High** | Dependencies | `npm audit` (prod): 15 vulnerabilities (3 critical, 11 high, 1 moderate). They include next 15.5.22 (image-optimizer RCE via SVG/AVIF, cache poisoning, Server Actions DoS) and @capacitor/ios and @capacitor/android 8.3.1 (GHSA-rvm3-566m-v7fv, remote content at the app origin). | Both | Upgrade next to ≥15.5.28 and Capacitor to ≥8.3.5, rebuild the native shells, then re-run the audit. |
| M1 | Medium | Stripe | No processed-event store (the gate document's `StripeWebhookEvent` is still Missing). The bigger risk is that reconcile writes the status of *whichever* subscription the event names: a late or retried `customer.subscription.deleted` for an old subscription after a resubscribe marks a paying gym `canceled` and locks it out. | Both | Add `Gym.stripeSubscriptionId` and ignore events for non-current subscriptions (or reconcile from a list of the customer's subscriptions), and add the `StripeWebhookEvent` table. |
| M2 | Medium | Stripe | `past_due` (the first failed renewal) locks the owner out at once, although Stripe keeps retrying for days. A Stripe-side `trialing` subscription gets `trialEndsAt=null` from reconcile, and `deriveEntitlement` then treats it as an **expired** trial. | Both | Keep a grace period for `past_due`, and treat `trialing` with a `stripePriceId` as active-trial whether or not `trialEndsAt` is set. |
| M3 | Medium | Observability | No error reporting (no Sentry etc.). The billing route's `catch {}` blocks swallow Stripe errors **without logging**. A webhook with a blank `STRIPE_SECRET_KEY` returns 400 "Invalid signature". If Checkout broke, the founder would see nothing. | Both | Add Sentry (or Vercel log drains plus alerts), log the sanitized error in every Stripe catch, and alert on webhook non-2xx. |
| M4 | Medium | Tenant isolation | `POST /api/admin/attendance` inserts attendance for any `memberIds` in the body without checking that they belong to the caller's gym. `Attendance` has no Gym FK, so these become cross-tenant orphan rows. | Both | Filter `memberIds` with `member.findMany({where:{id:{in}, gymId}})` before `createMany`, and add an `Attendance.gym` relation. |
| M5 | Medium | Data integrity | Hard deletes cascade legal records: deleting a member (admin `members/[id]` DELETE, `student/leave-gym`, `account-delete`) deletes that member's **waiver signatures**, belt history and attendance. Platform gym delete wipes the whole academy. Waivers and belt history should outlive a membership. | Both | Soft-delete Members (an `active=false` or `deletedAt` column), change `WaiverSignature.member` to `SetNull`, and require an export before a gym delete. |
| M6 | Medium | Auth | Login and forgot-password use `member.findFirst` by email across all gyms (`Member.email` is unique only per gym), so a person in two gyms gets a nondeterministic account. Admin role is computed as "the oldest Member of the gym", so if the owner's row is deleted, the next member becomes admin. | Both | Add an explicit `Member.role` (owner, staff, member) and resolve login to a specific membership. |
| M7 | Medium | Headers | No Content-Security-Policy. The other headers are good (HSTS preload, XFO DENY, nosniff, Referrer-Policy). The campaign preview `<iframe srcDoc>` has no `sandbox`. | Both | Add a CSP (start report-only) and put `sandbox=""` on the srcDoc iframes. |
| M8 | Medium | Upload | `/api/upload` checks the client-declared MIME type but keeps the client's file extension, and Vercel Blob infers the content type from the extension. A `.html` or `.svg` file declared as `image/png` is served as active content from the public blob host. | Both | Derive the extension from the validated MIME type, pass `contentType` explicitly, and check magic bytes. |
| M9 | Medium | Native | Production `capacitor.config.ts` has `webContentsDebuggingEnabled: true` (iOS and Android). The session JWT is persisted in Capacitor Preferences in plaintext. | Both | Set debugging to false for release builds, and store the token in Keychain or Keystore (secure-storage plugin). |
| L1 | Low | Auth | The public `POST /api/auth/setup` creates "Demo Gym" when the DB is empty and otherwise discloses the first gym's id and name. | Both | Delete the route. |
| L2 | Low | Auth | Reset and session tokens share one HS256 secret with no `typ`/`aud`. `/api/auth/restore` will set any validly signed JWT (including a reset token) as the session cookie. | Both | Add `aud` claims (`session` or `reset`) and check them in `getSession`, `restore` and `reset`. |
| L3 | Low | Auth | forgot-password logs email addresses and lookup results to Vercel logs. Response timing differs between existing and missing accounts. The 409 `EMAIL_TAKEN` on register enumerates accounts. | Both | Drop the PII logs and send the email off the request path. |
| L4 | Low | Tracking | `tracking-sig.ts` falls back to the literal key `matflow-tracking-default-key`, compares without constant time, and truncates the HMAC to 64 bits. | Both | Require `TRACKING_HMAC_SECRET` in production and use `timingSafeEqual`. |
| L5 | Low | Stripe | The checkout idempotency key is bucketed in 30 s windows, so two clicks straddling a boundary can create two open sessions (layer 4 only catches sequential clicks). A `checkout.session.completed` for a deleted gym throws P2025, which leads to a 500 and retries for 3 days. | Both | Key on `gymId:plan`, add a short DB lock, and no-op when the gym is missing. |
| L6 | Low | Stripe | The price allow-list falls back to `NEXT_PUBLIC_STRIPE_*_PRICE_ID`, which is inlined at build time, so a runtime env change does not take effect until a redeploy, and test and live IDs could diverge between server and client. | Both | Use only server `STRIPE_*_PRICE_ID` and pass the plan display data from the server. |
| L7 | Low | Abuse | `/api/leads` has no captcha or field-length limits and returns a gym-existence oracle. Kiosk check-in codes are never issued (the feature is dead), but if any exist they can be brute-forced. Community "first 3 nominators become mods" is Sybil-able with free accounts. Unlimited 30-day trials, because email is unverified. | Both | Add a captcha or honeypot plus limits, remove the kiosk until codes are issued, and require email verification. |
| L8 | Low | Schema | `Gym.stripeCustomerId` is not unique. Several gym-scoped tables (Attendance, BeltProgress, ScheduleCommitment, TechniqueProgress, CompetitionResult, PersonalGoal) carry `gymId` with no FK. There is no migration history (`db push` plus a hand-written `PENDING_MIGRATION_2026-06-08.sql`). `ActivityLog` writes with `gymId:"platform"` violate its FK and fail silently. | Both | Add a unique index on `stripeCustomerId`, add Gym FKs, adopt `prisma migrate`, and give platform events their own table. |
| L9 | Low | Hygiene | `dev.db` is committed (an empty SQLite file from the old merch store with 6 empty tables, no data). Lint passes. `tsc` reports 2 errors, both in test files. | Both | `git rm dev.db` and add `*.db` to `.gitignore`. Fix the two test type errors. |

Fixed or improved on the branch, so production only: the destructive nomination auto-claim in `registerGymOwner` (deleted same-name communities on signup), the video `embedUrl` scheme validation (`safe-url.ts`), the student membership re-verification (`student-membership.ts`), and the owner export. Production still has the old auto-claim until the branch merges (Prod-only data-loss risk on every owner signup whose gym name matches a community).

---

## 1. Authentication

Files: `src/lib/local-auth.ts`, `src/lib/auth.ts`, `src/lib/jwt-secret.ts`, `src/app/api/auth/**`.

- **Hashing**: bcryptjs cost 10 (`local-auth.ts:122,200,365`). That is acceptable, though 12 is the modern default. The minimum password is 6 characters for owners (`owner-registration.ts:8`), join and student-signup (`join/route.ts:22`, `student-signup/route.ts:16`) and reset (`reset-password/route.ts:21`). There is a 200-character maximum for owners only.
- **JWT**: jose HS256, 7-day expiry (`local-auth.ts:29-31`). `jwtVerify` with a symmetric key accepts only HS* algorithms, so there is no algorithm confusion. There is no `iss`, `aud` or `typ` claim (L2). The secret fails closed in production when unset (`jwt-secret.ts:10-25`), which is good.
- **Cookie**: `matflow-session`, httpOnly, `secure` in production, SameSite=Lax, 7 days (`local-auth.ts:34-40`). Lax plus JSON POST routes means classic CSRF is blocked by the browser's SameSite handling. The impersonation helper cookies (`view_gym_origin` and the others) are not marked `secure` and are trusted for authentication (C2).
- **Revocation**: none (H5). `logout/route.ts:6-8` only deletes the cookie. `reset-password` does not invalidate sessions. The role is fixed in the token until expiry. `requireMember` (`auth.ts:58-70`) trusts the token's gymId and memberId without re-reading the Member row. The branch's `requireStudentMembership` does re-verify, but only for the new student-academy routes.
- **Role model**: admin means "the oldest Member row in the gym" (`local-auth.ts:435-445`, the same rule in `account-delete/route.ts:40-44`, `impersonate/[gymId]/route.ts:22-31` and `cron/trial-expiring`) (M6).
- **Reset tokens**: a JWT signed with the session secret, expiring in 1 hour, with `purpose:"password-reset"` and `hp` = the first 20 characters of the current bcrypt hash (`forgot-password/route.ts:63-71`). That is single-use in practice, because a new hash gets a new salt. The `hp` value exposes only the bcrypt version, cost and 13 salt characters, not hash output. Entropy is fine (an HMAC signature). It is delivered as a URL query string, so watch Referrer-Policy (it is `strict-origin-when-cross-origin`, which is fine).
- **Enumeration**: forgot-password always returns success, but it logs email and found/not-found (`forgot-password/route.ts:25,41-47,58,62`) and awaits the send only for existing accounts (a timing oracle). Register returns 409 `EMAIL_TAKEN` (L3).
- **Rate limiting**: none anywhere in `src`. There is no limiter, no captcha and no lockout (H4).
- **`setup`** (`setup/route.ts:6-14`): public, because `/api/auth` is in `publicPaths`. `ensureDefaults()` (`local-auth.ts:454-466`) creates "Demo Gym" if the DB has no gyms and otherwise returns the first gym's id and name. Anyone can call it (L1).
- **`token`** (`token/route.ts:16-25`): returns the raw httpOnly JWT to JavaScript for the native shell, which defeats httpOnly (H5).
- **`restore`** (`restore/route.ts:16-37`): sets any JWT that passes `jwtVerify` as the session. It does no audience check (L2).
- **`join`**: password overwrite and account takeover (C3). The order in `registerMember` is: `student.findUnique` by email, then `student.update({passwordHash})` (`local-auth.ts:218-226`), then the capacity transaction, which may throw "You already have an active account" (`local-auth.ts:240-242`). The overwrite has already been committed when that error fires. It sends a welcome email to any address (`join/route.ts:67`).
- **`student-signup`**: `registerStudent` checks only the `Student` table (`local-auth.ts:357-360`), so an email that exists only as a Member (owners, platform admins) can be registered by anyone (C1).
- **`account-delete`** (`account-delete/route.ts:58-64`): hard-deletes every Member row for the student across all gyms, then the Student. The cascades remove attendance, belt history, waiver signatures, commitments, goals, competition results and technique progress (Member), plus training sessions, plans, nominations, group memberships, posts, comments, likes and reports (Student) (M5).
- **`join-session`**: correctly requires a session, reuses the identity and runs under the capacity lock.
- **`session`** (`session/route.ts:56`): uses a *different* default admin list than `login` (`login/route.ts:20` defaults to empty). The fallback lists are inconsistent across about 20 files: some include `franklujan@gmail.com` and some do not.

## 2. Tenant isolation

API routes under `src/app/api/**` (about 120). The common pattern in `[id]` routes is correct: they `findFirst({where:{id, gymId}})` and then mutate `where:{id}`. I verified this for announcements, competitions, events, instructors, leads, schedule, videos, members, promote, techniques, `dropins/[id]/convert`, `requests/[id]/approve` and reject, categories, products, orders, `inventory/[id]` (via `product.gymId`), `members/goals/[id]` (gymId plus memberId), `notifications/[id]/read` (externalId), `student/requests/[id]` (studentId), `student/switch-gym/[gymId]` (active Member), and `student/academy/[gymId]/**` (`requireStudentMembershipForGym`). The check-then-act gap is not exploitable, because ids are cuid and ownership is checked first.

**Unscoped queries found:**

| Location | Query | Impact |
|---|---|---|
| `src/app/api/admin/attendance/route.ts:62-71` | `attendance.createMany` with body `memberIds`, not validated against the gym | Cross-tenant writes and orphan rows (M4) |
| `src/app/app/leaderboard/page.tsx:96-108, 134-137, ~168 (competitionResult where date only), 218-224 (personalGoal)` | `groupBy` / `findMany` with only a date filter, then `member.findMany({id in})` | Every member sees the top 20 across **all gyms**: names, belts, competition results, goals (H1) |
| `src/app/members/page.tsx:40-46` | `announcement.findMany` with no where; `classSchedule.findMany({active, dayOfWeek})` | Other gyms' announcements and schedules (H1) |
| `src/app/members/calendar/page.tsx:21-58` | classSchedule, event, attendance (with `member` names), scheduleCommitment, none scoped by gym | Cross-gym member names and attendance (H1) |
| `src/app/members/schedule/page.tsx:26`, `members/videos/page.tsx:33`, `members/leaderboard/page.tsx:96-147` | `where` has no gymId | Other gyms' schedules and **published videos** (paid content), and a cross-gym leaderboard (H1) |
| `src/app/members/attendance/page.tsx:27` | `count({memberId})` | Fine (the member's own records) |
| `src/app/api/upload/route.ts` | Global `products/` namespace in Blob, no gym prefix | Not a read leak, but no tenant attribution |
| `src/app/api/admin/database/route.ts:131,147` | `gymDatabase.create({data: body})` / `update({data: fields})` mass assignment | Platform-admin only. Low |
| `student/community/*` | Lookup by `postId`, then a membership or mod check | Correct |
| `student/nominate/route.ts:41-60` | Bootstrap count, then upsert, not atomic | Race lets more than 3 auto-mods appear (L7) |

`/members/*` is protected only by `members/layout.tsx` (any session) plus `requireMember` (any gym context). Any student who has joined any gym can read the whole platform's data there.

Owner-entitlement gating: about 20 owner routes use `requireOwnerAccess` or `requirePlan`. These still use plain `requireAdmin`, so they keep working for locked-out (expired or canceled) owners: `admin/members/[id]` PUT and DELETE, `/api/upload`, products, categories, orders, inventory and admin settings. That is revenue leakage, not a security hole, and is partly deliberate (settings and billing must stay reachable).

## 3. Platform admin

- **How it is decided**: `session.email` is checked against `PLATFORM_ADMIN_EMAILS`. The code is copy-pasted in about 20 files with different fallbacks, for example `platform/layout.tsx:6-15`, `impersonate/[gymId]/route.ts:8-17` (fallback includes `franklujan@gmail.com`), `campaigns/[id]/send/route.ts:8-21`, and `admin/database/route.ts:7-17`. The email in the session comes from whichever account the person signed in to, and there is no email verification anywhere (C1).
- **Exploit chain C1**: `POST /api/auth/student-signup {email:"matflow@craftedsystems.io",...}` (if no Student row with that email exists yet), or `POST /api/auth/join` with that email to overwrite one (C3). The result is a session whose `email` is a platform-admin address, which grants `/platform`, `/api/platform/*`, `/api/admin/database` and `/api/admin/approve-gyms`.
- **Impersonation** (`impersonate/[gymId]`): creates an admin session for the gym's oldest member. It writes **no ActivityLog entry** and has no expiry beyond 7 days. The exit routes are the C2 vulnerability (`impersonate/exit/route.ts:8-36`, `impersonate-student/exit/route.ts:8-36`, `demo-mode/exit/route.ts:8-37`). They never call `getSession` and trust a client-settable cookie.
- **demo-mode/enter**: auto-creates a "MatFlow Sample Gym" with status `active`. That is fine, but a student can join it by slug.
- **Broadcast** (`broadcast/route.ts:21-30`): writes an in-app Announcement to **every** gym. It sends no email, has no confirmation and no undo.
- **Campaigns send** (`campaigns/[id]/send/route.ts:23-66,97-150`): sends **real email through Resend** to `all_students` (every Student), `all_admins`, or `gymDatabase` leads (scraped Google Maps gyms), up to 1000 per call, serially inside one request (timeout risk), from `frank@mymatflow.com`. Guards: platform admin, unsubscribe list, a per-campaign already-sent set, and test mode to `franklujan@gmail.com`. Because of H3 nobody can actually unsubscribe, and the footer claims "your gym is listed on Google" even to students. There is no postal address (CAN-SPAM).
- **gyms/[gymId]/export** (Branch): platform-only, logs `data_exported`, never cached. Fine, apart from C1 and C2.
- **gyms/[gymId] DELETE**: hard-deletes the gym with a full cascade (M5).
- **nominations/claim** (Branch): requires explicit ids and a target, and no longer deletes anything. Good.
- **students/[studentId] DELETE**: hard delete with a cascade.
- **Tracking** (`track/open`, `track/click`, `unsubscribe`, `lib/tracking-sig.ts`): click redirects are HMAC-bound to the URL, so they are not an open redirect. But the sign and verify mismatch makes every check fail. Reproduced locally: the value signed is `encodeURIComponent(email)` (`send/route.ts:69-78`), while the value verified is `searchParams.get("e")`, which is decoded (`unsubscribe/route.ts:9-16`). Result: `frank@x.com false` (H3). The secret also falls back to a literal key (L4).

## 4. Stripe path

- **Signature**: raw body, `constructEvent`, default tolerance (`webhooks/stripe/route.ts:25-37`). Correct. If `STRIPE_SECRET_KEY` is blank, `getStripe()` throws inside the try and the route answers 400 "Invalid signature", which is misleading. Stripe retries and eventually disables the endpoint. Nothing is logged.
- **Idempotency**: there is no event table (gate §6 "Missing"). Handlers write a terminal state, so a replay of the *same* event is harmless.
- **Tenant resolution** (`subscription-reconcile.ts:42-84`): uses metadata `gymId` first, then a unique customer match, refuses when ambiguous, and re-reads the subscription. Good design. The gap is M1: the gym's status is overwritten by whichever subscription id the event carries, and there is no `Gym.stripeSubscriptionId` to tell current from stale. `Gym.stripeCustomerId` has no unique index (L8).
- **Status mapping** (`entitlements.ts:95-172`): active plus a known price grants access. An unknown price grants Basic and is flagged. `past_due`, `unpaid`, `incomplete` and `paused` lock the owner out (M2). Both spellings, `canceled` and `cancelled`, lock. `free` is grandfathered at Basic. Reconcile sets `trialEndsAt:null` for `trialing` (`subscription-reconcile.ts:123-131`), and `deriveEntitlement` treats `trialing` without a future `trialEndsAt` as expired (M2). This is latent today, because Checkout sets no `trial_period_days`.
- **Checkout** (`billing/route.ts`): requires an admin, maps a plan key to a price on the server (it never trusts a client price), and blocks duplicates with five layers. Every Stripe failure returns 502 and **logs nothing** (`billing/route.ts:102-104,119-121,134-136,147-155`) (M3). The 30-second idempotency bucket is L5. The portal requires a stored customer.
- **Blank key in production**: checkout and portal return 502 "temporarily unavailable" and the webhook returns 400. The app keeps working on in-app trials, and nobody is told.
- **Price fallback**: L6.
- **Member capacity** (`member-capacity.ts`): a `pg_advisory_xact_lock` per gym, with the count re-read under the lock. Correct, and used on join, join-session, approve, convert and reactivate. The pre-checks in `join` and `join-session` (`checkMemberLimit`) are advisory only. That is fine.
- **Cron auth**: `CRON_SECRET` bearer that fails closed (`cron/trial-expiring/route.ts:8-12`, `cron/class-reminders/route.ts:14-17`). But the jobs never reach the handler because of the middleware (H2). `*/5 * * * *` also needs a Vercel Pro plan. trial-expiring has no dedupe, so it would email on each of the last 3 days.
- **Webhook coverage**: handles `checkout.session.completed` and `async_payment_succeeded`, `customer.subscription.updated` and `deleted`, and `invoice.payment_failed`. There is no `customer.subscription.created`, so a subscription created in the Dashboard or portal syncs only on its first update. Recovery from `past_due` relies on `subscription.updated`, which Stripe does send.

## 5. Input validation and abuse

- **XSS**: there is no `dangerouslySetInnerHTML`, `innerHTML` or `eval` anywhere in `src`. React 19.2 blocks `javascript:` hrefs, so the unvalidated `gym.website` link (`student/(portal)/gyms/[slug]/page.tsx:55`) is low risk. It should still be scheme-validated with `safeHttpUrl`. The campaign preview uses an unsandboxed `iframe srcDoc` (M7).
- **Video URLs**: on the Branch, `safeHttpUrl` (http and https only) runs on write (`admin/videos/route.ts:34`, `videos/[id]/route.ts:18`) and on render in the student academy page. `VideoPlayer` iframes any http(s) URL, so an owner can frame an arbitrary site for their own students (Low).
- **Upload** (`api/upload/route.ts`): admin only, 5 MB, MIME allow-list on the *declared* type, client extension kept, public access, no gym prefix (M8). The avatar upload (`student/avatar`) derives its extension from the MIME type, which is better, but still trusts the declared type.
- **Leads** (`api/leads/route.ts:24-71`): public, with a Pro gate. Without a slug it attaches to `prisma.gym.findFirst()` (an arbitrary gym). There are no length limits, no captcha, no rate limit, and a 404 that reveals whether a gym exists (L7).
- **Kiosk** (`api/kiosk/[slug]/route.ts`): public GET (branding plus phone) and public POST check-in by `checkinCode`. Nothing ever sets `checkinCode` (the schema field is only read), so the feature is dead (L7).
- **Drop-in** (`api/dropin/[slug]`): public write gated by the Pro plan. It accepts `instructorId` from the body without checking it against the gym (FK SetNull, Low). There is no rate limit, so waiver and drop-in spam can fill an academy's records.
- **account-delete**: see §1. It blocks the oldest member (the owner) and cascades everything else.
- **`admin/database`**: this is **not** a database console. It is the platform admin's CRM of scraped gyms (the `GymDatabase` model) with list, create, bulk-create, patch and delete, using raw `body` mass assignment. Platform-only.
- **`admin/export`** (Branch): owner export behind `requireOwnerAccess`, with explicit selects that exclude password hashes, an activity-log entry and `no-store`. Good.
- **`platform/database`**: the UI for the CRM above.

## 6. Headers and config

- `src/middleware.ts` **exists**. It does native-shell routing, redirects `/admin` to `/app`, and checks that the session cookie *exists* (it never verifies the token). It is not an auth boundary, and every route must authenticate itself. Missing from `publicPaths`: `/api/cron` (H2).
- `next.config.ts:12-24`: XFO DENY, nosniff, Referrer-Policy, HSTS 2 years with includeSubDomains and preload, and Permissions-Policy. **No CSP** (M7). The image `remotePatterns` allow the public Blob host, where users upload. That is combined with the Next image-optimizer advisories (H7), though on Vercel the optimizer is Vercel-hosted, so exposure is probably reduced.
- `vercel.json`: crons only, with no headers or region settings.
- `eslint.config.mjs`: next core-web-vitals and typescript, `no-explicit-any` set to warn. There are no security lint rules.
- `npm run lint`: passes with no errors (tail output is just the script banner).
- `npx tsc --noEmit`: 2 errors, both in tests: `BillingReturnNotice.test.tsx:122` (an unused `@ts-expect-error`) and `subscription-reconcile.test.ts:129` (`message` on a union).

## 7. Dependencies

`npm audit --omit=dev`: **15 vulnerabilities (1 moderate, 11 high, 3 critical).**

- Critical: `next` 15.5.22 (GHSA-2464-fhr4-w9xw and GHSA-2xp9-vwfh-vxw4, image-optimizer RCE with SVG or AVIF; GHSA-p293-qw3h-jr36, Windows RCE; cache poisoning GHSA-4jqv/GHSA-mcj8; Server Actions DoS GHSA-p3m5). `@capacitor/ios` and `@capacitor/android` 8.3.1 (GHSA-rvm3-566m-v7fv, CVSS 9.3: remote content loaded at the app origin through the internal proxy path, which is serious because the shell loads `https://app.mymatflow.com` remotely).
- High: deepmerge-ts (via prisma/@prisma/config), nanoid, sharp, source-map-js, undici, and zod through `@vercel/blob` → `@vercel/oidc` → `@vercel/cli-config`. Moderate: qs.
- Package hygiene: the push stack is triplicated: `@awesome-cordova-plugins/onesignal`, `onesignal-cordova-plugin` (Cordova plugin inside Capacitor) **and** `react-onesignal` (web SDK) alongside `@capacitor/push-notifications`. Pick one native path and one web path. `@capacitor/cli` is ^7 while the runtime is ^8 (a version skew). `prisma` is in `dependencies` (needed for postinstall, acceptable). `@types/bcryptjs` is in dependencies and is unnecessary with bcryptjs 3. Every runtime dependency uses a caret range, while the lockfile pins versions.

## 8. Data integrity (schema)

- **`Attendance` has no Gym relation** (`schema.prisma:381-392`). The same is true for BeltProgress, ScheduleCommitment, TechniqueProgress, CompetitionResult and PersonalGoal. All carry a bare `gymId`. Deleting a gym still cleans these through the Member cascade, but nothing prevents a mismatched `gymId` (as in M4).
- **Legacy Clerk columns**: `Gym.clerkOrgId @unique` and `Member.clerkUserId` are filled with `owner-<uuid>`, `member-<Date.now()>`, `student-<id>-<gymId>` and `demo-owner-…`. Roles do **not** come from them. The role is "the oldest member". `member-${Date.now()}` can collide under `@@unique([gymId, clerkUserId])` when two joins land in the same millisecond, causing a P2002 and a failed join (Low).
- **Missing uniques the logic assumes**: a unique `Gym.stripeCustomerId` (reconcile assumes one gym per customer), a global unique Member email (login assumes one), and `@@unique` on WaiverSignature (template, member, version) (proposal 2).
- **Cascades that destroy student data on owner actions**: Member delete cascades WaiverSignature (legal), BeltProgress (rank history) and CompetitionResult. Gym delete cascades the whole tree. `WaiverTemplate` delete cascades signatures, but the API guards against it when signatures exist (`admin/waivers/route.ts:150-160`). There is no soft delete anywhere.
- **No migration history**: changes are applied with `db push` plus a hand-written `prisma/PENDING_MIGRATION_2026-06-08.sql`. There is no record of what production's schema actually is.

**Judgement on `docs/SCHEMA-PROPOSALS-2026-10.md`:**
1. GymGroup.gymId FK: **approve**. It is additive, and it replaces name-matching, which caused the Packet A data loss.
2. Partial unique index on waiver signatures: **approve**. The duplicate pre-check without deletion is right.
3. ScheduleCommitment.scheduleId: **approve**, as a low priority.
4. Reminder dispatch ledger: **approve, but only after H2**. The cron does not run today, so dedup is moot until it does.
5. Notification preferences: **approve** (needed for CAN-SPAM-like consent on pushes and for App Review).
Missing from the proposals and more urgent for payments: `StripeWebhookEvent` (an event-id store), `Gym.stripeSubscriptionId`, a unique `Gym.stripeCustomerId`, `Member.role`, `Member.deletedAt`, `WaiverSignature.member onDelete:SetNull`, a session version or revocation, Gym FKs on the six bare-`gymId` tables, and a move to `prisma migrate`.

## 9. Secrets hygiene

- `git grep` for live-key shapes (`sk_live`, `rk_live`, `whsec_`, `re_…`, `AKIA`, JWTs, Postgres URLs with real hosts, Blob tokens, PEM blocks) found **no committed secrets**. The only hits are CI-local Postgres credentials (`matflow_ci_local_only@localhost`) and test fixtures. The only `.env*` file ever added is `.env.stripe-test.example` (placeholders). `.gitignore` covers `.env*` and `*.pem`.
- Hard-coded *fallback* secrets: `jwt-secret.ts:31` (dev only; production fails closed, good) and `tracking-sig.ts:3` (`matflow-tracking-default-key`, used in production if the env var is unset) (L4).
- Hard-coded people: `franklujan@gmail.com` and `matflow@craftedsystems.io` appear in 29 places in `src`, as admin fallbacks and test recipients.
- **`dev.db`**: SQLite 3, 68 KB, committed on 2026-03-18 ("Ceconi BJJ merchandise store - initial build"). Tables: Category, Order, OrderItem, Product, ProductImage, ProductVariant, **all with 0 rows**. It holds no personal data. Remove it anyway (L9).

## 10. Observability

- No Sentry, Datadog, Logtail, Axiom, PostHog or `@vercel/analytics` in `package.json` or `src`.
- The only audit trail is `ActivityLog`, written fire-and-forget (`activity-log.ts:13-25`, failures only reach `console.error`). Impersonation, platform deletes, broadcasts and campaign sends are **not** logged there. `student_signup` logs with `gymId:"platform"`, which violates the Gym FK and is silently dropped.
- Email: `email.ts:21-29` logs a CRITICAL line when `RESEND_API_KEY` is missing in production, but nothing alerts on it.
- **If Checkout started failing**, the owner would see "Billing is temporarily unavailable" (502). The billing route logs nothing, so Vercel runtime logs would show only 502 status codes with no cause. Webhook failures log `Stripe webhook error:` (with the raw error object) and return 500, which Stripe retries and then emails about a disabled endpoint, to whoever owns the Stripe account. There is no dashboard, no alert and no reconciliation job comparing Stripe with the DB. The founder would find out from an owner's email or from Stripe's endpoint-disabled email days later.

---

## What must be true before taking the first real payment

**Security blockers. Any one of these alone allows account or platform takeover.**
- [ ] C1 fixed: platform admin is no longer derived from an unverified email; email verification exists for Student, Member and owner signup.
- [ ] C2 fixed: all three `*/exit` routes require a valid session and restore from a signed claim, not a cookie.
- [ ] C3 fixed: `/api/auth/join` never changes credentials on an existing identity.
- [ ] H1 fixed: `/app/leaderboard` is gym-scoped, and `/members/*` is scoped or removed.
- [ ] H5 minimum: session revocation (version check) on reset, logout-all and delete, and `requireMember` re-checks Member `active`.
- [ ] H4 minimum: rate limits on `/api/auth/*`, and forgot-password is throttled per email and IP.
- [ ] H6: a per-page platform-admin check (verify the RSC bypass on a preview first).
- [ ] H7: next ≥15.5.28 and Capacitor ≥8.3.5, with the native shells rebuilt.

**Payment path**
- [ ] The Stripe sandbox lifecycle (gate §14-15) has run with **20 of 20 stages passed**. Today it is 0 passed, 0 failed, 20 blocked.
- [ ] `StripeWebhookEvent` table (event id plus type), and `Gym.stripeSubscriptionId`, with reconcile ignoring non-current subscriptions (M1).
- [ ] Unique index on `Gym.stripeCustomerId`.
- [ ] `past_due` grace policy decided and implemented; Stripe-side `trialing` is not treated as expired (M2).
- [ ] Every Stripe `catch` logs a sanitized error, the webhook logs a clear "STRIPE_SECRET_KEY missing" message, and alerting (Sentry or log drain) covers billing 5xx and webhook non-2xx (M3).
- [ ] Production env verified (by shape, never by value): `STRIPE_SECRET_KEY` (live, preferably a restricted `rk_live_`), `STRIPE_WEBHOOK_SECRET` for the live endpoint, server-only `STRIPE_BASIC_PRICE_ID` and `STRIPE_PRO_PRICE_ID` matching $49 and $99, `NEXT_PUBLIC_APP_URL=https://app.mymatflow.com`, `CRON_SECRET`, `TRACKING_HMAC_SECRET`, `RESEND_API_KEY`, `PLATFORM_ADMIN_EMAILS` (until C1 replaces it).
- [ ] Live Customer Portal configured with exactly the two prices, and the live webhook endpoint subscribed to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.payment_failed`.
- [ ] Gate §17's eight production approvals recorded (Lane B or C as applicable). Tax and refund policy decided.
- [ ] H2 fixed, so trial-expiring emails actually fire before trials convert. The Vercel plan supports the 5-minute cron, or its schedule is changed.

**Data and compliance**
- [ ] Waiver signatures and belt history survive member deletion (M5), and gym delete requires an export plus confirmation.
- [ ] Unsubscribe works, the postal address is in marketing email, and campaign send is paused until then (H3).
- [ ] The branch merged to `main`, so production loses the destructive nomination auto-claim.
- [ ] CSP in report-only mode at minimum (M7), the upload content type fixed (M8), and native debugging off (M9).
