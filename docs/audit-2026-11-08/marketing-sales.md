# MatFlow marketing site and sales funnel audit

Audited 2026-11-08, read-only. Live pages fetched with GET on 2026-11-08 and saved under `scratchpad/live/`.
Repos: `matflow-landing` (branch `codex/matflow-academy-readiness`, 6 commits ahead of `main`; live == `main`, verified byte-identical for `/`, `/gym-owners.html`, `/systems.html`, `/vs/kicksite.html`, `/gyms/houston.html`, `/sitemap.xml`) and `matflow-app` (12 commits ahead of `main`; live app root HTML is the `main` version).

Evidence tags: **[LIVE]** fetched from production; **[MAIN]** same as live (git `main`); **[BRANCH]** only on the readiness branch (not live); **[CODE]** read in source; **[ENV]** from `vercel env ls` (names only, no values read); **[INFER]** inference, stated as such.

Headline: the branch fixes most false claims, but **none of it is live**. Today's live site still sells kiosk check-in, class reminders, order confirmations, "Free for small academies" and a 194-technique library, and the primary homepage CTA sends owners to the student app. Separately, the funnel has almost no follow-up machinery: the welcome email sent to new owners is a student template that mentions the pro shop, the trial-expiring cron very likely never runs in production (no `CRON_SECRET`), and the inquiry form has no delivery configured.

---

## 1. Funnel map (cold owner to paid subscription)

### 1.1 Entry points

| Entry | URL | What the owner sees | CTA text and target | Leak or dead-end |
|---|---|---|---|---|
| Google search "bjj gym software" | `https://mymatflow.com/gym-owners.html` (title "MatFlow for Gym Owners \| Jiu Jitsu Gym Management Software") | Live H1 "Run Your Academy on MatFlow", features, pricing | "Start 30-Day Trial" to `https://app.mymatflow.com/sign-up` (hero, nav, 2 pricing cards, bottom CTA) [LIVE gym-owners.html] | Best page in the funnel, but see 1.3 |
| Google "{x} alternative" | `/vs/kicksite.html`, `/vs/gymdesk.html`, `/vs/zen-planner.html`, `/vs/teamup.html` | Comparison table | Body CTA "Start 30-Day Trial" to `/sign-up`; **nav CTA says "Join Free" to `/student/sign-up`** (e.g. `vs/kicksite.html:45`) | Owner reading a comparison sees two competing CTAs; the always-visible one is the student one. On mobile the nav shows only "Join Free" (`content.css:53-58`) |
| Comparison | `/vs/bjjlink.html` | BJJLink compare | Body CTA "Start Free" to `/student/sign-up` | **Owner-intent page sends owners to the student app** |
| Google "bjj gyms in houston" (city) | `/gyms/{austin,chicago,denver,houston,los-angeles,miami,new-york,phoenix,san-diego}.html` | Student-oriented gym finder copy, "Updated April 2026" | "Start Free" to `/student/sign-up` only | No owner CTA anywhere in the body. Only route to owners is the nav link "For Gym Owners" (hidden on mobile, `content.css:57`). The nominate promise "We reach out to the owner and invite them to claim their page" (see 2) has no machinery |
| Blog | `/blog/` + 5 posts | Student-oriented (training log, belts, picking a gym, apps) | "Start Free" to `/student/sign-up` | Zero owner CTA on 6 pages. Audience is students, not owners |
| Homepage | `https://mymatflow.com/` | H1 "The Home of Brazilian Jiu Jitsu" | **Primary (red, filled) "Join Free" to `/student/sign-up`**; secondary outline "For Gym Owners →" to `gym-owners.html` (`index.html:520-521` [MAIN]); nav CTA "Join Free" (student) | **The owner is the buyer, but the homepage's dominant CTA is the free student app.** Owner path is one extra click through a ghost button. On mobile (`index.html:481-482`) `.nav-links{display:none}` hides the whole nav including both CTAs; there is no hamburger (`script.js` has a `mobileMenuBtn` handler but no page renders that button) |
| Outbound email (April 2026) | CTA "Claim Your Free Spot" to `https://mymatflow.com` (`src/lib/email-templates.ts`) | See 4 | Lands on homepage with student CTA | Leak, and the offer ("free access, pay nothing") contradicts $49/$99 |
| Systems | `/systems.html` | See 1.4 | "Book a Free Mat Health Check" (anchor `#apply`) | Not a software path; a consulting lead form |
| App root | `https://app.mymatflow.com/` [LIVE = main] | "MatFlow Gym Management for Jiu Jitsu"; two cards | "Start free trial" to `/sign-up`; "Create student account" to `/student/sign-up` | Live copy has no price or trial length; branch (`src/app/page.tsx`) adds "30 days free, no card; then Basic $49/mo or Pro $99/mo" and "Start 30-day trial" [BRANCH] |

### 1.2 Conversion path

1. `gym-owners.html` -> "Start 30-Day Trial" -> `https://app.mymatflow.com/sign-up`.
2. `/sign-up` step 1: first name, last name, email, optional phone, password (min 6 chars) ("Create your account"). No mention of trial or price on the live page [LIVE a_sign-up]. Branch changes one line (`src/app/sign-up/[[...sign-up]]/page.tsx`, 2-line diff) [BRANCH].
3. Step 2: **"I am a..." role picker** (Academy Owner / Student / Instructor, `page.tsx` ~line 230). An owner who clicked "Start 30-Day Trial" must choose their role again. Extra step and a chance to pick Student by mistake.
4. Step 3: gym name, slug, timezone (default `America/Chicago`) -> `POST /api/auth/register` (`src/app/api/auth/register/route.ts`). Creates academy + owner member atomically, `subscriptionStatus: "trialing"`, `trialEndsAt = now + 30d`, `approved: true` (`src/lib/local-auth.ts:108-113`). No card, no verification email, no email confirmation.
5. Emails fired (best effort, `route.ts:108-121`): `sendWelcomeEmail` to the owner and `notifyFrankNewGymPending` to `franklujan@gmail.com`.
6. Redirect to `/app` dashboard; four-milestone setup checklist.
7. Founder queue `/platform/sales` shows the new academy (owner name/email/phone, priority ladder). This is the only founder-side visibility.
8. Day 27-30: owner goes to `/app/billing` -> Stripe Checkout. **Never verified against Stripe**: 0 of 20 sandbox stages run, "BLOCKED" (`MATFLOW-OWNER-SALES-READINESS.md` section 13). Paid conversion is therefore unproven end to end.

### 1.3 Where it leaks (summary; detail in section 7)

- Live homepage: student CTA is primary. [MAIN `index.html:520`]
- Mobile: no nav at all on `index.html` and `gym-owners.html`; only "Join Free" (student) on content pages.
- 15 of 22 indexable pages (9 city + 6 blog) have no owner CTA; `vs/bjjlink.html` points to the student app.
- Role picker after the owner already chose "Start 30-Day Trial".
- Welcome email is a student email (see 3).
- The "Talk to us"/"Get a Walkthrough" demo path is a bare `mailto:frank@mymatflow.com` (live: `gym-owners.html:512`, branch adds subject `MatFlow walkthrough`). No calendar link, no demo video, no screenshots on the page, no form.
- No pricing page of its own; pricing is an anchor (`#pricing`) on `gym-owners.html`. Fine for now, but there is no OG image/title for "pricing" queries.
- Trial-expiring email and conversion nudges are weak or not running (see 3).
- Payment path unverified.

### 1.4 What `/systems.html` is

It is **not** a MatFlow software page. Title "MatFlow Systems | Growth and Retention Consulting for Jiu Jitsu Gyms", H1 "Your mats are full of talent. Your systems should be too." It is a done-with-you consulting offer (audit of ten systems: lead gen, follow-up, sales, onboarding, retention, churn, marketing, social, branding/merch). Conversion goal: a "Free Mat Health Check" application form (`#apply`), posting JSON to `/api/systems-inquiry`. It carries the line "first 10 systems audited" (unverified social-proof framing) and says "run by people who train". It sits in the main nav of every page as "Systems" and in the footer as "MatFlow Systems". Effect on the funnel: a second, competing owner CTA ("Free Health Check", red button in its own nav) next to the software trial, and it blurs the pitch (software vendor vs agency). It is on `gym-owners.html` too ("Book a Free Mat Health Check" between pricing and the final CTA). The page itself is on `main` and live unchanged (branch did not touch it).

### 1.5 Brand and visual mismatch (red vs tan)

- Marketing site accent is red `#dc2626` (`index.html` `:root --accent`, hover `#b91c1c`) on `#080808`, Outfit font from Google Fonts.
- App accent is tan `#c4b5a0` on `#0a0a0a` (live app root and sign-up HTML [LIVE]). Transactional emails in `src/lib/email.ts` are red again (`wrap()` comment "red (#dc2626) accents"), as is the launch campaign.
- Result: the owner clicks a red CTA and lands in a tan product; first impression of continuity breaks right at the sign-up step. This is a real but secondary issue; fix after the claims and CTA problems.

---

## 2. Claims consistency table

Legend for status: OK = consistent with readiness doc; **BAD** = contradicts the doc's Verified or Not-sold lists; FIXED = BAD on live, fixed on branch only.

Sales-readiness doc (`MATFLOW-OWNER-SALES-READINESS.md`) reference points: trial 30 days no card (section 1); Basic $49 up to 100 active members including the owner (section 1); Pro $99 unlimited; Pro adds lead pipeline, drop-ins, events, competitions, advanced analytics (section 1); NOT SOLD: commerce/pro-shop/inventory/orders, member-dues collection, multi-location, custom branded apps, turnkey kiosk check-in, automated class reminders, guaranteed priority support (section 1, "Not sold promises"); no annual plan; no "free forever for new academies"; zero customers, zero revenue.

| # | Claim | Live (main) | Branch | Doc | App billing page | Verdict |
|---|---|---|---|---|---|---|
| 1 | "Self-service kiosk" attendance | `gym-owners.html:533` "Check in members via the admin panel or self-service kiosk"; `index.html:584` "kiosk check-in" | Removed from both; only left in `vs/bjjlink.html` as *BJJLink's* feature ("Yes (kiosk app)") | Not sold; "Do not demo the kiosk" (sec. 6 item 7) | n/a | **BAD live, FIXED on branch.** Also `LAUNCH_CAMPAIGN_HTML` item 03 "Kiosk check-in with custom codes" (April blast) |
| 2 | "Class reminders. Auto-sent." / "order confirmations" | `gym-owners.html:569` "Welcome emails, order confirmations, belt promotion alerts, class reminders. Auto-sent." | Card removed | Reminders "built and tested locally with push mocked; not verified"; commerce not sold | n/a | **BAD live, FIXED branch.** Note "order confirmations" implies a pro shop |
| 3 | Commerce / pro shop / inventory | Live `gym-owners.html` hints via "order confirmations"; welcome email text says "shop the pro shop" (`src/lib/email.ts:123-134`, **sent today to every new owner**); `LAUNCH_CAMPAIGN_HTML` item 04 "Built-in pro shop with orders and inventory" | Landing clean; **email.ts unchanged** | Not sold | Not mentioned | **BAD in email code on both branches** (not fixed anywhere) |
| 4 | "Free for small academies" | `index.html:525` hero stat "Free for small academies" (+PT `:636`) | Replaced with "30-day trial for academies" | "Free forever for new academies: Not offered (deliberate)" | "early free plan with Basic features" appears only in a legacy status banner (`BillingClient.tsx:185`) | **BAD live, FIXED branch.** Also: `LAUNCH_CAMPAIGN_HTML` "first 50 gyms ... free access ... Pay nothing" and subject "Free for early gyms" (April blast) |
| 5 | "Free forever" | `blog/best-jiu-jitsu-apps.html`, `gyms/san-diego.html`, `vs/bjjlink.html` | Same pages still say "free forever" | Applies to **students** only (Verified) | n/a | OK if clearly about students. `san-diego.html` and `best-jiu-jitsu-apps.html` should be re-read to confirm they say "for students". Branch changed the MatFlow paragraphs on `vs/kicksite|gymdesk|teamup|zen-planner` to "free for students", but `vs/bjjlink.html` still contains "free forever" |
| 6 | Trial length | "30-Day Trial", "No credit card", "Month to month" | Same + post-trial explainer | 30 days, no card | "30 day free trial for new gyms" (`BillingClient.tsx:352`); live app root says "Start free trial" with no length | OK. Live app root and sign-up omit the length (branch adds it on root) |
| 7 | Basic limit and seat definition | `gym-owners.html` "Up to 100 active members" (no owner caveat) | "Up to 100 active members, including you" + explainer "Basic counts every active member ... including your own owner account" | Owner counts (server-enforced) | Branch: "Up to 100 active members, including your own owner account" (`BillingClient.tsx:14`). **Main app billing says only "Up to 100 active members"** (`git show main:...BillingClient.tsx:14`) | **BAD live (omits owner seat), FIXED branch both sides.** Also `vs/*.html` live say "up to 100 active members" without owner seat |
| 8 | Pro badge | `gym-owners.html:612` "Most Popular" on Pro | "Adds growth tools" / "For academies over 100 active members" | Pro for >100 members | Branch: "For academies over 100 members" (`BillingClient.tsx:289`); main: "Most Popular" | **BAD live (false social proof with zero customers), FIXED branch** |
| 9 | Pro feature list | Lead pipeline, Drop-ins, Events, Competition tracking, Advanced analytics, Unlimited members | Same | Same | Billing: "Everything in Basic; Unlimited members; Lead pipeline & drop-ins; Events & competitions; Advanced analytics" | OK, all consistent. One naming nit: marketing says "Instructors ... assign to events and drop-ins" (branch scopes this to Pro); billing says nothing |
| 10 | Basic feature list | Includes "Basic analytics", "Standard support" (live) | "Standard support" removed, "Basic analytics" kept | Basic includes analytics? doc lists Pro as "advanced analytics" only. "Guaranteed priority support" not sold | Billing Basic list has no analytics line | Mostly OK. "Standard support" was an unsupported promise on live; fixed on branch |
| 11 | "194 techniques" | `gym-owners.html:539` "Track belts, stripes, and 194 techniques" | Removed | Not in Verified list | n/a | **BAD live (unverified number), FIXED branch** |
| 12 | Member dues | Silent live (implies "billing"?) | "Keep your current dues-payment setup" + every comparison page "No. Keep your current dues setup" | Not sold; dues stay with owner | n/a | FIXED branch. Live comparison tables say nothing about dues, which understates the biggest gap vs competitors |
| 13 | "All in one" | `vs/bjjlink.html`, `blog/best-jiu-jitsu-apps.html`, `blog/how-to-pick-a-bjj-gym.html`, `gyms/{denver,miami,new-york}.html` | Several removed (the "all in one BJJ app" H3 and sentence); `how-to-pick-a-bjj-gym`, `denver`, `miami`, `new-york`, `vs/bjjlink` still contain "all in one" | Overclaim vs "Not sold" list | n/a | Partial. Re-grep after merge |
| 14 | "We reach out to the owner" (city pages) | 4 city pages (`austin, denver, houston, los-angeles`) say "We reach out to the owner and invite them to claim their page **for free**" | Removed "for free"; **commitment to reach out is kept** | Open decision #6 in handoff | App: nominations are stored and shown on `/platform/nominations`; **no outreach tooling, no email, no automation** (`src/app/api/student/nominate/route.ts`) | Promise with no process behind it. "for free" on live contradicts $49 |
| 15 | Competitor prices | Live: Kicksite "from July 2026", GymDesk "$75", Zen Planner $99, TeamUp $119 (July), BJJLink "Admin+ pricing on request" | Kicksite/GymDesk/BJJLink re-verified Oct 24 (Kicksite $49/$99/$149/$199 by student count; GymDesk $75-$125; BJJLink Black $49+1% / Coral $149). Zen Planner $99 and TeamUp $119 still dated July 2026; their page meta "Updated July 2026" | n/a | n/a | OK on branch; stale for 2 of 5; dated claims are honest |
| 16 | JSON-LD / OG price | Live `index.html` offer `price 0` only | Branch: three offers (students $0, Basic $49, Pro $99) | n/a | n/a | OK on branch |
| 17 | Student welcome/Home copy | n/a | n/a | n/a | `sendWelcomeEmail` says "view the class schedule, track belt progression, shop the pro shop, and check your attendance history" | **BAD**: sent to *owners* on sign-up (see 3) |
| 18 | Social proof | "first 10 systems audited" (`systems.html`); "Most Popular" Pro badge; hero "Built by people who train" | Pro badge fixed; "first 10 systems audited" untouched | **Traction: none. Never use as testimonial/traction** | n/a | Medium risk. "first 10" is ambiguous (aspirational?) and reads as a claim of 10 audits; verify or reword |
| 19 | Trial-expiring email wording | n/a | n/a | n/a | Email: "Your MatFlow free trial is ending soon. Subscribe now ..." no price; subject "ends in 1 days" | Copy gap, grammar bug (see 3.5) |
| 20 | Landing `Landing/` folder | Live `/Landing/` returns 404 [LIVE]; folder no longer in `main` tree (commit `7d725f3` "Remove stale project folders") | n/a | Handoff Packet E "E3" says it still has old claims | n/a | **Resolved on `main` already**; handoff note is stale |

Net: 10 live claims are BAD (rows 1,2,4,7,8,11 plus the 3 email/template rows and the student welcome email). The branch fixes 7 of them on the website; the **app's `email.ts` welcome email and the launch campaign template are not fixed in either branch**.

---

## 3. Lead capture and follow-up

### 3.1 Marketing-site form: `api/systems-inquiry.js`

- Form on `/systems.html#apply`; fields: name, email, phone, gym, city/state, website/Instagram, active members, monthly revenue, "fix in 90 days" chips, other decision makers, readiness, notes. Honeypot field `website`. Required: name, email, gym, city, members, fix, ready.
- Delivery (`api/systems-inquiry.js`): needs `RESEND_API_KEY` + `SYSTEMS_INQUIRY_FROM` (Resend email to `SYSTEMS_INQUIRY_TO` default `frank@mymatflow.com`) and/or `SYSTEMS_INQUIRY_WEBHOOK_URL`. With neither it returns **503 `delivery_not_configured`**.
- **`vercel env ls` on project `matflow-landing` returns "No Environment Variables found" [ENV].** Therefore the endpoint 503s, and the page JS falls back to showing a prefilled `mailto:` link ("We couldn't send that automatically. Click here to send it by email instead", `systems.html:1046`). Net: **form submissions are never stored or emailed by the site; a visitor must click the fallback mailto and send it themselves.** Any visitor who sees the error and does not click is lost. (GET on the live endpoint returns the expected 405, confirming it is deployed but not configured.) No CRM sync, no auto-reply to the submitter.
- No analytics event on submission (see 6).

### 3.2 Walkthrough/demo requests

`mailto:frank@mymatflow.com` (`?subject=MatFlow%20walkthrough` on branch). Goes to Frank's inbox; no auto-reply, no calendar scheduling link, no tracking.

### 3.3 App `/api/leads` (`src/app/api/leads/route.ts`)

- It is the **academy's own** prospect pipeline (Pro feature; `Lead` model has `gymId`). `GET` returns the logged-in owner's leads; `POST` is public and unauthenticated, intended for an academy's own "demo form".
- **Nothing on the marketing site calls it** (no `fetch('/api/leads')` in `matflow-landing`).
- Hazard: with no `gymSlug`, `POST` assigns the lead to `prisma.gym.findFirst()` (route.ts, comment "For general MatFlow leads (no specific gym), use the first gym"). If that arbitrary first gym is on Pro, a stranger can inject a lead into a real customer's pipeline. Unauthenticated, no rate limit, no captcha. Not a MatFlow-prospect path.
- Conclusion: **MatFlow's own prospects have no lead model.** The only stores for MatFlow-side prospects are `GymDatabase` (scraped academies, statuses `lead, contacted, demo, negotiating, signed, lost` in `DatabaseClient.tsx:33`) and `GymNomination`.

### 3.4 Gym nomination (student -> unlisted academy)

`POST /api/student/nominate` creates `GymNomination` (gym name, city, state, optional owner email/phone, notes), a `GymGroup`, and group membership. Seen by Frank at `/platform/nominations` (and counts on the platform home). **No email goes to the nominated owner, no notification to Frank, no link to `GymDatabase`**. Branch adds review-match hints and safer claim (still manual). So the city-page claim "We reach out to the owner" depends entirely on Frank doing it by hand. It is a genuine warm-lead source (a student at that gym asked for it) that is untapped.

### 3.5 Trial sign-up

On `POST /api/auth/register` success (`register/route.ts:108-121`):

1. **Welcome email** `sendWelcomeEmail(email, name, gymName)` (`src/lib/email.ts:123-134`): sender "Frank from MatFlow <frank@mymatflow.com>" via Resend; subject "Welcome to {gymName}"; headline "Welcome to {gymName}."; body: "Your account on MatFlow is ready. You can now view the class schedule, track belt progression, **shop the pro shop**, and check your attendance history." CTA "Open MatFlow" -> `https://app.mymatflow.com`. This is the **student** welcome copy sent to the **academy owner**, names the owner's own gym as the thing they're welcomed to, promises a pro shop, and contains nothing about setup, the 30-day clock, the pricing, or a call. The readiness doc's outreach plan says "Day 0: Welcome email (automatic) -> Confirm access; invite to a setup call". **That email does not exist.** It is also sent fire-and-forget (`void Promise.resolve(...).catch`), so a Resend failure is invisible. Resend key exists in Production [ENV]. Sender domain verification status not checked.
2. **Frank notification** `notifyFrankNewGymPending` to `franklujan@gmail.com`: eyebrow "New Gym Signup", headline "**A gym is waiting for approval.**", CTA "Review and Approve" -> `/platform/approve-gyms`. But gyms are **auto-approved** on registration (`local-auth.ts:113`). The email is misleading; the CTA leads to a queue that does not gate access. It does however give Frank gym, name, email, phone: the only real-time lead alert.
3. No drip: the doc's Day 1, 3, 7, 14, 21, 27 touches (section 8) are manual. Nothing in the app sends any of them.

### 3.6 Trial-expiring cron (14 and 3 day)

`vercel.json`: `0 14 * * *` -> `/api/cron/trial-expiring`. Code (`src/app/api/cron/trial-expiring/route.ts`):

- Only one window: gyms with `subscriptionStatus = trialing` and `trialEndsAt` in `(now, now+3d]`. **There is no 14-day email.** A gym in the last 3 days gets the email **every day** (about 3 emails: 3, 2, 1 days), not a one-time "3 days" message. There is no de-duplication ledger.
- Recipient = `members orderBy createdAt asc take 1` = earliest member, not the registration-marked owner. For fresh signups this is the owner; the Sales Queue explicitly rejects this heuristic as wrong for legacy/imported academies (`sales-queue.ts` header).
- Content (`email.ts:174-184`): eyebrow "Trial Ending", headline "Your trial ends in N day(s)", body "Your MatFlow free trial is ending soon. Subscribe now to keep managing your gym with MatFlow." CTA "Choose a Plan" -> `/app/billing`. No price, no plan guidance (Basic vs Pro), no personal data (members added, check-ins), no founder contact. **Subject: `Your MatFlow trial ends in ${daysLeft} days`** is always plural ("1 days").
- **The cron probably never fires successfully.** `CRON_SECRET` is absent from the Production env list [ENV: 14 variables listed, none named CRON_SECRET]. Vercel only sends `Authorization: Bearer ...` if `CRON_SECRET` is set; the route returns 401 otherwise. On `main` the check was `authHeader !== \`Bearer ${process.env.CRON_SECRET}\`` which compares against the literal "Bearer undefined" and also 401s (header absent). The branch change (`!process.env.CRON_SECRET ||`) makes this explicit and hardens it. **Inference [INFER]: no trial-expiring email has ever been sent from production; same for `/api/cron/class-reminders`.** Verify with `get_runtime_logs` for `/api/cron/trial-expiring`.
- Receives: academy owner only; nothing to Frank.

### 3.7 Is there any automated or manual touch for MatFlow's own prospects besides the founder queue?

| Touch | Exists? | Notes |
|---|---|---|
| Founder queue `/platform/sales` | Yes | Post-signup only. Shows owner contact (when the registration marker resolves), trial days, setup n/4, last activity, recommended action. Read-only: no mailto/tel buttons, no export, no notes, no "contacted" state |
| New-signup alert to Frank | Yes | Misleading "waiting for approval" copy |
| Welcome email to owner | Yes but wrong template | See 3.5 |
| Trial-expiring email | Coded, likely not running | See 3.6 |
| Onboarding/activation emails (day 1, 3, 7) | **No** | Doc plan is manual |
| Abandoned sign-up (step 1 completed, no academy) | **No** | No record kept: accounts created on step 3, student/role rows created on step 2 |
| Inbound inquiry (systems form / walkthrough) | mailto only | Form not wired (env empty) |
| Nomination follow-up to owners | Manual only | |
| CRM | **Partial, DIY**: `GymDatabase` status field + notes + owner name, and a campaigns tool | Not a CRM: no activity timeline, no tasks, no sequence, no email-reply capture |
| Pipedrive | **Not referenced** in `matflow-app` or `matflow-landing` (grep, case-insensitive, both repos, and the app's docs). The Pipedrive connector exists only in Frank's tooling (account-level MCP: deals, persons, organizations, leads, notes, activities, stages). Nothing syncs |
| Calendar booking link | None | |

---

## 4. The outbound engine

### 4.1 What exists

| Piece | Where | What it does |
|---|---|---|
| `GymDatabase` model | `prisma/schema.prisma:648-676` | Name, owner name, email, phone, website, address, rating, lat/lng, status (`lead...lost`), notes, `source` default `google_maps`, `googlePlaceId` unique |
| Import scripts | `scripts/import-gyms.ts` (Apify dataset `oT9alRdtH8vxRdwqU`, "TOTAL = 720"), `scripts/monitor-and-import.ts` (hard-coded per-state Apify run IDs for ~30+ states), `scripts/import-dataset.ts`, `import-with-latlng.ts`, `backfill-latlng.ts` | Google Maps scrape of BJJ gyms via Apify, mapped to `GymDatabase` |
| Email scraping | `scripts/scrape-emails-overnight.ts` | For every `GymDatabase` row with a website but no email, runs Apify actor `betterdevsscrape/contact-details-extractor` (5 pages per site, depth 1, same-domain) in batches of 200 and writes found emails back. Run overnight |
| Database UI | `/platform/database` (`DatabaseClient.tsx`, 841 lines), `/platform/database/map` | Search, filter by state/status, group-by, edit status and notes, map view |
| Campaigns | `/platform/campaigns`, `/new`, `/[id]`, `/[id]/report`, `/reports`; API `/api/platform/campaigns/**` | Compose subject/HTML, audience select, send, per-campaign report (sent, opened, clicked, unsubscribed, failed) |
| Sender | `src/app/api/platform/campaigns/[id]/send/route.ts` | Resend, `Frank from MatFlow <frank@mymatflow.com>`, `replyTo franklujan@gmail.com`, caps 1,000 per request, skips already-sent and unsubscribed, adds open pixel, click wrapper, `List-Unsubscribe` + `List-Unsubscribe-Post` headers, an injected footer "You received this because your gym is listed on Google. Unsubscribe" |
| Audiences | `all_students`, `all_admins`, `database_leads`, `database_leads_{state}`, `database_leads_unsent`, `test` | **Includes `all_students` and `all_admins`**: the same engine blasts real customers/students |
| Broadcast | `/api/platform/broadcast` | Creates an Announcement in **every gym** (title prefixed "[MatFlow]"), not email |
| Template | `src/lib/email-templates.ts` `LAUNCH_CAMPAIGN_*` | Subject "Built for BJJ. Free for early gyms."; offer "The first 50 gyms that sign up get free access ... Pay nothing"; lists kiosk, pro shop, inventory; CTA "Claim Your Free Spot" to `mymatflow.com` |

### 4.2 Has it been used?

Yes, in April 2026 (git history, no DB access to confirm counts):
- 2026-04-10 `47ba682` "Add Google Maps links, Database Leads audience, launch email template".
- 2026-04-10 `8127b88`: "Created second campaign targeting 2,011 unsent leads with broader 'best gyms in the country' messaging" (commit body). So at least two campaigns, a national one, with a ~2,000+ address audience, by that date.
- 2026-04-11 "Add unsubscribe system for campaign emails", "Add Opened and Clicked columns", "master Campaign Reports page", "Unsubscribed card".
- 2026-04-12 sender changed to Frank from MatFlow.
- Whether it still goes out, response rates, number of sends and number of unsubscribes/complaints: **Access Needed** (read-only production DB, Resend dashboard). If the April campaign made the "free access for the first 50 gyms" offer, those recipients may have been promised something that conflicts with today's pricing (`MATFLOW-OWNER-SALES-READINESS.md`: "Never offer a discount that contradicts published $49/$99 pricing").

### 4.3 Legal soundness (CAN-SPAM, US) and provenance

This is an engineering read, not legal advice.

| CAN-SPAM requirement | Status |
|---|---|
| Honest From/Reply-To and routing | OK. "Frank from MatFlow" at the owned domain; reply to Frank. |
| Non-deceptive subject | Questionable. "Free for early gyms" is accurate only to the extent the "first 50" promise is honored. Today's product is $49/mo after a 30-day trial. |
| Clear that it's an ad | The body is plainly promotional; no explicit tag required for commercial messages where the recipient is a business, but the footer should still identify the message as an advertisement/solicitation. Present footer says only why they got it. |
| **Valid physical postal address** | **Missing.** Template footer: "MatFlow, The training companion built for jiu jitsu, mymatflow.com". Injected footer: "You received this because your gym is listed on Google. Unsubscribe." No street address or PO box anywhere in `email-templates.ts`, `send/route.ts` or `email.ts`. **This is a violation (15 U.S.C. 7704(a)(5)(A)(iii))**, up to roughly $50k per email under the statute. Easy to fix, high severity. |
| Clear opt-out, honored within 10 business days | Mostly OK. Link in footer, `List-Unsubscribe` headers, `EmailUnsubscribe` table, send path filters unsubscribed. **But** the one-click header advertises `List-Unsubscribe-Post: List-Unsubscribe=One-Click` while `api/unsubscribe/route.ts` only exports `GET` (verified: only `export async function GET`). Mail clients' one-click is a `POST`; it will 405 and the unsub silently fails for Gmail/Yahoo one-click (their 2024 bulk-sender rules require working one-click). Also `GET` unsubscribe means link scanners can unsubscribe people accidentally. Separately: `all_students`/`all_admins` mailings honor the same unsubscribe list. |
| Don't harvest/dictionary-attack addresses | Scraped addresses came from a contact-detail scraper over the businesses' own public websites (page limit 5, depth 1, same domain). CAN-SPAM prohibits sending to addresses obtained by *automated harvesting from websites that state they won't share addresses*; the scraper does not check robots.txt/ToS (no check in `scrape-emails-overnight.ts`). Risk is moderate: B2B, public business contact data, but undocumented. |
| Provenance record | **None.** `GymDatabase.source` defaults to `google_maps`; there is no per-row `emailSource`, no scrape date, no ToS/robots note, no LIA doc. The Google Maps scrape itself (via Apify) is against Google Maps' terms, a platform/ToS risk rather than a CAN-SPAM one. |
| Non-US recipients | `GymDatabase` is US states per scripts; no GDPR/CASL/Brazil LGPD guard. Brazil is a stated cultural market (PT toggle); if any BR/CA/EU addresses were included, those regimes are stricter (CASL requires consent). Not checked. |
| Tracking | Open pixel + click wrapper on every message with no disclosure. Not unlawful in the US for B2B; poor deliverability signal. |
| Deliverability | Cold sending from the **same domain and sender (`frank@mymatflow.com`) as password-reset and welcome email** (`email.ts` FROM is identical). A spam-complaint spike on the campaign hurts transactional deliverability for every real user. Should be a separate subdomain/sender. |

### 4.4 Is it the right growth channel for a zero-customer product? (opinion)

Probably not as the *first* channel, and not in its current form.
- A cold blast to thousands of scraped addresses with an "early access/free" hook trades the founder's one scarce asset (sender reputation at the product domain) for low reply rates. B2B cold email to small gym owners typically returns single-digit percent opens-to-replies; with an unproven billing path (0/20 sandbox stages) and a product with zero reference customers, there is nothing to deliver on a "yes".
- What the product actually needs now is five to ten *founder-led pilot academies*, not 2,000 impressions. The doc's own go/no-go ("Founder-led no-card trials: GO", paid launch "Conditional GO" only with Frank watching) says the same.
- Better channels for the first 10: (a) personal outreach to 50-100 academies *from the existing `GymDatabase`*, hand-picked, 1:1 (the DB is useful as a prospect list even if the blast tooling isn't); (b) nominations: students asked for those academies, so a warm "N of your students already asked for you on MatFlow" email is the highest-converting message in the whole system and is not being sent; (c) local BJJ communities, IBJJF/regional tournament rosters, Facebook groups where Frank is a participant; (d) the vs/ pages and SEO long-tail over time.
- If cold email continues: separate sending subdomain and domain warm-up, physical address, working one-click POST unsubscribe, corrected claims, honest offer, small batches, reply handling in a real inbox/CRM (Pipedrive) rather than `franklujan@gmail.com` replies.

---

## 5. Pricing and packaging critique (opinion)

Facts from the maintained comparison pages (branch, verified Oct 24): Kicksite $49 (0-25), $99 (26-50), $149 (51-100), $199 (101+), all tools; GymDesk $75-$125 for up to 100 depending on Gymdesk Payments; BJJLink Black $49 + 1% fee or Coral $149; Zen Planner from $99 (July, stale); TeamUp from $119 (July, stale). Every one of them includes member billing/dues; MatFlow does not.

- **$49 Basic / 100 seats** is attractively below every competitor at 51-100 members ($149 Kicksite, $100-$125 GymDesk), and the same as BJJLink's entry. The 100-seat cap with the owner counted is fair but a trap: an academy with 100 students plus 4 coaches plus the owner is over by 5 and gets an upgrade prompt on day one. The cap is also described in three ways in three places ("100 active members", "including you", "including your own owner account"). Pick one phrase.
- **The cliff**: $49 -> $99 at member #101 doubles the price. Competitors step gradually ($49/$99/$149/$199). A mid-size academy (80-130 members, the sweet spot for pro-level BJJ gyms) sits right on the cliff. A middle tier or a 150-200 cap would convert better, but not before there is a first customer.
- **Pro differentiation is weak.** Pro = unlimited members + lead pipeline + drop-ins + events + competitions + advanced analytics. Only unlimited members is something a growing gym *needs*; the other features are the ones an owner of a 30-member gym may value most (leads, events), but they're locked behind the double price. Fixing the pitch (Pro is "for over 100", doc and branch now say this) is correct; consider unlocking the lead pipeline on Basic as the acquisition hook, which also improves the story ("MatFlow finds you students").
- **The real packaging gap is dues.** Owners buy gym software to bill members. MatFlow says plainly "Keep your current dues-payment setup", which is honest but means the owner runs MatFlow *plus* a billing system. At $49 they are comparing against "free spreadsheet plus Stripe/Zelle", not against Kicksite. The product is closer to a "BJJ progression, waiver and student-app" add-on. Price accordingly (it justifies $49 only if the student app is the differentiator).
- **First paying customer needs** (realistic): a working Checkout that has been rehearsed with Frank watching (currently 0/20 stages run), a way to import their member roster (CSV import not in the Verified list; check), a one-click student invite, a working founder call and a hands-on setup, a credible answer to "what about my dues?", and a reference they can ask. Price will not be the reason they say no.
- **Annual plan / founder pricing.** Not offered (deliberate per the doc). For the first 5-10 academies a founder-pricing offer (e.g. lock $49 for 12 months, or 50% for the first 3 months after the trial for the first 10 academies, with a written grandfather clause) is warranted and cheap; it should be a *written, published, capped* offer, not the April "free for the first 50" claim. An annual plan can wait until ~10 paying customers (Stripe price objects, proration and refund policy to design). Do not discount below published list without a Frank decision.
- **Trial.** 30 days no-card is generous and right for the founder-led model. The 14-day mid-trial touch the doc plans is the one that matters; it is not automated.

---

## 6. SEO and measurement basics (marketing site)

### 6.1 Per-page metadata (live == main for `/`, `gym-owners`, `systems`; 22 indexable pages; all have GA, canonical, OG image, viewport)

| Page | Title (chars) | Meta description | H1 | Notes |
|---|---|---|---|---|
| `/` | "MatFlow \| The Home of Brazilian Jiu Jitsu. Track Training, Find Gyms, Build Community." (86) | 206 chars, "Free for students, forever" | "The Home of Brazilian Jiu Jitsu" | Title and description too long (cut at ~60/155). Student-oriented, no owner keywords |
| `/gym-owners.html` | "MatFlow for Gym Owners \| Jiu Jitsu Gym Management Software" (58) | Live: "...Start a 30-day free trial, no credit card. Plans from $49/mo." (good) / branch longer (271 chars) | Live "Run Your Academy on MatFlow"; branch "Run your BJJ classes and keep students connected." | Branch description is 271 characters, will truncate. Branch H1 is more benefit-led but loses the keyword "academy" |
| `/systems.html` | "MatFlow Systems \| Growth and Retention Consulting for Jiu Jitsu Gyms" (68) | 205 | "Your mats are full of talent. Your systems should be too." | Fine; competing for the same audience |
| `/vs/*.html` (5) | "MatFlow vs X" (54-59) | 176-298 (gymdesk 298, kicksite 267: truncated) | "MatFlow vs X" | High intent; table rows and dated prices are good content. Trim descriptions to ~155 |
| `/gyms/*.html` (9) | "Brazilian Jiu Jitsu Gyms in {city}" 57-63 | 127-133 | same | OK for local intent, thin, no real gym listings. "Updated April 2026" |
| `/blog/*` (6) | 41-60 | 148-166 | OK | Student-intent; zero owner pull |

### 6.2 Technical checklist

- **Sitemap** `/sitemap.xml`: 23 URLs, all 200; `lastmod` on live still 2026-04-08 for the ten pages the branch edited (branch bumps to 2026-10-24/25). Image sitemap entry points to `og.svg` (OG tags use `og.png`). Acceptable. Not listed: nothing missing. Sitemap includes `systems.html`.
- **robots.txt**: `User-agent: *`, `Allow: /`, `Disallow: /api/`, sitemap URL. Fine. `.vercelignore` excludes `*.md` and the email preview HTML, so `CHANGELOG-since-last-email.md`, `SEO-SETUP.md` are not served (verified `main` commit `fcd75d6`).
- **Search Console**: `SEO-SETUP.md` step 1 says to verify via a meta tag; **no `google-site-verification` tag is present** in `index.html` (grep count 0). Verification may exist via DNS/GA; unverified. Without GSC you can't see which queries bring owners.
- **GA4** `G-DG0JV4232C`: present in `<head>` on all 22 pages (`gtag('config', ...)` only). **No conversion events are defined**: grep for `gtag('event'` / `dataLayer.push` across the repo returns nothing. Cross-domain: CTAs go to `app.mymatflow.com` (different subdomain) with no `linker` config and no GA in the app was checked, so the trial-start conversion is invisible. Nothing records: click on "Start 30-Day Trial", `systems-form` submit, mailto click, scroll to pricing. Section 5 of the readiness doc already flags this ("Marketing-site funnel analytics: Unknown").
- **OG/Twitter**: `og.png` 1200x630, 131 KB, present on all pages; `og:image:alt` set on home. Social unfurls OK.
- **Canonical**: present, `https://mymatflow.com/...` on every page. `index.html` canonical `/` fine. No `hreflang` although the home page has a client-side EN/PT toggle (PT is JS-injected text only, not indexable).
- **Structured data**: `SoftwareApplication` + `Organization` on home; one JSON-LD on every other page. Publisher on home is "Crafted Systems" (the footer says "A Crafted Systems product").
- **Page weight / speed**: no build step. Inline CSS: `index.html` ~9 KB, `gym-owners.html` ~10 KB, `systems.html` ~17 KB (total HTML 29/37/54 KB); content pages use shared `styles.css` (2,199 lines) + `content.css`, both render-blocking and loaded by every content page even though they use a subset. Fonts: Google Fonts "Outfit" 300-900 (7 weights) on home, gym-owners, systems (render-blocking stylesheet; `preconnect` only to fonts.googleapis.com, not to fonts.gstatic.com). A 600px blurred, animated hero glow (`filter: blur(80px)` + `pulse` animation) on home and gym-owners costs GPU on low-end phones. Overall small pages; no red flags beyond font weights and the animated glow.
- **Mobile nav**: `index.html`/`gym-owners.html` (`@media (max-width: 768px) { .nav-links { display: none; } }`): the whole nav disappears. Hero CTAs remain (so the hero still converts), but "Owner Sign In", the language toggle, and the nav CTA are gone and the page has no way to reach Pricing/Systems/Blog until footer. Content pages (`content.css:53-58`) keep only the nav CTA ("Join Free", the student one). No hamburger anywhere despite `script.js` `mobileMenuBtn` logic being dead code on the new pages.
- **Accessibility**: the branch contains table contrast repairs. Not audited otherwise.
- **Trailing slash and clean URLs**: pages are `.html`; Vercel serves both; canonical is the `.html`. Fine.
- **Live app SEO**: `https://app.mymatflow.com/` title "MatFlow", description "The Jiu Jitsu training companion for students and academies". `app.` is a sign-in surface; fine.
- **Speed measurements**: not run (no network tooling beyond curl). Recommend PageSpeed Insights on `/gym-owners.html` after the branch deploys.

---

## 7. Top 12 funnel findings (ranked by expected impact on getting the FIRST paying academy)

Owners: **Copy** = copy change, **Code** = code change (Claude Code, Lane A/B), **Frank** = Frank decision/action (Lane C).

| # | Finding | Evidence | Fix | Owner |
|---|---|---|---|---|
| 1 | **Branch with all claim fixes is not live.** Live site still sells kiosk, class reminders, order confirmations, "Free for small academies", 194 techniques, "Most Popular" Pro badge, "Standard support", and omits the owner seat | Section 2 rows 1,2,4,7,8,10,11; live == `main` | Ship `codex/matflow-academy-readiness` landing to production (Lane B release with rollout record and rollback; it is 6 copy/CSS commits, static HTML) | Frank decision (release go) then Code |
| 2 | **Payment path is unproven.** 0 of 20 Stripe sandbox stages run; first checkout can't be promised | `MATFLOW-OWNER-SALES-READINESS.md` sec. 13; handoff Packet G | Frank creates the `MatFlow Billing QA` sandbox and authenticates the Stripe CLI (the only blocker), then run `scripts/stripe-lifecycle.mjs`. Until then use "founder-assisted, Frank watching" for the first subscription | Frank (action), Code (run lifecycle) |
| 3 | **Welcome email to every new owner is the wrong email**: student template, "shop the pro shop", no setup steps, no call invite, no trial date or price | `src/lib/email.ts:123-134`, `register/route.ts:108` | Add `sendOwnerWelcomeEmail`: trial end date, 4 setup steps with deep links, Basic/Pro and the 100-member rule, "reply to book a 15-minute setup call" (calendar link), no commerce. Replace the call in `register/route.ts`. Rename the Frank alert to "New academy signed up" with a link to `/platform/sales` | Code (+Copy) |
| 4 | **Trial-expiring cron probably never runs and sends one weak daily email**: `CRON_SECRET` missing in Production; no 14-day touch; recipient is earliest member; "1 days" | [ENV] 14 vars, no CRON_SECRET; `cron/trial-expiring/route.ts`; `email.ts:174` | Set `CRON_SECRET` (Frank-blind relay), confirm with runtime logs. Rework to day-14, day-7 and day-2 touches with a sent-ledger (no repeats), owner resolved via registration marker, include price + their setup stats, fix pluralization, BCC/notify Frank | Frank (env), Code |
| 5 | **Homepage primary CTA is the student app**; owner CTA is a secondary ghost button; mobile hides the entire nav. Same for `vs/bjjlink`, 9 city pages and 6 blog posts | `index.html:520-521`, `index.html:481-482`, `content.css:53-58`, section 1.1 | Homepage: two equal hero buttons "I run an academy -> Start 30-day trial" and "I train -> Join free", or a single owner-first hero on `gym-owners.html` (and send paid traffic there). Add an owner CTA band to every `vs/`, `gyms/`, `blog/` page and fix the `vs/bjjlink.html` CTA. Add a hamburger or keep "Start 30-Day Trial" visible on mobile | Copy + Code |
| 6 | **No demo path beyond a `mailto:`**: no video, no screenshots on the owner page, no scheduling link | `gym-owners.html:512`; branch only adds subject | Record a 2-3 minute Loom of the "truthful demonstration sequence" (doc section 7) and embed it; add a calendar booking link (Cal/Calendly or Google Appointment page) for "Get a Walkthrough"; add 3-4 real screenshots with synthetic data | Frank (record/calendar link) then Copy |
| 7 | **Inquiry form posts to an unconfigured endpoint**: `matflow-landing` has no env vars so every submission 503s and falls back to a mailto the visitor must click | [ENV] no vars; `api/systems-inquiry.js` | Set `RESEND_API_KEY`, `SYSTEMS_INQUIRY_FROM`, `SYSTEMS_INQUIRY_TO` (blind relay) or a webhook into Pipedrive; send the visitor an auto-reply; test one submission with a reserved test identity | Frank (keys, via blind relay) then Code |
| 8 | **No conversion measurement**: GA4 on every page but no events; app is a different subdomain with no linker | Section 6.2 | Add GA events: `trial_cta_click` (location label), `walkthrough_click`, `systems_form_submit`, `student_cta_click`; enable cross-domain measurement `mymatflow.com`/`app.mymatflow.com`; fire `sign_up_owner` in the app after `/api/auth/register` 201; verify Search Console | Code |
| 9 | **Outbound email engine violates CAN-SPAM basics and carries false claims**: no physical address; "first 50 gyms free" offer; kiosk/pro shop/inventory; one-click unsubscribe header without a POST handler; same sender domain as transactional mail | `email-templates.ts`, `send/route.ts`, `api/unsubscribe/route.ts` | Pause the tool (disable sending or remove `database_leads*` audiences) until: add postal address; implement POST `/api/unsubscribe`; new truthful template; separate sending subdomain; provenance fields on `GymDatabase`; do a manual 1:1 pilot first. Decide what to do for anyone already told "free for the first 50" | Frank (decision on offer and whether to keep sending) + Code |
| 10 | **No follow-up system for MatFlow's own prospects**: no CRM, no sequences, nominations and nominated-owner emails not used, systems/walkthrough leads live in a Gmail inbox. Pipedrive connector exists in Frank's tooling but nothing in the app or site references it | Section 3.7; grep | Stand up a lightweight loop first, not a build: a Pipedrive pipeline (Lead -> Contacted -> Demo -> Trial -> Paid) fed by (a) the systems/walkthrough webhook, (b) the signup alert (Zapier/webhook), (c) nominations with owner contact. Add `mailto:`/`tel:` buttons, "contacted" and notes to `/platform/sales` | Frank (approve CRM), Code |
| 11 | **Pricing story**: $49/$99 cliff at 100 seats with owner counted; Pro weak; no founder offer; dues gap is the real objection | Section 5 (opinion) | Keep list prices. Add a published, capped founder offer (e.g. price-lock 12 months for the first 10 academies). Reword Pro as "growth tools + over 100 members". Add an explicit FAQ "How do I collect dues?" with the honest answer and the recommended tools. Consider putting the lead pipeline on Basic | Frank decision, then Copy |
| 12 | **Brand and trust polish**: red marketing site vs tan app; sign-up page doesn't reaffirm the trial/price/no card; role picker repeats the owner's choice; unverified/low-trust copy ("first 10 systems audited", `systems.html` competing CTA); `/api/leads` public POST falls back to the first gym; Zen Planner/TeamUp prices stale (July) | Sections 1.5, 2 row 15/18, 3.3 | Show "30-day free trial. No card." above the sign-up form and skip the role picker when arriving from the owner CTA (`/sign-up?role=owner`); align accent or accept a deliberate "marketing vs product" split; verify or soften "first 10 systems audited"; require `gymSlug` in `/api/leads` (remove the `findFirst()` fallback); refresh two comparison tables | Code + Copy |

### Not examined (Access Needed or out of scope)
Production DB counts (signups, GymDatabase rows with emails, campaign sends/opens/unsubs); Resend dashboard (domain verification, complaint rate); Vercel runtime logs for the cron; Stripe; GA4/Search Console data; page speed measurements. All statements about "likely never run" or "has been used" are marked as inference or git-history-based.
