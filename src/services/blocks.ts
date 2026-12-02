/**
 * Blocks service: blocking and unblocking players, and listing who the signed-in
 * user has blocked.
 *
 * Every function calls one Postgres function from
 * supabase/migrations/20261111060439_blocks.sql:
 *   - blockPlayer → block_user(p_user_id)
 *   - unblockPlayer → unblock_user(p_user_id)
 *   - listMyBlocks → get_my_blocks()
 *
 * A block works in both directions: neither player sees the other in search or
 * court lists, and neither can open the other's profile (player_profile) or challenge
 * them. That is enforced in Postgres, so this file doesn't filter anything. (Direct
 * reads of the profiles table are not block-aware yet; see the note in the
 * player_profile migration.) The blocked player is never told, so there is
 * deliberately no function here that lists who blocked the user: the database
 * doesn't allow reading it.
 *
 * Errors: see fromSafetyError in errors.ts.
 */
import {fromSafetyError} from './errors';
import {supabase} from './supabase';

/** A player the signed-in user has blocked. */
export interface BlockedPlayer {
  userId: string;
  /** Only finished players are offered for blocking, so every one has a username. */
  username: string;
  /** When the user blocked them. */
  blockedAt: Date;
}

interface BlockedPlayerRow {
  user_id: string;
  username: string;
  blocked_at: string;
}

/**
 * Blocks a player. Blocking someone twice is fine. Fails with:
 *   - 'player_not_found': no such player
 *   - 'not_signed_in'
 */
export async function blockPlayer(userId: string): Promise<void> {
  const {error} = await supabase.rpc('block_user', {p_user_id: userId});
  if (error) {
    throw fromSafetyError(error);
  }
}

/**
 * Unblocks a player. Unblocking someone who isn't blocked does nothing. Fails
 * with 'not_signed_in'.
 */
export async function unblockPlayer(userId: string): Promise<void> {
  const {error} = await supabase.rpc('unblock_user', {p_user_id: userId});
  if (error) {
    throw fromSafetyError(error);
  }
}

/** The players the user has blocked, newest first. */
export async function listMyBlocks(): Promise<BlockedPlayer[]> {
  const {data, error} = await supabase.rpc('get_my_blocks');
  if (error) {
    throw fromSafetyError(error);
  }
  return ((data ?? []) as BlockedPlayerRow[]).map((row) => ({
    userId: row.user_id,
    username: row.username,
    blockedAt: new Date(row.blocked_at),
  }));
}
