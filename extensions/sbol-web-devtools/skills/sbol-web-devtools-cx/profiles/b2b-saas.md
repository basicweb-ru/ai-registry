---
name: cx-profile-b2b-saas
version: 1
description: "Профиль для B2B-SaaS: онбординг, роли и разрешения, batch-операции, интеграции."
---

# Профиль: B2B-SaaS путь (b2b-saas)

## Когда применять

- `audience = b2b`
- `product_category ∈ {saas, b2b, fintech_b2b, enterprise}`
- `journey_type ∈ {conversion, retention, informational, service}`

## Дополнительные критерии

- **role_management** — управление ролями и разрешениями (admin / editor / viewer); инвариант: админ может назначать роли.
- **workspace_isolation** — изоляция данных между workspace/organization.
- **batch_operations** — массовые операции (импорт, экспорт, bulk update); отсутствие = `mid` для аудитории enterprise.
- **api_clarity** — наличие документации API, webhooks, sandbox.
- **integration_onboarding** — onboarding для интеграций (Slack, Jira, BI-системы).
- **billing_clarity** — прозрачность биллинга: тариф, лимиты, overage, invoices.
- **admin_observability** — audit log, мониторинг активности пользователей.
- **data_export** — возможность выгрузить свои данные (CSV/JSON/API).
- **sso_support** — поддержка SSO (SAML / OIDC) для enterprise.

## Правила (rules)

- Отсутствие управления ролями (или невозможность назначить роль) — `severity = crit` для b2b.
- Невозможность пригласить пользователя по email без ограничений по домену — `mid`.
- Отсутствие audit log / истории действий — `mid` (для enterprise → `crit`).
- Отсутствие API-документации — `mid` для SaaS (для enterprise → `crit`).
- Отсутствие возможности выгрузить данные — `mid`.
- Непрозрачный биллинг (непонятно, за что платишь) — `mid`.
- Отсутствие SSO при enterprise-тарифе — `mid`.
- Длинный онбординг без возможности skip / invite team параллельно — `mid`.

## Scoring

```yaml
scoring:
  weights: {crit: 1.8, mid: 0.6, info: 0.1}
```

## Дополнительные severity_rules

- Отсутствие ролевой модели → `crit`.
- Невозможность разделить workspace по командам / проектам → `mid` для SaaS, `crit` для enterprise.
- Невозможность экспортировать свои данные → `mid`.
- Скрытые лимиты (не показаны до превышения) → `mid`.

## Пример

**Сценарий:** «пройди онбординг Notion для команды из 5 человек как admin»
**Применить:** b2b-saas
**Фокус:** role_management, workspace_isolation, integration_onboarding, billing_clarity.

## Fallback

Если `audience ≠ b2b` — fallback на universal (`references/rubric.md`).

## Обязательные проходы

В v1 — нет. В v2 — `role_management` проход (admin / editor / viewer, кто что может делать).

## PDLC-модификаторы

Для `product_category = enterprise` ужесточение: **отсутствие ролевой модели** (`role_management` не подтверждена) → сразу `block` (даже если других red нет). Yellow в `cost` или `safety_privacy` → `fix`.

## Что НЕ покрывает профиль

- Технические перформанс-аудиты (Lighthouse, FPS) — для этого используй скилл `sbol-web-devtools` без `sbol-web-devtools-cx`.
- Безопасность (CSP, CORS, RBAC на API) — это другие скиллы.
- Тест-стратегия / coverage — вне scope.
