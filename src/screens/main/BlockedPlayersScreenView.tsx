import {ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {ErrorMessage} from '../../components/ErrorMessage';
import {MotionButton} from '../../components/MotionButton';
import {MotionSheet} from '../../components/MotionSheet';
import {ScreenHeader} from '../../components/ScreenHeader';
import {Toast} from '../../components/Toast';
import type {BlockedPlayer} from '../../services/blocks';
import {colors, opacity, sizes, spacing, typography} from '../../theme';

/** What the screen is showing. */
export type BlockedPlayersState =
  | {kind: 'loading'}
  | {kind: 'error'; message: string}
  | {kind: 'loaded'; players: BlockedPlayer[]};

interface BlockedPlayersScreenViewProps {
  state: BlockedPlayersState;
  onBack: () => void;
  onRetry: () => void;
  /** UNBLOCK on a row: asks "Unblock @dev?" first. */
  onUnblock: (player: BlockedPlayer) => void;
  /**
   * The player being asked about. It stays set while the sheet fades out,
   * so the sheet doesn't go blank; `confirmOpen` says whether it's showing.
   */
  confirming: BlockedPlayer | null;
  confirmOpen: boolean;
  onConfirmUnblock: () => void;
  onCancelUnblock: () => void;
  unblocking: boolean;
  unblockError: string | null;
  /** "@dev unblocked" right after unblocking, or null. */
  toast: string | null;
  onHideToast: () => void;
}

/**
 * The players you've blocked, newest first, each with UNBLOCK. Opened from •••
 * on your profile. Not in Figma.
 */
export function BlockedPlayersScreenView({
  state,
  onBack,
  onRetry,
  onUnblock,
  confirming,
  confirmOpen,
  onConfirmUnblock,
  onCancelUnblock,
  unblocking,
  unblockError,
  toast,
  onHideToast,
}: BlockedPlayersScreenViewProps) {
  return (
    <View style={styles.root}>
      {/* Bottom edge left out: the tab bar already sits above the home bar. */}
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScreenHeader title="BLOCKED PLAYERS" onBack={onBack} />
        <View style={[styles.divider, styles.headerDivider]} />
        <Body state={state} onRetry={onRetry} onUnblock={onUnblock} />
      </SafeAreaView>

      {confirming ? (
        <MotionSheet
          visible={confirmOpen}
          title={`UNBLOCK @${confirming.username.toUpperCase()}?`}
          body="You'll see each other in search and can challenge each other again. Challenges cancelled by the block don't come back."
          // Can't close it while the unblock is sending.
          onDismiss={unblocking ? undefined : onCancelUnblock}>
          <ErrorMessage message={unblockError} />
          <MotionButton label="UNBLOCK" onPress={onConfirmUnblock} loading={unblocking} />
          <MotionButton
            label="CANCEL"
            variant="secondary"
            onPress={onCancelUnblock}
            disabled={unblocking}
          />
        </MotionSheet>
      ) : null}
      <Toast message={toast ?? ''} visible={toast !== null} onHide={onHideToast} />
    </View>
  );
}

function Body({
  state,
  onRetry,
  onUnblock,
}: Pick<BlockedPlayersScreenViewProps, 'state' | 'onRetry' | 'onUnblock'>) {
  switch (state.kind) {
    case 'loading':
      return (
        <View style={styles.centered}>
          <ActivityIndicator accessibilityLabel="Loading blocked players" color={colors.yellow} />
        </View>
      );
    case 'error':
      return (
        <View style={styles.content}>
          <ErrorMessage message={state.message} />
          <MotionButton label="Try again" variant="secondary" onPress={onRetry} />
        </View>
      );
    case 'loaded':
      return (
        <FlatList
          style={styles.list}
          contentContainerStyle={styles.content}
          data={state.players}
          keyExtractor={(player) => player.userId}
          ListHeaderComponent={
            <Text style={styles.body}>Blocked players can&apos;t find or challenge you.</Text>
          }
          ListEmptyComponent={<Text style={styles.body}>You haven&apos;t blocked anyone.</Text>}
          ItemSeparatorComponent={Separator}
          renderItem={({item}) => <BlockedRow player={item} onUnblock={() => onUnblock(item)} />}
        />
      );
  }
}

/** One blocked player: @username, when, and UNBLOCK. */
function BlockedRow({player, onUnblock}: {player: BlockedPlayer; onUnblock: () => void}) {
  return (
    <View style={styles.row}>
      <View style={styles.identity}>
        <Text numberOfLines={1} style={styles.username}>
          @{player.username}
        </Text>
        <Text style={styles.meta}>Blocked {formatBlockedDate(player.blockedAt)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Unblock @${player.username}`}
        onPress={onUnblock}
        style={({pressed}) => [styles.unblock, pressed && styles.pressed]}>
        <Text style={styles.unblockText}>UNBLOCK</Text>
      </Pressable>
    </View>
  );
}

function Separator() {
  return <View style={styles.divider} />;
}

/** "Dec 1", in the phone's language. */
function formatBlockedDate(date: Date): string {
  return date.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  divider: {
    height: sizes.border,
    backgroundColor: colors.line,
  },
  // Under the header, with the same side margins as the content.
  headerDivider: {
    marginHorizontal: spacing.screen,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flex: 1,
  },
  // Same as the other profile screens: 12 below the header, 20 side margins,
  // capped and centered on iPad.
  content: {
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    alignSelf: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.screen,
    gap: spacing.md,
  },
  body: {
    ...typography.body,
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  identity: {
    flex: 1,
  },
  username: {
    ...typography.ui,
    color: colors.text,
  },
  meta: {
    ...typography.meta,
    color: colors.muted,
  },
  // A small outlined button (MotionButton is always full width), with a
  // 44-point tall tap area.
  unblock: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderWidth: sizes.border,
    borderColor: colors.controlBorder,
  },
  unblockText: {
    ...typography.label,
    color: colors.text,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
