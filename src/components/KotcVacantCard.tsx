import {StyleSheet, Text, View} from 'react-native';

import {colors, sizes, spacing, typography} from '../theme';

interface KotcVacantCardProps {
  /** The (up to) two players for the crown, by full name. */
  contenders: readonly string[];
}

/**
 * Shown while nobody holds the crown: the next two players play for it.
 * Figma: "KOTC / Vacant crown" (2540:2203).
 */
export function KotcVacantCard({contenders}: KotcVacantCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>CROWN UNCLAIMED</Text>
      <Text style={styles.body}>
        The next two players compete. A confirmed winner takes the crown.
      </Text>
      {contenders.length > 0 ? (
        <>
          <Text style={styles.label}>PLAYING FOR THE CROWN</Text>
          {contenders.map((name, i) => (
            <Text key={`${i}-${name}`} style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          ))}
        </>
      ) : (
        <Text style={styles.label}>WAITING FOR PLAYERS</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // Figma: 16 padding, 10 between lines, yellow outline.
    padding: spacing.lg,
    gap: 10,
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderColor: colors.yellow,
  },
  title: {
    ...typography.number,
    color: colors.yellow,
  },
  body: {
    ...typography.body,
    color: colors.muted,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  name: {
    ...typography.section,
    color: colors.text,
  },
});
