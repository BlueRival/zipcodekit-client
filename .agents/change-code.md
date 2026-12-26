# Change the interface

1. Take or open the issue, then make a branch from `main` named `<issue number>-<short name>`.
2. A new method gets a test in `test/shared/client-tests.ts` first. Every database package runs that file, so a test may
   use nothing that one database has and another has not. See it fail.
3. What must be the same for every database goes in `src/shared/create-client.ts`. What only a database can do is a
   method of `Source`, as small as it can be.
4. For each new promise, add a source with a fault to `test/unit/client.test.ts`, and see its test fail.
5. CONTRIBUTING.md "Versions" says what a minor version may change.
6. Run the commands in AGENTS.md. Coverage may not drop; commit the updated `.github/metrics.json`.
7. Open the pull request, then an issue in each database package for its part of the change.
