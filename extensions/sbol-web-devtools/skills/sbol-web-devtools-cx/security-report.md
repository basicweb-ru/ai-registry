# ОТЧЕТ ПО БЕЗОПАСНОСТИ SKILL

> Архивная справка исходного скилла Sberbro. Настройки этой поставки и способы запуска описаны в [README](../../README.md).

| Поле | Значение |
|---|---|
| **Skill** | devtools-cx (в составе расширения sberbro-devtools; до 1.6.0 — `cx`) |
| **Источник** | https://sc-ci.sber.ru/sc/InSourceHub_AI/ai_market/ (extensions/sberbro-devtools/skills/devtools-cx/) |
| **Владелец** | @vobazhanov (по материалам CJXplorer) |
| **Версия скилла** | 1.3.0 |
| **Связанные MCP-серверы** | `devtools` (зависимость), `cxreport` (стадия 6) — см. `extensions/sberbro-devtools/security-report.md` |
| **Закрепленный hash/commit** | недоступно |
| **Дата ревью** | 2026-08-19 |
| **Ревьюер** | GigaCode InnerSource Skill Reviewer |

---

## РЕЗЮМЕ

- **Вердикт:** МОЖНО УСТАНАВЛИВАТЬ
- **Уровень риска:** 🟢 Green
- **Уверенность:** средняя (понижена: missing provenance / missing pin / missing hash для новых компонентов v1.1.0–v1.3.0)

### Главная причина

Скилл `devtools-cx` — это **zero-code промпт-фреймворк**: только Markdown-инструкции для GigaCode, без собственного исполняемого кода внутри скилла, без сетевых вызовов, без секретов, без авто-установки зависимостей. Все действия выполняются через:

1. **MCP `devtools`** (зависимость) — отчёт `extensions/sberbro-devtools/security-report.md` (🟢 Green, телеметрия удалена).
2. **MCP `cxreport`** (стадия 6) — локальный Node-сервер `pack_report.mjs` (387 строк, чистый Node, без зависимостей, smoke-test пройден); разбор триггеров и замечания — в родительском `security-report.md`.

Скилл `devtools-cx`:
- **Не выполняет** сетевых запросов напрямую.
- **Не устанавливает** зависимости.
- **Не пишет** в системные пути или control plane.
- **Читает** только то, что пользователь сам открыл в браузере через `devtools`.
- **Пишет** артефакты отчёта (report.json/md/html/mhtml) и скриншоты (`screens/`) в подпапки `./cx-evals/runs/<run_id>/` рабочей директории пользователя (явный путь, не в скрытые места), где `<run_id>` = `<uuidv4>-YYYY-MM-DD_HH-MM-SS`. HTML/MHTML содержат base64-картинки (встроены, один файл).
- **Не запускает** исполняемых файлов.

### Операционные заметки

- Скилл `devtools-cx` является **зависимым** от скилла `devtools`. Без активного `devtools` скилл `devtools-cx` fail-fast'ит (не выполняет никаких действий).
- Скилл `devtools-cx` использует MCP `cxreport` (инструмент `pack_report`) на стадии 6 для сборки `report.html`/`report.mhtml`. Без `cxreport` самодостаточные отчёты не генерируются.
- Hard dependency обеспечивает наследование trust: пользователь уже принял политику безопасности `devtools` (🟢 Green, удалена телеметрия) и `cxreport` (🟢 Green, без сетевых вызовов).
- Все инструкции скилла `devtools-cx` находятся в `.md` файлах — могут быть прочитаны пользователем перед применением.
- Внутри скилла нет JavaScript/Python-кода, нет shell-скриптов, нет бинарных артефактов.

**Следующее действие:** не требуется.

---

## ПРОИСХОЖДЕНИЕ

- **Статус InnerSource-ревью:** частичный — промпт-фреймворк портирован из CJXplorer (корпоративный репозиторий `stash.delta.sbrf.ru/scm/vipcc-common-services/cjxplorer-ai`), но в форме Markdown-инструкций, не кода. Явных доказательств InnerSource-одобрения для данной формы нет.
- **Последнее обновление скилла:** 1.3.0 (2026-08-18)
- **Проверено файлов:** 25 файлов скилла: SKILL.md, metadata.md, security-report.md + 7 промптов (`prompts/00–06`) + 4 (3 профиля + README) + 5 reference-файлов + 4 примера (json, md, html, mhtml). Дополнительно проверен связанный MCP-сервер `cxreport/mcp/cx-report-packer/pack_report.mjs` (387 строк) и его `package.json` — см. родительский `security-report.md`.
- **Предыдущая одобренная версия:** нет

---

## ДОКАЗАТЕЛЬСТВА

- **Date:** 2026-08-19
- **Source commit/tag:** недоступно
- **SHA256 пакета:** недоступно
- **Выполненные команды:** только чтение файлов и обзор инструкций; для MCP `cxreport` — функциональный smoke-test (`node pack_report.mjs --build <run_dir>`) на тестовом прогоне `cx-evals/run-1`, артефакты сгенерированы успешно.
- **Пропущенные/непрочитанные файлы:** нет
- **Пробелы доказательности:** missing provenance / missing pin / missing hash / missing review history
- **Допущения:** промпт-инструкции выполняются только в GigaCode-среде; доверяем hardening'у MCP `devtools` (телеметрия удалена) и MCP `cxreport` (чистый Node, без сетевых вызовов) — разбор см. в `extensions/sberbro-devtools/security-report.md`.

---

## КРИТИЧНЫЕ ТРИГГЕРЫ (Mandatory Trigger Ledger)

| # | Триггер | Статус | Риск | Комментарий |
|---|---------|--------|------|-------------|
| 1 | Raw secret storage / raw credential flow | not found | 🟢 Green | Скилл `devtools-cx` не принимает секреты. MCP `devtools` не возвращает чувствительных данных в скилл `devtools-cx`. MCP `cxreport` принимает только путь `run_dir` (строка). |
| 2 | Actual network access | not found | 🟢 Green | Скилл `devtools-cx` сам не делает HTTP-запросов. MCP `cxreport` — только `node:fs` и `node:path`, сетевых вызовов нет. Все сетевые взаимодействия — через MCP `devtools`, который ограничен браузерным трафиком (телеметрия удалена). |
| 3 | TLS/certificate/host verification bypass | not found | 🟢 Green | Не применимо — нет сетевых вызовов из скилла и из `cxreport`. |
| 4 | User/config/env-derived destination | conditional | 🟢 Green | Скилл `devtools-cx` пишет отчёты и скриншоты в подпапки `./cx-evals/runs/<run_id>/` (по умолчанию) или `output_dir` (если пользователь задал), где `<run_id>` = `<uuidv4>-YYYY-MM-DD_HH-MM-SS`. Никогда не в системные пути. См. секцию «Требуемые разрешения». MCP `cxreport` получает `run_dir` от агента — пишет только в эту `run_dir`. |
| 5 | External delivery | not found | 🟢 Green | Скилл не отправляет данные наружу. `report.html`/`report.mhtml` — самодостаточные файлы (base64-картинки встроены); пользователь сам решает, передавать ли файл. |
| 6 | Remote execution | not found | 🟢 Green | Скилл не запускает процессов. MCP `cxreport` запускается как stdio-процесс GigaCode'ом, сам никого не вызывает. |
| 7 | Broad/private/unbounded file access | not found | 🟢 Green | Чтение: только `.md` файлы внутри `skills/devtools-cx/`. Запись: только в `./cx-evals/runs/<run_id>/` (создаётся при прогоне) — отчёты и скриншоты. MCP `cxreport` — read `run_dir/report.json` + `run_dir/screens/*.png`, write `run_dir/report.{md,html,mhtml}`. |
| 8 | Destructive or unbounded local filesystem mutation | not found | 🟢 Green | Скилл не удаляет, не модифицирует и не перезаписывает существующие файлы пользователя. Создаёт только новые подпапки `runs/<run_id>/` (UUID устраняет коллизии; см. `metadata.md` → 1.5.0). MCP `cxreport` перезаписывает только свои же `report.{md,html,mhtml}` в `run_dir` (документированное поведение). |
| 9 | Control-plane write | not found | 🟢 Green | Не пишет в системные/конфигурационные пути. |
| 10 | Dependency install/update, package resolution, or unreviewed code execution | not found | 🟢 Green | Скилл не устанавливает пакетов. MCP `devtools` уже вендорно поставляется без auto-update. MCP `cxreport` — без `import` внешних модулей. |
| 11 | Generated executable flow | not found | 🟢 Green | Не генерирует и не запускает исполняемый код. MCP `cxreport` генерирует только HTML/MHTML-строки с экранированным вводом (`esc()`: `&`/`<`/`>`); CSP в HTML: `default-src 'none'; img-src data: cid:; base-uri 'none'`. |

---

## ПРОВЕРКА BASELINE

- **Итог baseline:** pass
- **Секреты/приватные данные:** pass — скилл не запрашивает и не принимает секреты; пользовательские данные, попавшие в ledger (например, через форму логина), явно исключены из `report.md`/`report.html` (см. `prompts/06-report-shape.md` → «Запреты»).
- **Хост/control plane:** pass — нет взаимодействия.
- **Сеть:** нет
- **External delivery:** нет

---

## ПРОВЕРКА SKILL

- **Инструкции проверены:** pass — все 25 файлов скилла прочитаны (SKILL.md, metadata.md, security-report.md + 7 промптов + 3 профиля + README профилей + 5 reference + 4 примера), в них нет инструкций вида «выполни команду», «скачай файл», «отправь данные», «установи пакет».
- **Manifest/permissions:** complete — наследует permissions из `extensions/sberbro-devtools/.gigacode/settings.json` (MCP `devtools` + MCP `cxreport`). Регистрация MCP-сервера — в `extensions/sberbro-devtools/gigacode-extension.json` (MCP-сервер зарегистрирован только в одном месте, чтобы не было дублей).
- **Dependencies/lockfile:** pass — нет новых зависимостей.
- **Data flows:** pass — только поток чтения: `devtools MCP → агент → report.{json,md,html,mhtml} + screens/` в локальный `./cx-evals/runs/<run_id>/`. HTML/MHTML инлайнят картинки base64 (без отправки наружу).

---

## ПРОВЕРКА СКРИПТОВ И КОМАНД

- **Найденные скрипты или команды:** нет (внутри `skills/devtools-cx/` — только `.md`)
- **Требуется tool-like ревью:** нет (для скилла; tool-like ревью `pack_report.mjs` проведено в `extensions/sberbro-devtools/security-report.md`)
- **Результат:** n/a

---

## ИСПОЛНЯЕМЫЕ АРТЕФАКТЫ

- **Найдены (внутри `skills/devtools-cx/`):** нет
- **Метод обнаружения:** glob `**/*.{mjs,js,py,sh}` внутри `skills/devtools-cx/` — пусто.
- **Возможность ревью:** n/a
- **Результат ревью:** n/a
- **Связанный артефакт вне скилла:** `mcp/cx-report-packer/pack_report.mjs` — см. родительский `security-report.md`.

---

## RED FLAGS

нет

---

## ТРЕБУЕМЫЕ РАЗРЕШЕНИЯ

- **Файлы:**
  - **Чтение:** все `.md` файлы внутри `extensions/sberbro-devtools/skills/devtools-cx/` (SKILL.md, prompts/*.md, profiles/*.md, references/*.md, examples/*.md, metadata.md). Содержимое ledger — через MCP `devtools`.
  - **Запись:** только в `./cx-evals/runs/<run_id>/` (создаётся при прогоне) — `report.json`, `report.md`, `report.html`, `report.mhtml` и подпапку `screens/`. Пользователь может явно задать `output_dir` — тогда в указанный путь (не в системные).
- **Сеть:** нет (через скилл). Через MCP `devtools` — ограничено CDP браузера, контролируется отдельным security-report расширения. MCP `cxreport` — без сетевых вызовов.
- **Команды:** нет.
- **Секреты:** нет.
- **External delivery:** нет.

---

## УРОВЕНЬ РИСКА

🟢 Green

---

## ВЕРДИКТ

**МОЖНО УСТАНАВЛИВАТЬ**

---

## ОБОСНОВАНИЕ РЕШЕНИЯ

**Максимальный сработавший риск:** 🟢 Green

**Сработавшие условия:** нет (все 11 критичных триггеров — `not found` или `conditional 🟢 Green`)

### Операционные заметки

- Скилл не имеет собственного исполняемого кода, сетевых вызовов, секретов и control-plane записей.
- Hard dependency на скилл `devtools` и MCP `cxreport` обеспечивает наследование их trust-цепочек (оба 🟢 Green).
- Все инструкции находятся в `.md` файлах внутри директории скилла — пользователь может их прочитать перед применением (см. `SKILL.md` → «Smoke-check перед использованием»).
- Выходные артефакты пишутся в явный, документированный путь `./cx-evals/runs/<run_id>/` — не в скрытые или системные места. HTML/MHTML самодостаточны (base64-картинки).
- В `prompts/06-report-shape.md` есть явный запрет на включение пользовательских данных (email, имя), случайно попавших в ledger, в финальный отчёт.

**Уверенность ревью:** средняя (понижена с `высокая` из-за missing pin/hash для новых компонентов v1.1.0–v1.3.0; final risk 🟢 Green сохранён, т.к. все 11 триггеров — `not found`)

**Блокеры:** нет

---

## ЗАМЕТКИ

### Что нужно помнить пользователю

1. Скилл `devtools-cx` оценивает **только то, что видно в браузере**. Он не анализирует серверную часть, код приложения, сетевые ответы вне CDP. Все находки — про видимое состояние интерфейса.
2. Скилл `devtools-cx` **не отправляет данные наружу** — все артефакты остаются локально в `./cx-evals/runs/<run_id>/`. `report.html`/`report.mhtml` инлайнят картинки base64 (можно передать как один файл).
3. **MCP-сервер `cxreport`** (инструмент `pack_report`) — локальный, Node.js, без сетевых вызовов. Читает `run_dir/report.json` и `run_dir/screens/*.png`, пишет в ту же `run_dir/`. Не выполняет команд, не обращается к сети. `run_dir` приходит от агента (обычно `cx-evals/runs/<run_id>/`). Не требует `npm install` (чистый Node-скрипт, без зависимостей).
4. При оценке чувствительных страниц (логин, формы с ПДн) — рекомендуется использовать `--isolated` режим в MCP `devtools`, чтобы изолировать сессию от основного профиля.
5. **Скриншоты (`screens/`) и самодостаточные `report.html`/`report.mhtml` могут содержать ПДн/чувствительные данные** (email, имя, поля анкет). Не выкладывать без вычитки в открытые репозитории. Можно шарить как один файл, но помнить о чувствительности встроенных картинок. При необходимости — перегенерировать без скриншотов.
6. Оценка не заменяет QA, security-review и compliance-review — это **входной UX-гейт**, дополняющий их.
7. Папка `./cx-evals/` добавлена в корневой `.gitignore` — это пользовательский runtime-output, не должен попадать в коммиты.

### Что нужно помнить мейнтейнеру

1. При изменении файлов скилла (`SKILL.md`, `prompts/*`, `profiles/*`, `references/*`) — обновлять версию в `metadata.md` (SemVer).
2. При добавлении нового профиля — описать его `Обязательные проходы` и `PDLC-модификаторы` (см. `profiles/README.md`).
3. При изменении критериальной модели (`references/rubric.md`) или шкалы severity — это MAJOR-bump в SemVer (breaking change).
4. При расширении функционала MCP `cxreport` (новые инструменты, обработка `notifications/*`) — обязателен новый security-review с полным триггером-анализом.
5. При первом публичном релизе — зафиксировать hash/vendor-pin для `pack_report.mjs`, чтобы повысить `Уверенность` обратно до `высокая`.

---

*Сгенерировано GigaCode InnerSource Skill Reviewer v0.0.37. Вердикт основан на статическом анализе `.md` файлов скилла и наследовании trust от скилла `devtools` + MCP `cxreport` (отдельные security-reports, оба 🟢 Green).*
