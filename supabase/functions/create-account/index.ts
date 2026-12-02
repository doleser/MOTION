/**
 * POST /functions/v1/create-account
 *
 * body: { email, password, confirmedAdult, realName, username, level,
 *         position?, heightCm?, tags?, homeCourtId? }
 *
 * Creates the account, saves the whole profile, and sends the verification email.
 * Either everything is saved or nothing is.
 *
 * 201 { profile, emailVerificationRequired: true }   (no session: the user must
 *     click the link in the email before they can sign in)
 * 4xx/5xx { error: { code, message } }, codes as in _shared/http.ts
 */
import { anonClient, serviceClient } from '../_shared/clients.ts';
import { assessEmail, emailReasonMessage } from '../_shared/email.ts';
import {
  clientIp,
  fail,
  guardMethod,
  json,
  readJsonObject,
} from '../_shared/http.ts';
import { assessRealName, MAX_REAL_NAME_LENGTH } from '../_shared/realName.ts';

// Mirror MIN_PASSWORD_LENGTH (src/services/auth.ts), supabase/config.toml, and the
// username_format check in migration 1. If one changes, change all of them.
const MIN_PASSWORD_LENGTH = 6;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;
const LEVELS = ['beginner', 'intermediate', 'advanced', 'skipped'];

/** Sign-ups per IP per hour. */
const SIGN_UPS_PER_HOUR = 10;

Deno.serve(async (req) => {
  const rejected = guardMethod(req);
  if (rejected) return rejected;

  const body = await readJsonObject(req);
  if (!body) return fail('invalid_request', 'Send a JSON object.');

  const { email: rawEmail, password, confirmedAdult, username, level } = body;
  const { realName: rawRealName, position, heightCm, tags, homeCourtId } = body;

  // ---- 1. Shape of the request (cheap, no I/O) ----
  if (
    typeof rawEmail !== 'string' ||
    typeof password !== 'string' ||
    typeof username !== 'string' ||
    typeof level !== 'string' ||
    !LEVELS.includes(level) ||
    (position != null && typeof position !== 'string') ||
    (heightCm != null && !Number.isInteger(heightCm)) ||
    (tags != null && (!Array.isArray(tags) || !tags.every((t) => typeof t === 'string'))) ||
    (homeCourtId != null && !Number.isInteger(homeCourtId))
  ) {
    return fail('invalid_request', 'Missing or malformed fields.');
  }

  // Strict `!== true`: a missing or truthy-looking value never counts as consent.
  if (confirmedAdult !== true) {
    return fail('underage', 'You must be 18 or older to use Motion.');
  }
  // The same order as createAccount in the app: adult, then name, then username. A body
  // with no realName (an older client) gets the same error as a blank box.
  const realName = assessRealName(rawRealName);
  if (!realName.ok) {
    return realName.reason === 'missing'
      ? fail('missing_real_name', 'Enter your name to continue.')
      : fail('invalid_request', `Your name must be ${MAX_REAL_NAME_LENGTH} characters or fewer.`);
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return fail('weak_password', `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (!USERNAME_PATTERN.test(username)) {
    return fail('invalid_username', 'Use 3-16 letters, numbers, or underscores.');
  }

  // ---- 2. Rate limit ----
  const db = serviceClient();
  const { data: allowed, error: limitError } = await db.rpc('take_rate_limit', {
    p_bucket: `create-account:${clientIp(req)}`,
    p_limit: SIGN_UPS_PER_HOUR,
    p_window: '1 hour',
  });
  if (limitError) return internal('take_rate_limit', limitError);
  if (!allowed) return fail('rate_limited', 'Too many sign-ups. Try again later.');

  // ---- 3. Is the email real, and unused? Checked again here: never trust that the
  //         client called check-email first. ----
  const verdict = await assessEmail(rawEmail);
  if (!verdict.ok) return fail('invalid_email', emailReasonMessage(verdict.reason));
  const email = verdict.email;

  const { data: emailTaken, error: emailError } = await db.rpc('email_exists', { p_email: email });
  if (emailError) return internal('email_exists', emailError);
  if (emailTaken) {
    return fail('email_taken', 'An account with this email already exists. Try logging in.');
  }

  // ---- 4. Is the username free? Checked BEFORE creating the user, so the common
  //         failure sends no email and creates nothing to undo. ----
  const { data: usernameFree, error: usernameError } = await db.rpc('is_username_available', {
    name: username,
  });
  if (usernameError) return internal('is_username_available', usernameError);
  if (!usernameFree) {
    return fail('username_taken', `Someone just took "${username}". Pick another username.`);
  }

  // ---- 5. Create the user. With enable_confirmations on, this sends the
  //         verification email. ----
  const { data: signUp, error: signUpError } = await anonClient().auth.signUp({
    email,
    password,
  });
  if (signUpError || !signUp.user) {
    return mapSignUpError(signUpError);
  }
  const userId = signUp.user.id;

  // ---- 6. Save the profile. If this fails, delete the user so nothing is left
  //         half-created (the profile row cascades with it). ----
  const { data: profile, error: profileError } = await db.rpc('complete_profile_for_user', {
    p_user_id: userId,
    p_username: username,
    p_level: level,
    p_position: position ?? null,
    p_height_cm: heightCm ?? null,
    p_tags: tags ?? null,
    p_home_court_id: homeCourtId ?? null,
    p_real_name: realName.name,
  });
  if (profileError || !profile) {
    const { error: rollbackError } = await db.auth.admin.deleteUser(userId);
    if (rollbackError) console.error('rollback deleteUser failed', userId, rollbackError);
    return mapProfileError(profileError);
  }

  return json(
    {
      // camelCase, matching the Profile type in src/services/profile.ts.
      profile: {
        userId: profile.user_id,
        realName: profile.real_name ?? undefined,
        username: profile.username,
        elo: profile.elo,
        openToChallenges: profile.open_to_challenges,
        position: profile.position ?? undefined,
        heightCm: profile.height_cm ?? undefined,
        tags: profile.tags ?? undefined,
        homeCourtId: profile.home_court_id ?? undefined,
      },
      emailVerificationRequired: true,
    },
    201,
  );
});

/** Logs the real error for us; the caller only gets a generic message. */
function internal(what: string, error: unknown): Response {
  console.error(`${what} failed`, error);
  return fail('internal', 'Something went wrong. Please try again.');
}

/** Turns a Supabase Auth sign-up error into one of our codes. */
function mapSignUpError(error: { code?: string; message?: string } | null): Response {
  switch (error?.code) {
    case 'email_exists':
    case 'user_already_exists':
      // Lost a race with someone registering the same email after step 3.
      return fail('email_taken', 'An account with this email already exists. Try logging in.');
    case 'weak_password':
      return fail('weak_password', error.message ?? 'Choose a stronger password.');
    case 'email_address_invalid':
      return fail('invalid_email', 'Enter a valid email address.');
    case 'over_email_send_rate_limit':
      return fail('rate_limited', 'Too many emails sent. Try again later.');
    default:
      // Includes "Error sending confirmation email" (SMTP down or misconfigured).
      console.error('signUp failed', error);
      return fail('email_send_failed', "We couldn't send the verification email. Try again.");
  }
}

/** Turns complete_profile_for_user's SQLSTATE into one of our codes. */
function mapProfileError(error: { code?: string; message?: string } | null): Response {
  const message = error?.message ?? '';
  switch (error?.code) {
    case '23505':
      return fail('username_taken', 'Someone just took that username. Pick another.');
    case '23514':
      // Several checks share this state; the message names the one that failed.
      if (message.includes('username_format')) {
        return fail('invalid_username', 'Use 3-16 letters, numbers, or underscores.');
      }
      if (message.includes('profiles_real_name_check')) {
        return fail(
          'invalid_request',
          `Your name must be ${MAX_REAL_NAME_LENGTH} characters or fewer.`,
        );
      }
      // A blank position, an empty tag list, a height under 1: bad input, not a username.
      return fail('invalid_request', 'Missing or malformed fields.');
    case '22023':
      return /real name/i.test(message)
        ? fail('missing_real_name', 'Enter your name to continue.')
        : fail('invalid_request', 'Missing or malformed fields.');
    default:
      return internal('complete_profile_for_user', error);
  }
}