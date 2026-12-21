export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { JWT_SECRET } from "@/lib/jwt-secret";

const COOKIE_NAME = "matflow-session";

/**
 * Accepts a session JWT (previously issued by /api/auth/login) and re-sets it
 * as the httpOnly session cookie. Called by the native bridge on app launch
 * when the WKWebView cookie jar has been wiped but Capacitor Preferences
 * still holds a valid token. If the token has expired or is tampered, the
 * request fails and the bridge clears its stored copy.
 */
export async function POST(request: NextRequest) {
  if (!request.headers.get("user-agent")?.includes("MatFlowNative")) {
    return NextResponse.json({ error: "Native app required" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const token = body?.token;
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const verified = await jwtVerify(token, JWT_SECRET, { algorithms: ["HS256"] }).catch(() => null);
  const user = verified?.payload;
  if (user?.userType !== "student" || user.role !== "member" || user.impersonatorId ||
      typeof user.studentId !== "string" || !user.studentId || user.userId !== "student-" + user.studentId || !user.exp) {
    return NextResponse.json({ error: "Invalid or expired session" }, { status: 401 });
  }

  // Keep a temporary database outage distinct from a deleted account so the
  // native bridge can retry without discarding an otherwise valid session.
  const student = await prisma.student.findUnique({ where: { id: user.studentId }, select: { id: true } });
  if (!student) return NextResponse.json({ error: "Account unavailable" }, { status: 401 });

  const res = NextResponse.json({ success: true });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    maxAge: Math.max(0, user.exp - Math.floor(Date.now() / 1000)), path: "/",
  });
  return res;
}
