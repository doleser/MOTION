/**
 * Who is at the court and its King of the Court sessions, kept live while
 * the checked-in court page is open:
 *   - players: re-fetched when the court's live count changes (court:<id>)
 *   - sessions: re-fetched on every kotc:<id> broadcast
 *   - both: on (re)subscribe, when the screen comes into focus, and when the
 *     app comes back to the foreground
 *   - sessions again just after the next "I'm here" deadline, so a miss shows
 *     up even if its broadcast is late
 */
import {useFocusEffect} from '@react-navigation/native';
import {useCallback, useEffect, useRef, useState} from 'react';
import {AppState} from 'react-native';

import {getCourtPlayers, type CourtPlayer} from '../../services/checkIns';
import {getErrorMessage} from '../../services/errors';
import {
  getCourtSessions,
  subscribeToCourtSessions,
  type KotcSession,
} from '../../services/kotc';
import {hasCountdown, nextDeadline} from './kotcView';
import {useCourtCounts} from './useCourtCounts';

/** Ask a little after a deadline, so the server agrees it has passed. */
const DEADLINE_GRACE_MS = 1500;
/** Longest delay setTimeout accepts (about 24.8 days). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

export interface CourtActivity {
  /** null until the first answer. */
  players: CourtPlayer[] | null;
  sessions: KotcSession[] | null;
  /** Live count from the court:<id> broadcast; null until one arrives. */
  liveCount: number | null;
  /** Set when the last load failed and there's nothing to show. */
  error: string | null;
  /** Ticks every second while a countdown is on screen. */
  now: Date;
  /** Re-fetch both lists, e.g. after a tap that changed a session. */
  reload: () => void;
}

/** `enabled` false (screen in the background, not checked in) stops listening. */
export function useCourtActivity(courtId: number, enabled: boolean): CourtActivity {
  const [players, setPlayers] = useState<CourtPlayer[] | null>(null);
  const [sessions, setSessions] = useState<KotcSession[] | null>(null);
  const [liveCount, setLiveCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Only the newest request of each kind may set state.
  const playersRequest = useRef(0);
  const sessionsRequest = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadPlayers = useCallback(async () => {
    const id = ++playersRequest.current;
    try {
      const result = await getCourtPlayers(courtId);
      if (mounted.current && id === playersRequest.current) {
        setPlayers(result);
      }
    } catch {
      // Keep the last list; the next update tries again.
    }
  }, [courtId]);

  const loadSessions = useCallback(async () => {
    const id = ++sessionsRequest.current;
    try {
      const result = await getCourtSessions(courtId);
      if (mounted.current && id === sessionsRequest.current) {
        setSessions(result);
        setError(null);
        setNow(new Date());
      }
    } catch (e) {
      if (mounted.current && id === sessionsRequest.current) {
        setError(getErrorMessage(e));
      }
    }
  }, [courtId]);

  const reload = useCallback(() => {
    void loadPlayers();
    void loadSessions();
  }, [loadPlayers, loadSessions]);

  // Focus covers the first load too.
  useFocusEffect(
    useCallback(() => {
      if (enabled) {
        reload();
      }
    }, [enabled, reload]),
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        reload();
      }
    });
    return () => subscription.remove();
  }, [enabled, reload]);

  useCourtCounts(
    enabled ? [courtId] : [],
    (update) => {
      setLiveCount(update.playerCount);
      void loadPlayers();
    },
    () => void loadPlayers(),
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }
    return subscribeToCourtSessions(
      courtId,
      () => void loadSessions(),
      () => void loadSessions(),
    );
  }, [courtId, enabled, loadSessions]);

  // Count down on screen, once a second, only while there's something to count.
  const ticking = enabled && sessions !== null && hasCountdown(sessions);
  useEffect(() => {
    if (!ticking) {
      return;
    }
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  // Ask again just after the next deadline (a miss moves the line).
  const deadline = enabled && sessions ? nextDeadline(sessions) : null;
  useEffect(() => {
    if (deadline === null) {
      return;
    }
    const delay = Math.min(Math.max(0, deadline - Date.now()) + DEADLINE_GRACE_MS, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => void loadSessions(), delay);
    return () => clearTimeout(timer);
  }, [deadline, loadSessions]);

  return {
    players,
    sessions,
    liveCount,
    error: sessions === null ? error : null,
    now,
    reload,
  };
}
