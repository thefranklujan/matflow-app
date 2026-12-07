"use client";

import { useState } from "react";

/** Creates a participant's personal link and offers to copy or share it. */
export default function ClaimLinkButton({ memberId, firstName }: { memberId: string; firstName: string }) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");

  async function create() {
    setBusy(true);
    setNote("");
    const res = await fetch(`/api/admin/members/${memberId}/claim-link`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setNote(data.error || "Could not create a link.");
      return;
    }
    setLink(`${window.location.origin}${data.path}`);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNote("Copied. It works for 14 days and only once.");
    } catch {
      setNote("Select the link and copy it.");
    }
  }

  async function share() {
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
    if (!nav.share) return copy();
    try {
      await nav.share({ title: "Your MatFlow link", text: `${firstName}, connect your MatFlow account:`, url: link });
    } catch {
      /* dismissed */
    }
  }

  if (!link) {
    return (
      <div className="flex flex-col items-start gap-1">
        <button
          type="button"
          onClick={create}
          disabled={busy}
          className="text-sm text-brand-accent hover:text-brand-accent/80 px-2 py-2 disabled:opacity-50"
        >
          {busy ? "Creating…" : "Personal link"}
        </button>
        {note && <span role="alert" className="text-xs text-red-400">{note}</span>}
      </div>
    );
  }

  return (
    <div className="w-full space-y-2">
      <input
        readOnly
        value={link}
        aria-label={`Personal link for ${firstName}`}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full bg-brand-gray border border-brand-gray rounded-lg px-3 py-2 text-xs text-gray-200"
      />
      <div className="flex gap-2">
        <button type="button" onClick={copy} className="text-sm border border-brand-gray rounded-lg px-3 py-2 text-gray-200 hover:border-brand-accent">
          Copy
        </button>
        <button type="button" onClick={share} className="text-sm border border-brand-gray rounded-lg px-3 py-2 text-gray-200 hover:border-brand-accent">
          Share
        </button>
      </div>
      {note && <p role="status" className="text-xs text-gray-400">{note}</p>}
    </div>
  );
}
