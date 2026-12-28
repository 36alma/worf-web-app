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
npx tsc --noEmit
npm test
npm run build
```

## Pull requests

- Branch from `master` and keep each pull request to one topic.
- Add or update tests for every change in behavior.
- Use commit messages in the form `type(scope): summary`, for example `fix(files): reject expired links`. The scope is optional. Common types are `feat`, `fix`, `docs`, `test`, `refactor` and `chore`.
- Add every new interface text to both `messages/hu.json` and `messages/en.json`.
- When you add an environment variable, document it in `.env.local.example` and the README.
- When you change dependencies, commit the updated `package-lock.json`.

## License

Worf Web App is licensed under `LGPL-3.0-only`. By submitting a contribution you confirm that you have the right to do so, and you agree that it is published under the same license.
