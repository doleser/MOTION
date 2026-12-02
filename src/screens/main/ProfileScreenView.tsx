import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {MoreButton} from '../../components/MoreButton';
import {MotionButton} from '../../components/MotionButton';
import {MotionSheet} from '../../components/MotionSheet';
import {PlayerIdentity} from '../../components/PlayerIdentity';
import {ProfileElo} from '../../components/ProfileElo';
import {type GameResult, RecentForm} from '../../components/RecentForm';
import {ScreenHeader} from '../../components/ScreenHeader';
import {type Stat, StatPanel} from '../../components/StatPanel';
import {colors, opacity, sizes, spacing, typography} from '../../theme';

interface ProfileScreenViewProps {
  /** Undefined for accounts made before a real name was required. */
  realName?: string;
  username: string;
  elo: number;
  stats: Stat[];
  /** Most recent games, oldest first. */
  recentResults: GameResult[];
  error: string | null;
  isSigningOut: boolean;
  /** The door icon in the header. Asks first. */
  onSignOut: () => void;
  /** The ••• sheet (Blocked players) is open. */
  menuOpen: boolean;
  onOpenMenu: () => void;
  onCloseMenu: () => void;
  onOpenBlockedPlayers: () => void;
}

/**
 * Profile tab layout: the signed-in player's own profile, with Sign out
 * (the door) and ••• (Blocked players) in the header.
 * Figma: "PROFILE / You" (node 6:136).
 */
export function ProfileScreenView({
  realName,
  username,
  elo,
  stats,
  recentResults,
  error,
  isSigningOut,
  onSignOut,
  menuOpen,
  onOpenMenu,
  onCloseMenu,
  onOpenBlockedPlayers,
}: ProfileScreenViewProps) {
  return (
    // Bottom edge left out: the tab bar already sits above the home bar.
    <SafeAreaView style={styles.screen} edges={['top']}>
      {/* A tab, so there's nothing to go back to: no back arrow, and the
          title starts at the left edge (same as Player Search). */}
      <ScreenHeader
        title="YOUR PROFILE"
        reserveBackSpace={false}
        right={
          <View style={styles.headerButtons}>
            <MoreButton onPress={onOpenMenu} />
            <SignOutButton onPress={onSignOut} isSigningOut={isSigningOut} />
          </View>
        }
      />
      <View style={styles.divider} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <PlayerIdentity realName={realName} username={username} />

        <ProfileElo elo={elo} />

        <StatPanel stats={stats} />

        <RecentForm results={recentResults} />

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
      </ScrollView>

      <MotionSheet visible={menuOpen} onDismiss={onCloseMenu}>
        <MotionButton label="BLOCKED PLAYERS" variant="secondary" onPress={onOpenBlockedPlayers} />
        <MotionButton label="CANCEL" variant="secondary" onPress={onCloseMenu} />
      </MotionSheet>
    </SafeAreaView>
  );
}

interface SignOutButtonProps {
  onPress: () => void;
  isSigningOut: boolean;
}

/** "SIGN OUT" in the header. Faded while signing out, so it can't be tapped twice. */
function SignOutButton({onPress, isSigningOut}: SignOutButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      accessibilityState={{busy: isSigningOut, disabled: isSigningOut}}
      disabled={isSigningOut}
      onPress={onPress}
      style={({pressed}) => [
        styles.signOut,
        (pressed || isSigningOut) && styles.pressed,
      ]}>
      <Text style={styles.signOutText}>SIGN OUT</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  divider: {
    height: sizes.border,
    marginHorizontal: spacing.screen,
    backgroundColor: colors.raised,
  },
  scroll: {
    flex: 1,
  },
  content: {
    // Full width on phones; capped and centered on iPad (same as AuthLayout).
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    alignSelf: 'center',
    // Figma: 12 below the header, 20 side margins, 24 between sections.
    paddingTop: spacing.md,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.screen,
    gap: spacing.xl,
  },
  // The ••• and SIGN OUT, side by side. The gap keeps their tap areas apart,
  // so a tap meant for one doesn't land on the other.
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  // As tall as the back arrow's tap area.
  signOut: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
  },
  signOutText: {
    ...typography.label,
    color: colors.text,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  error: {
    ...typography.body,
    color: colors.error,
  },
});
