import { assertEquals } from '@std/assert';
import { assessRealName, MAX_REAL_NAME_LENGTH } from './realName.ts';

Deno.test('accepts a normal name and trims it', () => {
  assertEquals(assessRealName('  Alice Lee  '), { ok: true, name: 'Alice Lee' });
});

Deno.test('keeps spaces, hyphens, apostrophes, and accents as typed', () => {
  for (const name of ["D'Angelo Nguyễn-Ruiz", 'Mary-Kate', "O'Neil", 'José']) {
    assertEquals(assessRealName(name), { ok: true, name }, name);
  }
});

Deno.test('treats blank and non-string values as missing', () => {
  for (const bad of ['', '   ', '\n\t ', undefined, null, 42, {}, ['Alice']]) {
    assertEquals(assessRealName(bad), { ok: false, reason: 'missing' }, String(bad));
  }
});

Deno.test('accepts exactly the maximum length and refuses one more', () => {
  assertEquals(assessRealName('a'.repeat(MAX_REAL_NAME_LENGTH)), {
    ok: true,
    name: 'a'.repeat(MAX_REAL_NAME_LENGTH),
  });
  assertEquals(assessRealName('a'.repeat(MAX_REAL_NAME_LENGTH + 1)), {
    ok: false,
    reason: 'too_long',
  });
});

Deno.test('counts characters, not UTF-16 units', () => {
  // 50 emoji are 100 UTF-16 units but 50 characters, which the database accepts.
  assertEquals(assessRealName('🏀'.repeat(MAX_REAL_NAME_LENGTH)).ok, true);
  assertEquals(assessRealName('🏀'.repeat(MAX_REAL_NAME_LENGTH + 1)).ok, false);
});

Deno.test('checks the length after trimming', () => {
  assertEquals(assessRealName(` ${'a'.repeat(MAX_REAL_NAME_LENGTH)} `).ok, true);
});