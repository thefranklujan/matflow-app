import Link from "next/link";
import { getSession } from "@/lib/local-auth";
import { previewClaim } from "@/lib/roster-participant";
import ClaimButton from "./ClaimButton";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ token: string }>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-black px-4">
      <div className="w-full max-w-md text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="MatFlow" className="mx-auto mb-6 h-12 w-auto" />
        {children}
      </div>
    </div>
  );
}

export default async function ClaimPage({ params }: Props) {
  const { token } = await params;
  const preview = await previewClaim(token);

  if (preview.state === "invalid") {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-white mb-2">This link isn&apos;t valid</h1>
        <p className="text-gray-400">Ask your academy to send you a new personal link.</p>
      </Shell>
    );
  }
  if (preview.state === "claimed") {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-white mb-2">Already linked</h1>
        <p className="text-gray-400 mb-6">This place on the {preview.gymName} roster is already connected to an account.</p>
        <Link href="/sign-in" className="text-brand-accent">Sign in</Link>
      </Shell>
    );
  }
  if (preview.state === "expired") {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-white mb-2">This link has expired</h1>
        <p className="text-gray-400">Ask {preview.gymName} to send you a new personal link.</p>
      </Shell>
    );
  }

  const session = await getSession();
  const isStudent = !!session?.studentId && session.userType === "student" && !session.impersonatorId;
  const next = encodeURIComponent(`/claim/${token}`);

  return (
    <Shell>
      <h1 className="text-2xl font-bold text-white mb-2">{preview.gymName}</h1>
      <p className="text-gray-400 mb-8">
        {preview.firstName}, your academy added you to its roster. Connect your MatFlow account to see your classes,
        attendance and belt history.
      </p>
      {isStudent ? (
        <ClaimButton token={token} gymId={preview.gymId} />
      ) : session ? (
        <p className="text-gray-400 text-sm">
          You&apos;re signed in with an academy staff account. Sign out, then open this link again with your student account.
        </p>
      ) : (
        <div className="space-y-3">
          <Link
            href={`/student/sign-up?next=${next}`}
            className="block w-full bg-brand-accent text-brand-black font-bold py-3 rounded-lg hover:bg-brand-accent/90 transition"
          >
            Create my account
          </Link>
          <Link
            href={`/sign-in?next=${next}`}
            className="block w-full border border-brand-gray text-gray-200 font-medium py-3 rounded-lg hover:border-brand-accent hover:text-brand-accent transition"
          >
            I already have an account
          </Link>
        </div>
      )}
    </Shell>
  );
}
