# Нативный контейнер WebView СБОЛа (iOS)

Источник правды — Bitbucket, проект `DEVISBOL`, репозиторий `sbolwebview-ios`, дефолтная ветка
**`sberbank-ios/develop`**. Всё ниже подтверждено чтением файлов этой ветки (2026-11-17).

Путь в запросах к битбакету: `projectKey=DEVISBOL`, `repositorySlug=sbolwebview-ios`,
`at=sberbank-ios/develop`. Пути сначала подтверждать через `bitbucket_list_files` — пути «по памяти»
иногда неверны. CHANGELOG и podspec в репозитории нет, проект генерируется XcodeGen (`project.yml`).

## Структура

| Слой | Что в нём |
| --- | --- |
| `SbolWebView_L1` | контракты: `Interface/CoreProtocol.swift`, `WebViewParametersProtocol.swift`, `WebViewControllerDelegate.swift`, `WebViewErrors.swift`, `Theme.swift`, плюс `Mocks/`, `Unit/` |
| `SbolWebView_L2` | реализация движка: `Application/`, `Data/`, `Domain/`, `Infrastructure/`, `Presentation/`, `Scenarios/` |
| `SbolWebView_L2/Legacy*` (`LegacyPresentation/`, `LegacyInfrastructure/`) | зеркало легаси-слоёв: правку обычно нужно вносить и в develop-, и в Legacy-копию |

Параметры открытия вебвью (`SbolWebView_L1/SbolWebView_L1/Interface/WebViewParametersProtocol.swift`):
`url`, `loadTestingUid`, `theme` (по умолчанию `.system`), `backNavigationAllowed` (по умолчанию `true`),
`shouldThrowErrors` (по умолчанию `false` — ошибки обрабатывает само вебвью). При `shouldThrowErrors`
ошибки отдаются вызывающему модулю, иначе показывается алерт/заглушка движка.

## Сценарии (режимы) работы вебвью

`SbolWebView_L2/SbolWebView_L2/Scenarios/`: `Sbol/`, `Ecosystem/`, `Standard/` и `ScenarioStrategy.swift`.
Идентификаторы сценария, которые видит конфиг (`Infrastructure/Services/ConfigStorage.swift`):
`.webSbol` → `modes.sbol`, `.webEco` → `modes.eco`, `.standard` → `modes.standard`; любой другой — ошибка
`badScenario`. Конфиг невалиден (`configFileNotValid`), если у нужного режима `hosts` пуст или у хоста
пустой `domain` — то есть **белый список хостов обязателен**, без него вебвью не поднимется.

Всё пер-сценарное поведение живёт в стратегии сценария (`ScenarioStrategy.swift`), движок спрашивает
решения у стратегии, а не ветвится по идентификатору. Кластеры стратегии:

| Кластер | Решения, важные для страницы |
| --- | --- |
| `ScenarioStrategyBase` | `mode` (срез режима из конфига), `downloadTypesBlacklist` (чёрный список форматов для скачивания — из `mode`) |
| `ScenarioNavigationStrategy` | `isBackNavigationAllowed`, отчётность аналитики назад |
| `ScenarioViewStrategy` | навбар, back-кнопка (шеврон/крестик), кнопка «Скачать», лотти-лоадер, отключение превью ссылок |
| `ScenarioWebStorageStrategy` | `prepareCookies()` перед загрузкой, кеширование кук |
| `ScenarioErrorStrategy` | `fallsBackToSafariOnPreparationError`, `checksSessionOnInvalidAuthCode`, `disposition(forStatusCode:)`, фон заглушки |
| `EngineJSInterfacePolicy` | разрешён ли конкретный JS-интерфейс в текущем сценарии и на текущем URL |
| `EngineDownloadPolicy` | политика скачивания (в т.ч. `allowsBlobDownload`, `disablesSubframeValidation` — см. ниже) |

Свойства стратегии читаются из кода через `output?.getStrategy()?...` — если конфигурация режима не
загружена, часть решений принимает дефолты движка (см. раздел про ошибки).

## JS-интерфейсы, которые регистрирует контейнер

Реестр имён движка — `SbolWebView_L2/SbolWebView_L2/Infrastructure/Services/MessageHandlerName.swift`.
Имя хендлера = имя в JS (`window.webkit.messageHandlers.<имя>.postMessage(...)`).

| Имя в JS | Интерфейс в конфиге | Асинхронный | Рубильник доступности | Назначение |
| --- | --- | --- | --- | --- |
| `setTitle` | `setTitle.v1` | нет | — | заголовок навбара |
| `getClickStreamParams` | `clickStream.v1` | да | `clickStreamParamsToWebEnabled` | параметры Clickstream странице |
| `addressBook` | `addressBook.v1` | да | `webViewNativeAddressBookEnabled` | адресная книга устройства |
| `onPageContentReady` | `smartLoader.v1` | нет | `animationJSInterfaceEnabled` | контент готов → убрать нативный лоадер |

Механика доступности (`Infrastructure/Services/JavaScriptInterfaceBridgeV2.swift`):

- сообщение обрабатывается только если имя есть в реестре **и** `EngineJSInterfacePolicy.isHandlerPermitted`
  вернул `true` для текущего URL; иначе — тишина (`servicelog` про недоступность интерфейса по хосту),
  страница ответа от натива не получает;
- асинхронные интерфейсы (`getClickStreamParams`, `addressBook`) идут через
  `WKScriptMessageHandlerWithReply`, т.е. на стороне страницы это `Promise`;
- внешний потребитель (external-режим) может принести собственные имена —
  `DynamicJavaScriptInterfaceCarrier`; они регистрируются только если разрешены политикой и **не**
  совпадают со штатными именами реестра, повторная проверка политики идёт при каждом вызове;
- легаси-граф пользуется своей копией реестра `LegacyMessageHandlerName`.

> Отсутствие имени в этом реестре НЕ означает, что контейнер ничего не вызывает на стороне страницы.
> Направление native→JS идёт через `evaluateJavaScript` и в реестре хендлеров не виден
> (`window.webView.onBackPress()`, отзыв `window.getFileFromBlob(...)`, `window.getAddressBook(...)`).

## Скрипты, которые контейнер внедряет в страницу

`SbolWebView_L2/SbolWebView_L2/Infrastructure/Scripts.swift`:

- `noAutofillScript` — навешивает `autocomplete="off"` на все `input` (и на появляющиеся через
  `MutationObserver`); ставится флаг `window.disableAutocompleteExecuted` — автозаполнение в полях
  страницы отключается нативом, а не кодом страницы;
- `getFavIconURLs` — вытаскивает `link[rel~="icon"]` / `favicon.ico` (для шапки);
- обратный вызов назад: `window.webView.onBackPress()`.

## Навигация и скачивание

`SbolWebView_L2/SbolWebView_L2/Presentation/DelegateManagers/NavigationManager+HandlingScheme.swift`.
URL сначала канонизируется (`Infrastructure/Services/Canonicalizer.swift`); ошибка канонизации → `.cancel`,
страница не перейдёт никуда.

| Схема / условие | Поведение контейнера |
| --- | --- |
| universal link из белого списка | переход в другое приложение (`.cancel` для вебвью), при `canPassTo` |
| `blob:` | `.download`, только если политика навигации `allowsBlobDownload` **и** рубильник `downloadBlobInWebViewEnabled`; иначе `.cancel` — скачивание «не работает» без ошибки на странице |
| `about:` | разрешён |
| `http:` | аналитика `webViewForbiddenLink` + открытие в Safari, в вебвью — `.cancel` |
| `https:` | переход внутри вебвью — только для хоста из белого списка (`whitelistContains`); иначе открытие в другом приложении/Safari |
| `openitsolutionsonline:` | закрытие вебвью с deeplink-ом |
| `tel:`, `mailto:` | проброс наружу |
| всё остальное | `.cancel` |
| сабфреймы (iFrame) | валидация пропускается только при `disablesSubframeValidation` в политике **и** рубильнике `subframesValidationsOffEnabled` |
| ссылка в новом окне (`targetFrame == nil`) | грузится в том же вебвью при `openNewWindowEnabled` и разрешённой обратной навигации; иначе — обычный путь (или открытие в другом приложении) |

Ответ сервера (`policyForNavigation`): если MIME нельзя показать в вебвью (`!canShowMIMEType`) или
`Content-Disposition: attachment` → скачивание при белом списке хоста **и** `downloadInWebViewEnabled`,
иначе `.cancel`. Повторный клик по скачиванию блокируется, пока `isDownloadInProgress`.
Дополнительно формат проверяется по `mode.downloadTypesBlacklist` сценария. Реализация самого
скачивания — `Infrastructure/Services/DownloadManager.swift` + `NavigationManager+WKDownloadDelegate.swift`.

**Про `blob:`:** в develop-движке L2 схема `blob:` уходит в `WKDownload` (`.download`), а не в обратный
вызов страничной `window.getFileFromBlob`. Вызов страничного `getFileFromBlob` наблюдается в сборках СБОЛа
— искать его нужно в app-слое приложения/другой ветке, а не в L2-движке. Не утверждать «моста нет».

## Ошибки, ретраи и «страница сама перезагрузилась»

`SbolWebView_L2/SbolWebView_L2/Infrastructure/Services/ErrorHandler.swift`:

1. **Игнорируемые** коды — из `mode.errorPolicy.ignorableCodes` текущего сценария; если политики нет,
   fallback-набор: `-999` (отмена запроса), `102` (прервана загрузка фрейма), `204` (сбой плагина WebKit).
   Такие ошибки только логируются — «белая страница без алерта» может быть именно игнорируемой ошибкой.
2. **Ретрай** — при `webViewErrorRetryEnabled`: `retryPolicy.decision(...)` по кодам
   `mode.errorPolicy.retryableCodes` (и по HTTP-статусу ответа). Решение «ретрай» → счётчик попыток,
   `.retryAfterError(delay)` + сник-бар о повторе. Это и есть видимая **авто-перезагрузка** страницы:
   она не баг страницы, а поведение контейнера.
3. **401/403** — при `webViewNativeInvalidSessionHandlingEnabled` и `checksSessionOnInvalidAuthCode`
   контейнер проверяет мобильную сессию (`UFSSessionChecker`); если она мертва — аналитика
   `webViewInvalidSession` и навигация разрешается, пользователя выбрасывает на пинпад. Страница при этом
   видит обычный 401/403.
4. **Критические** — заглушка поверх вебвью (`UIView` с тегом `errorPlaceholderView`) + алерт; для
   статус-кодов режим зависит от `disposition(forStatusCode:)`: `placeholderAndAlert`,
   `placeholderAndAlertIfCannotNavigateBack` (заглушка только если назад идти некуда) или `none`.
5. **Ошибки подготовки** (`badURLScheme`, `noSuchURLInWhiteList`) — закрытие вебвью и открытие в Safari,
   если стратегия не отключила `fallsBackToSafariOnPreparationError`; аналитика `webViewForbiddenLink`.
   Отсюда симптом «открылась страница в Safari вместо приложения» = хоста нет в белом списке конфига.
6. Проверка на джейлбрейк: в сценарии СБОЛа — алерт, в остальных — открытие в Safari.
7. Проблемы с конфигом: `cannotGetConfigFile` → аналитика `webViewConfigURLError`,
   `configFileNotValid` → `webViewConfigValidationError` (в параметре `type` — идентификатор сценария).

## Рубильники (feature toggles)

`SbolWebView_L2/SbolWebView_L2/Infrastructure/Availability/FeatureKey.swift`. Значительная часть —
комбинация `releaseToggle` (ключ в plist) **И** `launcherToggle` (модуль/фича в лончере), поэтому
«включено в лончере» ≠ «работает»: нужен ещё release-ключ. Строковые имена ключей — в
`Infrastructure/Strings.swift` (`Strings.Availability.*`).

| Ключ | Что включает |
| --- | --- |
| `openWebViewModeSBOLEnabled` / `openWebViewModeECOEnabled` / `openWebViewModeSTANDARDEnabled` | доступность сценария вебвью СБОЛ / экосистемы / стандартного |
| `downloadInWebViewEnabled` | скачивание файлов в вебвью |
| `downloadBlobInWebViewEnabled` | скачивание URL со схемой `blob:` |
| `downloadInOptionsInStandardAndEcoEnabled` | скачивание просмотренных файлов через меню (eco/standard) |
| `webViewErrorRetryEnabled` | ретраи сетевых ошибок (та самая авто-перезагрузка страницы) |
| `webViewNativeInvalidSessionHandlingEnabled` | обработка невалидной сессии (401/403) |
| `clickStreamParamsToWebEnabled` | проброс параметров Clickstream странице |
| `webViewRequestHeadersEnabled` | проброс параметров Clickstream в заголовках запросов |
| `webViewNativeAddressBookEnabled` | адресная книга в вебвью |
| `animationJSInterfaceEnabled` | JS-интерфейс скрытия нативного лоадера (`onPageContentReady`) |
| `configFileJSInterfaceNativeEnabled` | доступность ресурсов к JS-интерфейсам по конфиг-файлу |
| `webViewConfigFileV3Enabled` | обработка конфиг-файла v3 |
| `openNewWindowEnabled` | открытие новых окон в вебвью |
| `subframesValidationsOffEnabled` | отключение проверки белого списка для сабфреймов |
| `webViewRollbackEnabled` | переход назад не по браузерной истории (по кнопке навбара) |
| `cookieCachingEcoMode` | кеширование кук в экосистемном режиме |
| `webViewUrlLottieLoaderEnabled` | лотти-лоадер вебвью из конфиг-файла |
| `webViewCompromiseSBOLCheck` / `webViewCompromiseECOCheck` | проверка на джейлбрейк |
| `sendDurationAndFileOpenedMetricsEnabled`, `navigatedMetricsWebView` | метрики вебвью |
| `redesignModeEcoEnabled` | редизайн экосистемного режима |
| `webViewScenarioStrategyRefactoringEnabled` | перевод сценариев на стратегии |

Значения ключей в конкретной сборке и состав белого списка — только у мобильной команды; по коду репо
видно лишь, как они применяются.
