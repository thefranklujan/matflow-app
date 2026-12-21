import Link from "next/link";

// Membership can link to a student for academy features. That link alone
// never grants an academy account access to a student's personal journal.
export default function MemberTrainingLogPage() {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-white/10 bg-[#101112] p-6">
      <h1 className="text-2xl font-bold text-white">Training Log</h1>
      <p className="mt-3 text-zinc-300">
        Your training log is private. Sign in with your student account to view or add sessions.
      </p>
      <Link href="/sign-in" className="mt-5 inline-block rounded-xl bg-[#dc2626] px-4 py-3 font-semibold text-white hover:bg-red-700">
        Sign in as a student
      </Link>
    </div>
  );
}
