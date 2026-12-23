---
name: sbol_performance_audit
description: "Автоматический аудит производительности СБОЛ через DevTools MCP: очистка порта, запуск сервера, навигация (включая headless-режим), performance trace, анализ Core Web Vitals, LCP-breakdown, network/consolid аудит, Lighthouse, формирование отчёта с рекомендациями. Использовать при упоминании аудит производительности, performance audit, проверить перформанс, LCP, Core Web Vitals, SBOL performance."
Parameters: 
    - path - путь_страницы, по умолчанию имя проекта из package.json
    - port - порт, по умолчанию 4242
    - headless - запускать без открытия браузера, по умолчанию не указан	
---

# SBOL Performance Audit

Автоматический аудит производительности страниц СБОЛ через DevTools MCP.

## Параметры вызова

```
/skills sbol_performance_audit [path] [port] [--headless]
```

- **`path`** — не обязательный параметр, путь к странице, по умолчанию имя проекта из package.json. 
- **`port`** — порт сервера. По умолчанию: `4242`
- **`--headless`** — запуск в headless-режиме (без открытия окна браузера). По умолчанию: выключен
- Пример:
  ```
  /skills sbol_performance_audit
  /skills sbol_performance_audit region.operations
  /skills sbol_performance_audit region.operations 4242 --headless
  ```

### 🇷🇺 Вывод отчёта

**Отчёт о производительности ДОЛЖЕН выводиться строго на русском языке.**
Все разделы, заголовки, описания проблем, рекомендации, чеклисты и метрики — на русском.
Исключение: код, пути файлов, имена переменных, HTTP-заголовки, JSON-ключи, console.error сообщения DevTools.

### Headless-режим

При указании флага `--headless`:

1. Перед навигацией выполнить запуск/подключение браузера в headless-режиме:
   ```
   mcp__devtools__emulate  viewport="1920x1080x1"
   ```
2. DevTools MCP автоматически подключится к существующему процессу Chrome, запущенному с `--headless`.
3. Если браузер ещё не запущен — открыть новую вкладку с headless-флагом:
   ```
   mcp__devtools__new_page  url=http://localhost:<port>/<path>  isolatedContext="sbol-audit-headless"
   ```
4. Все действия (trace, screenshot, snapshot) выполняются без отображения окна.

**Преимущества:**
- Не мешает работе пользователя (нет окна браузера)
- Полноценный аудит с LCP/CLS/Core Web Vitals
- Совместимость с CI/CD пайплайнами

## Рабочий процесс

### 1. Очистка порта

Проверить и убить процесс на порту:

```bash
lsof -ti :<порт> 2>/dev/null | xargs kill -9 2>/dev/null
```

Если порт свободен — продолжить.

### 2. Запуск сервера

```bash
npm start
```

Дождаться появления в консоли:
```
Local:   http://localhost:<port>
```

### 3. Навигация

**Если указан `--headless`:**

1. Проверить, есть ли открытая страница:
   ```
   mcp__devtools__list_pages
   ```
2. Если страница не открыта — создать headless-вкладку:
   ```
   mcp__devtools__new_page  url=http://localhost:<port>/<path>
   ```
3. Если есть — просто навигировать:
   ```
   mcp__devtools__navigate_page  type=url  url=http://localhost:<port>/<path>
   ```
4. Установить viewport для консистентности метрик:
   ```
   mcp__devtools__emulate  viewport="1920x1080x1"
   ```

**Если `--headless` НЕ указан:**

Перейти по URL:

```
mcp__devtools__navigate_page  type=url  url=http://localhost:<port>/<path>
```

Дождаться полной загрузки страницы (HMR connected + все запросы 200/304).

### 4. Базовый анализ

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

### 5. Performance Trace

```
mcp__devtools__performance_start_trace  reload=true  autoStop=true
```

Дождаться остановки трассировки.

### 6. Анализ метрик

Получить insight set id из результата trace (обычно `NAVIGATION_0`), затем:

```
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=LCPBreakdown
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=ThirdParties
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=CLSCulprits
mcp__devtools__performance_analyze_insight  insightSetId=NAVIGATION_0  insightName=RenderBlocking
```

### 7. Lighthouse Audit

```
mcp__devtools__lighthouse_audit  mode=snapshot
```

### 8. Анализ детальных запросов

Проверить ключевые API-запросы:

```
mcp__devtools__get_network_request  reqid=<id_запроса>
```

Что проверять:
- `execution-time` в response headers
- Размер request/response body
- Duration запросов

### 10. Глубокий анализ проблем

**Если в отчёте найдены проблемы** (любая метрика 🟡 или 🔴), выполнить глубокий анализ:

#### 10.1. Инициализация

```
[ОТКРЫТЬ ПРОБЛЕМУ ИЗ ОТЧЁТА]
```

#### 10.2. Поиск в коде

Найти все файлы, связанные с проблемным компонентом/эндпоинтом:

```
glob: **/*проблемный_компонент*.tsx
glob: **/*проблемный_компонент*.ts
grep:关键词 по имени компонента/хука/слайса
```

#### 10.3. Проверка антипаттернов

Для каждого найденного файла проверить:

| Антипаттерн | Где искать | Что ищем |
|-------------|-----------|----------|
| **setState/dispatch в useMemo/useCallback** | `useMemo(() => { dispatch(...)` | Dispatch внутри чистых функций |
| **setState в рендере** | Функция-компонент, без useEffect/useCallback | setState без обработчика события |
| **Heavy computation in render** | Рендер-функция, map/reduce без useMemo | Тяжёлые вычисления без мемоизации |
| **Unbounded list without virtualization** | Рендер списка > 20 элементов | `<div>.map(...)` без windowing |
| **Synchronous XHR/fetch in render** | Компонент, useEffect | Запросы не в useEffect |
| **Missing React.memo / useMemo** | Дорогие подкомпоненты | Re-render без условий |
| **Large bundle / missing code-split** | chunk-размеры > 500 КБ | `import()` без ленивой загрузки |
| **Missing Suspense / Loading state** | Асинхронные данные | Нет fallback при загрузке |

#### 10.4. Конкретная проверка

```
[ПРОЧИТАТЬ ФАЙЛ С ПОДОЗРЕНИЕМ]
# Показать контекст найденного паттерна (±15 строк)
```

#### 10.5. Проверка Redux-стейта

```
# Проверить, нет ли dispatch в useMemo / useEffect-зависимостях
glob: **/model/slices/**/*.ts
grep: dispatch|useEffect|useMemo
```

Что искать:
- `dispatch` внутри `useMemo` → перенести в `useEffect`
- Зависимости `useEffect` содержащие новые объекты/функции → обернуть в `useCallback`/`useMemo`
- Selector-функции, возвращающие новые референсы каждый раз → мемоизировать

#### 10.6. Проверка API-запросов

```
grep: execution-time
glob: **/api/**/*.ts
```

Что проверять:
- `execution-time: 99999999` → заглушка, найти реальное значение
- Отсутствие `abortController` → утечки при unmount
- Retry-логика с бесконечным циклом
- Отсутствие pagination / infinite scroll оптимизаций

#### 10.7. Проверка зависимостей useEffect

```
# Для каждого useEffect проверить зависимости
grep: useEffect.*\[.*\]
```

Частые ошибки:
- `[]` (пустые) когда нужны зависимости → стейт устаревает
- `{}` без ключей → infinite loop при мутабельных объектах
- Пропущенные зависимости из функции → stale closure

#### 10.8. Результат глубокого анализа

Каждая найденная проблема должна включать:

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

#### 10.9. Обновлённый отчёт

После глубокого анализа — дополнить раздел «💡 Рекомендации» конкретными примерами кода и ссылками на файлы.

### 11. Критерии оценки

| Метрика | 🟢 OK | 🟡 WARN | 🔴 FAIL |
|---------|-------|---------|---------|
| LCP     | < 2500 мс | 2500–4000 мс | ≥ 4000 мс |
| CLS     | < 0.1 | 0.1–0.25 | ≥ 0.25 |
| TTFB    | < 200 мс | 200–600 мс | ≥ 600 мс |

### 11. Типичные проблемы (чеклист)

Проверить и отметить присутствующие:

- [ ] **Render Delay > 80% LCP** — JS блокирует рендер (тяжёлые вычисления, много DOM-нод)
- [ ] **execution-time: 99999999** — заглушка бэкенда, проверить реальную задержку
- [ ] **Pending запросы** — infinite scroll или lazy-load застрять
- [ ] **Console error > 0** — JS-ошибки
- [ ] **4xx/5xx в сети** — проблемы API
- [ ] **CLS > 0.1** — сдвиги layout
- [ ] **Render-blocking > 3 ресурсов** — можно оптимизировать загрузку
- [ ] **3rd-party > 50ms main thread** — Yandex Metrica, аналитика

### 12. Безопасность

- Не сохранять_sensitive данные (токены, cookie, PII)
- Маскировать номера карт: `**** **** **** 1234`
- Не логировать full response body, только метрики

### 13. Обновлённый отчёт

Дополнить отчёт из шага 9 разделом «Глубокий анализ кода»:

```
🔬 Глубокий анализ кода:

[ПОДПРОБЛЕМА 1]
Файл:            src/shared/hooks/use-grouped-operations.ts
Строка:          38
Антипаттерн:     Dispatch внутри useMemo
Код:             <код с контекстом ±15 строк>
Влияние:         Dispatch внутри useMemo вызывает ререндер во время рендера → React warning + перформанс падение
Рекомендация:    Перенести dispatch в useEffect, useMemo оставить только для groupOperationsByDate

[ПОДПРОБЛЕМА 2]
...
```

## Валидация

- [ ] Порт очищен
- [ ] Сервер запущен
- [ ] Страница загружена до стабильного состояния
- [ ] Performance trace выполнен с reload
- [ ] Все insights (LCPBreakdown, ThirdParties, CLSCulprits, RenderBlocking) проанализированы
- [ ] Lighthouse audit выполнен
- [ ] Ключевые API-запросы проверены
- [ ] Отчёт сформирован
- [ ] Проблемы найдены? → Выполнить глубокий анализ (шаг 10)
- [ ] Глубокий анализ завершён? → Дополнить отчёт (шаг 13)
- [ ] Отчёт сохранён в файл `<проект>/reports/performance/[path]-performance-[YYYY-MM-DD_HH-mm-ss].md`

  > Формат имени файла: `{project}-performance-{YYYY-MM-DD}_{HH-mm-ss}.md`
  > Пример: `region.operations-performance-2026-08-11_14-32-07.md`
  > Используется `date +%Y-%m-%d_%H-%M-%S` — обязательны и дата, и время.
