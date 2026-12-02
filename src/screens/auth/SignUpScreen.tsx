import {useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useRef, useState, type ComponentRef} from 'react';
import type {TextInput} from 'react-native';

import {EmailSentSheet} from '../../components/EmailSentSheet';
import type {AuthScreenProps} from '../../navigation/types';
import {getEmailError, getPasswordError} from '../../services/auth';
import {useOnboardingDraft} from '../onboarding/OnboardingDraftContext';
import {
  checkEmail,
  EMAIL_MESSAGES,
  EMAIL_VERIFICATION_ENABLED,
  startVerification,
} from '../../services/emailVerification';
import {SignUpScreenView} from './SignUpScreenView';
import {useEmailSentSheet} from './useEmailSentSheet';

/** The pop-up has to finish closing before the keyboard can open. */
const FOCUS_DELAY_MS = 500;

/**
 * First sign-up step. Checks the email and password FORMAT only and saves
 * them to the draft. Whether the email is already registered is only found
 * out at the end (StartingElo's Create account), which sends the user back
 * here with the message. SignUpScreenView draws the screen.
 *
 * Why not check the email here: an early "is this email registered?" check
 * would let anyone find out who has an account.
 *
 * In development only (EMAIL_VERIFICATION_ENABLED), SIGN UP also runs the fake
 * email check and opens the "Verify your email" pop-up before moving on.
 * TODO(Joonho): replace the fakes in emailVerification.ts. The account will
 * then be created here, so update this comment (including "why not check").
 */
export function SignUpScreen({navigation, route}: AuthScreenProps<'SignUp'>) {
  const {draft, updateDraft} = useOnboardingDraft();
  // Pre-filled from the draft when the user comes back with the Back button.
  const [realName, setRealName] = useState(draft.realName ?? '');
  const [email, setEmail] = useState(draft.email ?? '');
  const [password, setPassword] = useState(draft.password ?? '');
  const [isAdult, setIsAdult] = useState(draft.confirmedAdult ?? false);
  const [error, setError] = useState<string | null>(
    route.params?.errorMessage ?? null,
  );
  // Shown under their boxes; errors sent back from StartingElo show above the button.
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Goes up with each check and each edit of the email, so an old answer is ignored.
  const checkId = useRef(0);
  const sheet = useEmailSentSheet({onVerified: () => navigation.navigate('ChooseHandle')});
  // Screens stay mounted under the ones opened on top of them, so only set
  // the status bar while this screen is the one showing.
  const isFocused = useIsFocused();

  // StartingElo sends the user back here if the email is already
  // registered. When new params arrive, show their message.
  // (React's recommended way to update state from changed props:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [lastParams, setLastParams] = useState(route.params);
  if (route.params !== lastParams) {
    setLastParams(route.params);
    setError(route.params?.errorMessage ?? null);
  }

  // A name of only spaces counts as empty.
  const canContinue =
    realName.trim().length > 0 && email.length > 0 && password.length > 0 && isAdult;

  function handleChangeEmailText(text: string) {
    setEmail(text);
    setEmailError(null);
    checkId.current += 1;
    setIsChecking(false);
  }

  function handleChangePasswordText(text: string) {
    setPassword(text);
    setPasswordError(null);
  }

  async function handleContinue() {
    // Instant checks; no server call.
    // Both boxes at once, so the user sees every problem in one tap.
    setError(null);
    const emailFormatError = getEmailError(email); // Input validation: checks for typos.
    const passwordFormatError = getPasswordError(password);
    setEmailError(emailFormatError);
    setPasswordError(passwordFormatError);
    if (emailFormatError || passwordFormatError) return;

    if (EMAIL_VERIFICATION_ENABLED) { // TODO(Joonho): real email validation check from the backend.
      checkId.current += 1;
      const id = checkId.current;
      setIsChecking(true);
      let message: string | null = null;
      try {
        const problem = await checkEmail(email);
        if (id !== checkId.current) return; // The email changed meanwhile.
        if (problem) {
          message = EMAIL_MESSAGES[problem];
        } else {
          await startVerification(email);
        }
      } catch {
        message = EMAIL_MESSAGES.check_failed;
      }
      if (id !== checkId.current) return;
      setIsChecking(false);
      if (message !== null) {
        setEmailError(message);
        return;
      }
    }

    updateDraft({
      realName: realName.trim(),
      email: email.trim(),
      password,
      confirmedAdult: true,
    });
    if (EMAIL_VERIFICATION_ENABLED) {
      sheet.open(email, {justSent: true}); // Moves on once verified.
    } else {
      navigation.navigate('ChooseHandle');
    }
  }

  // The pop-up's Change email: back to the email box.
  function handleChangeEmail() {
    sheet.close();
    setTimeout(() => emailRef.current?.focus(), FOCUS_DELAY_MS);
  }

  // Swaps this screen for Login instead of stacking it on top, so Back from
  // Login still returns to Welcome and the two screens never pile up.
  function goToLogin() {
    navigation.replace('Login');
  }

  return (
    <>
      {/* White clock and battery on the dark screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <SignUpScreenView
        realName={realName}
        onChangeRealName={setRealName}
        email={email}
        password={password}
        isAdult={isAdult}
        onChangeEmail={handleChangeEmailText}
        emailError={emailError}
        emailRef={emailRef}
        isChecking={isChecking}
        onChangePassword={handleChangePasswordText}
        passwordError={passwordError}
        onChangeIsAdult={setIsAdult}
        error={error}
        canContinue={canContinue}
        onContinue={() => void handleContinue()}
        onLogIn={goToLogin}
        // Welcome is always underneath.
        onBack={() => navigation.goBack()}
      />
      <EmailSentSheet {...sheet.sheetProps} onChangeEmail={handleChangeEmail} />
    </>
  );
}
