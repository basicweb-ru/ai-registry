# Ручная проверка страницы внутри WebView

Нужно, когда кейс нельзя увидеть в браузере: поведение даёт нативная оболочка (скачивание, навигация,
лоадер, кнопка «Назад»). Пара «страница + оболочка» поднимается локально, боевое приложение не нужен.

## С нуля: что поставить

| Шаг | Источник |
| --- | --- |
| Android Studio; на macOS — Xcode для симулятора iOS | корпоративный каталог ПО https://sberusersoft.sigma.sbrf.ru/# |
| Оболочка WebViewer (клон, сборка по README) | https://stash.sigma.sbrf.ru/projects/PLSBOL/repos/webviewer/browse |
| Корневые сертификаты для эмулятора/симулятора | https://pking.sberbank.ru/ ; в репозитории оболочки уже лежит `ios/Certificates/russian-trusted-root-ca.pem` |
| Боевой контейнер Android (когда песочницы мало) | https://stash.sigma.sbrf.ru/projects/SBOL_ANDROID_APP/repos/sbol_android_app/browse |
| Боевой контейнер iOS | https://stash.sigma.sbrf.ru/projects/DEVISBOL/ (модуль `sbolwebview-ios`) |
| Готовые реализации кейсов контракта в коде | песочница https://stash.sigma.sbrf.ru/projects/PLSBOL-APPS/repos/platform.webview/browse |

Без установленного корневого сертификата стендовый `https://` в WebView не откроется: WKWebView не доверяет
Russian Trusted Root CA, а на Android корень надо либо положить в NSC-бандл (`nexus_ca.pem`), либо разрешить
`http://` для localhost. На симуляторе достаточно одного действия:

```bash
xcrun simctl keychain booted add-root-cert <путь>/russian-trusted-root-ca.pem
```

На реальном устройстве — установить профиль конфигурации и включить «Доверие к корневому сертификату».

## Что на машине

| Что | Где |
| --- | --- |
| Эталонная оболочка **WebViewer** (повторяет JS-контракт модуля SbolWebView v2, README строка 88) | `~/WORK/WebViewer` (Gradle-корень — `android/`, iOS-проект — `ios/WebViewer/WebViewer/WebViewer.xcodeproj`, min iOS 16) |
| Стенды контрактов | `~/WORK/WebViewer/testdata/` |
| Страница-мишень `@sbol/platform.webview` | `~/WORK/platform.webview` (dev-сервер на 4242, маршруты `/platform.webview`, `/files`, `/camera`, `/external-nav`, `/navigation/...`) |
| Спецификация поведения оболочки | `~/WORK/WebViewer/openspec/specs/web-browsing/spec.md`, изменения — `openspec/changes/archive/*` |
| Android SDK / AVD | `~/Library/Android/sdk`, эмулятор `Medium_Phone` |
| iOS | Xcode, симуляторы iOS 18.4 / 26.0 (iPhone 16), JDK 21 |

Единого документа-спеки контракта нет: JS-контракт живёт в README оболочки (строки 88-155) и в эталонной
веб-реализации `packages/tools/platform-webview/src/types/global.d.ts`.

## Запуск

```bash
# стенды
node ~/WORK/WebViewer/scripts/stand-server.mjs        # 127.0.0.1:8000, порт — первым аргументом

# страница-мишень
cd ~/WORK/platform.webview && npm start                # порт 4242

# Android: сборка debug-APK, установка и запуск (устройство по умолчанию emulator-5554, -Pdevice=<serial>)
~/WORK/WebViewer/scripts/build-debug.sh runDev         # assembleDebug | test | runDev
~/Library/Android/sdk/emulator/emulator -avd Medium_Phone

# iOS: тесты/сборка в симуляторе (IOS_SIM_NAME, по умолчанию iPhone 16)
~/WORK/WebViewer/scripts/ios-test.sh
xcrun simctl keychain booted add-root-cert \
  ~/WORK/WebViewer/ios/Certificates/russian-trusted-root-ca.pem
```

Адрес страницы задаётся в экране «Настройки» → «URL для WebView» → «Сохранить» (SharedPreferences, ключ
`webview_url`). Писать надо `http://localhost:<порт>/…`: встроенный `DevTunnel`/`LocalPortRelay` сам
ретранслирует `localhost:<порт>` → `10.0.2.2:<порт>`. Если указать `10.0.2.2` напрямую — CORS и
`ChunkLoadError`. На реальном Android-устройстве — `adb reverse tcp:<порт> tcp:<порт>`; на реальном iOS —
поле «Хост dev-релея» (IP машины без `http://`) и dev-сервер с `--host 0.0.0.0`. Симулятор iOS делит loopback
с Mac, релей ему не нужен.

Сертификат нужен потому, что WKWebView не доверяет Russian Trusted Root CA (на Android CA бандлится через NSC
— `nexus_ca.pem`, `network_security_config.xml` разрешает и `http://`).

Прочие ключи настроек оболочки: `theme` (LIGHT/DARK), `native_loader_enabled` (по умолчанию включён, обнуляет
таймаут лоадера), iOS-only `relay_host`.

## Проверка модуля в боевом СБОЛе на стенде ИФТ

Песочницы мало, когда нужен настоящий контейнер с его рубильниками и сессией. Настройка вебвью на ИФТ делается
не в коде страницы, а в Launcher и АРМ PL:

| Что | Где настраивается |
| --- | --- |
| WebView-приложение на стенде | **Launcher**, по каналам `WEB_VIEW-iPhone` и `WEB_VIEW-Android` — настраивается аналогично каналу `WEB` |
| Вход в WebView-приложение | элемент навигации для канала `PL` в **АРМ PL** |
| Выход из WebView | элемент навигации-**диплинк** для канала `iphone` или `android` в АРМ PL |
| Прогон модуля без навигации из приложения | по диплинку |

Диплинки заводить по инструкции: https://confluence.sberbank.ru/pages/viewpage.action?pageId=21326502163#

Источник — порядок настройки платформенной/мобильной команды, а не код контейнера: в репозиториях этих настроек
нет. Значений рубильников в конкретной сборке таблицы не отменяют — их по-прежнему выдаёт мобильная команда.

## Стенды контракта (`testdata/`)

`node scripts/stand-server.mjs` отдаёт каталог с `Cache-Control: no-store`, всё под `/attachment/*` — с
`Content-Disposition: attachment`, плюс правильные MIME для `.exe`/`.bin`. Адрес в оболочке вида
`http://localhost:8000/ios-sbol-flow.html`.

| Стенд | Что проверяет |
| --- | --- |
| `webview-navigation.html` | `onBackPress` в режимах `'true'`/`'false'`/исключение, `setTitle` |
| `webview-bridge-buttons.html` | кнопки `logout`/`closeWebView` на обеих платформах (ветвление как в `config.ts` приложения), значение `__UNSAFE__isWebView` |
| `address-book.html` | адресная книга, декод base64-конверта, `onPageContentReady` |
| `file-download.html` | blob-контракт Android: `getFileFromBlob`, конверты `sbolfile:` |
| `camera.html` | `getUserMedia` (facingMode, audio, имена ошибок) и `<input capture>`; требует secure context |
| `fullscreen.html` | вход/выход Fullscreen API, `document.fullscreenElement`, размеры вьюпорта |
| `ios-sbol-flow.html` | iOS-флоу СБОЛа: attachment-алерт → прогресс → пикер, inline-PDF + кнопка «Скачать», blob без `download`, blacklist `.exe`/`.html`, back-кейсы, шеврон↔крестик |
| `attachment/*`, `documents/report.pdf` | файлы для сценариев скачивания |

## Встроенные инструменты оболочки (работают без внешнего инспектора)

В приложении есть экраны **Console** (лимит 500 событий, канал `__wvConsole`), **Network** (хук `fetch`/XHR +
`__wvNet`, тела GET-ответов через `proxyGet`, превью 64 КБ; на iOS субресурсы — только мета-записями Resource
Timing, Workers/SSE не перехватываются), **DOM** (снимок дерева, выбор элемента тапом, правка текста и
атрибутов), **Eval**, **State** (в том числе статус DevTunnel).

Для Android доступен CDP — `WebView.setWebContentsDebuggingEnabled(true)` уже выставлен
(`WebViewScreen.kt:545-547`):

```bash
PID=$(adb shell pidof com.example.webviewer); adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
node ~/WORK/WebViewer/scripts/cdp-eval.mjs 'window.__UNSAFE__isWebView()' 3000
node ~/WORK/WebViewer/scripts/cdp_files_click.mjs     # готовая регрессия blob-канала на /files
```

На iOS в WebViewer выставлен `webView.isInspectable = true` (iOS 16.4+) — на симуляторе доступен Safari Web
Inspector. Если внешнего канала нет (боевая сборка, политики устройства), остаются перечисленные экраны и
`xcrun`-каналы из [diagnostics.md](diagnostics.md).

## Контракт, который проверяют стендами

JS → native, Android (`window.AndroidWebViewSbol`, синхронные `@JavascriptInterface`): `setTitle`,
`getAddressBook(limit, offset)` (параметры принимаются «для формы контракта» и игнорируются — отдаются все
контакты), `onPageContentReady()`, `closeWebView()`, `logout()`. `getClickStreamParams` здесь сознательно **нет**.

JS → native, iOS (`webkit.messageHandlers`, единый диспетчер): async с ответом — `addressBook`;
fire-and-forget — `setTitle`, `onPageContentReady`, `closeWebView`, `logout`.

native → JS: `window.__UNSAFE__isWebView()` (инжектится на старте документа), `window.webView.onBackPress()`,
на Android — ещё `window.getFileFromBlob(uuid, [mimes], [exts])`.

⚠️ Платформенные различия, о которых спотыкаются:
- «Назад»: Android засчитывает только строку `'true'`; iOS решает **отсутствие JS-исключения** из вызова
  (`NavigationBack.swift:9,30`) — обработчик, который возвращает `undefined`, на iOS считается обработанным;
- `blob:`: Android зовёт страничную `getFileFromBlob` и разбирает конверт `sbolfile:`/`sbolfileerror:`;
  iOS уходит в `WKDownload` сразу, минуя страницу;
- `logout()`/`closeWebView()` в WebViewer дают только тост: закрытие остаётся за сценарием «Назад»,
  разлогин выполняет веб. Выдавать их за реальное завершение работы нельзя;
- мост `GigaClipboard` (`writeText`/`readText`) и каналы `__wvConsole`/`__wvNet`/`__wvFullscreen` — служебные
  каналы оболочки, к контракту СБОЛа не относятся.

## Чем WebViewer НЕ является

Инструмент проверяет контракт, а не заменяет приложение:

- рубильников лончера и release-plist нет: поведение, отключённое в СБОЛе (`downloadBlobInWebViewEnabled`,
  `webViewErrorRetryEnabled` и др.), здесь включено по умолчанию;
- чёрные списки скачивания пустые (`DOWNLOAD_MIME_BLACKLIST`/`DOWNLOAD_EXT_BLACKLIST` = `emptyList`), в СБОЛе их
  заполняет remote-конфиг; на iOS в оболочку частично перенесены таблицы СБОЛа (`DownloadPolicy.forbiddenMimes`,
  `forbiddenExtensions`);
- нет сценариев `webSbol`/`webEco`/`standard` и конфиг-файла сценария с белым списком хостов и политиками
  ошибок — слов `ecosystem`/`StandardMode` в репозитории нет, это классы боевого СБОЛа;
- нет мобильной сессии и куков УФС: 401/403 и `webViewInvalidSession` не воспроизводятся;
- **авто-перезагрузки страницы нет вообще** (ни таймеров, ни backoff-reload) — есть экран ошибки с кнопкой
  «Повторить» и лоадер с порогами 200 мс / 15 с / 300 мс, гаснущий по таймауту. Значит перезагрузка в СБОЛе —
  всегда поведение контейнера, а не оболочки;
- убраны самодельные надстройки прошлых версий: `requestBlobDownload`, `setNativeBackEnabled`, таймаут пробы
  500 мс — то есть `setNativeBackEnabled()` пакета в этой оболочке просто некуда уходить;
- закрытие экрана на iOS реализовано через `exit(0)` — допустимо для dev-инструмента, не для App Store;
- Fullscreen API на iOS работает шимом (`FULLSCREEN_SHIM_SCRIPT` + `__wvFullscreen`), Network-монитор iOS не
  видит субресурсы тегов глубже мета-записей.

Вывод: успех в WebViewer означает «контракт соблюдён», а не «в СБОЛе заработает». Провал в песочнице, наоборот,
показывает проблему страницы — чинить её нужно в первую очередь.

## Порядок прогона кейса

1. Поднять dev-сервер страницы и открыть её в обычном браузере — базовый сценарий обязан работать.
   Чтобы web-модуль локально выглядел «как в вебвью», добавить в стаб конфига проекта
   `stub/templates/config.ts` ключ `isWebView: 'true'` (в сгенерированном проекте его нет — добавить самому).
   Он влияет на шаблоны шапки `@sbol/webpage.provider.templates` (скрывает поиск/профиль, меняет тему), но
   мосты не эмулирует: `getIsWebView()` без натива останется `false`.
2. Открыть ту же страницу (или нужный стенд из `testdata/`) в WebViewer отдельно на Android и на iOS — мосты и
   семантика различаются.
3. Смотреть через экраны Console/Network/DOM оболочки либо CDP-скриптами (Android); фиксировать экран:
   `xcrun simctl io booted screenshot out.png`.
4. Если в песочнице работает, а в СБОЛе нет — разница в рубильнике, в конфиг-файле сценария или в app-слое.
   Вопрос мобильной команде формулировать через имя рубильника и имя хоста.
5. Что смотреть внутри контейнера — [diagnostics.md](diagnostics.md).
