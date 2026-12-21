const DAY = 86_400_000;

// Calendar labels stay on the student's local day, even through DST changes.
// Use UTC for arithmetic only, never for deciding which day it is.
export function localToday(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + String(now.getDate()).padStart(2, "0");
}

export function dayOffset(day: string, offset: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + offset * DAY).toISOString().slice(0, 10);
}

export function trainingWeek(today: string) {
  const weekday = new Date(today + "T00:00:00Z").getUTCDay();
  const monday = dayOffset(today, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => dayOffset(monday, i));
}

export function dayLabel(key: string) {
  return new Date(key + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short", day: "numeric", weekday: "short", timeZone: "UTC",
  });
}
