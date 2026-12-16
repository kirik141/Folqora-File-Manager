# Privacy Policy for Folqora File Manager

**Effective Date:** January 1, 2026

## Overview

Folqora File Manager is a desktop file manager that operates entirely on your local computer. This privacy policy explains what data the application accesses and how it is handled.

## Data Collection

### Local data only

- **File system access**: the application reads file names, sizes, dates, and optionally file contents (for search indexing, previews and smart rename features).
- **All processing happens locally**: no file content is sent to external servers by default.
- **No telemetry**: the application does not collect usage statistics, analytics or crash reports.

### AI features (optional)

- The application can connect to a **local Ollama instance** (`http://127.0.0.1:11434`) or **LM Studio** (`http://127.0.0.1:1234`) for AI-powered features.
- This connection is **opt-in** and is active only when you use AI features or smart rename with a local model.
- When active, file names and limited metadata may be sent to the local AI service.
- **No data leaves your computer** unless you configure a remote AI service.
- **Recommended models**: we recommend open-source models with permissive licenses (Apache 2.0, MIT, Llama Community).
- **Model detection**: the application can detect locally installed models from Ollama and LM Studio.
- **File operations**: the AI assistant can perform file operations (move, copy, delete, rename) only with your explicit confirmation.
- **Undo support**: all AI-performed file operations can be undone via `Ctrl+Z` or the activity history.

### Optional remote gateway (RouterPlus)

- The user can explicitly enable the RouterPlus gateway by setting the environment variables `ROUTERPLUS_API_KEY` and `ROUTERPLUS_CREDIT_CONFIRMED=1`.
- This feature is off by default. No API key is stored in the application or in the repository.
- When enabled, the request text and the file context you provide to the assistant are sent to `https://api.routerplus.com`.
- See [.env.example](.env.example) for the variable names.

### OCR

- Image OCR uses tesseract.js. Language data (about 30 MB) is downloaded on first use.

## Data Storage

All data is stored locally in the Electron user data folder (`%APPDATA%/folqora-file-manager` on Windows):

- **Search index**: `file-index.json`
- **Settings**: browser `localStorage`
- **Operation history**: `operation-history.json`
- **Trash index and backup copies**: `sfm-trash-index.json` and `sfm-trash/`
- **File tags and colors**: `sfm-file-meta.json`
- **Rules**: `sfm-rules.json`
- **Workspaces**: `sfm-workspaces.json`
- **Ollama connection settings**: `ollama-config.json`
- **Typo learner data**: `typo-learner.json`

The application does not modify file contents when you add tags, colors or workspace notes.

## Data Sharing

- **No data is shared with third parties.**
- **No data is sent to external servers** unless you explicitly enable a remote AI service or the RouterPlus gateway.
- The application does not include analytics, tracking or advertising SDKs.

## File Access

The application requires access to your file system to:

- browse and navigate directories;
- search file contents (if indexing is enabled);
- rename, move, copy and delete files;
- create and extract archives;
- compare folders and find duplicate files.

All file operations are performed locally and require your interaction. Dangerous operations ask for confirmation, and system directories are protected.

## Changes to This Policy

We may update this privacy policy from time to time. Changes are reflected in the repository.

## Contact

For questions about this privacy policy, send an email to [kir10qq@gmail.com](mailto:kir10qq@gmail.com).
