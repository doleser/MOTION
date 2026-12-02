import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useCallback, useState} from 'react';

import type {ProfileScreenProps} from '../../navigation/types';
import {listMyBlocks, unblockPlayer, type BlockedPlayer} from '../../services/blocks';
import {getErrorMessage} from '../../services/errors';
import {BlockedPlayersScreenView, type BlockedPlayersState} from './BlockedPlayersScreenView';

/** The last successful load, or why it failed. */
type Loaded = {ok: true; players: BlockedPlayer[]} | {ok: false; message: string};

/**
 * The players you've blocked. Loads them with listMyBlocks, and unblocks one
 * with unblockPlayer after asking.
 * BlockedPlayersScreenView draws the screen.
 */
export function BlockedPlayersScreen({navigation}: ProfileScreenProps<'BlockedPlayers'>) {
  const isFocused = useIsFocused();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // "Unblock @dev?": who it's about, and whether it's showing.
  const [confirming, setConfirming] = useState<BlockedPlayer | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [unblocking, setUnblocking] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const hideToast = useCallback(() => setToast(null), []);

  // Loads the list. Returns a cleanup that drops the answer if it arrives
  // after the screen has moved on.
  const load = useCallback(() => {
    let isCurrent = true;
    listMyBlocks().then(
      (players) => {
        if (isCurrent) setLoaded({ok: true, players});
      },
      (e: unknown) => {
        if (!isCurrent) return;
        // A failed reload keeps the list that's already showing.
        setLoaded((current) => (current?.ok ? current : {ok: false, message: getErrorMessage(e)}));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  // Every time the screen comes into view, so someone blocked a moment ago
  // (from Search) is on the list.
  useFocusEffect(load);

  function askUnblock(player: BlockedPlayer) {
    setConfirming(player);
    setUnblockError(null);
    setConfirmOpen(true);
  }

  // UNBLOCK in "Unblock @dev?". On success the row goes away and the toast
  // says so; no reload needed.
  async function confirmUnblock() {
    if (!confirming) return;
    const player = confirming;
    setUnblockError(null);
    setUnblocking(true);
    try {
      await unblockPlayer(player.userId);
      setLoaded((current) =>
        current?.ok
          ? {ok: true, players: current.players.filter((p) => p.userId !== player.userId)}
          : current,
      );
      setConfirmOpen(false);
      setToast(`@${player.username} unblocked`);
    } catch (e) {
      setUnblockError(getErrorMessage(e));
    } finally {
      setUnblocking(false);
    }
  }

  function retry() {
    setLoaded(null); // Back to the spinner.
    load();
  }

  const state: BlockedPlayersState =
    loaded === null
      ? {kind: 'loading'}
      : loaded.ok
        ? {kind: 'loaded', players: loaded.players}
        : {kind: 'error', message: loaded.message};

  return (
    <>
      {/* White clock and battery on the dark screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <BlockedPlayersScreenView
        state={state}
        onBack={() => navigation.goBack()}
        onRetry={retry}
        onUnblock={askUnblock}
        confirming={confirming}
        confirmOpen={confirmOpen}
        onConfirmUnblock={confirmUnblock}
        onCancelUnblock={() => setConfirmOpen(false)}
        unblocking={unblocking}
        unblockError={unblockError}
        toast={toast}
        onHideToast={hideToast}
      />
    </>
  );
}
