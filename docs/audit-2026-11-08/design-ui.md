# MatFlow design and UI/UX audit (November 8, 2026)

Read-only review of 226 Playwright screenshots (`/Users/franklujan/builds/matflow-audit-20261108/shots/`), 21 iOS Simulator frames (`.../tool-results/mcp-Claude_Code_iOS_Simulator-blob-*.png`, cited below as `ios-<timestamp>`), `walk-report.json`, and the named token and shell files. All file names below are in `shots/` unless prefixed `ios-`.

Capture caveats. (1) The owner app (`/app/*`) and student portal scroll inside an inner container, so their "full page" shots are cropped at the viewport (900 desktop, 844 mobile); anything below the fold on Settings, Dashboard, Billing and Profile was checked in source instead and is marked "(source)". (2) The round "N" button bottom left in every web shot is the Next.js dev indicator, not product UI; it is ignored except where it hides a real control in the iOS frames. (3) `public__root__*` was captured during `LaunchAnimation` (3.5 s logo splash), so the landing itself is barely visible.

---

## 1. Verdict on the design system as it exists

**It reads as four products sharing a logo.** The foundations are sound (Geist, a disciplined near-black surface, one card radius, Lucide icons in the newer shells), but each surface picked its own accent and its own component dialect, and the seams show exactly where an owner evaluating the trial looks.

**Palette.** The token file defines one accent, tan `#c4b5a0` (`src/app/globals.css`), and `MATFLOW.colors.primary` agrees, but the shipped surfaces disagree:

| Surface | Primary accent actually on screen | Evidence |
|---|---|---|
| Owner app | Tan, plus green for "done/yes", red for destructive and badges, blue for trial, yellow for "View as Student" | `owner-trial__app__desktop.png`, `owner-trial__app_billing__desktop.png`, `owner-trial__app_settings__desktop.png`, `owner-pro__app_billing__desktop.png` |
| Student portal and iOS shell | Red `#dc2626`/`#ef4444` (nav, FAB, buttons, links, avatar), banner `#b91c1c`, orange streak card, blue belt bar, tan only on the location card | `student-member__student__desktop.png`, `ios-1794159887521` |
| Legacy `/members` portal | Tan plus purple belt chips and emoji icons | `member__members__desktop.png` |
| Platform console | Orange active nav and CTAs, plus per-card green/orange/yellow/purple/cyan numbers | `platform__platform__desktop.png`, `platform__platform_campaigns__mobile.png` |
| Kiosk | Gym primary (green `#0fe69b` in fixture) monogram and rule | `public__kiosk_e2e-basic-bjj__desktop.png` |
| Auth and public | Tan buttons on owner sign-in/sign-up, red on student sign-up and forgot-password, logo plate red `#e53a2b` | `public__sign-in__desktop.png` vs `public__forgot-password__desktop.png` |

There are at least five reds in play (`#e53a2b` logo, `#dc2626`, `#ef4444`, `#b91c1c` banner, `#8b3a3a` `brand-red` token) and two blacks (`#080808` globals vs `#0a0a0a` constants/toaster). The marketing site and app icon are red, the owner app is tan, so an owner who clicks through from mymatflow.com lands in a different-feeling product, then sees red again the moment they hit "View as Student".

**Typography.** One family (Geist) is good. Hierarchy is not: page titles alternate between Title Case (`Members`, `Analytics`) and ALL CAPS (`MY PROFILE` in `owner-trial__app_profile__desktop.png`, `WELCOME BACK` and `LEADERBOARD` in `member__app__desktop.png`, `member__app_leaderboard__desktop.png`); section labels alternate between small caps tracking (`FINISH SETTING UP...`) and sentence case (`Belt Distribution`); some page titles carry an icon (`Billing`, `Activity`) and most do not. Data is lowercased raw (`fundamentals`, `gi`, `main`, `seminar`, `magnolia`, `gold`) in `member__app__desktop.png`, `student-member__student_academy__mobile.png`, `owner-trial__app_events_new__desktop.png`. Times are `6:00 PM to 7:00 PM` on owner pages and `18:00–19:00` / `09:00 to 10:00` on student pages (`student-member__student_gyms_e2e-basic-bjj__mobile.png`).

**Spacing rhythm.** The owner shell is consistent at 24 px gutter and title at y≈97, except Settings (title at x 288, y 122, 624 px left column with 500 px dead space right, `owner-trial__app_settings__desktop.png`), Profile (centred 670 px column, `owner-trial__app_profile__desktop.png`), Instructors (672 px), Billing (896 px). On mobile, page bodies end in a lighter `#111` panel that stops mid-screen above pure black (`owner-trial__app_members__mobile.png`, `owner-trial__app_attendance__mobile.png`), which looks like a rendering fault. Settings on mobile uses a 40 px gutter and breaks "Gym / Settings" onto two lines (`owner-trial__app_settings__mobile.png`).

**Components.**
- Buttons: tan filled, tan outline, white-outline, red filled, red-tint ("Deactivate"/"Remove"), yellow filled with emoji (`👀 View as Student`), orange (platform), uppercase-tracked (`SAVE CHANGES`, `CHECK IN`, `SIGN UP`) and sentence case side by side. Disabled primary is a muddy brown that still reads as clickable (`owner-trial__app_attendance__desktop.png`, `member__app_waiver__desktop.png`).
- Inputs: black fill on auth and Settings, gray `#1e1e1e` fill on Events/Competitions/Announcements forms (`owner-trial__app_events_new__desktop.png`), native unstyled white checkboxes everywhere (`owner-trial__app_attendance__desktop.png`, `public__dropin_e2e-basic-bjj__desktop.png`), native selects.
- Tables: carded with header row (Products, Orders, Members), uncarded (Events, `owner-pro__app_events__desktop.png`), and none become cards on mobile (`owner-pro__app_members__mobile.png`).
- Badges: green "Yes" pills, tan "Current Plan", gray "PRO", red count dot, purple location chip, yellow "trialing" chip.
- Empty states: five styles (boxed with icon, boxed text, unboxed text, table-row text, nothing at all). See section 4.
- Toasts: Sonner, dark, top right; not captured in shots (toaster bg `#0a0a0a` differs from token `#080808`).

**Iconography.** Lucide outline in owner, student and platform shells (good). The legacy `/members` portal uses colour emoji as nav icons (`member__members__desktop.png`); emoji also leak into owner Settings (`👀`) and student notifications (`🔥`, `ios-1794159912672`). Leaderboard uses a raster medal emoji with no name (`member__app_leaderboard__desktop.png`).

**One product or several?** Several. Owner (tan, sidebar), student (red, sidebar + bottom tabs + FAB), legacy member portal (emoji, different sidebar, sticky "MEMBER PORTAL / MENU" bar), platform (orange, top tabs) and kiosk (gym colour) do not share a nav pattern, an accent, a title style or a button.

**The three changes that would most raise perceived quality for an owner evaluating the trial**
1. **Pick one brand accent and apply it everywhere the owner looks**, including the logo plate, the student preview behind "View as Student", auth screens and the app icon. Either make the app red to match mymatflow.com and the icon, or make marketing and icon tan; then reserve red strictly for destructive and error. One token pass across `globals.css`, the student portal's ~150 hard-coded reds, `UnreadBanner.tsx` and platform orange.
2. **Make the first ten minutes coherent**: no 3.5 s splash on the web landing, no "MatFlow / MATFLOW / Dashboard only / ?" shell flash (`owner-trial__app__desktop.png`, `owner-pro__app_members__desktop.png`), a setup checklist whose count matches its rows and whose steps reflect reality (owner counted as member), an "Add member" button on Members, a real Waivers empty state, and no raw enums or fixture slugs in forms.
3. **Unify the component kit** (one primary button, one input, one empty-state component with icon + sentence + CTA, one table that collapses to cards under 640 px, one title style) and delete or redirect the legacy `/members` portal so members never see the emoji UI.

---

## 2. Per-surface findings

Severity: P0 breaks use, P1 hurts trust or conversion, P2 polish.

| Surface | Screenshot | Issue | Sev | Fix |
|---|---|---|---|---|
| Public landing `/` | `public__root__desktop.png`, `public__root__mobile.png` | `LaunchAnimation` covers the owner pitch with a red logo splash for ~3.5 s on first web visit; on mobile the splash ends at 844 px leaving the page tail ("CREATE STUDENT ACCOUNT", "Powered by MatFlow") visible below it | P1 | Run the launch animation only in the native shell, never on web `/` |
| Public landing `/` | `public__root__mobile.png` (source `src/app/page.tsx`) | Landing is a two-card chooser with tagline "Gym Management for Jiu Jitsu" and footer "Powered by MatFlow" on MatFlow's own page; tan here, red on mymatflow.com | P1 | Match marketing colour and voice; drop "Powered by" on first-party pages; say "academy" |
| Sign-up step 1 | `public__sign-up__desktop.png`, `public__sign-up__mobile.png` | Logo sits on a visible black rectangle against `#0a0a0a`; three-step progress bars are unlabeled; password hint only as placeholder ("Min 6 characters") that disappears on focus | P2 | Transparent logo asset; label steps ("Account, Academy, Plan"); persistent helper text |
| Sign-up | `public__sign-up__desktop.png` vs `public__student_sign-up__desktop.png` | Owner sign-up tan, student sign-up red, same layout; nothing on owner sign-up restates "30 days free, no card" | P1 | One accent; add trial reassurance line under Continue |
| Sign-in | `public__sign-in__desktop.png`, `ios-1794159811939` | Placeholder `you@yourgym.com` shown to students in the iOS app; no show-password toggle | P2 | Neutral placeholder; add reveal toggle |
| Forgot password | `public__forgot-password__desktop.png` | Red CTA and red link while sign-in one click earlier is tan | P2 | Same accent as sign-in |
| Owner dashboard + checklist | `owner-trial__app__desktop.png` | Captured mid-load: sidebar shows "MatFlow / MATFLOW" and only "Dashboard", avatar is "?"; same on `owner-pro__app_members__desktop.png` | P1 | Server-render gym name and nav, or skeleton the sidebar; never show the generic shell |
| Owner dashboard + checklist | `owner-trial__app__desktop.png`, `owner-trial__app__mobile.png` | "2 of 4 complete" above six rows (two untracked rows with different icons); "Add your first member" unchecked while "Active members 1" (the owner counts as member) | P1 | Count only checkable rows or render the two extra as links below; exclude owner from member count or tick the step |
| Owner dashboard (paid) | `owner-pro__app__desktop.png` | "Finish setting up" still dominant for a paying Pro gym; row "Review trial and billing" says "Subscription active" | P2 | Collapse checklist after subscribe; rename row to "Billing" |
| Owner dashboard | `owner-trial__app__desktop.png` | Done states use emerald check, progress bar tan, "Trial ends in 5 days" is muted gray at top right with no CTA | P1 | Make trial countdown a tan pill linking to Billing |
| Members | `owner-trial__app_members__desktop.png` | No "Add member" button; share-link card repeated from dashboard; Approved and Active both green "Yes" pills (redundant, colour-only); "Deactivate" and "Remove" both red with equal weight next to "View" | P1 | Primary "+ Add member" top right; merge status into one pill; move Deactivate/Remove into a row menu, Remove confirmed |
| Members (mobile) | `owner-trial__app_members__mobile.png`, `owner-pro__app_members__mobile.png` | Table clipped at Belt column; Location, Approved, Active and all Actions unreachable; no scroll affordance | P0 | Card list under 640 px with name, belt, status, overflow menu |
| Members | `owner-pro__app_members__desktop.png` | Belt widget for Black renders a red bar (correct BJJ rank bar but reads as error next to red buttons) | P2 | Label bar or use belt-colour swatch with stripe count |
| Attendance | `owner-trial__app_attendance__desktop.png` | Title "Record Attendance" while kiosk/students say "check in"; picks "Class Type" not a scheduled class even though Schedule shows "Fundamentals 6–7 PM"; Location select empty with no placeholder; native white checkbox; disabled button looks enabled | P1 | Pick from today's scheduled classes; default location; styled checkbox; clearer disabled state |
| Schedule | `owner-trial__app_schedule__desktop.png` | Calendar dots and class card use the gym colour (green) with no explanation; only delete (red trash) action on a class, no edit; 7 weekly classes shown as one dot per day | P2 | Show class count per day, edit on click, legend "colour = your gym colour" |
| Billing (trial) | `owner-trial__app_billing__desktop.png` | Trial banner and progress bar are blue (not in palette); both plans have identical tan "Subscribe" buttons, no recommended plan; Pro card label "FOR ACADEMIES OVER 100 MEMBERS" undersells Pro features | P1 | Tan trial banner; mark the plan that fits their member count as recommended |
| Billing | source `BillingClient.tsx` lines 119–124 | Known: "Trial Expired" red banner renders while `billing` is null because status defaults to `"trialing"` then hits the expired branch | P1 | Render a skeleton until billing loads |
| Billing (Pro) | `owner-pro__app_billing__desktop.png` | Three ways to reach the portal ("Change Plan in Billing Portal", "Manage Subscription", "Manage billing, invoices & payment method"); footer "30 day free trial for new gyms" shown to a paying customer | P2 | One "Manage billing" button; hide trial footnote once paid |
| Locked owner billing redirect | `owner-locked__app_billing__desktop.png`, `owner-locked__app__mobile.png` | `/app`, `/app/members`, `/app/schedule` silently land on Billing with the full sidebar still shown; "Payment Failed" banner has no button; recovery action is an outline "Manage Subscription" inside the plan card | P1 | Add "Your academy is paused" explanation and one primary "Update payment method" button in the banner; dim locked nav items |
| Locked owner settings | `owner-locked__app_settings__desktop.png`, walk report (500 `/api/app/unread-counts`, 402 `/api/admin/gym-location`) | Settings is reachable while locked and fires failing calls | P2 | Redirect Settings too or make it read-only with a notice |
| Settings | `owner-trial__app_settings__desktop.png`, `owner-trial__app_settings__mobile.png` | Long single column, left-aligned 624 px; yellow emoji "View as Student" is the loudest element; "URL Slug" exposed with "Slug cannot be changed after creation"; logo preview collapses to a thin line on mobile | P1 | Split into tabs or sections (Academy, Branding, Location, Danger zone); tertiary "Preview student app" button; call it "Join link" |
| Settings geofence card | source `src/components/admin/GymLocationCard.tsx:114` | Copy "we log an arrival and ping you" promises an owner alert that the student flow presents as student check-in confirmation (`ios-1794159887521`) | P1 | "When a student opens MatFlow at your academy, they can confirm their check-in." |
| Owner delete account | source `src/components/DeleteAccountSection.tsx:60` | Copy says deletes "training history, belt progress" on an owner account where the loss is the academy | P1 | Owner variant: academy, members, schedule, billing consequences |
| Owner profile | `owner-trial__app_profile__desktop.png` | "Leave Gym ... Your Student account stays" shown to the owner; bright red button; ALL-CAPS titles unlike every other owner page | P1 | Hide Leave Gym for owners; Title Case |
| Analytics (trial) | `owner-trial__app_analytics__desktop.png` | Black belt dot is navy on near-black (invisible); bars are tan for every belt; "Member Records Created" jargon; empty "Top Classes" box | P2 | Belt-coloured bars with outline for black; "New members"; empty state with link to Attendance |
| Analytics (Pro) | `owner-pro__app_analytics__desktop.png` | "Attendance Trend" shows only numbers with no bars; months as `2026-06`; inactivity list below fold | P2 | Draw bars; "Jun 2026" labels |
| Pro upgrade screens | `owner-trial__app_leads__desktop.png`, `owner-trial__app_dropins__mobile.png` | Generic sparkle icon and the same sentence on every gated page; no preview of the feature; "Leads" PRO badge disappears when the item is active | P1 | Per-feature screenshot or sample data, one sentence of value, "Try Pro free for the rest of your trial" |
| Pro gate leak | `owner-trial__app_events_new__desktop.png`, `owner-trial__app_competitions_new__desktop.png` | Trial owner can open New Event and Record Competition forms although the list pages are gated | P1 | Gate the `/new` routes with the same upsell |
| Event/competition forms | same files | Raw enums: "seminar", "magnolia" (location slug), "gold"; gray inputs differ from Settings inputs | P2 | Label maps ("Seminar", "Magnolia", "Gold, 1st") |
| Leads (Pro) | `owner-pro__app_leads__desktop.png` | "Leads from your website demo form will appear here" with no form link, embed code or "Add lead" | P1 | Add lead button and copyable form link |
| Drop-ins (Pro) | `owner-pro__app_dropins__desktop.png` | Good: link plus instruction; no QR despite "print it as a QR code" | P2 | Add "Download QR" |
| Waivers | `owner-trial__app_waivers__desktop.png` | Blank page under "+ New Waiver", no empty state | P1 | Empty state explaining waivers sign at join and drop-in, with template |
| Member role `/app` | `member__app__desktop.png`, `member__app__mobile.png` | Sidebar items Training Log, Community, Nominate Gym redirect to `/app` (walk report `/app/training`, `/app/community`, `/app/nominate` → `/app`); grouping labels "RUN / GROW / MANAGE" are owner categories; ALL-CAPS "WELCOME BACK" | P1 | Remove or route the dead items; member-appropriate groups |
| Member leaderboard | `member__app_leaderboard__desktop.png` | Podium card shows medal and "1 CLASS" with no name or avatar | P1 | Show member name and avatar |
| Member waiver | `member__app_waiver__desktop.png` | "Sign version 1" button label and yellow "version 1" warning; dark red disabled button | P2 | "Sign waiver"; version in small print |
| Legacy `/members` portal | `member__members__desktop.png`, `member__members_schedule__mobile.png`, `member__members_attendance__mobile.png`, `member__members_calendar__mobile.png`, `member__members_profile__mobile.png` | Emoji nav icons; sidebar starts 80 px down; sticky "MEMBER PORTAL / MENU" bar overlaps the H1 on every mobile page; schedule duplicates the same class three times per day and overflows at 394 px; purple location chips | P1 | Redirect `/members/*` to `/app` or `/student`; delete the portal |
| Student home | `student-member__student__mobile.png`, `student-member__student__desktop.png` | Full-width `#b91c1c` "You have 1 unread notification" banner tops every page and persists after the notification is read (`ios-1794160011044` after `ios-1794159923873`); red, orange, blue and tan accents in one viewport; FAB covers "Find more" and table text | P1 | Replace banner with tab-bar badge; one accent; offset FAB above content |
| Student home | `student-member__student__mobile.png` | Weekly Goal card squeezes "3 to go this week." and "Edit Goal" into a 60 px column; blue unlabeled belt bar in header | P2 | Stack ring above text on mobile; label belt |
| Student academy | `student-member__student_academy__mobile.png`, `ios-1794160104263` | Lowercase class names, 24 h times, "I'm going" becomes green "Planning to go" (third accent); FAB covers last button | P2 | Title Case, locale time, accent for confirmed state |
| Student academy (solo) | `student-solo__student_academy__desktop.png` | Good empty state with CTA | none | Keep as the pattern |
| Training log | `student-member__student_training__mobile.png`, `ios-1794160025598` | Heatmap renders above the page title; Win % in red (reads as bad); one-tap trash icon per entry | P2 | Title first; neutral or green for win rate; swipe-to-delete with undo |
| Community | `student-member__student_community__mobile.png` | Member of E2E Basic BJJ is told "You're not in any community yet. Nominate a gym" | P1 | Auto-join academy community or explain the difference |
| Profile (student) | `student-member__student_profile__mobile.png` | Home Gym "Choose your gym" though enrolled; red "Choose File" | P2 | Default to the enrolled academy |
| Platform dashboard | `platform__platform__desktop.png` | Rainbow numerals per card; orange accent; red "Demo Mode" CTA is the loudest element; fixture gyms "E2E Journey 1792860973391" | P2 (internal) | Neutral numerals, colour only for deltas; secondary Demo button |
| Platform sales queue | `platform__platform_sales__desktop.png`, `platform__platform_sales__mobile.png` | Owner "Unknown" for every real academy; raw `past_due`, `trialing`; "M / I / C" header; long legend block explaining columns | P2 (internal) | Fix owner marker; human labels; tooltips instead of legend |
| Platform campaigns, database | `platform__platform_campaigns__mobile.png`, `platform__platform_database__mobile.png` | Header buttons overflow at 390; copy "Tell Claude what you want to send" | P2 | Stack actions; neutral copy ("Draft with AI") |
| Platform groups | `platform__platform_groups__desktop.png` | Default unbranded Next.js 404 | P2 | Add `src/app/not-found.tsx` with brand and links |
| Kiosk | `public__kiosk_e2e-basic-bjj__desktop.png`, `public__kiosk_e2e-basic-bjj__mobile.png` | No instruction where a student finds their code; "CLR" red text; "Powered by MatFlow" `text-gray-700` invisible; header "CHECK IN" label floats | P2 | "Find your code in the MatFlow app > Profile"; clear contrast |
| Join page | `public__join_e2e-basic-bjj__desktop.png` | No gym logo, location or schedule; "member portal" wording; "Powered by MatFlow" | P1 (owner shares this link) | Gym logo, city, next classes, one CTA "Create student account" |
| Drop-in page | `public__dropin_e2e-basic-bjj__desktop.png`, `public__dropin_e2e-basic-bjj__mobile.png` | Waiver body shown in a 40 px box; empty inputs with no placeholders; native checkbox | P2 | Scrollable waiver area of 200 px; placeholders |
| App-store marketing | `public__app-store_1__mobile.png`, `public__app-store_1__desktop.png` | Intentional 1284 px canvas (the overflow flag is expected); red brand, "Hey Frank" | none | Keep, but confirm it matches whichever accent wins |
| Native: launch | `ios-1794159620094`, `ios-1794159632455` | Two black frames with no splash before content | P2 | Native splash with logo |
| Native: push prompt | `ios-1794159671845` | iOS push permission dialog appears over the welcome screen before sign-in or any value | P1 | Ask after first logged session or class RSVP, behind a soft pre-prompt |
| Native: relaunch | `ios-1794159983263` | "Open Settings ... notifications turned off" system alert on a black screen at relaunch | P1 | Never nag on launch; show an in-app settings row instead |
| Native: location card | `ios-1794159887521`, `ios-1794160037196`, `ios-1794160171852` | Floating location card sits over the tab bar edge, the FAB, page content and the More sheet (hides "My Requests" and half of "Sign Out"); stays on every screen | P1 | Show once on home as an inline card; hide when any sheet is open |
| Native: safe area | `ios-1794159929438`, `ios-1794159962084`, `ios-1794160223485` | Known (not re-diagnosed): header under status bar, tab bar shifted off screen | P0 | Known fix |
| Native: notifications | `ios-1794159929438` | Student empty state mentions "join requests" (owner concept) | P2 | Student-specific copy |

---

## 3. Mobile-specific list (390 wide)

Horizontal overflow, verified visually:
1. `member__members_schedule__mobile.png`: flagged; page renders 394 wide, location chips push past edge, sticky bar overlaps H1. Delete portal.
2. `platform__platform_campaigns__mobile.png`: flagged; "View Reports" and "+ New Campaign" push to 400 px, title wraps three lines.
3. `platform__platform_database__mobile.png`: flagged; "Add Gym" clipped at right edge, "0 gyms" pill wraps, nav tabs cut mid-icon.
4. `public__app-store_1__mobile.png`: flagged but intentional (1284 px App Store canvas).

Clipped controls not flagged by the JSON (overflow hidden inside a scroller):
5. `owner-trial__app_members__mobile.png`, `owner-pro__app_members__mobile.png`: table clipped after Belt, actions unreachable (P0).
6. All platform mobile pages (`platform__platform__mobile.png` etc.): top tab nav truncates at "Sales" with half an icon visible and no scroll cue.
7. `student-member__student_clock__mobile.png`: "Rotate phone for full screen" clipped by FAB.
8. `student-member__student_academy__mobile.png`, `student-member__student_training__mobile.png`, `student-member__student__mobile.png`: FAB covers the last "I'm going" button, delete icons and "Find more".
9. Every owner mobile shot: the dev "N" badge hides the "Home" tab label; in production check the FAB/badge region anyway.
10. `ios-1794160037196`, `ios-1794160171852`: location card covers the More sheet rows.
11. `owner-trial__app_settings__mobile.png`: logo preview collapses to a 1 px line next to "Choose File".

Tap targets:
- "Select All | Deselect All" text links 14 px high (`owner-trial__app_attendance__mobile.png`).
- "Deactivate"/"Remove" pills about 22 px high on desktop and unreachable on mobile (`owner-trial__app_members__desktop.png`).
- Red trash icons on schedule cards and training entries about 24 px (`owner-trial__app_schedule__mobile.png`, `student-member__student_training__mobile.png`).
- "Edit Goal" link about 30 px wide (`student-member__student__mobile.png`).
- Kiosk keypad is good (about 100x72).

Text that wraps badly:
- "6:00 PM to 7:00 / PM" (`member__members_schedule__mobile.png`).
- "Gym / Settings" title and "View as / Student" button (`owner-trial__app_settings__mobile.png`).
- "FINISH SETTING UP E2E TRIAL / BJJ" (`owner-trial__app__mobile.png`).
- "Copy / Link" two-line button (`owner-trial__app_members__mobile.png`).
- "3 to go / this / week." (`student-member__student__mobile.png`).
- "Email / Campaigns" and "+ New / Campaign" (`platform__platform_campaigns__mobile.png`).
- "CLASSES / THIS / MONTH" stat label (`member__app__mobile.png`).

Tables that should be cards on mobile: Members, Products, Orders, Inventory, Drop-ins, Events, platform Gyms and Students (the platform sales queue already does this well in `platform__platform_sales__mobile.png`; reuse that pattern).

Owner mobile tab bar (`MobileTabBar.tsx`): Home, Schedule, Analytics, More. Members and Attendance, the two daily owner tasks, are behind More while Analytics (partly Pro) gets a tab. Swap Analytics for Members or Check-in.

---

## 4. Empty-state and first-run review (trial owner: 1 member who is herself, 0 instructors, 7 classes)

| Page | Screenshot | What she sees | Tells her what to do? |
|---|---|---|---|
| Dashboard | `owner-trial__app__desktop.png` | Checklist 2 of 4, share link, stat tiles 1/0/7/0 | Partly; count wrong, "Add first member" unchecked despite 1 member |
| Join Requests | `owner-trial__app_requests__desktop.png` | Tabs all (0), "No pending requests" | No; should point to the join link |
| Members | `owner-trial__app_members__desktop.png` | Herself only, share card | No add button; implies only invite path |
| Instructors | `owner-trial__app_instructors__desktop.png` | Inline add row, "No instructors yet. Add your first one above." | Yes (best owner example) |
| Schedule | `owner-trial__app_schedule__desktop.png` | Calendar full of green dots | n/a (has data) |
| Attendance | `owner-trial__app_attendance__desktop.png` | Herself as the only checkbox | No guidance on kiosk or student self check-in |
| Notifications | `owner-trial__app_notifications__desktop.png` | Icon + sentence, darker card | Explains, no action |
| Announcements | `owner-trial__app_announcements__desktop.png` | Unboxed text "Click 'New Announcement'..." | Yes but plain |
| Activity | `owner-trial__app_activity__desktop.png` | Filters for 0 events + sentence | Explains, no action; filters should hide |
| Videos | `owner-trial__app_videos__desktop.png` | Boxed text pointing to button | Yes |
| Products | `owner-trial__app_products__desktop.png` | Table header + text | Yes, but doesn't say students can't buy yet (public `/products` redirects to sign-in) |
| Add product | `owner-trial__app_products_new__desktop.png` | Category "No categories yet — add one" select | Yes, but forces category first |
| Orders | `owner-trial__app_orders__desktop.png` | "No orders yet." | No |
| Inventory | `owner-trial__app_inventory__desktop.png` | "No inventory items." | No |
| Waivers | `owner-trial__app_waivers__desktop.png` | Nothing | No (P1) |
| Analytics | `owner-trial__app_analytics__desktop.png` | Zero tiles, empty Top Classes, Pro banner | No |
| Leads / Drop-ins / Events / Competitions | `owner-trial__app_leads__desktop.png` etc. | Identical upsell | Sells Pro, not the feature |
| Billing | `owner-trial__app_billing__desktop.png` | Trial banner, two plans | Yes |
| Settings | `owner-trial__app_settings__desktop.png` | "No logo", fixture description | Yes |

Pattern to adopt everywhere: `student-solo__student_academy__desktop.png` (icon, one bold line, one explanation, one primary CTA). Today there are five empty-state styles across the owner app.

---

## 5. Copy and tone

Inconsistent terms:
- **gym vs academy vs community**: "Gym Settings", "Leave Gym", "your gym" (`owner-trial__app_settings__desktop.png`, `owner-trial__app_members__desktop.png`) vs "academy profile", "your academy" (`owner-trial__app__desktop.png`), "Academy owners" on landing, "Find Your Gym" / "My Academy" side by side for students (`student-member__student__desktop.png`), and a separate "Community" that ignores the academy (`student-member__student_community__mobile.png`). Tagline in `constants.ts` is "Gym Management for Jiu Jitsu". Pick "academy" for the business and drop "community" as a synonym.
- **member vs student**: owner app says Members; student app says students; share card says "Share with your students ... added to your gym" on the Members page; owner Profile says "Your Student account".
- **Record Attendance vs check-in**: owner page title "Record Attendance" (`owner-trial__app_attendance__desktop.png`), dashboard tile "Check-ins", kiosk "Enter your check-in code", drop-in button "CHECK IN", schedule copy "so members can check in", platform "Self Check In". Use "Check-ins" for the page.
- **"Powered by MatFlow" on MatFlow's own pages**: `public__root__mobile.png`, `ios-1794159720669` (native welcome), `public__join_e2e-basic-bjj__desktop.png`, `public__dropin_e2e-basic-bjj__desktop.png`, `public__kiosk_e2e-basic-bjj__desktop.png`. Keep it only on gym-branded pages (join, drop-in, kiosk) and make it legible.
- **Join Requests vs My Requests vs Requests** across owner and student nav.

Misleading copy seen on screen or in shipped source:
- Geofence card "we log an arrival and ping you" (source `GymLocationCard.tsx:114`) vs student-side "confirm your check-in" (`ios-1794159887521`).
- Owner "Delete account ... training history, belt progress" (source `DeleteAccountSection.tsx:60`).
- Owner Profile "Leave Gym ... Your Student account stays" (`owner-trial__app_profile__desktop.png`).
- Community "You're not in any community yet" for an enrolled student (`student-member__student_community__mobile.png`).
- Unread banner "You have 1 unread notification" after the inbox was emptied (`ios-1794160011044`).
- Billing footnote "30 day free trial for new gyms" on a paid account (`owner-pro__app_billing__desktop.png`).
- Leads "from your website demo form" with no form offered (`owner-pro__app_leads__desktop.png`).
- Support page lists a personal address `frank@mymatflow.com` while constants define `support@mymatflow.com` (`public__support__desktop.png`).

Internal jargon exposed:
- "URL Slug ... Slug cannot be changed" (`owner-trial__app_settings__desktop.png`).
- Location slug "magnolia", enums "seminar", "gold" (`owner-trial__app_events_new__desktop.png`, `owner-trial__app_competitions_new__desktop.png`).
- "Sign version 1" (`member__app_waiver__desktop.png`, `ios-1794160145095`).
- "Member Records Created", ISO months `2026-06` (`owner-trial__app_analytics__desktop.png`, `owner-pro__app_analytics__desktop.png`).
- `trialing`, `past_due`, "Allow-listed", "M / I / C", slugs, "Tell Claude" (platform, internal: `platform__platform__desktop.png`, `platform__platform_sales__desktop.png`, `platform__platform_gyms__desktop.png`, `platform__platform_campaigns__mobile.png`).
- Lowercase class keys `fundamentals`, `gi`, `nogi`, room `main` (`member__app__desktop.png`, `student-member__student_gyms_e2e-basic-bjj__mobile.png`).

---

## 6. Accessibility quick pass (from what is visible)

- **Muted text contrast**: kiosk footer `text-gray-700` on `#0a0a0a` is about 1.9:1 (`public__kiosk_e2e-basic-bjj__desktop.png`); checklist descriptions and table emails in gray-500 on `#1a1a1a` look about 4:1, borderline (`owner-trial__app__desktop.png`); sidebar section labels RUN/GROW about 3.5:1; "PRO" badge text about 3:1 (`owner-trial__app_members__desktop.png`); calendar past days `student-member__student_schedule__desktop.png` near invisible; platform "Not available yet" grays.
- **Tan on near-black** passes for text, but black text on tan buttons is fine; muddy disabled tan with dark text is ambiguous rather than inaccessible.
- **Focus visibility**: only one focus state captured, the tan ring on the sign-in email (`ios-1794159811939`), which is visible. Tabs, sidebar links and table actions show no focus treatment in any shot; verify keyboard focus rings exist outside inputs.
- **Icon-only controls**: sidebar collapse chevron, red trash on schedule cards and training entries, map pin and trash in platform Gyms, kiosk backspace, FAB "+", "?" avatar during load, close "X" on banner and location card. Confirm each has an `aria-label`.
- **Colour-only status**: green "Yes" pills (Approved, Active), belt bars without labels in student header (`student-member__student__desktop.png`), calendar dots (`owner-trial__app_schedule__desktop.png`), heatmap intensity (has a legend, fine), platform rainbow numerals, purple location chips.
- **Emoji as icons** in the legacy portal nav have no text alternative beyond the label (acceptable) but render inconsistently across platforms.
- **Motion**: `LaunchAnimation` respects `prefers-reduced-motion` (good).
- **Native checkboxes** are unstyled white squares at 13 px, small target (`owner-trial__app_attendance__desktop.png`).

---

## 7. Ranked top 20 (by effect on an owner deciding to pay)

1. `owner-trial__app_members__mobile.png` — Members table clipped on phones, no actions reachable: render member cards under 640 px.
2. `owner-trial__app_members__desktop.png` — No "Add member" button: add primary "+ Add member" next to the share link.
3. `owner-trial__app__desktop.png` — Generic "MatFlow / Dashboard / ?" shell flashes before session: server-render gym name, nav and avatar or skeleton them.
4. `owner-trial__app__desktop.png` — Checklist says 2 of 4 over six rows and ignores the existing member: make count match rows and tick steps from real data.
5. source `BillingClient.tsx` — Red "Trial Expired" flashes on Billing: show a skeleton until billing data loads.
6. `owner-trial__app_settings__desktop.png` / `student-member__student__desktop.png` — Tan owner app, red student preview and red marketing: pick one accent and apply via tokens everywhere.
7. `owner-locked__app_billing__desktop.png` — Locked owner gets silent redirects and no primary recovery button: add "Academy paused" notice with one "Update payment method" CTA.
8. `owner-trial__app_waivers__desktop.png` — Waivers page is blank: add empty state with a starter template.
9. `owner-trial__app_leads__desktop.png` — Every Pro gate is the same generic sparkle text: show a feature preview and the specific value.
10. `owner-trial__app_events_new__desktop.png` — Trial can open Pro create forms with raw enums ("magnolia", "seminar"): gate `/new` routes and label options.
11. `owner-trial__app_profile__desktop.png` — Owner sees "Leave Gym ... Student account stays": hide for owners; owner-specific delete copy.
12. `owner-trial__app_attendance__desktop.png` — "Record Attendance" by class type, not by scheduled class: pick from today's classes and call it Check-ins.
13. `public__root__desktop.png` — 3.5 s splash hides the owner pitch on web: limit `LaunchAnimation` to native.
14. `member__app__desktop.png` — Member sidebar has three dead links (Training Log, Community, Nominate): remove or route them.
15. `member__members__desktop.png` — Legacy `/members` emoji portal with overlapping sticky bar: redirect to the current member surface and delete.
16. `owner-trial__app_settings__desktop.png` — Long single column, yellow emoji button, "URL Slug": sectioned settings, tertiary preview button, "Join link".
17. `owner-trial__app_billing__desktop.png` — Blue trial banner and two identical Subscribe buttons: tan banner, recommend a plan by member count.
18. `public__join_e2e-basic-bjj__desktop.png` — The join link owners share has no gym logo, city or schedule: brand the join page.
19. `ios-1794159671845` / `ios-1794159983263` — Push prompt before sign-in and "Open Settings" nag on relaunch (students judge the gym's app): defer the ask and drop the nag.
20. `student-member__student__mobile.png` — Persistent red unread banner, FAB over content, mixed accents on the student home owners preview: use a tab badge, offset FAB, one accent.
