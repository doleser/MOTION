import { assertEquals } from '@std/assert';
import { assessEmail, hasMailServer, normalizeEmail, type ResolveDns } from './email.ts';

/** A fake DNS: domains map to records; anything else is "not found". */
function fakeDns(records: Record<string, Partial<Record<'MX' | 'A' | 'AAAA', unknown[]>>>): ResolveDns {
  return (domain, type) => {
    const found = records[domain]?.[type];
    return found ? Promise.resolve(found) : Promise.reject(new Deno.errors.NotFound());
  };
}

const withMx = fakeDns({ 'uw.edu': { MX: [{ exchange: 'mx.uw.edu' }] } });

Deno.test('normalizeEmail trims and lowercases', () => {
  assertEquals(normalizeEmail('  Hooper@UW.edu '), 'hooper@uw.edu');
});

Deno.test('accepts a normal email whose domain has an MX record', async () => {
  assertEquals(await assessEmail('Player@uw.edu', withMx), { ok: true, email: 'player@uw.edu' });
});

Deno.test('rejects malformed emails', async () => {
  for (const bad of ['player', 'a@b', '@uw.edu', 'a b@uw.edu', `${'a'.repeat(65)}@uw.edu`]) {
    assertEquals(await assessEmail(bad, withMx), { ok: false, reason: 'invalid_format' }, bad);
  }
});

Deno.test('rejects disposable domains without a DNS lookup', async () => {
  const neverCalled: ResolveDns = () => Promise.reject(new Error('should not be called'));
  assertEquals(await assessEmail('x@mailinator.com', neverCalled), {
    ok: false,
    reason: 'disposable',
  });
});

Deno.test('rejects a domain with no mail records', async () => {
  assertEquals(await assessEmail('x@no-such-domain.test', fakeDns({})), {
    ok: false,
    reason: 'no_mail_server',
  });
});

Deno.test('falls back to A records when there is no MX', async () => {
  assertEquals(await hasMailServer('a.test', fakeDns({ 'a.test': { A: ['203.0.113.1'] } })), true);
});

Deno.test('a null MX (RFC 7505) means the domain accepts no mail', async () => {
  assertEquals(await hasMailServer('n.test', fakeDns({ 'n.test': { MX: [{ exchange: '.' }] } })), false);
});

Deno.test('a failed lookup is unknown, and the email is let through', async () => {
  const broken: ResolveDns = () => Promise.reject(new Error('resolver down'));
  assertEquals(await hasMailServer('uw.edu', broken), null);
  assertEquals(await assessEmail('player@uw.edu', broken), { ok: true, email: 'player@uw.edu' });
});