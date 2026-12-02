import {getResendSecondsLeft, RESEND_WAIT_SECONDS} from './resendCountdown';

const SENT_AT = 1_000_000;
const after = (seconds: number) => SENT_AT + seconds * 1000;

describe('getResendSecondsLeft', () => {
  it('can resend right away when nothing was just sent', () => {
    expect(getResendSecondsLeft(null, SENT_AT)).toBe(0);
  });

  it('starts at 60 seconds', () => {
    expect(getResendSecondsLeft(SENT_AT, SENT_AT)).toBe(RESEND_WAIT_SECONDS);
  });

  it('counts down, rounding up so it never shows 0 early', () => {
    expect(getResendSecondsLeft(SENT_AT, after(1))).toBe(59);
    expect(getResendSecondsLeft(SENT_AT, after(30.5))).toBe(30);
    expect(getResendSecondsLeft(SENT_AT, after(59.9))).toBe(1);
  });

  it('re-enables at 60 seconds and stays enabled', () => {
    expect(getResendSecondsLeft(SENT_AT, after(60))).toBe(0);
    expect(getResendSecondsLeft(SENT_AT, after(3600))).toBe(0);
  });

  it('never goes above 60 when the clock reads earlier than the send', () => {
    expect(getResendSecondsLeft(SENT_AT, after(-5))).toBe(RESEND_WAIT_SECONDS);
  });

  it('starts over after another send', () => {
    expect(getResendSecondsLeft(after(60), after(60))).toBe(RESEND_WAIT_SECONDS);
  });
});
