import {useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useState} from 'react';

import {EmailSentSheet} from '../../components/EmailSentSheet';
import type {AuthScreenProps} from '../../navigation/types';
import {signInWithPassword} from '../../services/auth';
import {getErrorMessage} from '../../services/errors';
import {EMAIL_VERIFICATION_ENABLED, isUnverifiedLogin} from '../../services/emailVerification';
import {LoginScreenView} from './LoginScreenView';
import {useEmailSentSheet} from './useEmailSentSheet';

/**
 * Log in, opened from Welcome. Holds the form state and signs in;
 * LoginScreenView draws the screen.
 */
export function LoginScreen({navigation}: AuthScreenProps<'Login'>) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // TODO(Joonho): once verified, log in for real. The fake just closes.
  const sheet = useEmailSentSheet({onVerified: () => {}});
  // Screens stay mounted under the ones opened on top of them, so only set
  // the status bar while this screen is the one showing.
  const isFocused = useIsFocused();

  const canSubmit = email.length > 0 && password.length > 0;

  async function handleLogin() {
    setError(null);
    // TODO(Joonho): open the pop-up from the real error in the catch below.
    if (EMAIL_VERIFICATION_ENABLED && isUnverifiedLogin(email)) {
      sheet.open(email, {justSent: false});
      return;
    }
    setIsSubmitting(true);
    try {
      await signInWithPassword({email, password});
      // Signing in makes the root switch to the main tabs on its own.
    } catch (e) {
      setError(getErrorMessage(e));
      setIsSubmitting(false);
    }
  }

  // The pop-up's Change email: sign up again with another address.
  function handleChangeEmail() {
    sheet.close();
    navigation.replace('SignUp');
  }

  return (
    <>
      {/* White clock and battery on the dark screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <LoginScreenView
        email={email}
        password={password}
        onChangeEmail={setEmail}
        onChangePassword={setPassword}
        error={error}
        canSubmit={canSubmit}
        isSubmitting={isSubmitting}
        onLogin={handleLogin}
        // Swaps this screen for Sign up, so Back from Sign up returns to
        // Welcome, not here.
        onSignUp={() => navigation.replace('SignUp')}
        // Welcome is always underneath.
        onBack={() => navigation.goBack()}
      />
      <EmailSentSheet {...sheet.sheetProps} onChangeEmail={handleChangeEmail} />
    </>
  );
}
