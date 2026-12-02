/** Response helpers shared by the Edge Functions. */

/**
 * Same names as ServiceErrorCode in src/services/errors.ts, plus the ones only a
 * server can produce, so the app can map a response straight onto its ServiceError.
 */
export type ApiErrorCode =
  | 'underage'
  | 'invalid_email'
  | 'weak_password'
  | 'email_taken'
  | 'invalid_username'
  | 'username_taken'
  | 'invalid_request'
  | 'rate_limited'
  | 'email_send_failed'
  | 'internal'
  | 'missing_real_name';

const STATUS: Record<ApiErrorCode, number> = {
  underage: 403,
  invalid_email: 422,
  weak_password: 422,
  email_taken: 409,
  invalid_username: 422,
  username_taken: 409,
  invalid_request: 400,
  rate_limited: 429,
  email_send_failed: 502,
  internal: 500,
  missing_real_name: 422,
};

// Expo Go on a phone ignores CORS; these are for Expo web and for curl-style testing.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/** { error: { code, message } } with the status that goes with the code. */
export function fail(code: ApiErrorCode, message: string): Response {
  return json({ error: { code, message } }, STATUS[code]);
}

/** Answers the browser preflight (OPTIONS) and rejects everything but POST. */
export function guardMethod(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return fail('invalid_request', 'Use POST.');
  return null;
}

/** The caller's IP as set by Supabase's gateway; 'unknown' shares one bucket. */
export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}

/** Parses the body as a JSON object, or null if it isn't one. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}