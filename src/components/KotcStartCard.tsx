import {StyleSheet, Text, View} from 'react-native';

import {colors, spacing, typography} from '../theme';

/**
 * The empty state when no run is going at the court. The button to start one
 * is the page's main action. Figma: "KOTC / No active run" (2540:2178).
 */
export function KotcStartCard() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>GOT NEXT?</Text>
      <Text style={styles.body}>
        Start a run here. Another checked-in player joins you; your matchup is created
        automatically.
      </Text>
      <Text style={styles.note}>Starting a run awards no win or Elo.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: 10,
    backgroundColor: colors.panel,
  },
  title: {
    ...typography.number,
    color: colors.text,
  },
  body: {
    ...typography.body,
    color: colors.muted,
  },
  note: {
    ...typography.meta,
    color: colors.muted,
  },
});
