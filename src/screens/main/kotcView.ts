/**
 * What the checked-in court page shows for King of the Court, worked out from
 * the sessions the server sent. Pure functions, no React, so they're tested
 * on their own (kotcView.test.ts).
 *
 * Nothing here decides a rule: queue order, deadlines and the crown all come
 * from the server. This only reads them.
 */
import type {
  KotcPendingResult,
  KotcPlayer,
  KotcQueueEntry,
  KotcSession,
} from '../../services/kotc';

/** How long the "Both players returned to the back" notice stays up. */
export const NOTICE_MS = 2 * 60 * 1000;

/** Where a player is in a session. */
export type KotcSpot =
  | {role: 'king'}
  | {role: 'onCourt'}
  | {role: 'queue'; index: number; entry: KotcQueueEntry};

export function findSpot(session: KotcSession, userId: string | null): KotcSpot | null {
  if (!userId) {
    return null;
  }
  if (session.king?.userId === userId) {
    return {role: 'king'};
  }
  if (session.onCourt.some((p) => p.userId === userId)) {
    return {role: 'onCourt'};
  }
  const index = session.queue.findIndex((p) => p.userId === userId);
  return index >= 0 ? {role: 'queue', index, entry: session.queue[index]} : null;
}

/** The session the player is in (at most one), or null. */
export function findMySession(
  sessions: readonly KotcSession[],
  userId: string | null,
): KotcSession | null {
  return sessions.find((s) => findSpot(s, userId) !== null) ?? null;
}

/**
 * Which session to show: the one the player picked if it's still running,
 * else the one they're in, else the first.
 */
export function pickSession(
  sessions: readonly KotcSession[],
  selectedId: number | null,
  userId: string | null,
): KotcSession | null {
  return (
    sessions.find((s) => s.id === selectedId) ??
    findMySession(sessions, userId) ??
    sessions[0] ??
    null
  );
}

/**
 * Players who play before the one at queue[index]: the challenger(s) on
 * court (not the King) plus everyone in front of them in line.
 */
export function playersAhead(session: KotcSession, index: number): number {
  return session.onCourt.length + index;
}

/** "1:42". Never negative. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function msLeft(deadline: string, now: Date): number {
  return Date.parse(deadline) - now.getTime();
}

/** The status line under a name in the line ("NEXT UP", "YOU · 2 PLAYERS AHEAD"). */
export function queueRowStatus(
  session: KotcSession,
  index: number,
  userId: string | null,
  now: Date,
): string {
  const entry = session.queue[index];
  const isMe = entry.userId === userId;
  if (entry.hereDeadline) {
    const clock = formatCountdown(msLeft(entry.hereDeadline, now));
    return isMe ? `YOU · TAP I’M HERE · ${clock}` : `SPOT OPEN · ${clock}`;
  }
  if (isMe) {
    const ahead = playersAhead(session, index);
    return ahead === 0
      ? 'YOU · NEXT UP'
      : `YOU · ${ahead} ${ahead === 1 ? 'PLAYER' : 'PLAYERS'} AHEAD`;
  }
  return index === 0 ? 'NEXT UP' : 'IN THE QUEUE';
}

/** The big button pinned at the bottom, and the line under it. */
export type MainAction =
  | {kind: 'start'; label: string; hint: string}
  | {kind: 'join'; label: string; hint: string; sessionId: number}
  | {kind: 'here'; label: string; hint: string; sessionId: number}
  /** Opens the result screen: report who won, or answer the other's report. */
  | {kind: 'result'; label: string; hint: string; sessionId: number}
  | {kind: 'leave'; label: string; hint: string; sessionId: number};

/** The two players in the game on court, or null when nobody is playing. */
export function gamePlayers(session: KotcSession): [KotcPlayer, KotcPlayer] | null {
  if (session.king && session.onCourt.length === 1) {
    return [session.king, session.onCourt[0]];
  }
  if (!session.king && session.onCourt.length === 2) {
    return [session.onCourt[0], session.onCourt[1]];
  }
  return null;
}

/** The other player in my game, or null when I'm not playing right now. */
export function myOpponent(session: KotcSession, userId: string | null): KotcPlayer | null {
  const players = gamePlayers(session);
  if (!players || userId === null) {
    return null;
  }
  const [a, b] = players;
  return a.userId === userId ? b : b.userId === userId ? a : null;
}

export function modeLine(ranked: boolean): string {
  return ranked ? 'Ranked · Elo moves after every confirmed game' : 'Casual · no Elo';
}

export function mainAction(
  sessions: readonly KotcSession[],
  shown: KotcSession | null,
  userId: string | null,
  now: Date,
): MainAction {
  if (!shown) {
    return {
      kind: 'start',
      label: 'START KING OF THE COURT',
      hint: 'You start as King. Players join the line behind you.',
    };
  }
  const spot = findSpot(shown, userId);
  if (!spot) {
    const mine = findMySession(sessions, userId);
    return {
      kind: 'join',
      label: 'JOIN QUEUE',
      hint: mine
        ? `Joining moves you out of Session ${mine.number}.`
        : modeLine(shown.ranked),
      sessionId: shown.id,
    };
  }
  if (spot.role === 'queue' && spot.entry.hereDeadline) {
    return {
      kind: 'here',
      label: `I’M HERE · ${formatCountdown(msLeft(spot.entry.hereDeadline, now))}`,
      hint: 'Your spot is open. Miss it and you go to the back of the line.',
      sessionId: shown.id,
    };
  }
  if (myOpponent(shown, userId)) {
    const pending = shown.pendingResult;
    if (!pending) {
      return {
        kind: 'result',
        label: 'GAME FINISHED — REPORT RESULT',
        hint: 'Either player reports. The other confirms.',
        sessionId: shown.id,
      };
    }
    const clock = formatCountdown(msLeft(pending.confirmBy, now));
    return pending.reportedBy === userId
      ? {
          kind: 'result',
          label: 'RESULT SENT · WAITING',
          hint: `Auto-confirms in ${clock} if your opponent doesn’t answer.`,
          sessionId: shown.id,
        }
      : {
          kind: 'result',
          label: 'CONFIRM RESULT',
          hint: `Your opponent reported. Auto-confirms in ${clock}.`,
          sessionId: shown.id,
        };
  }
  if (spot.role === 'queue') {
    return {
      kind: 'leave',
      label: 'LEAVE QUEUE',
      hint: modeLine(shown.ranked),
      sessionId: shown.id,
    };
  }
  return {
    kind: 'leave',
    label: 'LEAVE RUN',
    hint:
      spot.role === 'king'
        ? 'Leaving gives up the crown. The next two play for it.'
        : modeLine(shown.ranked),
    sessionId: shown.id,
  };
}

/**
 * The next moment the page needs the server again: the earliest "I'm here"
 * deadline or result auto-confirm, in ms since 1970. null when none.
 */
export function nextDeadline(sessions: readonly KotcSession[]): number | null {
  let next: number | null = null;
  const consider = (iso: string | null | undefined) => {
    if (!iso) {
      return;
    }
    const t = Date.parse(iso);
    if (!Number.isNaN(t) && (next === null || t < next)) {
      next = t;
    }
  };
  for (const session of sessions) {
    session.queue.forEach((entry) => consider(entry.hereDeadline));
    consider(session.pendingResult?.confirmBy);
  }
  return next;
}

/** True while a countdown is on screen, so the clock needs to tick every second. */
export function hasCountdown(sessions: readonly KotcSession[]): boolean {
  return sessions.some(
    (s) => s.pendingResult !== null || s.queue.some((entry) => entry.hereDeadline !== null),
  );
}

/** The "Both players returned to the back" notice, for 2 minutes after a dispute. */
export function showRotationNotice(session: KotcSession, now: Date): boolean {
  const event = session.lastEvent;
  if (!event || event.kind !== 'disputed') {
    return false;
  }
  const age = now.getTime() - Date.parse(event.at);
  return age >= 0 && age < NOTICE_MS;
}

/**
 * The two names under "PLAYING FOR THE CROWN" while the crown is vacant:
 * whoever is on court, then whoever has been called to step on.
 */
export function crownContenders(session: KotcSession): string[] {
  const called = session.queue.filter((p) => p.hereDeadline !== null);
  return [...session.onCourt, ...called].slice(0, 2).map((p) => p.realName);
}

/** "SESSION 1 · HOST @jbrunson · RANKED". */
export function sessionLine(session: KotcSession): string {
  const parts = [`SESSION ${session.number}`];
  if (session.hostUsername) {
    parts.push(`HOST @${session.hostUsername}`);
  }
  parts.push(session.ranked ? 'RANKED' : 'CASUAL');
  return parts.join(' · ');
}

/** "WAITING ON THE RESULT" line while a reported game isn't confirmed yet. */
export function pendingResultLine(session: KotcSession, now: Date): string | null {
  if (!session.pendingResult) {
    return null;
  }
  const clock = formatCountdown(msLeft(session.pendingResult.confirmBy, now));
  return `RESULT REPORTED · AUTO-CONFIRMS IN ${clock}`;
}

/** "13 players here · UW access required". */
export function hereLine(playerCount: number, accessNote: string | null): string {
  const count = `${playerCount} ${playerCount === 1 ? 'player' : 'players'} here`;
  return accessNote ? `${count} · ${accessNote}` : count;
}

/**
 * What the result screen shows for me in one session:
 *   - report: I'm playing and nobody has reported yet
 *   - waiting / confirm: a result is reported (by me / by my opponent)
 *   - settled: the game I was looking at left the session (confirmed or
 *     disputed), so the screen reads the game itself for the outcome
 *   - none: I'm not playing and wasn't following a game
 * trackedGameId is the pending game the screen last showed, or null.
 */
export type KotcResultStage =
  | {kind: 'report'; opponent: KotcPlayer}
  | {kind: 'waiting' | 'confirm'; opponent: KotcPlayer; pending: KotcPendingResult}
  | {kind: 'settled'; gameId: number}
  | {kind: 'none'};

export function kotcResultStage(
  session: KotcSession | null,
  userId: string | null,
  trackedGameId: number | null,
): KotcResultStage {
  const pending = session?.pendingResult ?? null;
  if (trackedGameId !== null && pending?.gameId !== trackedGameId) {
    return {kind: 'settled', gameId: trackedGameId};
  }
  const opponent = session ? myOpponent(session, userId) : null;
  if (!opponent) {
    return {kind: 'none'};
  }
  if (!pending) {
    return {kind: 'report', opponent};
  }
  return {kind: pending.reportedBy === userId ? 'waiting' : 'confirm', opponent, pending};
}
