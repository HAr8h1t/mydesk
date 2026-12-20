<div align="center">

# MyDesk

### Your PC. Your Data. Your Productivity.

A local-first productivity workspace for desktop and Android.  
**Made by Harshit Dandhare**

**Current Release: `v1.1.4`**

[Screenshots](#screenshots) · [What's New](#whats-new-in-v114) · [Features](#features) · [Shortcuts](#keyboard-shortcuts) · [Future Mobile Interface](#future-mobile-interface-update) · [Architecture](#architecture) · [Getting Started](#getting-started) · [Roadmap](#roadmap)

</div>

---

> **Project status: Active development (`v1.1.4`)**
>
> The Windows desktop build includes working Dashboard, Timeline, Focus,
> Calendar, Tasks, Reminders, Alarms, Notes, Digital Wellbeing, Global Search,
> first-launch Onboarding, and Settings modules backed by local SQLite and
> Electron IPC. A Capacitor Android project provides local SQLite storage and
> local notifications, with a dedicated mobile interface refresh planned next.
> Optional account synchronization and a PostgreSQL API are also included;
> Android Studio/device and PostgreSQL deployment verification remain ongoing.

## Screenshots

> *Note: The images below are UI preview illustrations matching MyDesk's Warm theme and layout. You can replace them with live OS captures under `docs/screenshots/` anytime.*

### Studio Dashboard

![MyDesk Dashboard Preview](docs/screenshots/dashboard-preview.jpg)

### First-Launch Onboarding (`v1.1.4`)

![MyDesk Onboarding Walkthrough Preview](docs/screenshots/onboarding-preview.jpg)

### Global Search & Command Palette (`Ctrl + Alt + K`)

![MyDesk Global Search Preview](docs/screenshots/global-search-preview.jpg)

---

## What's New in v1.1.4

- **First-Launch Onboarding (6 Steps):** Welcomes new users through *Welcome*, *Organize Your Day*, *Global Search & Commands*, *Focus & Digital Wellbeing*, *Make MyDesk Yours*, and *Your Data, Your Control* with **Back**, **Next**, **Skip**, progress indicator, and **Get Started** controls.
- **Interactive Previews:** Try sample Global Search commands, Focus Timer duration presets, and daily motivational quotes right inside the walkthrough.
- **Reliable Onboarding Persistence:** Completion and skip states are stored independently (`onboarding-state`) from tasks, notes, and user profile so updates preserve completion and existing upgraded users aren't forced through onboarding again.
- **Explore MyDesk & What's New / Getting Started:** Added directly inside **Settings**, giving users one-click access to replay the walkthrough, review live shortcuts, check Global Search examples, understand Backup/Restore vs. JSON Export, and learn how custom quotes work.
- **Creator Credit:** Includes *Made by Harshit Dandhare* attribution in the onboarding guide and Settings help section.

---

## Overview

MyDesk is a personal productivity workspace built around a simple idea: everyday
productivity tools should be fast, calm, offline-capable, and keep your data
under your control.

### Core principles

- **Local-first:** Core functionality works without an internet connection.
- **User-controlled data:** Stored locally by default with SQLite snapshots, restore safety copies, and portable JSON exports.
- **No mandatory account:** All core features work without registration.
- **Privacy-conscious:** No unnecessary tracking, telemetry, or forced cloud dependencies.
- **Desktop-native behaviour:** Global shortcuts, system tray controls, and an always-on-top floating Focus Timer on Windows.
- **Maintainable architecture:** Clean separation between React UI, application logic, persistence, and platform adapters.

---

## Features

| Module | Capabilities |
| --- | --- |
| **Dashboard** | Daily greeting (with optional birthday message), task completion progress, today's priorities, quick focus controls, recent activity, and a **Daily Inspiration** quote card where you can add personal quotes (`+`) and cycle through built-in & custom quotes (`→`). |
| **Tasks & Subtasks** | Create, edit, complete, postpone, categorize, prioritize (`Low` / `Medium` / `High` / `Urgent`), link to goals/events, and track due dates and completion history. |
| **Calendar** | Month, week, day, and agenda views; recurring events; date navigation; task dates surfaced directly without duplicating records; touch swipe support. |
| **Daily Timeline** | Historical day-by-day log combining tasks, events, reminders, alarms, notes, focus sessions, and schedule changes—with search, filters, and day comparison. |
| **Reminders** | One-time and recurring reminders (`daily`, `weekly`, `monthly`), snooze options, priority tags, escalation support, and local notifications. |
| **Alarms** | Custom repeat schedules, alarm profiles, snooze/dismiss controls, alarm history, built-in tones, and personal ringtone files (`MP3`, `WAV`, `OGG`, `M4A`). |
| **Notes** | Markdown editor and preview, autosave, categories, tags, pinning, archiving, daily dates, links to tasks/events, version history, SQLite FTS5 search on desktop, and managed file attachments. |
| **Focus Timer** | Timestamp-based focus and break timers, task-linked sessions, manual time logging, pause/resume/end/cancel controls, session history, and a compact floating timer window on desktop (optional always-on-top). |
| **Digital Wellbeing** | Privacy-first local foreground app usage tracking on Windows desktop with category breakdown, hourly rhythm, context switches, tracking pause toggle, and date/range deletion. |
| **Global Search & Commands** | Fast command palette (`Ctrl + K` in-app, `Ctrl + Alt + K` globally on desktop) to run commands like `"Create task"`, `"Create note"`, `"Set reminder"`, `"Start focus"`, and `"Open calendar"`, plus search across stored tasks, notes, reminders, events, goals, and activity. |
| **First-Launch Onboarding & Help** | 6-step interactive walkthrough on first launch plus **What's New & Getting Started** and **Explore MyDesk** buttons in Settings. |
| **Themes & Audio** | Five palettes (**Warm**, **Calm**, **Dark**, **Ocean**, **Forest**), optional UI sound effects with volume control, and customizable alarm tones. |
| **Backup, Restore & Export** | **Backup & Restore (desktop `.sqlite`):** saves a validated SQLite snapshot alongside its `-attachments` folder (plus optional automatic daily backups keeping the latest 30 days) and creates a safety backup before restoring. **JSON Export:** exports *Everything* (tasks, reminders, alarms + history, notes with Base64-embedded attachments, calendar events, focus sessions, scheduled focus blocks, and settings) or *Notes*, *Tasks*, and *Calendar* individually. *Digital Wellbeing app-usage history is device-local and excluded from JSON export.* |
| **Optional Cross-Device Sync** | Optional account sync backed by the Node.js + PostgreSQL API under `server/` with durable outbox queue, retry/backoff, and conflict resolution. File attachments remain device-local. |
| **Password Vault** | *Planned* — listed in navigation as a coming-soon module while its cryptographic security model is designed and reviewed. |

---

## Keyboard Shortcuts

| Action | Default Shortcut | Scope |
| --- | --- | --- |
| **In-app Search & Commands** | `Ctrl + K` | Inside MyDesk |
| **Global Search** | `Ctrl + Alt + K` | Desktop (anywhere while running) |
| **Quick Capture** | `Ctrl + Alt + Space` | Desktop (anywhere while running) |
| **Start Focus Session** | `Ctrl + Alt + F` | Desktop (anywhere while running) |
| **Show / Hide MyDesk** | `Ctrl + Alt + M` | Desktop (anywhere while running) |

All global desktop shortcuts can be customized in **Settings → Global shortcuts**.

---

## Future Mobile Interface Update

MyDesk already includes a Capacitor Android foundation with local SQLite storage,
local notifications, and encrypted credential storage for optional sync. The next
major mobile milestone focuses on redesigning the **Android UI for one-handed,
touch-first use** while sharing the same core productivity model with desktop.

<div align="center">

<img src="docs/screenshots/mobile-interface-concept.jpg" alt="MyDesk Future Mobile Interface Concept" width="290" />

<br />
<sub><em>Concept preview of the planned mobile interface update (subject to change during development).</em></sub>

</div>

### Planned Mobile UI Improvements

- **Bottom navigation bar:** Replace the desktop sidebar on small screens with quick thumb-friendly tabs (**Home**, **Tasks**, **Calendar**, **Notes**, **More**).
- **Mobile-first Home screen:** Compact daily quote banner, progress summary (`tasks done` & `focused time`), priority task cards with swipe actions, and a quick-access Focus card.
- **Floating Quick Capture button (`+`):** Add a task, note, reminder, or event in a single tap from anywhere on mobile.
- **Touch-friendly editors & bottom sheets:** Streamlined forms for creating/editing tasks, subtasks, reminders, and Markdown notes without cramped desktop layouts.
- **Adaptive themes & safe-area polish:** Full **Warm**, **Calm**, **Dark**, **Ocean**, and **Forest** support with proper status-bar and navigation-bar spacing.
- **Reliable background scheduling & sync:** Further device testing on Android Studio/emulators and physical phones for local notifications, alarm reliability, and reconnect sync.

---

## Technology Stack

### Windows desktop

| Area | Technology |
| --- | --- |
| UI | React 19, JavaScript |
| Styling | Tailwind CSS 4 + custom theme tokens |
| Bundler | Vite 8 |
| Desktop runtime | Electron |
| Local database | SQLite (`node:sqlite` in Electron main process) |
| Packaging | Electron Builder (NSIS installer) |

### Android application

| Area | Technology |
| --- | --- |
| UI | React (mobile layout refresh planned) |
| Native runtime | Capacitor 8 |
| Local database | `@capacitor-community/sqlite` |
| Notifications & Storage | `@capacitor/local-notifications`, `@capacitor/filesystem`, `@aparajita/capacitor-secure-storage` |
| Build tooling | Android Studio / Gradle |

### Optional sync server

See [`server/README.md`](server/README.md) for running the optional Node.js + PostgreSQL sync server. Local app usage does not depend on the API being available.

---

## Architecture

```text
                       MYDESK
                          |
              +-----------+-----------+
              |                       |
         Shared core             Platform apps
              |                       |
      Models and rules         +-------+-------+
      Use cases                |               |
      Contracts             Windows         Android
              |             Electron       Capacitor
              |                |               |
              +----------------+---------------+
                               |
                      Platform adapters
                               |
                  Local storage and OS APIs
```

### Security boundaries

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`
- Narrow allowlisted preload bridge (`electron/preload.cjs`)—no generic IPC
- Main-process validation for every IPC handler and setting key
- No direct filesystem or SQLite access from React components

---

## Getting Started

### Prerequisites

- Node.js 22+ and npm
- Git
- Windows (for Electron desktop packaging)
- Android Studio + JDK + Android SDK (optional, for Android builds)

### Install dependencies

```bash
git clone https://github.com/HAr8h1t/mydesk.git
cd mydesk
npm install
```

### Run in development

```bash
# Web preview (runs on http://localhost:3000)
npm run dev

# Windows Electron desktop app
npm run dev:desktop
```

### Test, lint, and build

```bash
npm run lint
npm test
npm run build
```

### Sync Android project

```bash
npm run android:sync
npm run android:open
```

### Package Windows installer

```bash
npm run dist
```

Output is generated in `release/MyDesk-Setup-<version>.exe`. Application data is
preserved in Electron's per-user `app.getPath('userData')` directory across
upgrades and uninstalls.

---

## Repository Structure

```text
mydesk/
├── docs/
│   └── screenshots/          # README UI preview images & mobile concept
├── electron/                 # Main process, preload bridge, SQLite stores, schedulers
├── public/                   # Static icons and built-in sound effects
├── server/                   # Optional Node.js + PostgreSQL sync server
├── shared/                   # Shared audio contract
├── src/
│   ├── components/           # OnboardingModal, GettingStartedSection, GlobalSearchPalette, SyncAccountPanel
│   ├── features/             # Dashboard, Notes, Search, Onboarding, Digital Wellbeing
│   ├── platform/             # Capacitor Android adapter, auth client, sync engine
│   ├── services/             # Sound effects service
│   ├── App.jsx               # Main application workspace
│   └── main.jsx              # Entry point & floating window routes
├── android/                  # Capacitor Android project
├── package.json
├── vite.config.js
└── README.md
```

---

## Roadmap

- [x] Vite + React + Tailwind CSS workspace
- [x] Electron desktop shell, tray controls, and security isolation
- [x] Local SQLite persistence for tasks, reminders, alarms, notes, focus, wellbeing, and settings
- [x] Daily Timeline, Calendar views, and Focus floating timer
- [x] Global Search & command palette (`Ctrl + K` / `Ctrl + Alt + K`)
- [x] Themes (**Warm**, **Calm**, **Dark**, **Ocean**, **Forest**) & personal alarm tones
- [x] Backup, restore (with safety copy), and JSON export
- [x] First-launch 6-step onboarding & **Explore MyDesk** help section (`v1.1.4`)
- [x] Capacitor Android SQLite, local notifications, and optional sync API foundation
- [ ] **Mobile Interface Update** (bottom navigation, touch-first views, quick-capture FAB)
- [ ] Verify PostgreSQL sync deployment & Android device background behavior
- [ ] Design and implement Password Vault cryptographic security model
- [ ] Personal quote edit/delete collection manager

---

## Author

Built and maintained by **Harshit Dandhare** ([HAr8h1t](https://github.com/HAr8h1t)).

## License

The project license will be documented here once finalized.
