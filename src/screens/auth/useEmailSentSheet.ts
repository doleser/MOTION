import {useCallback, useEffect, useEffectEvent, useState} from 'react';
import {AppState} from 'react-native';

import type {EmailSentStatus} from '../../components/EmailSentSheet';
import {EMAIL_VERIFICATION_ENABLED, isVerified, resendVerification} from '../../services/emailVerification';
import {useResendCountdown} from './useResendCountdown';

/** How often to check whether the user has tapped the link. */
const CHECK_MS = 3000;

/** How long "Verified!" shows before moving on. */
const VERIFIED_MS = 1500;

/**
 * The state behind EmailSentSheet, shared by Sign up and Log in: the automatic
 * check, resend and its countdown, and the "Verified!" pause. Spread
 * `sheetProps` onto EmailSentSheet and add onChangeEmail.
 *
 * TODO(Joonho): the calls come from emailVerification.ts, which is fake. Once
 * it's real, remove onDemoVerified here.
 */
export function useEmailSentSheet({onVerified}: {onVerified: () => void}) {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<EmailSentStatus>('waiting');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const resendSecondsLeft = useResendCountdown(sentAt);

  /** `justSent`: an email went out right now, so Resend starts counting down. */
  function open(forEmail: string, {justSent}: {justSent: boolean}) {
    setEmail(forEmail.trim());
    setStatus('waiting');
    setSentAt(justSent ? Date.now() : null);
    setToastVisible(false);
    setVisible(true);
  }

  function close() {
    setVisible(false);
  }

  // Check on a timer, and right away when the user comes back from their email.
  const isChecking = visible && status !== 'verified';
  useEffect(() => {
    if (!isChecking) return;
    let isCurrent = true;
    let inFlight = false;
    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const verified = await isVerified(email);
        if (isCurrent) setStatus(verified ? 'verified' : 'waiting');
      } catch {
        if (isCurrent) setStatus('retrying');
      } finally {
        inFlight = false;
      }
    };
    const timer = setInterval(() => void check(), CHECK_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      isCurrent = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [isChecking, email]);

  const finish = useEffectEvent(() => {
    setVisible(false);
    onVerified();
  });
  const isDone = visible && status === 'verified';
  useEffect(() => {
    if (!isDone) return;
    const timer = setTimeout(() => finish(), VERIFIED_MS);
    return () => clearTimeout(timer);
  }, [isDone]);

  async function resend() {
    if (isResending) return;
    setIsResending(true);
    setToastVisible(false);
    try {
      await resendVerification(email);
      setSentAt(Date.now());
      setToastMessage('Sent again');
    } catch {
      setToastMessage("Couldn't send the email. Try again.");
    } finally {
      setIsResending(false);
      setToastVisible(true);
    }
  }

  // Stable, so Toast's timer doesn't restart every time the countdown ticks.
  const hideToast = useCallback(() => setToastVisible(false), []);

  return {
    open,
    close,
    sheetProps: {
      visible,
      email,
      status,
      resendSecondsLeft,
      isResending,
      onResend: () => void resend(),
      toastMessage,
      toastVisible,
      onHideToast: hideToast,
      // Skips the real check. Development only.
      onDemoVerified: EMAIL_VERIFICATION_ENABLED ? () => setStatus('verified') : undefined,
    },
  };
}
