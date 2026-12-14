<div align="center">

# Drafter

### AI-Powered QA Assistant

**Generate test plans, analyze code, write bug reports — powered by 8 AI providers.**






[Quick Start](#quick-start) | [Features](#features) | [Providers](#ai-providers) | [Deploy](#deploy) | [Contributing](#contributing)

**[Russian / Русский](README.ru.md)**

<a href="https://ssrjkk.github.io/drafter/"><img src="docs/screenshots/app.png" alt="Drafter first screen with the new task editor (Russian interface)" width="900"/></a>

The interface uses [Onest](https://fontsource.org/fonts/onest), served locally with Cyrillic support. [Dark comparison](docs/screenshots/review-text.png) · [Mobile connection dialog](docs/screenshots/connection-mobile.png).

Live demo: [ssrjkk.github.io/drafter](https://ssrjkk.github.io/drafter/) — the screenshot shows the editor before any task type or API key is selected.

[Compare by text](docs/screenshots/review-text.png) · [Compare by ID](docs/screenshots/review.png). Paste both versions for a local line diff, or use explicit IDs to compare requirements and attach QA notes. No model or API key needed.

</div>

---



## What is Drafter?

A browser-based QA assistant that turns your task descriptions into structured outputs — test plans, test cases, automation code, bug reports, security checks, and more. No server required. Runs entirely in your browser with SQLite (WebAssembly).

**Core idea:** Describe what you need, pick a task type, get a professional QA artifact.

<div align="center">

```
+----------------------------------------------------+
|                                                    |
|   "Login page has form validation for email        |
|    and password fields, supports OAuth via         |
|    Google. Write test cases."                      |
|                                                    |
|   Task: Test Cases                                 |
|                                                    |
|   -> Execute                                       |
|                                                    |
|   +------------------------------------------+     |
|   | Test Case: TC-LOGIN-001                  |     |
|   | Title: Valid email + password login      |     |
|   | Steps: 1. Navigate to /login             |     |
|   |   2. Enter valid email                   |     |
|   |   3. Enter valid password                |     |
|   |   4. Click "Sign In"                     |     |
|   | Expected: Redirect to dashboard          |     |
|   | Priority: P0  |  Type: Functional        |     |
|   +------------------------------------------+     |
|                                                    |
+----------------------------------------------------+
```

</div>

---

## About

Drafter is a browser-based, zero-server QA assistant that generates professional QA artifacts from task descriptions. It connects to 8 AI providers, runs a tool-use agentic loop with codebase analysis, and stores everything locally via SQLite WASM. Built for QA engineers who need fast, structured outputs without leaving the browser.

- **Live demo:** https://ssrjkk.github.io/drafter/
- **Repository:** https://github.com/ssrjkk/drafter

### Renamed from QA Copilot

Drafter was previously published as **QA Copilot** (repository `ssrjkk/qa-helper`). The rename changed every storage identifier, so on first start after upgrading `src/lib/legacyMigration.ts` copies the old localStorage keys (`qa-copilot-*`, `qa-helper-*`) and the old IndexedDB databases (`qa-helper-db`, `qa-copilot-keys`) to their new `drafter-*` names, and `src/lib/keyManagement.ts` upgrades the old master-password verify token. Existing installs keep their data, API key and master password.

---

## Quick Start

**3 steps to your first QA output:**

```bash
git clone https://github.com/ssrjkk/drafter.git
cd drafter
npm install && npm run dev
```

Open `http://localhost:5173`, enter your API key, pick a task type, describe your context, and hit Execute.

> **No API key?** Open the [live demo](https://ssrjkk.github.io/drafter/) and try local requirements comparison. AI generation requires a configured provider key; check the provider's current pricing and limits.
>
> **Evaluating Drafter with a QA team?** Use the [team pilot guide](docs/team-pilot.md) to compare requirements and measure review effort with synthetic data before connecting an AI provider.

<details>
<summary><b>Docker</b></summary>

```bash
docker compose up -d
# Open http://localhost:3000
```

The image is a multi-stage build (Node build stage -> Caddy runtime). Caddy is rebuilt with the `github.com/mholt/caddy-ratelimit` module because the Caddyfile uses the `rate_limit` directive, and the image ships a `HEALTHCHECK`.
</details>

<details>
<summary><b>Production build</b></summary>

```bash
npm run build     # dist/ folder
npm run preview   # preview locally
```

`npm run build` prints the bundle and CSS sizes; `npm run analyze` writes a bundle visualization.
</details>

---

## Features

[Focus view](docs/screenshots/focus-mode.png) hides the project panel without closing your task. Clicking the project name brings the panel back.

The workspace header shows the active project and jumps directly to project tools. Personal and project drafts stay separate. [Project switching on mobile](docs/screenshots/project-mobile.png).

Bug-report drafts separate observed behavior, expected behavior, steps, and open questions. Copy a localized issue draft or view the original response. [Example bug report](docs/screenshots/bug-report.png).

New Test Cases results can be searched by ID or text, opened individually, and copied a case at a time. The original model response remains available. Older or incomplete responses stay in plain-text view. A test case links to a unique explicit requirement such as `R2: ...`. If the current draft changed, the previous result retains its original requirement text instead of linking to the edited line. [Desktop](docs/screenshots/test-cases.png) · [Mobile](docs/screenshots/test-cases-mobile.png).

<table>
<tr>
<td width="50%">

### 17 Task Types

**Generate** — Test Plans, Test Cases, Automation Code, API Tests, Load Tests, Mobile Tests, AI Model Tests

**Analyze** — Requirements Analysis, Observability, Quality Metrics

**Review** — Bug Reports, Code Review, Screenshot Analysis

**Setup** — Security Checks, CI/CD Pipelines, Checklists, Contract Tests

</td>
<td width="50%">

### Working copies and project backups

- **Compare requirements** matches explicit IDs between two versions, highlights changed and removed items, and keeps QA notes. It does not call an AI service. Try the built-in example without a key.
- The editor saves a separate text working copy per project and task in this browser. With no project selected, results stay in the personal working copy rather than project history. Screenshots are kept in the current tab only.
- **Project backup** restores project notes, structured memory and saved history in a new project. It does not include working copies, images or credentials. A browser snapshot is not a portable backup.
- Generation sends the task and supported attachments to the selected AI provider. An API key is tab-only unless you opt in to saving it with a master password. Result exports omit the original task input by default.

### Smart Features

- **Provider & Model Selection** — switch between 8 AI providers and their models on the fly
- **Streaming responses** — output appears in real-time
- **Structured Memory** — keep project reference notes; add the relevant notes to the description when preparing a request
- **Context Presets** — pre-built templates for E2E, Unit, API, Mobile testing
- **Agent Mode** — multi-step reasoning for complex QA tasks
- **Export** — Markdown, PDF, JSON, CSV, TXT
- **Session History** — virtualized list, search, load previous sessions
- **Keyboard Shortcuts** — Ctrl+/ for shortcuts help, Ctrl+K for command palette

</td>
</tr>
<tr>
<td>

### Security

- AES-256-GCM encryption for API keys (PBKDF2, 100k iterations)
- XSS sanitization on all inputs
- Parameterized SQL queries
- Rate limiting (10 req/min)
- Content Security Policy headers
- Master password protection

</td>
<td>

### Developer Experience

- **698 tests** in 52 files (unit, integration, property-based)
- **49 E2E tests** in 12 spec files (Playwright)
- **Lighthouse CI** in GitHub Actions
- Pre-commit hooks (eslint, lint-staged)
- Commitlint with conventional commits
- Strict TypeScript + ESLint zero warnings

</td>
</tr>
</table>

---

## AI Providers

Drafter supports **8 providers** with a unified interface. Keep a separate connection per provider. Models differ in input types, availability, and limits.

| Provider | Default model | Official catalog |
|---|---|---|
| **Claude** | `claude-sonnet-5-5` | [Claude](https://platform.claude.com/docs/en/models/overview?trk=feed_main-feed-card_feed-article-content) |
| **OpenAI** | `gpt-6.2-sol` | [OpenAI](https://developers.openai.com/api/docs/models) |
| **Gemini** | `gemini-4-hydrogen` | [Gemini](https://aistudio.google.com/docs/models) |
| **Groq** | `openai/gpt-oss-120b` | [Groq](https://console.groq.com/docs/models) |
| **OpenRouter** | `openrouter/free` | [OpenRouter](https://openrouter.ai/collections/free-models) |
| **DeepSeek** | `deepseek-flash` | [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) |
| **Together AI** | `Qwen/Qwen3.8-Flash` | [Together AI](https://docs.together.ai/docs/serverless/models) |
| **Novita AI** | `qwen/qwen4-max` | [Novita AI](https://novita.ai/models/model-detail/qwen-qwen4-max) |

[Sources and compatibility notes, checked on 2026-12-10](docs/provider-catalog.md).

---

## Architecture

```
src/
  components/
    chat/              # Chat message rendering
    features/          # App panels: ChatArea, Sidebar, TaskSelector, etc.
    layout/            # MainLayout
    modals/            # API key, master password and onboarding modals
    panels/            # Side panels (history, memory, etc.)
    selectors/         # Provider / model / task selectors
    ui/                # GlassCard, RippleButton, Modal, Toast, etc.
  config/              # Task types, prompts, presets, security config
  data/
    agent/             # Agentic loop and tool definitions
    api/               # provider services + UnifiedAiService
    codebase/          # GitHub & Local codebase connectors
    repositories/      # SQLite repositories (Project, Task, Memory)
  domain/
    entities/          # TypeScript models (Project, Task, Memory, Session)
    usecases/          # Business logic (ProjectUseCases, TaskUseCases, etc.)
  hooks/               # Custom hooks (useDatabase, useExecution, useTheme, etc.)
  lib/                 # Core services (database, encryption, export, storage, legacyMigration)
  presentation/        # Context providers (UseCasesContext)
  store/               # Zustand state management
  types/               # Shared TypeScript types
  workers/             # Web workers (SQLite, parsing)
  __tests__/           # Unit, integration, property-based tests
```

**Data flow:** UI -> Zustand Store -> UseCases -> Repositories -> sql.js (WASM SQLite) -> IndexedDB persistence

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + K` | Open command palette |
| `Ctrl/Cmd + Enter` | Execute task |
| `Ctrl + E` | Execute task |
| `Ctrl + Shift + R` | Reset task |
| `Ctrl + Shift + C` | Copy output |
| `Ctrl/Cmd + T` | Toggle theme |
| `Ctrl + /` | Show shortcuts |
| `Escape` | Close modals |

The copy shortcut is deliberately `Ctrl + Shift + C` rather than plain `Ctrl + C`, so native copy is never hijacked.

---

## Testing

```bash
npm run test          # 698 unit/integration tests in 52 files
npm run test:watch    # Watch mode
npm run test:e2e      # 49 Playwright E2E tests in 12 spec files
```

**Test coverage:** utils, database, security, components, tasks, QaAgent, circuit breaker, zip parser, property-based (10k iterations).

---

## Deploy

### GitHub Pages
On pushes to `main`, `.github/workflows/ci.yml` builds the Pages artifact with `VITE_BASE=/drafter/` and publishes it to https://ssrjkk.github.io/drafter/ only after the CI checks pass.

### Vercel / Netlify
Push to GitHub, connect repo, auto-deploy. Build command: `npm run build`, output: `dist/`.

### Docker
```yaml
services:
  drafter:
    build: .
    ports:
      - "3000:80"
    restart: unless-stopped
```

### Self-hosted
```bash
npm run build
# Serve dist/ with any static file server (nginx, Apache, Caddy)
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI | React 19.3, TypeScript 5.7, TailwindCSS 4.3 |
| State | Zustand 5 + immer |
| Database | sql.js 1.15 (SQLite WASM) + IndexedDB |
| PDF | jsPDF 4 |
| Archive | JSZip |
| Virtualization | @tanstack/react-virtual |
| Testing | Vitest, Playwright, @testing-library |
| Build | Vite 8.3, esbuild |
| CI | GitHub Actions (typecheck, lint, test, build, E2E, Lighthouse, Docker) |
| Quality | ESLint 9, Commitlint, Husky, lint-staged |

Bundle and CSS sizes are printed by `npm run build`; `npm run analyze` writes a bundle visualization.

---

## Limits

| Resource | Limit |
|----------|-------|
| Context length | 10,000 characters |
| Rate limit | 10 requests/minute |
| Screenshot upload | 5MB max |
| Session history | 50 entries |

---

## Environment Variables

All optional. The app is fully configurable via the in-app settings modal (API keys, provider, model).

```env
# .env (optional)
VITE_BASE=/drafter/          # base path for the built app (default: /)
TEST_MASTER_PASSWORD=secret  # E2E tests only
```

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make changes (ensure `npm run lint` and `npm run test` pass)
4. Commit with conventional format: `git commit -m 'feat: add amazing feature'`
5. Push and create a Pull Request

### Development

```bash
npm install
npm run dev          # Start dev server
npm run lint         # Check linting
npm run typecheck    # Check types
npm run test         # Run tests
npm run test:e2e     # Run E2E tests
```

---

## License

MIT License. Copyright (c) 2026 ssrjkk. See [LICENSE](LICENSE) for details.

---

## Author

**ssrjkk** — Full-stack Engineer & AI Tooling Developer

- Telegram: [@ssrjkk](https://t.me/ssrjkk)
- GitHub: [ssrjkk](https://github.com/ssrjkk)
- Email: ray013lefe@gmail.com

---

<div align="center">

**Built with care for the QA community.**

</div>


## Installation

```bash
git clone https://github.com/ssrjkk/drafter.git
cd drafter
npm install
```

## Usage

```bash
npm run dev
```

---

**SSRJKK** — [GitHub](https://github.com/ssrjkk) · [Telegram](https://t.me/ssrjkk) · [Projects hub](https://ssrjkk.github.io/) · [Bot catalogue](https://t.me/ssrjkk_bot)

## Security

- [Changelog](CHANGELOG.md)
- [Security](SECURITY.md)
