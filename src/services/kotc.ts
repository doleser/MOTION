/**
 * King of the Court service: the only caller of get_court_sessions,
 * start_kotc_session, join_kotc_session, leave_kotc_session,
 * confirm_kotc_here and report_kotc_result, and the only listener on the `kotc:<courtId>` topic.
 *
 * The contract is docs/kotc-api.md. The server owns every rule (queue order,
 * the 2-minute "I'm here" window, who is King); this module only sends taps
 * and reads the result.
 *
 * Database side: supabase/migrations/20261125001703_kotc_sessions.sql.
 * Confirming or disputing a reported game uses confirmResult/disputeResult in
 * results.ts, the same as a 1v1.
 */
import type {PostgrestError} from '@supabase/supabase-js';

import {fromKotcError, ServiceError} from './errors';
import {supabase} from './supabase';

/**
 * supabase.rpc without the generated types, which don't have the KOTC
 * functions yet. TODO(backend): use supabase.rpc once `npm run types` picks
 * them up.
 */
function rpc(
  name: string,
  args: Record<string, unknown>,
): PromiseLike<{data: unknown; error: PostgrestError | null}> {
  return (supabase.rpc as unknown as (n: string, a: Record<string, unknown>) => PromiseLike<{
    data: unknown;
    error: PostgrestError | null;
  }>)(name, args);
}

/** Same wait as the court counts: let a reconnect settle before re-fetching. */
const SYNC_DELAY_MS = 300;

// ---------- Types ----------

export interface KotcPlayer {
  userId: string;
  username: string;
  realName: string;
  elo: number;
}

export interface KotcKing extends KotcPlayer {
  /** Wins in a row as King in this session. */
  streak: number;
}

export interface KotcQueueEntry extends KotcPlayer {
  /**
   * When this player's 2 minutes to tap "I'm here" run out. Only set on the
   * first 1–2 players in line, and only while a spot on court is open.
   */
  hereDeadline: string | null;
}

/** A reported result that hasn't been confirmed or disputed yet. */
export interface KotcPendingResult {
  gameId: number;
  reportedBy: string;
  winnerId: string;
  confirmBy: string;
}

/** The most recent notable event. Kinds the app doesn't know are ignored. */
export interface KotcEvent {
  kind: string;
  at: string;
}

export interface KotcSession {
  id: number;
  courtId: number;
  /** "Session 1", "Session 2"… per court. Reused once a session ends. */
  number: number;
  hostId: string | null;
  hostUsername: string | null;
  ranked: boolean;
  startedAt: string;
  /** null while the crown is vacant. */
  king: KotcKing | null;
  /** Challengers playing now: 0–1 with a King, 0–2 while vacant. */
  onCourt: KotcPlayer[];
  /** Waiting players in line order; [0] is up next. */
  queue: KotcQueueEntry[];
  pendingResult: KotcPendingResult | null;
  lastEvent: KotcEvent | null;
}

// ---------- JSON from get_court_sessions ----------

export interface KotcPlayerJson {
  user_id: string;
  username: string;
  real_name: string | null;
  elo: number;
}

export interface KotcSessionJson {
  session_id: number;
  court_id: number;
  session_number: number;
  host_id: string | null;
  host_username: string | null;
  ranked: boolean;
  started_at: string;
  king: (KotcPlayerJson & {streak: number}) | null;
  on_court: KotcPlayerJson[];
  queue: (KotcPlayerJson & {here_deadline: string | null})[];
  pending_result: {
    game_id: number;
    reported_by: string;
    winner_id: string;
    confirm_by: string;
  } | null;
  last_event: {kind: string; at: string} | null;
}

function toPlayer(json: KotcPlayerJson): KotcPlayer {
  return {
    userId: json.user_id,
    username: json.username,
    realName: json.real_name || json.username,
    elo: json.elo,
  };
}

export function toSession(json: KotcSessionJson): KotcSession {
  return {
    id: json.session_id,
    courtId: json.court_id,
    number: json.session_number,
    hostId: json.host_id,
    hostUsername: json.host_username,
    ranked: json.ranked,
    startedAt: json.started_at,
    king: json.king ? {...toPlayer(json.king), streak: json.king.streak} : null,
    onCourt: (json.on_court ?? []).map(toPlayer),
    queue: (json.queue ?? []).map((entry) => ({
      ...toPlayer(entry),
      hereDeadline: entry.here_deadline,
    })),
    pendingResult: json.pending_result
      ? {
          gameId: json.pending_result.game_id,
          reportedBy: json.pending_result.reported_by,
          winnerId: json.pending_result.winner_id,
          confirmBy: json.pending_result.confirm_by,
        }
      : null,
    lastEvent: json.last_event,
  };
}

// ---------- Reads ----------

/**
 * The running sessions at a court, ordered by number. Empty unless the
 * signed-in player is checked in there.
 */
export async function getCourtSessions(courtId: number): Promise<KotcSession[]> {
  const {data, error} = await rpc('get_court_sessions', {p_court_id: courtId});
  if (error) {
    throw fromKotcError(error);
  }
  return ((data ?? []) as KotcSessionJson[]).map(toSession);
}

// ---------- Writes ----------

/** Starts a session; the caller is its host and first King. Returns its id. */
export async function startSession(courtId: number, ranked: boolean): Promise<number> {
  const {data, error} = await rpc('start_kotc_session', {
    p_court_id: courtId,
    p_ranked: ranked,
  });
  if (error) {
    throw fromKotcError(error);
  }
  if (typeof data !== 'number') {
    throw new ServiceError('kotc_session_not_found', 'The run could not be started.');
  }
  return data;
}

/** Back of the line. Leaves any other session. A double tap is a no-op. */
export async function joinSession(sessionId: number): Promise<void> {
  await callVoid('join_kotc_session', sessionId);
}

/** Leaves the session (as King, on court, or waiting). */
export async function leaveSession(sessionId: number): Promise<void> {
  await callVoid('leave_kotc_session', sessionId);
}

/** "I'm here": steps on court, within the 2 minutes. */
export async function confirmHere(sessionId: number): Promise<void> {
  await callVoid('confirm_kotc_here', sessionId);
}

/**
 * A player on court reports who won. Returns the game's id. The line doesn't
 * move until the other player confirms (or 5 minutes pass) or disputes.
 */
export async function reportKotcResult(sessionId: number, winnerId: string): Promise<number> {
  const {data, error} = await rpc('report_kotc_result', {
    p_session_id: sessionId,
    p_winner_id: winnerId,
  });
  if (error) {
    throw fromKotcError(error);
  }
  if (typeof data !== 'number') {
    throw new ServiceError('kotc_session_not_found', 'The result could not be reported.');
  }
  return data;
}

async function callVoid(name: string, sessionId: number): Promise<void> {
  const {error} = await rpc(name, {p_session_id: sessionId});
  if (error) {
    throw fromKotcError(error);
  }
}

// ---------- Realtime ----------

/**
 * Calls onChange whenever a session at the court changes. The message has no
 * names: re-fetch with getCourtSessions. onSynced runs once listening starts
 * and after each reconnect, since changes in between are never sent again.
 * Returns a function that stops listening.
 */
export function subscribeToCourtSessions(
  courtId: number,
  onChange: () => void,
  onSynced?: () => void,
): () => void {
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  const channel = supabase
    .channel(`kotc:${courtId}`, {config: {private: true}})
    .on('broadcast', {event: 'changed'}, () => onChange())
    .subscribe((status, err) => {
      if (status === 'SUBSCRIBED' && onSynced) {
        if (syncTimer) {
          clearTimeout(syncTimer);
        }
        syncTimer = setTimeout(() => {
          syncTimer = null;
          onSynced();
        }, SYNC_DELAY_MS);
      } else if (__DEV__ && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
        console.warn(`KOTC updates for court ${courtId}: ${status}`, err);
      }
    });
  return () => {
    if (syncTimer) {
      clearTimeout(syncTimer);
    }
    void supabase.removeChannel(channel);
  };
}
