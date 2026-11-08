# MatFlow student-side audit (code-only)

Repo: `matflow-app`, branch `codex/matflow-academy-readiness` (HEAD `0c3856c`). Read-only review on 2026-11-08; nothing run, no servers started. All paths are relative to the repo root. "Verified" here means read in the code, not exercised on a device.

---

## 0. Headline

The student app is broad (log, heatmap, streaks, plan, leaderboard, community, My Academy, waivers, proximity check-in, inbox), but it has three problems that hurt both selling to owners and passing App Review:

1. **Account takeover through the public join endpoint.** `POST /api/auth/join` overwrites an existing student's password without checking the old one (`src/lib/local-auth.ts:204-227`). It runs before the duplicate check and outside the transaction, so it sticks even when the call then fails with "already active" (`:239-243`).
2. **An owner who also has a student account with the same email and password is locked out of their own dashboard.** Login tries the Student table first (`src/lib/local-auth.ts:414-416`). The sign-in page sends `isStudent` users to `/student` (`src/app/sign-in/[[...sign-in]]/page.tsx:41-42`), and `/app` sends student sessions back to `/student` (`src/app/app/layout.tsx:19`). Forgot-password also resets the Student row first (`src/app/api/auth/forgot-password/route.ts:50-55`). This hits the exact person we are selling to.
3. **Student engagement never reaches the owner, and the "community" is not the academy's.** Owner-side code never reads training logs, plans or community activity (grep of `trainingSession|gymGroup|studentTrainingPlan` in `src/app/app`, `src/app/api/admin`, `src/lib/analytics-metrics.ts` and `src/lib/activation.ts` finds only the member-role pages `src/app/app/training/page.tsx` and `src/app/app/nominate/page.tsx`). Communities are global groups keyed by a free-text gym name. The first three strangers to nominate a name become its moderators (`src/app/api/student/nominate/route.ts:39-61`). The owner has no control over them.

---

## 1. Portal map and identity model

### Identity tables
- **Student** (`prisma/schema.prisma:194-221`): one global row per email (`email @unique`). It holds the password, the personal belt (`beltRank`), `homeGym` (free text), `weeklyGoal`, training log, plan, community activity and nominations.
- **Member** (`prisma/schema.prisma:160-192`): one row per gym and email (`@@unique([gymId, email])`). It holds the academy's verified belt, attendance, waiver signatures, commitments and personal goals. Its link to a Student (`studentId`) is optional. It has an optional `passwordHash`.
- **Owner**: a Member row with no `studentId`. "Admin" is decided by "first Member row created for the gym" (`src/lib/local-auth.ts:434-439`, `src/app/api/auth/account-delete/route.ts:40-44`). No role column exists.
- **Session**: a 7-day HS256 JWT in the `matflow-session` cookie (`src/lib/local-auth.ts:28-42`). It carries `userType` ("student" or "member"), `studentId`, `memberId`, `gymId` and `role`.

### Portals a person can land in
| # | Portal | Route | Identity used | Guard | Native shell |
|---|---|---|---|---|---|
| A | Student portal | `/student/**` | Student, plus an optional membership context in the session | `userType==="student"`, otherwise redirect to `/app` (`src/app/student/(portal)/layout.tsx:16`) | Allowed (the only intended native surface) |
| B | Member role in the owner app | `/app/**` with `role:"member"` | Member (`requireMember` trusts the JWT `gymId`/`memberId`, `src/lib/auth.ts:58-70`) | Student sessions bounced to `/student` (`src/app/app/layout.tsx:19`) | Blocked: `/native-web-only` (`src/middleware.ts:9,36-38`) |
| C | Legacy members portal | `/members/**` | Member, read from the JWT through `requireMember` (`src/app/members/page.tsx:21`) | Only "has a session" (`src/app/members/layout.tsx:11-12`) | **Not blocked.** `/members` is not in `NATIVE_OWNER_PREFIXES` (`src/middleware.ts:9`) |
| D | Native owner wall | `/native-web-only` | Any non-student session | Students bounced to `/student` (`src/app/native-web-only/page.tsx:16-18`) | Where every Member-type session lands on native |
| E | Owner admin | `/app/**` with `role:"admin"` | Owner Member | Admin only | Blocked |

How C is reached: nothing in the student nav links to it. Inside the owner app, the leaderboard tab and period toggles send member-role users into it: `src/app/app/leaderboard/LeaderboardTabs.tsx:23` and `src/app/app/leaderboard/PeriodToggle.tsx:18` push to `/members/leaderboard`. With no gym context it throws (`requireMember` → "No organization selected", `src/lib/auth.ts:61-63`), and `src/app/members` has no error boundary. `MemberShell.tsx` is never imported anywhere (dead code).

### Redirect rules
- **Login** (`src/app/api/auth/login/route.ts:13`, which calls `authenticateUser`):
  1. Try the Student table by lowercased email (`src/lib/local-auth.ts:383`). On a password match: student session, with `gymId`/`memberId` taken from the newest active, approved Member that has this `studentId` (`:391-394`).
  2. Otherwise find the first Member with that email in any gym (`:422-425`) and check its password. The result is a member session; it is admin only if this is the gym's oldest Member.
- **Sign-in page** (`src/app/sign-in/[[...sign-in]]/page.tsx:41-50`): `isStudent` → `/student`; otherwise native → `/native-web-only`; otherwise `/app`. It ignores `isPlatformAdmin`, has no `next`/return-URL handling, and a "Sign In" from `/join/[slug]` (`src/app/join/[slug]/page.tsx:103-108`) loses the join.
- **Root `/`** (`src/app/page.tsx:19-25`): student → `/student`; anyone else → `/native-web-only` on native, `/app` on web.
- **Native restore** (`src/components/NativeSessionBridge.tsx:155-166, 210`): student → `/student`, anyone else → `/native-web-only`.

### Can one human have two accounts or a confusing landing? Yes, in at least five ways
1. **Owner plus student, same email.** `registerGymOwner` checks only the Member table for duplicates (`src/lib/local-auth.ts:85-88`). `registerStudent` checks only the Student table (`:357-360`). Both rows can coexist. With the same password, every later login is a student session, and the owner cannot reach `/app` again (see Headline 2). With different passwords, the password typed decides the portal. Forgot-password always resets the Student row (`src/app/api/auth/forgot-password/route.ts:50-55`), so the owner password can never be reset.
2. **Member-only humans on native.** A member whose login resolves through Member rather than Student (a legacy row with a password and no Student, or a Student with a different password) gets a member session. On native, that lands on "This app is for students", even though they are a student (`src/app/native-web-only/page.tsx:28-30`).
3. **Owner-converted drop-ins cannot claim a login.** The convert route creates a Member with no password and no `studentId` (`src/app/api/admin/dropins/[id]/convert/route.ts:10-11,68`).
   - Forgot-password skips Members without a hash (`forgot-password/route.ts:53`).
   - The join link fails with "already active… Sign in instead" (`src/lib/local-auth.ts:239-243`). It has already created a Student (`:205-215`) that is never linked, so the person ends up in an empty student portal while the academy's Member row stays orphaned.
4. **Two conflicting membership rules.** Join links and `join-session` enforce "one gym, one student" and count inactive memberships too:
   - `src/lib/local-auth.ts:194-202` (by email)
   - `src/lib/local-auth.ts:296-304` (by `studentId`, no `active` filter)
   - `src/app/join/[slug]/page.tsx:42-46`
   
   Join requests do not enforce the rule: the approval creates a second Member (`src/app/api/admin/requests/[id]/approve/route.ts:39-53`), and the student UI then shows a multi-academy chooser. A student deactivated at gym A can never use gym B's invite link, but can request to join B.
5. **Instructor role is cosmetic.** "Instructor" on `/sign-up` posts to `student-signup` (`src/app/sign-up/[[...sign-up]]/page.tsx:112-116`), which ignores the role (`src/app/api/auth/student-signup/route.ts:10,20`). `/native-web-only` tells users to sign in "with a student or instructor account" (`:61`), but no instructor account type exists.

---

## 2. Feature table

Status key: Works = does what the UI says. Partial = works with notable gaps. Dead = unreachable or no effect. Misleading = the UI promises something the code does not do.

| Feature | Route | Status | Evidence | What a student hits | Why it matters for owner conversion |
|---|---|---|---|---|---|
| Native landing → student sign-up | `/` → `/student/sign-up` | Works | `src/app/page.tsx:27-55`; `src/app/student/sign-up/page.tsx:22-37` | 2 screens, 4 fields, then lands in `/student` | Fast hook; good |
| Web sign-up role picker | `/sign-up` | Misleading | Instructor → student account (`sign-up/[[...sign-up]]/page.tsx:112-116`) | Picks "Instructor", gets a plain student account | Instructors are an owner's key influencers; promises a feature that does not exist |
| Invite-link join | `/join/[slug]` → `/sign-up?join=` → `POST /api/auth/join` | Partial and **unsafe** | No token, any public slug (`join/[slug]/page.tsx:17-24`); password overwrite (`local-auth.ts:216-227`) | Instant active membership, no owner approval | Strangers can join and use seats (Basic counts every active Member); takeover risk |
| One-tap join while signed in | `POST /api/auth/join-session` | Partial | `join-session/route.ts:42-50`; inactive-elsewhere block (`local-auth.ts:296-304`) | Works unless they were ever in another gym | Blocks students moving between academies |
| Find gyms / request to join | `/student/gyms`, `/student/gyms/[slug]`, `POST /api/student/requests` | Partial | Rejection is permanent (`requests/route.ts:30-33`); no expiry or reminder; detail page ignores `approved`/`hidden` and shows the owner's name and raw member count (`gyms/[slug]/page.tsx:14-20`) | A pending or rejected request is a dead end | Public low member counts are embarrassing; a stuck request loses the student |
| Post-approval session | — | Partial | Approval does not refresh the student JWT; check-in uses the session `memberId` (`student-membership.ts:45-58`); My Academy uses DB lookup (`academy/page.tsx:39`) | My Academy shows the gym, but check-in silently does nothing until re-login or switch-gym | The first check-in, which owners would see, does not happen |
| Nominate a gym | `/student/nominate`, `POST /api/student/nominate` | Partial | Creates a global GymGroup by slugified name; first 3 become mods (`nominate/route.ts:39-61`); captured `ownerEmail` is never contacted | "Nominated", then nothing happens for the owner | Lost viral lead; squatting risk (see Community) |
| My Academy | `/student/academy` | Works | `academy/page.tsx:39-130`, scoped by `studentMemberships` | Next 7 days of classes, waiver, verified rank, announcements, videos | Strongest owner-value surface |
| "I'm going" commitments | `POST /api/student/academy/[gymId]/commitments` | Works | Scoped by `requireStudentMembershipForGym` (`commitments/route.ts:20-27`) | A plan, not attendance | Owners see intent |
| Waiver sign / re-sign | `/student/academy#waiver`, `/api/student/academy/[gymId]/waiver` | Works | `waiver/route.ts:13-41`; duplicated at `/members/waiver` and `/app/waiver` | Signs in-app | Legal value for owners. Note: `leave-gym` and account deletion cascade-delete signatures (`schema.prisma` WaiverSignature `onDelete: Cascade`) |
| Proximity check-in | `ProximityPing` → `/api/student/proximity-ping` → `/api/student/attendance/check-in` | Partial | Native only (`ProximityPing.tsx:173`); requires owner lat/lng (`proximity-ping/route.ts:66-68`); window ±60 min (`class-window.ts:21-22`) | On web: nothing. On native without owner location: nothing. Otherwise a sheet appears on launch/foreground inside the fence | The only student path to owner-visible attendance; silently off by default |
| Manual check-in | — | Dead / Misleading | No button; copy says "Attendance is recorded when you check in" (`AcademyClassList.tsx:92`) | Web/PWA students cannot check in at all | Owner dashboards stay empty for web students |
| Training log (manual) | `/student/training`, `POST /api/student/training` | Works with bugs | No date validation (`training/route.ts:29-32`); delete-by-date uses server timezone (`:72-79`); quick-log `gym` field silently dropped (`QuickLogFAB.tsx:36` vs `training/route.ts:23`) | Logs instantly; the chosen gym is lost | Self-logged data never reaches the owner |
| Heatmap / streaks / weekly goal | `/student/training`, `/student` | Partial (inconsistent) | Heatmap uses local day (`TrainingHeatmap.tsx:5-6`); streak uses UTC day (`streaks.ts:9,25-26,44-45`); "this week" and "today" use server timezone (`page.tsx:113,128`); quick-log stores `new Date().toISOString()` (`QuickLogFAB.tsx:33`) | An evening session in the US counts as "tomorrow" in the streak and can show as missed in the ring | Bugs in the hook's core numbers erode trust |
| Attendance streak push | `maybeNotifyStreakMilestone` | Partial | Counts Attendance only (`attendance-streak.ts:70-95`); self-logged sessions excluded | Two separate streak systems that never agree | Confusing |
| Student leaderboard | `/student/leaderboard` | Misleading | Pool is free-text `homeGym`, or the first 500 students platform-wide (`leaderboard/page.tsx:28-36`); self-logged and ungameable checks absent; no opt-in | Ranks against strangers or squatters by self-reported sessions | Owners cannot verify or moderate a "leaderboard" carrying their gym's name |
| Member leaderboard | `/app/leaderboard`, `/members/leaderboard` | Works (web only), duplicated | Attendance-based (`app/leaderboard/page.tsx:49`); tabs jump to `/members` (`LeaderboardTabs.tsx:23`) | Different numbers from the student leaderboard | Three leaderboards, two data sources |
| Personal goals | `/app/leaderboard/goals`, `/members/leaderboard/goals`, `/api/members/goals` | Dead for students | No student-portal page (grep of `personalGoal` in `src/app/student` finds nothing) | Unreachable from the app students use | — |
| Training plan + "who's training today" | `/student/schedule`, home `WhosTrainingToday` | Works / **privacy problem** | Friends are anyone with the same free-text `homeGym` (`schedule/page.tsx:60-70`, `page.tsx:138-152`); `shareSchedule` is on by default (`schema.prisma` Student) | Anyone who types a gym's name sees its students' names and 60-day training plans | Owner embarrassment and a 5.1 data-sharing disclosure gap |
| Nav label "Training Schedule" | `/student/schedule` | Misleading | `StudentShell.tsx:16`; it is a personal plan, not the academy schedule | Looks for class times in the wrong place | — |
| Community | `/student/community`, `/api/student/community/*` | Partial / **unsafe** | Global name-keyed groups; hidden posts still render in full (`community.ts:143-146` no `hidden` filter; `CommunityClient.tsx:451-475`); no block-user; post body has no length limit (`post/route.ts:22-37`); reply push links to the nonexistent `/student/community/post/[id]` (`comment/route.ts:44`) | Can post, like, comment and report; "hidden" does not hide | App Store 1.2 risk; owners see an unmoderated group with their academy's name |
| Notifications inbox | `/student/notifications`, `/api/notifications*` | Works | Aliases `userId` + `student-<id>` (`notifications/route.ts:15-27`) | Inbox rows exist whether or not push works | — |
| Push registration | `OneSignalInit`, `AppDelegate.swift` | Partial / unverified | Links once per full page load, before login (`OneSignalInit.tsx:67-75`); depends on `window.plugins.OneSignal` existing in a remote-URL webview (`:46`); no `logout` anywhere | A fresh sign-up is not linked until the next cold start; a shared device keeps the previous user's pushes | Reminders and announcements are the owner's reason to want the app |
| Notification settings (profile) | `NotificationSettings` | Misleading on native | Uses `window.Notification`/web SDK (`NotificationSettings.tsx:66-75`) | WKWebView shows "This browser doesn't support push notifications" | Looks broken in the App Store build |
| Unread badges | `/api/app/unread-counts` | Works | 10s poll (`useUnreadCounts.ts:14-23`) | — | — |
| PWA / service worker | `public/sw.js`, `PWARegister`, `PWAInit` | Dead | `PWARegister` never imported; `PWAInit` unregisters `/sw.js` (`PWAInit.tsx:18-27`); manifest describes "Gym management platform", theme `#0fe69b` (`public/manifest.json`) | No offline support; install prompt only | — |
| Referral share | `ShareMatFlow` | Dead | `?ref=<studentId>` (`ShareMatFlow.tsx:14-15`) is never read | Shares a link; no attribution | Viral loop unmeasured; leaks a raw id |
| Gym Store on student home | `/student` | Misleading | Product prices rendered, no link (`page.tsx:449-462`); not native-gated | Prices shown with nothing to buy | Contradicts the "no pricing text in native" checklist (`APP_STORE_SUBMISSION.md:333`) |
| Profile belt | `/student/profile` | Works | Labeled "Personal belt", with an explanation (`profile/page.tsx:197-205`) | Clear | — |
| Account deletion | `/student/profile` → `POST /api/auth/account-delete` | Works (with gaps) | `account-delete/route.ts:55-64`; leaves Notification rows, ActivityLog names, public avatar blob (never deleted; no `del()`), OneSignal alias; JWT stays valid | Deleted in two steps | Meets 5.1.1(v) basics |
| Data export (student) | — | Missing | Privacy page says to email (`privacy/page.tsx:72-75`) | Must email Frank | — |
| Leave gym | `/app/profile` → `POST /api/student/leave-gym` | Dangerous | Hard-deletes the Member using any session `memberId` (`leave-gym/route.ts:10-13`), cascading attendance, belt history and waiver signatures | Only reachable on web `/app` | Destroys the owner's records; an owner calling it deletes their own row, making the next-oldest Member "admin" (`local-auth.ts:434-439`) |
| Legacy members portal | `/members/**` | Dead-ish | No nav entry; throws without gym context | Error page if reached | Confusing duplicate |
| Member-role training/community/nominate in `/app` | `/app/training`, `/app/community`, `/app/nominate` | Dead for its real audience | Redirect when the Member has no `studentId` (`app/training/page.tsx:14`, `app/community/page.tsx:19`, `app/nominate/page.tsx:14`); people who reach member-role `/app` are mostly Member-only | Bounced to `/app` | — |

---

## 3. Answers to the ten questions

### Q1. Onboarding
- **Native, to first logged session: 3 screens and 1 modal.** `/` → "Create student account" → `/student/sign-up` (first name, last name, email, password) → `/student` → floating "+" (QuickLogFAB, defaults to 60-minute class) → Save.
  - iOS asks for push permission at cold launch, before any context (`ios/App/App/AppDelegate.swift:17-19`).
- **Joining an academy by invite link: 2 screens.** `/join/[slug]` → `/sign-up?join=slug` → `/student`. This is instant and has no owner approval.
- **Joining through discovery: about 4 screens plus an indefinite wait.** `/student/gyms` → `/student/gyms/[slug]` → request (optional message) → owner approves in `/app/requests` → push "You're in" (if push is linked). Check-in then stays dead until re-login (see table).
- **Dead ends:**
  1. **Academy not on MatFlow** → Nominate. It creates a global community; the captured `ownerEmail`/`ownerPhone` is never contacted (`nominate/route.ts:26-36`). It only shows up for the founder.
  2. **Pending request** → no expiry, no reminder, no owner nudge beyond one email and push (`requests/route.ts:46-66`).
  3. **Rejected request** → permanent; the unique constraint blocks re-requests (`requests/route.ts:30-33`, `schema.prisma` JoinRequest `@@unique([studentId, gymId])`).
  4. **Ever a member elsewhere** → invite links refuse (`local-auth.ts:194-202, 296-304`).
  5. **Owner-converted drop-in** → cannot obtain a login (see section 1).
  6. **Community after nomination** → group 4 onward enters "pending vouch" and depends on stranger moderators (`nominate/route.ts:48-60`; `CommunityClient.tsx:358-368`).

### Q2. Community
- **Who can post:** any active GymGroupMember (`post/route.ts:27-33`). Groups are created only by nominating and keyed by `gymName.toLowerCase()` slug (`nominate/route.ts:39`). They are global, not gym-scoped: no `gymId` on GymGroup (`schema.prisma` GymGroup) and no link to the Gym (`nomination-claim.ts:15-17` says so).
- **Moderation:** the first 3 nominators become active mods (`nominate/route.ts:46-60`). Mods can approve, promote, hide and delete (`approve/route.ts`, `promote/route.ts`, `moderate/route.ts`). The academy owner has no role. No platform or admin surface reads PostReport or GroupPost (grep of `src/app/platform`, `src/app/api/platform`, `src/app/app`, `src/app/api/admin` finds nothing).
- **Reports:** a report auto-hides a post at 3 reports (`report/route.ts:7,36-45`). But "hidden" posts are still returned (`community.ts:143-146`) and rendered with full body to every member, with just a yellow tag (`CommunityClient.tsx:451-475`). There is no block-user feature, so App Store guideline 1.2 is only partly met.
- **Embarrassment risk: high.** Anyone can create "<Real Academy Name>" before the owner exists and become its moderator. Posts have no length cap. Real names, self-reported belts and session counts of members are shown (`community.ts:181-205`).

### Q3. Proximity check-in
- **What is wired matches Phase 1 (foreground):**
  - Native only (`ProximityPing.tsx:173`).
  - Runs 2.5 s after launch and on every foreground (`:177-190`).
  - Checks eligibility first, then the existing permission without auto-prompting; an explainer with a 7-day cooldown appears (`:140-165`).
  - Takes a one-shot position (`:110-115`), sends it to the server, which computes distance with haversine (`proximity-ping/route.ts:119-125`).
  - Issues a 5-minute arrival token bound to student, member and gym (`arrival-token.ts:27-35`). The check-in endpoint re-verifies the token and the class window, and derives every Attendance field server-side (`check-in/route.ts:49-91`).
  - Coordinates are not stored. Phase 2 (background geofence) is not built, which is correct.
- **No owner-set location:** GET returns `eligible:false, reason:"no_gym_coordinates"` (`proximity-ping/route.ts:66-68`). Nothing is shown to the student or the owner. The geofence default is 200 m (`schema.prisma` `geofenceRadiusM @default(200)`). The only setter is `GymLocationCard` in `/app/settings`.
- **Web/PWA:** no behavior at all, and no manual fallback.
- **Gaps:**
  - It uses the session `memberId`, so it is dead right after a join-request approval.
  - "outside" and "inside_no_class" results are silently ignored (`ProximityPing.tsx:126-130`).
  - Info.plist ships the `NSLocationAlwaysAndWhenInUse` string and claims the app uses location to "suggest your home gym". No such feature exists (`ios/App/App/Info.plist:36-39`).

### Q4. Notifications
- **Inbox:** works. `notify()` writes Notification rows first, then pushes (`push.ts:134-171`).
- **What fires:** join request to owner, approve, reject, announcement, belt promotion, waiver revision, comment reply, attendance streak, competition result, cron class reminders, and test.
  - Grep of `notify(`: `requests/route.ts:58`, `comment/route.ts:39`, `admin/announcements/route.ts:77`, `admin/members/[id]/promote/route.ts:50`, `admin/waivers/route.ts:24`, `admin/requests/[id]/approve|reject`, `admin/competitions/route.ts:57`, `lib/attendance-streak.ts:88`, `lib/class-reminders.ts:160`.
- **Dead or broken:**
  - Reply push URL `/student/community/post/<id>` does not exist (`comment/route.ts:44`).
  - Announcement URL `?tab=announcements` is ignored by `/student` (no `searchParams` in `page.tsx`).
  - Announcements and waivers only target Members that have a `studentId` (`admin/announcements/route.ts:70-75`), so Member-only members get nothing.
  - The device is linked only at first mount (`OneSignalInit.tsx:67`). Login and sign-up use client navigation (`router.push`), so new users are not linked until a full reload or cold start.
  - The native link depends on Cordova JS being present in the remote-origin webview (`OneSignalInit.tsx:46`; the site serves no `cordova.js`). The only evidence it works is a note in `SESSION-WRAP-UP-2026-04-17.md:20`. It needs a device check.
  - No `OneSignal.logout()` exists anywhere, so pushes follow the device after sign-out or deletion.
  - The web SDK asks for permission on page load with no user gesture (`OneSignalInit.tsx:106-108`).
  - The readiness doc already keeps reminders out of sales claims (`docs/ACADEMY-READINESS-HANDOFF.md`, Packet D).
- **Unread counts:** working, polled every 10 s.

### Q5. Training log, heatmap, streaks, weekly goal, leaderboard, goals
- **Data sources do not agree:**
  - The self-logged TrainingSession feeds the log, heatmap, streak, weekly ring and student leaderboard.
  - Attendance feeds the member leaderboard, the attendance-streak push and owner analytics.
  - A check-in at the gym never appears in the student's log or streak. The student's log never appears to the owner.
- **Timezones are inconsistent** (see table): UTC for the streak, local time for the heatmap, server time for weekly and today.
- **Leaderboards: three.** Student (self-logged, `homeGym` pool or platform-wide), `/app/leaderboard` (attendance), `/members/leaderboard` (attendance, duplicated components).
- **Personal goals:** only in the Member portals (B and C), unreachable from the student portal. The weekly goal (1-7) is the student-side equivalent (`profile/route.ts:99-116`).

### Q6. Belt and rank
- **Clear where it matters:** My Academy labels the verified rank ("Verified rank recorded by {gym}") and separates the personal rank (`academy/page.tsx:184-201`). Profile says "Personal belt" (`profile/page.tsx:197-205`). Promotion writes only Member (`ACADEMY-READINESS-HANDOFF.md` Packet C).
- **Inconsistent elsewhere:** these all show the self-reported Student belt unlabeled, as "X belt":
  - shell header belt bar (`StudentShell.tsx:175-217`, from `layout.tsx:21,36`)
  - community posts, comments and members (`community.ts:148,188`)
  - student leaderboard (`leaderboard/page.tsx:67,85`)
  - training-plan friends (`schedule/page.tsx:100,140`)
  
  The legacy `/members` pages show Member (verified) belt. A white belt can call themselves black in front of their academy's community.

### Q7. Deletion, export, privacy
- **Account deletion:** present and two-step (`DeleteAccountSection.tsx:21-43`, `account-delete/route.ts:25-64`). It blocks owners with an orphan warning (`:33-53`). It deletes Student plus Members, which cascades the academy's attendance, belt history and waiver signatures.
- **Left behind after deletion:**
  - Notification rows (no FK, `schema.prisma` Notification)
  - ActivityLog names
  - Vercel Blob avatar (public URL, `avatar/route.ts:34-37`, never deleted)
  - OneSignal alias
  - The 7-day JWT
- **Data export:** none for students.
- **Privacy page:** says nothing about other students seeing your name, belt, training schedule, session counts or posts (leaderboard, community, who's training). It names Supabase (`privacy/page.tsx:57-60`). The support email is inconsistent: `frank@craftedsystems.io` on the privacy page versus `support@mymatflow.com` in `account-delete/route.ts:47`.
- **Sign in with Apple:** not required (email/password only).

### Q8. Session handling
- **Flow:** `/api/auth/token` returns the raw httpOnly JWT to page JavaScript (`token/route.ts:16-24`), on web as well as native. `NativeSessionBridge` stores it in Capacitor Preferences, which is UserDefaults (plaintext, not Keychain) (`NativeSessionBridge.tsx:69-89`). On launch or foreground without a cookie, it POSTs `/api/auth/restore`, which re-sets any signature-valid JWT (`restore/route.ts:16-34`).
- **Weaknesses:**
  - **No revocation.** Logout only deletes the cookie (`logout/route.ts:6-8`). Password reset does not invalidate sessions (`reset-password/route.ts:59-70`). Deletion leaves the token valid. A stolen token works for 7 days.
  - **Fixed 7-day expiry with no refresh** (`local-auth.ts:31`). The bridge re-stashes the same token, so native students are forced to sign in again every week. This is a retention problem in a habit app.
  - **JWT claims trusted for Member routes.** `requireMember` never re-checks `active`/`approved` (`auth.ts:58-70`). A removed member keeps reading `/api/members/announcements|schedule|videos|calendar` (which includes other members' attendance, `calendar/route.ts:38-80`) until expiry. The student-portal resolvers do re-check (`student-membership.ts:51-58,110-115`).
  - **`/native-web-only` sign-out** is a plain form POST (`native-web-only/page.tsx:51-58`). It does not clear Preferences, shows a JSON page, and the next foreground restores the session.
  - **`webContentsDebuggingEnabled: true`** for both iOS and Android in the shipping config (`capacitor.config.ts:18,26`): the web inspector is open in release builds.
  - **One HS256 secret** signs sessions, arrival tokens and reset tokens, and session verification checks no `aud`/`purpose` (`local-auth.ts:50`, `restore/route.ts:24`). It is a hygiene issue, not exploitable today, because claims are self-referential.

### Q9. Membership scoping in student and member APIs (every `prisma.*` call checked)
- **Scoped correctly:**
  - `academy/[gymId]/commitments|waiver` (`requireStudentMembershipForGym`)
  - `proximity-ping`, `attendance/check-in` (session membership re-read, schedule constrained by `gymId`)
  - `switch-gym` (active+approved)
  - `requests/[id]` (by `studentId`)
  - `training`, `training-plan`, `visibility`, `avatar`, `profile` (own `studentId`)
  - community routes (group membership checked)
  - all `/api/members/*` (`gymId` + `memberId` from the JWT)
- **Gaps:**
  1. `/api/members/*` trusts stale JWT membership (above).
  2. `leave-gym` deletes whatever `session.memberId` is, owner included (`leave-gym/route.ts:10-13`).
  3. `requests` POST accepts any `gymId`, including unapproved or hidden gyms (`requests/route.ts:26-44`).
  4. `/student/gyms/[slug]` exposes any gym's schedule, owner name and member count without checking approved/hidden (`gyms/[slug]/page.tsx:14-20`).
  5. `/api/student/profile` GET lists up to 200 gym names and 200 group names to any student (`profile/route.ts:32-46`). Low risk.
  6. `community/promote` and `approve` let a mod act on any `studentId` row in the group (fine). The real exposure is that mod status is itself unearned (Q2).
- **Cross-academy schedule, announcement or video leaks:** none found. The student home queries content only for active, approved memberships (`page.tsx:29-33,173-203`).

### Q10. Passwords, reset, rate limits, enumeration
- **Password policy:** 6 characters minimum, no other checks (`student-signup/route.ts:16`, `join/route.ts:22`, `reset-password/route.ts:21`).
- **Rate limiting:** none anywhere (no limiter in `src`). Login, forgot-password, join, nominate, report and test-push are unthrottled.
- **Reset flow:** a 1-hour JWT carries the first 20 characters of the bcrypt hash, so it is single-use (`forgot-password/route.ts:63-71`, `reset-password/route.ts:53`). It does not revoke sessions. It cannot reset an owner who also has a Student row, or a password-less Member.
- **Enumeration:**
  - Student sign-up: "An account with this email already exists" (`local-auth.ts:360`).
  - Owner register: 409 `EMAIL_TAKEN` (`register/route.ts:57-64`).
  - Join: "You're already a member of **{Gym}**" (`local-auth.ts:199-201,301-303`). This reveals which academy an email belongs to.
  - Forgot-password returns success either way, but only awaits the mail send when the account exists (`:83`), which is a timing oracle. It also logs the email and existence flags to production logs (`:25,41-47,58,62`).
- **Account takeover:** `/api/auth/join` (Headline 1).

---

## 4. Top 15 findings, ranked by impact

1. **Account takeover through `/api/auth/join`** (`src/lib/local-auth.ts:204-227`, before the throw at `:239-243`).
   - Anyone with a victim's email and a gym slug sets the victim's Student and Member password, and gets a session if the victim has no active membership there.
   - **Fix:** if a Student exists for the email, never touch `passwordHash`. Require sign-in first (redirect to `/sign-in?next=/join/slug` and use `join-session`), or verify the supplied password with bcrypt. Make the error generic. Add a regression test.
2. **Owner locked out by a same-email student account** (`local-auth.ts:85-88,357-360,414-416`; `forgot-password/route.ts:50-55`).
   - **Fix:** at login, when both an owner Member and a Student match, prefer the owner on web and offer a "switch to student view". Add an explicit `isOwner` (or role) column instead of "first Member created". Make forgot-password reset all matching credentials, or ask which account.
3. **Student engagement is invisible to owners** (no owner-side reads of TrainingSession, plans or community).
   - **Fix:** add a "Student app engagement" owner card for the owner's members: app-active members this week, self-logged sessions, check-ins, waiver signatures, commitments. Count active app members in activation. This is the conversion story.
4. **Community is global and squat-able, "hide" does not hide, and there is no block** (`nominate/route.ts:39-61`; `community.ts:143-146`; `CommunityClient.tsx:451-475`).
   - **Fix:**
     - Filter `hidden:true` posts for non-mods.
     - Add block-user and a platform report queue (App Store 1.2).
     - Cap the post length.
     - Link each GymGroup to a Gym on claim (schema change already proposed) and make the academy owner the moderator.
     - Until then, label groups "student-run, not affiliated with {name}".
5. **Privacy: free-text `homeGym` exposes other students** (`schedule/page.tsx:60-100`; `page.tsx:138-152`; `leaderboard/page.tsx:28-36`; `shareSchedule @default(true)`).
   - **Fix:** scope "friends" and leaderboard pools to verified co-members (shared active Member `gymId`) or approved group members. Default `shareSchedule` to false. Update the privacy page.
6. **Proximity check-in is off unless the owner sets a location, and absent on web** (`proximity-ping/route.ts:66-68`; `ProximityPing.tsx:173`; `AcademyClassList.tsx:92`).
   - **Fix:** surface "Set your gym location to enable student check-in" in the owner setup checklist. Add a manual "I'm here" check-in on My Academy during the class window (owner-togglable, labeled as self-reported). Resolve membership from the DB, not the JWT, so it works right after approval.
7. **Sessions: no revocation, fixed 7-day expiry, raw token exposed to JS, inspector on** (`local-auth.ts:31`; `token/route.ts`; `restore/route.ts`; `capacitor.config.ts:18,26`).
   - **Fix:**
     - Add a `sessionVersion`/`tokenVersion` on Student/Member checked in `getSession`; bump it on logout-all, reset and delete.
     - Use sliding refresh (re-issue when under 3 days remain, and re-stash).
     - Limit `/api/auth/token` to native UA plus same-origin.
     - Move storage to Keychain (e.g. a secure-storage plugin).
     - Set `webContentsDebuggingEnabled:false` for release.
8. **`leave-gym` hard-deletes academy records and can delete the owner** (`leave-gym/route.ts:10-13`).
   - **Fix:** require a student session. Refuse when the member is the owner. Set `active:false` (or anonymize) instead of deleting, so attendance and waiver history are kept. Account deletion should likewise anonymize Member rows rather than cascade-delete the owner's waiver signatures.
9. **Membership rules contradict each other and create dead ends** (`local-auth.ts:194-202,296-304`; `join/[slug]/page.tsx:42-46`; `requests/route.ts:30-33`; drop-in convert).
   - **Fix:** pick one rule: allow multi-academy, since the UI already supports it. Count only active memberships. Allow a re-request after rejection (cooldown). Let an invite link claim an existing password-less Member by email verification.
10. **Push linkage is fragile and has no logout** (`OneSignalInit.tsx:46,67-75`; no `logout`).
    - **Fix:** call link on every session change (after login, sign-up, switch-gym and restore). Call `OneSignal.logout()` on sign-out and delete. Verify on a device that `window.plugins.OneSignal` exists in the remote-URL webview; if not, bridge through a tiny Capacitor plugin or `@capacitor/push-notifications`. Move the iOS permission prompt to after sign-in.
11. **Rate limiting and enumeration** (none anywhere; `local-auth.ts:199-201,360`; `forgot-password/route.ts:25-62,83`).
    - **Fix:** add Upstash/Vercel KV limits on login, forgot, join, sign-up and nominate. Return a generic "could not join" message. Make forgot-password always do the same work (send asynchronously through a queue) and stop logging emails. Raise the minimum to 8 characters with a breached-password check.
12. **Stale-JWT trust in `/api/members/*` and member-role `/app`** (`auth.ts:58-70`).
    - **Fix:** re-read the Member with `active/approved` in `requireMember`, as `requireStudentMembership` already does.
13. **Personal versus verified belt shown unlabeled in social surfaces** (`StudentShell.tsx:175-217`; `community.ts:148,188`; `leaderboard/page.tsx:67`; `schedule/page.tsx:140`).
    - **Fix:** in social and academy contexts, show the academy-verified belt when the viewer and subject share an academy. Otherwise label it "self-reported".
14. **Self-logged data and attendance never reconcile; timezone bugs** (`streaks.ts:25-45`; `TrainingHeatmap.tsx:5-6`; `page.tsx:113,128`; `training/route.ts:72-79`; quick-log `gym` dropped).
    - **Fix:** store a local date key with each session (client-supplied `YYYY-MM-DD` plus timezone). Compute streaks and weeks in the student's timezone. Auto-create (or merge) a TrainingSession on confirmed check-in. Persist or remove the quick-log gym field.
15. **App Store and legacy cruft** (`/members` not native-blocked, `src/middleware.ts:9`; Gym Store prices on native home, `page.tsx:449-462`; native `NotificationSettings` says "unsupported", `NotificationSettings.tsx:66-69`; Info.plist "suggest your home gym" claim; Instructor role; dead `sw.js`, `PWARegister`, `MemberShell`; `?ref=` ignored; double-rendered children, `StudentShell.tsx:202,234`).
    - **Fix:**
      - Add `/members` to the native redirect (or delete the portal and repoint the `LeaderboardTabs`/`PeriodToggle` pushes to `/app/leaderboard`).
      - Hide the store in native.
      - Render a native-aware notification status.
      - Correct the purpose strings and remove the unused Always key.
      - Drop or implement the Instructor role.
      - Remove the dead SW code.
      - Read `?ref`.
      - Render the shell's children once.

---

## 5. Not verified (needs a device or a live run)
- Whether `window.plugins.OneSignal` exists in the Capacitor webview pointed at `https://app.mymatflow.com`, and whether any external_id has ever been linked from iOS.
- Whether WKWebView actually wipes the httpOnly cookie on app kill (the bridge's premise).
- Real geofence behavior and accuracy on device.
- Production data counts: how many Student/Member same-email pairs exist, how many password-less Members exist, how many name-squatted groups exist.
