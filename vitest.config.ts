import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '.stryker-tmp/**'], // copies of the tests made by Stryker
    coverage: {
      include: ['src/**/*.ts'], // also files that no test loads
      // The file is for the summary of the GitHub workflow.
      reporter: ['text', 'html', ['text', { file: 'summary.txt' }]],
    },
  },
});
