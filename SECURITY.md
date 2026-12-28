# Security Policy

## Supported versions

Only the latest state of the `master` branch and the latest release receive security fixes.

## Reporting a vulnerability

Please do not open a public issue, pull request or discussion for a security problem.

Report it privately on GitHub: open the **Security** tab of this repository and choose **Report a vulnerability**. Problems in the API belong to the [server repository](https://github.com/36alma/Worf-server).

Include, as far as you can:

- the affected page, route or file, and the commit or version you tested
- the steps or a minimal proof of concept that reproduces the problem
- what an attacker could achieve with it
- the relevant settings, with secrets and personal data removed

The report stays private while a fix is being prepared. Please give us a reasonable amount of time to release it before you publish details. If you would like to be credited, say so in the report.

## Testing rules

Test only on an installation you run yourself. Do not test on servers operated by others, and do not access, change or delete other people's data.

## Notes for operators

- Never commit `.env` or `.env.local`.
- `WORF_OAUTH_PRIVATE_KEY` and `WORF_CLIENT_SECRET` are server-side secrets. Never expose them through a `NEXT_PUBLIC_` variable.
- Serve the app over HTTPS only.
