# Подключение к браузеру

GigaCode загружает MCP-сервер `sbol-web-devtools` из `gigacode-extension.json`. В каталоге расширения выполни `npm i` из настроенного реестра, затем установи этот каталог в GigaCode. Требования к Node.js и проверка на localhost приведены в [README](../../../README.md).

По умолчанию запускается установленный Chrome в фоне с временным профилем. Для SberBrowser задай `CHROME_DEVTOOLS_BROWSER_PATH` в окружении GigaCode либо переменную соответствующей ОС в `mcpServers.sbol-web-devtools.env`.

| ОС | Переменная | Типичный путь SberBrowser |
|---|---|---|
| Windows | `CHROME_DEVTOOLS_BROWSER_PATH_WIN` | `C:\Program Files\SberBrowser\Application\sberbrowser.exe` |
| macOS | `CHROME_DEVTOOLS_BROWSER_PATH_MAC` | `/Applications/SberBrowser.app` |
| Linux / SberOS | `CHROME_DEVTOOLS_BROWSER_PATH_LINUX` | `/usr/bin/sberbrowser-browser` |

Аргумент `--executable-path` или явное подключение имеет приоритет над переменными. Общая переменная имеет приоритет над платформенной. Для ручного входа убери `--headless` до установки. Для уже запущенной отладочной сессии с отдельным профилем убери параметры запуска `--isolated`, `--headless` и `--chrome-arg=…`, укажи `--browser-url=http://127.0.0.1:9222` и включи WebMCP в самом браузере, если он нужен.

Для Chrome for Testing или другого установленного Chromium укажи путь к исполняемому файлу. На macOS также поддерживается путь к пакету `.app`. Для подключения по известному адресу WebSocket используй `--ws-endpoint`, а для автоматического подключения к запущенному браузеру с разрешённой удалённой отладкой — `--auto-connect`.

В отдельной конфигурации для простых задач можно включить `--slim`. Этот режим предоставляет `navigate`, `evaluate` и `screenshot`. Штатные скиллы расширения используют полный набор инструментов, включая снимки дерева доступности и клики по `uid`.

В GigaCode открой `/skills` и `/mcp`. Из каталога расширения можно проверить точку входа командой `node scripts/run-devtools.mjs --help`. Первый вызов `list_pages` запускает браузер. Если MCP-клиент не передаёт рабочий каталог через roots, для сохранения снимков добавь в манифест `--workspace=<абсолютный каталог проекта>`.
