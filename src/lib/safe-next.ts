/** Only personal roster claims and academy invitations may follow student auth. */
export function safeNextPath(raw: string | string[] | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  if (/^\/claim\/[A-Za-z0-9_-]{10,100}$/.test(raw)) return raw;
  if (/^\/join\/[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(raw)) return raw;
  return null;
}

/** Forward only the validated destination when switching between auth forms. */
export function studentAuthHref(path: "/" | "/sign-in" | "/student/sign-up", next: string | null) {
  const destination = safeNextPath(next);
  return destination ? `${path}?next=${encodeURIComponent(destination)}` : path;
}

/** Restoring a native session can happen on the invitation itself or an auth page. */
export function nativeDestination(userType: string | undefined, { pathname, search }: Pick<Location, "pathname" | "search">) {
  if (userType !== "student") return "/native-web-only";
  const next = new URLSearchParams(search).getAll("next");
  const destination = next.length === 1 ? safeNextPath(next[0]) : null;
  return safeNextPath(pathname) ?? destination ?? "/student";
}
