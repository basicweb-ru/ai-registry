# 03. Evidence-gate: типизация утверждений, counter-evidence, pre-verdict

> Стадия 3. User-prompt. Вызывается ОДИН раз после стадии 2 (после сбора всех кандидатов со всех экранов).
> Это **самый важный слой** пайплайна. Без него скилл скатится в «LLM выдумывает проблемы».

## Назначение

Превратить «сырых кандидатов» со стадии 2 в **строго типизированные findings** с доказательной базой. Каждый кандидат:
1. Получает финальный `claim_type` (может переклассифицироваться относительно `preliminary_claim_type`).
2. Получает финальный `evidence` (≤8 штук) — нормализованные цитаты.
3. Если `claim_type ∈ {absence, late}` — ищет `counterevidence` по всему ledger.
4. Получает `pre_evidence_verdict` ∈ `eligible | hypothesis | drop`.
5. Получает `severity` ∈ `crit | mid | info` (предварительно; финальное — на стадии 4).

Это эмуляция детерминированного V3-gate из `eval_pipeline_v3.py` (CJXplorer). Здесь он делается LLM-инструкциями — менее надёжно, но zero-code.

## Входные данные

```json
{
  "ledger": {
    "screens": [
      {
        "step": 1, "url": "...",
        "visible_text": ["строка 1", "строка 2", ...],
        "states": ["button.disabled", "input.error", ...],
        "errors": ["ошибка 1", ...],
        "controls": [{"type": "input|button|select|...", "label": "...", "state": "..."}],
        "console": [], "network_errors": []
      }
    ],
    "complete": true,   // все ожидаемые шаги сняты?
    "has_timeline": false  // есть ли замер таймингов?
  },
  "candidates": [ /* все кандидаты со стадии 2 */ ],
  "parsed_context": { /* ожидаемые шаги, focus_areas и т.п. */ },
  "profile_rules": [ /* правила из выбранного профиля */ ]
}
```

## Контракт выхода

Массив `findings` (после фильтрации). Массив `hypotheses` (отложенные). Каждый finding содержит:

```json
{
  "id": "i-001",
  "candidate_id": "c-003-1",
  "criterion": "<block.subcriterion> (например: clarity.errors)",
  "defect_code": "CO-23 | null",
  "severity": "black | red | yellow | green",
  "title": "Краткий заголовок (≤80 символов)",
  "text": "1–3 предложения о том, что не так (≤600 символов)",
  "claim_type": "visible | sequence | absence | late | duplicate | prefill | timing",
  "evidence": [{"screen": 3, "quote": "цитата ≤80 символов", "screen_image": "screens/screen_03.png (опц.)"}],
  "counterevidence": [{"screen": 7, "quote": "контрпример"}],
  "pre_evidence_verdict": "eligible | hypothesis | drop",
  "drop_reason": null | "контрпример найден" | "ledger неполный" | ...,
  "coverage_scope": "local | full_path | measured_timeline",
  "included_in_score": true
}
```

`hypotheses` — то же самое, но `pre_evidence_verdict = hypothesis`, `included_in_score = false`.

**Шкала severity — 4 зоны (как в CJXplorer):**

| Зона | Когда ставить |
|---|---|
| `black` | Стоп-кран: юр./регуляторное нарушение, прямой фин. ущерб, утечка ПДн, мисселинг. **Только при доказанном на кадре составе.** |
| `red` | Критичный блокер: потеря введённых данных, недоступность сценария, ложный финиш. |
| `yellow` | Среднее трение/непрозрачность: вредит опыту, но не блокирует. |
| `green` | Косметика, раздражение без блокировки задачи. |

**Правило назначения severity:**

1. Сначала поищи кандидат в `references/defect-codes.md`. Если нашёл совпадение — возьми зону из таблицы.
2. Если совпадения нет — назначь по правилам шага E ниже.
3. При сомнениях между зонами — **нижняя** (антиинфляция).

## Алгоритм (пошагово)

### Шаг A. Финализация `claim_type`

Перепроверь `preliminary_claim_type` кандидата по фактическому `preliminary_evidence` и `ledger`. Регулярки-помощники:

- Если в title/text есть «нет», «отсутств», «не показ», «не вид» — `claim_type = absence`.
- Если есть «поздно», «только после», «внизу», «спрят», «трудно найти» — `claim_type = late`.
- Если есть «дублир», «повтор», «заново» — `claim_type = duplicate`.
- Если есть «после», «до этого», «между экранами», «на следующ» — `claim_type = sequence`.
- Иначе — `visible` (по умолчанию).

Если `claim_type` сменился — пересмотри всю логику ниже (в частности, нужна ли counter-evidence).

### Шаг B. Сбор нормализованного evidence

Из `preliminary_evidence` каждого кандидата оставь ≤8 **самых сильных** улик:
- цитата ≤80 символов;
- нормализовать пробелы (заменить множественные на один) и убрать переносы строк;
- если улика-состояние (`disabled`, `placeholder: ...`) — записать как есть.

### Шаг C. Counter-evidence (ТОЛЬКО для absence и late)

Это **критический шаг**. Применяется **строго** для `claim_type ∈ {absence, late}`.

1. Сформулируй утверждение в форме: «На экране/во всём пути отсутствует X» или «X появляется только на шаге M». Где X — конкретный термин из текста находки (контрол, текст, состояние).
2. Собери **полный ledger**: для каждого снятого экрана возьми `visible_text`, `states`, `errors`, `controls[*].label`, `controls[*].state`, `console`.
3. Для каждой строки ledger спроси: «Содержит ли это упоминание X или явно противоречит утверждению?».
4. Если нашёл контрпример — запиши его в `counterevidence` (≤8 штук, тот же формат, что `evidence`).
5. Если `ledger.complete = false` — записывать контрпримеры не нужно; сразу ставь `pre_evidence_verdict = hypothesis`.

Решающее правило:
- **контрпример найден И ledger полон** → `pre_evidence_verdict = drop`, `drop_reason = "контрпример найден на экране N"`.
- **контрпример не найден И ledger полон** → `pre_evidence_verdict = eligible`.
- **ledger неполон** (любой шаг из `parsed_context.expected_steps` не снят) → `pre_evidence_verdict = hypothesis`, `drop_reason = "ledger неполный, нельзя утверждать обо всём пути"`.

### Шаг D. Жёсткие правила для других claim_type

- **`sequence`**: нужно ≥2 экранов в `screens`. Если у кандидата только один экран — `pre_evidence_verdict = hypothesis`.
- **`duplicate`**: нужно ≥2 экранов, на которых встречается X. Иначе — `hypothesis`.
- **`prefill`**: требует явного прохода vision-discovery через форму (не по умолчанию). Если ты не делал этот проход — `hypothesis`.
- **`timing`**: требует `has_timeline = true`. Иначе — `hypothesis`.

### Шаг E. Severity

Предварительно (стадия 4 может скорректировать, профиль может ужесточить).

**Шаг 1.** Поищи совпадение с `references/defect-codes.md`:
- Совпало → возьми зону из таблицы (например, CO-23 → `black`, CO-01 → `red`, EF-01 → `yellow`, EF-03 → `green`).
- Запиши `defect_code` в находку (например, `"CO-23"`). Это повышает воспроизводимость отчёта.

**Шаг 2.** Если совпадения нет, назначь по правилу:

| Условие | severity |
|---|---|
| Юр./регуляторное нарушение, прямой фин. ущерб, утечка ПДн, мисселинг — **только при доказанном составе** | `black` |
| Блокирует завершение сценария / ломает безопасность / теряет деньги | `red` |
| Ухудшает опыт, но сценарий завершаем | `yellow` |
| Косметика / стилистика / не идеально, но работает | `green` |

**Шаг 3.** Учти `severity_rules` из брифа. Если в брифе указано «для банка отсутствие подтверждения по СМС — crit», применяй (но в текущей 4-зонной шкале: «crit» → `red`, «block» → `black`).

**Шаг 4.** Учти профиль. Например, `banking-credit` может ужесточать yellow в `cost`/`safety_privacy` до `red`.

**Правило при сомнениях:** нижняя зона (антиинфляция).

### Шаг F. coverage_scope

- `local` — находка касается одного экрана.
- `full_path` — утверждение обо всём пути (absence/late).
- `measured_timeline` — утверждение о таймингах.

### Шаг G. Финальная сортировка

Верни два массива:
- `findings` — `pre_evidence_verdict = eligible` + `included_in_score = true`.
- `hypotheses` — `pre_evidence_verdict = hypothesis` + `included_in_score = false`.
- `dropped` (опционально, для отчёта) — `pre_evidence_verdict = drop`.

## Пример: counter-evidence

**Кандидат**: «На экране онбординга нет кнопки биометрии»
- claim_type = absence
- evidence: [{screen: 3, quote: "Вход по паролю"}]
- ledger.complete = true

**Проверка ledger**: на screen 5 («Настройки безопасности») находится «Вход по Face ID — Вкл», «Вход по Touch ID — Вкл». Это **контрпример**.

**Вердикт**: `pre_evidence_verdict = drop`, `drop_reason = "контрпример найден на экране 5"`, `counterevidence = [{screen: 5, quote: "Вход по Face ID — Вкл"}]`. Находка **не публикуется**.

Если бы `ledger.complete = false` (экран 5 не сняли) — `pre_evidence_verdict = hypothesis`, находка попадает в `hypotheses`.

## Запреты

- Не пропускай counter-evidence для absence/late. Это самая частая ошибка.
- Не классифицируй `claim_type = visible` вслепую — пересмотри по evidence.
- Не завышай severity. `crit` — редко, и только при реальной блокировке/потере/безопасности.
- Не включай в `findings` то, что имеет `pre_evidence_verdict ≠ eligible`.
- Не добавляй новые находки на этой стадии (только фильтрация/типизация).

## Передача дальше

`findings` идёт в стадию 4 (консолидация): там дубликаты сливаются, severity ранжируется, формируется финальный список находок.
