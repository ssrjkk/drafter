<div align="center">

# Drafter

### AI-Powered QA Assistant

**Генерация тест-планов, анализ кода, написание баг-репортов — на базе 8 AI-провайдеров.**






[Быстрый старт](#быстрый-старт) | [Возможности](#возможности) | [Провайдеры](#ai-провайдеры) | [Деплой](#деплой) | [Контрибьюция](#контрибьюция)

**[English / Английский](README.md)**

## Скриншоты

<a href="https://ssrjkk.github.io/drafter/"><img src="docs/screenshots/app.png" alt="Первый экран Drafter с редактором новой задачи" width="900"/></a>

Интерфейс использует [Onest](https://fontsource.org/fonts/onest) с поддержкой кириллицы. Шрифт загружается из самой сборки. [Тёмная тема](docs/screenshots/review-text.png) · [Подключение с телефона](docs/screenshots/connection-mobile.png).

Живое демо: [ssrjkk.github.io/drafter](https://ssrjkk.github.io/drafter/) — черновик можно начать до выбора типа задачи и подключения API-ключа.

[Сравнение по тексту](docs/screenshots/review-text.png) · [Сравнение по ID](docs/screenshots/review.png). Обычный текст сравнивается по строкам; режим по ID позволяет сопоставлять требования и добавлять заметки QA. Оба работают без модели и ключа.

</div>

---

## Что такое Drafter?

QA-ассистент в браузере, который превращает описания задач в структурированные артефакты: тест-планы, тест-кейсы, код автоматизации, баг-репорты, проверки безопасности и многое другое. Сервер не нужен. Работает целиком в браузере на SQLite (WebAssembly).

**Суть:** Опиши задачу, выбери тип, получи готовый QA-артефакт.

<div align="center">

```
+----------------------------------------------------------+
|                                                          |
|   "Страница логина с валидацией формы email               |
|    и пароля, поддержка OAuth через Google.                |
|    Напиши тест-кейсы."                                   |
|                                                          |
|   Задача: Test Cases                                     |
|                                                          |
|   -> Execute                                             |
|                                                          |
|   +------------------------------------------+           |
|   | Test Case: TC-LOGIN-001                  |           |
|   | Title: Валидный логин email + пароль      |           |
|   | Steps: 1. Перейти на /login              |           |
|   |   2. Ввести валидный email               |           |
|   |   3. Ввести валидный пароль              |           |
|   |   4. Нажать "Войти"                      |           |
|   | Expected: Редирект на дашборд            |           |
|   | Priority: P0  |  Type: Functional        |           |
|   +------------------------------------------+           |
|                                                          |
+----------------------------------------------------------+
```

</div>

---

## О проекте

Drafter — QA-ассистент в браузере без сервера, который генерирует профессиональные QA-артефакты из описаний задач. Подключается к 8 AI-провайдерам, выполняет агентный цикл с анализом кодовой базы и хранит всё локально через SQLite WASM. Создан для QA-инженеров, которым нужны быстрые структурированные результаты без выхода из браузера.

- **Живое демо:** https://ssrjkk.github.io/drafter/
- **Репозиторий:** https://github.com/ssrjkk/drafter

### Переименование из QA Copilot

Ранее проект назывался **QA Copilot** (репозиторий `ssrjkk/qa-helper`). Переименование изменило все идентификаторы хранилища, поэтому при первом запуске после обновления `src/lib/legacyMigration.ts` копирует старые ключи localStorage (`qa-copilot-*`, `qa-helper-*`) и старые базы IndexedDB (`qa-helper-db`, `qa-copilot-keys`) в новые имена `drafter-*`, а `src/lib/keyManagement.ts` обновляет старый verify-токен мастер-пароля. Существующие установки сохраняют данные, API-ключ и мастер-пароль.

---

## Быстрый старт

**3 шага до первого результата:**

```bash
git clone https://github.com/ssrjkk/drafter.git
cd drafter
npm install && npm run dev
```

Открой `http://localhost:5173`, введи API-ключ, выбери тип задачи, опиши контекст и нажми Execute.

> **Нет API-ключа?** Открой [демо](https://ssrjkk.github.io/drafter/) и попробуй локальное сравнение требований. Для AI-генерации нужен ключ выбранного провайдера; проверь его актуальные тарифы и лимиты.
>
> **Оцениваете Drafter в QA-команде?** Начните с [руководства по пилоту](docs/team-pilot.md): сравните требования на синтетических данных и измерьте трудозатраты до подключения AI.

<details>
<summary><b>Docker</b></summary>

```bash
docker compose up -d
# Открой http://localhost:3000
```

Образ собирается в несколько этапов (стадия сборки на Node -> рантайм на Caddy). Caddy пересобирается с модулем `github.com/mholt/caddy-ratelimit`, потому что Caddyfile использует директиву `rate_limit`, а образ содержит `HEALTHCHECK`.
</details>

<details>
<summary><b>Production-сборка</b></summary>

```bash
npm run build     # папка dist/
npm run preview   # предпросмотр локально
```

`npm run build` печатает размеры бандла и CSS; `npm run analyze` создаёт визуализацию бандла.
</details>

---

## Возможности

[Режим «Фокус»](docs/screenshots/focus-mode.png) скрывает панель проектов, не закрывая задачу. Нажмите название проекта, чтобы вернуть панель.

В верхней строке видно, где открыт черновик, а по названию можно перейти к проектам и инструментам. Личный и проектные черновики сохраняются отдельно. [Переключение на телефоне](docs/screenshots/project-mobile.png).

В черновике баг-репорта отдельно видны фактическое и ожидаемое поведение, шаги и вопросы. Можно скопировать отчёт для трекера или открыть исходный ответ модели. [Пример баг-репорта](docs/screenshots/bug-report.png).

В новых результатах «Тест-кейсов» можно искать по ID и тексту, раскрывать проверки и копировать их по одной. Исходный ответ модели всегда доступен. Старые или неполные ответы показываются обычным текстом. Тест-кейс ссылается только на уникальное явное требование, например `R2: ...`. После изменения черновика предыдущий результат показывает старую строку и не ведёт к новой версии. [На компьютере](docs/screenshots/test-cases.png) · [На телефоне](docs/screenshots/test-cases-mobile.png).

<table>
<tr>
<td width="50%">

### 17 типов задач

**Generate** — Тест-планы, Тест-кейсы, Код автоматизации, API-тесты, Нагрузочные тесты, Мобильные тесты, AI-тесты

**Analyze** — Анализ требований, Observability, Метрики качества

**Review** — Баг-репорты, Ревью кода, Анализ скриншотов

**Setup** — Проверка безопасности, CI/CD, Чеклисты, Контрактные тесты

</td>
<td width="50%">

### Умные функции

- **Стриминг ответов** — вывод в реальном времени
- **Структурная память** — хранит справочные записи проекта; нужные записи можно добавить в описание задачи
- **Пресеты контекста** — готовые шаблоны для E2E, Unit, API, Mobile тестирования
- **Режим агента** — многошаговое рассуждение для сложных задач
- **Выбор провайдера и модели** — переключение между 8 AI-провайдерами и их моделями на лету
- **Горячие клавиши** — Ctrl+/ для справки по горячим клавишам, Ctrl+K для командной палитры
- **Экспорт** — Markdown, PDF, JSON, CSV, TXT
- **История сессий** — виртуализированный список, поиск, загрузка прошлых сессий

</td>
</tr>
<tr>
<td>

### Рабочие черновики и резервные копии

- **Сравнение требований** сопоставляет явные ID между двумя версиями, показывает изменения и сохраняет QA-заметки. Встроенный пример не требует ключа и не обращается к AI.
- Текстовый черновик хранится в браузере отдельно для каждого проекта и задачи. Без проекта результат остаётся в личном черновике и не добавляется в историю. Изображения остаются только в текущей вкладке.
- **Копия проекта** восстанавливает заметки, структурированную память и сохранённую историю в новом проекте. В файл не входят черновики, изображения и ключи. Снимок в браузере не является переносимой копией.
- При генерации задача и поддерживаемые вложения отправляются выбранному провайдеру. Ключ хранится в текущей вкладке, если не включено сохранение с мастер-паролем. Экспорт результата по умолчанию не включает исходный ввод.

## Безопасность

- AES-256-GCM шифрование API-ключей (PBKDF2, 100k итераций)
- XSS-санитизация всего ввода
- Параметризованные SQL-запросы
- Rate limiting (10 запросов/мин)
- Content Security Policy заголовки
- Защита мастер-паролем

</td>
<td>

### Developer Experience

- **698 тестов** в 52 файлах (unit, integration, property-based)
- **49 E2E тестов** в 12 spec-файлах (Playwright)
- **Lighthouse CI** в GitHub Actions
- Pre-commit хуки (eslint, lint-staged)
- Commitlint с conventional commits
- Строгий TypeScript + ESLint ноль предупреждений

</td>
</tr>
</table>

---

## AI-провайдеры

Drafter поддерживает **8 провайдеров** с единым интерфейсом. Для каждого провайдера нужен свой ключ. Модели различаются доступностью, лимитами и поддержкой изображений.

| Провайдер | Модель по умолчанию | Официальный каталог |
|---|---|---|
| **Claude** | `claude-sonnet-5-5` | [Claude](https://platform.claude.com/docs/en/models/overview?trk=feed_main-feed-card_feed-article-content) |
| **OpenAI** | `gpt-6.2-sol` | [OpenAI](https://developers.openai.com/api/docs/models) |
| **Gemini** | `gemini-4-hydrogen` | [Gemini](https://aistudio.google.com/docs/models) |
| **Groq** | `openai/gpt-oss-120b` | [Groq](https://console.groq.com/docs/models) |
| **OpenRouter** | `openrouter/free` | [OpenRouter](https://openrouter.ai/collections/free-models) |
| **DeepSeek** | `deepseek-flash` | [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) |
| **Together AI** | `Qwen/Qwen3.8-Flash` | [Together AI](https://docs.together.ai/docs/serverless/models) |
| **Novita AI** | `qwen/qwen4-max` | [Novita AI](https://novita.ai/models/model-detail/qwen-qwen4-max) |

[Источники и пометки о совместимости, сверено 10.12.2026](docs/provider-catalog.md).

---

## Архитектура

```
src/
  components/
    chat/              # Рендеринг сообщений чата
    features/          # Панели приложения: ChatArea, Sidebar, TaskSelector и т.д.
    layout/            # MainLayout
    modals/            # Модалки API-ключа, мастер-пароля, онбординга
    panels/            # Боковые панели (история, память и т.д.)
    selectors/         # Селекторы провайдера / модели / задачи
    ui/                # GlassCard, RippleButton, Modal, Toast и т.д.
  config/              # Типы задач, промпты, пресеты, конфигурация безопасности
  data/
    agent/             # Агентный цикл и определения инструментов
    api/               # 9 сервисов AI-провайдеров + UnifiedAiService
    codebase/          # Подключение GitHub и локального кода
    repositories/      # Репозитории SQLite (Project, Task, Memory)
  domain/
    entities/          # TypeScript-модели (Project, Task, Memory, Session)
    usecases/          # Бизнес-логика (ProjectUseCases, TaskUseCases и т.д.)
  hooks/               # Кастомные хуки (useDatabase, useExecution, useTheme и т.д.)
  lib/                 # Ядро (database, encryption, export, storage, legacyMigration)
  presentation/        # Контекст-провайдеры (UseCasesContext)
  store/               # Состояние (Zustand)
  types/               # Общие TypeScript-типы
  workers/             # Web workers (SQLite, парсинг)
  __tests__/           # Unit, integration, property-based тесты
```

**Поток данных:** UI -> Zustand Store -> UseCases -> Repositories -> sql.js (WASM SQLite) -> IndexedDB

---

## Горячие клавиши

| Комбинация | Действие |
|-----------|----------|
| `Ctrl/Cmd + K` | Открыть командную палитру |
| `Ctrl/Cmd + Enter` | Выполнить задачу |
| `Ctrl + E` | Выполнить задачу |
| `Ctrl + Shift + R` | Сбросить задачу |
| `Ctrl + Shift + C` | Копировать вывод |
| `Ctrl/Cmd + T` | Переключить тему |
| `Ctrl + /` | Показать горячие клавиши |
| `Escape` | Закрыть модалки |

Комбинация копирования намеренно `Ctrl + Shift + C`, а не обычная `Ctrl + C`, чтобы никогда не перехватывать нативное копирование.

---

## Тестирование

```bash
npm run test          # 698 unit/integration тестов в 52 файлах
npm run test:watch    # Watch mode
npm run test:e2e      # 49 Playwright E2E тестов в 12 spec-файлах
```

**Покрытие:** утилиты, база данных, безопасность, компоненты, задачи, QaAgent, circuit breaker, zip-парсер, property-based (10k итераций).

---

## Деплой

### GitHub Pages
При пуше в `main` файл `.github/workflows/ci.yml` собирает артефакт Pages с `VITE_BASE=/drafter/` и публикует его на https://ssrjkk.github.io/drafter/ только после успешного прохождения проверок CI.

### Vercel / Netlify
Пуш в GitHub, подключаешь репо, автодеплой. Build command: `npm run build`, output: `dist/`.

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
# Обслуживай dist/ любым статическим сервером (nginx, Apache, Caddy)
```

---

## Технологический стек

| Слой | Технология |
|------|-----------|
| UI | React 19.3, TypeScript 5.7, TailwindCSS 4.3 |
| Состояние | Zustand 5 + immer |
| База данных | sql.js 1.15 (SQLite WASM) + IndexedDB |
| PDF | jsPDF 4 |
| Архивы | JSZip |
| Виртуализация | @tanstack/react-virtual |
| Тестирование | Vitest, Playwright, @testing-library |
| Сборка | Vite 8.3, esbuild |
| CI | GitHub Actions (typecheck, lint, test, build, E2E, Lighthouse, Docker) |
| Качество | ESLint 9, Commitlint, Husky, lint-staged |

Размеры бандла и CSS печатает `npm run build`; `npm run analyze` создаёт визуализацию бандла.

---

## Лимиты

| Ресурс | Лимит |
|--------|-------|
| Длина контекста | 10,000 символов |
| Rate limit | 10 запросов/минуту |
| Загрузка скриншотов | 5MB максимум |
| История сессий | 50 записей |

---

## Переменные окружения

Все опциональные. Приложение полностью настраивается через модалку настроек (API-ключи, провайдер, модель).

```env
# .env (опционально)
VITE_BASE=/drafter/          # базовый путь для собранного приложения (по умолчанию: /)
TEST_MASTER_PASSWORD=secret  # только для E2E тестов
```

---

## Контрибьюция

1. Форкни репозиторий
2. Создай ветку: `git checkout -b feature/amazing-feature`
3. Вноси изменения (убедись что `npm run lint` и `npm run test` проходят)
4. Коммить по conventional format: `git commit -m 'feat: add amazing feature'`
5. Пушь и создай Pull Request

### Разработка

```bash
npm install
npm run dev          # Запуск dev-сервера
npm run lint         # Проверка линтинга
npm run typecheck    # Проверка типов
npm run test         # Запуск тестов
npm run test:e2e     # Запуск E2E тестов
```

---

## Лицензия

MIT License. Copyright (c) 2026 ssrjkk. Подробности в [LICENSE](LICENSE).

---

## Автор

**ssrjkk** — QA Engineer & Software Developer

- Telegram: [@ssrjkk](https://t.me/ssrjkk)
- GitHub: [ssrjkk](https://github.com/ssrjkk)
- Email: ray013lefe@gmail.com

---

<div align="center">

**Создано с заботой для QA-сообщества.**

</div>

## Установка

```bash
git clone https://github.com/ssrjkk/drafter.git
cd drafter
npm install
```

## Использование

```bash
npm run dev
```

## Безопасность

- [Changelog](CHANGELOG.md)
- [Security](SECURITY.md)
