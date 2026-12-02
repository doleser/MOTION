/**
 * The real name check shared by create-account (and any later function that takes one).
 *
 * Pure, so tests can call it directly. Mirrors the app (createAccount in
 * src/services/account.ts: trim, then required) and the database
 * (profiles_real_name_check: at most 50 characters, no leading or trailing spaces;
 * profiles_real_name_required). No character rule: names have spaces, hyphens,
 * apostrophes, and accents ("Nguyễn", "O'Neil", "Mary-Kate").
 */

/** Keep in step with profiles_real_name_check in migration 20261111001825. */
export const MAX_REAL_NAME_LENGTH = 50;

export type RealNameVerdict =
  | { ok: true; name: string }
  | { ok: false; reason: 'missing' | 'too_long' };

/**
 * Trims the name and checks it. Anything that isn't a string counts as missing, so an
 * older client that doesn't send a name yet gets the same clear error as a blank box.
 * Length counts characters the way Postgres does (an emoji is 1), not UTF-16 units (2),
 * so a name the database would accept is never refused here.
 */
export function assessRealName(raw: unknown): RealNameVerdict {
  if (typeof raw !== 'string') return { ok: false, reason: 'missing' };
  const name = raw.trim();
  if (name === '') return { ok: false, reason: 'missing' };
  if (Array.from(name).length > MAX_REAL_NAME_LENGTH) return { ok: false, reason: 'too_long' };
  return { ok: true, name };
}