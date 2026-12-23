# Профили CX-оценки

> Как выбирается профиль, что в нём содержится и что делать при отсутствии подходящего.

## Что такое профиль

Профиль — это **специализация критериальной модели** под конкретную комбинацию
`product_category × audience × journey_type`. Он не отменяет универсальную модель,
а **дополняет** её:

- Добавляет критерии, специфичные для домена (например, `loan_disclosure` для кредитов).
- Задаёт правила (`severity_rules`), калибрующие severity для частых кейсов.
- Уточняет веса для скоринга.
- Включает обязательные проходы (например, `autofill` для банков).

## Когда какой профиль применять

Подбор профиля — на стадии 0 (`prompts/00-system-analyst.md`) по `input contract`:

| `product_category` | `audience` | `journey_type` | Профиль |
|---|---|---|---|
| `banking` | mass / affluent / business | conversion / service | `banking-credit` |
| `banking` | mass / affluent | retention | `banking-credit` |
| `banking` | b2b | любой | (нет специализации — fallback на universal) |
| `retail` | mass / affluent | conversion / retention / service | `retail-ecom` |
| `saas` / `b2b` / `fintech_b2b` / `enterprise` | b2b | любой | `b2b-saas` |
| (любой другой) | (любой) | (любой) | **fallback → `universal`** |

**Универсальная модель** (`references/rubric.md`) применяется:

- Когда ни один профиль не подходит под `product_category × audience × journey_type`.
- Когда пользователь явно указал `profile = universal`.
- Когда ledger пустой (первый прогон без истории).

## Структура файла профиля

```yaml
---
name: cx-profile-<name>
version: 1
description: "<краткое описание>"
---

# Профиль: <название>

## Когда применять
- product_category = ...
- audience = ...
- journey_type = ...

## Дополнительные критерии
- criterion_name — что оцениваем
- ...

## Правила (rules)
- "Если X — severity = Y" — калибровки для частых кейсов

## Scoring (опц.)
yaml
scoring:
  weights: {crit: 1.5, mid: 0.5, info: 0.1}

## Дополнительные severity_rules
- Перечень специфических для профиля повышений severity

## Обязательные проходы
- autofill — обязателен для banking-credit

## Пример
**Сценарий:** «<пример сценария>»
**Применить:** <profile>
**Фокус по правилам:** <focus_areas>

## Fallback
- Если профиль не подходит → universal
```

## Встроенные профили v1.0

| Профиль | Файл | Когда |
|---|---|---|
| `banking-credit` | `banking-credit.md` | Кредитование (потреб, ипотека, авто, рефинанс, кредитка) для mass/affluent/business |
| `retail-ecom` | `retail-ecom.md` | E-commerce / delivery / marketplace / food / grocery для mass/affluent |
| `b2b-saas` | `b2b-saas.md` | B2B SaaS / enterprise / fintech_b2b для b2b audience |
| `universal` | `references/rubric.md` | Fallback для всех остальных |

## Как добавить новый профиль

1. Создать файл `profiles/<name>.md` по шаблону выше.
2. В шапке — YAML frontmatter с `name: cx-profile-<name>`, `version: 1`, `description`.
3. В таблице подбора (`## Когда какой профиль применять` в этом README) добавить строку.
4. Если у профиля есть обязательные проходы (например, `autofill`) — описать в `prompts/02-discover-screen.md` → секция «Профильные проходы».
5. Перебампить версию скилла в `metadata.md` (PATCH-инкремент).

## Связь с PDLC-гейтом

Профиль может модифицировать PDLC-решение (см. `references/pdlc-gate.md` → «Контекстные модификаторы»).
Если профиль вводит ужесточение — это отражается в `prompts/06-report-shape.md` при сборке `meta.pdlc`.
