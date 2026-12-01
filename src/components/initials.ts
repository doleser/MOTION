/**
 * "Noah Kim" → "NK", "Prince" → "P". Array.from splits by character, so an
 * accented letter or emoji isn't cut in half.
 */
export function getInitials(realName: string): string {
  const words = realName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '';
  }
  const first = Array.from(words[0])[0] ?? '';
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? '') : '';
  return (first + last).toUpperCase();
}
