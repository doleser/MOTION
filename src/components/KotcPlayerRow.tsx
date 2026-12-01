import {Pressable, StyleSheet, Text, View} from 'react-native';

import {colors, opacity, sizes, spacing, typography} from '../theme';
import {getInitials} from './initials';

interface KotcPlayerRowProps {
  realName: string;
  /** e.g. "ON COURT NOW", "NEXT UP", "YOU · 2 PLAYERS AHEAD". */
  status: string;
  elo: number;
  /** Yellow outline: the signed-in player's own row. */
  highlighted?: boolean;
  /** Leave out for a row that can't be opened. */
  onPress?: () => void;
}

/**
 * A player in a King of the Court run: the challenger on court or someone in
 * line. Like PlayerRow, but 56 tall with a status line instead of the
 * @username. Figma: "KOTC / Current challenger", "KOTC / Queue 1",
 * "KOTC / Your queue row".
 */
export function KotcPlayerRow({
  realName,
  status,
  elo,
  highlighted = false,
  onPress,
}: KotcPlayerRowProps) {
  const label = `${realName}, ${status}, Elo ${elo}`;
  const content = (
    <>
      <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
        <Text style={styles.initials}>{getInitials(realName)}</Text>
      </View>
      <View style={styles.identity}>
        <Text numberOfLines={1} style={styles.name}>
          {realName}
        </Text>
        <Text numberOfLines={1} style={styles.status}>
          {status}
        </Text>
      </View>
      <Text style={styles.elo}>{elo}</Text>
    </>
  );

  const rowStyle = [styles.row, highlighted && styles.highlighted];
  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens their profile"
      onPress={onPress}
      style={({pressed}) => [rowStyle, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const AVATAR_SIZE = 44;
const ELO_WIDTH = 88;

const styles = StyleSheet.create({
  // Figma: 56 tall, 8 / 4 padding, 12 between the parts.
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.panel,
  },
  highlighted: {
    borderWidth: sizes.border,
    borderColor: colors.yellow,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  initials: {
    ...typography.ui,
    color: colors.text,
  },
  identity: {
    flex: 1,
  },
  name: {
    ...typography.ui,
    color: colors.text,
  },
  status: {
    ...typography.meta,
    color: colors.muted,
  },
  elo: {
    ...typography.number,
    width: ELO_WIDTH,
    color: colors.yellow,
  },
});
