export const TRAINING_TYPES = [
  { value: "gi", label: "Gi" },
  { value: "nogi", label: "No-Gi" },
  { value: "openmat", label: "Open mat" },
  { value: "drilling", label: "Drilling" },
  { value: "competition", label: "Competition" },
  { value: "private", label: "Private lesson" },
  { value: "class", label: "Class" },
];

// Legacy quick logs used different names for the same activities.
export function trainingSessionType(value: string) {
  const key = value === "open mat" ? "openmat" : value === "drill" ? "drilling" : value;
  return TRAINING_TYPES.find((type) => type.value === key);
}

export function trainingSessionTypeLabel(value: string) {
  return trainingSessionType(value)?.label ?? value;
}

export const SESSION_LIMITS = {
  duration: 1440,
  rolls: 999,
  reps: 9999,
  techniques: 1000,
  partners: 500,
  notes: 5000,
};

// Training days use UTC midnight, so reading them never shifts the day.
export function parseDateKey(key: string): Date | null {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key.startsWith("0000")) return null;
  const date = new Date(key + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? date : null;
}

// Older clients submit UTC timestamps instead of calendar dates.
export function trainingDate(value: unknown) {
  if (typeof value !== "string") return null;
  if (value.length === 10) return parseDateKey(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  return parseDateKey(value.slice(0, 10));
}
