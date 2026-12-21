export type Focus = { move: string; cue: string | null };
export type FocusErrors = { move?: string; cue?: string };
type Result = { ok: true; value: Focus } | { ok: false; errors: FocusErrors };

function clean(value: unknown) {
  return typeof value === "string" ? value.normalize("NFC").trim().replace(/\s+/g, " ") : "";
}

// Used by both the editor and the route. A blank move is never a delete.
export function validateFocus(input: unknown): Result {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: { move: "Enter a move." } };
  }
  const fields = input as Record<string, unknown>;
  const move = clean(fields.move);
  const cue = clean(fields.cue);
  const errors: FocusErrors = {};
  if (!move || move.includes("\0")) errors.move = "Enter a move.";
  else if ([...move].length > 80) errors.move = "Keep the move to 80 characters or fewer.";
  if ((fields.cue != null && typeof fields.cue !== "string") || cue.includes("\0")) errors.cue = "Enter a cue or leave it blank.";
  else if ([...cue].length > 160) errors.cue = "Keep the cue to 160 characters or fewer.";
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, value: { move, cue: cue || null } };
}
