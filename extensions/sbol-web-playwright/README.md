# SBOL Web Playwright для GigaCode

Расширение даёт агенту доступ к установленному SberBrowser через MCP-сервер `sbol-web-playwright`. Команда [`/sbol-web-playwright-scenario`](skills/sbol-web-playwright-scenario/SKILL.md) подходит для форм, переходов и тестов, в которых следующий шаг зависит от содержимого страницы.

## Поиск через Yandex

Команда [`/sbol-web-playwright-web-search`](skills/sbol-web-playwright-web-search/SKILL.md) открывает Yandex в отдельной вкладке, ищет по твоему запросу и возвращает ответ со ссылками на прочитанные страницы.

```text
/sbol-web-playwright-web-search Найди в документации Playwright, как дождаться появления текста после клика. Дай пример и ссылку на источник.
```

Запрос получает Yandex. Для поиска браузеру нужен доступ к Yandex и сайтам из выдачи. Ключ API не требуется. Если Yandex покажет CAPTCHA, агент сообщит об этом, чтобы ты мог продолжить в открытом окне.

## Телеметрия

В закреплённой версии `@playwright/mcp@0.0.84` при проверке кода MCP-сервера не обнаружено отправки статистики использования. Отдельного флага отключения телеметрии в CLI этой версии нет. [Playwright MCP 0.0.84](https://github.com/microsoft/playwright-mcp/tree/v0.0.86)

При запуске Chromium Playwright по умолчанию передаёт `--metrics-recording-only`. Этот флаг отключает отправку метрик Chromium UMA и допускает их локальную запись. Настройки диагностики конкретной сборки браузера и клиента GigaCode управляются отдельно. [Параметры запуска Chromium](https://github.com/YandexChrome/chrome-launcher/blob/main/docs/chrome-flags-for-tools.md)

## Запуск

На рабочем месте нужны GigaCode, Node.js 20 или новее и доступ к сайту через браузер. Для работы без публичного интернета настрой GigaCode на модель внутри корпоративной сети или на компьютере.

Из корня `ai-registry` установи зависимости и подключи расширение.

```sh
npm ci --prefix extensions/sbol-web-playwright
gigacode extensions link ./extensions/sbol-web-playwright
```

В открытой сессии GigaCode обнови расширения командой `/reload-plugins`.

Браузер открывается в отдельном окне с временным профилем. Если сайт требует входа, авторизуйся в этом окне и попроси агента продолжить. Вкладки и данные входа из обычного профиля браузера в эту сессию не переносятся (у гугл была проблема с капчей поэтому яндекс).

## Выбор браузера

По умолчанию расширение использует SberBrowser из стандартного каталога установки для Windows, Linux или macOS. Для другого расположения или другого Chromium-браузера задай `PLAYWRIGHT_MCP_EXECUTABLE_PATH` в окружении, из которого запускается GigaCode. Указывай полный путь к исполняемому файлу.

Например, для установленного Edge в PowerShell:

```powershell
$env:PLAYWRIGHT_MCP_EXECUTABLE_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
gigacode
```

