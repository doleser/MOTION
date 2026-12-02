/**
 * FAKE email verification, so the sign-up and log-in screens can be tried
 * before the backend is connected. Nothing here reaches Supabase.
 *
 * TODO(Joonho): replace the body of each function with the real check-email,
 * sign-up, and automatic verification calls (through services/), then delete
 * the test emails and set EMAIL_VERIFICATION_ENABLED to true.
 *
 * Test emails (any other address works normally):
 *   taken@test.com       already registered
 *   temp@test.com        disposable address
 *   nomail@test.com      domain can't receive mail
 *   limit@test.com       too many checks
 *   offline@test.com     couldn't check
 *   retry@test.com       pop-up: every other verification check fails
 *   unverified@test.com  Log in: signed up but never verified
 */

/**
 * Off in release builds while this is fake: real users would get stuck on the
 * pop-up, or skip verification with the demo button.
 */
export const EMAIL_VERIFICATION_ENABLED = __DEV__;

/** What can be wrong with an email. */
export type EmailProblem =
  | 'invalid_format'
  | 'disposable'
  | 'no_mail_server'
  | 'already_registered'
  | 'too_many_checks'
  | 'check_failed';

/**
 * Shown in red under the email box.
 * TODO(Joonho): check-email sends its own text for the first three; use that.
 */
export const EMAIL_MESSAGES: Record<EmailProblem, string> = {
  invalid_format: 'Enter a valid email address.',
  disposable: 'Use a permanent email address, not a temporary one.',
  no_mail_server: "This email's domain can't receive mail.",
  already_registered: 'An account with this email already exists. Log in instead.',
  too_many_checks: 'Too many checks. Try again later.',
  check_failed: "Couldn't check your email. Try again.",
};

/** How long the fake calls take, so loading states are visible. */
const FAKE_DELAY_MS = 1000;

const FAKE_PROBLEMS: Record<string, EmailProblem> = {
  'temp@test.com': 'disposable',
  'nomail@test.com': 'no_mail_server',
  'taken@test.com': 'already_registered',
  'limit@test.com': 'too_many_checks',
  'offline@test.com': 'check_failed',
};

/** What's wrong with the email, or null if it can be used. */
export async function checkEmail(email: string): Promise<EmailProblem | null> {
  // TODO(Joonho): call check-email; a network failure is 'check_failed'.
  await wait();
  return FAKE_PROBLEMS[normalize(email)] ?? null;
}

/**
 * Creates the (unverified) account, which sends the first email.
 * TODO(Joonho): call the real sign-up here; it also needs the name, password,
 * and 18+ answer from SignUpScreen.
 */
export async function startVerification(_email: string): Promise<void> {
  // The fake creates nothing: StartingElo still creates the account.
}

/** Sends the email again. Throws if it couldn't be sent. */
export async function resendVerification(_email: string): Promise<void> {
  // TODO(Joonho): call the real resend.
  await wait();
}

let retryChecks = 0;

/** Whether the user has tapped the link. Throws if it couldn't be checked. */
export async function isVerified(email: string): Promise<boolean> {
  // TODO(Joonho): the real automatic check.
  if (normalize(email) === 'retry@test.com') {
    retryChecks += 1;
    if (retryChecks % 2 === 1) {
      throw new Error('Fake failed check.');
    }
  }
  return false;
}

/** Whether this log-in is for an account that never verified. */
export function isUnverifiedLogin(email: string): boolean {
  // TODO(Joonho): use the real log-in error (email_not_confirmed) instead.
  return normalize(email) === 'unverified@test.com';
}

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

function wait(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS));
}
