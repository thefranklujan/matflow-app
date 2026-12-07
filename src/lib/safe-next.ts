/**
 * The only post-sign-in destinations a `next` query parameter may name: a
 * personal claim link. Anything else (absolute URLs, protocol-relative paths,
 * other pages) is ignored so the parameter cannot become an open redirect.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return /^\/claim\/[A-Za-z0-9_-]{10,100}$/.test(raw) ? raw : null;
}

/** Read `next` from the current page URL in the browser. */
export function nextFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}
