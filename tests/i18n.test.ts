import { expect, test } from 'vitest';
import { parseLanguage } from '../src/i18n/index.ts';

test.each([
  [undefined, 'en'],
  ['', 'en'],
  ['english', 'en'],
  ['en_US:en', 'en'],
  ['cs', 'cs'],
  ['czech', 'cs'],
  ['CS', 'cs'],
  ['cs_CZ:cs', 'cs'],
])('reads LANGUAGE=%s as %s', (value, language) => {
  expect(parseLanguage(value)).toBe(language);
});
