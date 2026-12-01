import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {colors, opacity, spacing, typography} from '../theme';
import {getInitials} from './initials';

export interface WhoIsHereTile {
  userId: string;
  realName: string;
}

interface WhoIsHereStripProps {
  players: readonly WhoIsHereTile[];
  /** Called with the tapped player's id. Leave out to make tiles not tappable. */
  onPress?: (userId: string) => void;
}

/**
 * Everyone checked in at the court as a row of small tiles (initials and
 * first name) that scrolls sideways. Figma: "Court / Who is here" on
 * COURT / IMA — KOTC hub.
 */
export function WhoIsHereStrip({players, onPress}: WhoIsHereStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}>
      {players.map((player) => {
        const firstName = player.realName.trim().split(/\s+/)[0] ?? '';
        const tile = (
          <>
            <View style={styles.avatar}>
              <Text style={styles.initials}>{getInitials(player.realName)}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {firstName}
            </Text>
          </>
        );
        return onPress ? (
          <Pressable
            key={player.userId}
            accessibilityRole="button"
            accessibilityLabel={player.realName}
            accessibilityHint="Opens their profile"
            onPress={() => onPress(player.userId)}
            style={({pressed}) => [styles.tile, pressed && styles.pressed]}>
            {tile}
          </Pressable>
        ) : (
          <View
            key={player.userId}
            style={styles.tile}
            accessible
            accessibilityLabel={player.realName}>
            {tile}
          </View>
        );
      })}
    </ScrollView>
  );
}

/** Figma: 44 x 44 avatar in a 58 wide tile, 14 apart. */
const AVATAR_SIZE = 44;

const styles = StyleSheet.create({
  row: {
    gap: 14,
  },
  tile: {
    width: 58,
    gap: spacing.xs,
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
  name: {
    ...typography.meta,
    width: AVATAR_SIZE,
    textAlign: 'center',
    color: colors.muted,
  },
});
