---
name: platform-webview-info
description: Справочник по работе страниц WEB СБОЛ внутри нативного WebView-контейнера СБОЛа — контракты JS↔native и пакет @sbol/platform-webview, какие JS-мосты реально зарегистрированы и почему молчат, скачивание blob:-ссылок и файлов, авто-перезагрузка и ретраи страницы, белый список хостов и уход в Safari, детект окружения страницы и ключ isWebView, онбординг в вебвью (Android Studio/Xcode из каталога ПО, установка WebViewer, корневые сертификаты для эмулятора, репозитории боевых приложений), ручная проверка в оболочке WebViewer, отладка страницы внутри контейнера (Safari Inspector и CDP на эмуляторе/симуляторе, экраны оболочки, DOM-оверлей и логи), настройка WebView на стенде ИФТ (каналы WEB_VIEW-iPhone и WEB_VIEW-Android в Launcher, вход/выход элементами навигации в АРМ PL, прогон модуля по диплинку), тестовые среды ИФТ и ПСИ (шаблоны доступов в Друге, мобильный VPN и сертификаты, выбор стенда в шейк-меню МП СБОЛ, прокси и Charles Proxy SE). Использовать при запросах «что нужно поставить для разработки под вебвью», «где скачать WebViewer», «нужны сертификаты для эмулятора», «страница не скачивает PDF в вебвью», «мост не вызывается», «страница сама перезагружается», «какие мосты доступны», «как запустить web-модуль в режиме webview», «как проверить страницу внутри СБОЛа локально», «как настроить вебвью на ИФТ», «где канал WEB_VIEW», «как открыть модуль в СБОЛе по диплинку», «как запустить на ИФТ», «как проверить на ПСИ», «как переключить стенд в СБОЛе», «нужен VPN для тестового стенда». Информационный скилл: код не меняет.
---

# Страницы WEB СБОЛ внутри WebView

Скилл-справочник: где правда по поведению вебвью и как быстро до неё добраться. Ответ строится по
исходникам, а не по догадкам — каждый пункт ниже имеет источник.

MUST
1. Сначала определить, о каком слое вопрос: страница (`@sbol/platform-webview`), движок контейнера
   (iOS `sbolwebview-ios`), локальная песочница (`~/WORK/WebViewer`), контур приложения на стенде (Launcher +
   АРМ PL) или тестовая среда ИФТ/ПСИ (доступы, мобильный VPN, выбор стенда) — ответ дают разные файлы.
2. Цитировать только то, что подтверждено чтением файла из разделов «Источники». Нет подтверждения —
   сказать «нужно подтвердить у мобильной команды», а не предполагать. Исключение — настройка контура и
   среды: она в коде не видна, её дают `references/local-testing.md` (Launcher, АРМ PL, диплинки) и
   `references/test-stands.md` (ИФТ/ПСИ, доступы, VPN) со ссылками на актуальные инструкции.
3. Отвечать слоем пользователя вопроса: если спрашивает разработчик страницы — начинать с JS-API и с того,
   что видно странице, а не с внутренностей Swift-движка.
4. Не менять код чужих репозиториев: этот скилл объясняет и показывает, куда править. Правки в платформенном
   монорепо или в прикладе — отдельная задача.
5. На «как запустить/проверить на ИФТ (ПСИ)» сначала задать два вопроса — **установлено ли МП СБОЛ** и **нужна
   ли инструкция по установке мобильного VPN** — и сразу дать обе ссылки из
   [references/test-stands.md](references/test-stands.md). Шаги про стенд без этих двух ответов не выдавать.

## Границы скилла

| Скилл объясняет | Скилл НЕ делает |
| --- | --- |
| контракт JS↔native и поведение пакета `@sbol/platform-webview` | не правит код прикладного проекта, монорепо и контейнера |
| что контейнер делает со ссылкой/файлом: `blob:`, `http(s):`, `Content-Disposition`, сабфреймы | не знает значений рубильников в конкретной сборке — их выдаёт мобильная команда |
| почему страница перезагружается, уходит в Safari или получает заглушку ошибки | не отвечает за Android-контейнер СБОЛа: там другой продукт и другой контракт скачивания |
| как воспроизвести кейс локально и какими каналами его посмотреть | не заменяет `README.md` пакета и конфиг-доки нативной команды — он указывает в них |
| чем отличается та же страница в браузере и в контейнере | не отлаживает боевое приложение удалённо — там только вопросы коллегам |

## Что предложить для локальной разработки (сразу, полным списком)

Когда вопрос про онбординг в вебвью или «как запустить/проверить страницу локально», выдать этот чек-лист
первым же ответом — ссылками, без предварительных вопросов и без обследования машины пользователя.

| Шаг | Что поставить / открыть | Ссылка |
| --- | --- | --- |
| Тулчейн | Android Studio; на macOS дополнительно Xcode (симулятор iOS) — из корпоративного каталога ПО | https://sberusersoft.sigma.sbrf.ru/# |
| Оболочка для разработки | **WebViewer** — нативная песочница с JS-контрактом SbolWebView v2: экраны Console/Network/DOM, стенды контрактов, ретрансляция localhost-порта | https://stash.sigma.sbrf.ru/projects/PLSBOL/repos/webviewer/browse |
| Сертификаты | Корневые сертификаты для эмулятора/симулятора (иначе стенды и стендовые домены не откроются: WKWebView не доверяет Russian Trusted Root CA «из коробки») | https://pking.sberbank.ru/ |
| Боевое приложение Android | исходники контейнера СБОЛа для Android | https://stash.sigma.sbrf.ru/projects/SBOL_ANDROID_APP/repos/sbol_android_app/browse |
| Боевое приложение iOS | проект DEVISBOL (в т.ч. `sbolwebview-ios`) | https://stash.sigma.sbrf.ru/projects/DEVISBOL/ |
| Готовые решения в коде | песочница `platform.webview` — страницы-мишень, где реализованы все кейсы контракта (файлы, камера, навигация, конфиг) | https://stash.sigma.sbrf.ru/projects/PLSBOL-APPS/repos/platform.webview/browse |

Дальше по шагам и командам — [references/local-testing.md](references/local-testing.md); где что читать в коде —
[references/js-bridge-api.md](references/js-bridge-api.md).

## Архитектура одним блоком

```
страница WEB СБОЛ (@sbol/platform-web, React)
   ↓ вызывает
@sbol/platform-webview  (window.webkit.messageHandlers.<x>.postMessage / window.AndroidWebViewSbol.<x>())
   ↓ принимает нативные вызовы в
window.webView.onBackPress · window.onPageContentReady · window.getFileFromBlob · window.getAddressBook
   ↓ зарегистрированы в
iOS: SbolWebView_L2 JavaScriptInterfaceBridgeV2 → политика EngineJSInterfacePolicy → стратегия сценария
Android: контейнер приложения (вне DEVISBOL), скачивание через DownloadListener + window.getFileFromBlob
```

Режимы контейнера — `webSbol` / `webEco` / `standard` (`Scenarios/{Sbol,Ecosystem,Standard}`), для каждого
свой срез конфиг-файла: белый список хостов, политики ошибок, чёрный список форматов скачивания. Для
страницы режимы почти не видны — они определяют, **разрешат** ли её действию или нет.
Пакет `@sbol/platform-webview` про режимы не знает.

## Реестр JS-мостов

Проверенные имена (нативный реестр `MessageHandlerName.swift` ↔ вызовы пакета). Полные сигнатуры —
[references/js-bridge-api.md](references/js-bridge-api.md), [references/native-ios-container.md](references/native-ios-container.md).

| Мост | Со стороны страницы | Направление | Доступность включает |
| --- | --- | --- | --- |
| `setTitle` | `TitleControl` | JS → native | всегда |
| `onPageContentReady` | `onPageContentReady()`, `useLoaderPhases()` | JS → native | рубильник `animationJSInterfaceEnabled` |
| `getClickStreamParams` | `getIosClickStreamData()` (Promise) | JS → native | `clickStreamParamsToWebEnabled` |
| `addressBook` | `addressBookInit()` / `useAddressBook()` | JS → native (+ ответ) | `webViewNativeAddressBookEnabled` |
| `window.webView.onBackPress()` | `registerOnBackPress()` / `useOnBackPress()` | native → JS, возврат строки `'true'/'false'` | — |
| `window.getFileFromBlob(id, mimeTypes, extensions)` | `installBlobBridge()` | native → JS, `sbolfile:`/`sbolfileerror:` | скачивание в контейнере: `downloadInWebViewEnabled`, для `blob:` ещё `downloadBlobInWebViewEnabled` |
| `window.getAddressBook(limit, offset)` | `addressBookInit()` | native → JS | `webViewNativeAddressBookEnabled` |
| `window.__UNSAFE__isWebView()` | `getIsWebView()` | native предоставляет | — |

⚠️ Отсутствие имени в реестре `MessageHandlerName.swift` **не доказывает**, что контейнер ничего не вызывает
на стороне страницы: направление native→JS идёт через `evaluateJavaScript` и в этом реестре не виден. Так же
и обратное: хендлер может быть зарегистрирован, но сообщение проигнорируется, если `EngineJSInterfacePolicy`
не пропустила текущий URL или рубильник выключен — страница при этом не получает никакой ошибки.

## Что чаще всего спрашивают

- **Скачивание.** `blob:` уходит в `.download` только при политике `allowsBlobDownload` **и** рубильнике
  `downloadBlobInWebViewEnabled`; файл по ответу сервера — при белом списке хоста **и**
  `downloadInWebViewEnabled`; формат режется по `mode.downloadTypesBlacklist`. Детали и коды ошибок
  `getFileFromBlob` — в `references/native-ios-container.md`.
- **«Страница сама перезагрузилась».** Это ретрай контейнера: `webViewErrorRetryEnabled` +
  `mode.errorPolicy.retryableCodes`; видимый признак — сник-бар повтора и `navigationTiming.type === 'reload'`.
  Игнорируемые коды (`-999`, `102`, `204` или `mode.errorPolicy.ignorableCodes`) дают белую страницу **без**
  алерта.
- **Открылась Safari вместо приложения.** Хоста нет в белом списке конфига сценария (`noSuchURLInWhiteList`)
  либо это `http:` — аналитика `webViewForbiddenLink`.
- **Ничего не видно на экране, ошибок нет.** Проверить 401/403 с проверкой мобильной сессии
  (`webViewNativeInvalidSessionHandlingEnabled`, аналитика `webViewInvalidSession`) и заглушку
  `errorPlaceholderView`, натянутую поверх вебвью.
- **Автозаполнение в полях не работает.** Его выключает контейнер: скрипт `noAutofillScript` ставит
  `autocomplete="off"` всем `input` — это не баг страницы.
- **Back-кнопка.** Натив вызывает `window.webView.onBackPress()` и ждёт строку; вернула страница `'false'`
  (или обработчика нет) — идёт навигация назад/закрытие. Обработчик всегда один: повторная регистрация
  перезаписывает предыдущий. Платформенная ловушка: Android засчитывает только строку `'true'`, а iOS решает
  **отсутствие JS-исключения** из вызова — обработчик, вернувший `undefined`, на iOS считается обработанным.
- **Выход и закрытие окна.** Каналы `logout()` и `closeWebView()` со стороны страницы существуют
  (`window.closeWebView?.()` идёт из `@sbol/webpage.provider.bootstrap`); в песочнице WebViewer оба дают только
  тост — закрытие там остаётся за сценарием «Назад».

## Детект окружения страницей

Два разных `isWebView` — их путают:

1. **Рантайм-маркер натива** — `getIsWebView()` → `window.__UNSAFE__isWebView?.() ?? false`. Единственный
   признак для кода: по нему работают все мосты пакета. Косвенные — наличие `window.AndroidWebViewSbol`
   (Android) и `window.webkit.messageHandlers.*` (iOS). По `userAgent`, query-параметрам, заголовкам или cookie
   детекта в пакете **нет** — не выдумывать его.
2. **Ключ конфиг-слоя `isWebView: 'true'`** в стабе конфига проекта (`stub/templates/config.ts`). Его читают
   hbs-шаблоны шапки `@sbol/webpage.provider.templates` (`{{#ifNotEq design30.config.isWebView 'true'}}` в
   `header/search`, `header/profile`, плюс `partials/theme.hbs`) — то есть он переключает **состав шапки и тему**
   страницы под вебвью. В свежем проекте из кодогенератора этого ключа нет (в стабе есть только `isSbolPro`,
   `isErib`, `isPL`) — для локального запуска web-модуля «как в вебвью» его нужно добавить вручную. Мосты он не
   эмулирует: `getIsWebView()` в браузере останется `false`.

Отличие страницы в браузере от той же в контейнере: куки и авторизация приходят из нативной сессии, навигация
ограничена белым списком, заголовок уходит в нативный навбар, кнопка «Назад» нативная, автозаполнение выключено,
лоадер скрывается по `onPageContentReady`, шапка веб-версии прячется.

## Настройка WebView на стенде ИФТ

Когда модуль проверяют не в песочнице, а в боевом СБОЛе на тестовом контуре, доступ настраивают вне кода
страницы:

| Что | Где |
| --- | --- |
| WebView-приложение | Launcher, каналы `WEB_VIEW-iPhone` и `WEB_VIEW-Android` — аналогично каналу `WEB` |
| Вход в WebView | элемент навигации для канала `PL` в АРМ PL |
| Выход из WebView | элемент навигации-диплинк для канала `iphone` или `android` в АРМ PL |
| Прогон модуля напрямую | по диплинку; диплинки заводить по инструкции https://confluence.sberbank.ru/pages/viewpage.action?pageId=21326502163# |

Порядок прогона и отличие от песочницы — [references/local-testing.md](references/local-testing.md)
(раздел «Проверка модуля в боевом СБОЛе на стенде ИФТ»).

## Тестовые среды ИФТ и ПСИ

Модуль в контейнере проверяют в установленном МП СБОЛ на стенде. До шагов про стенд — два уточняющих вопроса
(MUST 5): установлено ли МП СБОЛ и нужна ли инструкция по установке мобильного VPN.

| Среда | Доступ в Друге | Стенд в шейк-меню МП |
| --- | --- | --- |
| **ИФТ** | шаблон «Доступ к стендам разработки и тестирования» | iOS: «Текущий стенд: ИФТ 🛜» · Android: «Сервер: ИФТ» (плюс отключить SSL Pinning) |
| **ПСИ** | шаблон «Доступ к автоматизированным системам Банка»; подрядчикам ПСИ недоступен (ДКБ 4735 ч. 3) | iOS: «Текущий стенд: ПСИ 🏭» · Android: «Сервер: ПСИ» |

Инструкции, которые выдаются пользователю вместе с уточняющими вопросами:

- мобильный VPN (доступ в МИП «Работа из дома», сертификаты с pking, Cisco Secure Client на iOS/Android, выбор
  стенда): https://confluence.sberbank.ru/pages/viewpage.action?pageId=20690830366
- VPN + Charles Proxy SE и таблица доступов своего кластера (прокси МП: шейк-меню → «Сетевые настройки»/
  «Настройки прокси», порт 8888): https://confluence.sberbank.ru/pages/viewpage.action?pageId=22132571881

Ссылки открываются только с доступом — без него это форма входа, а не битая ссылка. Порядок прогона, версии
сборок для SberID и разбор частых отказов — [references/test-stands.md](references/test-stands.md).

## Как пользоваться справочными материалами

| Файл | Когда открывать |
| --- | --- |
| [references/js-bridge-api.md](references/js-bridge-api.md) | вопрос про JS-API, подпись моста, что именно патчит blob-мост, тесты как источник ожиданий |
| [references/native-ios-container.md](references/native-ios-container.md) | вопрос про поведение контейнера: хендлеры, политики навигации и скачивания, ошибки и ретраи, рубильники, сценарии |
| [references/local-testing.md](references/local-testing.md) | нужно воспроизвести и посмотреть руками (эмулятор/симулятор, песочница WebViewer) или поднять модуль в боевом СБОЛе на ИФТ (Launcher, АРМ PL, диплинк) |
| [references/diagnostics.md](references/diagnostics.md) | нужно увидеть, что произошло внутри контейнера: доступные каналы отладки — от инспектора до DOM-оверлея |
| [references/test-stands.md](references/test-stands.md) | вопрос про тестовую среду: доступы ИФТ/ПСИ в Друге, мобильный VPN и сертификаты, выбор стенда в шейк-меню МП, прокси/Charles |

## Источники

| Что | Где |
| --- | --- |
| JS-контракт, API, тесты ожиданий | `~/WORK/platform/packages/tools/platform-webview/` (читать `README.md` пакета первым), потребление через `@sbol/lib.app/core` |
| Документация платформы про условные модули | `~/WORK/platform/packages/web/platform-web/README.md` |
| Нативный контейнер iOS | Bitbucket `DEVISBOL/sbolwebview-ios`, ветка `sberbank-ios/develop`; пути подтверждать `bitbucket_list_files`, содержимое читает интерактивный агент (фоновый агент получает автоматический отказ) |
| Эталонная песочница контракта | `~/WORK/WebViewer`, страница-мишень `~/WORK/platform.webview`; в Stash: https://stash.sigma.sbrf.ru/projects/PLSBOL/repos/webviewer/browse, https://stash.sigma.sbrf.ru/projects/PLSBOL-APPS/repos/platform.webview/browse |
| Боевые контейнеры (для вопросов «а как в приложении») | Android: https://stash.sigma.sbrf.ru/projects/SBOL_ANDROID_APP/repos/sbol_android_app/browse · iOS: https://stash.sigma.sbrf.ru/projects/DEVISBOL/ |
| Спецификация поведения песочницы | `~/WORK/WebViewer/README.md` (строки 88-155), `~/WORK/WebViewer/openspec/specs/web-browsing/spec.md`, изменения — `openspec/changes/archive/*` |
| Настройка контура на ИФТ (каналы Launcher, элементы навигации АРМ PL, диплинки) | порядок платформенной/мобильной команды; диплинки — https://confluence.sberbank.ru/pages/viewpage.action?pageId=21326502163# |
| Тестовые среды ИФТ/ПСИ: мобильный VPN, сертификаты, доступы, выбор стенда в шейк-меню | https://confluence.sberbank.ru/pages/viewpage.action?pageId=20690830366 («Мобильный VPN для тестирования») |
| Доступы своего кластера СБОЛ на ИФТ/ПСИ, Charles Proxy SE, прокси в МП | https://confluence.sberbank.ru/pages/viewpage.action?pageId=22132571881 («Инструкция по настройке VPN и Charles Proxy SE») |

## Чего скилл не знает

- Значений рубильников и состава белого списка в конкретной сборке СБОЛа — только мобильная команда
  (лончер — каналы `WEB_VIEW-iPhone`/`WEB_VIEW-Android` + release-plist; по коду репо видно лишь способ
  применения).
- Веток и кода Android-контейнера СБОЛа — его нет в `DEVISBOL`; там другой контракт скачивания
  (`DownloadListener` + страничная `window.getFileFromBlob`).
- DOM и сетевой картины боевого приложения: смотреть нечем, вопрос формулируется коллегам одной фразой.
- `getAndroidWebViewSbol()` README пакета описывает как публичный API, но он не экспортируется — уточнить
  у платформенной команды, документация расходится с кодом.
- Актуального состава таблиц доступов (CI-коды АС своего кластера) и версий сборок МП — они меняются в самих
  страницах Confluence; CI-коды чужих кластеров не переносить, перед выдачей шагов сверять страницу.
