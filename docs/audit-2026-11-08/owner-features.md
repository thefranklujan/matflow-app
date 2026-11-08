# MatFlow owner-side audit (code-only)

Repo: `/Users/franklujan/Crafted & Company/Code/matflow-app`, branch `codex/matflow-academy-readiness` (tip `0c3856c`). Read-only audit, judged from code; nothing run, nothing edited. All paths below are relative to `src/` unless they start with `prisma/`.

Rule used: a feature "exists" only when the UI, the API and the data model connect.

---

## 1. Feature table

Status key: Works / Partial / Dead (or unreachable) / Misleading (or half-built) / Pro-gated.
Impact key: Blocker / Hurts conversion / Hurts retention / Cosmetic / None.

| Feature | Route(s) | Status | Evidence (file:line) | What an owner hits in practice | Monetization impact |
|---|---|---|---|---|---|
| Owner sign-up + trial | `/sign-up`, `POST /api/auth/register` | Works | `lib/local-auth.ts:99-145` (gym+owner+audit row in one tx, `trialEndsAt` +30d, `approved: true`) | Lands on `/app` in one step | None |
| Trial plan level | entitlement | Misleading | `lib/entitlements.ts:106-117` (trial → `plan: "basic"`) | Every Pro page shows the upgrade screen during the trial; Pro can't be evaluated before paying $99 | Hurts conversion (to Pro) |
| Legacy onboarding | `/onboarding` | Works (redirect only) | `app/onboarding/page.tsx:9-15` | Redirects to `/sign-up`, `/student` or `/app` | None |
| Owner dashboard + setup checklist | `/app` | Partial | `app/app/page.tsx:44,63-65` ("today" from server UTC `getDay()`); `:149` `gym.name` with no null guard | Works. After about 6pm US Central, "Today's classes" shows tomorrow's. Crashes if the session's gym is gone | Hurts retention |
| Activation milestones | `lib/activation.ts` | Works | `app/app/page.tsx:89-97` | Four milestones, consistent with the founder queue | None |
| Members roster | `/app/members` | Partial | `app/app/members/page.tsx:21-25` (no search, no add, owner row listed with Deactivate/Remove); `MemberActions.tsx:20-29` ignores the PUT result | Read-only list of whoever self-registered. Reactivating at the cap fails silently | Hurts conversion |
| Add / import a member manually | none | Dead | No add/import UI or API anywhere in `app/app` or `app/api/admin` (grep for csv, import, "Add Member" finds nothing) | The owner cannot put an existing student on the roster. Each student has to self-register through the link | Hurts conversion |
| Invite link (`/join/[slug]`) | `/join/[slug]`, `POST /api/auth/join`, `POST /api/auth/join-session` | Works but unsafe | `lib/local-auth.ts:205-226` (overwrites an existing Student's `passwordHash`); `:236-258` (reactivates an inactive member); `app/join/[slug]/page.tsx:42-46,72` ("one gym" check counts inactive memberships elsewhere) | Students join with no approval step. A deactivated member can re-activate himself. Anyone who knows a student's email can take over that account | Blocker (security/trust) |
| Join requests (directory) | `/app/requests`, `/api/admin/requests/*` | Works | `api/admin/requests/[id]/approve/route.ts:36-59`; reject sends email + push | Approve/Reject works. Approving someone who has an old Member row at this gym fails with a raw 500 (create, not upsert, at `:39`) | Cosmetic |
| Member approval flag | Members "Approve" button | Dead | `Member.approved` is never written `false` (grep `approved: false` → only a gym row at `api/admin/approve-gyms/route.ts:26`) | The "Approved" column is always "Yes" and the Approve button never appears | Cosmetic |
| Member status fields | schema | Misleading | `prisma/schema.prisma:170` `status` is never read or written by app code; `approved` + `active` booleans; `JoinRequest.status`; capacity counts `active` only (`lib/member-capacity.ts:66`) | Three overlapping status notions, one of them dead | Cosmetic |
| Capacity cap 100 (owner included) | all join/approve/reactivate paths | Works | `lib/member-capacity.ts:49-69`; `lib/entitlements.ts:32-35` | Enforced under an advisory lock. The owner's row counts, consistent with the sales doc | None |
| Member deactivate / remove | `PUT/DELETE /api/admin/members/[id]` | Partial (dangerous) | `api/admin/members/[id]/route.ts:41,94-105` (requireAdmin only, no self-guard); `lib/local-auth.ts:435-439` (admin = earliest Member of the gym) | Remove confirms first, but nothing stops the owner removing his own row. After that he cannot log in, and the next-earliest member becomes admin. Also works while locked out | Blocker (irreversible) |
| Member PUT accepts `beltRank`/`stripes` | `PUT /api/admin/members/[id]` | Misleading | `api/admin/members/[id]/route.ts:55-56` | Rank change with no BeltProgress row. The UI doesn't use it, but the API allows it | Cosmetic |
| Belt promotion + history | `/app/members/[id]`, `POST /api/admin/members/[id]/promote` | Works | `promote/route.ts:33-46` (tx), `:49-64` email + push | Works. `beltRank` is not validated against `BELT_RANKS` | None |
| Ambassador toggle / techniques | `/app/members/[id]`, `/api/admin/members/[id]/techniques` | Works | `techniques/route.ts:14,53` gym-scoped | — | None |
| Instructors | `/app/instructors`, `/api/admin/instructors*` | Works | `api/admin/instructors/[id]/route.ts:20` scoped; delete confirms (`InstructorsClient.tsx:64`) | — | None |
| Schedule | `/app/schedule`, `/api/admin/schedule*` | Partial | `ScheduleClient.tsx:153,189-190` (create + delete only, no edit, no cancel/reschedule writer) | To change a time: delete and re-create | Hurts retention |
| Attendance recording | `/app/attendance`, `POST /api/admin/attendance` | Partial | `AdminAttendanceClient.tsx:21` (UTC default date), `:23,139` (hard-coded `CLASS_TYPES`, not the gym's schedule), `:41` (owner included), `:148-158` (empty location select); `api/admin/attendance/route.ts:59-71` (memberIds not checked against gymId); `prisma/schema.prisma:391` (unique key has no time slot) | See §3.3. A 30-person class is about 33 clicks or "Select All" + deselects. Two classes of the same type on one day collapse into one. No undo | Hurts retention |
| Student self check-in (arrival) | `/api/student/attendance/check-in` | Works (student side) | `route.ts:50,63` (token + schedule-scoped) | The only working "check-in" besides owner entry | None |
| Kiosk check-in | `/kiosk/[slug]`, `/api/kiosk/[slug]` | Dead | Nothing writes `checkinCode` (`prisma/schema.prisma:176`; only reader is `api/kiosk/[slug]/route.ts:46`) | Kiosk page loads with branding. Every code returns "Invalid code". Linked only from `app/platform/gyms/[id]/page.tsx:72` | Hurts conversion if demoed |
| Announcements (+ email + push) | `/app/announcements`, `/api/admin/announcements*` | Works / Partial | `api/admin/announcements/route.ts:41-48` push; `:93-151` email loop runs inside the request | Works. Sending email to 100 members is ~100 sequential Resend calls in one request, so it can time out | Hurts retention |
| Activity feed | `/app/activity`, `/api/admin/activity` | Works | owner-access guarded | — | None |
| Notifications inbox | `/app/notifications` | Works | `components/NotificationInbox` | — | None |
| Sidebar badges | `/api/app/unread-counts` | Misleading | `api/app/unread-counts/route.ts:36-43` counts members with zero signatures even when no waiver exists (the comment says it would be 0) | The Waivers badge shows the whole roster on an academy with no waiver | Cosmetic |
| Videos | `/app/videos*`, `/api/admin/videos*` | Works (one leak) | `app/app/videos/[id]/edit/page.tsx:16` `findUnique({ id })` with no gym or role check | Works. Any `/app` user can open another gym's video edit form by id | Cosmetic / security |
| Waivers (versioned) | `/app/waivers`, `/api/admin/waivers` | Works | `api/admin/waivers/route.ts:146-158` refuses to delete a signed template | — | None |
| Analytics (basic + Pro section) | `/app/analytics` | Works / Pro-gated | `app/app/analytics/page.tsx:19-32` server-gated | Basic stats for all. Advanced section shows an upgrade card | None |
| Leads pipeline | `/app/leads`, `/api/leads`, `/api/admin/leads/[id]` | Pro-gated + Misleading | `app/app/leads/page.tsx:15-16`; `LeadsClient.tsx:34-44` (no create); nothing in the app or landing repo posts to `/api/leads`; `api/leads/route.ts:41` routes slug-less leads to `gym.findFirst()` | A Pro owner gets an empty pipeline with no way to add a lead | Hurts conversion (Pro value) |
| Drop-ins | `/app/dropins`, `/dropin/[slug]`, `/api/dropin/[slug]`, convert | Pro-gated | `app/app/dropins/page.tsx:15-16`; `api/dropin/[slug]/route.ts:25,51` | Works on Pro. On Basic the public form renders and is refused only on submit | Cosmetic |
| Events | `/app/events*`, `/api/admin/events*` | Pro-gated | `app/app/events/page.tsx` + `requirePlan("pro")` on every method | — | None |
| Competitions | `/app/competitions*`, `/api/admin/competitions*` | Pro-gated | `api/admin/competitions/route.ts:35` member scoped | — | None |
| Settings + logo upload | `/app/settings`, `PATCH /api/admin/settings`, `POST /api/upload` | Works / Partial | `api/upload/route.ts:31-35`: any failure, e.g. missing `BLOB_READ_WRITE_TOKEN`, returns 401 "Unauthorized" | A failed upload reads as "Unauthorized" | Cosmetic |
| View as Student | Settings button, `/api/admin/view-as-student` | Misleading | `app/app/settings/page.tsx:91-104`; `lib/auth.ts:26-30` | Shows the legacy `/app` member UI (incl. the cross-tenant leaderboard), not the real student app `/student/academy` that is sold | Hurts conversion |
| Data export | Settings → Your data, `/api/admin/export` | Works | handoff F1-F5 | — | None |
| Billing / Stripe | `/app/billing`, `/api/billing` | Partial (blocked) | handoff §4 G: 0/20 sandbox stages | Checkout untested against Stripe | Blocker for paid launch |
| Billing lockout | `BillingGuard`, `requireOwnerAccess` | Partial | `components/layout/BillingGuard.tsx:27` (renders children while loading); requireAdmin-only routes listed in §3.7 | Locked owner briefly sees pages, then is sent to billing. Some writes still succeed | Hurts conversion (revenue leak) |
| Commerce (products, categories, inventory, orders, storefront, cart, checkout) | `/app/products*`, `/app/orders*`, `/app/inventory`, `/products`, `/cart`, `/checkout`, `/api/products*`, `/api/orders*`, `/api/inventory`, `/api/categories*` | Misleading / half-built | `lib/nav-items.ts:41-44` (in owner nav); `app/checkout/page.tsx:143` "Payment collected at pickup"; no payment capture anywhere; `app/products/page.tsx:15,41` storefront has no `gymId`; `app/products/[slug]/page.tsx:18-19` no gym, no `active` filter; `api/products/[id]/route.ts:54` deletes variants on edit (FK to `OrderItem.variant`, `prisma/schema.prisma:157`) | Owner sees a full "Commerce" nav group for a feature that is not sold, takes no money, shows other academies' products to his students, and breaks product edits after the first order | Hurts conversion (trust); hide |
| Member-role pages in `/app` (training, leaderboard, community, nominate, profile, waiver) | `/app/*` with member role | Misleading / leaking | `app/app/leaderboard/page.tsx:103-116,134-136` no `gymId`; class filter maps to `"Gi"` but stored values are `"gi"` (`lib/constants.ts:60`) | Reachable for legacy Member-only accounts and for owners in View-as-Student. Leaderboard ranks members of every academy | Blocker (privacy) |
| Legacy `/admin/**` tree | `/admin/*` | Dead | `middleware.ts:48-52` redirects every `/admin/*` to `/app/*` | Unreachable. 39 files, 3,774 lines | None (remove) |
| Legacy `/members/**` tree | `/members/*` | Live and leaking | Not redirected (`middleware.ts:48`); layout checks only a session (`app/members/layout.tsx:11-12`); `app/members/page.tsx:40-47`, `calendar/page.tsx:20-60`, `videos/page.tsx:33`, `schedule/page.tsx:26`, `leaderboard/page.tsx:96-116` have no `gymId` filter; no BillingGuard | Any signed-in owner or member who types `/members/calendar` sees every academy's attendance with names, plus all announcements, schedules and videos. 18 files, 2,545 lines | Blocker (privacy) |
| Cron: trial-expiring email | `/api/cron/trial-expiring` | Partial | `route.ts:10` refuses an unset secret; `:25-29` emails the earliest member, days 3/2/1 | Fires only with `CRON_SECRET` and `RESEND_API_KEY` set. No email on expiry day or after | Hurts conversion |
| Cron: class reminders | `/api/cron/class-reminders`, `vercel.json` `*/5` | Partial | handoff D (push mocked) | Not provider-verified. A 5-minute cron needs a paid Vercel plan | None (not sold) |

---

## 2. Top 15 findings, ranked by monetization impact

### 1. Anyone can mint an admin session for any academy (Blocker, security)
`app/api/platform/impersonate/exit/route.ts:8-34`, `app/api/platform/demo-mode/exit/route.ts:8-37` and `app/api/platform/impersonate-student/exit/route.ts:8-34` have no auth check at all. Each reads the email to restore from an unsigned cookie (`view_gym_origin`, `demo_mode_origin`, `view_student_origin`), finds the earliest Member with that email, and calls `createSession({ role: "admin", gymId: member.gymId })`. The cookies are `httpOnly`, but that only stops browser JavaScript; any HTTP client can send them. Middleware only checks that a `matflow-session` cookie is present (`middleware.ts:60-63`), so a junk value gets through. One `curl` with `Cookie: matflow-session=x; view_gym_origin=<owner email>` returns a valid admin JWT for that owner's academy. The route forces `role: "admin"`, so a plain member's email also becomes admin. If the email is a platform-admin email that has a Member row (`matflow@craftedsystems.io`), the caller becomes platform admin, because `isPlatformAdmin` is email-based (`api/auth/session/route.ts:56-59`). That gives gym deletion and the GymDatabase CRUD (`api/admin/database/route.ts`).
**Fix (keep the feature, fix it now):** require a valid session whose email is a platform admin before restoring. Store the origin inside the signed JWT, or in an HMAC-signed cookie, not a plain cookie. Never force `role: "admin"`: re-derive the role. No customer should be onboarded until this is fixed.

### 2. Cross-tenant data leak through `/members/**` and `/app/leaderboard` (Blocker, privacy)
The legacy member portal is still routed: middleware redirects only `/admin` (`middleware.ts:48`), and `app/members/layout.tsx:11-12` checks only that a session exists. Its queries have no `gymId`:
- announcements: `app/members/page.tsx:40-43`
- today's schedule: `:44-47`
- the month's attendance for every member of every academy, with names: `app/members/calendar/page.tsx:20-60`
- videos: `app/members/videos/page.tsx:33`, `[id]/page.tsx:17`
- schedules: `schedule/page.tsx:26`
- leaderboards: `leaderboard/page.tsx:96-116,134`

The `/app/leaderboard` copy has the same bug (`app/app/leaderboard/page.tsx:103-116`) and sits in the member nav (`lib/nav-items.ts:30`). An owner reaches it with one click through Settings → View as Student. Any owner on a trial can read a competitor's roster and attendance. That ends the business on first discovery.
**Fix:** delete `src/app/members/**` (or redirect `/members/*` to `/student`). Scope every leaderboard query by `gymId`, or remove the member-role `/app` pages, since students live in `/student`.

### 3. The public invite link allows account takeover and self-reactivation (Blocker, security and owner control)
`registerMember` (`lib/local-auth.ts:179-280`, called by the unauthenticated `POST /api/auth/join`) does two unsafe things:
- **Takeover:** if a Student with that email already exists and has no membership at another gym, it overwrites the Student's `passwordHash` (`:216-226`), and the route then signs the caller in as that student (`api/auth/join/route.ts:55-64`).
- **Self-reactivation:** if a deactivated Member exists at this gym, it sets `approved: true, active: true` and a new password (`:246-258`). A student the owner deactivated, for example for non-payment, can rejoin from the public link.

There is no email verification anywhere in this flow.
**Fix:** if a Student already exists, refuse and route to sign-in plus `join-session`. Never reactivate an owner-deactivated member from the public link: send them to a join request instead.

### 4. The owner can delete or deactivate himself, and admin is "earliest Member" (Blocker, irreversible)
The roster lists the owner's own row with Deactivate/Remove buttons (`app/app/members/page.tsx:21-25`, `MemberActions.tsx:60-77`). The DELETE route has no self-check (`api/admin/members/[id]/route.ts:94-105`). Login decides admin by the earliest `createdAt` Member of the gym (`lib/local-auth.ts:435-439`). After removing himself the owner cannot sign in (his Member row and password are gone), and the next-oldest student becomes admin, with billing access. The trial-expiring cron (`api/cron/trial-expiring/route.ts:25-29`) and gym-approval email (`api/admin/approve-gyms/route.ts:60-71`) also target the earliest member.
**Fix:** hide the actions on the owner row and refuse server-side when `id === ctx.memberId` or when the row is the owner. Identify the owner by an explicit marker (role column or the `owner-` clerkUserId prefix already used at `local-auth.ts:121`), not by row age.

### 5. No way to put existing students on the roster (Hurts conversion)
There is no "Add member", no CSV import and no search (§1, Members rows). The only paths are self-registration through the invite link or a directory join request. An 80-student academy has to get 80 people to make accounts before the owner can take attendance for them. Attendance needs a Member row, so in a 30-person class the 10 who haven't signed up cannot be recorded. This blocks the "first live usage" milestone the trial depends on.
**Fix:** add an owner "Add member" form (name, email optional, belt) and a CSV import. Both create Member rows under the capacity lock and send an optional claim invite. Add name search on Members and Attendance.

### 6. Attendance, the daily loop, is fragile (Hurts retention)
`app/app/attendance/AdminAttendanceClient.tsx`:
- **Wrong default date:** the date defaults to the UTC day (`:21`). From about 6pm US Central onward, an evening class defaults to tomorrow.
- **Generic class types:** they come from the hard-coded `CLASS_TYPES` (`:23,139`), not the academy's schedule, and carry no class time.
- **Same-type classes collapse:** the unique key `@@unique([gymId, memberId, classDate, classType])` (`prisma/schema.prisma:391`), combined with `skipDuplicates` (`api/admin/attendance/route.ts:62-71`), merges a 6am and a 7pm "Gi" class on the same day. The second roll call silently records 0.
- **Empty Location select:** the select has no options (`:154-158`).
- **Owner in the list:** the owner shows up as a member (`:41`).
- **No search and no undo:** no remove or correct path.
- **Cost for 30 people:** 33 interactions (open page, pick type, 30 checks, Record), or Select All plus deselects.
- **Missing tenant check:** `memberIds` are not checked against the gym (`route.ts:62-69`), and streak pushes then go to those ids (`:77-80`).

**Fix:** record against a `ClassSchedule` occurrence (today's classes shown first, in the gym's timezone). Add the time slot or `scheduleId` to the unique key. Add search and "remove check-in". Filter `memberIds` by `{ id: { in }, gymId }`. Exclude the owner by default.

### 7. Commerce is in the owner nav, takes no money, is not sold, and leaks across tenants (Hurts conversion; hide)
- **In the owner nav:** the "Commerce" group (Products/Orders/Inventory) shows for every owner (`lib/nav-items.ts:41-44`).
- **No payment capture:** none exists; checkout says "Payment collected at pickup or by arrangement" (`app/checkout/page.tsx:143`, `lib/email.ts:150`). `POST /api/orders` lets any signed-in user with a gym context decrement stock and trigger a confirmation email (`api/orders/route.ts:29-133`).
- **Cross-tenant storefront:** `/products` lists active products of *all* academies (`app/products/page.tsx:15,41`). `/products/[slug]` resolves any gym's product, inactive ones included (`app/products/[slug]/page.tsx:18-19`). Those products then fail at checkout.
- **Edits break after the first order:** product edit deletes all variants (`api/products/[id]/route.ts:54`) while `OrderItem.variant` has a restricting FK (`prisma/schema.prisma:157`). Delete fails the same way and reports "Unauthorized" (`:108-111`).
- **Contradicts the sales doc:** the doc says commerce is not sold (`MATFLOW-OWNER-SALES-READINESS.md:26`), yet the member welcome email that owners also receive promises "shop the pro shop" (`lib/email.ts:127`).
- **Size:** about 2,966 lines.

**Fix:** remove the Commerce group from `NAV_ITEMS`. Redirect `/app/products|orders|inventory` and `/products|/cart|/checkout|/categories` to `/app`. Make `POST /api/orders` return 410. Drop the pro-shop line from the email. Keep the code in a branch if it might ever be sold.

### 8. Trial is Basic-only, and Pro's headline features are half-built (Hurts conversion to Pro)
During the trial the entitlement plan is `basic` (`lib/entitlements.ts:106-117`), so leads, drop-ins, events, competitions and advanced analytics all render `UpgradeRequired` (`components/UpgradeRequired.tsx:17`) for the whole trial. An owner pays $99 sight-unseen. The first Pro item, the lead pipeline, has no intake at all: no in-app create (`app/app/leads/LeadsClient.tsx:34-44`), no form or widget, and nothing in either repo posts to `/api/leads`. A slug-less POST attaches the lead to an arbitrary first gym (`api/leads/route.ts:41`).
**Fix:** either run trials at Pro level (cap still 100 seats) so owners see what they'd lose, or offer a "Preview Pro" toggle. Add "Add lead" plus an embeddable public lead form per academy before selling the pipeline. Otherwise drop "lead pipeline" from the Pro bullet list.

### 9. A session can point at a gym that no longer exists (the `/api/app/unread-counts` FK error) (Hurts retention, ops noise)
`/api/app/unread-counts` itself never writes ActivityLog (`api/app/unread-counts/route.ts:11-58`). The failing write is `logActivity`, which is fire-and-forget (`lib/activity-log.ts:13-24`, not awaited). Its promise settles after the triggering response has been sent, so the Vercel log line lands on the next invocation in the same warm function. `unread-counts` is polled every 10 s by every open tab (`lib/useUnreadCounts.ts:14,23`), so it is almost always that next invocation.

How a session gets a missing gymId: the JWT carries `gymId` for 7 days (`lib/local-auth.ts:28-41`), and neither `getAuthContext` nor `requireAdmin` re-reads the Gym (`lib/auth.ts:17-56`). The gym row is deleted by the platform (`api/platform/gyms/[gymId]/route.ts:19`) or by approve-gyms "reject" (`api/admin/approve-gyms/route.ts:78`). Platform impersonation sessions (`api/platform/impersonate/[gymId]/route.ts:39-44`) are the likeliest holders. Every `logActivity` call built from that session's gymId then violates `ActivityLog.gymId → Gym` (`prisma/schema.prisma:595,603`). The candidate is any requireAdmin-only writer: `api/orders/route.ts:133`, or owner routes before the 402 check, or the student join/request routes. The same stale session crashes the dashboard at `app/app/page.tsx:149` (`gym.name` on null). `api/auth/session/route.ts:25-53` returns `authenticated: true` with `billing: null`, so BillingGuard never locks out.
**Fix:** in `getAuthContext`, verify the gym exists, and the Member row for admins; clear the cookie and return 401 otherwise. Bump a per-gym `sessionVersion` (or clear sessions) on gym delete. Make `logActivity` skip when `gymId` is empty. Null-guard the dashboard.

### 10. Billing lockout is incoherent (Hurts conversion: revenue leakage and confusing UX)
**Client side:** `BillingGuard` renders the page while the session loads (`components/layout/BillingGuard.tsx:27`). A locked owner sees the server-rendered page, with data, before the client redirect.

**Server side:** these still run for a locked-out owner because they use `requireAdmin` only:
- `GET/PUT/DELETE /api/admin/members/[id]` (`route.ts:11,41,94`)
- `GET /api/admin/schedule` (`route.ts:9`)
- all commerce APIs (`api/products*`, `api/orders*`, `api/inventory`, `api/categories*`)
- `POST /api/upload`
- the server pages members, member detail, instructors, waivers, requests, products, orders and inventory (all `requireAdmin` only; see the page scan)

**Members of a locked gym:** they keep the entire `/members/**` portal, which has no BillingGuard, and the student app.

Each `/app` page that fetches client-side fails 402 with its own generic message, e.g. attendance shows "Failed to record attendance.".
**Fix:** one server-side gate in `app/app/layout.tsx`: when `!hasOwnerAccess`, redirect anything but `/app/billing` and `/app/settings` before render. Switch the remaining mutating routes to `requireOwnerAccess`. Delete `/members/**`.

### 11. Email: wrong copy to owners, contradictory templates, silent when keys are blank (Hurts conversion)
Sent today:
- welcome (owner, member, student)
- belt promotion
- trial-expiring (cron)
- join request submitted / approved / rejected
- announcement
- password reset
- order confirmation (commerce)
- Frank's new-gym and new-student alerts
- gym-approved

**Owner gets the student welcome.** The new owner gets `sendWelcomeEmail` from `api/auth/register/route.ts:110`, whose body is the student copy ("view the class schedule… shop the pro shop", `lib/email.ts:123-133`). It is not the setup-call invite the sales plan's Day 0 expects (`MATFLOW-OWNER-SALES-READINESS.md:176`).

**Frank's alert is stale.** It says "A gym is waiting for approval" with a "Review and Approve" button (`lib/email.ts:228-243`), although sign-up auto-approves (`lib/local-auth.ts:110-113`). It also interpolates the gym name into HTML unescaped.

**Never sent:** `sendClassReminder` (`lib/email.ts:186`), `sendWeeklyRecap` (`:259`) and `LAUNCH_CAMPAIGN_HTML` (`lib/email-templates.ts:5`). The last carries the subject "Built for BJJ. Free for early gyms.", which contradicts $49/$99.

**No email at expiry.** Trial-expiring sends on days 3/2/1 only, to the earliest member. Nothing goes out on the expiry day or after.

**Blank keys:** with no `RESEND_API_KEY`, `send()` logs and returns `{skipped:true}` (`lib/email.ts:21-29`) while every caller does `.catch(() => {})`. The owner gets no signal. With no OneSignal keys, `sendPush` logs "skipped" (`lib/push.ts:36-39`), but `notify` still writes the inbox row, so in-app notifications work.

**Push is sent from:** announcements, promotion, join approve/reject, competition result, waiver revision, streak milestones, class reminders (`api/admin/*` lines listed in §3.5).

**Fix:** write an owner-specific welcome (setup steps plus a booking link). Fix Frank's alert copy and escape it. Add trial-ended and day-0 emails. Delete the unused launch template. Show an owner-visible "email delivery not configured" state on the announcement composer when Resend is absent.

### 12. Kiosk check-in cannot work and should be hidden (Hurts conversion if shown)
`POST /api/kiosk/[slug]` looks up `Member.checkinCode` (`api/kiosk/[slug]/route.ts:45-48`), and no code anywhere writes that field (`prisma/schema.prisma:176`; the only other references are tests). Every code entered on `/kiosk/[slug]` returns "Invalid code". The route is public (`middleware.ts:3`). It has no rate limit, codes are 4-6 digits and not unique, and it records the class type `"training"`, which is not in `CLASS_TYPES`. Its day boundary is the server's UTC midnight (`:54-55`). It is linked only from the platform gym page (`app/platform/gyms/[id]/page.tsx:72`), not from the owner nav, which is good.
**Fix:** remove `/kiosk` from public paths and make both routes 404 until code issuance exists, or build issuance (per-member unique code, owner reveal/reset, rate limit) and tie it to a schedule occurrence.

### 13. Owner APIs ship password hashes, and two edit pages read across tenants (security, hurts trust)
`GET /api/admin/members` returns whole Member rows, `passwordHash`, `checkinCode` and `clerkUserId` included (`api/admin/members/route.ts:9-12`). The attendance GET does the same through `include: { member: true }` (`api/admin/attendance/route.ts:34`), and the member PUT echoes the row (`api/admin/members/[id]/route.ts:80`).

`app/app/products/[id]/edit/page.tsx:15` and `app/app/videos/[id]/edit/page.tsx:16` load by id with no gym or admin check. Any `/app` session, including the member role, can open another academy's product or unpublished video.
**Fix:** use explicit `select` lists. Add `requireAdmin` and `gymId` to both edit pages.

### 14. Status model and small owner UX traps (Hurts retention)
- **Overlapping status notions:** `Member.status` is never read or written (`prisma/schema.prisma:170`). `approved` is never set false, so the Approve button and Approved column are dead (`MemberActions.tsx:51-58`). Capacity counts `active` regardless of `approved` (`lib/member-capacity.ts:66`).
- **Silent failures:** activate at the cap fails silently because `toggle` ignores the response (`MemberActions.tsx:20-29`). The catch-all 401s turn real errors into "Unauthorized" (`api/admin/members/[id]/route.ts:85,109`).
- **Contradictory join copy:** the join page says "Each account belongs to one gym" and counts *inactive* memberships elsewhere (`app/join/[slug]/page.tsx:42-46,72`), while the student app supports several academies (handoff C2).
- **Timezone:** dashboard "today" uses server UTC (`app/app/page.tsx:44`).
- **Wrong badge:** the Waivers badge counts every member when no waiver exists (`api/app/unread-counts/route.ts:36-43`).

**Fix:** drop `status` or make it the single source. Remove the dead Approve UI. Surface API errors. Allow joining when the other membership is inactive. Use `gym.timezone`. Return 0 waivers when there is no active template.

### 15. Dead and duplicate trees (None today, but they caused finding 2)
| Tree | Files | Lines | Routed? |
|---|---|---|---|
| `src/app/admin/**` | 39 | 3,774 | No: every path is redirected to `/app/*` (`middleware.ts:48-52`); native goes to `/native-web-only` |
| `src/app/members/**` | 18 | 2,545 | **Yes**, and it leaks (finding 2) |
| `components/admin/AdminShell.tsx` | 1 | 5 | Not imported (self-described as unused) |
| `components/layout/AdminSidebar.tsx` | 1 | 85 | Used only by the dead `/admin` layout |
| `components/layout/Navbar.tsx` | 1 | 93 | Not imported |
| `components/layout/MemberSidebar.tsx`, `MemberMobileNav.tsx` | 2 | 254 | Used only by `/members` |
| Commerce (owner + storefront + APIs) | — | ≈2,966 | Yes (finding 7) |

The `/admin` copies differ from `/app` (all 25 overlapping files differ), so they are stale forks, not mirrors.
**Fix:** delete `/admin/**`, `/members/**` and the five components in one commit; keep the `/admin → /app` redirect, and add `/members → /student`.

---

## 3. Notes on the specific questions

### 3.1 Commerce
No payment capture exists: no Stripe, and "pay at pickup" copy. It is reachable from the owner nav and is not sold. **Hide it** (finding 7).

### 3.2 Kiosk
It cannot work end to end. When an owner opens `/kiosk/<slug>` they get a branded keypad, and every code returns "Invalid code" (finding 12).

### 3.3 Attendance UX
Recording one class is 3 clicks plus one per member, or Select All. There is no search or schedule link, and the 384-px scroll box (`max-h-96`) holds about 10 visible rows. Bulk works through Select All. It handles 30 people only if all 30 have accounts (finding 5) and the class type is unique that day (finding 6).

### 3.4 Members
- **Invite:** the link auto-admits with no approval (`lib/local-auth.ts:255,270`).
- **Approval:** exists only for directory join requests.
- **Cap:** 100 including the owner, enforced under a lock.
- **Promotion:** transactional, with email and push.
- **Status fields:** `status` (dead), `approved`, `active`, `JoinRequest.status`; inconsistent (finding 14).

### 3.5 Email and push by owner action
| Owner action | Email | Push |
|---|---|---|
| Promote | `promote/route.ts:49` | `promote/route.ts:50` |
| Approve request | `approve/route.ts:61` | `approve/route.ts:66` |
| Reject request | yes | `reject/route.ts:32` |
| Announcement | per-member email, `announcements/route.ts:123` | `announcements/route.ts:48` |
| Competition result | — | `competitions/route.ts:57` |
| Waiver revision | — | `waivers/route.ts:24` |
| Attendance (streak milestones) | — | `attendance/route.ts:78` via `lib/attendance-streak.ts:88,102` |

Instructor, schedule, event, video and drop-in actions send nothing.

**Blank keys:** emails are dropped with a console line only. Push is skipped, but the inbox row is still written.

### 3.6 Pro gating
Server-side `requirePlan("pro")` or `planSatisfies` covers leads, drop-ins, events and competitions (pages plus every API method) and the analytics Pro section. Public endpoints use `gymHasPlanFeature` (leads, dropin). No Pro feature was found reachable on Basic. The nav badge is presentation only (`components/layout/Sidebar.tsx:145`). The flip side: Pro cannot be seen during the trial (finding 8).

### 3.7 Lockout
When the trial expires:
- **Still working:** `/app/billing` and `/app/settings` (by design); the requireAdmin-only routes in finding 10; all of `/members/**`; the student app.
- **Server-redirected:** only `/app/analytics`.
- **Everything else:** client redirect after first paint.

### 3.8 Dead code
See finding 15.

### 3.9 FK in `/api/app/unread-counts`
See finding 9.

### 3.10 Irreversible actions and tenant scoping
Every owner delete control confirms first (grep: every `method: "DELETE"` caller has `confirm()` or a two-step button). Signed waiver templates cannot be deleted. Member delete cascades attendance, belt history and signatures, and the confirm says so (`MemberActions.tsx:33-35`). There is no self-protection (finding 4).

Tenant scoping in `api/admin/**`, `api/members/**`, `api/products|orders|inventory|categories`: every `update`/`delete by id` is preceded by a `findFirst({ id, gymId })` ownership check. Exceptions:
- attendance POST `memberIds` (finding 6)
- the two edit pages (finding 13)
- the storefront pages (finding 7)
- the whole `/members/**` tree and `/app/leaderboard` (finding 2)
- the platform exit routes (finding 1)

### Aside (platform, outside this slice, high risk)
Platform admin is decided by session email alone (`api/auth/session/route.ts:56-59`, `api/admin/database/route.ts:7-16`). There is no email verification on owner sign-up (`lib/local-auth.ts:84-88` checks only Member rows). Someone can register a new academy with a platform-admin address that has no Member row. On `/app/members` the default admin list includes `franklujan@gmail.com` (`app/app/members/page.tsx:15`), but the API default list does not. Worth a separate check.
