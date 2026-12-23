# JS-сторона: пакет `@sbol/platform-webview`

Пакет — единственная точка, через которую страница WEB СБОЛ говорит с нативным контейнером.
Исходники (монорепо платформы): `~/WORK/platform/packages/tools/platform-webview/`.
Копии в `node_modules/@sbol/platform-webview/` — собранные зеркала опубликованных версий: читать можно,
править бессмысленно (слетают при `npm ci`). Правки — только в монорепо.

Подробная пользовательская документация уже есть в самом пакете:
`~/WORK/platform/packages/tools/platform-webview/README.md` (129 строк: установка, детект,
`onPageContentReady`, back-press, адресная книга, `TitleControl`, blob-мост с таблицей кодов ошибок,
аналитика). Сначала читать её; здесь — карта API и то, чего в README нет. CHANGELOG и `docs/` у пакета
отсутствуют.

## Как подключить

Пакет **не** добавляется при создании нового проекта: условный модуль, приклад объявляет его сам
(`~/WORK/platform/packages/web/platform-web/README.md:27-28`), установка вручную —
`npm i @sbol/platform-webview` (README пакета, строки 5-9).

Отдельного шаблона-модуля `webview` в генераторе проектов **нет**: в
`~/WORK/platform/packages/kernel/codegen/templates/project/**` упоминаний webview нет,
механизм опциональных модулей знает только `workflow` и `storybook`
(`~/WORK/platform/packages/kernel/codegen/src/services/templates/template.ts:154-156`),
а CLI-команда `init-webview` — заглушка, всегда бросающая `Missing template files for webview`
(`~/WORK/platform/packages/modules/module-webview/dist/index.js:20-23`).

Часто пакет уже доступен транзитивно: `@sbol/lib.app` реэкспортит весь API пакета в
`@sbol/lib.app/core` (`node_modules/@sbol/lib.app/core/index.js:27`) и сам вызывает `installBlobBridge()`
при монтировании юзер-приложения (`core/application/user-app/index.js:95-96`). Перед установкой пакета в
приклад проверить, что он уже не приходит через `@sbol/lib.app`, и сверить версию: в монорепо пакет 1.0.9,
у `@sbol/lib.app` 6.8.3 зафиксирован 1.0.6 (`node_modules/@sbol/lib.app/package.json:55`).

## Публичный API

Индекс: `~/WORK/platform/packages/tools/platform-webview/src/index.ts`
(`configuration`, `utils`, `types/analytics`, `hooks`, `bridge`). Фактический runtime-набор подтверждён по
`dist/index.js`:

| Экспорт | Категория | Зачем |
| --- | --- | --- |
| `getIsWebView()` | детект | `true`, если страница внутри нативного вебвью |
| `installBlobBridge()` / `uninstallBlobBridge()` / `getFileFromBlob()` / `BlobCache` | скачивание | мост `blob:`-файлов |
| `onPageContentReady()`, `useLoaderPhases()` | лоадер | сигнал готовности контента, скрытие нативного лоадера |
| `registerOnBackPress()`, `setNativeBackEnabled()`, `useOnBackPress()` | навигация | перехват аппаратной/навбара кнопки «Назад» |
| `addressBookInit()`, `decodeAddressBookResult()`, `useAddressBook()` | адресная книга | контакты устройства |
| `TitleControl` | навбар | заголовок страницы в нативном навбаре |
| `getAndroidClickStreamData()`, `getIosClickStreamData()`, `parseClickStreamData()` | аналитика | параметры Clickstream |

## Детект окружения

`getIsWebView()` — `src/configuration/get-is-web-view.ts:1`: `window.__UNSAFE__isWebView?.() ?? false`.
Метод инжектится нативной оболочкой, пакет его только вызывает. Косвенный признак — наличие
`window.AndroidWebViewSbol` (Android) или `window.webkit.messageHandlers.*` (iOS).

Чего в пакете **нет**: детекта по `userAgent`, query-параметрам, заголовкам или cookie (grep по
`userAgent|searchParams|location|cookie|header` в `src/` даёт только `document.title` в `title-control.ts`);
понятия о режимах `sbol/ecosystem/standard` — это уровень нативного контейнера, не страницы.

⚠️ Расхождение кода и доков: `getAndroidWebViewSbol()` (`src/configuration/get-android-web-view.ts:1`,
возвращает `window.AndroidWebViewSbol || false`) описан в README как публичный API, но не реэкспортируется
из `src/configuration/index.ts:1` и отсутствует в `dist/index.js`. Из монорепо его импортировать нельзя.

## Контракт JS → native (что реально уходит в натив)

Типы глобалов — `src/types/global.d.ts`.

| Вызов со страницы | Платформа | Файл |
| --- | --- | --- |
| `window.webkit.messageHandlers.setTitle.postMessage(title)` | iOS | `src/utils/title-control.ts:18` |
| `AndroidWebViewSbol.setTitle(t)` | Android | `src/utils/title-control.ts` |
| `window.webkit.messageHandlers.onPageContentReady.postMessage({})` | iOS | `src/bridge/on-page-content-ready.ts:33` |
| `AndroidWebViewSbol.onPageContentReady()` | Android | там же |
| `window.AndroidBridge.postMessage('onPageContentReady')` | dev-оболочка Android | там же, строки 38-40 |
| `window.webkit.messageHandlers.addressBook.postMessage({limit, offset})` | iOS | `src/bridge/address-book/address-book.ts:27` |
| `AndroidWebViewSbol.getAddressBook(l, o)` | Android | там же |
| `window.webkit.messageHandlers.getClickStreamParams.postMessage({})` → `Promise<string>` | iOS | `src/utils/ios-data.ts:10` |
| `AndroidWebViewSbol.getClickStreamParams()` | Android | `src/types/global.d.ts:25-31` |
| `AndroidWebViewSbol.setNativeBackEnabled(b)` | только Android | `src/bridge/back-press.ts` |

`TitleControl` вне вебвью работает как обычный `document.title`, поэтому код с ним одинаково ведёт себя в
браузере и в контейнере.

## Контракт native → JS (что страница обязана предоставить)

| Глобал | Кто регистрирует | Контракт |
| --- | --- | --- |
| `window.webView.onBackPress()` | `registerOnBackPress()` (`src/bridge/back-press.ts:15`) | обязан вернуть **строку** `'true'`/`'false'` — обработан ли переход назад страницей; один активный обработчик (повторная регистрация перезаписывает) |
| `window.onPageContentReady` | привязывается при импорте `src/bridge/on-page-content-ready.ts:44` | вызов при монтировании SPA, не в `DOMContentLoaded` (правила — README пакета) |
| `window.getFileFromBlob(id, mimeTypes, extensions)` | `installBlobBridge()` (`src/bridge/blob/blob.ts:179`) | возврат `sbolfile:<base64>` или `sbolfileerror:<code>` |
| `window.getAddressBook(limit, offset)` | `addressBookInit()` (`src/bridge/address-book/address-book.ts:40`) | base64-JSON контактов, декодирует `decodeAddressBookResult()` |
| `window.__UNSAFE__isWebView()` | **натив**, пакет только читает | признак вебвью |

## Blob-мост: что именно он подменяет

`src/bridge/blob/blob.ts`:

- `URL.createObjectURL` подменяется: содержимое `Blob` читается в base64 и кладётся в кэш `BlobCache`
  (LRU, лимит 100 МБ) — это нужно, чтобы натив мог забрать файл по id из URL;
- `URL.revokeObjectURL` становится no-op (`blob.ts:111`) — отзывом управляет сам мост
  (`REVOKE_DELAY = 3s`), поэтому «утечки» оттого, что `revoke` не сработал, в коде страницы искать не нужно;
- переиспользование URL по контенту (`type:size`) в окне 5 с, максимум 5 живых URL (`MAX_LIVE_URLS`),
  старшеюшийся освобождается;
- клик по `<a href="blob:...">` перехватывается на capture-фазе и перекликается через скрытый якорь с
  атрибутом-маркером `data-sbol-blob-bridge` (`blob.ts:13,119-150`) — защита от рекурсии и от двойного
  скачивания одного и того же файла;
- `uninstallBlobBridge()` восстанавливает оригиналы методов и чистит реестры.

Коды ошибок `getFileFromBlob` (`src/bridge/blob/errors.ts`): `file_not_found`, `forbidden_mime`,
`forbidden_ext`, `invalid_id`. Важная деталь контракта: аргументы `mimeTypes` и `extensions` — это
**запреты** (чёрные списки), а не разрешение; сравнение регистронезависимое.

## Поведение, закрепленное тестами

Тесты — `~/WORK/platform/packages/tools/platform-webview/src/__tests__/`; это источник
ожиданий, когда нужно понять «так и задумано»:

| Тест | Что закрепляет |
| --- | --- |
| `blob.vitest.ts` | идемпотентность патчей `URL.*`, заполнение кэша, отзыв по таймеру, no-op `revoke`, лимит живых URL, переиспользование по контенту, `getFileFromBlob` со всеми кодами, однократный переклик без рекурсии, дедедуп повторного скачивания |
| `address-book.vitest.ts` | регистрация `window.getAddressBook` для iOS/Android/без моста, приоритет iOS над Android, корректность аргументов Android |
| `decode-address-book-result.vitest.ts` | ошибки `invalid_base64` / `invalid_json` / non-array / null-элементы |
| `back-press.vitest.ts` | нормализация возврата к строке, единственный обработчик, отписка → `'false'`, `setNativeBackEnabled` без объекта |
| `on-page-content-ready.vitest.ts` | порядок предпочтений webkit → Android → dev-`AndroidBridge`, no-op без мостов |
| `use-address-book.vitest.ts` | 18 сценариев состояния, `PAGE_SIZE = 100`, защита от повторного вызова при открытой книге |
| `use-loader-phases.vitest.ts`, `use-on-back-press.vitest.ts` | однократный вызов через ref-guard, автоотписка при unmount |
| `utils-blob.vitest.ts`, `utils.vitest.ts` | утилиты blob-форматирования; `parseClickStreamData` для JSON и base64-JSON |

## Где реализована каждая фича

| Фича | Реализация в пакете | Кто подключает в приложении |
| --- | --- | --- |
| Признак вебвью | `src/configuration/get-is-web-view.ts` читает `window.__UNSAFE__isWebView()` | инжектит натив; библиотеки (`@sbol/lib.app`) берут тот же маркер из `@sbol/webpage.provider.bootstrap` |
| Скачивание `blob:` | `src/bridge/blob/blob.ts` (+ `utils.ts`, `errors.ts`): патч `URL.createObjectURL/revokeObjectURL`, кэш base64, перехват кликов, `window.getFileFromBlob` | `@sbol/lib.app` вызывает `installBlobBridge()`/`uninstallBlobBridge` в `UserApp` (`node_modules/@sbol/lib.app/core/application/user-app/index.js:95-96`) **только** если вебвью |
| Готовность контента / скрытие лоадера | `src/bridge/on-page-content-ready.ts`, хук `useLoaderPhases` | приклад вызывает сам (SPA — после данных) |
| Кнопка «Назад» | `src/bridge/back-press.ts`, хук `useOnBackPress` | `@sbol/lib.app` `AppBar` регистрирует обработчик на `onLinkClick` (`core/app-bar/index.js:32`) |
| Заголовок в нативном навбаре | `src/utils/title-control.ts` (вебвью-ветка и браузерная) | у `@sbol/lib.app` свой `TitleControl` (`core/utils/titleControl.js`), а дефолты `controlDocumentTitle`/`controlNativeAppBar`/`hideHeaderContent` в `AppBar` равны результату `__UNSAFE__isWebView()` |
| Адресная книга | `src/bridge/address-book/*`, хук `useAddressBook` | приклад по запросу пользователя |
| Clickstream | `src/utils/analytics.ts`, `ios-data.ts`, `android-data.ts` | приклад прокидывает в свои события |
| Правка вьюпорта iOS после возврата из QuickLook | нет в пакете — `useIosViewportFix(isWebView)` живёт в `@sbol/lib.app` | то же место, что и blob-мост |

Порядок чтения для вопроса «а как это должно работать»: `README.md` пакета → файл фичи из таблицы → её тест в
`src/__tests__/`. Все три обычно дают ответ без догадок. Правки — в монорепо платформы, не в `node_modules`
(там собранные зеркала, слетают при `npm ci`).

## Куда смотреть дальше

- Нативная сторона тех же имён хендлеров, рубильники и политика навигации —
  [native-ios-container.md](native-ios-container.md).
- Ручная проверка мостов без боевого приложения — [local-testing.md](local-testing.md).
- Отладка страницы внутри контейнера — [diagnostics.md](diagnostics.md).
