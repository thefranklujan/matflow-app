"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Crosshair, LockKeyhole, Plus } from "lucide-react";
import { type Focus, type FocusErrors, validateFocus } from "@/lib/student-focus";

const primary = "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#cf2329] px-5 font-semibold text-white hover:bg-red-700 disabled:opacity-60";
const input = "mt-2 w-full rounded-xl border border-white/20 bg-black/30 p-3 text-base text-white outline-none focus:border-red-400";

export default function FocusEditor({ initial }: { initial: Focus | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [cleared, setCleared] = useState<Focus | null>(null);
  const [editing, setEditing] = useState(!initial);
  // On a cold phone the form can be painted before its submit handler exists.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = !ready || saving || refreshing;
  const [errors, setErrors] = useState<FocusErrors>({});
  const [failure, setFailure] = useState("");
  const move = useRef<HTMLInputElement>(null);
  const cue = useRef<HTMLTextAreaElement>(null);

  async function save(focus: Focus | null) {
    if (busy) return;
    setSaving(true);
    setFailure("");
    setErrors({});
    try {
      const res = await fetch("/api/student/practice", focus ? {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(focus),
      } : { method: "DELETE" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      // Reveal Log training only once navigation has the new focus.
      startTransition(() => {
        setCleared(focus ? null : saved);
        setSaved(data.focus);
        setEditing(!focus);
        router.refresh();
      });
    } catch {
      setFailure("Couldn’t update your focus. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = validateFocus({ move: move.current?.value, cue: cue.current?.value });
    if (!result.ok) {
      setErrors(result.errors);
      (result.errors.move ? move : cue).current?.focus();
      return;
    }
    void save(result.value);
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-[#18181b] p-5 sm:p-7">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-red-400">
        <Crosshair size={18} aria-hidden /> Today’s focus
      </p>
      <div role="status">
        {cleared && <div className="mt-3 flex items-center justify-between rounded-lg bg-emerald-400/10 px-3 text-sm text-emerald-200">
          Focus cleared. <button type="button" className="min-h-11 font-bold underline" disabled={busy} onClick={() => save(cleared)}>Undo</button>
        </div>}
      </div>
      {editing ? (
        <form method="post" onSubmit={submit}>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">{saved ? "Change your focus" : "Pick one move for next class."}</h2>
          <p className="mt-2 text-sm text-zinc-300">You’ll see it when you log training. Changing it keeps past sessions intact.</p>
          <fieldset disabled={busy} className="mt-6 space-y-5">
            <div>
              <label className="font-medium text-white" htmlFor="move">Move</label>
              <input ref={move} id="move" className={input} placeholder="Knee cut pass" defaultValue={saved?.move}
                aria-required aria-invalid={!!errors.move} aria-describedby={errors.move ? "move-error" : undefined} />
              {errors.move && <p role="alert" id="move-error" className="mt-1 text-sm text-red-300">{errors.move}</p>}
            </div>
            <div>
              <label className="font-medium text-white" htmlFor="cue">Cue <span className="text-sm text-zinc-400">(optional)</span></label>
              <textarea ref={cue} id="cue" rows={2} className={input} placeholder="Keep my elbow tight" defaultValue={saved?.cue ?? ""}
                aria-invalid={!!errors.cue} aria-describedby={errors.cue ? "cue-error" : undefined} />
              {errors.cue && <p role="alert" id="cue-error" className="text-sm text-red-300">{errors.cue}</p>}
            </div>
            <div className="flex gap-4">
              <button className={primary + " flex-1"}>{saving || refreshing ? "Saving…" : "Save focus"}</button>
              {saved && <button type="button" onClick={() => { setErrors({}); setFailure(""); setEditing(false); }}>Cancel</button>}
            </div>
          </fieldset>
        </form>
      ) : saved && (
        <>
          <h2 className="mt-4 text-3xl font-bold tracking-tight break-words text-white">{saved.move}</h2>
          {saved.cue && <p className="mt-2 break-words text-zinc-300">{saved.cue}</p>}
          <Link className={primary + " mt-7"} href="/student/training"><Plus size={20} aria-hidden /> Log training</Link>
          <div className="mt-2 grid grid-cols-2 gap-3 text-sm font-medium">
            <button className="min-h-11 rounded-xl hover:bg-white/5" disabled={busy} onClick={() => setEditing(true)}>Change</button>
            <button className="min-h-11 rounded-xl text-zinc-300 hover:bg-white/5" disabled={busy} onClick={() => save(null)}>Clear</button>
          </div>
        </>
      )}
      {failure && <p className="mt-4 text-sm text-red-300" role="alert">{failure}</p>}
      <p className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-sm text-zinc-400"><LockKeyhole size={15} aria-hidden /> Only you can see this focus.</p>
    </section>
  );
}
