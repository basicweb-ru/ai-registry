# Платформенное ядро (Platform Core)

**Назначение:** Контроль за соблюдением критических правил закрытого контура и платформенных стандартов PL СБОЛ веб. Локализация, дизайн-система, безопасность сетевого слоя и шины данных.  
**Загружается:** Всегда, независимо от измененных файлов в пулл-реквесте.

---

## 1. Платформенный сетевой слой (`getNetwork` вместо API-клиентов)

Прямые HTTP-запросы в обход платформы ломают сквозную авторизацию, безопасность контура, логирование сетевых ошибок и дедупликацию запросов.

*   🔴 **Запрещено (Must Fix):** Обнаруживать в коде прямые вызовы `fetch(`, `axios(`, `axios.*(`, а также нативный `XMLHttpRequest`.
*   🟢 **Рекомендовано:** Выполнять все сетевые операции строго через `getNetwork(schema)` из `@sbol/lib.app` (возвращает axios-инстанс со схемными интерцепторами: `UFS`, `PLSBOL`, `CBRO`, `DDP`, `SBERCMS`, `INVESTOR`, `UNKNOWN`). Повторяемые запросы — через `getNetwork.cache(net, config, { maxAge, updateCache })`, отмена — через `getNetwork.abort`. Для хранения данных сессии задействовать `getNetwork.cache()`, своевременно обновляя кэш при мутациях.

```ts
// 🔴 Как НЕ надо (Must Fix)
const data = await fetch('/api/users').then(r => r.json());

// 🟢 Как НАДО
import { getNetwork } from '@sbol/lib.app';
const net = getNetwork("UFS");
const response = await net({ url, method, data, params, withAntifraud });
```

---

## 2. Изоляция загрузчика (Запрет `@sbol/webpage.provider.bootstrap`)

Прямые импорты из бутстрап-провайдера нарушают архитектурные границы и создают жесткую связность (tight coupling) с ядром загрузчика, что приводит к критическим сбоям при обновлении платформы.

*   🔴 **Запрещено (Must Fix):** Импортировать любые сущности, утилиты или типы напрямую из пакета `@sbol/webpage.provider.bootstrap`.
*   🟢 **Рекомендовано:** Использовать только разрешенные публичные пакеты экосистемы (например, `@sbol/lib.app`, `@sbol/nova`).

```ts
// 🔴 Как НЕ надо (Must Fix)
import { Something } from '@sbol/webpage.provider.bootstrap';

// 🟢 Как НАДО
import { Something } from '@sbol/lib.app'; 
```

---

## 3. Компоненты дизайн-системы и кастомные иконки

Использование нативных HTML-тегов и кастомных SVG ломает консистентность интерфейса СБОЛ, рушит общую доступность (A11Y) и препятствует централизованному обновлению UI.

*   🔴 **Запрещено (Must Fix):** Использовать хардкодный URL для загрузки иконок.
*   🟡 **Предупреждение (Warning):** Использовать базовые интерактивные теги (`<button>`, `<input>`, `<a>`) для элементов интерфейса.
*   🟡 **Предупреждение (Warning):** Вставлять инлайн-код `<svg>` или кастомную графику без согласования. Графика должна управляться удаленно.
*   🟢 **Рекомендовано:** Использовать строго стандартизированные компоненты дизайн-системы. Иконки выводить через встроенный компонент, завязанный на CMS платформы.
*   🟡 **Предупреждение (Warning):** Импорт компонентов из корня `@sbol/nova` вместо `@sbol/nova/stable`. Почти все компоненты нужно брать из `@sbol/nova/stable`; если компонента там нет и он импортирован из корня или другого подпути — отметь как вопрос к автору, а не как ошибку.

```tsx
// 🔴 Как НЕ надо (Must Fix / Warning)
import { IconLoader } from '@sbol/nova/stable';
<button onClick={handleClick}>Отправить</button>
<svg viewBox="0 0 24 24"><path d="..."/></svg>
<IconLoader
  iconUrl={"https://cms-res/platform/common/ds_ic_24_star.svg"}
/>

// 🟢 Как НАДО
import { Button, IconLoader } from '@sbol/nova/stable';

<Button onClick={handleClick}>Отправить</Button>
<IconLoader
  iconUrl={getCmsIcon("ds_ic_24_star")}
/>
```
---

## 4. Использование inline-стилей вместо css

Необходимо избегать использования inline-стилей. Стилизация компонентов по возможности должна происходить в CSS-файлах.

*   🟡 **Предупреждение (Warning):** Стили прописаны через свойство style в компоненте.
*   🟢 **Рекомендовано:** Применять исключительно CSS-классы.

```tsx
// 🟡 Как НЕ надо
<div style={{ color: '#FF6600' }}>Текст</div>

// 🟢 Как НАДО
import styles from './services.module.css'
<div className={styles.container}><Component /></div>
```

---

## 5. Соблюдение семантики

Необходимо избегать использования tabindex со значением больше 0. Также следует избегать использования тегов не по назначению.

*   🔴  **Запрещено (Must Fix):**  Использовать атрибут tabindex со значением больше 0.
*   🟡 **Предупреждение (Warning):** Использовать tabindex и onClick, onPush у не интерактивных элементов.
*   🟢 **Рекомендовано:** Использовать компоненты @sbol/nova.

```tsx
// 🔴 Как НЕ надо (Must Fix)
<div tabindex="5">Текст</div>

// 🟡 Как НЕ надо
<div tabindex="0" role="button">Текст</div>

// 🟢 Как НАДО
import { Button, IconLoader } from '@sbol/nova/stable';

<Button onClick={handleClick}>Отправить</Button>
```

---

## 6. Токенизация стилей (`Theme tokens` вместо хардкода)

Хардкод цветовых значений и параметров в CSS или инлайн-стилях делает невозможным динамическое переключение тем оформления (например, тёмной темы) на платформе.

*  🔴 **Запрещено (Must Fix):** Прописывать цвета в HEX (`#...`), RGB или строковыми литералами (`red`, `white`) в свойствах `color`, `background`, `border` внутри файлов `*.css`/`*.scss` или в пропсах `style={{...}}`.
*  🟢 **Рекомендовано:** Применять исключительно CSS-переменные или объект платформенного дизайн-провайдера (`theme.colors.*`) — в CSS-файлах (см. п. 4 про inline-стили).

```tsx
// 🔴 Как НЕ надо (Must Fix)
<div style={{ color: '#FF6600' }}>{t('text')}</div>

// 🟢 Как НАДО
// styles.module.css
.accent { color: var(--color-accent-primary); }

// Component.tsx
<div className={styles.accent}>{t('text')}</div>
```

---

## 7. Платформенные адаптивные вызовы (`Media` выражения)

Кастомные брейкпоинты и ручной расчет ширины экрана в модулях приводят к рассинхронизации адаптивной верстки приложения с сеткой самой платформы.

*   🔴 **Запрещено (Must Fix):** Использовать нативный метод `window.matchMedia` в JS/TS коде.
*   🟡 **Предупреждение (Warning):** Писать кастомные `@media` запросы с жестко зашитыми пикселями в стилях.
*   🟢 **Рекомендовано:** Использовать стандартизированный хук `getMediaQueries` из `@sbol/lib.app` или медиа-токены из дизайн-системы.

```ts
// 🔴 Как НЕ надо (Must Fix)
const isMobile = window.matchMedia('(max-width: 768px)').matches;

// 🟢 Как НАДО
import { getMediaQueries } from '@sbol/lib.app';
const { isMobile } = getMediaQueries();
```

---

## 8. Строгая локализация (Запрет хардкода текста)

Зашитый в верстку текст на русском языке делает невозможным интернационализацию платформы и ломает автоматизированную аналитику интерфейсов.

*   🔴 **Запрещено (Must Fix):** Использовать кириллицу напрямую в JSX-разметке, текстовых нодах, а также в атрибутах доступности (`aria-label`, `aria-description`).
*   🟢 **Рекомендовано:** Выводить абсолютно весь пользовательский текст через функцию интернационализации `t('key')` / `i18next.t()`. Все локали (`ru`, `en` и др.) должны быть встроены в конфигурацию сборки.

```tsx
// 🔴 Как НЕ надо (Must Fix)
<button aria-label="Закрыть">Закрыть</button>

// 🟢 Как НАДО
<button aria-label={t('close')}>{t('close')}</button>
```

---

## 9. Запрет кастомных шрифтов 
*   🔴 **Запрещено (Must Fix):** Использовать любые шрифты кроме тех что используются в типографике nova.
*   🟢 **Рекомендовано:** Для всех текстовых полей использовать компоненты типографики Nova. 


```ts
// 🔴 Как НЕ надо (Must Fix)
import { Body1 } from '@sbol/nova/stable'
import i18next from 'i18next' 
export const Example = () => (
	<p style={{fontFamily: "Arial, Helvetica, sans-serif"}}>
			{i18next.t("inline")}
	</p>

// 🟢 Как НАДО
import { Body1 } from '@sbol/nova/stable'
import i18next from 'i18next' 
export const Example = () => (
	<Body1>
			{i18next.t("inline")}
	</Body1>
)
```

---

## 10. Отказоустойчивость, Фича-флаги и 404

Прикладные модули не должны приводить к падению (White Screen of Death) всей страницы при возникновении внутренних ошибок JS, а также обязаны поддерживать удаленное управление.

*   🔴 **Запрещено (Must Fix):** Экспортировать главные компоненты фич без предохранителей, хардкодить заглушки для несуществующих роутов (`path="*" element={<div>Не найдено</div>}`).
*   🟢 **Рекомендовано:** Оборачивать компоненты в платформенный `ErrorBoundary`. Новые фичи изолировать фича-флагами для отключения через лончер без перевыпуска бандла. Для обработки ошибок маршрутизации 404 строго использовать компонент `NotFound` из `@sbol/lib.app`.

```tsx
// 🔴 Как НЕ надо (Must Fix)
export const MyFeature = () => (
  <Routes>
    <Route path="*" element={<div>Страница не найдена</div>} />
  </Routes>
);

// 🟢 Как НАДО
import { ErrorBoundary, NotFound } from '@sbol/lib.app';

export const MyFeature = () => (
  <ErrorBoundary fallback={<ErrorFallback />}>
    <Routes>
      <Route path="*" element={<NotFound />} />
    </Routes>
  </ErrorBoundary>
);
```

---

## 11. Параметры запросов к бэку (url, flowName и т.д)
Прикладные не должны хранить захардкоженные url и параметры endpoint бекенда.

*   🟡 **Предупреждение (Warning):** Хранить захардкоженные параметры для запросов к бекенду, например flowName или url. Параметры могут измениться на бэке, и перевыпуск бекенда потянет за собой перевыпуск фронтенда.  
*   🟢 **Рекомендовано:** Для запросов к бекенду такие параметры как url или flowName лучше всего хранить в опциях фичи и получать их через методы @sbol/lib.app

```ts
// 🟡 Как НЕ надо
import { getNetwork } from '@sbol/lib.app';
const net = getNetwork("UFS");
const url = "/payments";
const response = await net({ url, method: "GET" });

// 🟢 Как НАДО
import { getNetwork, getFeatureOption } from '@sbol/lib.app';
const net = getNetwork("UFS");
const url = getFeatureOption("Payments", "apiUrl");
const response = await net({ url, method: "GET" });
```

## 12. Платформенная навигация и ссылки

Прямое использование тегов `<a>` или нативного `window.location` вызывает полную перезагрузку страницы, затирая стейт приложения и уничтожая SPA-опыт (Single Page Application).

*   🔴 **Запрещено (Must Fix):** Использовать атрибуты `href` со статическими путями контура СБОЛ (`/sbtsbol/private/...`), а также вызывать `window.location.href = ...`.
*   🟢 **Рекомендовано:** Для внутренних переходов использовать связку `Link` из `@sbol/nova`, либо `Link` из `@sbol/lib.app`. Внешние ссылки обязаны содержать атрибуты безопасности (`rel="noopener noreferrer"`). Для программного роутинга использовать `getHistory()` из `@sbol/lib.app`.

```tsx
// 🔴 Как НЕ надо (Must Fix)
<a href="/sbtsbol/private/foo/bar">Перейти</a>
window.location.href = '/new-page';

// 🟢 Как НАДО
import { Link } from '@sbol/nova/stable'
import { createHref, defaultNavigate } from '@sbol/lib.app'

const loansHref = createHref('loans.consumer', '?amount=100500')

{loansHref && (
  <Link 
    href={loansHref}
    navigate={defaultNavigate}
  >
    {t('loans.consumer.link')}
  </Link>
)}

// 🟢 Как НАДО

const handleClick = useCallback(() => {
    if (onClick) {
        onClick()
    }
    getHistory().push(href)
}, [href])

<Component onClick={handleClick} />

```

---

## 13. Ограничения ФП Launcher

*   🔴 **Запрещено (Must Fix):** Использовать чужие модули ФП Launcher без официального архитектурного согласования. Запрещено использовать навигационный слой для хардкода и хранения API-адресов и путей к статическим изображениям.
*   🟢 **Рекомендовано:** Все ссылки на смежные модули должны автоматически скрываться на интерфейсном уровне, если данные модули деактивированы в конфигурации ФП Launcher.

---

## 14. Гигиена событийной шины (`Message bus`)

Утечки памяти из-за забытых подписок на шину данных `Message bus` приводят к деградации производительности приложения в рамках сессии пользователя.

*   🔴 **Запрещено (Must Fix):** Подписываться на события брокера без возвращения функции отписки (cleanup) в жизненном цикле компонента.
*   🟡 **Предупреждение (Warning):** Гонять через Message Bus «тяжелые» данные запросов, которые должны кэшироваться на уровне `getNetwork.cache()`.

```ts
// 🔴 Как НЕ надо (Must Fix)
useEffect(() => { getBroker().subscribe('event', handler); }, []);

// 🟢 Как НАДО
useEffect(() => {
  const sub = getBroker().subscribe('event', handler);
  return () => sub.unsubscribe(); // Гарантированная очистка при unmount
}, []);
```

## 15. Сборка проекта

Сборка прикладных проектов осуществляется только с использованием инструментов из пакетов `@sbol/webpack-config`, `@sbol/rspack-config`, или `@sbol/platform-build`.

*   🔴 **Запрещено (Must Fix):** Сборка проекта происходит сторонними пакетами: esbuild, vite и так далее.
*   🔴 **Запрещено (Must Fix):** Модификация вышеуказанных конфигураций, например, через webpack-merge  по умолчанию запрещена.

## 16. Конфигурация Jenkins

*   🔴 **Запрещено (Must Fix):** В файле Jenkinsfile присутствует опция SKIP_STAGES = [] со строковыми значениями, например SKIP_STAGES = ['Functional tests (UI)',
        'FUNCTIONAL_TESTS_A11Y','UNIT_TESTS',].

## 17. Специфические зависимости

*   🟡 **Предупреждение (Warning):** Использование @emotion/* в новых проектах.
*   🟡 **Предупреждение (Warning):** Использование специфических библиотек.
### Lodash

Пакет `lodash` — CommonJS, сам по себе не шейкается. Поведение зависит от сборщика проекта — определи его по `package.json` (dependencies/devDependencies):

*   **`@sbol/platform-build`** (rspack): SWC `transformImport` переписывает `import { map } from 'lodash'` в `import map from 'lodash/map'`, именованные импорты шейкаются (в любой версии пакета).
*   **`@sbol/webpack-config`**: подключён `babel-plugin-lodash` — именованные импорты и вызовы `_.method()` через default-импорт переписываются в `lodash/<method>`. Не покрывает: цепочки `_(...)` / `_.chain()`, передачу `_` как значения (`fn(_)`, `const x = _`), `require('lodash')`.
*   **`@sbol/rspack-config`**: трансформации нет, любой импорт из корня `lodash` тянет весь пакет (~70 КБ).

*   🔴 **Запрещено (Must Fix), любой сборщик:** `require('lodash')`, цепочки `_(...)` / `_.chain()`, передача объекта `_` как значения.
*   🔴 **Запрещено (Must Fix), `@sbol/platform-build` и `@sbol/rspack-config`:** Импорт всего объекта: `import _ from 'lodash'`, `import * as _ from 'lodash'`.
*   🔴 **Запрещено (Must Fix), `@sbol/rspack-config`:** Именованный импорт из корня `import { debounce } from 'lodash'`. Использовать путь `import debounce from 'lodash/debounce'`.
*   Must Fix применяется к строкам, добавленным в диффе; уже существующие импорты в нетронутом коде — 🟡 Warning.
*   🟡 **Предупреждение (Warning):** Использование lodash там, где есть простая нативная замена: `get` → `?.`/`??`, `cloneDeep` → `structuredClone`, `uniq` → `[...new Set(arr)]`, `isNil` → `== null`, `flatten` → `arr.flat()`, `keys/values/entries` → `Object.*`.
*   🟡 **Предупреждение (Warning):** Точечные пакеты `lodash.*` (например, `lodash.debounce`) и параллельное использование `lodash` и `lodash-es` — дублирование кода в бандле.
*   🟢 **Допустимо:** Для функций без простой нативной замены (`debounce`, `throttle`, `isEqual`, `merge`) — пути `lodash/<method>` (любой сборщик) или именованные импорты из `lodash` (`@sbol/platform-build`, `@sbol/webpack-config`).

```ts
// 🔴 Как НЕ надо (Must Fix, любой сборщик) — не шейкается, в бандл попадает весь lodash
const result = _.chain(items).filter(isActive).map('id').value();

// 🔴 Must Fix на @sbol/platform-build / @sbol/rspack-config
import _ from 'lodash';
const name = _.get(user, 'profile.name', '');

// 🟡 Warning — есть нативная замена
import { get } from 'lodash';
const name = get(user, 'profile.name', '');

// 🔴 Must Fix на @sbol/rspack-config — тянет весь lodash
import { debounce } from 'lodash';

// 🟢 Как НАДО (работает с любым сборщиком)
import debounce from 'lodash/debounce';
const name = user?.profile?.name ?? '';
const onSearch = debounce(search, 300);
```

## 18. Ограничение синтаксиса ECMAScript (не выше ES2022)

Целевой уровень языка платформы — ES2022. Синтаксис и встроенные API более новых редакций могут не поддерживаться сборкой и целевыми окружениями.

*   🔴 **Запрещено (Must Fix):** Использовать синтаксис и API стандартов ES2023+, в том числе:
    *   ES2023: `Array.prototype.toSorted/toReversed/toSpliced/with`, `findLast/findLastIndex`, hashbang (`#!`) в исходниках.
    *   ES2024: `Object.groupBy`, `Map.groupBy`, `Promise.withResolvers`, флаг регулярных выражений `v`, `Array.fromAsync`, `ArrayBuffer.prototype.resize/transfer`, `String.prototype.isWellFormed/toWellFormed`.
    *   ES2025+: методы `Set.prototype.union/intersection/difference/...`, Iterator helpers (`Iterator.from`, `.map/.filter/.take` у итераторов), `Promise.try`, `RegExp.escape`, импорт атрибутов (`import data from './a.json' with { type: 'json' }`), декораторы TC39, `using` / `await using`.
*   🔴 **Запрещено (Must Fix):** Повышать `target` / `lib` в `tsconfig.json` выше `ES2022` (`ES2023`, `ES2024`, `ESNext` и т.д.), а также `ecmaVersion` в конфигурации ESLint/Babel выше 2022.
*   🟢 **Рекомендовано:** Использовать эквиваленты ES2022: `[...arr].sort()` вместо `toSorted()`, `reduce` вместо `Object.groupBy`, `new Promise` вместо `Promise.withResolvers`.

```ts
// 🔴 Как НЕ надо (Must Fix)
const sorted = items.toSorted((a, b) => a.id - b.id);
const byType = Object.groupBy(items, (i) => i.type);

// 🟢 Как НАДО
const sorted = [...items].sort((a, b) => a.id - b.id);
const byType = items.reduce<Record<string, Item[]>>((acc, i) => {
  (acc[i.type] ??= []).push(i);
  return acc;
}, {});
```