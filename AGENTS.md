# Agent instructions

After any code change, run the tests and the type check. Both must pass before the change is finished or committed:

```sh
npm test
npm run typecheck
```

If a test fails, fix the cause. Change a test only when the expected behavior has changed on purpose, and never remove or skip one just to make it pass.

The layout tests compare the boards with images in `tests/layout/expected`. After an intended change of the layout, run `npm run test:update-layout`, look at every changed image, and tell the user which boards changed.
