"use client";

import { useState } from "react";

export default function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setPending(true);
    setError(false);
    try {
      await window.__matflowClearNativeAuth?.();
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.replace("/sign-in");
    } catch {
      setPending(false);
      setError(true);
    }
  }

  return (
    <>
      {error && <p role="alert" className="mb-3 text-sm text-red-300">Could not sign out. Please try again.</p>}
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="w-full rounded-xl bg-[#dc2626] py-3 font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
    </>
  );
}
