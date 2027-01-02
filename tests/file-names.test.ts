import { globSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// Folders too. The part before .ts can have its own ending, such as .test or .config.
const WORDS = '[a-z0-9]+(-[a-z0-9]+)*';
const CONVENTION = new RegExp(`^(${WORDS}/)*${WORDS}(\\.[a-z]+)?\\.ts$`);

test('all TypeScript files are named like-this.ts', () => {
  const files = globSync(['*.ts', '{src,tests}/**/*.ts'], { cwd: join(import.meta.dirname, '..') }).map((file) =>
    file.replaceAll('\\', '/'),
  );
  expect(files).toContain('src/server.ts');
  expect(files).toContain('tests/file-names.test.ts');
  expect(files.filter((file) => !CONVENTION.test(file))).toEqual([]);
});
