import {Image, StyleSheet, Text, View} from 'react-native';

import {colors, spacing, typography} from '../theme';

interface CourtCompactHeaderProps {
  /** Small line on top, e.g. "UW / MONTLAKE · INDOOR". */
  eyebrow: string;
  name: string;
  /** Court photo; a plain panel when null. */
  photoUrl: string | null;
  /** "✓ CHECKED IN · …" line under the photo. */
  checkedInLine: string;
  /** e.g. "13 players here · UW access required". */
  detailLine: string;
}

/**
 * The court's name on a short photo strip, then the verified check-in
 * status. Figma: "Court / Compact header" + "Court / Verified status".
 */
export function CourtCompactHeader({
  eyebrow,
  name,
  photoUrl,
  checkedInLine,
  detailLine,
}: CourtCompactHeaderProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.photo}>
        {photoUrl ? (
          <>
            <Image source={{uri: photoUrl}} style={StyleSheet.absoluteFill} />
            <View style={styles.scrim} />
          </>
        ) : null}
        <Text style={styles.eyebrow} numberOfLines={1}>
          {eyebrow}
        </Text>
        <Text
          style={styles.name}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityRole="header">
          {name.toUpperCase()}
        </Text>
      </View>
      <View style={styles.status}>
        <Text style={styles.checkedIn} numberOfLines={1}>
          {checkedInLine}
        </Text>
        <Text style={styles.detail}>{detailLine}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    // Figma: 10 between the photo and the status, like the rest of the page.
    gap: 10,
  },
  photo: {
    // Figma: 72 tall; text 16 from the left, 7 from the top.
    height: 72,
    paddingHorizontal: spacing.lg,
    paddingTop: 7,
    overflow: 'hidden',
    backgroundColor: colors.panel,
  },
  scrim: {
    // Figma: "Photo scrim", #0D0D0D at 44%.
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(13, 13, 13, 0.44)',
  },
  eyebrow: {
    ...typography.meta,
    color: colors.text,
  },
  name: {
    ...typography.number,
    marginTop: spacing.xs,
    color: colors.text,
  },
  status: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
    backgroundColor: colors.panel,
  },
  checkedIn: {
    ...typography.label,
    color: colors.yellow,
  },
  detail: {
    ...typography.meta,
    color: colors.muted,
  },
});
