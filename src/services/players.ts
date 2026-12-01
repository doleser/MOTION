/**
 * Players service: finding other players and reading their profiles.
 *
 *   - searchPlayers → search_players(p_query)
 *   - getPlayerProfile → player_profile(p_user_id), plus player_record
 *     (getPlayerRecord in records.ts) for the record. player_profile refuses
 *     when either player has blocked the other.
 */
import type {PostgrestError} from '@supabase/supabase-js';

import {fromPlayerSearchError, ServiceError} from './errors';
import {getPlayerRecord, type PlayerRecord} from './records';
import {parseSearchQuery} from './searchQuery';
import {supabase} from './supabase';

/** One player in the search results. */
export interface PlayerSearchResult {
  userId: string;
  /** Required at sign-up, so every player has one. */
  realName: string;
  username: string;
  elo: number;
}

/** Another player's profile, as shown on their Player Profile screen. */
export interface PlayerProfile {
  userId: string;
  realName: string;
  username: string;
  elo: number;
  /** False when they've turned off "open to challenges". */
  openToChallenges: boolean;
  record: PlayerRecord;
}

/** The most results one search returns. */
export const MAX_SEARCH_RESULTS = 20;

// ---------- Public API ----------

interface PlayerSearchRow {
  user_id: string;
  real_name: string;
  username: string;
  elo: number;
}

/**
 * Players whose username starts with `query` (ignoring capitalization), up
 * to MAX_SEARCH_RESULTS, sorted by username. A query that can't match (see
 * parseSearchQuery) returns [] without asking the server.
 *
 * The database leaves out the signed-in user, players who haven't finished
 * sign-up, and players blocked in either direction.
 */
export async function searchPlayers(query: string): Promise<PlayerSearchResult[]> {
  const parsed = parseSearchQuery(query);
  if (parsed.kind !== 'ok') {
    return [];
  }

  const {data, error} = await supabase.rpc('search_players', {p_query: parsed.query});
  if (error) {
    throw fromPlayerSearchError(error);
  }
  return ((data ?? []) as PlayerSearchRow[]).map((row) => ({
    userId: row.user_id,
    realName: row.real_name,
    username: row.username,
    elo: row.elo,
  }));
}

interface PlayerProfileRow {
  user_id: string;
  real_name: string;
  username: string;
  elo: number;
  open_to_challenges: boolean;
}

/**
 * Turns a player_profile error into a ServiceError. 42501 with the exact
 * sign-in message is not signed in; 22023 'Player not found.' is
 * 'player_not_found'. Anything else is returned as is, so getErrorMessage
 * shows the generic message.
 */
function fromPlayerProfileError(error: PostgrestError): Error {
  if (error.code === '42501' && error.message === 'Not signed in.') {
    return new ServiceError('not_signed_in', 'You need to be signed in.');
  }
  if (error.code === '22023' && error.message === 'Player not found.') {
    return new ServiceError('player_not_found', "We couldn't find that player.");
  }
  return error;
}

/**
 * Another player's profile and record. Throws 'player_not_found' for an
 * unknown player, one who hasn't finished sign-up (the same players search
 * leaves out), or one who is blocked in either direction. The database gives
 * the same answer for all three, so a blocked player can't tell a block from
 * a missing profile.
 */
export async function getPlayerProfile(userId: string): Promise<PlayerProfile> {
  const {data: {session}} = await supabase.auth.getSession();
  if (!session) {
    throw new ServiceError('not_signed_in', 'You need to be signed in.');
  }

  // Both at once: the record doesn't depend on the profile. If the profile is
  // refused, that error wins (the record call never fails for an unknown player).
  const [{data, error}, record] = await Promise.all([
    supabase.rpc('player_profile', {p_user_id: userId}),
    getPlayerRecord(userId),
  ]);
  if (error) {
    throw fromPlayerProfileError(error);
  }
  // A table function: always one row when it succeeds, but the type is a list.
  const row = (data as PlayerProfileRow[] | null)?.[0];
  if (!row) {
    throw new ServiceError('player_not_found', "We couldn't find that player.");
  }

  return {
    userId: row.user_id,
    realName: row.real_name,
    username: row.username,
    elo: row.elo,
    openToChallenges: row.open_to_challenges,
    record,
  };
}
