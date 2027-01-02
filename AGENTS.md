# Agent instructions

After any change, format the files with `npm run format`. After any code change, also run the tests, the type check and the linter. All must pass before the change is finished or committed:

```sh
npm test
npm run typecheck
npm run lint
```

Do not nest conditional operators (`a ? b : c ? d : e`). Use `if`, a lookup or a named value. The linter reports them.

If a test fails, fix the cause. Change a test only when the expected behavior has changed on purpose, and never remove or skip one just to make it pass.

After you add or change a test, run the mutation tests on the source file it covers, for example `src/app.ts`:

```sh
npm run test:mutation -- --mutate src/app.ts
```

Each surviving mutant is a change of the code that no test noticed. Add or improve tests for those that would be a real bug. Leave those that do not change the behavior, and tell the user which ones are left and why.

To see which lines no test runs, use `npm run test:coverage`.

The layout tests compare the boards with images in `tests/layout/expected`. After an intended change of the layout, run `npm run test:update-layout`, look at every changed image, and tell the user which boards changed.
