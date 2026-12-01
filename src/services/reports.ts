/**
 * Reports service: telling the team about another player.
 *
 *   - reportPlayer → report_user(p_user_id, p_reason)
 *
 * A report is stored for the team to review; nothing in the app reads it back, and
 * the reported player is never told. Reporting does not block: when the user also
 * wants the player hidden, the screen calls blockPlayer (blocks.ts) as well.
 *
 * The rules (a reason of 1 to 500 characters, trimmed; one report per player pair per
 * 24 hours; blocks don't get in the way) are enforced in Postgres, so this file doesn't
 * re-check them. See supabase/migrations/20261130193700_reports.sql.
 *
 * Errors: see fromSafetyError in errors.ts.
 */
import {fromSafetyError} from './errors';
import {supabase} from './supabase';

/**
 * The longest reason the database accepts, for a character counter or a
 * maxLength. Keep in sync with reports_reason_length in the reports migration.
 * The database counts characters; string.length counts UTF-16 units (an emoji is
 * 2), so a reason that passes this limit in JavaScript always passes there too.
 */
export const MAX_REPORT_REASON_LENGTH = 500;

/**
 * Reports a player. The reason is free text; the database trims
 * spaces and line breaks from its ends. Fails with:
 *   - 'player_not_found': no such player
 *   - 'invalid_report_reason': the reason is empty or over MAX_REPORT_REASON_LENGTH
 *   - 'already_reported': the user reported this player in the last 24 hours
 *   - 'not_signed_in'
 */
export async function reportPlayer(userId: string, reason: string): Promise<void> {
  const {error} = await supabase.rpc('report_user', {
    p_user_id: userId,
    p_reason: reason,
  });
  if (error) {
    throw fromSafetyError(error);
  }
}
