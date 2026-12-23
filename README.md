# AI Registry

Платформенный реестр AI-скиллов для GigaCode от команды WEB Platform.

Здесь собраны скиллы, которые подключаются к GigaCode и дают агенту готовые сценарии работы
с платформой: генерация UI на дизайн-системе NOVA, миграция проектов на актуальный стек,
code review прикладных приложений, аудит доступности и производительности и другие.

## Чат поддержки

- SberChat: [@sbolwebplatform](https://sberchat.sberbank.ru/@sbolwebplatform)

## Состав реестра

| Скилл | Автор | Версия | Назначение |
| --- | --- | --- | --- |
| [nova-ui](skills/nova-ui) | WEB Platform | 1.0.0 | Создаёт и изменяет React-интерфейсы на дизайн-системе NOVA: страницы, формы, модальные окна, списки, навигацию, состояния загрузки/ошибок/пустых состояний. |
| [build-ai-ready-library](skills/build-ai-ready-library) | WEB Platform | 1.0.0 | Создаёт или обновляет AI-ready пакет инструкций для UI-библиотеки: маршрутизацию `GIGACODE_USE.md` и композиции `RECIPES.md`. |
| [generate-project-context](skills/generate-project-context) | WEB Platform | 1.0.0 | Генерирует `GIGACODE.md` — компактный файл контекста проекта (стек, структура, конвенции) для AI-агентов. |
| [platform-project-update](skills/platform-project-update) | WEB Platform | 1.0.2 | Мигрирует прикладной SBOL-проект на текущий стек `@sbol/platform-web` по эталону из `@sbol/platform-cli-codegen`. |
| [platform-code-reviewer](skills/platform-code-reviewer) | WEB Platform | 1.0.0 | Code review внешних React/Redux проектов: качество кода, архитектура, производительность, тестирование. |
| [platform-a11y-test](skills/platform-a11y-test) | WEB Platform | 0.1.0 | Устанавливает a11y-тест (Playwright + axe-core, WCAG 2.0/2.1 A+AA) и прогоняет его по указанным URL. |
| [sbol_performance_audit](skills/sbol_performance_audit) | WEB Platform | 1.0.0 | Аудит производительности страниц СБОЛ через DevTools MCP: Core Web Vitals, LCP-breakdown, сеть, Lighthouse. |
| [platform-webview-info](skills/platform-webview-info) | WEB Platform | 1.2.1 | Справочник по страницам WEB СБОЛ в нативном WebView: онбординг (тулчейн, WebViewer, сертификаты для эмулятора), контракты JS↔native, скачивание `blob:`, ретраи и уход в Safari, ручная проверка и каналы отладки внутри контейнера (Inspector/CDP на эмуляторе, экраны оболочки, DOM-оверлей), настройка вебвью на ИФТ (Launcher, АРМ PL, диплинки), тестовые среды ИФТ/ПСИ (доступы, мобильный VPN, стенд в шейк-меню). |
| [ift_performance_check](skills/ift_performance_check) | WEB Platform | — | Комплексная проверка платформы ИФТ СБОЛ: авторизация, UI-чеклист, сетевой аудит, API, производительность, кросс-браузерность. |
| [skill-creator](skills/skill-creator) | Anthropic | 1.0.0 | Помогает создать собственный скилл наводящими вопросами. |

## Структура скилла

Каждый скилл — отдельный каталог в `skills/`:

```
skills/<skill-name>/
├── SKILL.md          # описание и инструкции скилла (frontmatter: name, description)
├── metadata.md       # название, автор, версия, краткое описание
├── references/       # справочные материалы (опционально)
├── scripts/          # вспомогательные скрипты (опционально)
├── templates/        # шаблоны файлов (опционально)
└── assets/           # прочие ресурсы (опционально)
```

Обязательны только `SKILL.md` и `metadata.md`. В frontmatter `SKILL.md` поля `name` и `description`
определяют, когда агент вызовет скилл, — формулируйте `description` через триггеры (сценарии и ключевые слова).

## Как добавить новый скилл

1. Создайте каталог `skills/<skill-name>/`.
2. Добавьте `SKILL.md` с frontmatter (`name`, `description`) и инструкциями.
3. Добавьте `metadata.md` по образцу существующих:

   ```markdown
   # metadata

   - **Название:** <skill-name>
   - **Автор:** <автор>
   - **Версия:** <x.y.z>
   - **Описание:** <краткое описание>
   ```

4. При необходимости положите вспомогательные файлы в `references/`, `scripts/`, `templates/`, `assets/`.
5. Добавьте скилл в таблицу «Состав реестра» этого README и откройте Pull Request.

## Вопросы и поддержка

Обсуждение, вопросы по подключению и предложения по новым скиллам — в чате команды
[@sbolwebplatform](https://sberchat.sberbank.ru/@sbolwebplatform).
