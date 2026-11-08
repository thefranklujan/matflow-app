# MatFlow monetization-readiness audit

Date: 2026-11-08. Auditor: Claude Code (Fable 5.1 session with Opus and Sonnet subagents). Scope: everything an academy owner, a student, and the founder touch: design, UI, features, workflows, security, billing path, native shell, marketing site and sales pipeline. Goal set by Frank: get MatFlow to a usable, useful app that can start charging academies.

Status labels follow the sales-readiness document: **Confirmed** (reproduced by this audit against the running app or a read-only production probe), **Code-verified** (traced through code with file and line, not executed), **Observed** (seen once in the walkthrough, cause not isolated), **Inference**.

Detailed evidence lives beside this file in `docs/audit-2026-11-08/`: five subagent reports with file:line citations, the page-walk JSON, and the reproduction commands. Screenshots (226 web captures at 1440 and 390, plus native simulator captures) are on this Mac at `/Users/franklujan/builds/matflow-audit-20261108/shots/`.

---

## 0. Verdict

MatFlow is not ready to take money, and the reasons are not design polish. Three **Confirmed** critical security defects let a stranger become platform admin, mint an admin session for any academy from a client cookie, or take over any student account through the public invite link. They exist in production today (`main` at `5f64206`, serving app.mymatflow.com since July 31) and on the readiness branch. Nothing else in this report matters until they are closed, because a single discovery by a prospect ends the company's credibility.

Behind that wall, the product has a real core that works: owner sign-up to dashboard, schedule, attendance, belt promotion, versioned waivers, announcements, the student My Academy view and training log, the founder sales queue, and 521 passing tests. The gaps that will stop the first paying academy are concrete and finite: no way to put an existing roster on the platform, a fragile attendance loop, a billing lifecycle that has never run against Stripe, two scheduled jobs that have never fired, a wrong welcome email, a marketing site whose live version still sells features that do not exist, and no follow-up system for MatFlow's own prospects.

The recommended order is: a security hotfix release this week, then the owner daily loop, then the billing rehearsal and funnel, then the student app and native polish. Section 8 lays this out with lanes and gates.

---

## 1. Where MatFlow stands today

| Fact | Value | Source |
|---|---|---|
| Production app | app.mymatflow.com, Vercel project `matflow-app`, Node 24, serving `main` at `5f64206` (deployed 2026-07-31) | Vercel MCP |
| Readiness branch | `codex/matflow-academy-readiness`, 12 commits ahead of `main`, pushed, awaiting Codex review; preview deployments fail with `JWT_SECRET is not set` because preview env has no secret | Vercel runtime errors, Nov 8 |
| Production database | Supabase project "MatFlow" (`ocqcgrjogmfppphbyqec`): 1 gym, 2 members, 9 students, 13 training sessions, 0 orders, 0 leads. A second Supabase project "MatFlow v.2" (Expo-era schema) is empty and still running | Supabase MCP table counts; row-level reads were denied by the permission classifier |
| Revenue and customers | None. One academy row, almost certainly Frank's own | Table counts; sales doc |
| Production env | 14 variables. **Missing:** `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, `TRACKING_HMAC_SECRET`. Present: Stripe keys and price ids, Resend, OneSignal, JWT, DB | `vercel env ls production` (names only) |
| Student app in stores | Not found in the App Store or Play Store under "MatFlow"; the Capacitor shell builds and runs (bundle `com.craftedsystems.matflow`, version 1.0 build 11) | iTunes search API; local build |
| Marketing site | mymatflow.com serves `main` (`fcd75d6`); the branch with the claim fixes (6 commits) is not live | Live fetch vs branch diff |
| Stripe sandbox lifecycle | 0 of 20 stages ever run; sandbox `MatFlow Billing QA` does not exist; the machine's default Stripe CLI profile is a live key | Gate document; `stripe config` |
| Test suite | 521 unit and integration tests pass on Node 22 against a disposable Postgres; lint clean; `tsc` has two errors in test files | Run this session |

The 12-commit branch is a genuine improvement (community data loss fixed, versioned waivers, My Academy, reminders, export, truthful copy). It also fixes the cron auth bug but not the cron routing bug, so reminders still would not run after it ships.

---

## 2. Blockers before the first paying academy (P0)

### 2.1 Security: three confirmed critical defects, in production and on the branch

All three were reproduced this session against the local instance with synthetic fixtures, then cleaned up. Production was probed read-only: the impersonation-exit route answers an unauthenticated POST (`400 No origin recorded`, proving it processes the client cookie with no session check), and cron routes redirect to `/sign-in`.

| # | Defect | How it works | Fix |
|---|---|---|---|
| C1 | **Platform takeover by sign-up.** Platform admin is decided by the session email matching `PLATFORM_ADMIN_EMAILS`, and student sign-up accepts any email with no verification and no check against the Member table. | Locally: `POST /api/auth/student-signup` with the platform email returned a session with `isPlatformAdmin: true` and `/platform` answered 200. From there: impersonate any academy, export, delete gyms, send campaigns. | Grant platform admin from a server-side flag on a verified identity, never from an email claim. Add email verification to sign-up. |
| C2 | **Admin session from a client cookie.** The three `/api/platform/*/exit` routes read an email from an unsigned cookie and create an admin session for the first Member with that email, with no session check and `role: "admin"` forced. | Locally: one POST with `Cookie: matflow-session=x; view_gym_origin=<owner email>` returned a full admin session for that academy. Any member's email becomes admin of their gym; a platform email becomes platform admin. | Require a valid platform-admin session, carry the origin inside the signed JWT, re-derive the role. |
| C3 | **Password overwrite through the invite link.** `POST /api/auth/join` overwrites an existing Student's password before any check, and the write sticks even when the call then fails. | Locally: joining with a fixture student's email and a new password returned 201; the old password then failed and the new one logged in. | Never change credentials on an unauthenticated route. If the email exists, require sign-in and use the join-session flow. |

Related high-severity items that belong in the same hotfix: the legacy `/members/**` portal and `/app/leaderboard` read across all academies (names, belts, attendance, competition results, published videos); owners reach it in one click via Settings → View as Student. `/api/admin/members` and attendance GET return members' password hashes to the browser. Two edit pages (`/app/products/[id]/edit`, `/app/videos/[id]/edit`) load any academy's item by id. No rate limiting anywhere; 6-character passwords; 7-day JWTs with no revocation; the raw token is handed to page JavaScript for the native shell. `npm audit` reports 3 critical and 11 high, including Next 15.5.22 and Capacitor 8.3.1. Full table: `docs/audit-2026-11-08/security-billing.md`.

### 2.2 Owner can delete or deactivate themself, and admin means "oldest member row"

The roster lists the owner's own row with Deactivate and Remove. The delete route has no self-check. Admin is computed as the earliest Member of the gym, so after self-removal the owner cannot sign in and the next-oldest student becomes admin with billing access. The join link also lets a member the owner deactivated reactivate themself. **Code-verified**; the Remove button on the owner row was seen in the walkthrough.

### 2.3 Scheduled jobs have never run in production

Two independent causes, both **Confirmed**: `/api/cron` is not in the middleware's public paths, so Vercel Cron is redirected to `/sign-in` (production probe: 307); and `CRON_SECRET` is absent from production env, which on `main` makes the routes accept the literal `Bearer undefined` from anyone (the branch fixes that half). Trial-expiring emails and class reminders have never fired. Nobody has been told their trial is ending.

### 2.4 The payment path is unproven

Stripe Checkout, webhook signature verification and the five-layer duplicate-subscription guard are well built and tested with mocks. Nothing in the repository has ever talked to Stripe. With no key configured, Subscribe fails closed with "Billing is temporarily unavailable" and no support contact (**Confirmed** locally). Remaining gaps on the path: no processed-event table, so a late `customer.subscription.deleted` for an old subscription can mark a paying gym canceled; `past_due` locks the owner out on the first failed charge instead of a grace period; every billing `catch` swallows the error and there is no error reporting, so a broken Checkout would be invisible to the founder.

### 2.5 Uploads are broken in production

`BLOB_READ_WRITE_TOKEN` is not set in production, and the upload route calls Vercel Blob directly. Owner logo upload and student avatar upload therefore fail on app.mymatflow.com. **Inference from the env list**; not exercised live.

---

## 3. Conversion and retention gaps (P1)

Ordered by effect on an owner deciding to pay.

1. **No way to put an existing roster on the platform.** There is no Add Member form, no CSV import, and no search. Every student must self-register before the owner can mark them present. An 80-student academy cannot reach "first live usage" in the trial. The setup checklist even says "add a member by hand", which is not possible. **Confirmed** on the Members page.
2. **Attendance, the daily loop, is fragile.** Recording works (**Confirmed**), but the date defaults to the UTC day (evening US classes default to tomorrow), class types are a hard-coded list rather than the academy's schedule, two same-type classes on one day merge silently, there is no undo and no search, the owner appears in their own list, and a 30-person class is about 33 clicks. Member ids are not checked against the gym. **Code-verified.**
3. **Student engagement is invisible to owners.** No owner-side code reads training logs, plans, commitments or community activity. The free student app is the sales hook, yet the owner dashboard never shows that students use it. **Code-verified.**
4. **Every page load flashes a locked-out shell.** Until the session fetch returns, the sidebar collapses to a single "Dashboard" link, the academy name reads "MatFlow", and Billing shows a red "Trial Expired" banner even on a healthy trial. **Confirmed** in the browser pane and in the walker captures, which caught the collapsed state on the owner dashboard after network idle.
5. **Pro is invisible during the trial and half-built.** Trials run at Basic, so every Pro page shows an upgrade wall for 30 days; an owner would pay $99 sight unseen. The lead pipeline, Pro's headline, has no intake: no in-app create, no public form, nothing posts to it. **Confirmed** (Leads shows the Pro wall for the trial owner).
6. **Commerce is in the owner nav, takes no money, is not sold, and leaks.** Products, Orders, Inventory show for every owner; checkout says "pay at pickup"; the public `/products` storefront lists every academy's products; editing a product after its first order fails. The sales doc says commerce is not sold. Hide it. **Confirmed** nav; **Code-verified** leak.
7. **Kiosk check-in cannot work.** The kiosk page renders a polished six-digit keypad (**Confirmed**), but nothing ever issues a member code, so every entry is "Invalid code". The route is public and unlimited. Remove it from public paths or build issuance.
8. **Email.** New owners receive the student welcome ("shop the pro shop"). Frank's new-gym alert says "waiting for approval" although sign-up auto-approves. No day-0 setup-call email, no email on the expiry day. Class reminder, weekly recap and the "Free for early gyms" launch template exist but are never sent. With blank keys, sends are silently dropped. **Code-verified.**
9. **Lockout is incoherent.** A locked owner still reaches member edit and delete, all commerce APIs and upload; members of a locked gym keep the whole legacy portal. The locked owner's Settings page took 30 seconds and threw a 500 in the walker (**Observed once**, did not reproduce via direct API call).
10. **Stale sessions point at deleted gyms.** The production ActivityLog foreign-key error traces to 7-day tokens that keep a `gymId` after the platform deletes or rejects the gym; `requireAdmin` never re-checks the gym exists, and the dashboard crashes on `gym.name`. The same error reproduced locally. **Confirmed.**
11. **Member-role dead ends.** The member role inside the owner app has nav items (Training, Community, Nominate) whose pages redirect straight back to the dashboard when the member has no linked student record. **Confirmed** by the walker.
12. **Owner identity collides with student identity.** Login checks the Student table first, so an owner who also has a student account with the same email always lands in `/student`, and forgot-password resets only the student password. **Code-verified.**

---

## 4. Native app and student experience (iOS Simulator, iPhone 17 Pro)

Method: the Capacitor shell was built locally against the seeded dev server with a temporary local-network exception, then every student surface was walked by tap. All tracked config files were reverted; the repo is clean.

What works: launch, sign-in, session persistence across relaunch, Home stats, Inbox, Training Schedule planner, Training Log with heatmap, My Academy (next classes with "I'm going" **Confirmed**, waiver signing form, verified rank with the personal-rank explanation, announcements), BJJ Clock, the More sheet.

Defects, in order of severity:

1. **Layout breaks after sheets and keyboard.** After sign-in (keyboard) and again after opening BJJ Clock from the More sheet (no keyboard), the header rendered under the status bar and Dynamic Island, the tab bar moved off screen, and taps on the tab bar did nothing until relaunch. Root causes in code: no `viewport-fit=cover`, no top safe-area padding anywhere, `fixed inset-0` sheets, and no keyboard plugin. **Confirmed twice.**
2. **Push permission is demanded before any content**, at first launch, and after a denial the app shows an "Open Settings" alert on every subsequent launch (`fallbackToSettings: true` in `AppDelegate.swift`). This is the single most reviewer-hostile pattern in the shell. **Confirmed** across three launches. OneSignal also runs at verbose log level in the shipped shell.
3. **First paint took about 40 seconds** on first launch (black screen; WebKit logged no layer commit for 40.8 s). Partly a local artifact (an IPv6 loopback connection failed first), but the shell shows nothing while the remote page loads; a native loading state is needed. **Observed.**
4. **A full-width red "You have 1 unread notification" bar** sits above the header on every screen. Red is the error color; one notification is not an alarm. The badge on the Inbox tab already carries the count.
5. **The location prompt card covers the More sheet** and persists on every tab; it should be a one-time, in-context prompt.
6. **The Schedule tab is a personal planner**, not the academy's class schedule; the academy's classes live under More → My Academy. For a student who belongs to an academy, this inverts the hierarchy.
7. **Sharing defaults to on** (`shareSchedule` and `showFriendsSchedule` default true), and the free-text home gym exposes other students' names and plans to anyone who types the same gym name. Community groups are global and squat-able; "hidden" posts still render; there is no block. App Store guideline 1.2 risk.
8. **Inbox state is inconsistent:** the list emptied after reading while the red banner kept saying 1 unread (**Observed**), and the notifications-page empty state differs from the badge.
9. **Palette split:** the student portal uses red `#dc2626` about 150 times and the owner app's tan accent 4 times; icons on one screen are red, orange, blue and tan. Section 5.
10. Sessions are fixed 7-day JWTs with no refresh, so native users must sign in again weekly; the token is stored in plaintext Preferences and `webContentsDebuggingEnabled` is true in the shipped config.

Full student report: `docs/audit-2026-11-08/student-app.md`.

---

## 5. Design and UI

Per-screen table, mobile list, empty-state review, copy pass and accessibility pass: `docs/audit-2026-11-08/design-ui.md`. Every claim there cites a screenshot file.

**Verdict.** MatFlow reads as four products sharing a logo. The owner app is tan on near-black; the student portal and the iOS shell are red; the platform console is orange; the legacy `/members` portal uses emoji icons; the kiosk takes the academy's own color. The screenshots contain five different reds and two near-blacks. Page titles switch between Title Case and all caps, empty states come in five styles, and buttons, inputs and tables have no shared kit. None of this is ugly in isolation; the problem is that an owner who clicks a red marketing CTA lands in a tan product, then opens the student app and finds red again, and reads the inconsistency as a product that is not finished.

**The three changes that would most raise perceived quality for a trial owner:**

1. One brand accent applied everywhere through tokens, with semantic colors (success, warning, danger) kept separate from the accent, and the red "unread" banner retired in favor of the badge that already exists.
2. A clean first ten minutes: no three-second web splash animation, no generic "MatFlow / ? avatar" shell before the session loads, a setup checklist whose count matches its rows, an Add Member button, and a Waivers page that says what to do when there are none (today it is blank apart from a button).
3. One shared kit for buttons, inputs, empty states and tables, with tables becoming cards on phones.

**Confirmed layout defects (P0 and P1):**

- On phones the owner Members table is cut after the Belt column, so every member action is unreachable (`owner-trial__app_members__mobile.png`); at 1024 px the actions are clipped on desktop too (measured: table 872 px in a 734 px wrapper).
- Horizontal overflow at 390 px on `/members/schedule`, `/platform/campaigns`, `/platform/database`, plus seven more clipped spots: the platform tab bar, the BJJ Clock caption, the floating log button covering list rows, the location card covering the More sheet and tab bar, the Settings logo preview, and the legacy portal's sticky bar over page titles.
- The member role's sidebar has three dead links (Training Log, Community, Nominate all bounce to the dashboard); the leaderboard winner card shows no name; a trial owner can open the Pro-only New Event and Record Competition forms, which show raw enum values ("seminar", "gold"); the owner Profile offers "Leave Gym, student account stays".
- A student who belongs to an academy is told they are "not in any community yet"; the red unread banner stays after the notification is read; the locked owner's billing page has no primary "Update payment method" action.

**Copy and tone.** "Gym", "academy" and "community" name the same thing; "member" and "student" too; "Record Attendance" and "check in" too. "Powered by MatFlow" appears on MatFlow's own landing and iOS welcome screens. Internal terms leak on screen: "URL Slug", "Sign version 1", "Member Records Created", `trialing` and `past_due` as status text, "Tell Claude" in the platform console. The Support page gives a personal address instead of the support address in constants. The owner Settings geofence card promises "we log an arrival and ping you", which the Phase 1 design explicitly does not do, and the owner "Delete account" copy describes a student's data.

**Accessibility from what is visible.** "Powered by" on the kiosk is about 1.9:1; the black-belt dot in Analytics is invisible on the dark surface; status is often color-only (green "Yes" pills, unlabeled belt bars, calendar dots); many controls are icon-only (trash, map pin, plus, collapse). The July axe work holds for labels and headings; these are the gaps it did not cover.

---

## 6. Sales pipeline and go-to-market

Full report: `docs/audit-2026-11-08/marketing-sales.md`.

1. **The live marketing site contradicts the product.** mymatflow.com still sells a self-service kiosk, auto-sent class reminders and order confirmations, "194 techniques", "Free for small academies", a "Most Popular" Pro badge and "Standard support", with no owner-seat caveat. The branch fixes all of this and is not live.
2. **The homepage sells to students, not owners.** The primary red CTA is "Join Free" to the student sign-up; "For Gym Owners" is a ghost button. Mobile hides the whole nav. Fifteen of 22 indexable pages (nine city pages, six blog posts) have no owner CTA.
3. **A competing offer in the nav.** `/systems.html` is a "MatFlow Systems" consulting page with its own lead form; it sits in every nav as "Systems" and blurs software vendor with agency. Its form posts to an endpoint with no env vars, so every submission returns 503 and falls back to a `mailto:`.
4. **No demo path beyond a `mailto:`.** No video, no screenshots on the owner page, no calendar link.
5. **No follow-up system for MatFlow's own prospects.** No CRM, no sequences; nominations and the nominated-owner email are never contacted; `/api/leads` is the academy's own pipeline, not MatFlow's. Pipedrive is connected in Frank's tooling but referenced nowhere.
6. **The outbound engine is a liability as built.** `GymDatabase`, Apify scrapers and platform campaigns were used in April (a campaign to 2,011 "unsent leads" is in git history). The template offers "first 50 gyms free", claims kiosk and pro shop, has no postal address, and the one-click unsubscribe header points at a GET-only route; the unsubscribe signature itself never verifies (403 for everyone, **Code-verified**). Pause it.
7. **Measurement.** GA4 is on every page with no conversion events and no cross-domain link to app.mymatflow.com. No Search Console verification.
8. **Pricing (opinion).** $49 for 100 seats undercuts every competitor at 51 to 100 members, but the jump to $99 at member 101 is a cliff competitors step through, Pro's extra features are the ones small gyms want most, and the real objection is that MatFlow does not collect dues. Keep list prices; add a published, capped founder offer; answer the dues question in an FAQ; consider the lead pipeline on Basic as the acquisition hook.

---

## 7. What is already good

These deserve credit and should be protected while the fixes land:

- Owner sign-up to dashboard is atomic, validated and race-safe; the four-milestone activation definition is one shared function used by the dashboard and the founder queue.
- The founder sales queue at `/platform/sales` is the most mature operational screen in the product: honest priorities, explicit "Unknown" owner resolution, and a column legend that admits what it cannot measure.
- Versioned waivers with per-template locks, idempotent signing and the shared WaiverPanel; the student sees exactly the version they agree to.
- My Academy: next seven days of classes, "I'm going" as a plan not attendance, verified rank separated from self-reported rank with the explanation on screen.
- Stripe duplicate-subscription prevention is stricter than Stripe's own dashboard guard; price ids are server allow-listed; the webhook verifies signatures and treats events as triggers.
- Accessibility work from July holds: zero serious axe violations on the surfaces tested then; labels, headings and underlined links are in place.
- Test discipline: 521 passing tests, an isolated E2E database with a hostname and name gate so tests can never hit production, and a fail-closed Stripe preflight.
- The native shell loads the live site, so UI fixes ship without App Store review.

---

## 8. Recommended sequence

Lanes follow the Blueprint: A is agent work, B is Claude proposes and Codex approves with a record, C is Frank only.

### Phase 0: Security hotfix and release (this week)

Owner: Claude builds, Codex reviews with security framing (Lane B), production release with rollout record. Scope, in one branch off `main` so it ships ahead of the readiness branch, then forward-merged:

1. C1, C2, C3 closed with regression tests for each (the reproduction commands in `docs/audit-2026-11-08/reproductions.md` become the tests).
2. Delete `/members/**` and redirect to `/student`; scope or remove `/app/leaderboard`; `requireAdmin` plus `gymId` on the two edit pages; explicit `select` lists so no route returns password hashes.
3. Owner self-delete and self-deactivate refused server-side; owner identified by the registration marker, not row age; invite link never reactivates a deactivated member.
4. `/api/cron` added to public paths; `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN` and `TRACKING_HMAC_SECRET` set in production by blind relay; preview env gets `JWT_SECRET` so Codex can blind-test previews.
5. Dependency upgrades: Next to a patched 15.5.x, Capacitor to 8.3.5 or later, native shells rebuilt.
6. Rate limiting on auth, leads, kiosk and drop-in routes (Vercel Firewall rules are the fastest path); minimum password length raised.
7. Kiosk removed from public paths until issuance exists; Commerce group removed from the owner nav and public storefront routes redirected.

Gate: Codex adversarial review, Codex blind test of a preview, rollout record, Frank's deploy decision per the standing memory note.

### Phase 1: The owner daily loop (next)

1. Add Member form and CSV import under the capacity lock; name search on Members and Attendance.
2. Attendance recorded against today's schedule occurrences in the academy's timezone; undo; owner excluded by default; member ids filtered by gym; same-type classes no longer merge.
3. Session fetch moved server-side or a skeleton that never shows a lockout state; Billing never shows "Trial Expired" while loading; `getAuthContext` verifies the gym and member exist.
4. Owner-specific welcome email with the trial end date, the four setup steps and a booking link; Frank's alert reworded; a trial-ended email; day-14 and day-2 touches with a sent ledger.
5. "Student app engagement" card on the owner dashboard: app-active members this week, self-logged sessions, check-ins, waiver signatures, commitments.
6. Settings copy fixed (geofence "ping you", owner delete-account text), member-role dead ends removed.

### Phase 2: Billing rehearsal and funnel

1. Frank creates the Stripe sandbox and authenticates the CLI (Lane C, 10 minutes); the agents run the 20-stage lifecycle and record it. Add the processed-event table, a `past_due` grace period, logged Stripe errors and an error reporter.
2. Ship the marketing branch (Lane B release). Owner-first homepage, owner CTA on every content page, mobile nav, a two-minute demo video and a calendar link, the inquiry form wired or removed, GA conversion events and cross-domain measurement.
3. A Pipedrive pipeline fed by sign-up alerts, walkthrough requests and nominations; `/platform/sales` gets contacted/notes.
4. Pricing decisions (Lane C): founder offer, Pro positioning, trial at Pro level or a Pro preview.
5. Pause outbound campaigns until the template, address, unsubscribe and provenance are fixed.

### Phase 3: Student app and native shell

Safe areas and viewport, push permission moved to after sign-in with no settings nag, native loading state, red banner replaced by the tab badge, location prompt made one-time and in context, Schedule tab shows academy classes for members, sharing off by default, community scoped to academies with owner moderation and block/report, session refresh and secure token storage, inbox consistency, then an App Store submission pass.

### Phase 4: Growth

Lead intake for academies (public form per academy), reminders verified against the real push provider, lifecycle events for conversion and retention metrics, annual plan once there are about ten paying academies.

---

## 9. Needs from Frank

- **Deploy decision for the Phase 0 hotfix** when its rollout record is ready, and for the readiness branches in both repos (already waiting on him per the board).
- **Stripe sandbox**: create `MatFlow Billing QA` from scratch in the Stripe Dashboard and run `stripe login` selecting that sandbox (browser steps only he can do). Everything after that is scripted.
- **Pricing decisions**: founder offer (published and capped), whether the lead pipeline moves to Basic, whether trials run at Pro level.
- **Outbound email**: a decision on whether to keep the campaign tool at all, and what to say to anyone told "free for the first 50 gyms" in April.
- **Demo assets**: record the two-minute walkthrough video (or approve an agent-recorded one with synthetic data) and pick a calendar booking link.
- **Production data reads**: the permission classifier denied read-only SQL against the production database this session. If he wants the exact production counts (same-email owner/student pairs, campaign sends, nominations with owner contact), he can allow `execute_sql` for the Supabase connector or the agents can read through the app's own platform export.
- **Supabase "MatFlow v.2"**: an empty Expo-era project still running; deleting it is Lane C.

---

## Appendix A: Method and evidence

- Local rig: the disposable Postgres 16 cluster from the October readiness run, restarted on port 5561 (`LC_ALL=en_US.UTF-8`, `-k /tmp`), databases `matflow_test` and `matflow_e2e`; the app ran from `.env.local` (gitignored, synthetic secrets, all external keys blank) against `matflow_e2e` with the E2E fixtures reseeded. Synthetic attacker rows created during reproductions were deleted and the fixture password restored.
- Web walk: a Playwright script signed in as eight fixture roles through the real UI and captured 226 pages at 1440 and 390 with status, final URL, overflow and console errors (`docs/audit-2026-11-08/walk-report.json`). Interactive flows (sign-in, attendance, billing, members, settings, Pro walls, kiosk, announcements) were driven by hand in the browser pane.
- Native walk: `npx cap sync ios` with `server.url` temporarily set to the dev server, CocoaPods installed, Xcode 26.6 build for the iPhone 17 Pro simulator with a temporary ATS local-network exception; all tracked files reverted afterwards (`git status` clean apart from nothing).
- Production: Vercel project, deployments, env names and runtime errors via the Vercel connector; Supabase table counts via the Supabase connector; two read-only HTTP probes of app.mymatflow.com; live fetches of mymatflow.com. No production write of any kind.
- Subagents: owner features (Opus), student app (Opus), security and billing (Opus), marketing and sales (Sonnet), design and UI from screenshots (Opus). Every claim they made that this report calls Confirmed was re-run by the main session.

## Appendix B: Not verified

Real push delivery through OneSignal; geofence behavior on a device; Stripe end to end; production row-level data; App Store review outcome; email deliverability and Resend domain state; page speed on production. The 40-second native first paint may be a local loopback artifact.
