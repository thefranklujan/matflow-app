import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { betaKey, DEVICE_COOKIE, devicePass, INVITE_PATH } from "@/lib/testflight";

export const dynamic = "force-dynamic";

// Standalone form. No third-party scripts, app session bridge or prefetching
// before this installation has redeemed its one-time invitation.
function invitation(error = "", status = 200) {
  return new NextResponse(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MatFlow · Private beta</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0a0a0a;color:#fafafa;font:17px/1.5 system-ui,sans-serif;color-scheme:dark}
main{min-height:100svh;display:flex;flex-direction:column;justify-content:center;max-width:26rem;margin:auto;padding:2rem 1.5rem}
header{display:flex;align-items:center;gap:.5rem;font-size:1.25rem;font-weight:700}
svg{border-radius:6px}
h1{font-size:2.1rem;line-height:1.12;letter-spacing:-.04em;margin:2.5rem 0 .75rem}
p{margin:0;color:#bcbcc2}
label{display:block;font-size:.95rem;font-weight:600;margin:2rem 0 .45rem}
input,button{display:block;width:100%;padding:.95rem;border-radius:12px;font:inherit}
input{background:#19191c;border:1px solid #48484e;letter-spacing:.04em}
input:focus{outline:2px solid #c4b5a0}
button{margin:1rem 0 0;background:#cf2329;color:white;font-weight:650;border:none}
[role=alert]{font-size:.94rem;color:#fca5a5;margin-top:.8rem}
</style></head><body><main>
<header><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect fill="#dc2626" width="30" height="30"/><path stroke="#fff" stroke-width="2.7" stroke-linecap="round" d="M7 9h16M7 15h10M7 21h16"/></svg>MatFlow</header>
<h1>Private beta</h1>
<p>Enter your one-time code to try MatFlow Free. Your training stays separate from your live account.</p>
<form method="post" action="${INVITE_PATH}">
<label for="invite">Invite code</label>
<input id="invite" name="invite" type="text" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" autocorrect="off" maxlength="40" required>
${error ? `<p role="alert">${error}</p>` : ""}
<button>Open MatFlow</button></form></main></body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "same-origin",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export function GET() {
  return betaKey() ? invitation() : new NextResponse(null, { status: 404 });
}

export async function POST(request: NextRequest) {
  const key = betaKey();
  if (!key) return new NextResponse(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== "https://" + request.headers.get("host") ||
      request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length")) > 512) {
    return new NextResponse(null, { status: 403 });
  }
  const input = new URLSearchParams(await request.text()).get("invite") ?? "";
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  const denied = () => invitation("This code is invalid, expired or already used. Check your invitation.", 403);
  if (!/^[A-Z2-7]{20}$/.test(code)) return denied();
  const digest = createHash("sha256").update(code).digest("hex");
  try {
    // Claim atomically, even if two devices submit the same code together.
    const [invite] = await prisma.$queryRaw<{ expires_at: Date }[]>`
      UPDATE "TestFlightInvite" SET claimed_at = NOW()
      WHERE digest = ${digest} AND claimed_at IS NULL AND expires_at > NOW()
      RETURNING expires_at
    `;
    if (!invite) return denied();
    const response = new NextResponse(null, {
      status: 303, headers: { Location: "/", "Cache-Control": "private, no-store" },
    });
    response.cookies.set(DEVICE_COOKIE, await devicePass(invite.expires_at, key), {
      secure: true, httpOnly: true, sameSite: "lax", path: "/", expires: invite.expires_at,
    });
    return response;
  } catch {
    return invitation("MatFlow couldn’t check your code. Please try again.", 503);
  }
}
