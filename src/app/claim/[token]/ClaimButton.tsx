"use client";

import { useState } from "react";

export default function ClaimButton({ token, gymId }: { token: string; gymId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function claim() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/student/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not link your account. Try again.");
        setBusy(false);
        return;
      }
      // Switch the session to this academy, then land on its page.
      const form = document.createElement("form");
      form.method = "POST";
      form.action = `/api/student/switch-gym/${encodeURIComponent(gymId)}`;
      document.body.appendChild(form);
      form.submit();
    } catch {
      setError("Could not reach MatFlow. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={claim}
        disabled={busy}
        className="w-full bg-brand-accent text-brand-black font-bold py-3 rounded-lg hover:bg-brand-accent/90 transition disabled:opacity-50"
      >
        {busy ? "Linking…" : "Link my account"}
      </button>
      {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
    </div>
  );
}
