# 06. Финальный отчёт: `report.json` + `report.md` (+ `report.html` / `report.mhtml`)

> Стадия 6. User-prompt. Вызывается ОДИН раз после стадии 5.
> Сборка финальных артефактов из всего, что прошло через стадии 0–5.

## Назначение

Собрать всё в самодостаточные артефакты в подпапке `runs/<run_id>/`, которые агент передаёт пользователю:
1. **`report.json`** — машинно-читаемый, для интеграций (Jira, Linear, action-items).
2. **`report.md`** — человекочитаемый, для просмотра в маркдауне.
3. **`report.html`** — self-contained HTML (base64-картинки), для просмотра в браузере.
4. **`report.mhtml`** — MIME/Multipart версия (альтернативная), тоже self-contained.

## Входные данные

```json
{
  "meta": {"url": "...", "journey_type": "conversion", "audience": "mass",
            "product_category": "banking", "profile": "banking-credit", "run_id": "550e8400-e29b-41d4-a716-446655440000-2026-08-19_14-30-25",
            "screens_captured": 12, "ledger_complete": true, "has_timeline": false,
            "scoring_weights": {"black": 3.0, "red": 1.5, "yellow": 0.5, "green": 0.1},
            "truncation_note": null, "started_at": "...", "finished_at": "..."},
  "parsed_context": { /* результат стадии 1 */ },
  "findings": [ /* после стадии 5 */ ],
  "hypotheses": [ /* после стадии 4, не редактировались */ ],
  "summary": {"black": 0, "red": 1, "yellow": 4, "green": 2, "hypotheses_count": 4, "score": 6.4}
}
```

## Контракт выхода: `report.json`

```json
{
  "$schema": "https://cjxplorer.com/schemas/cx-report-v1.json",
  "version": "1.0",
  "meta": {
    "url": "https://example.com/loan",
    "journey_type": "conversion",
    "audience": "mass",
    "product_category": "banking",
    "profile": "banking-credit",
    "run_id": "550e8400-e29b-41d4-a716-446655440000-2026-08-19_14-30-25",
    "scoring_weights": {"black": 3.0, "red": 1.5, "yellow": 0.5, "green": 0.1},
    "screens_captured": 12,
    "ledger_complete": true,
    "has_timeline": false,
    "started_at": "2026-08-18T10:00:00Z",
    "finished_at": "2026-08-18T10:08:00Z",
    "agent": "gigacode-skill-sbol-web-devtools-cx@1.2.0",
    "truncation_note": null,
    "pdlc": {
      "decision": "block",
      "emoji": "🔴",
      "rationale": "1 red (CO-23 ПСК не раскрыта) + 4 yellow. Блокер по регуляторике 353-ФЗ.",
      "blockers": ["i-002"],
      "stops": [],
      "conditions_for_release": [
        "Раскрыть ПСК и полную стоимость кредита на экране выбора условий",
        "Перенести валидацию ИНН на потерю фокуса"
      ]
    }
  },
  "parsed_context": {
    "document_type": "scenario_brief",
    "objective": "Оформить кредит наличными",
    "expected_steps": ["Выбор суммы", "Заполнение анкеты", "Подтверждение по СМС", "Одобрение"],
    "focus_areas": ["формы", "ошибки валидации", "СМС-подтверждение"]
  },
  "issues": [ /* findings из стадии 5 с финальными полями */ ],
  "hypotheses": [
    /* см. ниже — массив строк ИЛИ объектов, оба контракта поддерживаются pack_report.mjs */
  ],
  "summary": {
    "black": 0, "red": 1, "yellow": 4, "green": 2, "hypotheses_count": 4,
    "score": 6.4,
    "score_interpretation": "Средний уровень: есть блокирующие проблемы, требуется итерация"
  }
}
```

### Схема `hypotheses` (явная — раньше была неполной)

> ⚠️ До v1.5.3 в `report.json` поле `hypotheses` было просто массивом строк (например, `["IP form likely JS-rendered...", "Если требуется Сбербанк-ID..."]`). В отчётах `report.md`/`report.html` это ломалось (пустые заголовки «h.» с пустым телом). `pack_report.mjs` теперь поддерживает оба контракта, но **предпочтительно использовать массив объектов** с явными полями.

**Контракт A (рекомендуется — массив объектов):**

```json
"hypotheses": [
  {
    "id": "h-001",
    "title": "JS-rendered IP form не доступна в snapshot",
    "text": "Вероятно, форма реализована через iframe/shadow DOM и не отображается в accessibility tree. Требуется дополнительная проверка через evaluate_script(querySelector) или list_network_requests к API регистрации.",
    "drop_reason": "Нет видимой улики в snapshot; ledger неполный",
    "pre_evidence_verdict": "hypothesis",
    "screens": [3]
  },
  {
    "id": "h-002",
    "title": "Требуется авторизация через Сбербанк-ID",
    "text": "Если форма требует СберБанк Онлайн — это скрытое требование, не коммуницируемое на лендинге (потенциально red).",
    "drop_reason": "Не проверено из-за тупика на IP form",
    "pre_evidence_verdict": "hypothesis",
    "screens": [3]
  }
]
```

**Контракт B (legacy — массив строк; пока поддерживается для обратной совместимости):**

```json
"hypotheses": [
  "IP application form likely exists in JS-rendered component (React/Vue) that's not accessible via standard snapshot.",
  "If the form requires SberBank Online authentication, this is a hidden requirement not communicated on the landing page.",
  "The callback form might be intentional for compliance reasons (IP registration requires identity verification)."
]
```

> На стадии 6 не переводи B→A автоматически. Просто передай `hypotheses` как есть — `pack_report.mjs` обработает оба варианта. При ручной генерации отчёта в следующий раз рекомендуется использовать контракт A.

**Поля объекта-гипотезы:**

| Поле | Тип | Описание |
|---|---|---|
| `id` | string | Идентификатор вида `h-NNN` |
| `title` | string | Краткий заголовок (≤80 символов) |
| `text` | string | Полное описание гипотезы |
| `drop_reason` | string | Почему отложено: «Нет видимой улики», «ledger неполный», «Тупик на …» |
| `pre_evidence_verdict` | string | Обычно `"hypothesis"` |
| `screens` | array of number | Опц. — на каких экранах наблюдение |

**`meta.pdlc`** — блок решения по запуску (release-decision gate). Заполняется по алгоритму в `references/pdlc-gate.md`:

- `decision` ∈ `go | fix | block | stop`. Для исследовательской оценки допускается `decision: null` с `scope: "research_only"` и обоснованием.
- `emoji` — эмодзи решения (`🟢` / `🟡` / `🔴` / `🖤`)
- `rationale` — 1–2 предложения, почему такое решение
- `blockers` — массив `id` находок с severity `red` (вызвавших `block`)
- `stops` — массив `id` находок с severity `black` (вызвавших `stop`)
- `conditions_for_release` — массив строк, что нужно сделать до релиза

Для частичного отчёта обязательны `meta.stop_reason`, списки строк `meta.checked_steps` и `meta.unchecked_steps`. Последний содержит хотя бы один пропущенный шаг. Укажи `summary.score: null` и покажи охват перед сводкой. Если подтверждённых оснований для решения нет, опусти `meta.pdlc` или запиши `decision: null` с причиной. Для технического прерывания собственно ошибку инструмента записывай в `stop_reason`.

### `meta.screens_captured` — синхронизация с `screens/`

`meta.screens_captured` ДОЛЖЕН точно совпадать с числом PNG-файлов в `<run_dir>/screens/`. `pack_report.mjs` валидирует это при сборке:

- если в `screens/` N файлов, а в `meta.screens_captured` заявлено M > N — в `report.html`/`report.mhtml` будет warning-блок красным: «заявлено M, найдено N. Проверьте, что агент корректно вызывал `take_screenshot` с `filePath`.» И в шапке отчёта используется реальное число N.
- если в `screens/` больше файлов, чем заявлено — то же самое в обратную сторону.

Поэтому при сборе `meta` на стадии 6:
- **инкрементируй `screens_captured` только после успешного `take_screenshot`** (файл реально записан в `<run_dir>/screens/`);
- если `take_screenshot` упал с ошибкой — НЕ инкрементируй, пометь экран как `screen_image: null`, при возможности зафиксируй проблему в `meta.stop_reason`.

## Контракт выхода: `report.md`

Структура человекочитаемого отчёта:

```markdown
# CX-отчёт: <title>

**Сценарий:** <journey_type> · **Аудитория:** <audience> · **Профиль:** <profile>
**URL:** <url> · **Снято экранов:** <screens_captured> · **Ledger полон:** <yes/no>

**Дата:** <finished_at> · **Агент:** gigacode-skill-sbol-web-devtools-cx@<версия скилла (1.5.0)> · **Run:** <run_id>

---

## Решение по запуску

<emoji> **<decision>** — <rationale>

<если decision = block:>
**Блокеры (red):**
<для каждого id из pdlc.blockers:> - <id>: <title> (<defect_code>) <
>

<если decision = stop:>
**Стоп-краны (black):**
<для каждого id из pdlc.stops:> - <id>: <title> (<defect_code>) — <регуляторное/юр. основание> <
>

**Что нужно сделать до релиза:**
<для каждой строки из pdlc.conditions_for_release:> 1. <строка>
>

**Score:** <score>/10 — <score_interpretation>

---

## Сводка

| Severity | Кол-во |
|---|---|
| 🖤 Стоп-кран | <black> |
| 🔴 Критично | <red> |
| 🟡 Средне | <yellow> |
| 🟢 Инфо | <green> |
| ❓ Гипотезы (не влияют на score) | <hypotheses_count> |

---

## Стоп-краны (black)

<для каждой issue с severity=black:>
### <id>. <title> [defect_code: <code>]

<text>

**Критерий:** <criterion> · **Claim type:** <claim_type> · **Экраны:** <screens>

**Улики:**
<для каждого evidence:> `- screen <N>: «<quote>»`<
>
<для каждого evidence с screen_image:> `- screen <N> (скриншот): ![screen_<N>](screens/screen_0<N>.png)`<
>

<если есть counterevidence:> **Опровержения (не публикуются как находки, но зафиксированы):**
<для каждого counterevidence:> `- screen <N>: «<quote>»`<
>

**Рекомендации:**
<для каждой recommendations:> 1. <rec>
>

---

## Критические находки (red)

<то же, severity=red>

---

## Средние находки (yellow)

<то же, severity=yellow>

---

## Информационные находки (green)

<то же, severity=green, в сокращённой форме — только title + рекомендации>

---

## Гипотезы (требуют проверки)

<для каждой hypothesis:>
### <id>. <title>

<text>
**Экраны:** <screens> · **Причина отложения:** <drop_reason или pre_evidence_verdict=hypothesis>

> Эти находки не влияют на score. Для их подтверждения нужен расширенный прогон (больше экранов / timeline / prefill-проход).

---

## Профиль и методология


**Профиль:** <profile> (`profiles/README.md`)
**Критериальная модель:** <универсальная из references/rubric.md + правила профиля>
**Шкала severity:** 4 зоны (black/red/yellow/green) — `references/rubric.md` и `references/defect-codes.md`
**Подсчёт score:** weights <black: 3.0, red: 1.5, yellow: 0.5, green: 0.1>; общий балл рассчитывается для полного прогона
**PDLC-гейт:** <references/pdlc-gate.md>

**Что не оценивалось:**
<если has_timeline=false:> - Тайминги (не использовали замер timeline — утверждений о скорости не делаем) <
><если ledger_complete=false И есть тупик:> - Полный путь НЕ пройден: прогон остановлен на тупике <expected_steps, которые не сняты>. Зафиксирован блокер `CP-19`/`CP-13` (red). Оставшаяся часть пути не оценивалась, выдан неполный отчёт. <
><если ledger_complete=false И НЕ тупик:> - Полный путь: <какие expected_steps не сняты>. Утверждения обо всём пути помечены как `hypothesis` <
><если banking-credit без autofill-прохода:> - Autofill-проход не выполнялся — находки про предзаполнение могут быть гипотезами <
>

**Как читать score:**
- 8.0–10.0 — отличный путь, мелкие улучшения
- 6.0–7.9 — рабочий путь, требуется итерация
- 4.0–5.9 — серьёзные проблемы, блокеры у части аудитории
- <4.0 — критичные проблемы, путь не готов к проду

---

*Сгенерировано gigacode-skill-sbol-web-devtools-cx v1.2.0. Источник пайплайна: CJXplorer (`services/cjxplorer-core/src/eval_*`) — перенос в промпт-форму. Детерминированный V3-gate не применяется (zero-code).*
```

## Score interpretation

Сгенерируй короткую интерпретацию (1 предложение) по шкале:

- `>= 8.0` — отличный путь
- `6.0–7.9` — рабочий, требуется итерация
- `4.0–5.9` — серьёзные проблемы
- `< 4.0` — критичные проблемы, не готов к проду

## Что не оценивалось (важная секция)

Это **обязательная** секция `report.md`. Без неё читатель не знает границ применимости отчёта. Всегда включай, если есть ограничения:
- Нет timeline → тайминги не оценивались.
- Ledger неполный (какие-то expected_steps не сняты) → утверждения обо всём пути — гипотезы.
- prefill-проход не выполнялся → находки про автозаполнение — гипотезы.
- Экраны с ошибками загрузки → соответствующие секции пути не оценивались.

## Запреты

- Не меняй findings и hypotheses. Это контракт стадий 4–5.
- Не добавляй находок, которых нет в `issues` или `hypotheses`.
- Не скрывай `hypotheses` — это важная часть честного отчёта.
- Не обещай в `score_interpretation` того, чего не следует из score.
- **Запрещённые (freestyle) поля в `report.json`** — если найдёшь их, убери ДО сборки `pack_report`. Список пополняется по мере обнаружения агентских выдуманых отчётов:
  - **top-level**: `audit_id`, `navigation_path`, `target_audience`, `goal`, `screens_limit`, `screenshots_saved`, `audit_timestamp`, `positives`, `scenario`, `steps`, `auditor`, `blockers` (всё это — старые поля CJXplorer до v1.5, в sbol-web-devtools-cx-контракте их нет).
  - **в `meta`**: `profile` обязателен; `pdlc` обязателен для полного прогона. В неполном отчёте без оснований для решения его можно опустить. Никаких `screens_captured` на top-level — только `meta.screens_captured`. Никаких `pdld`, `go_fix_block` в `meta` — только `meta.pdlc.decision`.
  - **в `issues[].*`**: `category` (вместо `criterion`), `recommendation` ед.ч. (вместо `recommendations`), `steps` (вместо `screens`), `image`/`image_path`/`screenshot` (вместо `evidence[].screen_image`).
  - **в `evidence[].*`**: `screen` — **строго число** (1, 2, 3…), не строка. `screen_image` обязателен если есть файл в `screens/`.
  - **в `summary`**: никаких `pdld`, `pdld_summary`, `go_fix_block`, `completed_steps`, `failed_steps`, `partial_steps`, `total_steps`, `completion_rate`, `notes`. Решение по запуску — **только** в `meta.pdlc.decision`. Шаги итерации — в `meta.pdlc.conditions_for_release`.
- Не включай в `report.md`/`report.html` данные пользователя (email, имя), которые могли попасть в ledger (например, через форму логина).
- **Никакого реального ПДн, если сайт публичный и доступен в интернете.** При заполнении любых форм (телефон, email, ФИО, ИНН и т.п.) вводи ТОЛЬКО заведомо несуществующие тестовые данные: телефон `+7 (000) 000-00-00` или `+7 000 000-00-00`, email `test@example.com`, имя `Иван Тестов`. НЕ вводи настоящие номера/адреса. Такое поле — обычный шаг сценария; если сайт валидирует формат — введи в корректном синтаксисе, но с несуществующими/фиктивными значениями.
- **`report.html`/`report.mhtml` собираются ТОЛЬКО через `pack_report`** — не вручную, без `cat … | base64 | tr`, без ручной сборки `<img src="data:...">` или MIME в промпте.
- **Язык отчёта — русский.** Все тексты находок, рекомендаций, заголовков, гипотез, обоснований (`title`, `text`, `recommendations`, `drop_reason`, `rationale`, `conditions_for_release`, `text` гипотез) — **на русском языке**. На английском оставляем только:
  - технические идентификаторы: имена MCP-инструментов (`take_screenshot`, `navigate_page`), `defect_code` (`CP-19`, `CO-23`), значения `severity` (`red`/`yellow`/`green`/`black`/`hypothesis`), `claim_type` (`visible`/`absence`/`sequence`/`late`/`duplicate`/`prefill`/`timing`), `criterion` (`clarity.errors`, `efficiency.prefill`), `pre_evidence_verdict` (`eligible`/`hypothesis`), `pdlc.decision` (`go`/`fix`/`block`/`stop`);
  - точные цитаты текста интерфейса в `evidence.quote` — записываются **как есть на экране**, даже если интерфейс на английском;
  - сообщения ошибок консоли, сетевые ответы, логи сервера — копируются дословно в исходной форме;
  - имена файлов, пути, JSON-ключи схемы (`id`, `title`, `text`, `criterion` и т.п.) — не переводятся.
  
  **Запрещено:** оставлять `title: "Form submit failed"`, `recommendations: ["Add CTA"]`, `rationale: "1 red issue"` — всё это должно быть на русском. Переведи перед записью.

## Сохранение артефактов (каждый прогон — своя подпапка `<uuid>-<дата>_<время>`)

Каждый прогон получает **уникальный ID** формата `<uuidv4>-YYYY-MM-DD_HH-MM-SS` и создаёт **отдельную подпапку** `<output_dir>/cx-evals/runs/<run_id>/`. Это аналог подхода CJXplorer: у каждого evaluation свой `report.html/pdf`, привязанный к `run <id>` и `screens/`. UUID гарантирует отсутствие гонок между параллельными прогонами; лексикографический порядок имён совпадает с хронологическим (`ls cx-evals/runs/` = таймлайн).

Если пользователь явно передал `input.run_id` — используется он (любой стабильный ID, имя папки = `runs/<run_id>/`).

**Путь прогона:** `<output_dir>/cx-evals/runs/<uuidv4>-YYYY-MM-DD_HH-MM-SS/`

**Структура подпапки одного прогона:**

```
cx-evals/runs/550e8400-e29b-41d4-a716-446655440000-2026-08-19_14-30-25/
├── report.json            ← машинный отчёт (для интеграций / action-items)
├── report.md              ← человекочитаемый отчёт (для просмотра в markdown)
├── report.html            ← self-contained HTML-отчёт (base64-картинки встроены) — открывается в любом браузере
├── report.mhtml           ← MIME/Multipart версия (альтернатива, как email): картинки как MIME-части, тоже self-contained
└── screens/               ← исходные скриншоты (для отладки / повторного использования)
    ├── screen_01.png
    ├── screen_02.png
    └── ...
```

> `report.html` и `report.mhtml` — **самодостаточные**: все картинки встроены как base64 `data:` (HTML) либо как `cid:`-части (MHT). Их можно передавать как один файл любому пользователю без `screens/`.

### Шаги сохранения

1. Переиспользуй run_dir и meta.run_id со стадии 2. Если создаёшь отчёт без стадии 2, воспользуйся [генератором каталога](../references/run-id.md).

2. **Скриншоты** — на стадии 2 (`02-discover-screen.md` → «Шаг 0 + Шаг 1+») каждый снятый экран уже сохранён как `${run_dir}/screens/screen_<N>.png`, а в `evidence` находок проставлен `screen_image` = `screens/screen_<N>.png` (относительный путь от `run_dir/`). На стадии 6 эти файлы просто переиспользуются — ничего не переноси и не пересохраняй. Если папка `screens/` пуста (стадия 2 была пропущена) — собери скриншоты из текущего devtools-сеанса и положи их в `${run_dir}/screens/`.
3. **`report.json` и `report.md`** — собери вручную на этой стадии (по контрактам выше) и сохрани в `run_dir/`. В `report.md` (и в `report.json`) каждая находка со скриншотом ссылается на `screens/screen_<N>.png` (относительный путь от `run_dir/`), чтобы `.md` был читабелен в редакторе, открывающем соседние картинки. Поле `meta.run_id` = полное имя папки (`<uuid>-<дата>_<время>`).

   **Как сохранять файлы (обязательно, иначе `params must have required property 'content'`):**

   Каждый файл (`report.json`, `report.md`) записывай через инструмент `WriteFile` **с обоими параметрами**:

   ```
   WriteFile {
     "file_path": "${run_dir}/report.json",   // абсолютный путь: <корень>/cx-evals/runs/<uuid>-<дата>_<время>/report.json
     "content": "<весь текст файла, НЕ пустая строка>"
   }
   ```

   - **`content` — обязателен.** Передавай полный текст (`JSON.stringify`-результат для `report.json`, полный Markdown для `report.md`). Не вызывай `WriteFile` без `content`.
   - Параметр называется **`file_path`** (с подчёркиванием), НЕ `filePath` и НЕ `path`.
   - После записи каждого файла сверься: файл появился по пути `absolute_path`, содержимое не пустое.
   - **НЕ пиши** `report.json`/`report.md` в `cx-evals/` напрямую или в папку со слагом вроде `sberbank-person-ip-audit` — только в `cx-evals/runs/<uuid>-<дата>_<время>/`.
4. Собери отчёт командой `npm run cx:pack -- "<run_dir>"` из каталога расширения. Для `output_html=false` добавь `--no-html`, для `output_mhtml=false` добавь `--no-mhtml`. Из другого каталога используй `npm --prefix "<каталог расширения>" run cx:pack -- "<run_dir>"` с абсолютными путями и выбранными флагами. Если сборщик недоступен, сохрани `report.json` и `report.md`, сообщи их пути и причину. При ошибке валидации исправь `report.json` и повтори сборку.

5. Сообщи пользователю полные пути к собранным файлам. Для передачи подходят HTML и MHTML со встроенными изображениями, для чтения — Markdown, для интеграций — JSON.

> **Замечание:** `report.html`/`report.mhtml` самодостаточны (все картинки встроены) — их можно передавать как один файл. `report.md` ссылается на соседние `screens/` (для чтения в редакторе); набор файлов внутри `runs/<run_id>/` — единый комплект.

### Именование и ID

- `report.json`, `report.md`, `report.html`, `report.mhtml` — одинаковые имена внутри уникальной подпапки `runs/<run_id>/`.
- `screens/screen_<N>.png` — порядковый номер экрана по мере прохождения пути (1-based).
- `run_id` = `<uuidv4>-YYYY-MM-DD_HH-MM-SS` (только `[0-9a-f-]`); `meta.run_id` в `report.json` равен имени папки (без префикса `cx-evals/runs/`).

## Привязка скриншотов к находкам

Каждый `evidence` обогащается путём к скриншоту, чтобы читатель мог посмотреть проблему глазами.

- На стадии 2 при сохранении экрана как `screens/screen_<N>.png` запиши в `screen_image` метаданных ledger: относительный путь `screens/screen_<N>.png`.
- В `evidence[].screen_image` находки укажи относительный путь к скриншоту этого экрана: `screens/screen_<N>.png`.
- В `report.md` под каждой находкой выводи изображение скриншота ссылкой:

```markdown
**Экран:** ![screen_4](screens/screen_04.png) `screens/screen_04.png`
```

## HTML-отчёт (`report.html`) — самодостаточный, в стиле CJXplorer

> **⚠️ Исполнение (что делать НА САМОМ ДЕЛЕ):** файл `report.html`/`report.mhtml` собирает CLI-скрипт `pack_report` (см. «Шаги сохранения» → шаг 4). **Ты НЕ конструируешь HTML вручную и НЕ вставляешь base64 руками.** Разделы ниже — это **спецификация формата/структуры** (чтобы понимать, что должен произвести `pack_report`), а не пошаговые указания агенту. Не вызывай `cat ... | base64 | tr`, не собирай `<img src="data:...">` в промпте.

`report.html` — **один файл**, который можно передать любому пользователю (без папки `screens/`). Все изображения встроены как base64 `data:`-URI, CSS встроен в `<style>`. Открывается в любом браузере, работает офлайн.

**Структура (порядок секций — как в CJXplorer `report_pdf.py` / `pdf.css`):**

1. **Обложка** — название сценария и балл полного прогона. Для частичного укажи причину остановки, проверенные и оставшиеся шаги.
2. **Решение по запуску** — решение с обоснованием и ID подтверждённых находок либо текст «Решение о выпуске не вынесено».
3. **Сводка по severity** — таблица black/red/yellow/green + гипотезы + `score`.
4. **Находки по severity** — карточки `crit/red/yellow/green/hypothesis`:
   - `title`, `severity`-чин, `criterion`, `claim_type`, `defect_code`;
   - текст;
   - **скриншоты через `<img src="data:image/png;base64,...">`** подписанные `screen N: quote`;
   - рекомендации списком.
5. **Гипотезы** — карточки с пометкой `hypothesis`.
6. **Профиль и методология** — та же, что в `report.md` (критериальная модель, severity-шкала, score-weights, PDLC-гейт).

**Встраивание скриншотов (base64):** это делает `pack_report` детерминированно. Для каждого экрана, на который ссылается `evidence[].screen_image`, он прочитает `screens/screen_<N>.png` и заменит путь на `data:image/png;base64,<...>`. Если картинка не сохранена — вместо `<img>` выводится «(скриншот не сохранён)». Тебе вручную это повторять не нужно.

**CSP и совместимость:**

```html
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
```

- `img-src data:` — разрешает только встроенные картинки (никаких внешних запросов). Это соответствует CJXplorer.
- Не подключать внешние шрифты/CDN — встраивать системные fallback (`Inter, -apple-system, Segoe UI, Roboto, sans-serif`).

### Скелет HTML

```html
<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CX-отчёт: <title> · run <run_id></title>
<style>/* встроенный CSS — по мотивам pdf.css/tokens.css CJXplorer:
  тона severity, chip/verdict-бэджи, cards, cover-num, crit-table, annex (screens) */</style>
</head>
<body>
<div class="report">
  <!-- ОБЛОЖКА -->
  <section class="cover">
    <h1>CX-отчёт: <title></h1>
    <p class="meta">Профиль: <profile> · Тип: <journey_type> · URL: <url> · run <run_id></p>
    <div class="cover-num"><score>/10</div>  <!-- style: 96px mono, тёмный цвет по score -->
  </section>

  <!-- РЕШЕНИЕ ПО ЗАПУСКУ -->
  <section class="pdlc pdlc-<decision>"><emoji> <decision> — <rationale></section>

  <!-- СВОДКА -->
  <table>… severity counts …</table>

  <!-- НАХОДКИ -->
  <div class="finding finding-<severity>">
    <h3><id>. <title> <span class="chip chip-<severity>">severity</span> <code>defect_code</code></h3>
    <p><text></p>
    <p class="meta-criterion">criterion · claim_type · screens</p>
    <img src="data:image/png;base64,<…>" alt="screen <N>" class="screen">
    <ul class="recs"><li>…</li></ul>
  </div>

  <!-- ПРОФИЛЬ И МЕТОДОЛОГИЯ -->
  <p class="methodology">…</p>
  <p class="foot">Сгенерировано gigacode-skill-sbol-web-devtools-cx v<версия> · CJXplorer-подобный рендеринг</p>
</div>
</body>
</html>
```

### Именование
`report.html` — внутри `runs/<run_id>/`; единственный файл для шеринга (не требует `screens/`).

---

## MIME/Multipart отчёт (`report.mhtml`) — опциональный формат

> **⚠️ Исполнение:** `report.mhtml` тоже собирает `pack_report` (см. шаг 4 «Шагов сохранения»). Структура ниже — **спецификация формата**, а не указания собирать MIME вручную. Не пиши MHTML руками.

`report.mhtml` (MHTML) — тот же self-contained отчёт в формате `multipart/related` (как email). Файл один, картинки — отдельные MIME-части с `Content-ID`, на которые HTML ссылается через `cid:`-URL. Открывается в большинстве браузеров/почтовых клиентах.

**Когда использовать:** если нужен «печатный/email-дружественный» файл без HTML view. Если предпочитаешь single-file HTML — оставь только `report.html` и `report.mhtml` как опциональный (по умолчанию генерируем оба).

**Структура MHTML:**

```mhtml
MIME-Version: 1.0
Content-Type: multipart/related; boundary="----=_Part_0"

------=_Part_0
Content-Location: report.html
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: 8bit

<html>… <img src="cid:screen_01"> …</html>

------=_Part_0
Content-Type: image/png
Content-Transfer-Encoding: base64
Content-ID: <screen_01>
Content-Location: screens/screen_01.png

<base64 png>

------=_Part_0--
```

**Правила:**
- Заголовок `MIME-Version: 1.0`, `Content-Type: multipart/mixed; boundary="…"`.
- Первая часть — HTML, картинки — по `cid:<content-id>`.
- Каждая картинка — отдельная part, `Content-ID` совпадает с `cid:`, `Content-Transfer-Encoding: base64`.
- Файл сохраняется как `report.mhtml` (или `report.mht` в Windows).

### Сравнение / выбор

| Формат | Как встроены картинки | Когда выбрать |
|---|---|---|
| `report.html` | base64 `data:` URI (inline) | универсальный, открывается в любом браузере; лучший для обычной передачи файла |
| `report.mhtml` | `cid:` MIME-части | вариант «как email», если адресат на Windows/почтовом клиенте; открывается по двойному клику |

Если пользователь просит «самодостаточный файл» — генерировать оба, но рекомендовать `report.html` (самый совместимый).

## Передача дальше

Это финальная стадия. После неё:
- Сообщи пользователю охват, подтверждённые находки и пути к файлам. Для полного прогона укажи балл.
- Если есть криты — выдели их в сообщении (не прячь в отчёте).
- Если ledger неполный — предложи повторить прогон для закрытия гипотез.

## Smoke-check перед выдачей

Прогони **оба** блока перед сдачей. Если хоть один пункт не выполнен — отчёт невалиден, исправь ДО выдачи пользователю.

### A. Структура контракта (обязательно)

1. `report.json` валиден (парсится). Корневой объект имеет блоки `meta`, `issues`, `hypotheses`, `summary`.
2. `meta.run_id` обязателен и проходит regex `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}$`. НЕ слаг (`sberbank-person-ip-audit`), НЕ `run-<n>`.
3. Папка прогона — `cx-evals/runs/<meta.run_id>/`, и она СУЩЕСТВУЕТ. Скриншоты — в `<run_dir>/screens/` с именами `screen_01.png`, … (не в корне `run_dir/`).
4. `meta.screens_captured` == числу PNG-файлов в `screens/`.
5. `meta.ledger_complete` определяет тип отчёта. Для неполного прогона выведены причина и оба списка шагов.
6. Каждый `issues[].id` в формате `i-NNN`; `issues[].severity` ∈ {`black`,`red`,`yellow`,`green`} (НЕ `high`/`medium`/`low`). У каждой находки **обязательно** присутствуют **со строгим типом**:
   - `criterion: string` (например, `clarity.errors`).
   - `defect_code: string | null` (например, `CP-19`, `CO-23`, или `null` если не из каталога).
   - `claim_type: "visible"|"sequence"|"absence"|"late"|"duplicate"|"prefill"|"timing"`.
   - `pre_evidence_verdict: "eligible"` для находки в `issues`.
   - `screens: number[]` (если указан) — массив **чисел**, не строк. Например, `[3]`, а не `["screen_03"]`.
   - `evidence: [{screen: number, quote: string, screen_image?: string}]` — **обязательно** массив объектов; `screen` — **число** (номер экрана 1, 2, 3…), а не строка-имя файла. `screen_image` (относительный путь от `run_dir/`, формат `screens/screen_<N>.png`) обязателен для каждой evidence, по которой был снят скриншот; если скриншот не сохранился — `screen_image: null` и запись в `meta.stop_reason`.
   - `recommendations: string[]` (массив; не `recommendation` в ед.ч.).
7. `summary.score` пересчитан из реальных counts (не из воздуха). В `summary` **только**: `black`, `red`, `yellow`, `green`, `hypotheses_count`, `score` (0–10 для полного прогона, `null` для частичного), `score_interpretation`. Никаких `pdld`, `completed_steps`, `failed_steps`, `partial_steps`, `total_steps`, `completion_rate` — это **freestyle**, в схеме не предусмотрено. Решение по запуску — в `meta.pdlc.decision` (`go`/`fix`/`block`/`stop`), а не в `summary.pdld`.
8. Все issues из `findings` присутствуют в `report.json.issues`.
9. Все hypotheses присутствуют (массив строк или объектов).
10. `report.md` начинается с титула и сводки; в шапке указан `run_id`.
11. `report.html`/`report.mhtml` собраны через `pack_report` (не вручную); все `evidence[].screen_image` встроены base64 (`data:` или `cid:`), нет ссылок на отсутствующие `screens/*.png`.
12. Нет данных пользователя, случайно попавших в ledger.

### B. Язык и содержание отчёта

13. Все `issues[].title`/`text`/`recommendations[]`, гипотезы, `pdlc.rationale`, `conditions_for_release`, `summary.score_interpretation` — **по-русски** (кроме технических идентификаторов и дословных цитат интерфейса/консоли).
14. Каждая находка опирается на улику (`evidence[].quote` из фактически снятого экрана). Без улики — гипотеза, не находка.
15. **Привязка скриншотов.** Если в `screens/` есть файл, на который ссылается хоть одна evidence, то у этой evidence **обязательно** заполнен `screen_image` (`screens/screen_<N>.png`). Без этого `pack_report` встраивает mhtml/HTML без привязки к находке — читатель видит «встроено N скриншотов», но ни один не подписан под конкретной проблемой. Это **самая частая ошибка прогона** в реальных запусках: агент сохраняет PNG'и, но забывает проставить `screen_image` в `evidence`, и `report.html`/`report.mhtml` показывают текстовую улику `screen screen_09_request_closed.png: «…»` без подписи к картинке.
16. **Нумерация экранов.** `evidence[].screen` — **строго целое число** (1, 2, 3…). НЕ строка-имя файла (`"screen_09_request_closed.png"`), НЕ слайс (`"screen_09"`). Строки в `screen` ломают отрисовку `evidence` в HTML (фактически `pack_report` печатает «screen screen_09_request_closed.png: «…»» без картинки).
17. **Все скриншоты, на которые ссылается `evidence`, существуют в `screens/`** как `screen_<N>.png` (каноническое имя), а контекстные снимки (например, `screen_03_validate_error.png`) — допустимы только как дополнительные, **не вместо** канонического `screen_03.png`. Если находка говорит «на экране 7», `screens/screen_07.png` должен существовать.

> Если `pack_report` вернул `ERROR` или warning про расхождение `screens_captured` — исправь `meta.screens_captured` и пересобери, прежде чем сдавать.
