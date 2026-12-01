import {ActivityIndicator, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {CourtCompactHeader} from '../../components/CourtCompactHeader';
import {ErrorMessage} from '../../components/ErrorMessage';
import {KotcKingCard} from '../../components/KotcKingCard';
import {KotcPlayerRow} from '../../components/KotcPlayerRow';
import {KotcStartCard} from '../../components/KotcStartCard';
import {KotcVacantCard} from '../../components/KotcVacantCard';
import {MotionButton} from '../../components/MotionButton';
import {PlayerRow} from '../../components/PlayerRow';
import {ScreenHeader} from '../../components/ScreenHeader';
import {SegmentedChoice} from '../../components/SegmentedChoice';
import {WhoIsHereStrip} from '../../components/WhoIsHereStrip';
import type {CourtPlayer} from '../../services/checkIns';
import type {KotcSession} from '../../services/kotc';
import {colors, spacing, typography} from '../../theme';
import {
  crownContenders,
  pendingResultLine,
  queueRowStatus,
  sessionLine,
  showRotationNotice,
  type MainAction,
} from './kotcView';

/** The court, as the top of this page shows it. */
export interface CheckedInCourtInfo {
  name: string;
  /** "UW / MONTLAKE · INDOOR". */
  eyebrow: string;
  photoUrl: string | null;
  /** "13 players here · UW access required". */
  detailLine: string;
}

interface CheckedInCourtScreenViewProps {
  /** null while loading. */
  court: CheckedInCourtInfo | null;
  /**
   * Players the signed-in one can see here (King of the Court players and a
   * confirmed 1v1 opponent; everyone else is only the count), not including
   * themself. null while loading.
   */
  players: readonly CourtPlayer[] | null;
  /** Every running session at the court; null while loading. */
  sessions: readonly KotcSession[] | null;
  /** The session on screen (picked, or the player's own). */
  shown: KotcSession | null;
  myId: string | null;
  now: Date;
  /** Set when the sessions couldn't be loaded. */
  error: string | null;
  action: MainAction;
  /** The main action's request is running. */
  actionBusy: boolean;
  /** False for players who can't be opened (yourself). */
  canOpenPlayer: (userId: string) => boolean;
  onBack: () => void;
  onRetry: () => void;
  onSelectSession: (sessionId: number) => void;
  onMainAction: () => void;
  /** Start a second run while one is already going. */
  onStartAnother: () => void;
  /** Set while the main button is taken by the game result: leave from here instead. */
  onLeaveRun?: () => void;
  onHowItWorks: () => void;
  onOpenPlayer: (userId: string) => void;
  onCheckOut: () => void;
  /** Development only: opens Prototype Controls. */
  onPrototypeControls?: () => void;
}

/**
 * The court after a verified check-in. Two layouts:
 *   - no run here: Figma COURT / Ravenna — KOTC hub ("GOT NEXT?" and full
 *     player rows)
 *   - a run is going: Figma COURT / IMA — KOTC hub (the King, who's on
 *     court, the line, and a compact WHO'S HERE strip)
 * The main action stays pinned above the tab bar.
 */
export function CheckedInCourtScreenView(props: CheckedInCourtScreenViewProps) {
  const {court, sessions, shown, error, action} = props;
  const loading = court === null || (sessions === null && error === null);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="COURT DETAILS" onBack={props.onBack} />
      <View style={styles.divider} />

      {loading ? (
        <View style={styles.message}>
          <ActivityIndicator color={colors.yellow} />
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <CourtCompactHeader
              eyebrow={court.eyebrow}
              name={court.name}
              photoUrl={court.photoUrl}
              checkedInLine={`✓ CHECKED IN · ${court.name.toUpperCase()}`}
              detailLine={court.detailLine}
            />

            <View style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                KING OF THE COURT
              </Text>
              {sessions === null ? (
                <View style={styles.errorBox}>
                  <ErrorMessage message={error ?? ''} />
                  <MotionButton label="TRY AGAIN" variant="secondary" onPress={props.onRetry} />
                </View>
              ) : (
                <KotcSection {...props} sessions={sessions} courtName={court.name} />
              )}
            </View>

            <MotionButton
              label="HOW KOTC WORKS"
              variant="secondary"
              onPress={props.onHowItWorks}
            />

            <WhoIsHere {...props} compact={shown !== null} />

            <MotionButton label="CHECK OUT" variant="secondary" onPress={props.onCheckOut} />
            {props.onPrototypeControls ? (
              <MotionButton
                label="PROTOTYPE CONTROLS"
                variant="secondary"
                onPress={props.onPrototypeControls}
              />
            ) : null}
          </ScrollView>

          {sessions !== null ? (
            <View style={styles.footer}>
              <MotionButton
                label={action.label}
                onPress={props.onMainAction}
                loading={props.actionBusy}
              />
              <Text style={styles.hint}>{action.hint}</Text>
            </View>
          ) : null}
        </>
      )}
    </SafeAreaView>
  );
}

type SectionProps = CheckedInCourtScreenViewProps & {
  sessions: readonly KotcSession[];
  courtName: string;
};

/** Everything under "KING OF THE COURT". */
function KotcSection(props: SectionProps) {
  const {sessions, shown, myId, now, courtName, canOpenPlayer, onOpenPlayer} = props;
  const open = (userId: string) => (canOpenPlayer(userId) ? () => onOpenPlayer(userId) : undefined);

  if (!shown) {
    return (
      <>
        <Text style={styles.kicker}>NO RUN AT THIS COURT</Text>
        <KotcStartCard />
      </>
    );
  }

  const pending = pendingResultLine(shown, now);

  return (
    <>
      <Text style={styles.kicker}>
        {sessions.length > 1
          ? `${sessions.length} RUNS AT ${courtName.toUpperCase()}`
          : `RUNNING AT ${courtName.toUpperCase()}`}
      </Text>

      {sessions.length > 1 ? (
        <SegmentedChoice
          label="RUNS"
          options={sessions.map((s) => ({id: String(s.id), label: `SESSION ${s.number}`}))}
          selectedId={String(shown.id)}
          onChange={(id) => {
            if (id) {
              props.onSelectSession(Number(id));
            }
          }}
        />
      ) : null}
      <Text style={styles.sessionLine}>{sessionLine(shown)}</Text>

      {showRotationNotice(shown, now) ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Both players returned to the back. No Elo or record changes.
          </Text>
        </View>
      ) : null}

      {shown.king ? (
        <KotcKingCard
          realName={shown.king.realName}
          elo={shown.king.elo}
          streak={shown.king.streak}
          onPress={open(shown.king.userId)}
        />
      ) : (
        <KotcVacantCard contenders={crownContenders(shown)} />
      )}

      {/* With a vacant crown the players on court are named in the card above. */}
      {shown.king
        ? shown.onCourt.map((p) => (
            <KotcPlayerRow
              key={p.userId}
              realName={p.realName}
              status={p.userId === myId ? 'YOU · ON COURT NOW' : 'ON COURT NOW'}
              elo={p.elo}
              highlighted={p.userId === myId}
              onPress={open(p.userId)}
            />
          ))
        : null}

      {pending ? <Text style={styles.pending}>{pending}</Text> : null}

      <View style={styles.queueHeader}>
        <Text style={styles.queueTitle}>UP NEXT</Text>
        <Text style={styles.queueCount}>{shown.queue.length} WAITING</Text>
      </View>
      {shown.queue.length === 0 ? (
        <Text style={styles.empty}>
          {shown.king ? `Nobody in line. Join to play the King.` : 'Nobody in line yet.'}
        </Text>
      ) : (
        shown.queue.map((p, i) => (
          <KotcPlayerRow
            key={p.userId}
            realName={p.realName}
            status={queueRowStatus(shown, i, myId, now)}
            elo={p.elo}
            highlighted={p.userId === myId}
            onPress={open(p.userId)}
          />
        ))
      )}

      {props.onLeaveRun ? (
        <MotionButton label="LEAVE RUN" variant="secondary" onPress={props.onLeaveRun} />
      ) : null}
      {/* Several runs can share a court (multi-hoop gyms). */}
      <MotionButton label="START ANOTHER RUN" variant="secondary" onPress={props.onStartAnother} />
    </>
  );
}

/** WHO'S HERE: tiles under a running session, full rows when there's none. */
function WhoIsHere(props: CheckedInCourtScreenViewProps & {compact: boolean}) {
  const {compact, canOpenPlayer, onOpenPlayer} = props;
  if (props.players === null) {
    return null;
  }
  const players = props.players.map((p) => ({...p, realName: p.realName || p.username}));
  return (
    <View style={compact ? styles.whoCompact : styles.whoFull}>
      <Text style={styles.queueTitle}>WHO’S HERE</Text>
      {players.length === 0 ? (
        <Text style={styles.empty}>Players show up here once they join a run.</Text>
      ) : compact ? (
        <WhoIsHereStrip
          players={players}
          onPress={(userId) => {
            if (canOpenPlayer(userId)) {
              onOpenPlayer(userId);
            }
          }}
        />
      ) : (
        players.map((p) => (
          <PlayerRow
            key={p.userId}
            realName={p.realName}
            username={p.username}
            elo={p.elo}
            onPress={canOpenPlayer(p.userId) ? () => onOpenPlayer(p.userId) : undefined}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  divider: {
    height: 1,
    marginHorizontal: spacing.screen,
    backgroundColor: colors.line,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    // Figma: 12 below the divider, 10 between blocks.
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.screen,
    gap: 10,
  },
  section: {
    gap: 10,
  },
  heading: {
    ...typography.section,
    color: colors.text,
  },
  kicker: {
    ...typography.label,
    color: colors.yellow,
  },
  sessionLine: {
    ...typography.meta,
    color: colors.muted,
  },
  errorBox: {
    gap: spacing.md,
  },
  notice: {
    // Figma: "KOTC / Rotation notice".
    padding: spacing.md,
    backgroundColor: colors.raised,
  },
  noticeText: {
    ...typography.body,
    color: colors.text,
  },
  pending: {
    ...typography.label,
    color: colors.yellow,
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  queueTitle: {
    ...typography.label,
    color: colors.text,
  },
  queueCount: {
    ...typography.meta,
    color: colors.muted,
  },
  empty: {
    ...typography.body,
    color: colors.muted,
  },
  whoCompact: {
    gap: spacing.xs,
  },
  whoFull: {
    gap: spacing.sm,
  },
  footer: {
    // Figma: 16 above the button, 4 to the hint, then the tab bar.
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
    backgroundColor: colors.bg,
  },
  hint: {
    ...typography.meta,
    textAlign: 'center',
    color: colors.muted,
  },
});
