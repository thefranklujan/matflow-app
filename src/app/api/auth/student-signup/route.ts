export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { registerStudent, createSession } from "@/lib/local-auth";
import { MIN_PASSWORD } from "@/lib/owner-registration";
import { sendWelcomeEmail, notifyAdminOfNewStudent } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const { email, password, phone } = body ?? {};
    const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : "";
    if (!firstName || !lastName || typeof email !== "string" || !email.trim() || !password
      || (phone != null && typeof phone !== "string")) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }

    if (typeof password !== "string" || password.length < MIN_PASSWORD) {
      return NextResponse.json({ error: `Password must be at least ${MIN_PASSWORD} characters` }, { status: 400 });
    }

    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim()) || email.length > 254
      || [firstName, lastName, phone ?? ""].some(value => value.length > 120 || /[<>\0]/.test(value))) {
      return NextResponse.json({ error: "Check your name and email address." }, { status: 400 });
    }
    const student = await registerStudent({ firstName, lastName, email, password, phone });

    await createSession({
      userId: `student-${student.id}`,
      email: student.email,
      name: `${student.firstName} ${student.lastName}`,
      role: "member",
      gymId: "",
      memberId: "",
      userType: "student",
      studentId: student.id,
    });

    sendWelcomeEmail(student.email, `${firstName} ${lastName}`, "MatFlow", true);
    notifyAdminOfNewStudent({ firstName, lastName, email, phone });
    // A standalone signup has no academy activity row. Student.createdAt records it.

    return NextResponse.json({ success: true, student }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error && error.message === "An account with this email already exists"
      ? error.message : "Registration failed. Please try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
