/**
 * Results service: the only caller of preview_elo, confirm_result, and
 * dispute_result.
 *
 * The Elo change is decided in Postgres. This module sends the call and
 * does not compute it.
 */
import {fromResultError} from './errors';
import {supabase} from './supabase';

/** What the caller gains by winning, and loses by losing. */
export interface EloStakes {
  win: number;
  lose: number;
}

/** The caller's rating before and after a confirmed game. */
export interface EloChange {
  gameId: number;
  eloBefore: number;
  eloAfter: number;
}

export interface GameResult {
  id: number;
  courtId: number;
  ranked: boolean;
  status: 'pending' | 'confirmed' | 'voided';
  winningSide: 1 | 2;
  reportedBy: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

interface StakesRow {
  win: number;
  lose: number;
}

interface ChangeRow {
  game_id: number;
  elo_before: number;
  elo_after: number;
}

interface GameRow {
  game_id: number;
  court_id: number;
  ranked: boolean;
  status: 'pending' | 'confirmed' | 'voided';
  winning_side: number;
  reported_by: string | null;
  created_at: string;
  confirmed_at: string | null;
}

/**
 * PostgREST returns a table as an array and a composite as one object.
 * Both shapes are one row here.
 */
function oneRow<T>(data: T | T[] | null): T | null {
  if (Array.isArray(data)) {
    return data[0] ?? null;
  }
  return data;
}

function toStakes(row: StakesRow): EloStakes {
  return {win: row.win, lose: row.lose};
}

function toChange(row: ChangeRow): EloChange {
  return {
    gameId: row.game_id,
    eloBefore: row.elo_before,
    eloAfter: row.elo_after,
  };
}

function toGame(row: GameRow): GameResult {
  return {
    id: row.game_id,
    courtId: row.court_id,
    ranked: row.ranked,
    status: row.status,
    winningSide: row.winning_side as 1 | 2,
    reportedBy: row.reported_by,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  };
}

/** Stakes against opponentId, from the ratings as they are now. */
export async function previewElo(opponentId: string): Promise<EloStakes> {
  const {data, error} = await supabase.rpc('preview_elo', {
    p_opponent_id: opponentId,
  });
  if (error) {
    throw fromResultError(error);
  }
  const row = oneRow(data as StakesRow | StakesRow[] | null);
  if (!row) {
    throw new Error('Preview returned no row.');
  }
  return toStakes(row);
}

/** The other player accepts the reported result. */
export async function confirmResult(gameId: number): Promise<EloChange> {
  const {data, error} = await supabase.rpc('confirm_result', {
    p_game_id: gameId,
  });
  if (error) {
    throw fromResultError(error);
  }
  const row = oneRow(data as ChangeRow | ChangeRow[] | null);
  if (!row) {
    throw new Error('Confirm returned no row.');
  }
  return toChange(row);
}

/** The other player rejects the reported result. Elo does not change. */
export async function disputeResult(gameId: number): Promise<GameResult> {
  const {data, error} = await supabase.rpc('dispute_result', {
    p_game_id: gameId,
  });
  if (error) {
    throw fromResultError(error);
  }
  const row = oneRow(data as GameRow | GameRow[] | null);
  if (!row) {
    throw new Error('Dispute returned no row.');
  }
  return toGame(row);
}

/**
 * The signed-in user's rating before and after a confirmed ranked game,
 * from elo_history (players can read only their own rows). Null when there's
 * no change for that game: not confirmed yet, voided, or casual.
 */
export async function getMyEloChange(gameId: number): Promise<EloChange | null> {
  const {data, error} = await supabase
    .from('elo_history')
    .select('game_id, elo_before, elo_after')
    .eq('game_id', gameId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data && data.game_id !== null ? toChange({...data, game_id: data.game_id}) : null;
}

/** A game's status and winner, for a player who played in it. */
export interface GameOutcome {
  id: number;
  ranked: boolean;
  status: 'pending' | 'confirmed' | 'voided';
  /** null while the game has no players attached (shouldn't happen). */
  winnerId: string | null;
  reportedBy: string | null;
}

/**
 * Where a game stands, read from games and game_players (players can read
 * only games they played in). King of the Court uses it to tell a confirmed
 * game from a disputed one after the result leaves the session.
 */
export async function getGameOutcome(gameId: number): Promise<GameOutcome> {
  const {data, error} = await supabase
    .from('games')
    .select('game_id, ranked, status, winning_side, reported_by, game_players(user_id, side)')
    .eq('game_id', gameId)
    .single();
  if (error) {
    throw error;
  }
  const winner = data.game_players.find((p) => p.side === data.winning_side);
  return {
    id: data.game_id,
    ranked: data.ranked,
    status: data.status as GameOutcome['status'],
    winnerId: winner?.user_id ?? null,
    reportedBy: data.reported_by,
  };
}
