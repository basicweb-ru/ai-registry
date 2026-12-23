---
name: ift_performance_check
description: "Комплексная проверка платформы ИФТ СБОЛ — динамическая авторизация, UI-чеклист, сетевой аудит, проверка API, производительность, кросс-браузерная совместимость. Использовать при упоминании проверка платформы ИФТ, IFT platform check, проверить СБОЛ, аудит платформы."
---

# IFT Platform Check

Комплексная проверка платформы ИФТ СБОЛ через DevTools MCP.

## Параметры вызова

**Must** Всегда навык должен запускаться с самого начала.

```
/skills ift_performance_check [login] [password]
```

- **`login`** — обязательный параметр, логин пользователя
- **`password`** — обязательный параметр, пароль пользователя
- **`--headless`** — запуск в headless-режиме (без открытия окна браузера). По умолчанию: выключен
  > ⚠️ **Важно:** `--headless` задаётся на уровне MCP-сервера в `gigacode-extension.json`. 
  > Добавьте `"--headless"` в `args` MCP-сервера `devtools`. Без этого браузер всегда открывается видимым.
  > ```json
  > "args": [
  >   "run-sberbro-devtools-mcp.mjs",
  >   "--no-usage-statistics",
  >   "--no-performance-crux",
  >   "--headless"
  > ]
  > ```
- **`--quick`** — быстрый режим (только авторизация + базовые проверки). По умолчанию: выключен
- Пример:
  ```
  /skills ift_performance_check plsbollMainAT Testing1!
  ```

## Рабочий процесс

### 0. Получение ссылки авторизации

**Каждый раз** при выполнении скилла динамически получить актуальную ссылку:

```bash
NODE_TLS_REJECT_UNAUTHORIZED=0 LOGIN=login PASSWORD=password node ./authChain.js
```

Извлечь из вывода строку `Redirect:` — это будет URL для навигации.

**Если authChain.js завершился с ошибкой:**
- Проверить доступность `ift-csa.testonline.sberbank.ru`
- Проверить корректность LOGIN/PASSWORD
- Завершить проверку с ошибкой

### 1. Навигация

Использовать полученную ссылку авторизации для навигации к платформе.

**Если указан `--headless`:**

1. Проверить, есть ли открытая страница:
   ```
   mcp__devtools__list_pages
   ```
2. Если страница не открыта — создать вкладку:
   ```
   mcp__devtools__new_page  url=<Redirect из authChain>
   ```
3. Если есть — просто навигировать:
   ```
   mcp__devtools__navigate_page  type=url  url=<Redirect из authChain>
   ```
4. Установить viewport для консистентности:
   ```
   mcp__devtools__emulate  viewport="1920x1080x1"
   ```

**Если `--headless` НЕ указан:**

Перейти по URL авторизации:

```
mcp__devtools__navigate_page  type=url  url=<Redirect из authChain>
```

Дождаться полной загрузки страницы платформы.

#### 1.5. Проверка успешности загрузки

После навигации выполнить snapshot и проверить наличие экранов ошибки:

```
mcp__devtools__take_snapshot
```

**Экраны ошибки (распознавать по тексту заголовка `<h1>`):**

| Экран | Описание |
|-------|----------|
| **«Ничего не загрузилось»** | SPA не инициализировалась, ресурсы не загрузились |
| **«Страница не найдена»** | Страница вернула 404 |
| **«Попробуйте зайти позже»** | Сервер недоступен / временный сбой |

**Если обнаружен один из экранов ошибки:**

1. **Попытка повторной авторизации** — вызвать authChain.js заново:
   ```bash
   NODE_TLS_REJECT_UNAUTHORIZED=0 LOGIN=login PASSWORD=password node ./authChain.js
   ```
2. Извлечь новый `Redirect:` URL
3. Перейти по новому URL:
   ```
   mcp__devtools__navigate_page  type=url  url=<новый Redirect>
   ```
4. Подождать загрузки (5–10 секунд)

**После повторной навигации** — снова выполнить snapshot.

- **Если страница загрузилась корректно** (нет экранов ошибки) — продолжить к шагу 2
- **Если ошибка повторилась** — стенд недоступен:
  1. Вывести на экран: **«⚠️ Стенд недоступен — повторная авторизация не помогла»**
  2. Записать в отчёт в раздел «Навигация»:
     ```
     - [ ] Ссылка авторизации получена динамически
     - [x] Навигация: 1-я попытка — ошибка (<описание>)
     - [x] Навигация: повторная попытка — ошибка (<описание>)
     - [ ] Стенд НЕ доступен
     ```
  3. Завершить проверку с ошибкой

### 2. Базовый анализ (все режимы)

Выполнить параллельно:

```
mcp__devtools__take_snapshot
mcp__devtools__list_console_messages
mcp__devtools__list_network_requests
```

**Что фиксировать:**
- Ошибки в консоли (console.error)
- 4xx/5xx статусы в сети
- Запросы > 2000 мс
- Pending запросы
- Размер response-боди (transferSize)
- Заголовок `execution-time` — если 99999999 или другое аномальное значение

### 3. UI-чеклист

На основе snapshot проверить ключевые элементы страницы:

| Проверка | Описание |
|----------|----------|
| **Header** | Навигация, пользователь, логотип |
| **Sidebar** | Дерево навигации, иконки, состояния |
| **Main content** | Таблицы, формы, данные |
| **Footer** | Версия, копирайт |
| **Modal/Popups** | Всплывающие окна (если есть) |
| **Error states** | Обработка ошибок, пустые состояния |
| **Loading states** | Спиннеры, скелетоны |
| **Tooltips** | Подсказки при hover |

### 3.1. Quick-mode (если `--quick`)

Пропустить детальную проверку UI, оставить только:
- Навигация выполнена успешно
- Нет критических ошибок в консоли
- Нет 5xx в сети

Перейти к шагу 5.

### 4.1. Категоризация запросов

Проверить все запросы по типам:

```
mcp__devtools__list_network_requests  resourceTypes=["document","fetch","xhr"]
```

**Что проверять:**
- **Document** — HTML страницы, серверный рендеринг
- **Fetch/XHR** — API вызовы
- **Static assets** — JS, CSS, fonts, images

#### 4.2. Проверка API-запросов

Для каждого fetch/XHR запроса:

```
mcp__devtools__get_network_request  reqid=<id>
```

| Что проверять | Детали |
|---------------|--------|
| `execution-time` | Заголовок response — аномальные значения |
| Status code | Должен быть 200/201/204 |
| Content-Type | application/json для API |
| Response size | Аномально большие ответы |
| Caching headers | Cache-Control, ETag |

#### 4.3. Проверка статики

| Что проверять | Детали |
|---------------|--------|
| **JS bundles** | Gzip/Brotli, version hash |
| **CSS** | Минификация, префиксы |
| **Images** | WebP/AVIF, размеры |
| **Fonts** | WOFF2, preload |

### 5. Быстрый performance check

Выполнить параллельно:

```
mcp__devtools__lighthouse_audit  mode=snapshot  mode=device
```

**Что фиксировать:**
- Performance score
- Accessibility warnings
- SEO issues
- Best practices violations

### 5.1. Quick-mode (если `--quick`)

Пропустить detailed performance, оставить только lighthouse snapshot.

Перейти к шагу 7.

### 6. Performance Trace

```
mcp__devtools__performance_start_trace  reload=true  autoStop=true
```

Дождаться остановки трассировки.

### 7. Анализ метрик

Получить insight set id из результата trace (обычно `NAVIGATION_0`), затем:

```
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=LCPBreakdown
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=ThirdParties
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=CLSCulprits
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=RenderBlocking
```

### 8. Глубокий анализ проблем

**Если в отчёте найдены проблемы** (любая метрика 🟡 или 🔴), выполнить:

#### 8.1. Поиск в коде

```
glob: **/*проблемный_компонент*.tsx
glob: **/*проблемный_компонент*.ts
grep:关键词 по имени компонента/хука/слайса
```

#### 8.2. Проверка антипаттернов

| Антипаттерн | Где искать | Что ищем |
|-------------|-----------|----------|
| **setState/dispatch в useMemo/useCallback** | `useMemo(() => { dispatch(...)` | Dispatch внутри чистых функций |
| **setState в рендере** | Функция-компонент | setState без обработчика события |
| **Heavy computation in render** | map/reduce без useMemo | Тяжёлые вычисления без мемоизации |
| **Unbounded list without virtualization** | Рендер списка > 20 элементов | `<div>.map(...)` без windowing |
| **Missing React.memo / useMemo** | Дорогие подкомпоненты | Re-render без условий |
| **Large bundle / missing code-split** | chunk-размеры > 500 КБ | `import()` без ленивой загрузки |
| **Missing Suspense / Loading state** | Асинхронные данные | Нет fallback при загрузке |

#### 8.3. Результат глубокого анализа

Каждая найденная проблема:

```
[ПОДПРОБЛЕМА]
Проблема:        <описание проблемы>
Файл:            <путь к файлу>
Строка:          <номер строки>
Код:             <код с контекстом ±15 строк>
Антипаттерн:     <тип антипаттерна>
Влияние:         <как это влияет на производительность>
Рекомендация:    <конкретный шаг исправления>
```

### 9. Критерии оценки

| Метрика | 🟢 OK | 🟡 WARN | 🔴 FAIL |
|---------|-------|---------|---------|
| LCP     | < 2500 мс | 2500–4000 мс | ≥ 4000 мс |
| CLS     | < 0.1 | 0.1–0.25 | ≥ 0.25 |
| TTFB    | < 200 мс | 200–600 мс | ≥ 600 мс |
| Console errors | 0 | 1–2 | > 2 |
| API 5xx | 0 | 1–2 | > 2 |

### 10. Формирование отчёта

Создать файл `reports/ift-platform-performance-[YYYY-MM-DD_HH-mm-ss].md` со структурой:

```markdown
# IFT Platform Check Report

## Параметры
- **Страница:** <путь>
- **Дата:** <date>
- **Режим:** <quick/full>
- **Headless:** <true/false>

## Навигация
- [ ] Ссылка авторизации получена динамически
- [ ] Навигация выполнена успешно

## Базовый анализ
- Console errors: X
- Network issues: X
- 4xx/5xx responses: X

## UI-чеклист
- [ ] Header корректен
- [ ] Sidebar корректен
- [ ] Main content отображается
- ...

## Сетевой аудит
- API запросов: X (OK: X, Errors: X)
- Static assets: X
- Largest request: <size> (<name>)

## Performance
- LCP: <мс>
- CLS: <score>
- TTFB: <мс>
- Lighthouse score: <score>

## Найденные проблемы
[Если есть — подпроблемы из шага 11]

## Рекомендации
[Конкретные шаги по улучшению]
```

### 11. Безопасность

- Не сохранять _sensitive_ данные (токены, cookie, PII)
- Маскировать номера карт: `**** **** **** 1234`
- Не логировать full response body, только метрики
- AuthToken из ссылки **не сохранять** в отчёте

## Валидация

- [ ] Ссылка авторизации получена динамически
- [ ] Навигация по ссылке выполнена
- [ ] Страница загружена до стабильного состояния
- [ ] Базовый анализ выполнен
- [ ] UI-чеклист пройден
- [ ] Сетевой аудит выполнен
- [ ] Lighthouse audit выполнен
- [ ] Performance trace выполнен с reload
- [ ] Все insights проанализированы
- [ ] API-запросы проверены
- [ ] Отчёт сформирован и сохранён
- [ ] Проблемы найдены? → Выполнить глубокий анализ
- [ ] Глубокий анализ завершён? → Дополнить отчёт
- [ ] Отчёт сохранён в файл `reports/ift-platform-performance-[YYYY-MM-DD_HH-mm-ss].md`
