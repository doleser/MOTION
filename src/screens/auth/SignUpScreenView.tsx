import type {ComponentRef, Ref} from 'react';
import {StyleSheet, Text, View, type TextInput} from 'react-native';

import {AuthLayout} from '../../components/AuthLayout';
import {MotionButton} from '../../components/MotionButton';
import {MotionCheckbox} from '../../components/MotionCheckbox';
import {MotionField} from '../../components/MotionField';
import {ScreenHeader} from '../../components/ScreenHeader';
import {SignUpProgress} from '../../components/SignUpProgress';
import {colors, spacing, typography} from '../../theme';
import {SIGN_UP_STEP_COUNT} from '../onboarding/signUpSteps';

interface SignUpScreenViewProps {
  realName: string;
  onChangeRealName: (text: string) => void;
  email: string;
  password: string;
  isAdult: boolean;
  onChangeEmail: (text: string) => void;
  onChangePassword: (text: string) => void;
  onChangeIsAdult: (checked: boolean) => void;
  /** Shown in red under the email box, which turns red too; null hides it. */
  emailError: string | null;
  /** Shown in red under the password box, which turns red too; null hides it. */
  passwordError: string | null;
  /** The email input, so Change email can focus it. */
  emailRef: Ref<ComponentRef<typeof TextInput>>;
  /** The email is being checked: the main button shows a spinner. */
  isChecking: boolean;
  /** Shown in red above the main button; null hides it. */
  error: string | null;
  /** False until every field is filled and the box is checked. */
  canContinue: boolean;
  onContinue: () => void;
  onLogIn: () => void;
  onBack: () => void;
}

/**
 * Sign up screen layout. Figma: "AUTH / Signup" (node 2114:79).
 *
 * Changes from Figma, all agreed by the team:
 * - The sign-up progress bar (step 1) under the header, to match the
 *   later sign-up steps.
 * - An "I'm 18 or older" checkbox instead of the "DATE OF BIRTH" field.
 * - A required "NAME" field above Email (saved as profiles.real_name).
 * - The main button says "SIGN UP". The account is still created at the end
 *   (StartingElo's Create account) until email verification is connected.
 *
 * UI only: it shows what it's given and reports taps. SignUpScreen.tsx holds
 * the state and does the checks.
 */
export function SignUpScreenView({
  realName,
  onChangeRealName,
  email,
  password,
  isAdult,
  onChangeEmail,
  onChangePassword,
  onChangeIsAdult,
  emailError,
  passwordError,
  emailRef,
  isChecking,
  error,
  canContinue,
  onContinue,
  onLogIn,
  onBack,
}: SignUpScreenViewProps) {
  return (
    <AuthLayout
      gap={spacing.md}
      header={
        <>
          <ScreenHeader title="MOTION / CREATE ACCOUNT" onBack={onBack} />
          <SignUpProgress step={1} total={SIGN_UP_STEP_COUNT} />
        </>
      }>
      <Text style={styles.step}>01 / CREATE ACCOUNT</Text>
      <Text style={styles.title}>{'GET IN\nTHE GAME.'}</Text>
      <Text style={styles.subtitle}>Create an account, then set up your player card.</Text>

      <View style={styles.fields}>
        <MotionField
          label="NAME"
          placeholder="Name"
          value={realName}
          onChangeText={onChangeRealName}
          autoCapitalize="words"
          autoComplete="name"
          // Same limit as the database (profiles.real_name).
          maxLength={50}
        />
        <MotionField
          label="EMAIL"
          placeholder="you@example.com"
          value={email}
          onChangeText={onChangeEmail}
          error={emailError}
          ref={emailRef}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
        <MotionField
          label="PASSWORD"
          placeholder="Enter password"
          value={password}
          onChangeText={onChangePassword}
          error={passwordError}
          autoComplete="new-password"
          secureTextEntry
        />
        <MotionCheckbox label="I'm 18 or older" checked={isAdult} onChange={onChangeIsAdult} />
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <MotionButton
        label="SIGN UP"
        onPress={onContinue}
        loading={isChecking}
        disabled={!canContinue}
      />
      <MotionButton label="ALREADY A MEMBER? LOG IN" variant="secondary" onPress={onLogIn} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  step: {
    ...typography.label,
    color: colors.yellow,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
  },
  /** Figma "Signup fields": items sit 4 apart. */
  fields: {
    gap: spacing.xs,
  },
  error: {
    ...typography.body,
    color: colors.error,
  },
});
