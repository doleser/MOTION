import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {MotionButton} from '../../components/MotionButton';
import {MotionSheet} from '../../components/MotionSheet';
import {SegmentedChoice} from '../../components/SegmentedChoice';
import {colors, spacing, typography} from '../../theme';

export type KotcSheet = 'rules' | 'start' | 'leave';

interface KotcSheetsProps {
  sheet: KotcSheet | null;
  onClose: () => void;
  /** A request (start or leave) is running: block a second tap. */
  busy: boolean;
  /** START sheet: the chosen mode, and the run the player would leave, if any. */
  ranked: boolean;
  onRankedChange: (ranked: boolean) => void;
  leavesSessionNumber: number | null;
  onStart: () => void;
  /** LEAVE sheet: true when the player holds the crown. */
  isKing: boolean;
  onLeave: () => void;
}

const MODES = [
  {id: 'ranked', label: 'RANKED'},
  {id: 'casual', label: 'CASUAL'},
] as const;

/** "HOW KOTC WORKS". The rules are the beta rules in docs/kotc-api.md. */
const RULES: readonly string[] = [
  'Join and you go to the back of the line.',
  'The King plays whoever is first in line. Winner stays as King; the loser goes to the back.',
  'When a spot opens for you, you have 2 minutes to tap I’M HERE. Miss once and you go to the back. Miss twice in a row and you’re out of the run (you can join again).',
  'Either player reports who won. The other confirms or disputes within 5 minutes, or the result confirms itself.',
  'A dispute voids the game: both players go to the back and the crown is up for grabs.',
  'Ranked runs move Elo after every confirmed game. Casual runs don’t.',
  'Checking out of the court takes you out of the run.',
];

/**
 * King of the Court overlays: the rules, starting a run (ranked or casual),
 * and leaving. One Modal stays mounted and only its content changes, like
 * CheckInSheets.
 */
export function KotcSheets(props: KotcSheetsProps) {
  const {sheet, onClose, busy} = props;
  // Keep drawing the last sheet while the Modal fades out.
  const [lastSheet, setLastSheet] = useState<KotcSheet>('rules');
  if (sheet && sheet !== lastSheet) {
    setLastSheet(sheet);
  }
  const shown = sheet ?? lastSheet;

  return (
    <MotionSheet
      visible={sheet !== null}
      onDismiss={busy ? undefined : onClose}
      title={titleFor(shown)}
      body={bodyFor(shown, props)}>
      {shown === 'rules' ? (
        <>
          <View style={styles.rules}>
            {RULES.map((rule, i) => (
              <View key={i} style={styles.rule}>
                <Text style={styles.ruleNumber}>{i + 1}</Text>
                <Text style={styles.ruleText}>{rule}</Text>
              </View>
            ))}
          </View>
          <MotionButton label="GOT IT" variant="secondary" onPress={onClose} />
        </>
      ) : shown === 'start' ? (
        <>
          <SegmentedChoice
            label="MODE"
            options={MODES}
            selectedId={props.ranked ? 'ranked' : 'casual'}
            // Tapping the picked mode again keeps it; one is always picked.
            onChange={(id) => {
              if (id) {
                props.onRankedChange(id === 'ranked');
              }
            }}
          />
          <Text style={styles.note}>
            {props.ranked
              ? 'Elo moves after every confirmed game, for the whole run.'
              : 'No Elo changes in this run.'}
          </Text>
          <MotionButton label="START RUN" onPress={props.onStart} loading={busy} />
          <MotionButton label="CANCEL" variant="secondary" onPress={onClose} disabled={busy} />
        </>
      ) : (
        <>
          <MotionButton label="LEAVE RUN" onPress={props.onLeave} loading={busy} />
          <MotionButton label="STAY IN RUN" variant="secondary" onPress={onClose} disabled={busy} />
        </>
      )}
    </MotionSheet>
  );
}

function titleFor(sheet: KotcSheet): string {
  switch (sheet) {
    case 'rules':
      return 'HOW KOTC\nWORKS';
    case 'start':
      return 'START A RUN';
    case 'leave':
      return 'LEAVE THE RUN?';
  }
}

function bodyFor(sheet: KotcSheet, props: KotcSheetsProps): string | undefined {
  switch (sheet) {
    case 'rules':
      return 'One court, one King. Winner stays on.';
    case 'start': {
      const base = 'You start as King. Pick the mode for the whole run.';
      return props.leavesSessionNumber !== null
        ? `${base} You’ll leave Session ${props.leavesSessionNumber}.`
        : base;
    }
    case 'leave':
      // Figma: OVERLAY / Leave KOTC (2420:2091).
      return props.isKing
        ? 'Your court check-in stays active. You give up the crown, and the next two players play for it. You can rejoin at the back later.'
        : 'Your court check-in stays active. You give up your place in this run; you can rejoin at the back later.';
  }
}

const styles = StyleSheet.create({
  rules: {
    gap: spacing.md,
  },
  rule: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  ruleNumber: {
    ...typography.label,
    width: spacing.lg,
    paddingTop: 2,
    color: colors.yellow,
  },
  ruleText: {
    ...typography.body,
    flex: 1,
    color: colors.text,
  },
  note: {
    ...typography.meta,
    color: colors.muted,
  },
});
