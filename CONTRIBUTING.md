# Contributing to Folqora File Manager

Thank you for your interest in the project. This guide explains how to report issues and send changes.

## How to report a bug

1. Check that the issue is not already reported.
2. Send a report to [kir10qq@gmail.com](mailto:kir10qq@gmail.com) with:
   - Windows version and app version;
   - steps to reproduce the problem;
   - expected and actual result;
   - screenshots or logs if possible.

Do not include passwords, API keys, private keys or personal files in the report.

## How to propose a feature

Send a short description to [kir10qq@gmail.com](mailto:kir10qq@gmail.com). Explain the problem, the proposed solution and how it fits the existing features.

## Development setup

Requirements: Node.js 20 or newer, npm.

```bash
git clone https://github.com/kirik141/Folqora-File-Manager.git
cd Folqora-File-Manager
npm install
npm run electron:dev
```

Useful commands:

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server only |
| `npm run electron:dev` | Start Vite and Electron together |
| `npm run build` | Type-check and build renderer and main process |
| `npm test` | Run unit tests with Vitest |
| `npm run electron:build` | Build the Windows installer |

## Code guidelines

- Follow the existing TypeScript style and file layout.
- Keep file system operations in the Electron main process, not in React components.
- Use the preload bridge (`electron/preload/index.ts`) for new renderer APIs. Keep `contextIsolation` enabled.
- Validate user-supplied paths in the main process.
- Do not add telemetry or send user data to external servers without an explicit user opt-in.
- Do not change existing behaviour without a clear reason. Describe the reason in the change.
- Keep the application UI text in `src/i18n.ts` for every supported language when you add a new label.

## Pull requests and patches

Since the project is maintained by email, send a patch or a pull request description with:

- what changed and why;
- how you tested it;
- any new dependency and its license.

Run `npm run build` and `npm test` before sending changes. Unit tests live in `src/utils/*.test.ts`.

## License

By contributing, you agree that your contribution is licensed under the MIT License (see [LICENSE](LICENSE)).

## Code of Conduct

All participants must follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
