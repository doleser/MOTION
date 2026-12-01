import {Pressable, StyleSheet, Text, View} from 'react-native';

import {colors, fonts, opacity, sizes} from '../theme';
import {getInitials} from './initials';

// Both downloaded from Figma: "Icon / crown" and "Court markings / vectors".
import CourtMarkings from '../../assets/icons/court-markings.svg';
import CrownIcon from '../../assets/icons/crown.svg';

interface KotcKingCardProps {
  realName: string;
  elo: number;
  /** Wins in a row as King. */
  streak: number;
  /** Leave out when the King can't be opened (yourself). */
  onPress?: () => void;
}

/**
 * The reigning King: crowned avatar, name, Elo, and the win streak in big
 * numbers over faint court lines. Figma: "KOTC / Reigning king" (2540:2183).
 *
 * Figma draws this card as a fixed 350 x 159 graphic, so the pieces keep the
 * design's positions; only the width follows the screen.
 */
export function KotcKingCard({realName, elo, streak, onPress}: KotcKingCardProps) {
  const [firstName, ...rest] = realName.trim().split(/\s+/);
  const label = `Reigning king ${realName}, ${streak} straight, Elo ${elo}`;

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityHint={onPress ? 'Opens their profile' : undefined}
      accessible
      disabled={!onPress}
      onPress={onPress}
      style={({pressed}) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.markings}>
        <CourtMarkings />
      </View>

      <Text style={styles.kicker}>REIGNING KING</Text>
      <View style={styles.name}>
        <Text style={styles.nameLine} numberOfLines={1} adjustsFontSizeToFit>
          {(firstName ?? '').toUpperCase()}
        </Text>
        {rest.length > 0 ? (
          <Text style={styles.nameLine} numberOfLines={1} adjustsFontSizeToFit>
            {rest.join(' ').toUpperCase()}
          </Text>
        ) : null}
      </View>
      <Text style={styles.elo}>{elo} ELO</Text>

      <Text style={styles.streak} numberOfLines={1} adjustsFontSizeToFit>
        {String(streak).padStart(2, '0')}
      </Text>
      <Text style={styles.straight}>STRAIGHT</Text>

      <View style={styles.avatar}>
        <Text style={styles.initials}>{getInitials(realName)}</Text>
        {/* Cuts the avatar's border behind the crown. */}
        <View style={styles.crownBackground} />
        <View style={styles.crown}>
          <CrownIcon />
        </View>
      </View>
      <Text style={styles.winnerStays}>WINNER STAYS</Text>
    </Pressable>
  );
}

/** Figma: 159 tall. */
const CARD_HEIGHT = 159;
/** Figma: 64 x 64 avatar. */
const AVATAR_SIZE = 64;

// Positions are from Figma, measured from the card's outer edge, minus the
// 1px border React Native puts them inside.
const styles = StyleSheet.create({
  card: {
    height: CARD_HEIGHT,
    overflow: 'hidden',
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderColor: colors.yellow,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  markings: {
    position: 'absolute',
    top: 14,
    // Figma: x 214 of 350, 155 wide, so it runs 19 past the right edge.
    right: -20,
  },
  kicker: {
    // Figma: Inter Bold 10/14, typed directly.
    position: 'absolute',
    left: 96,
    top: 16,
    fontFamily: fonts.interBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.yellow,
  },
  name: {
    position: 'absolute',
    left: 95,
    top: 38,
    width: 150,
  },
  nameLine: {
    // Figma: Anton 28/33, typed directly.
    fontFamily: fonts.anton,
    fontSize: 28,
    lineHeight: 33,
    color: colors.text,
  },
  elo: {
    // Figma: Inter Bold 11/15, typed directly.
    position: 'absolute',
    left: 96,
    top: 116,
    fontFamily: fonts.interBold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
  },
  streak: {
    // Figma: Anton 67/82, typed directly.
    position: 'absolute',
    left: 256,
    top: 26,
    width: 80,
    fontFamily: fonts.anton,
    fontSize: 67,
    lineHeight: 82,
    color: colors.yellow,
  },
  straight: {
    position: 'absolute',
    left: 257,
    top: 110,
    fontFamily: fonts.interBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.yellow,
  },
  avatar: {
    position: 'absolute',
    left: 14,
    top: 48,
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
    borderWidth: sizes.border,
    borderColor: colors.yellow,
  },
  initials: {
    // Figma: Inter Bold 21.12/22, typed directly.
    fontFamily: fonts.interBold,
    fontSize: 21,
    lineHeight: 22,
    color: colors.text,
  },
  crownBackground: {
    position: 'absolute',
    left: 40,
    top: -16,
    width: 30,
    height: 28,
    backgroundColor: colors.bg,
  },
  crown: {
    position: 'absolute',
    left: 41,
    top: -18,
  },
  winnerStays: {
    // Figma: Inter Bold 9/12, typed directly.
    position: 'absolute',
    left: 14,
    top: 130,
    fontFamily: fonts.interBold,
    fontSize: 9,
    lineHeight: 12,
    color: colors.muted,
  },
});
