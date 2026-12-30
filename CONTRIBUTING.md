# Contributing to Worf Web App

Thank you for helping out. Bug reports, fixes, tests and documentation are all welcome, in English or Hungarian.

Security problems are the exception: report them privately, as described in [SECURITY.md](SECURITY.md).

## Before you start

- For a bug, open an issue with the steps to reproduce it, what you expected and what happened. Remove secrets and personal data from logs and screenshots.
- For a larger change, open an issue first, so the approach can be agreed on before you spend time on it.
- Problems in the API itself belong to the [server repository](https://github.com/36alma/Worf-server).

## Development setup

See [Getting started](README.md#getting-started) in the README.

## Checks

Run these before you open a pull request. CI runs the same ones.

```bash
npm run check   # lint, type check, tests with coverage
npm run build
```

`npm install` also sets up Git hooks from `.githooks/`. Before a commit they lint the changed files and run the tests related to them, and before a push they run `npm run check`. In an emergency, `--no-verify` skips them, but not CI.

- **Tests:** every `.ts` script needs unit tests, in a `__tests__` folder next to it. Each file has to reach the thresholds in `vitest.config.ts`, so a new script without tests fails. Components (`.tsx`) are not measured, but test their behavior where it matters.
- **Lint:** every rule is an error. Older problems are listed in `eslint-suppressions.json`. Do not add to it. After fixing one of them, run `npm run lint -- --prune-suppressions`.

## Pull requests

- Branch from `master` and keep each pull request to one topic.
- Add or update tests for every change in behavior.
- Use commit messages in the form `type(scope): summary`, for example `fix(files): reject expired links`. The scope is optional. Common types are `feat`, `fix`, `docs`, `test`, `refactor` and `chore`.
- Add every new interface text to both `messages/hu.json` and `messages/en.json`.
- When you add an environment variable, document it in `.env.local.example` and the README.
- When you change dependencies, commit the updated `package-lock.json`.

## License

Worf Web App is licensed under `LGPL-3.0-only`. By submitting a contribution you confirm that you have the right to do so, and you agree that it is published under the same license.
