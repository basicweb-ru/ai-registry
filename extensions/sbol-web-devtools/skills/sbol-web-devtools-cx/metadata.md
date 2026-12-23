# metadata

В SBOL Web DevTools команда [`/sbol-web-devtools-cx`](./SKILL.md) использует PDLC-гейт 1.1. Для неполного прогона отчёт показывает причину остановки и охват. Сбой инструмента сам по себе не определяет решение о выпуске.

> Архивная справка исходного скилла Sberbro. Настройки этой поставки и способы запуска описаны в [README](../../README.md).

- **Название:** devtools-cx (до версии 1.6.0 назывался `cx`)
- **Автор:** Илья Криницын (по материалам CJXplorer)
- **Версия:** 1.6.0
- **Описание:** Доказательная CX-оценка клиентского пути (Customer Journey) веб-приложения в live-браузере. Промпт-фреймворк, переносящий канонический пайплайн CJXplorer (5 универсальных + 4 условных критериальных блока, 23 линзы B1–B6, 70+ дефект-кодов, 4-зонная severity) в инструкции для GigaCode. Композиция со скиллом `devtools` — live-захват экранов через Chrome DevTools MCP. Включает PDLC-гейт (release-decision: go/fix/block/stop).
- **Применимость:** UX/CX-аудит, юзабилити-ревью, эвристическая оценка интерфейса (Nielsen H1–H10, WCAG визуально, платформенные гайды), эвристика пути conversion/retention/informational/service, экспресс-аудит новой фичи перед релизом, ретроспектива конкурентного продукта, **входной UX-гейт в Product Development Lifecycle**.
- **Использование:** Установить расширение `sberbro-devtools`, затем `/extensions install <путь>`. Скилл **ручной** (`disable-model-invocation: true`): GigaCode не подгружает его автоматически, запускать нужно командой по имени скилла или через панель `/skills`:
  - `/devtools-cx <url> сценарий=оформление кредита аудитория=affluent max_screens=20`
  - `/devtools-cx https://app.example.com/register journey_type=conversion audience=mass`
  - `/devtools-cx <url> max_screens=15` (остальные поля уточнит одним вопросом перед стартом)

  Скилл сам подбирает профиль, идёт по сценарию через devtools MCP и выдаёт структурированный отчёт в `./cx-evals/runs/<run_id>/` с явным PDLC-решением (go/fix/block/stop). Ручной режим выбран потому, что прогон долгий и тяжёлый (до 20–40 экранов, сотни вызовов MCP) — автоматическая активация по ключевым словам приводила к незазапрошенным прогонам.
- **Зависимости:** скилл `devtools` (MCP `devtools`); для v1 — только zero-code, без своего MCP-сервера. Сборка `report.html`/`report.mhtml` на стадии 6 — через CLI-скрипт `pack_report` из workspace-репозитория (`node "$(pwd)/scripts/pack_report.mjs" --build <run_dir>`). Пути `~/.gigacode/extensions/...` для shell-команд использовать нельзя (корпоративная политика блокирует shell-доступ туда); брать скрипты из рабочей директории проекта.
- **Профили:** `banking-credit` (с обязательным autofill-проходом), `retail-ecom`, `b2b-saas`. Fallback — `universal` (см. `references/rubric.md`).
- **Справочные материалы:** `references/rubric.md` (5+4 блока), `references/claim-types.md` (7 типов), `references/lenses.md` (23 линзы B1–B6), `references/defect-codes.md` (70+ кодов с зонами), `references/pdlc-gate.md` (release-решение).
- **Эксперимент:** В рамках экспертимента переносится проверенный пайплайн CJXplorer (`services/cjxplorer-core/src/eval_*`) в zero-code форму. Потеря: детерминированный V3-gate заменён LLM-инструкциями (менее надёжно, но zero-code). Выигрыш: CX-оценка запускается из любой GigaCode-сессии без поднятия отдельного бэкенда, встраивается как PDLC-гейт. Для продакшен-критичных сценариев рекомендуется v2 с отдельным MCP-сервером, вызывающим CJXplorer backend.

## Changelog

### 1.6.0 (2026-09-14)

- **Скилл переименован: `cx` → `devtools-cx`.** Каталог `skills/cx/` → `skills/devtools-cx/`, обновлены `name` в frontmatter и все ссылки в расширении (`README.md`, `metadata.md`, `security-report.md`, тексты ошибок `scripts/pack_report.mjs`). Прежнее имя больше не доступно: `/cx` и автозагрузка по старому описанию не работают.
- **Ручной режим: `disable-model-invocation: true`.** Скилл убран из списка доступных модели — автоматическая инвокация исключена, прогон запускается только человеком через `/devtools-cx <args>` или панель `/skills`. Причина: тяжёлый прогон (до 20–40 экранов) запускался по смежным запросам про «проверь форму / найди проблемы», что стоило десятков минут на незапланированный аудит.
- **`description` переписан на русский и сокращён ~вдвое** (с ~790 знаков). Модель его не читает, поэтому описание теперь описывает скилл для человека в списке `/skills`: что делает, как вызвать, почему не авто.
- **Убран механизм префикса.** `metadata.invocation_prefix: ["cx:", "CX:"]` удалён вместе с секциями про «гарантированную инвокацию по префиксу» и «авто-детект по триггерным фразам»: при `disable-model-invocation: true` модель не видит описание, а значит префикс в тексте сообщения ничего не активирует. Единственный вызов — slash-команда.
- **Исправлен способ вызова в инструкциях.** `/skills <имя>` более не запускает скилл (открывает панель) — во всех файлах вызов описан как `/devtools-cx`.
- Обновлены: `SKILL.md`, `metadata.md`, `security-report.md`, `references/claim-types.md`, `references/pdlc-gate.md`, `profiles/b2b-saas.md`, внешние `README.md`, `metadata.md`, `security-report.md`, `scripts/pack_report.mjs`.

### 1.5.2 (2026-08-19)

- **`run_id` генеруется без `gen-run-id.sh`.** Промпт-инструкции больше не ссылаются на shell-скрипт из `~/.gigacode/extensions/...` (корпоративная политика блокирует shell-доступ туда, было `denied: protected path`). Теперь — только `uuidgen | tr 'A-Z' 'a-z'` + `date '+%Y-%m-%d_%H-%M-%S'` + `mkdir -p`, с обязательной UUID-валидацией и fail-fast на slug-имена (`audit-...`).
- **Убран нерабочий fallback `python3 -c`** для UUID (в корпоративном режиме inline-interpreter заблокирован: `denied: Inline interpreter execution`).
- **`report.html`/`report.mhtml` собираются ТОЛЬКО через `pack_report`** из workspace-репозитория (`$(pwd)/scripts/pack_report.mjs`); разделы про «встраивание base64 вручную» в `06-report-shape.md` переведены в статус ссылочной спецификации + добавлен явный запрет `cat … | base64 | tr`. Если `pack_report` не запускается — выдаётся `report.json`+`report.md` без ручного HTML.
- **Правило о фиктивных данных**: в формы на публичных сайтах вводить только заведомо несуществующие тестовые значения (телефон `+7 (000) 000-00-00`, email `test@example.com`), без реального ПДн. Добавлено в `00-system-analyst.md` (Правило 6) и «Запреты» в `06-report-shape.md`.
- Обновлены: `SKILL.md`, `metadata.md`, `prompts/00`, `prompts/02`, `prompts/06`, `references/run-id.md`.

### 1.5.1 (2026-08-19)

- **Исправлен shell-доступ к скриптам `gen-run-id.sh` / `pack_report.mjs`.** Раньше инструкции подставляли `<extensionPath>`, который GigaCode резолвил в установочный путь `~/.gigacode/extensions/...`; корпоративная политика **блокирует `run_shell_command` по этому пути**, из-за чего стадии 2 и 6 падали (`gen-run-id.sh` и `pack_report` denied), а агент зависал в «thinking» вплоть до `Request cancelled`.
  - Теперь shell-вызовы используют `<EXTENSION_SRC>` — абсолютный путь к **исходникам расширения в рабочей области** (там, где лежат `skills/devtools-cx/references/gen-run-id.sh` и `scripts/pack_report.mjs`).
  - Чтение скилла через ReadFile/Glob из `~/.gigacode/extensions/...` по-прежнему работает; блокируется только **исполнение** shell-команд из этого пути.
  - Обновлены: `SKILL.md`, `metadata.md`, `prompts/02-discover-screen.md`, `prompts/06-report-shape.md`. Правило определения `<EXTENSION_SRC>` — в `prompts/02-discover-screen.md` → «Шаг 0».

### 1.5.0 (2026-08-19)

- **Формат пути прогона переведён на `<uuid>-YYYY-MM-DD_HH-MM-SS`.** Раньше — `cx-evals/run-<n>/` (монотонный счётчик); теперь — `cx-evals/runs/<uuidv4>-YYYY-MM-DD_HH-MM-SS/`. Все артефакты (`report.json/md/html/mhtml`, `screens/`) пишутся внутрь этой подпапки.
  - Преимущества: (1) параллельные прогоны не перетирают друг друга; (2) `ls cx-evals/runs/` сортируется хронологически (= таймлайн); (3) имя безопасно для shell/URL/CI — только `[0-9a-f-]`.
  - `run_id` генерируется один раз на старте стадии 6 (см. `prompts/06-report-shape.md` → «Шаги сохранения», шаг 1) — кросс-платформенной shell-командой `uuid="$(node -e 'console.log(crypto.randomUUID())')"` + `ts="$(date +%Y-%m-%d_%H-%M-%S)"`.
  - `meta.run_id` в `report.json` = полное имя папки (`<uuid>-<дата>_<время>`, без префикса `cx-evals/runs/`).
  - Если пользователь явно передал `input.run_id` — используется он (обратная совместимость).
  - `SKILL.md` (входной контракт + структура выхода), `prompts/02-discover-screen.md` (путь скриншотов), `prompts/06-report-shape.md` (вся секция «Сохранение артефактов») и `examples/*` обновлены под новый формат.
  - Существующая папка `cx-evals/run-1/` (smoke-test артефакты из 1.4.0) оставлена как legacy, новые прогоны идут в `cx-evals/runs/`.

### 1.4.0 (2026-08-19)

- **`pack_report` переведён из MCP-сервера в чистый CLI.** Сборка `report.html`/`report.mhtml` теперь детерминированно выполняется shell-командой `node "<extensionPath>/scripts/pack_report.mjs" --build "<абс. путь к run-<id>>"`, а не через MCP-инструмент `mcp__cxreport__pack_report`.
  - Причина: локальный stdio MCP-сервер `cxreport` уходил в OAuth-флоу (для stdio невозможен) и блокировал стадию 6. Скрипт фактически вызывался как CLI — теперь это задекларировано корректно.
  - Скрипт перенесён в `scripts/`; MCP-регистрация (`cxreport`) и allow-запись удалены из манифеста расширения.
  - `prompts/02` и `06` обновлены: вызывать `pack_report` через shell, не встраивать base64 вручную.

### 1.3.0 (2026-08-18)

- **Добавлен MCP-сервер `cxreport`** (инструмент `pack_report`) — детерминированная сборка самодостаточных отчётов из `report.json` + `screens/`:
  - `report.html` — base64-картинки встроены (`data:image/png;base64,…`), один файл, открывается в браузере;
  - `report.mhtml` — MIME/Multipart, картинки как `cid:`-части;
  - `report.md` — переписывается с привязкой скриншотов `![screen N](screens/screen_0N.png)` к каждой находке.
- **Скриншоты сопоставляются по номеру экрана** (не только по `screen_image`), поэтому даже если агент не проставил `screen_image`, сборщик сам привяжет `screens/screen_0N.png`.
- Запрещено писать скриншоты на верхнем уровне `cx-evals/` — всё ВНУТРЬ `run-<id>/screens/` (исправляет лишний `cx-evals/screens/`).
- `gigacode-extension.json`: добавлен `mcpServers.cxreport` (type: stdio). `.gigacode/settings.json` — до `allow` добавлен `mcp__cxreport__pack_report`.
- `prompts/02` и `06` обновлены (жёсткая привязка к `run-<id>/screens/`, вызов `pack_report` на стадии 6).

### 1.2.0 (2026-08-18)

- **Выход реструктурирован под CJXplorer:** каждый прогон сохраняет артефакты в **свою подпапку `cx-evals/run-<id>/`** (уникальный ID прогона), чтобы прогоны не перетирали друг друга.
- **Скриншоты связаны с находками:** на стадии 2 каждый снятый экран сохраняется как `screens/screen_<N>.png`, а в `evidence` находок и в `report.md`/`report.html` проставляется привязка к нужному скриншоту.
- **Самодостаточные отчёты `report.html` и `report.mhtml`:** все картинки встроены как base64 (`data:` или `cid:` MIME-часть); файл можно передать любому пользователю, без папки `screens/`. Структура HTML — по мотивам CJXplorer (`report_pdf.py`/`pdf.css`): обложка, PDLC-решение, сводка, карточки находок, гипотезы, профиль/методология.
- Имена артефактов: `report.json`, `report.md`, `report.html`, `report.mhtml` (внутри `run-<id>/`).
- Новые опции входа: `output_dir`, `output_html`, `output_mhtml`, `run_id`.
- `prompts/02/03/06` и `SKILL.md` обновлены под новую структуру, base64-встраивание и MIME/Multipart.

### 1.1.1 (2026-08-18)

- **Детекция тупика/цикла** добавлена в `prompts/02-discover-screen.md`: при повторяющемся действии (≥2 раза без смены экрана) или неразрешимом барьере (QR, push/SMS-код, CAPTCHA, внешний канал) скилл **останавливается** вместо зацикливания. Фиксируется блокер `CP-19`/`CP-13` (red, `cross_path.no_deadend`), `ledger_complete = false`, выдаётся неполный отчёт с PDLC `block`.
- `prompts/06-report-shape.md`: добавлен отдельный пункт «Что не оценивалось» для случая остановки на тупике.
- `SKILL.md`: в «Ограничения v1» добавлено описание встроенной детекции тупика.
- `extensions/sberbro-devtools/.gigacode/settings.json`: расширен allow-list для всех инструментов MCP `devtools`, необходимых скиллу `devtools-cx` для автономной навигации (навигация, snapshot, screenshot, fill/type, console, network, performance). Это убирает запросы подтверждения на каждое действие.

### 1.1.0 (2026-08-18)

- **Methodology alignment с CJXplorer:**
  - Критериальная модель: 12 плоских критериев → 5 универсальных + 4 условных блока (`references/rubric.md`).
  - Severity: 3 уровня (crit/mid/info) → 4 зоны (black/red/yellow/green), включая стоп-кран.
  - Справочник 70+ именованных дефектов (`references/defect-codes.md`) — при совпадении severity берётся из каталога.
  - Справочник 23 линз в 6 семействах B1–B6 (`references/lenses.md`) как эвристический помощник.
- **PDLC-гейт:** автоматическое release-решение `go`/`fix`/`block`/`stop` по результатам оценки (`references/pdlc-gate.md`). Выходит в `report.json → meta.pdlc` и в шапку `report.md`/`report.html`.
- **Обязательный autofill-проход** для профиля `banking-credit` (`prompts/02-discover-screen.md`). Без него находки про предзаполнение — гипотезы.
- **Профили обновлены:** fallback `banking-base` → `universal` (не существовал); добавлены секции `Обязательные проходы` и `PDLC-модификаторы`.
- **Выход:** фиксированный подкаталог `./cx-evals/` (раньше — текущая директория). Поддержка `output_dir` для override.
- **Промпты обновлены:** все 7 стадий (00–06) используют 4-зонную severity, ссылки на новые справочники, явный PDLC-блок в финальном отчёте.
- **SKILL.md:** исправлены ссылки `*.yaml` → `*.md`; добавлены секции «PDLC-интеграция», «Связанные скиллы», «Как добавить новый критерий / профиль / дефект».

### 1.0.0 (2026-08-18)

- Первая публичная версия: 7-стадийный промпт-пайплайн (system-analyst → context-parse → discover-screen → evidence-gate → consolidate → editorial → report-shape).
- 5 иммутабельных правил (evidence, claim-types, counter-evidence, proof≠copy, safety).
- 3 профиля (banking-credit, retail-ecom, b2b-saas).
- 3-уровневая severity (crit/mid/info).
- Выход: JSON+MD с фиксированными именами.
- Hard dependency на скилл `devtools`.
