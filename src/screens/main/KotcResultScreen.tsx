import {useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useEffect, useRef, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';

import type {MapScreenProps} from '../../navigation/types';
import {getErrorMessage, isServiceError} from '../../services/errors';
import {reportKotcResult, type KotcPlayer} from '../../services/kotc';
import {getMyProfile} from '../../services/profile';
import {
  confirmResult,
  disputeResult,
  getGameOutcome,
  getMyEloChange,
  previewElo,
  type EloChange,
  type GameOutcome,
} from '../../services/results';
import {colors} from '../../theme';
import {
  MatchResultScreenView,
  type MatchResultState,
  type ResultPlayer,
  type StakesState,
} from '../search/MatchResultScreenView';
import {formatCountdown, kotcResultStage, type KotcResultStage} from './kotcView';
import {useCourtActivity} from './useCourtActivity';

/** How often to look again while a settled game still reads as pending. */
const OUTCOME_RETRY_MS = 3000;

/** The game this screen followed, kept after it leaves the session. */
interface Tracked {
  gameId: number;
  opponent: KotcPlayer;
  ranked: boolean;
}

/**
 * One King of the Court game's result, opened from the court page's main
 * button. It draws with the 1v1 result view (MatchResultScreenView, variant
 * 'kotc'); the stages come from the session (kotcResultStage):
 *   - report: either player picks who won (report_kotc_result)
 *   - waiting: the reporter waits for the other player, or the 5-minute
 *     auto-confirm
 *   - confirm: the other player confirms or disputes (results.ts, as a 1v1)
 *   - settled: the result left the session, so the game row says whether it
 *     was confirmed (with my Elo change) or disputed
 * Live: the court's kotc:<id> broadcast re-fetches the session
 * (useCourtActivity), so the reporter's screen moves on by itself.
 */
export function KotcResultScreen({navigation, route}: MapScreenProps<'KotcResult'>) {
  const {courtId, sessionId} = route.params;
  const isFocused = useIsFocused();
  const {sessions, error, now, reload} = useCourtActivity(courtId, isFocused);
  const session = sessions?.find((s) => s.id === sessionId) ?? null;

  const [me, setMe] = useState<ResultPlayer | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<Tracked | null>(null);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadedStakes, setLoadedStakes] = useState<{opponentId: string; stakes: StakesState} | null>(
    null,
  );
  const [busy, setBusy] = useState<'confirm' | 'dispute' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  const [eloChange, setEloChange] = useState<EloChange | 'failed' | null>(null);

  // Bumped by TRY AGAIN when the profile didn't load.
  const [meAttempt, setMeAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    getMyProfile().then(
      (profile) =>
        current &&
        setMe({
          userId: profile.userId,
          realName: profile.realName || profile.username || 'You',
          username: profile.username ?? '',
          elo: profile.elo,
        }),
      (e: unknown) => current && setMeError(getErrorMessage(e)),
    );
    return () => {
      current = false;
    };
  }, [meAttempt]);

  const myId = me?.userId ?? null;
  const stage: KotcResultStage | null =
    me && sessions ? kotcResultStage(session, myId, tracked?.gameId ?? null) : null;

  // Follow the reported game, so its outcome can be shown after it settles.
  const pendingGameId = stage?.kind === 'waiting' || stage?.kind === 'confirm' ? stage.pending.gameId : null;
  const pendingOpponent = stage?.kind === 'waiting' || stage?.kind === 'confirm' ? stage.opponent : null;
  const ranked = session?.ranked ?? tracked?.ranked ?? true;
  if (pendingGameId !== null && pendingOpponent && tracked?.gameId !== pendingGameId) {
    // Adjusting state while rendering (React's pattern for derived state).
    setTracked({gameId: pendingGameId, opponent: pendingOpponent, ranked});
  }

  // If the opponent reports while I'm still picking, say why the screen changed.
  const previousKind = useRef<KotcResultStage['kind'] | null>(null);
  useEffect(() => {
    if (previousKind.current === 'report' && stage?.kind === 'confirm') {
      setNotice('Your opponent already posted a result.');
    }
    previousKind.current = stage?.kind ?? null;
  }, [stage?.kind]);

  // Elo stakes for picking and confirming (ranked only).
  const opponentId = stage?.kind === 'report' || stage?.kind === 'confirm' ? stage.opponent.userId : null;
  useEffect(() => {
    if (opponentId === null || !ranked) {
      return;
    }
    let current = true;
    previewElo(opponentId).then(
      (s) => current && setLoadedStakes({opponentId, stakes: {kind: 'loaded', stakes: s}}),
      () => current && setLoadedStakes({opponentId, stakes: {kind: 'failed'}}),
    );
    return () => {
      current = false;
    };
  }, [opponentId, ranked]);
  const stakes: StakesState = !ranked
    ? {kind: 'none'}
    : loadedStakes && loadedStakes.opponentId === opponentId
      ? loadedStakes.stakes
      : {kind: 'loading'};

  // Once settled: was it confirmed or disputed, and what did it do to my Elo?
  const settledGameId = stage?.kind === 'settled' ? stage.gameId : null;
  useEffect(() => {
    if (settledGameId === null || outcome?.id === settledGameId) {
      return;
    }
    let current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = () => {
      getGameOutcome(settledGameId).then(
        (game) => {
          if (!current) return;
          if (game.status === 'pending') {
            timer = setTimeout(read, OUTCOME_RETRY_MS);
            return;
          }
          setOutcome(game);
          if (game.status === 'confirmed' && game.ranked) {
            getMyEloChange(game.id).then(
              (change) => current && setEloChange(change ?? 'failed'),
              () => current && setEloChange('failed'),
            );
          }
        },
        () => {
          if (current) timer = setTimeout(read, OUTCOME_RETRY_MS);
        },
      );
    };
    read();
    return () => {
      current = false;
      if (timer) clearTimeout(timer);
    };
  }, [settledGameId, outcome?.id]);

  async function submit() {
    if (winnerId === null || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await reportKotcResult(sessionId, winnerId);
    } catch (e) {
      if (isServiceError(e, 'kotc_result_already_reported')) {
        setNotice('Your opponent already posted a result.');
      } else {
        setSubmitError(getErrorMessage(e));
      }
    } finally {
      setSubmitting(false);
      reload();
    }
  }

  async function answer(kind: 'confirm' | 'dispute') {
    const gameId = tracked?.gameId ?? pendingGameId;
    if (gameId === null || busy) return;
    setBusy(kind);
    setActionError(null);
    try {
      await (kind === 'confirm' ? confirmResult(gameId) : disputeResult(gameId));
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setBusy(null);
      reload();
    }
  }

  function askToDispute() {
    Alert.alert(
      'Dispute this result?',
      "Disputes are final. The game won't count, no Elo changes, and you both go to the back of the line.",
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Dispute', style: 'destructive', onPress: () => void answer('dispute')},
      ],
    );
  }

  function retry() {
    if (!me) {
      setMeError(null);
      setMeAttempt((n) => n + 1);
    }
    reload();
  }

  const state = toState({
    me,
    meError,
    sessionsError: sessions === null ? error : null,
    stage,
    tracked,
    now,
    winnerId,
    submitting,
    submitError,
    stakes,
    busy,
    actionError,
    notice,
    outcome,
    eloChange,
  });

  return (
    <View style={styles.root}>
      {isFocused ? <StatusBar style="light" /> : null}
      <MatchResultScreenView
        state={state}
        variant="kotc"
        onBack={() => navigation.goBack()}
        onRetry={retry}
        onPickWinner={setWinnerId}
        onSubmit={() => void submit()}
        onConfirm={() => void answer('confirm')}
        onDispute={askToDispute}
        onViewProfile={() => navigation.goBack()}
      />
    </View>
  );
}

function toPlayer(p: KotcPlayer): ResultPlayer {
  return {userId: p.userId, realName: p.realName, username: p.username, elo: p.elo};
}

interface StateInput {
  me: ResultPlayer | null;
  meError: string | null;
  sessionsError: string | null;
  stage: KotcResultStage | null;
  tracked: Tracked | null;
  now: Date;
  winnerId: string | null;
  submitting: boolean;
  submitError: string | null;
  stakes: StakesState;
  busy: 'confirm' | 'dispute' | null;
  actionError: string | null;
  notice: string | null;
  outcome: GameOutcome | null;
  eloChange: EloChange | 'failed' | null;
}

/** What the view draws, from the session stage and the screen's own state. */
function toState(input: StateInput): MatchResultState {
  const {me, stage, tracked} = input;
  const failed = input.meError ?? input.sessionsError;
  if (failed) {
    return {kind: 'error', message: failed};
  }
  if (!me || !stage) {
    return {kind: 'loading'};
  }
  switch (stage.kind) {
    case 'none':
      return {kind: 'error', message: 'You’re not playing a game in this run right now.'};
    case 'report':
      return {
        kind: 'report',
        me,
        opponent: toPlayer(stage.opponent),
        stakes: input.stakes,
        winnerId: input.winnerId,
        submitting: input.submitting,
        submitError: input.submitError,
      };
    case 'waiting': {
      const left = Date.parse(stage.pending.confirmBy) - input.now.getTime();
      return {
        kind: 'waiting',
        me,
        opponent: toPlayer(stage.opponent),
        winnerId: stage.pending.winnerId,
        autoConfirmText:
          left > 0 ? `Auto-confirms in ${formatCountdown(left)}` : 'Auto-confirms within a few minutes',
      };
    }
    case 'confirm':
      return {
        kind: 'confirm',
        me,
        opponent: toPlayer(stage.opponent),
        winnerId: stage.pending.winnerId,
        stakes: input.stakes,
        busy: input.busy,
        actionError: input.actionError,
        notice: input.notice,
      };
    case 'settled': {
      const {outcome} = input;
      if (!tracked || !outcome || outcome.id !== stage.gameId) {
        return {kind: 'loading'};
      }
      const opponent = toPlayer(tracked.opponent);
      // Only the player who didn't report confirms or disputes.
      const answeredByMe = outcome.reportedBy !== me.userId;
      if (outcome.status === 'voided') {
        return {kind: 'disputed', opponent, iDisputed: answeredByMe};
      }
      return {
        kind: 'result',
        me,
        opponent,
        winnerId: outcome.winnerId ?? '',
        iConfirmed: answeredByMe,
        ranked: outcome.ranked,
        change: input.eloChange ?? 'loading',
      };
    }
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
