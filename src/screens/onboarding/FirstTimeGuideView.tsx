import {StyleSheet, Text, View} from 'react-native';

import {AuthLayout} from '../../components/AuthLayout';
import {MotionButton} from '../../components/MotionButton';
import {colors, sizes, spacing, typography} from '../../theme';
import {GUIDE_STEPS, GUIDE_TEXT, type GuideStep} from './firstTimeGuide';

/** Figma: the step numbers sit in a 32 wide column. */
const NUMBER_WIDTH = 32;

interface FirstTimeGuideViewProps {
  onGotIt: () => void;
  /** The profile is loading after Got it: the button spins. */
  isFinishing: boolean;
  /** Shown in red above the button; null hides it. */
  error: string | null;
}

/**
 * The last onboarding screen: four steps for a first-time player, then Got
 * it opens the Map. Figma: "GUIDE / First-time player — quick start" (node
 * 2806:1961). The steps scroll and the button stays pinned at the bottom, so
 * nothing is cut off on small phones or at large text sizes. Left out: the
 * mockup status bar.
 *
 * UI only: it shows what it's given and reports the tap. The text is in
 * firstTimeGuide.ts.
 */
export function FirstTimeGuideView({onGotIt, isFinishing, error}: FirstTimeGuideViewProps) {
  return (
    <AuthLayout
      footer={
        <>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <MotionButton label={GUIDE_TEXT.button} onPress={onGotIt} loading={isFinishing} />
        </>
      }>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>{GUIDE_TEXT.eyebrow}</Text>
        <Text style={styles.title} accessibilityRole="header">
          {GUIDE_TEXT.title}
        </Text>
        <Text style={styles.body}>{GUIDE_TEXT.intro}</Text>
      </View>
      <View>
        {GUIDE_STEPS.map((step) => (
          <Step key={step.number} step={step} />
        ))}
      </View>
    </AuthLayout>
  );
}

/** One numbered step with a line under it. Figma: "MVP / Guide step". */
function Step({step}: {step: GuideStep}) {
  return (
    // Read as one item: "01, Find a court, Tap a Map pin...".
    <View style={styles.step} accessible>
      <Text style={styles.number}>{step.number}</Text>
      <View style={styles.stepText}>
        <Text style={styles.stepTitle}>{step.title}</Text>
        <Text style={styles.body}>{step.body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: spacing.sm,
  },
  eyebrow: {
    ...typography.label,
    color: colors.yellow,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  body: {
    ...typography.body,
    color: colors.muted,
  },
  step: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: sizes.border,
    borderBottomColor: colors.controlBorder,
  },
  number: {
    ...typography.section,
    width: NUMBER_WIDTH,
    color: colors.yellow,
  },
  stepText: {
    flex: 1,
    gap: spacing.xs,
  },
  stepTitle: {
    ...typography.ui,
    color: colors.text,
  },
  error: {
    ...typography.body,
    color: colors.error,
  },
});
