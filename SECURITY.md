# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |

## How to report a vulnerability

Do not open a public issue for a security problem.
Send a report to [kir10qq@gmail.com](mailto:kir10qq@gmail.com) with:

- a description of the vulnerability and its impact;
- steps to reproduce it;
- the affected version and Windows version;
- proof-of-concept files only if they are safe to share.

Do not include your own passwords, API keys, private keys or personal files.

You can expect an initial reply within 7 days. Please give reasonable time to fix the problem before public disclosure.

## Security model

Folqora File Manager runs locally:

- The renderer has no direct Node.js access. It uses the preload bridge with `contextIsolation`.
- File system operations run in the Electron main process and validate paths.
- System directories are protected from dangerous operations.
- Dangerous operations ask for confirmation.
- The application has no telemetry and sends no data to external servers by default.
- The optional AI assistant uses only local services (Ollama, LM Studio) unless the user explicitly enables the RouterPlus gateway with `ROUTERPLUS_API_KEY`.

## Secrets

Do not store API keys in the repository. Put local keys in `.env` (ignored by Git).
The file `.env.example` contains only empty variable names.

## Known dependency advisories

`npm audit` reports advisories in some transitive dependencies (for example `xlsx` 0.18.5, `adm-zip` 0.5.x and build-tool dependencies).
See the release notes and the issue tracker for the current status. `xlsx` 0.18.5 is the last Apache-2.0 release, so an update needs a license decision.
