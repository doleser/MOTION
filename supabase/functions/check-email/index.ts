/**
 * POST /functions/v1/check-email   body: { "email": "player@uw.edu" }
 *
 * 200 { valid: true,  available: true }
 * 200 { valid: true,  available: false }                  already registered
 * 200 { valid: false, available: null, reason, message }  malformed / disposable / undeliverable
 * 400 invalid_request, 429 rate_limited, 500 internal
 *
 * "valid" means the address looks real and its domain can receive mail. It can't prove
 * the mailbox exists; only the verification email sent by create-account does that.
 */
import { serviceClient } from '../_shared/clients.ts';
import { assessEmail, emailReasonMessage } from '../_shared/email.ts';
import { clientIp, fail, guardMethod, json, readJsonObject } from '../_shared/http.ts';

/** Checks per IP per hour. Enough for typing-and-fixing, too few for harvesting. */
const CHECKS_PER_HOUR = 20;

Deno.serve(async (req) => {
  const rejected = guardMethod(req);
  if (rejected) return rejected;

  const body = await readJsonObject(req);
  if (typeof body?.email !== 'string') {
    return fail('invalid_request', 'Send { "email": "..." }.');
  }

  const db = serviceClient();

  // Limit first, so a flood costs one cheap query instead of a DNS lookup each.
  const { data: allowed, error: limitError } = await db.rpc('take_rate_limit', {
    p_bucket: `check-email:${clientIp(req)}`,
    p_limit: CHECKS_PER_HOUR,
    p_window: '1 hour',
  });
  if (limitError) {
    console.error('take_rate_limit failed', limitError);
    return fail('internal', 'Something went wrong. Please try again.');
  }
  if (!allowed) return fail('rate_limited', 'Too many checks. Try again later.');

  const verdict = await assessEmail(body.email);
  if (!verdict.ok) {
    // Not worth a database lookup: the email can't be used anyway.
    return json({
      valid: false,
      available: null,
      reason: verdict.reason,
      message: emailReasonMessage(verdict.reason),
    });
  }

  const { data: exists, error } = await db.rpc('email_exists', { p_email: verdict.email });
  if (error) {
    console.error('email_exists failed', error);
    return fail('internal', 'Something went wrong. Please try again.');
  }

  return json({ valid: true, available: !exists });
});