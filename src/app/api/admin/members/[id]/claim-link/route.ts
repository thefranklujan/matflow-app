import { NextRequest, NextResponse } from "next/server";
import { requireOwnerAccess, entitlementErrorBody } from "@/lib/owner-access";
import { issueClaimLink, RosterError } from "@/lib/roster-participant";
import { logActivity } from "@/lib/activity-log";

/**
 * Owner issues a personal link so this participant can connect their own app
 * account. Reissuing replaces the old link. The raw link is returned once.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let gymId: string;
  try {
    ({ gymId } = await requireOwnerAccess());
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const link = await issueClaimLink(gymId, id);
    logActivity({ gymId, action: "claim_link_issued", targetId: id });
    return NextResponse.json({ path: link.path, expiresAt: link.expiresAt.toISOString() });
  } catch (err) {
    if (err instanceof RosterError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not create a link. Try again." }, { status: 500 });
  }
}
