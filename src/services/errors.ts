import type {AuthError, PostgrestError} from '@supabase/supabase-js';

/**
 * The one error type every service throws.
 *
 * Screens check `error.code` to decide what to do (e.g. go back to
 * ChooseHandle on 'username_taken') and show `error.message` to the user.
 */
export type ServiceErrorCode =
  | 'underage'
  | 'missing_real_name'
  | 'invalid_email'
  | 'weak_password'
  | 'email_taken'
  | 'invalid_credentials'
  | 'not_signed_in'
  | 'invalid_username'
  | 'username_taken'
  | 'too_far'
  | 'court_unavailable'
  | 'already_checked_in'
  | 'not_checked_in'
  | 'court_not_found'
  // Player profiles and challenges (players.ts, challenges.ts)
  | 'player_not_found'
  | 'invalid_match_length'
  | 'challenge_time_passed'
  | 'challenge_too_far_ahead'
  | 'not_accepting_challenges'
  | 'challenge_pending'
  | 'challenge_cooldown'
  | 'challenger_busy'
  | 'challenge_time_taken'
  | 'time_unavailable'
  // 5 disputes in a month: no new ranked challenges for 7 days (dispute_warnings)
  | 'ranked_restricted'
  | 'challenge_not_found'
  | 'challenge_expired'
  | 'challenge_already_answered'
  | 'match_ended'
  // Starting a 1v1 match (challenges.ts startMatch)
  | 'match_already_started'
  | 'check_in_not_open'
  | 'players_not_checked_in'
  | 'other_match_in_progress'
  // Reporting a 1v1 result (challenges.ts reportResult)
  | 'match_not_started'
  | 'result_too_late'
  | 'result_already_posted'
  | 'invalid_winner'
  // Result confirmation (results.ts)
  | 'self_opponent'
  | 'opponent_not_found'
  | 'game_not_found'
  | 'not_confirmer'
  | 'result_not_pending'
  // King of the Court (kotc.ts)
  | 'kotc_session_not_found'
  | 'kotc_ranked_paused'
  | 'kotc_not_in_session'
  | 'kotc_not_up_next'
  | 'kotc_not_playing'
  | 'kotc_winner_not_playing'
  | 'kotc_result_already_reported'
  // Blocking and reporting (blocks.ts, reports.ts)
  | 'invalid_report_reason'
  | 'already_reported';

export class ServiceError extends Error {
  readonly code: ServiceErrorCode;

  constructor(code: ServiceErrorCode, message: string) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}

/**
 * A message that's safe to show the user for any caught error.
 * Unexpected errors (bugs, crashes) get a generic message.
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ServiceError) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/** Lets screens write `if (isServiceError(e, 'username_taken'))`. */
export function isServiceError(
  error: unknown,
  code?: ServiceErrorCode,
): error is ServiceError {
  return (
    error instanceof ServiceError && (code === undefined || error.code === code)
  );
}
/**
 * Turns a Supabase auth error into a ServiceError the screens understand.
 * Anything unmapped (rate limits, outages) is returned as is, so
 * getErrorMessage shows the generic message.
 */
export function fromAuthError(error: AuthError): Error {
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return new ServiceError(
        'email_taken',
        'That email is already registered. Try logging in instead.',
      );
    case 'weak_password':
      return new ServiceError('weak_password', 'Choose a stronger password.');
    case 'email_address_invalid':
    case 'validation_failed':
      return new ServiceError('invalid_email', 'Enter a valid email address.');
    case 'invalid_credentials':
      return new ServiceError('invalid_credentials', 'Incorrect email or password.');
    default:
      return error;
  }
}

/**
 * Turns a complete_profile error into a ServiceError. Returns null when the
 * profile was already complete (55000); the caller decides what that means.
 * Errors that point at a bug on our side are returned as is (generic message).
 */
export function fromCompleteProfileError(
  error: PostgrestError,
  username: string,
): Error | null {
  switch (error.code) {
    case '23505':
      return new ServiceError(
        'username_taken',
        `Someone just took "${username}". Pick another username.`,
      );
    case '22023':
      // 'Username is required.' vs 'Unknown level: ...' (a bug).
      return /username/i.test(error.message)
        ? new ServiceError('invalid_username', 'Pick a username to continue.')
        : error;
    case '23514':
      // username_format vs the position / height / tags checks (bugs).
      return error.message.includes('username_format')
        ? new ServiceError('invalid_username', 'Use 3-16 letters, numbers, or underscores.')
        : error;
    case '55000':
      return null;
    default:
      return error;
  }
}

/**
 * Turns a search_players error into a ServiceError. Anything else is
 * returned as is, so getErrorMessage shows the generic message.
 */
export function fromPlayerSearchError(error: PostgrestError): Error {
  if (error.code === '42501' && error.message === 'Not signed in.') {
    return new ServiceError('not_signed_in', 'Not signed in.');
  }
  return error;
}

/**
 * Turns a check_in or check_out error into a ServiceError the court screen
 * can show. Anything else (including "Court and location are required.") is
 * returned as is, so getErrorMessage shows the generic message.
 */
export function fromCheckInError(error: PostgrestError): Error {
  if (error.code === '42501') {
    return new ServiceError('not_signed_in', 'Not signed in.');
  }
  if (error.code !== '22023') {
    return error;
  }
  switch (error.message) {
    case 'Too far from the court.':
      return new ServiceError('too_far', error.message);
    case 'Court is not available.':
      return new ServiceError('court_unavailable', error.message);
    case 'Already checked in.':
      return new ServiceError('already_checked_in', error.message);
    case 'Not checked in.':
      return new ServiceError('not_checked_in', error.message);
    default:
      return error;
  }
}

/**
 * Postgres errors from block_user, unblock_user, get_my_blocks, and report_user.
 * 42501 with the exact sign-in message is not signed in. Other 42501 errors
 * (permission denied) stay as the database returned them.
 *
 * The 22023 messages are listed at the top of the blocks and reports migrations.
 * "You cannot block yourself." and "You cannot report yourself." are not mapped:
 * the app never offers them, so they point at a bug on our side and show the
 * generic message, like anything else that isn't listed here.
 */
export function fromSafetyError(error: PostgrestError): Error {
  if (error.code === '42501' && error.message === 'Not signed in.') {
    return new ServiceError('not_signed_in', 'You need to be signed in.');
  }
  if (error.code !== '22023') {
    return error;
  }
  switch (error.message) {
    case 'Player not found.':
      return new ServiceError('player_not_found', "We couldn't find that player.");
    case 'Reason is required.':
      return new ServiceError('invalid_report_reason', 'Tell us what happened.');
    case 'Reason is too long.':
      return new ServiceError(
        'invalid_report_reason',
        'That reason is too long. Please shorten it.',
      );
    case 'Already reported.':
      return new ServiceError(
        'already_reported',
        "You've already reported this player recently.",
      );
    default:
      return error;
  }
}

/**
 * Postgres errors from preview_elo, confirm_result, and dispute_result.
 * 42501 with the exact sign-in message is not signed in. Other 42501
 * errors (permission denied) stay as the database returned them.
 */
export function fromResultError(error: PostgrestError): Error {
  if (error.code === '42501' && error.message === 'Not signed in.') {
    return new ServiceError('not_signed_in', 'Not signed in.');
  }
  if (error.code !== '22023') {
    return error;
  }
  switch (error.message) {
    case "You can't play yourself.":
      return new ServiceError('self_opponent', error.message);
    case 'Opponent not found.':
      return new ServiceError('opponent_not_found', error.message);
    case 'Game not found.':
      return new ServiceError('game_not_found', error.message);
    case 'The other player confirms this result.':
      return new ServiceError('not_confirmer', error.message);
    case 'Result is not waiting for confirmation.':
      return new ServiceError('result_not_pending', error.message);
    default:
      return error;
  }
}

/**
 * Postgres errors from the KOTC functions (docs/kotc-api.md, section 9).
 * The text shown is ours; the database message only picks the code.
 * Anything unmapped is a bug on our side and is returned as is.
 */
export function fromKotcError(error: Pick<PostgrestError, 'name' | 'code' | 'message'>): Error {
  if (error.code === '42501' && error.message === 'Not signed in.') {
    return new ServiceError('not_signed_in', 'Not signed in.');
  }
  if (error.code !== '22023') {
    return error;
  }
  switch (error.message) {
    case 'Not checked in.':
      return new ServiceError('not_checked_in', 'Check in at this court to join its runs.');
    case 'Court is not available.':
      return new ServiceError('court_unavailable', 'This court can’t host a run right now.');
    case 'Session not found.':
      return new ServiceError('kotc_session_not_found', 'That run has ended.');
    case 'Ranked play is paused.':
      return new ServiceError(
        'kotc_ranked_paused',
        'Ranked play is paused for you. You can still start or join a casual run.',
      );
    case 'Not in session.':
      return new ServiceError('kotc_not_in_session', 'You’re not in this run any more.');
    case 'Not up next.':
      return new ServiceError('kotc_not_up_next', 'Your spot isn’t open right now.');
    case 'Not playing.':
      return new ServiceError('kotc_not_playing', 'Only the players on court can report.');
    case 'Winner must be playing.':
      return new ServiceError('kotc_winner_not_playing', 'Pick one of the two players.');
    case 'Result already reported.':
      return new ServiceError(
        'kotc_result_already_reported',
        'A result is already waiting for confirmation.',
      );
    default:
      return error;
  }
}
