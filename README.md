# Folqora File Manager

<img src="build/icon.png" alt="Folqora File Manager icon" width="120" align="right" />

**A desktop file manager for Windows with full-text search, semantic search by description, smart renaming and an optional local AI assistant.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows)](docs/RELEASE-1.0.0.md)
[![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron)](package.json)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)](package.json)
[![Tests](https://img.shields.io/badge/tests-43%20passing-brightgreen)](src/utils)

**English** | [Русский](README_RU.md)

---

## Table of Contents

- [About](#about)
- [Features](#features)
- [Screenshots](#screenshots)
- [Installation](#installation)
- [Usage](#usage)
- [Technologies](#technologies)
- [Project Structure](#project-structure)
- [System Requirements](#system-requirements)
- [Support](#support)
- [License](#license)

## About

Folqora File Manager is a local-first desktop application built with Electron and React.
It combines a classic file browser with tools that usually need separate apps:
content indexing, search by description, duplicate detection, folder comparison, archive management,
successive rename rules and a full undo history.

All file processing happens on your computer. The application has no telemetry and sends no data to external servers.
The AI assistant works offline in its built-in mode, or with a local model through Ollama or LM Studio.
An optional remote gateway (RouterPlus) can be enabled by the user with an API key in the environment.

## Features

### File management

- Browse local drives, quick-access folders and any directory.
- Table and card views, breadcrumbs, navigation pane, resizable sidebar and preview panel.
- Create folders and text files, rename inline, copy, move, paste, delete.
- Open files with the default app or choose an installed application ("Open with").
- Batch ZIP compression with progress.
- Preview for text, images and PDF, plus a quick preview panel.
- File and folder properties: size, dates and folder statistics.

### Search and indexing

- **Search by name**: case-insensitive, multi-word, typo-tolerant with suggestions, optional device-wide search (uses Windows Search when available).
- **Search by content**: background indexing of PDF, DOCX, XLSX and plain text files, with OCR for images.
- **Search by description**: semantic search with TF-IDF vectors, BM25 ranking and cosine similarity.
- Search filters, result snippets with highlighted matches, incremental results and search history.
- Cross-language term expansion for common file-related words (for example "договор" / "contract").
- Automatic indexing of the current folder on start (optional setting).

### Smart renaming

- Rename a file by its content: text, OCR for images, or a local vision model for photos and videos.
- Rename modes: smart (by content), template, date, date and time, UPPER CASE, lower case, Title Case, OCR, vision, and filename translation into the interface language.
- Batch rename for the selected files.
- Every rename can be undone.

### AI assistant (optional)

- **Built-in mode**: works offline without any model. Parses commands, finds files, shows folder statistics and suggests actions.
- **Local model mode**: connects to Ollama (`http://127.0.0.1:11434`) or LM Studio (`http://127.0.0.1:1234`).
- Automatic detection of locally installed models, a list of recommended free models, and connection check.
- Actions suggested by the assistant (create folder, move, copy, rename, delete) require your confirmation.
- Optional RouterPlus gateway: set `ROUTERPLUS_API_KEY` (and `ROUTERPLUS_CREDIT_CONFIRMED=1`) in the environment to enable it. See [.env.example](.env.example).

### File tools

- **Folder comparison** by name, size, date or hash, with a diff summary.
- **Duplicate finder** by file hash.
- **Rules**: automatically move or copy files from a watched folder by extension, name or age.
- **Tags and colors** for files and folders.
- **Workspaces**: named groups of folders with a note.
- **Archives**: ZIP creation and extraction, plus a 7-Zip engine (`7za`) for create, extract, list, test, add and delete with password support.
- **Activity history** with revert, and the undo stack (`Ctrl+Z`).
- **App trash**: deleted items go to a restorable trash with size and cleanup tools.
- **System guard**: path validation, protection of system directories, confirmation for dangerous operations, and a 2 GB safety limit for ZIP archives.

### Interface

- 16 languages: Russian, English, Chinese, Spanish, Japanese, German, French, Arabic, Portuguese, Italian, Korean, Polish, Turkish, Dutch, Swedish and Ukrainian.
- Three themes (dark, midnight, light), five accent colors, three font sizes, compact mode.
- Customizable hotkeys and a built-in help dialog.

## Screenshots

No screenshots are included in the repository yet. You can add them to `docs/screenshots/` and link them here.

## Installation

### Option 1: Portable build (end users)

1. Open the [Releases](../../releases/latest) section.
2. Download `Folqora-File-Manager-1.0.0-win-x64-portable.zip`.
3. Extract the archive to any folder.
4. Run `Folqora-File-Manager.exe`.

No installation is required. The local index and settings are stored in `%APPDATA%/folqora-file-manager`.
Check the file with the SHA-256 sum listed in the release notes and in `SHA256SUMS.txt`.

### Option 2: Run from source

Requirements: Node.js 20 or newer and npm.

```bash
git clone https://github.com/kirik141/Folqora-File-Manager.git
cd Folqora-File-Manager
npm install
npm run electron:dev
```

On Windows you can also run `start.bat` (checks Node.js and Electron) or `install-electron.bat`.

### Build an installer

```bash
npm run electron:build
```

The installer is written to `release/`. To build a Windows Store package (APPX):

```bash
npm run electron:build:store
```

### Tests

```bash
npm test
```

## Usage

1. Start the app. It opens your home folder and shows drives and quick-access locations.
2. Click **Open folder** (or pick a folder in the navigation pane) to browse files.
3. Click **Index** to extract text from files in the current root folder. The progress bar shows the status.
4. Choose a search mode in the search bar:
   - **By name** for file and folder names.
   - **By description** for semantic search in the index.
   - Enable the device-wide toggle to search all local drives.
5. Select a file and use **Smart rename** to get a name suggestion from its content. Confirm to apply it.
6. Press `Ctrl+Z` to undo the last file operation, or open **Activity** to view and revert earlier actions.

### Main hotkeys

| Action | Hotkey |
|---|---|
| Rename | `F2` |
| Delete (to trash) | `Delete` |
| Copy / Cut / Paste | `Ctrl+C` / `Ctrl+X` / `Ctrl+V` |
| Select all | `Ctrl+A` |
| Up / Back / Forward | `Alt+Up` / `Alt+Left` / `Alt+Right` |
| Refresh | `F5` |
| Toggle preview | `Ctrl+P` |
| Toggle hidden files | `Ctrl+H` |
| Search by name | `Ctrl+F` |
| Search by content | `Ctrl+Shift+F` |
| Search by description | `Ctrl+Shift+G` |
| Undo | `Ctrl+Z` |

Hotkeys can be changed in **Settings**.

### AI assistant

1. Open the AI assistant from the toolbar.
2. Select **Built-in** for offline work, or **Local model** and set the Ollama or LM Studio address (default `http://127.0.0.1:11434` for Ollama, `http://127.0.0.1:1234` for LM Studio).
3. Type a request in natural language, for example:
   - "Show folder statistics"
   - "Find large files"
   - "Find contract .pdf"
   - "Create folder Archive"
   - "Move file to folder Archive"
   - "Rename file by content"

The assistant replies in the interface language and offers action buttons. Every file operation needs your confirmation.

### Optional: local AI models

Install [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai) and pull a model:

```bash
ollama pull qwen2.5:3b
```

Recommended models (free and open licenses): `qwen2.5:3b`, `llama3.2:3b`, `deepseek-r1:1.5b`, `phi3:mini`.
Details and licenses: [NOTICE](NOTICE).

### OCR

Image OCR uses tesseract.js. Language data (about 30 MB) is downloaded on first use.

## Technologies

- **Electron 33** — desktop shell and IPC bridge
- **React 18 + TypeScript 5** — user interface
- **Vite 6 + Tailwind CSS 3** — build tool and styling
- **Vitest 4** — unit tests (43 tests)
- **adm-zip, archiver, 7zip-bin (7za)** — archive support
- **pdf-parse, mammoth, xlsx, tesseract.js** — text extraction from PDF, DOCX, XLSX and images
- **Custom TF-IDF / BM25 tokenizer and stemmer** — semantic search
- **Ollama / LM Studio / RouterPlus (optional)** — AI assistant backends

All processing runs in the Electron main process. The renderer uses a preload bridge with `contextIsolation`.

## Project Structure

```text
Folqora-File-Manager/
├── electron/
│   ├── main/                 # Electron main process
│   │   ├── index.ts          # Window setup and file IPC handlers
│   │   ├── indexStore.ts     # File index, search and content extraction
│   │   ├── renameEngine.ts   # Smart rename logic
│   │   ├── builtInAi.ts      # Offline assistant
│   │   ├── ai/               # Ollama, LM Studio, RouterPlus, vision, translation
│   │   ├── search/           # Indexer, filters, snippets, typo correction
│   │   ├── undo/             # Undo stack, history log, trash, system guard
│   │   ├── compare/          # Folder comparison and diff
│   │   ├── duplicates/       # Hash-based duplicate finder
│   │   ├── rules/            # Auto-sorting rules and watcher
│   │   └── archive/          # 7-Zip archive engine
│   └── preload/index.ts      # Safe API bridge to the renderer
├── src/                      # React renderer
│   ├── App.tsx
│   ├── components/           # UI components and dialogs
│   ├── api/client.ts         # Typed wrapper for the preload API
│   ├── context/              # Settings and theme state
│   ├── utils/                # Helpers and unit tests
│   └── i18n.ts               # 16 interface languages
├── build/                    # Icons and Windows Store assets
├── docs/                     # Release notes and docs
├── mobile/                   # Separate experimental PWA file browser
├── media-player/             # Separate experimental media player
├── net-diagnostics/          # Separate Windows network diagnostics tool (Python)
├── .env.example              # Optional RouterPlus settings
├── NOTICE                    # Third-party licenses
├── PRIVACY.md                # Privacy policy
└── package.json
```

`mobile/`, `media-player/` and `net-diagnostics/` are separate experimental tools kept in the same repository. They are not part of the desktop application build.

## System Requirements

- **OS**: Windows 10 or 11, 64-bit (primary target; archive engine uses a Windows 7za binary)
- **For end users**: no runtime installation needed
- **For development**: Node.js 20+, npm, about 2 GB of free disk space for `node_modules`
- **Optional**: Ollama or LM Studio for AI features; internet access for the first OCR run

## Support

Use the support email for bug reports, feature requests, questions and all other topics:

**Email: [kir10qq@gmail.com](mailto:kir10qq@gmail.com)**

Please include your Windows version, app version and steps to reproduce a bug.
Do not send passwords, private keys or personal files.

For security issues, follow [SECURITY.md](SECURITY.md).

## License

Folqora File Manager is released under the [MIT License](LICENSE).

Third-party components and their licenses are listed in [NOTICE](NOTICE).
Privacy details are in [PRIVACY.md](PRIVACY.md).
