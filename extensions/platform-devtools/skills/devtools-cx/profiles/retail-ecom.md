---
name: cx-profile-retail-ecom
version: 1
description: "Профиль для e-commerce: каталог, корзина, чекаут, оплата, трекинг доставки."
---

# Профиль: e-commerce путь (retail-ecom)

## Когда применять

- `product_category = retail` или `ecosystem = delivery` (Самокат, Яндекс Еда, и т.п.)
- `sub_type ∈ {delivery, marketplace, food, grocery, marketplace}`
- `audience ∈ {mass, affluent}`
- `journey_type ∈ {conversion, retention, service}`

## Дополнительные критерии

- **cart_clarity** — ясность состава корзины, возможность редактирования, итоговая сумма.
- **checkout_friction** — количество шагов до оплаты, обязательность регистрации.
- **payment_trust** — видимость логотипов платёжных систем, поддержка СБП, Apple/Google Pay.
- **delivery_clarity** — прозрачность сроков и стоимости доставки (особенно в зависимости от адреса).
- **order_tracking** — наличие трекинга после оплаты (статус заказа, где курьер).
- **return_path** — ясность возврата / отмены (особенно до оплаты).
- **cross_sell** — уместность рекомендаций (не мешают основному сценарию).

## Правила (rules)

- Если между «добавить в корзину» и «оплата» более 4 шагов — это `severity = mid`.
- Обязательная регистрация до просмотра корзины (без гостевого чекаута) — `severity = mid`.
- Отсутствие СБП / Apple Pay в оплате — `severity = mid` (для mass).
- Скрытая стоимость доставки (появляется только на последнем шаге) — `severity = crit`.
- Невозможность отменить заказ до оплаты — `severity = mid`.
- Отсутствие трекинга после оплаты — `severity = mid`.
- Тайминг: экран после оплаты не должен грузиться > 5 секунд (см. `references/claim-types.md`, claim_type = timing).

## Scoring

```yaml
scoring:
  weights: {crit: 1.7, mid: 0.6, info: 0.15}
```

## Дополнительные severity_rules

- Скрытая стоимость доставки → `crit`.
- Несколько неработающих способов оплаты (например, ошибка 500 на СБП) → `crit`.
- Пустой экран после оплаты (без подтверждения) → `crit`.
- Кросс-продажи перекрывают основной CTA → `mid`.

## Пример

**Сценарий:** «пройди заказ пиццы на сайте Додо от выбора до оплаты для масс»
**Применить:** retail-ecom
**Фокус:** cart_clarity, checkout_friction, payment_trust, delivery_clarity.

## Fallback

Для других типов ритейла (например, fashion marketplace с большой каталог-вью) — extended rules по `sub_type = marketplace` могут быть добавлены позже. Сейчас fallback → universal (`references/rubric.md`).

## Обязательные проходы

Специфических проходов для v1 нет. Если в брифе указан фокус на `cart_clarity` или `checkout_friction` — стадия 2 уделяет этим подкритериям повышенное внимание.

## PDLC-модификаторы

Стандартная шкала без ужесточения. Yellow в `cost` (например, CO-01 «итог скрыт до конца») остаётся yellow — не повышается до red.
