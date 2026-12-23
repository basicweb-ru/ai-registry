# Отладка страницы внутри контейнера

Канал выбирается по тому, где воспроизводится кейс. В песочнице `~/WORK/WebViewer` на эмуляторе/симуляторе
доступны внешние инструменты: на Android — CDP (`WebView.setWebContentsDebuggingEnabled(true)` уже включён,
`chrome://inspect` и скрипты из репозитория), на iOS — Safari Web Inspector (`webView.isInspectable = true`,
iOS 16.4+). В боевом приложении доступность инспектора зависит от сборки и политик устройства — если он
недоступен, работают каналы ниже.

`alert()` не отображается: контейнер регистрирует лишь `setTitle`, `getClickStreamParams`, `addressBook`,
`onPageContentReady` и JS-alert-панели не реализует. `console.log` виден только там, где подключён инспектор
или CDP, — для боя нужен канал, который не требует ничего внешнего.

В боевом приложении без внешних каналов разработчик страницы видит только визуальное поведение и может
спросить коллег из мобильной команды. Формулировать такой шаг нужно как **один короткий вопрос**
(«есть ли на осевшем `<a>` атрибут `download`?»), а не как «открой инспектор и посмотри DOM».

## Каналы, которые работают

### 0. Сначала — встроенные инструменты оболочки

Если кейс воспроизводится в песочнице `~/WORK/WebViewer`, можно обойтись вовсе без внешних инструментов: в
самой оболочке есть экраны Console, Network, DOM (снимок дерева, выбор элемента тапом, правка атрибутов), Eval
и State; на Android дополнительно доступен CDP — `scripts/cdp-eval.mjs`, `scripts/cdp_ui_test.mjs`,
`scripts/cdp_files_click.mjs`. Подробности и команды — [local-testing.md](local-testing.md). Ниже — каналы для
боевого контейнера, где этих экранов нет.

### 1. Самопишущийся логгер на странице

Фиксированный DOM-оверлей + буфер в `window.name` + дубль в `localStorage`. `window.name` переживает
перезагрузку независимо от `WKWebsiteDataStore` — это единственный надёжный способ увидеть, что было **до**
авто-перезагрузки контейнера.

```js
const log = (m) => {
  const buf = (window.__dbg ||= []);
  buf.push(`${Date.now()} ${m}`);
  window.name = JSON.stringify(buf.slice(-50));
  try { localStorage.setItem('__dbg', window.name); } catch {}
  (document.getElementById('__dbg') ||= Object.assign(document.body.appendChild(
    Object.assign(document.createElement('pre')), { id: '__dbg' }),
    { cssText: 'position:fixed;left:0;bottom:0;max-height:40vh;overflow:auto;z-index:99999;' +
      'background:#000;color:#0f0;font:11px/1.3 monospace;margin:0;padding:6px;white-space:pre-wrap' })
  ).textContent = buf.slice(-20).join('\n');
};
```

Что логировать по фазам: `performance.getEntriesByType('navigation')[0].type` (`navigate` vs `reload` —
последнее означает ретрай контейнера, см. native-ios-container.md), `document.referrer`, `location.href`,
HTTP-статусы своих запросов, какую ветку кода выбрали (например, есть ли `window.AndroidWebViewSbol`).

### 2. Вычитать состояние со диска симулятора (iOS)

```bash
DATA=$(xcrun simctl get_app_container booted <bundle.id> data)
find "$DATA/Library/WebKit" -iname '*localstorage*' -o -iname '*.sqlite*'
sqlite3 <найденныйфайл> 'select key, substr(value,1,4000) from ItemTable;'
xcrun simctl io booted screenshot overlay.png   # скриншот DOM-оверлея
```

### 3. Нативные логи контейнера

Все решения движка пишутся в `LoggerService.servicelog` (в том числе «интерфейс недоступен по хосту»,
«игнорируем ошибку N», «ретрай попытка N»):

```bash
xcrun simctl spawn booted log stream --predicate 'eventMessage CONTAINS[c] "WebView"'
```

На устройстве — Console.app / Xcode → Open Console, либо штатная выгрузка лога из debug-сборки.

### 4. Аналитика контейнера вместо сетевого монитора браузера

События `Analytics.Event` видны там, где их собирают: `webViewHTTPError` (параметр `code`),
`webViewInvalidSession`, `webViewForbiddenLink`, `webViewConfigURLError`, `webViewConfigValidationError`
(параметр `type` — сценарий), события скачивания (`webViewDownloadIntent/Start/Cancel/Error/ValidationError`).
По ним видно, что контейнер **счёл** ответ ошибкой или заблокировал ссылку, даже если страница этого не видит.

### 5. Косвенные каналы

- заголовок навбара: короткие маркеры через `document.title` → мост `setTitle` (видно на экране);
- `new Image().src = 'https://<внутренний-хост>/collect?phase=...'` с чтением access-лога — только немаркие
  метки, без токенов и ПДн в параметрах;
- статус и `Content-Type`/`Content-Disposition` ответа на стороне стенда (УФС/nginx) — когда непонятно,
  почему контейнер ушёл в скачивание или в Safari;
- прогон того же кейса в эталонной оболочке `~/WORK/WebViewer` — см. [local-testing.md](local-testing.md).
