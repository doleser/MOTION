import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {ErrorMessage} from '../../components/ErrorMessage';
import {MotionButton} from '../../components/MotionButton';
import {MotionCheckbox} from '../../components/MotionCheckbox';
import {MotionField} from '../../components/MotionField';
import {MotionSheet} from '../../components/MotionSheet';
import {PlayerIdentity} from '../../components/PlayerIdentity';
import {ProfileElo} from '../../components/ProfileElo';
import {RecentForm} from '../../components/RecentForm';
import {ScreenHeader} from '../../components/ScreenHeader';
import {StatPanel} from '../../components/StatPanel';
import {Toast} from '../../components/Toast';
import type {ChallengeStatus} from '../../services/challenges';
import type {PlayerProfile} from '../../services/players';
import {MAX_REPORT_REASON_LENGTH} from '../../services/reports';
import {colors, opacity, sizes, spacing, typography} from '../../theme';
import {formatStreak, formatWinRate} from '../main/winRate';

/** What the screen is showing. */
export type PlayerProfileState =
  | {kind: 'loading'}
  | {kind: 'error'; message: string}
  | {kind: 'loaded'; profile: PlayerProfile; status: ChallengeStatus};

/**
 * What the one sheet over the profile shows: the ••• options, "Block Dev?",
 * or "Report Dev".
 * One sheet that changes its content, not two pop-ups: on iPhone, opening a
 * pop-up while another one is closing can fail.
 */
export type ProfileSheet = 'menu' | 'block' | 'report';

/** The greyed-out button's label when they can't be challenged. */
const BLOCKED_LABELS: Record<Exclude<ChallengeStatus, 'can_challenge'>, string> = {
  not_accepting: 'NOT ACCEPTING CHALLENGES',
  pending: 'CHALLENGE PENDING',
  declined_recently: 'YOU CAN CHALLENGE THEM AGAIN LATER',
};

interface PlayerProfileScreenViewProps {
  state: PlayerProfileState;
  onBack: () => void;
  onRetry: () => void;
  onChallenge: () => void;
  /** True right after a challenge was sent, to show "Challenge sent". */
  showSentToast: boolean;
  onHideSentToast: () => void;
  /** The sheet is showing. It keeps `sheet` while it fades out, so it doesn't go blank. */
  sheetOpen: boolean;
  sheet: ProfileSheet;
  onOpenMenu: () => void;
  onCloseSheet: () => void;
  /** REPORT PLAYER in the menu: opens "Report Dev". */
  onReport: () => void;
  /** BLOCK PLAYER in the menu: asks first. */
  onBlock: () => void;
  /** BLOCK in "Block Dev?". */
  onConfirmBlock: () => void;
  blocking: boolean;
  blockError: string | null;
  /** The "Report Dev" form. */
  report: ReportForm;
  onChangeReason: (text: string) => void;
  onChangeAlsoBlock: (checked: boolean) => void;
  onSendReport: () => void;
  /** "Report sent" after a report without a block, or null. */
  reportToast: string | null;
  onHideReportToast: () => void;
}

/** What's typed and picked in "Report Dev", and whether it's sending. */
export interface ReportForm {
  reason: string;
  alsoBlock: boolean;
  sending: boolean;
  error: string | null;
}

/**
 * Another player's profile, opened from search, with a Challenge button.
 * Figma: "PROFILE / Public player" (node 2514:2628). Left out: the rank
 * after the username (not sent by the backend yet) and the BACK TO SEARCH
 * button (the back arrow does the same).
 */
export function PlayerProfileScreenView({
  state,
  onBack,
  onRetry,
  onChallenge,
  showSentToast,
  onHideSentToast,
  sheetOpen,
  sheet,
  onOpenMenu,
  onCloseSheet,
  onReport,
  onBlock,
  onConfirmBlock,
  blocking,
  blockError,
  report,
  onChangeReason,
  onChangeAlsoBlock,
  onSendReport,
  reportToast,
  onHideReportToast,
}: PlayerProfileScreenViewProps) {
  // Nothing can close the sheet while something is sending.
  const busy = blocking || report.sending;
  const profile = state.kind === 'loaded' ? state.profile : null;
  return (
    <View style={styles.root}>
      {/* Bottom edge left out: the tab bar already sits above the home bar. */}
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScreenHeader
          title="PLAYER PROFILE"
          onBack={onBack}
          // Only once the profile has loaded: there's no one to report or block before.
          right={profile ? <MoreButton onPress={onOpenMenu} /> : null}
        />
        <View style={styles.divider} />
        <Body state={state} onRetry={onRetry} onChallenge={onChallenge} />
      </SafeAreaView>
      <Toast message="Challenge sent" visible={showSentToast} onHide={onHideSentToast} />
      <Toast
        message={reportToast ?? ''}
        visible={reportToast !== null}
        onHide={onHideReportToast}
      />
      {profile ? (
        <MotionSheet
          visible={sheetOpen}
          {...sheetText(sheet, profile.realName)}
          onDismiss={busy ? undefined : onCloseSheet}>
          {sheet === 'menu' ? (
            <>
              <MotionButton label="REPORT PLAYER" variant="secondary" onPress={onReport} />
              <MotionButton label="BLOCK PLAYER" variant="secondary" onPress={onBlock} />
              <MotionButton label="CANCEL" variant="secondary" onPress={onCloseSheet} />
            </>
          ) : sheet === 'block' ? (
            <>
              <ErrorMessage message={blockError} />
              <MotionButton label="BLOCK" onPress={onConfirmBlock} loading={blocking} />
              <MotionButton
                label="CANCEL"
                variant="secondary"
                onPress={onCloseSheet}
                disabled={blocking}
              />
            </>
          ) : (
            <>
              <MotionField
                label="WHAT HAPPENED?"
                value={report.reason}
                onChangeText={onChangeReason}
                // The error (red, with a red border) takes the counter's place.
                helper={`${report.reason.length}/${MAX_REPORT_REASON_LENGTH}`}
                error={report.error}
                maxLength={MAX_REPORT_REASON_LENGTH}
                multiline
                editable={!report.sending}
                style={styles.reason}
              />
              <MotionCheckbox
                label={`Also block ${firstName(profile.realName)}`}
                checked={report.alsoBlock}
                onChange={onChangeAlsoBlock}
              />
              <MotionButton
                label="SEND REPORT"
                onPress={onSendReport}
                // Only spaces doesn't count: the database trims them.
                disabled={report.reason.trim() === ''}
                loading={report.sending}
              />
              <MotionButton
                label="CANCEL"
                variant="secondary"
                onPress={onCloseSheet}
                disabled={report.sending}
              />
            </>
          )}
        </MotionSheet>
      ) : null}
    </View>
  );
}

/** The sheet's title and line: none for the menu. */
function sheetText(sheet: ProfileSheet, realName: string): {title?: string; body?: string} {
  const first = firstName(realName);
  switch (sheet) {
    case 'menu':
      return {};
    case 'block':
      return {
        title: `BLOCK ${first.toUpperCase()}?`,
        body: `You won't see each other in search, on courts, or in challenges. ${first} won't be told.`,
      };
    case 'report':
      return {
        title: `REPORT ${first.toUpperCase()}`,
        body: `Only the MOTION team sees this. ${first} won't be told.`,
      };
  }
}

/** "Dev Shah" → "Dev". */
function firstName(realName: string): string {
  return realName.trim().split(/\s+/)[0] ?? realName;
}

/** The ••• in the header: opens Report / Block. Three dots, no icon file. */
function MoreButton({onPress}: {onPress: () => void}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More options"
      onPress={onPress}
      style={({pressed}) => [styles.more, pressed && styles.pressed]}>
      <View style={styles.dot} />
      <View style={styles.dot} />
      <View style={styles.dot} />
    </Pressable>
  );
}

interface BodyProps {
  state: PlayerProfileState;
  onRetry: () => void;
  onChallenge: () => void;
}

function Body({state, onRetry, onChallenge}: BodyProps) {
  if (state.kind === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="Loading profile" color={colors.yellow} />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={styles.errorBox}>
        <ErrorMessage message={state.message} />
        <MotionButton label="Try again" variant="secondary" onPress={onRetry} />
      </View>
    );
  }

  const {profile, status} = state;
  return (
    <>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <PlayerIdentity realName={profile.realName} username={profile.username} />
        <ProfileElo elo={profile.elo} />
        <StatPanel
          stats={[
            {
              value: `${profile.record.wins}-${profile.record.losses}`,
              label: 'WIN / LOSS',
            },
            {value: formatWinRate(profile.record), label: 'WIN RATE'},
            {value: formatStreak(profile.record.streak), label: 'STREAK'},
          ]}
        />
        <RecentForm results={profile.record.recentResults} />
        <Text style={styles.privacy}>PUBLIC PROFILE · CURRENT LOCATION IS PRIVATE</Text>
      </ScrollView>

      {/* Pinned above the tab bar (Figma); the profile scrolls behind it. */}
      <View style={styles.footer}>
        {status === 'can_challenge' ? (
          <MotionButton label="CHALLENGE TO 1V1" onPress={onChallenge} />
        ) : (
          // Same spot, greyed out, with the reason as its label.
          <MotionButton
            label={BLOCKED_LABELS[status]}
            variant="secondary"
            disabled
            onPress={onChallenge}
          />
        )}
      </View>
    </>
  );
}

/** The ••• dots. Not in Figma. */
const DOT_SIZE = 4;
const DOT_GAP = 3;
/** The report box: about four lines. Not in Figma. */
const REASON_HEIGHT = 112;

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
    marginHorizontal: spacing.screen,
    backgroundColor: colors.line,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    padding: spacing.screen,
    gap: spacing.md,
  },
  scroll: {
    flex: 1,
  },
  // Same as the Profile tab: 12 below the header, 20 side margins, 24
  // between sections, capped and centered on iPad.
  content: {
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    alignSelf: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.screen,
    gap: spacing.xl,
  },
  privacy: {
    ...typography.meta,
    color: colors.muted,
  },
  // Room for a few lines; the text starts at the top, not the middle.
  reason: {
    minHeight: REASON_HEIGHT,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    textAlignVertical: 'top',
  },
  // A 44 x 44 tap area, like the back arrow.
  more: {
    width: sizes.touchTarget,
    height: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: DOT_GAP,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: colors.text,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  // Figma: 16 above the button, 24 below it (above the tab bar).
  footer: {
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
});
