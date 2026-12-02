/** How long to wait between two verification emails. */
export const RESEND_WAIT_SECONDS = 60;

/**
 * Seconds until Resend works again; 0 means now. Worked out from when the last
 * email was sent, not by counting ticks: timers pause while the user is in
 * their email app. `sentAt` null means nothing was just sent.
 */
export function getResendSecondsLeft(sentAt: number | null, now: number): number {
  if (sentAt === null) return 0;
  const left = Math.ceil(RESEND_WAIT_SECONDS - (now - sentAt) / 1000);
  // `now` can be a little older than `sentAt` right after sending.
  return Math.min(RESEND_WAIT_SECONDS, Math.max(0, left));
}
