"use client";

import { useSyncExternalStore } from "react";
import { localToday } from "@/lib/student-calendar";

function subscribe(update: () => void) {
  const timer = window.setInterval(update, 60_000);
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", update);
  };
}

export function useToday() {
  return useSyncExternalStore(subscribe, localToday, () => "");
}
