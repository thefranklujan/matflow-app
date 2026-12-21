"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NotificationSettings from "@/components/NotificationSettings";
import DeleteAccountSection from "@/components/DeleteAccountSection";

interface StudentProfile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  homeGym: string | null;
  beltRank: string;
  stripes: number;
  trainingSince: string | null;
  avatarUrl?: string | null;
}

const BELTS = [
  { value: "white", label: "White" },
  { value: "blue", label: "Blue" },
  { value: "purple", label: "Purple" },
  { value: "brown", label: "Brown" },
  { value: "black", label: "Black" },
];

export default function StudentProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/student/profile")
      .then((r) => r.json())
      .then((d) => {
        if (!d.profile) throw new Error();
        setProfile(d.profile);
      })
      .catch(() => setMessage("Couldn’t load your profile. Reload and try again."));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      if (res.ok) router.refresh();
      setMessage(res.ok ? "Saved" : "Check your profile details.");
    } catch {
      setMessage("Couldn’t save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <p className="text-gray-400">{message || "Loading..."}</p>;

  async function uploadAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setMessage("Uploading...");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/student/avatar", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data?.error || `Upload failed (${res.status})`);
        return;
      }
      setProfile({ ...profile, avatarUrl: data.url });
      router.refresh();
      setMessage("Photo updated");
    } catch (err) {
      setMessage(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-3xl font-bold text-white mb-2">Profile</h1>
      <p className="text-gray-400 mb-6">
        Manage your personal info or{" "}
        <Link href="/student/schedule" className="text-gray-200 underline underline-offset-2">
          review schedule and leaderboard sharing
        </Link>.
      </p>

      <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-5 mb-4 flex items-center gap-4">
        {profile.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarUrl} alt="Avatar" className="h-20 w-20 rounded-full object-cover border border-white/10" />
        ) : (
          <div className="h-20 w-20 rounded-full bg-[#dc2626]/20 text-[#ef4444] flex items-center justify-center text-xl font-bold border border-white/10">
            {profile.firstName[0]}{profile.lastName[0]}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-white font-semibold text-sm">Profile Photo</p>
          <p className="text-gray-400 text-xs mb-2">PNG, JPG, or WebP. Max 5MB.</p>
          <input
            type="file"
            aria-label="Upload profile photo"
            accept="image/png,image/jpeg,image/webp"
            onChange={uploadAvatar}
            className="block w-full text-xs text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-[#dc2626] file:text-white hover:file:bg-[#b91c1c]"
          />
        </div>
      </div>

      <form onSubmit={save} className="bg-[#0a0a0a] border border-white/10 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm text-gray-400 mb-1">First Name</label>
            <input
              aria-label="First name"
              type="text"
              value={profile.firstName}
              onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
              className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Last Name</label>
            <input
              aria-label="Last name"
              type="text"
              value={profile.lastName}
              onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
              className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-1">Email</label>
          <input
            aria-label="Email"
            type="email"
            value={profile.email}
            disabled
            className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-gray-400 cursor-not-allowed"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-1">Phone</label>
          <input
            aria-label="Phone"
            type="tel"
            value={profile.phone || ""}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
          />
        </div>
        <div className="pt-4 mt-4 border-t border-white/5">
          <h2 className="text-xs uppercase tracking-wider text-gray-400 font-semibold mb-3">Jiu-Jitsu</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="home-gym" className="block text-sm text-gray-400 mb-1">Home gym (optional)</label>
              <input
                id="home-gym"
                type="text"
                maxLength={120}
                value={profile.homeGym || ""}
                onChange={(e) => setProfile({ ...profile, homeGym: e.target.value })}
                className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
              />
              <p className="text-xs text-gray-400 mt-2">This label is for you. Adding a gym here won’t join an academy or turn on sharing.</p>
            </div>
            <p className="text-xs text-gray-400">
              Personal rank, reported by you. Academies record their own verified rank, shown under{" "}
              <a href="/student/academy" className="underline text-gray-300">My Academy</a>. Changing your personal rank leaves that record unchanged.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Personal belt</label>
                <select aria-label="Belt"
                  value={profile.beltRank}
                  onChange={(e) => setProfile({ ...profile, beltRank: e.target.value })}
                  className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
                >
                  {BELTS.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Stripes</label>
                <select aria-label="Stripes"
                  value={profile.stripes}
                  onChange={(e) => setProfile({ ...profile, stripes: Number(e.target.value) })}
                  className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
                >
                  {[0, 1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Training Since</label>
              <input
                aria-label="Training since"
                type="date"
                value={profile.trainingSince || ""}
                onChange={(e) => setProfile({ ...profile, trainingSince: e.target.value || null })}
                className="w-full px-4 py-2 bg-black border border-white/10 rounded-lg text-white"
              />
            </div>
          </div>
        </div>
        {message && <p className={`text-sm ${message === "Saved" ? "text-green-400" : "text-red-400"}`}>{message}</p>}
        <button type="submit" disabled={saving} className="bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold px-6 py-2 rounded-lg disabled:opacity-50">
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>

      <div className="mt-10">
        <h2 className="text-lg font-bold text-white mb-3">Notifications</h2>
        <NotificationSettings />
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-bold text-white mb-3">Danger zone</h2>
        <DeleteAccountSection />
      </div>
    </div>
  );
}
