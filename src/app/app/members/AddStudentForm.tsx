"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BELT_RANKS } from "@/lib/constants";

/** Owner adds a participant by name. Email is optional and never invented. */
export default function AddStudentForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [beltRank, setBeltRank] = useState("white");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setAdded("");
    const res = await fetch("/api/admin/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName, email: email || undefined, beltRank }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not add this person. Try again.");
      return;
    }
    setAdded(`${data.firstName} ${data.lastName}`.trim());
    setFirstName("");
    setLastName("");
    setEmail("");
    setBeltRank("white");
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full sm:w-auto bg-brand-accent text-brand-black font-bold px-5 py-3 rounded-lg hover:bg-brand-accent/90 transition"
      >
        + Add student
      </button>
    );
  }

  const input =
    "w-full bg-brand-gray border border-brand-gray rounded-lg px-3 py-3 text-white text-base focus:outline-none focus:border-brand-accent";

  return (
    <form onSubmit={submit} className="max-w-2xl bg-brand-dark border border-brand-gray rounded-lg p-4 space-y-3" aria-label="Add student">
      <div className="flex items-center justify-between">
        <h2 className="text-white font-semibold">Add student</h2>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-400 hover:text-white px-2 py-1">
          Close
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-sm text-gray-400 mb-1">First name</span>
          <input className={input} value={firstName} onChange={(e) => setFirstName(e.target.value)} required autoComplete="off" />
        </label>
        <label className="block">
          <span className="block text-sm text-gray-400 mb-1">Last name</span>
          <input className={input} value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="off" />
        </label>
        <label className="block">
          <span className="block text-sm text-gray-400 mb-1">Email (optional)</span>
          <input className={input} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </label>
        <label className="block">
          <span className="block text-sm text-gray-400 mb-1">Belt</span>
          <select className={input} value={beltRank} onChange={(e) => setBeltRank(e.target.value)}>
            {BELT_RANKS.map((b) => (
              <option key={b.value} value={b.value}>{b.label}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-gray-400">They can take class right away. Send them a personal link later to connect the app.</p>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {added && <p role="status" className="text-sm text-green-400">Added {added}.</p>}
      <button
        type="submit"
        disabled={busy || !firstName.trim()}
        className="w-full sm:w-auto bg-brand-accent text-brand-black font-bold px-5 py-3 rounded-lg hover:bg-brand-accent/90 transition disabled:opacity-50"
      >
        {busy ? "Adding…" : "Add to roster"}
      </button>
    </form>
  );
}
