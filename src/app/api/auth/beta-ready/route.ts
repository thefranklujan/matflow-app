import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// The native beta must work on a phone with no Vercel login. Return no data,
// and never touch the database for a request to the live app.
export async function GET() {
  if (process.env.NEXT_PUBLIC_MATFLOW_BETA !== "1" || process.env.VERCEL_ENV === "production") {
    return new Response(null, { status: 404 });
  }
  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET ||
      process.env.STRIPE_SECRET_KEY || process.env.RESEND_API_KEY || process.env.ONESIGNAL_REST_API_KEY) {
    return new Response(null, { status: 503 });
  }

  try {
    // Check the columns needed for signup, private training plans and logging
    // without reading any student records, even in a populated database.
    await prisma.$queryRaw`
      SELECT s."focusMove", s."sharingOptInAt", p."date", t."requestId", i.claimed_at
      FROM "Student" s, "StudentTrainingPlan" p, "TrainingSession" t, "TestFlightInvite" i
      LIMIT 0
    `;
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
