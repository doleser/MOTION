import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useCallback, useState} from 'react';

import type {SearchScreenProps} from '../../navigation/types';
import {blockPlayer} from '../../services/blocks';
import {getChallengeStatus, type ChallengeStatus} from '../../services/challenges';
import {getErrorMessage} from '../../services/errors';
import {getPlayerProfile, type PlayerProfile} from '../../services/players';
import {reportPlayer} from '../../services/reports';
import {
  PlayerProfileScreenView,
  type PlayerProfileState,
  type ProfileSheet,
  type ReportForm,
} from './PlayerProfileScreenView';

/** "Report Dev" before anything is typed. */
const EMPTY_REPORT: ReportForm = {reason: '', alsoBlock: false, sending: false, error: null};

/** The last successful load, or why it failed. */
type Loaded =
  | {ok: true; profile: PlayerProfile; status: ChallengeStatus}
  | {ok: false; message: string};

/**
 * Another player's profile, opened from search. Loads their profile and
 * whether they can be challenged, and opens the challenge sheet and the
 * ••• sheet (Report / Block).
 * PlayerProfileScreenView draws the screen.
 */
export function PlayerProfileScreen({navigation, route}: SearchScreenProps<'PlayerProfile'>) {
  const {userId, challengeSentAt} = route.params;
  const isFocused = useIsFocused();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // The sheet over the profile: the ••• options, then "Block Dev?" or "Report Dev".
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheet, setSheet] = useState<ProfileSheet>('menu');
  const [blocking, setBlocking] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [report, setReport] = useState<ReportForm>(EMPTY_REPORT);
  const [reportToast, setReportToast] = useState<string | null>(null);

  // Loads the profile and challenge status. Returns a cleanup that drops
  // the answer if it arrives after the screen has moved on.
  const load = useCallback(() => {
    let isCurrent = true;
    Promise.all([getPlayerProfile(userId), getChallengeStatus(userId)]).then(
      ([profile, status]) => {
        if (isCurrent) {
          setLoaded({ok: true, profile, status});
        }
      },
      (e: unknown) => {
        if (!isCurrent) return;
        // A failed reload keeps the profile that's already showing; if it's
        // stale, sending a challenge still gets checked on the server.
        setLoaded((current) => (current?.ok ? current : {ok: false, message: getErrorMessage(e)}));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [userId]);

  // Load every time the screen comes into view, including when the
  // challenge sheet closes, so the button switches to CHALLENGE PENDING
  // after sending. A reload keeps the old profile on screen until the new
  // one arrives.
  useFocusEffect(load);

  // The challenge sheet sets `challengeSentAt` when it closes after sending.
  // The message shows while it's set; clearing it hides the message.
  const hideSentToast = useCallback(
    () => navigation.setParams({challengeSentAt: undefined}),
    [navigation],
  );

  const hideReportToast = useCallback(() => setReportToast(null), []);

  // Every time ••• opens, start fresh: no old error or half-typed report.
  function openMenu() {
    setSheet('menu');
    setBlockError(null);
    setReport(EMPTY_REPORT);
    setSheetOpen(true);
  }

  // BLOCK in "Block Dev?". On success, back to Search, which says "Dev
  // blocked" and drops them from the results. Their profile can't be opened
  // anymore (player_profile refuses a blocked pair), so it can't stay here.
  async function confirmBlock() {
    if (!loaded?.ok) return;
    setBlockError(null);
    setBlocking(true);
    try {
      await blockPlayer(userId);
      setSheetOpen(false);
      navigation.popTo(
        'SearchHome',
        {blockedUserId: userId, blockedName: loaded.profile.realName},
        {merge: true},
      );
    } catch (e) {
      setBlockError(getErrorMessage(e));
      setBlocking(false);
    }
  }

  // SEND REPORT in "Report Dev". Reports first; with "Also block", then
  // blocks and goes back to Search like BLOCK does. Without it, stays here
  // and says "Report sent".
  async function sendReport() {
    if (!loaded?.ok) return;
    setReport((r) => ({...r, sending: true, error: null}));
    try {
      await reportPlayer(userId, report.reason);
    } catch (e) {
      // e.g. "You've already reported this player recently.", under the box.
      setReport((r) => ({...r, sending: false, error: getErrorMessage(e)}));
      return;
    }

    if (report.alsoBlock) {
      try {
        await blockPlayer(userId);
        setSheetOpen(false);
        navigation.popTo(
          'SearchHome',
          {blockedUserId: userId, blockedName: loaded.profile.realName, reported: true},
          {merge: true},
        );
        return;
      } catch {
        // The report went through, so don't ask again (it would be "already
        // reported"). They can block from ••• again.
        setSheetOpen(false);
        setReport(EMPTY_REPORT);
        setReportToast("Report sent. The block didn't go through; try again from •••.");
        return;
      }
    }

    setSheetOpen(false);
    setReport(EMPTY_REPORT);
    setReportToast('Report sent');
  }

  function retry() {
    setLoaded(null); // Back to the spinner.
    load();
  }

  const state: PlayerProfileState =
    loaded === null
      ? {kind: 'loading'}
      : loaded.ok
        ? {kind: 'loaded', profile: loaded.profile, status: loaded.status}
        : {kind: 'error', message: loaded.message};

  return (
    <>
      {/* White clock and battery on the dark screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <PlayerProfileScreenView
        state={state}
        onBack={() => navigation.goBack()}
        onRetry={retry}
        onChallenge={() => navigation.navigate('CreateChallenge', {opponentId: userId})}
        showSentToast={challengeSentAt !== undefined}
        onHideSentToast={hideSentToast}
        sheetOpen={sheetOpen}
        sheet={sheet}
        onOpenMenu={openMenu}
        onCloseSheet={() => setSheetOpen(false)}
        onReport={() => setSheet('report')}
        onBlock={() => setSheet('block')}
        onConfirmBlock={confirmBlock}
        blocking={blocking}
        blockError={blockError}
        report={report}
        onChangeReason={(reason) => setReport((r) => ({...r, reason}))}
        onChangeAlsoBlock={(alsoBlock) => setReport((r) => ({...r, alsoBlock}))}
        onSendReport={sendReport}
        reportToast={reportToast}
        onHideReportToast={hideReportToast}
      />
    </>
  );
}
