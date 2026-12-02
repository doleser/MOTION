import {useEffect, useState} from 'react';

import {getResendSecondsLeft} from './resendCountdown';

/** getResendSecondsLeft, updated every second while it's counting down. */
export function useResendCountdown(sentAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = getResendSecondsLeft(sentAt, now);
  const isCounting = secondsLeft > 0;

  useEffect(() => {
    if (!isCounting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isCounting]);

  return secondsLeft;
}
