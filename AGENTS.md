# MatFlow app

Gym management for jiu-jitsu academies: members, classes, check-in, billing. One Next.js web app
with Capacitor iOS and Android shells. Holds real member and billing data.
`CLAUDE.md` is a symlink to this file.

- **For:** product (Crafted Systems)
- **Repo:** thefranklujan/matflow-app (private)
- **Production:** https://app.mymatflow.com, Vercel project `matflow-app` (team craftedkitchens),
  deployed from `main`. A push to `main` deploys production, so every push to `main` waits for
  Frank. Work on a branch and open a pull request.
- **Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind 4, Prisma 6 on Supabase
  Postgres (project "MatFlow"), its own session auth (jose JWTs and bcrypt; no Clerk, no Supabase
  Auth), Stripe, Resend, OneSignal push, Vercel Blob, Vercel crons (`vercel.json`), Capacitor
  shells in `ios/` and `android/`.
- **Tenant isolation:** each gym is a tenant, and every route must scope its queries to the
  caller's gym. The 2026-11-08 audit found routes that do not; read
  `docs/AUDIT-2026-11-08-MONETIZATION-READINESS.md` before touching auth, members or billing.
- **Checks before calling work done:** `npm run lint -- --max-warnings 0`, `npm run test:coverage`,
  `npm run build`; `npm run test:e2e` for user flows. Tests need a local Postgres in
  `TEST_DATABASE_URL` and fail, never skip, when it is unreachable. CI runs the same in
  `.github/workflows/quality.yml`.
- **Run it:** `npm run dev` on port 3000 with the gitignored `.env.local`; seed test data with
  `e2e/helpers/seed.ts`.

## Ask Frank first

- Schema changes reach production as reviewed SQL through `psql`, never `prisma db push`.
- Rotating `JWT_SECRET` signs every user out.
- Stripe live mode, and App Store or Play Store submissions.

## Lessons

- The Vercel Preview scope has no environment variables, database included, so a preview cannot
  be tested until it is given its own database (found 2026-11-08).
- A native shell build points `server.url` in `capacitor.config.ts` at the local server; restore
  that file and `Info.plist` with `git checkout` afterwards.
- Undo a journal entry by its ID and owning student. Two classes can share a calendar day.
