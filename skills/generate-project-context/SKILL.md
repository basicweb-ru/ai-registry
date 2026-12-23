---
name: generate-project-context
description: Генерирует GIGACODE.md — компактный файл контекста проекта для AI-агентов. Использовать при инициализации нового проекта, при переходе на новый проект, когда нужно быстро понять стек и структуру кодовой базы. Срабатывает при запросах типа «сгенерируй контекст проекта», «создай GIGACODE.md», «документируй проект для AI», «what's this project about», «generate project context». Включает анализ стека технологий, структурных паттернов, конфигурационных файлов, соглашений проекта и ключевых зависимостей.
---

# Генерация контекста проекта (GIGACODE.md)

Создаёт компактный, но полный файл GIGACODE.md, который даёт AI-агенту представление о проекте, его стеке, структуре и соглашениях.

## Цель

GIGACODE.md — это первый файл, который читает AI-агент при входе в проект. Он должен ответить на вопросы:
- Что это за проект?
- На чём написан?
- Как устроен?
- Какие соглашения соблюдаются?
- Что важно знать перед началом работы?

## Порядок действий

### 1. Определить корень проекта

- Найти корень проекта — каталог, содержащий `.git`, `package.json`, `Cargo.toml`, `pyproject.toml` или аналог.
- Если пользователь указал конкретный путь — использовать его.
- Иначе — искать от текущей рабочей директории вверх.

### 2. Сканировать структуру каталога

- Вызвать `list_directory` для корня (без `ignore` параметров).
- Вызвать `glob` для расширенных паттернов (см. ниже).
- Запомнить все файлы и каталоги первого уровня.

### 3. Эвристика определения стека

Определить технологический стек на основе обнаруженных файлов:

**Frontend:**
- `package.json` — фреймворк (React, Vue, Angular, Svelte), bundler (Vite, Webpack, Rollup)
- `tsconfig.json` — TypeScript
- `next.config.*` — Next.js
- `nuxt.config.*` — Nuxt
- `svelte.config.*` — Svelte
- `angular.json` — Angular
- `tailwind.config.*` — Tailwind CSS

**Backend:**
- `requirements.txt`, `pyproject.toml`, `Pipfile` — Python (пакеты → фреймворк: FastAPI, Django, Flask)
- `Cargo.toml` — Rust
- `pom.xml`, `build.gradle`, `build.gradle.kts` — Java/Kotlin (Maven/Gradle)
- `go.mod` — Go
- `Gemfile` — Ruby
- `csproj`, `sln` — .NET

**База данных:**
- `docker-compose.yml` / `docker-compose.yaml` — сервисы (PostgreSQL, MySQL, Redis, MongoDB)
- `.env.example`, `sample.env` — переменные окружения
- `prisma/`, `migrations/`, `db/migrate/` — ORM / миграции
- `alembic.ini` — Alembic (Python)

**Инфраструктура:**
- `Dockerfile`, `Dockerfile.*` — контейнеризация
- `.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile` — CI/CD
- `Makefile`, `justfile` — Make / Just
- `.sentryclirc` — Sentry

**Качество кода:**
- `eslint.*`, `.eslintrc*` — ESLint
- `prettier.*`, `.prettierrc*` — Prettier
- `ruff.toml`, `.ruff.toml`, `pyproject.toml` (ruff section) — Ruff
- `mypy.ini`, `.mypy.ini` — mypy
- `biome.json`, `.biomerc` — Biome
- `kotlin*, `detekt.yml` — Detekt

**Тесты:**
- `jest.config.*`, `vitest.config.*`, `vitest.workspace.*` — Jest / Vitest
- `playwright.config.*` — Playwright E2E
- `pytest.ini`, `conftest.py` — pytest
- `karma.conf.js` — Karma
- `cypress.*` — Cypress

**Сборка:**
- `webpack.config.*` — Webpack
- `vite.config.*` — Vite
- `rollup.config.*` — Rollup
- `esbuild.*` — esbuild
- `turbo.json`, `nrwl* — Turborepo / pnpm
- `lerna.json` — Lerna

**Форматирование:**
- `.prettierrc*`, `prettier.config.*` — Prettier
- `.editorconfig` — EditorConfig
- `biome.json` — Biome (lint + format)

**Логирование и мониторинг:**
- `.sentryclirc` — Sentry

**Соглашения:**
- `README.md` — описание проекта, команды, архитектура
- `.gitignore` — игнорируемые паттерны
- `LICENSE` — лицензия
- `CONTRIBUTING.md` — гайд по контрибьюту
- `.husky/` — хуки Git
- `commitlint.config.*` — Commitlint

### 4. Считать ключевые файлы

Прочитать **только релевантные** файлы, найденные на шаге 3:
- `README.md` — описание проекта
- `package.json` — зависимости, скрипты, фреймворк
- `requirements.txt` / `pyproject.toml` — Python-зависимости
- `Cargo.toml` — Rust-зависимости
- `go.mod` — Go-зависимости
- `.gitignore` — игнорируемые паттерны
- `Dockerfile` — контейнеризация
- `docker-compose.yml` — сервисы
- `Makefile` — команды
- `.editorconfig` — стандарты редактора
- `LICENSE` — лицензия

**ВАЖНО:** Не читать код. Читать только конфигурационные файлы и документацию.

### 5. Сгенерировать GIGACODE.md

Создать файл с этой структурой:

```markdown
# Project Context: <Название проекта>

## Overview

Краткое описание проекта (1-3 предложения) на основе README или package.json/description.
Если README не найден — написать: "Проект инициализирован, требуется дополнительный контекст."

## Project Structure

```
<отрывок tree-подобной структуры первого уровня>
```

Показать только каталоги и ключевые файлы первого уровня. Опустить `node_modules`, `dist`, `.git`, `build`.

## Stack

### Backend
- Python 3.11+ с FastAPI (определяется по `pyproject.toml` и `requirements.txt`)
- SQLAlchemy 2.0 с Alembic для миграций

### Frontend
- React 18 с TypeScript и Vite
- Tailwind CSS для стилизации

### Database
- PostgreSQL (определяется по `docker-compose.yml`)
- Flyway для миграций

### Infrastructure
- Docker и docker-compose для локальной разработки
- GitHub Actions для CI/CD

## Конвенции

### Код
- **Форматирование:** Prettier (JSON), Black (Python), ktfmt (Kotlin)
- **Линтинг:** ESLint (JS/TS), Ruff (Python), Detekt (Kotlin)
- **Коммиты:** Conventional Commits с commitlint
- **Тесты:** Vitest (JS/TS), pytest (Python)

### Скрипты
```bash
npm run dev       # Запуск dev-сервера
npm run test      # Запуск тестов
npm run lint      # Запуск линтинга
```

## Архитектура

Описать высокоуровневую архитектуру на основе:
- Структуры каталогов (monorepo? многослойная? plugin-based?)
- Конфигурационных файлов (Turbo — монорепозиторий)
- README.md описания архитектуры

Если архитектура не ясна — написать: "Архитектура не документирована, требуется изучение кодовой базы."

## AI-агенты

Перечислить ключевые файлы, которые AI-агент должен знать:

### Конфигурационные файлы
- `package.json` — зависимости и скрипты
- `tsconfig.json` — настройки TypeScript
- `.github/workflows/*.yml` — CI/CD pipeline

### Документация
- `README.md` — общее описание проекта
- `docs/architecture.md` — архитектурное описание (если существует)

### Важные файлы
- `.gitignore` — игнорируемые паттерны
- `Dockerfile` — контейнеризация
- `docker-compose.yml` — сервисы
```

### 6. Сохранить

- Записать файл как `<project-root>/GIGACODE.md`.
- Не перезаписывать, если файл уже существует — сообщить пользователю: "GIGACODE.md уже существует. Хотите перезаписать?"

### 7. Отчитаться

Написать пользователю:
- Путь к созданному файлу
- Краткое резюме: что определено (стек, структура, конвенции)
- Что определено не ясно (если есть)

## Советы по написанию

- Быть конкретным: вместо "Python-фреймворк" написать "FastAPI 0.104+"
- Указывать версии: "React 18", "TypeScript 5.3", "Tailwind CSS 3.3"
- Ссылаться на файлы: "Определяется по `pyproject.toml`"
- Если информация не найдена — честно писать "не определено", а не придумывать
- Упоминать только то, что подтверждено файлами, а не догадками
