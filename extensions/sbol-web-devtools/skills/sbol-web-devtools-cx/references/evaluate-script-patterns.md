# Evaluate-script: проверенные JS-шаблоны для `evaluate_script`

> Шпаргалка по **типичным задачам** чтения DOM/состояния на стадии 2 (`prompts/02-discover-screen.md`).
> Параметр `function` MCP-инструмента `evaluate_script` — это строка с JS-функцией, например `() => { ... }`.
> Применение `evaluate_script` описано в [разделе «Консоль и JavaScript»](../../../docs/devtools.md#консоль-и-javascript).

## Чек-лист перед отправкой (10 секунд)

1. **Внешняя обёртка JSON — двойные кавычки**: `"function":"() => { ... }"`.
2. **Внутри JS — одинарные кавычки** для строк: `'button'`, не `"button"`.
3. **Никаких `//` однострочных комментариев** — часто теряются при передаче, V8 ругается `Unexpected end of input`. Либо `/* */`, либо удалить.
4. **`Array.from(...)`** перед `.map` / `.filter` / `.find` / `.reduce` на результате `querySelectorAll` (NodeList не имеет `.map`).
5. **Никаких DOM-узлов в return** — оборачивай в `{tag, text, attrs}` (иначе `[object HTMLElement]` или ошибка сериализации).
6. **Баланс скобок**: на каждое `=> {` — ровно одна `}` в конце; на каждое `.map((…) => {` — `})`.
7. **`async () => {}`** обязательно, если внутри `await`.
8. **Не вызывай `uid`-зависимые функции** (например, `click`) — `evaluate_script` исполняется в контексте страницы, а `uid` живут в snapshot MCP; их нельзя передать как переменную.

> Эти шаблоны синтезированы из известного поведения MCP и частых CX-сценариев. **Перед боевым прогоном прогони на тестовой статичной странице** (data:text/html с 1 input + 1 button) — поведение `evaluate_script` на edge-кейсах (shadows, iframes, blob URL) может отличаться между версиями `chrome-devtools-mcp`.

---

## P1. Поиск инпутов по точному префиксу плейсхолдера

```js
() => {
  const prefixes = ['Поиск', 'ID', 'ИНН', 'Email', 'Телефон'];
  const sel = prefixes.map(p => `input[placeholder^="${p}" i]`).join(', ');
  const inputs = Array.from(document.querySelectorAll(sel)).map(i => ({
    placeholder: i.placeholder || '',
    type: i.type || '',
    name: i.name || '',
    id: i.id || '',
    visible: i.offsetParent !== null,
    disabled: !!i.disabled
  }));
  return { count: inputs.length, inputs };
}
```

> **Почему `^=` вместо `*=`:** `*=` ловит `videoID`, `userID` при поиске по `ID`. `^=` ограничивает совпадение началом строки и не даёт ложных хитов.

---

## P2. Все кнопки рядом с конкретным textarea + детекция иконки отправки

```js
() => {
  const cta = Array.from(document.querySelectorAll('textarea'))
    .find(ta => (ta.value || '').includes('Документ ЭДО'));
  if (!cta) return { found: false };
  const root = cta.closest('form') || cta.closest('div[class*="root"]') || cta.parentElement || document.body;
  const buttons = Array.from(root.querySelectorAll('button')).map((b, i) => {
    const svg = b.querySelector('svg');
    let hasMaterialSendIcon = false;
    if (svg) {
      const path = svg.querySelector('path');
      // SVG-path Material Design "send". Для paperclip / Telegram paper-plane — другие path'ы.
      if (path) hasMaterialSendIcon = (path.getAttribute('d') || '').includes('M2.01 21L23.12 2');
    }
    return {
      idx: i,
      text: (b.textContent || '').substring(0, 15),
      visible: b.offsetParent !== null,
      disabled: !!b.disabled,
      hasMaterialSendIcon,
      className: (b.className || '').substring(0, 25)
    };
  });
  return { found: true, count: buttons.length, buttons };
}
```

> **Material Design caveat:** `M2.01 21L23.12 2` — это путь иконки `send` из Material Icons. На других UI-китах (Telegram-стиль paper-plane, paperclip, иконка «самолётик») вернёт `false`. Для каждого продукта проверяй реальный путь в snapshot.

---

## P3. Null-safe чтение текста / значения / геометрии

```js
() => {
  const el = document.querySelector('.my-selector');
  if (!el) return null;
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  // textContent.substring, не innerHTML — HTML-обрезка режет посреди тегов и портит вывод.
  return {
    tag: el.tagName,
    text: (el.textContent || '').substring(0, 200),
    value: el.value ?? '',
    href: el.href ?? '',
    rect: r ? { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left) } : null
  };
}
```

---

## P4. Полная проверка видимости (не только `offsetParent`)

```js
() => {
  const el = document.querySelector('.target');
  if (!el) return { found: false };
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const cs = (s) => (style.getPropertyValue(s) || '').trim();
  return {
    found: true,
    inDOM: !!el.offsetParent,
    inViewport: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight,
    width: rect.width,
    height: rect.height,
    display: cs('display'),
    visibility: cs('visibility'),
    opacity: cs('opacity'),
    overflow: cs('overflow')
  };
}
```

> `offsetParent === null` для `position: fixed` элементов — это **нормально**, а не «скрыт». Всегда проверяй `getComputedStyle` + `getBoundingClientRect`.

---

## P5. Polling ожидания появления элемента (до 5с)

```js
async () => {
  const sel = '.spinner-replaced-by-content';
  const TIMEOUT_MS = 5000;
  const POLL_MS = 100;
  const start = Date.now();
  try {
    while (Date.now() - start < TIMEOUT_MS) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) {
        return { ready: true, waited_ms: Date.now() - start };
      }
      await new Promise(r => setTimeout(r, POLL_MS));
    }
    return { ready: false, timeout_ms: TIMEOUT_MS };
  } catch (e) {
    return { ready: false, error: String(e && e.message || e) };
  }
}
```

> `try/catch` — обязательно: если страница перейдёт на другую в середине цикла, `document.querySelector` может бросить; без `try` функция вернёт «Uncaught (in promise)» и результат потеряется.

---

## P6. Поиск элемента по тексту через `TreeWalker`

```js
() => {
  const wanted = 'Документ ЭДО';
  const MAX_HITS = 50;
  const MIN_LEN = 3;
  const hits = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const t = (n.nodeValue || '').trim();
      if (t.length < MIN_LEN) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let n;
  while ((n = walker.nextNode()) && hits.length < MAX_HITS) {
    if ((n.nodeValue || '').includes(wanted)) {
      const el = n.parentElement;
      if (el) {
        hits.push({
          tag: el.tagName,
          cls: (el.className || '').toString().substring(0, 30),
          text: (el.textContent || '').substring(0, 80)
        });
      }
    }
  }
  return { count: hits.length, hits, truncated: hits.length >= MAX_HITS };
}
```

> `acceptNode` отбрасывает пустые и односимвольные текстовые ноды (которых на тяжёлых страницах тысячи) — без этого паттерн может ощутимо тормозить на 500KB+ HTML.

---

## P7. Safe-wrapper для любых evaluate_script

Оборачивай полезный код во внешний `try/catch` и возвращай структуру с `error` — тогда любые сбои **видны в ответе**, а не теряются.

```js
() => {
  try {
    // ... полезный код ...
    return { ok: true, data: /* ... */ };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e), stack: e && e.stack ? String(e.stack).substring(0, 300) : '' };
  }
}
```

---

## Антипаттерны (не повторять)

| Что | Почему плохо | Как правильно |
|---|---|---|
| `document.querySelectorAll('.x').map(...)` | У `NodeList` нет `.map` — `X.map is not a function` | `Array.from(document.querySelectorAll('.x')).map(...)` |
| `// однострочный комментарий` внутри функции | Часто теряется при передаче; парсер V8: `Unexpected end of input` | `/* комментарий */` или удалить |
| `await fetch(...)` без `async () => {}` | Функция не дождётся ответа, вернётся `Promise {}` | `async () => { ... }` |
| Возврат DOM-узла из функции | `[object HTMLElement]` или ошибка JSON-сериализации | Обернуть в `{tag, text, attrs}` |
| `el.textContent` / `el.value` без `if (el)` | `Cannot read properties of null (reading 'textContent')` | `const el = document.querySelector('...'); if (!el) return null;` |
| Вложенные `"…"` в JSON-строке без escape | Парсер JSON ломается | Одинарные кавычки внутри JS: `'button'` вместо `"button"` |
| Длинный `innerHTML.substring(N)` для вывода | Рубит HTML посреди тегов, вывод — мусор | Использовать `textContent.substring(N)` (P3) |
| `offsetParent === null` = «скрыт» | Для `position: fixed` это норма | Дополнительно `getComputedStyle` + `getBoundingClientRect` (P4) |
| `document.querySelector` без селектора-квоты | DOM-парсер может сломать вложенные скобки в `:not()` | Сначала собери селектор строкой: `const sel = '...' + '.target';` |
| Polling-цикл без `try/catch` | Если страница уйдёт в середине — функция бросит исключение молча | P5 / P7 — `try/catch` + возврат структуры с `error` |

---

## Связь с другими reference

- [Справочник DevTools](../../../docs/devtools.md)
- Контекст использования на стадии 2 (discovery): `prompts/02-discover-screen.md` → «Чтение DOM/состояния».
- Структура отчёта, в который пойдут найденные улики: `prompts/06-report-shape.md` + `examples/cx-report.example.json`.
- Defect codes (`CP-19`, `CO-23` и др.) для классификации находок: `references/defect-codes.md`.
- Критериальная модель для `criterion` в находках: `references/rubric.md`.
