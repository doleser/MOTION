import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, AppState, StyleSheet, View} from 'react-native';

import type {MapScreenProps} from '../../navigation/types';
import {useAuth} from '../../services/AuthContext';
import {getCourt, type CourtDetails} from '../../services/courts';
import {DEMO_TOOLS_ENABLED} from '../../services/demoLocation';
import {getErrorMessage} from '../../services/errors';
import {confirmHere, joinSession, leaveSession, startSession} from '../../services/kotc';
import {colors} from '../../theme';
import {CheckedInCourtScreenView, type CheckedInCourtInfo} from './CheckedInCourtScreenView';
import {CheckInSheets} from './CheckInSheets';
import {KotcSheets, type KotcSheet} from './KotcSheets';
import {findMySession, findSpot, hereLine, mainAction, pickSession} from './kotcView';
import {useCheckInFlow} from './useCheckInFlow';
import {useCourtActivity} from './useCourtActivity';

/** Longest delay setTimeout accepts (about 24.8 days). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
/** Check a little after expires_at, so the server agrees it has passed. */
const EXPIRY_GRACE_MS = 2000;

/**
 * The court after a verified check-in: who's here and the King of the Court
 * runs. CheckedInCourtScreenView draws it. This screen loads the data
 * (useCourtActivity), sends the taps (services/kotc), and keeps the existing
 * check-out and 3-hour expiry behavior.
 */
export function CheckedInCourtScreen({navigation, route}: MapScreenProps<'CheckedInCourt'>) {
  const {courtId} = route.params;
  const isFocused = useIsFocused();
  const {session: authSession} = useAuth();
  const myId = authSession?.user.id ?? null;
  // Needed to verify again after the visit expires.
  const [court, setCourt] = useState<CourtDetails | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCourt(courtId).then(
      (result) => {
        if (!cancelled) {
          setCourt(result);
        }
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [courtId]);

  const flow = useCheckInFlow({
    court: court
      ? {id: court.id, name: court.name, latitude: court.latitude, longitude: court.longitude}
      : null,
    // Verified again from CHECK-IN REQUIRED: stay here.
    onCheckedIn: () => {},
    onCourtUnavailable: () => navigation.goBack(),
    onCheckedOut: () => navigation.goBack(),
  });
  const {open, refreshMyCheckIn, myCheckIn} = flow;

  const sheet = useRef(flow.sheet);
  useEffect(() => {
    sheet.current = flow.sheet;
  }, [flow.sheet]);

  // Is the visit here still open? If not, ask to verify again. A failed
  // request (offline) changes nothing.
  const checkStillHere = useCallback(async () => {
    const mine = await refreshMyCheckIn();
    if (mine === undefined) {
      return;
    }
    const busy = sheet.current === 'verifying' || sheet.current === 'demo';
    if ((!mine || mine.courtId !== courtId) && !busy) {
      open('expired');
    }
  }, [courtId, open, refreshMyCheckIn]);

  useFocusEffect(
    useCallback(() => {
      void checkStillHere();
    }, [checkStillHere]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkStillHere();
      }
    });
    return () => subscription.remove();
  }, [checkStillHere]);

  // Show CHECK-IN REQUIRED as soon as the 3 hours are up.
  const expiresAt = myCheckIn?.courtId === courtId ? myCheckIn.expiresAt : null;
  useEffect(() => {
    if (!expiresAt) {
      return;
    }
    const delay = Math.min(
      Math.max(0, Date.parse(expiresAt) - Date.now()) + EXPIRY_GRACE_MS,
      MAX_TIMEOUT_MS,
    );
    const timer = setTimeout(() => void checkStillHere(), delay);
    return () => clearTimeout(timer);
  }, [expiresAt, checkStillHere]);

  // ---------- Players and KOTC ----------

  const activity = useCourtActivity(courtId, isFocused);
  const {sessions, now, reload} = activity;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const shown = sessions ? pickSession(sessions, selectedId, myId) : null;
  const action = mainAction(sessions ?? [], shown, myId, now);
  const mySession = sessions ? findMySession(sessions, myId) : null;

  const [kotcSheet, setKotcSheet] = useState<KotcSheet | null>(null);
  const [ranked, setRanked] = useState(true);
  const [busy, setBusy] = useState(false);

  // Runs one KOTC request: blocks double taps, re-fetches, shows any error.
  const send = useCallback(
    async (request: () => Promise<unknown>, onDone?: () => void) => {
      setBusy(true);
      try {
        await request();
        onDone?.();
      } catch (e) {
        Alert.alert('Something went wrong', getErrorMessage(e));
      } finally {
        setBusy(false);
        reload();
      }
    },
    [reload],
  );

  function onMainAction() {
    switch (action.kind) {
      case 'start':
        setKotcSheet('start');
        return;
      case 'join':
        void send(() => joinSession(action.sessionId), () => setSelectedId(action.sessionId));
        return;
      case 'here':
        void send(() => confirmHere(action.sessionId));
        return;
      case 'result':
        navigation.navigate('KotcResult', {courtId, sessionId: action.sessionId});
        return;
      case 'leave':
        setKotcSheet('leave');
        return;
    }
  }

  function onStart() {
    void send(
      () => startSession(courtId, ranked),
      () => {
        setSelectedId(null); // Show the new run (the player's own).
        setKotcSheet(null);
      },
    );
  }

  function onLeave() {
    if (!shown) {
      setKotcSheet(null);
      return;
    }
    const sessionId = shown.id;
    void send(() => leaveSession(sessionId), () => setKotcSheet(null));
  }

  function openPlayer(userId: string) {
    navigation.navigate('Search', {screen: 'PlayerProfile', params: {userId}});
  }

  const canOpenPlayer = useCallback(
    (userId: string) => userId !== myId,
    [myId],
  );

  const players = useMemo(
    () => activity.players?.filter((p) => p.userId !== myId) ?? null,
    [activity.players, myId],
  );

  const info: CheckedInCourtInfo | null = court
    ? {
        name: court.name,
        eyebrow: [court.area, court.indoor === null ? null : court.indoor ? 'INDOOR' : 'OUTDOOR']
          .filter(Boolean)
          .join(' · '),
        photoUrl: court.photoUrl,
        detailLine: hereLine(activity.liveCount ?? court.playerCount, court.accessNote),
      }
    : null;

  return (
    <View style={styles.root}>
      {isFocused ? <StatusBar style="light" /> : null}
      <CheckedInCourtScreenView
        court={info}
        players={players}
        sessions={sessions}
        shown={shown}
        myId={myId}
        now={now}
        error={activity.error}
        action={action}
        actionBusy={busy && kotcSheet === null}
        canOpenPlayer={canOpenPlayer}
        onBack={() => navigation.goBack()}
        onRetry={reload}
        onSelectSession={setSelectedId}
        onMainAction={onMainAction}
        onStartAnother={() => setKotcSheet('start')}
        onLeaveRun={action.kind === 'result' ? () => setKotcSheet('leave') : undefined}
        onHowItWorks={() => setKotcSheet('rules')}
        onOpenPlayer={openPlayer}
        onCheckOut={() => open('checkOut')}
        onPrototypeControls={DEMO_TOOLS_ENABLED ? () => open('demo') : undefined}
      />

      <KotcSheets
        sheet={kotcSheet}
        onClose={() => setKotcSheet(null)}
        busy={busy}
        ranked={ranked}
        onRankedChange={setRanked}
        leavesSessionNumber={mySession?.number ?? null}
        onStart={onStart}
        isKing={shown !== null && findSpot(shown, myId)?.role === 'king'}
        onLeave={onLeave}
      />
      <CheckInSheets
        flow={flow}
        courtName={court?.name ?? ''}
        onBackToMap={() => navigation.popToTop()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
