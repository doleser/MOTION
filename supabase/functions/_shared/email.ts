/**
 * Email checks shared by check-email and create-account.
 *
 * Pure except for the DNS lookup, which is passed in so tests can fake it.
 */

/** Same shape rule as getEmailError in src/services/auth.ts. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** RFC 5321 limits: 254 characters total, 64 before the @. */
const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_LENGTH = 64;

/** How long to wait on DNS before giving up (and letting the email through). */
const DNS_TIMEOUT_MS = 3000;

/**
 * Throwaway-inbox providers. Deliberately short: this is a speed bump, not a complete
 * list, and the verification email is the real check.
 */
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  '10minutemail.com',
  'tempmail.com',
  'temp-mail.org',
  'throwawaymail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'maildrop.cc',
  'dispostable.com',
]);

export type EmailReason = 'invalid_format' | 'disposable' | 'no_mail_server';

export type EmailVerdict =
  | { ok: true; email: string }
  | { ok: false; reason: EmailReason };

/** The shape of Deno.resolveDns for the record types used here. */
export type ResolveDns = (
  domain: string,
  type: 'MX' | 'A' | 'AAAA',
  options?: { signal?: AbortSignal },
) => Promise<unknown[]>;

/** Trimmed and lowercased, so "A@UW.edu " and "a@uw.edu" are one account. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Message to show for each rejection. */
export function emailReasonMessage(reason: EmailReason): string {
  switch (reason) {
    case 'invalid_format':
      return 'Enter a valid email address.';
    case 'disposable':
      return 'Disposable email addresses are not allowed. Use your real email.';
    case 'no_mail_server':
      return "That email's domain can't receive mail. Check for typos.";
  }
}

/**
 * Does this domain accept mail? true / false, or null when the lookup itself failed
 * (timeout, resolver down), which callers treat as "unknown", not "no".
 */
export async function hasMailServer(
  domain: string,
  resolve: ResolveDns = Deno.resolveDns as ResolveDns,
): Promise<boolean | null> {
  const signal = AbortSignal.timeout(DNS_TIMEOUT_MS);
  try {
    const mx = (await resolve(domain, 'MX', { signal })) as { exchange: string }[];
    if (mx.length > 0) {
      // RFC 7505 "null MX": the domain says it accepts no mail at all.
      return !mx.every((record) => record.exchange === '' || record.exchange === '.');
    }
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) return null;
  }

  // No MX records: RFC 5321 says mail then goes to the domain's own address.
  for (const type of ['A', 'AAAA'] as const) {
    try {
      if ((await resolve(domain, type, { signal })).length > 0) return true;
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) return null;
    }
  }
  return false;
}

/** Format, then disposable list, then DNS. Cheapest checks first. */
export async function assessEmail(
  raw: string,
  resolve?: ResolveDns,
): Promise<EmailVerdict> {
  const email = normalizeEmail(raw);
  const at = email.lastIndexOf('@');

  if (
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(email) ||
    at > MAX_LOCAL_LENGTH
  ) {
    return { ok: false, reason: 'invalid_format' };
  }

  const domain = email.slice(at + 1);
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, reason: 'disposable' };
  }

  // Only a definite "no" rejects; null (lookup failed) lets the email through.
  if ((await hasMailServer(domain, resolve)) === false) {
    return { ok: false, reason: 'no_mail_server' };
  }
  return { ok: true, email };
}