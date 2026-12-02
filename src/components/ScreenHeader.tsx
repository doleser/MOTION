import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {colors, opacity, sizes, spacing, typography} from '../theme';

// Reed's back arrow, downloaded from Figma ("Icon / back").
import BackIcon from '../../assets/icons/back.svg';

interface ScreenHeaderProps {
  /** Leave out for a bar with only buttons (e.g. the Search and Profile tabs). */
  title?: string;
  /**
   * Called when the back arrow is tapped. The screen decides what "back"
   * means. Leave it out to hide the arrow (e.g. while an account is being
   * created); the title stays in the same place.
   */
  onBack?: () => void;
  /** Optional item at the right end, e.g. the challenges inbox icon. */
  right?: ReactNode;
  /**
   * With no back arrow, keep its empty space so the title doesn't move
   * (default). Pass false on a tab's first screen, where Figma puts the
   * title at the left edge (e.g. SEARCH / Players).
   */
  reserveBackSpace?: boolean;
}

/** Top bar with a back arrow and a title. Figma: "MVP / Header". */
export function ScreenHeader({
  title,
  onBack,
  right,
  reserveBackSpace = true,
}: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={onBack}
          style={({pressed}) => [styles.back, pressed && styles.pressed]}>
          {/* The SVG file sets its own 24 x 24 size. */}
          <BackIcon />
        </Pressable>
      ) : reserveBackSpace ? (
        // Empty space the size of the arrow, so the title doesn't move.
        <View style={styles.back} />
      ) : null}
      {title ? (
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      ) : (
        // Empty space where the title would be, so `right` stays at the right edge.
        <View style={styles.spacer} />
      )}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: sizes.header,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.screen,
    backgroundColor: colors.bg,
  },
  back: {
    width: sizes.touchTarget,
    height: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  title: {
    ...typography.ui,
    color: colors.text,
    flex: 1,
  },
  spacer: {
    flex: 1,
  },
});
