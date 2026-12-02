import {useEffect} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {colors, opacity, sizes, spacing, typography} from '../theme';
import {MotionButton} from './MotionButton';
import {Toast} from './Toast';

/** How long the link works. Matches otp_expiry (3600 seconds) in supabase/config.toml. */
const LINK_EXPIRES_TEXT = 'The link expires in 1 hour.';

/**
 * Whether the user has tapped the link in the email:
 *   - 'waiting': not yet; the screen keeps checking on its own
 *   - 'retrying': the last check failed; the next one tries again
 *   - 'verified': they have, shown briefly before moving on
 */
export type EmailSentStatus = 'waiting' | 'retrying' | 'verified';

interface EmailSentSheetProps {
  visible: boolean;
  /** Where the link was sent. */
  email: string;
  status: EmailSentStatus;
  /** Seconds until Resend works again; 0 means it can be tapped. */
  resendSecondsLeft: number;
  /** The new email is being sent: Resend shows a spinner. */
  isResending: boolean;
  onResend: () => void;
  onChangeEmail: () => void;
  /** "Sent again". Drawn inside the pop-up, or the pop-up would cover it. */
  toastMessage: string;
  toastVisible: boolean;
  onHideToast: () => void;
  /** DEMO / EMAIL VERIFIED. Leave out to hide the button and its divider. */
  onDemoVerified?: () => void;
}

/**
 * "Verify your email" pop-up, used by Sign up and by Log in (for someone who
 * never verified). Figma: "OVERLAY / Verify email — signup" (node 2786:1911).
 *
 * Added to the frame: the waiting / retrying / verified line, the resend
 * countdown, and how long the link works. Tapping outside and Android back do
 * nothing; Change email is the way out.
 *
 * UI only: it shows what it's given and reports taps.
 */
export function EmailSentSheet({
  visible,
  email,
  status,
  resendSecondsLeft,
  isResending,
  onResend,
  onChangeEmail,
  toastMessage,
  toastVisible,
  onHideToast,
  onDemoVerified,
}: EmailSentSheetProps) {
  const isVerified = status === 'verified';
  const isCountingDown = resendSecondsLeft > 0;

  // Screen readers don't notice text that changes on its own, so say it aloud.
  useEffect(() => {
    if (visible && isVerified) {
      AccessibilityInfo.announceForAccessibility('Verified!');
    }
  }, [visible, isVerified]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Android back: required by Modal, but this pop-up stays open.
      onRequestClose={() => {}}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.sheet} accessibilityViewIsModal>
          {/* Scrolls when it doesn't fit: small phones, large text sizes. */}
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <View style={styles.message}>
              <Text style={styles.title} accessibilityRole="header">
                VERIFY YOUR EMAIL
              </Text>
              <Text style={styles.body}>We sent a verification link to</Text>
              <Text style={styles.email}>{email}</Text>
              <Text style={styles.body}>Open the link to continue setting up your profile.</Text>
              <Text style={styles.note}>Check your inbox and spam folder. {LINK_EXPIRES_TEXT}</Text>
            </View>

            <View>
              <View style={styles.statusRow}>
                {isVerified ? null : <ActivityIndicator size="small" color={colors.yellow} />}
                <Text style={[styles.status, isVerified && styles.verified]}>
                  {isVerified ? 'Verified!' : 'Waiting for you to verify...'}
                </Text>
              </View>
              {/* A space keeps the line's height so the buttons don't jump. */}
              <Text style={styles.note}>
                {status === 'retrying' ? "Couldn't check. Retrying..." : ' '}
              </Text>
            </View>

            <MotionButton
              label={isCountingDown ? `RESEND IN ${resendSecondsLeft}S` : 'RESEND EMAIL'}
              variant="secondary"
              onPress={onResend}
              loading={isResending}
              disabled={isCountingDown || isVerified}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{disabled: isVerified}}
              disabled={isVerified}
              onPress={onChangeEmail}
              style={({pressed}) => [
                styles.link,
                pressed && styles.pressed,
                isVerified && styles.disabled,
              ]}>
              <Text style={styles.linkText}>Change email</Text>
            </Pressable>

            {onDemoVerified ? (
              <>
                <View style={styles.divider} />
                <MotionButton
                  label="DEMO / EMAIL VERIFIED"
                  variant="secondary"
                  onPress={onDemoVerified}
                  disabled={isVerified}
                />
              </>
            ) : null}
          </ScrollView>
        </View>
      </SafeAreaView>
      <Toast message={toastMessage} visible={toastVisible} onHide={onHideToast} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Figma: a solid background, so the form isn't visible behind the box.
  screen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.screen,
    backgroundColor: colors.bg,
  },
  sheet: {
    width: '100%',
    maxWidth: sizes.maxContentWidth,
    maxHeight: '100%',
    alignSelf: 'center',
    backgroundColor: colors.panel,
    borderWidth: sizes.border,
    borderColor: colors.controlBorder,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.xl,
    gap: spacing.lg,
  },
  message: {
    gap: spacing.sm,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  body: {
    ...typography.body,
    color: colors.muted,
  },
  email: {
    ...typography.ui,
    color: colors.yellow,
  },
  note: {
    ...typography.meta,
    color: colors.muted,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  status: {
    ...typography.body,
    flexShrink: 1,
    color: colors.text,
  },
  verified: {
    ...typography.ui,
    color: colors.yellow,
  },
  link: {
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    ...typography.ui,
    color: colors.yellow,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
  divider: {
    height: sizes.border,
    backgroundColor: colors.controlBorder,
  },
});
