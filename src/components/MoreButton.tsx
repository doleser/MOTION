import {Pressable, StyleSheet, View} from 'react-native';

import {colors, opacity, sizes} from '../theme';

/** The dots. Not in Figma. */
const DOT_SIZE = 4;
const DOT_GAP = 3;

/**
 * The ••• "more options" button for a ScreenHeader's right side. Three dots in
 * a 44 x 44 tap area (like the back arrow), so it needs no icon file.
 */
export function MoreButton({onPress}: {onPress: () => void}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More options"
      onPress={onPress}
      style={({pressed}) => [styles.button, pressed && styles.pressed]}>
      <View style={styles.dot} />
      <View style={styles.dot} />
      <View style={styles.dot} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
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
});
