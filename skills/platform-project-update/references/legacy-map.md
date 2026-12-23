# Легаси-стек и правила замены

Справочник к скиллу `platform-project-update`. Фиксирует, что считается легаси в прикладе и чем это
заменяется. Источник — правила мигратора
`packages/kernel/codegen/src/services/project-update/{package-update,config-update,stub-update}.ts`
и документация `packages/kernel/codegen/docs/project-update.md`. Если версия установленного пакета
отстаёт от репозитория — сверяйся с константами в `node_modules/@sbol/platform-cli-codegen/dist`.

## 1. Список мигратора: строки в манифесте, а не API

`LEGACY_PACKAGES` (`package-update.ts:40`) означает: **убери строку из `dependencies`/`devDependencies`**.
Он не означает «в проекте больше нет этого пакета или его API». Две разные причины попадания в список:

**(а) Пакет заменён платформенным — код, который его импортирует, надо перевести:**

| Пакет | Чем заменяется в коде |
| --- | --- |
| `@sbol/dev.server` | `@sbol/platform-start` (правится только в `stub/`) |
| `@sbol/webpack-config` | `platform-build` в скриптах; конфиги сборки удаляются |
| `@sbol/eslint-config`, `eslint` | `eslint.config.js` на `@sbol/platform-lint` (прежнее имя пакета — `@sbol/platform-eslint`) |
| `@sbol/stylelint-config` | `stylelint.config.js` на `@sbol/platform-stylelint` |
| `@sbol/jest-config` | `vitest.config.ts` на `@sbol/platform-test` |
| `@sbol/cypress-config`, `@sbol/cypress-web-based-tests` | `playwright.config.ts` на `@sbol/platform-playwright` |

**(б) Пакет жив, просто теперь приходит транзитивно из `@sbol/platform-web` — в коде ничего не меняется:**

| Пакет | Где он есть | Что делать |
| --- | --- | --- |
| `@sbol/common` (в `platform-web` — `4.6.6`) | `packages/web/platform-web/package.json:22` | удалить строку из манифеста, импорты **оставить** |
| `@sbol/lib.analytics` (в `platform-web` — `4.2.0`) | `packages/web/platform-web/package.json:37` | то же |
| `@sbol/webpage.provider.bootstrap` / `.core` / `.templates` | `packages/web/platform-web/package.json:38-40` | то же; если `stub/` читает их `package.json` для версий — продолжает работать через транзитив |

**Исключение — `@sbol/lib.app`.** Он тоже приходит из `platform-web` (тот реэкспортирует его), но
из манифеста **не удаляется**: эталонный шаблон нового проекта объявляет пакет в зависимостях, а
`src/pages/**` импортирует `Region`, `getFeature`, `createHref`, `getConfigValue`,
`getNavigationValue` напрямую. С 2026-11-26 его нет и в `LEGACY_PACKAGES` мигратора, так что
`app update` строку не трогает. API-набор при этом тот же, что у реэкспорта: `Application`/`App`,
`Region`, `createHref`, `getHistory`, `getConfigValue`, `getFeature*`, `getNavigationValue`,
`getNetwork`, `getBroker`, `log`. Если видишь в проекте удалённую строку `@sbol/lib.app` — значит
мигратор был старше этой правки, а не «так правильнее».

Отдельно про `@sbol/webpage.provider.*` и `stub/`: `stub/templates/modules/modules.js`, `stub/templates/config/config.js`
читают версии этих пакетов и `@sbol/common`. После удаления строк из манифеста они резолвятся из
`node_modules/@sbol/platform-web/node_modules` или из корня — это нормальный результат, а не поломка.
Переделывать формат launcher/modules в стабе **не нужно**: миграция не меняет контракт стаба.

> Итог по (б): **удаление зависимостей — одна строка в `package.json` на пакет**. Не надо оценивать
> «масштаб замены в 43 файлах» и не надо писать «платформа не поддерживает этот контракт».

## 1.1 UI-библиотеки — вне миграции

`@sbol/nova`, `@sbol/nova/stable`, `@sbol/nova-core`, `@sbol/nova-icons`, `@sbol/nova-tokens`,
`@sbol/nova-atomic-styles`:

- в список легаси **не входят** и никогда в него не входили в текущей реализации (`LEGACY_PACKAGES`
  выше по списку их не содержит);
- в документации (`docs/project-update.md:62`) упоминается старый вариант списка с `@sbol/nova*` —
  он **устарел**, верить коду;
- эталонный шаблон сам импортирует `@sbol/nova/stable` и ставит `@sbol/nova: 1.4.0`,
  `@sbol/nova-core: 1.4.6` — это нормальное состояние;
- **codemod `@sbol/nova/stable-to-core` не применяется в миграции.** Его имя вводит в заблуждение:
  он удаляет `/stable` из импорта (`NovaStableToCore.ts:20`), а не переводит на `nova-core`; при этом
  у `@sbol/nova` корневой экспорт (`legacy/`) — другой набор компонентов, чем `stable/`. Запускать его
  в рамках миграции нельзя, это отдельная задача UI-команды.
- В CLI есть **отдельная команда `nova`** (`cli-platform nova update` — «обновление Nova»). Это тоже
  не часть миграции стека: команда про UI-библиотеку и запускается UI-командой отдельно.

## 1.2 Другие легаси-пакеты (проверять вручную)

- `jest`, `@types/jest`, `ts-jest`, `jest-environment-jsdom` — заменяются `@sbol/platform-test`;
- `cypress`, `@cypress/*` — заменяются `@sbol/platform-playwright`;
- `webpack`, `webpack-dev-server`, `@babel/preset-*` в корне — уходят вместе с webpack-сборкой,
  если проект переходит на `platform-start`/`platform-build`.
  Исключение — `webpack` как пин-обход упаковки платформы, см. раздел 6.

## 1.3 Удаление пакета — только после проверки, что в замене есть нужный API

Формулировка «удалить зависимость ≠ удалить API» верна, когда пакеты-замена экспортирует те же
имена. Проверяется это одной командой на пакет и **до** удаления строки из манифеста:

```bash
grep -rn "@sbol/<legacy-pkg>" src stub __tests__ __mocks__ scripts e2e *.ts *.js 2>/dev/null
```

- Совпадений нет — строка удаляется штатно.
- Совпадения есть, всё нужное есть в пакете-замене (`export * from '@playwright/test'` в
  `@sbol/platform-playwright` даёт `test`, `expect`, `defineConfig`, `Page`) — импорт можно
  оставить: он резолвится через транзитив, если пакет по-прежнему доступен.
- Совпадения есть, а имён в замене нет — **строку не удалять**. Решение владельца: либо вернуть
  пакет в манифест, либо переписать тесты на платформенный API (это уже правка тестов, а не миграция).

Известный случай второго типа — `@sbol/playwright.config` со старыми e2e-хелперами
(`defaultLabels`, `MockManager`, `goToUrlAndCheckLoadPage`, `runAccessibilityCheck`, …). В
`@sbol/platform-playwright` их **нет**: пакет экспортирует `@playwright/test`, `sbolConfig`,
`setViewport`/`getViewportSize`/`viewportSizes`, `scanA11y`/`formatA11yViolations`.
До удаления строки проверить по `grep` каждый импортируемый хелпер; массовое переписывание
11 e2e-файлов — не задача миграции стека.

> В текущей версии мигратора `@sbol/playwright.config` в `LEGACY_PACKAGES` нет
> (`packages/kernel/codegen/src/services/project-update/package-update.ts`). Если пакет
> удалился из манифеста — смотреть, что его удалило: другой список в конкретной версии
> опубликованного кодигена или ручная правка. Не приписывать это мигратору без проверки
> `node_modules/@sbol/platform-cli-codegen/dist`.

## 1.4 Дубликаты против `@sbol/platform-web`

Платформа поставляет тулчейн и общие библиотеки сама: у установленного `@sbol/platform-web` в
`dependencies` сидят и инструменты (`-build`, `-start`, `-lint`, `-playwright`, `-storybook`,
`-stylelint`, `-test`, `-configs`), и `@sbol/lib.app`, `@sbol/common`, `@sbol/lib.analytics`,
`@sbol/webpage.provider.*`, вендоры `@sbol/lib.vendor.*`, и `typescript`, `webpack`, `jsdom`,
`@types/react`, `@types/history`. Собственная строка в манифесте приклада закрепляет **свою**
версию поверх этой поставки: npm кладёт в дерево вторую копию, lock держит обе, а приложение
получает второй экземпляр react/redux вместо платформенного. Поэтому дубликаты вычищаются — и
списком мигратора они не ограничиваются.

**Что считать перечнем платформы.** Не память и не константа мигратора, а манифест установленного
агрегатора — те же два поля, что читает сборщик:

```bash
cat node_modules/@sbol/platform-web/package.json
```

Взять `dependencies` **+** `optionalDependencies`, пересечь с `dependencies`/`devDependencies`
приклада — это кандидаты. Версию платформы брать оттуда же, не из головы.

**Три фильтра перед удалением.**

1. **Список мигратора приоритетен.** Имя из `LEGACY_PACKAGES` уходит, даже если эталонный шаблон
   такой пакет объявляет: список — согласованное поведение платформы. Смотреть список установленного
   кодигена (`node_modules/@sbol/platform-cli-codegen/dist`), а не память о нём: состав меняется, и
   вместе с ним меняется вывод `app update`.
2. **Эталон оставляет.** Пакет объявлен в эталонном `package.merge.base.json` или модульном
   `package.merge.*.json` нового проекта — строку оставить: мигрированный проект обязан совпадать
   со свежим, это главный критерий скилла. Так остаются `@sbol/lib.app`, `@types/react`,
   `@types/history`, `typescript` — платформа несёт и их, но свежий проект объявляет их сам, и
   это осознанно, а не «забыли почистить».
3. **Осознанный override.** Версия приклада отличается от платформенной — это не дубликат.
   Показать человеку таблицу «имя / версия приклада / версия платформы» и спросить; молча
   приводить к платформенной версии нельзя.

Вендоры `@sbol/lib.vendor.*` — отдельный контроль: таблицу внешних импортов SystemJS
`platform-build` строит из зависимостей приложения, а платформенные подмешивает **только если
`@sbol/platform-web` объявлен в манифесте приклада** (`platform-build/utils/get-external-vendors.ts`
и `get-project-package.ts`: сборщик объединяет `dependencies`, `devDependencies` и
`optionalDependencies`, секция роли не играет; случайно установленный или hoisted пакет не считается).
Перед удалением вендора проверить это объявление, иначе `react`/`react-dom` перестанут маппиться на
вендорные бандлы и уедут внутрь бандла приложения. Второй эффект: собственные строки вендоров
приклада всегда приоритетны, поэтому их удаление молча переключает приложение на платформенные
версии вендоров — это случай фильтра 3.

Не считаются дубликатами и не удаляются: UI-библиотеки (см. 1.1), прикладные `@sbol/lib.*` и
`@sbol/region.*`, которых нет в перечне платформы, и всё, что оставил эталон по фильтру 2.

**После удаления.** Чистая переустановка по разделу 5 (лок и `node_modules` парой), затем по каждому
удалённому имени `npm ls <имя>` — пакет должен находиться (в корне или под `@sbol/platform-web`).
На старом дереве `npm ls` бессмысленен: он покажет ту же вторую копию, которой в манифесте уже нет.
Дальше — обычные гейты фазы: сборка, `lint`/`typecheck`, старт дев-сервера; после удаления вендоров —
проверить, что react не оказался в выходном бандле. Если `tsc` потерял типы удалённого пакета —
вернуть строку **той же версией, что у платформы**, и записать в отчёт как осознанный возврат (так
же лечатся 7.1 и 7.2).

В отчёт — таблица: пакет, версия приклада, версия платформы, решение (удалён / оставлен по эталону
/ override человека / возвращён после потери типов).

## 2. Замена подстрок в `scripts`

Применяется по порядку, сверху вниз; `skipIf` — если в скрипте уже есть эта подстрока, правило
пропускается (защита от двойной замены).

| Было | Стало | `skipIf` |
| --- | --- | --- |
| `sbol-dev-server` | `platform-start` | — |
| `@sbol/dev.server` | `@sbol/platform-start` | — |
| `node node_modules/@sbol/webpack-config/bin/build.js` | `platform-build` | — |
| `npx sbol-cypress-server & cypress run` | `npx sbol-install-chromium && cross-env PLAYWRIGHT_BROWSERS_PATH=0 PLAYWRIGHT_BASE_URL=http://localhost:4242 npx sbol-playwright test -c playwright.config.ts` | — |
| `cypress open` | `sbol-playwright test --ui -c playwright.config.ts` | — |
| `cypress run` | `sbol-playwright test -c playwright.config.ts` | — |
| `sbol-jest` | `sbol-test run --coverage` | — |
| `node node_modules/@sbol/platform-playwright/install-chromium` | `npx sbol-install-chromium` | — |
| `npx playwright test` | `npx sbol-playwright test` | — |
| `playwright test` | `sbol-playwright test` | `sbol-playwright` |
| `npx vitest run` | `npx sbol-test run` | — |
| `vitest run` | `sbol-test run` | `sbol-test` |

**Где мигратор ошибается** — эти скрипты проверяй глазами и правь по эталону:

- `npx cross-env ... sbol-dev-server --with-open-browser` → правильная форма у платформы другая
  (`platform-start --with-open-browser --without-clear-console`, см. эталонный `start`);
- флаги dev-server: набор опций у платформенного сервера не совпадает со старым
  (`--without-clear-console`, `--with-open-browser` и др.). При `Unknown option` в логе смотри
  `npx platform-start --help` в установленном пакете;
- e2e-скрипты: путь к конфигу, `PLAYWRIGHT_BASE_URL` и порт должны соответствовать проекту;
- скрипты `start-storybook`/`build-storybook` — брать из `package.merge.base.json` + storybook-модуль;
- скрипт `dev` (если проект сам публикует CLI) — не мигрировать, он про проект, а не про платформу.

## 3. Легаси-конфиги (удаляются)

| Файлы | Почему |
| --- | --- |
| `.eslintrc`, `.eslintrc.js`, `.eslintrc.cjs`, `.eslintrc.json`, `.eslintrc.yml`, `.eslintrc.yaml` | заменяются flat-конфигом `eslint.config.js` на `@sbol/platform-lint` |
| `.stylelintrc`, `.stylelintrc.*` (`.js`, `.cjs`, `.json`, `.yml`, `.yaml`, `.toml`) | формат eslintrc (`extends: '@sbol/stylelint-config'`) не читается ESM-конфигом платформы |
| `cypress.config.ts/.js/.mjs/.cjs`, `cypress.json` | заменяются Playwright (`playwright.config.ts`) |
| `webpack.config.*`, `webpack.*.js`, `babel.config.*` | только если сборка переведена на `platform-build`; сначала убедись, что `platform-build` собирает проект |

Удаление — **только в корне проекта**. Вложенные пакеты (если это монорепо приклада) —
отельный вопрос: спроси пользователя, они в миграцию не входят.

Что **не** удаляется автоматически, но требует решения:

- `tsconfig.app.json`, `tsconfig.webpack.json`, `tsconfig.path.json`, `tsconfig.node.json` —
  при замене `tsconfig.json` на эталонный эти файлы становятся мёртвыми; удаляй, если на них
  никто не ссылается (`extends`/`references`), иначе мигрируй их содержимое;
- `.babelrc`, `.browserslistrc` — решаются вместе с переходом сборки;
- `.env`, `.env.*` — прикладные переменные, не трогать.

## 4. Замена в коде — только стаб

Миграция правит код **только в `stub/`**, потому что там импортируется пакет, чья строка удалена из
манифеста:

| Признак | Правка |
| --- | --- |
| `@sbol/dev.server` в `stub/templates/index.*` (`import`/`require`/ре-экспорт) | `@sbol/platform-start` |
| `@sbol/dev.server` в остальных файлах `stub/` | `@sbol/platform-start` |
| `@sbol/dev.server` в `.js`-конфигах сборки | конфиг удаляется целиком (см. п. 3) |

**Что не правится** (типичные ложные цели, на которых уже спотыкался агент):

| Не трогать | Почему |
| --- | --- |
| `@sbol/nova`, `@sbol/nova/stable`, `@sbol/nova-core`, `@sbol/nova-icons`, `@sbol/nova-tokens` | UI вне миграции (п. 1.1) |
| `@sbol/lib.app` и его API (`App`, `Region`, `createHref`, `getHistory`, `getConfigValue`, …) | мигратор его не трогает (исключение в п. 1б), API жив |
| `@sbol/common`, `@sbol/lib.analytics`, `@sbol/webpage.provider.*` в `stub/` | удаляется только строка из манифеста, пакет приезжает транзитивно |
| `require.context`, `module.hot`, `process.env`, компоненты и хуки в `src/` | прикладной код; если ломает сборку — отдельная задача владельца |

Если хочется «улучшить» код в `src/` — это вне скилла. Правило простое: скилл меняет то, что связано
со сборкой, конфигами и запуском; `src/` остаётся как был.

## 5. Установка в контуре банка

- Registry: `https://nexus-ci.delta.sbrf.ru/repository/npm-all/` (задаётся `.npmrc` проекта или
  `~/.npmrc` пользователя).
- `E404` на конкретный `.tgz` при исправных метаданных — лаг прокси Nexus: повтори
  `npm install`, версию не понижай. Настоящее отсутствие выглядит иначе: `npm view <pkg>@<ver> version`
  тоже не находит версию.
- `Cannot find native binding` / `Cannot find module '<pkg>-darwin-arm64'` на Intel Mac —
  проверь, публикуется ли `<pkg>-darwin-x64` (`npm view <pkg>-darwin-x64 versions`); переустановка
  `node_modules` тут не поможет.
- Удаление `node_modules`/`package-lock.json` и `npm cache clean` — только после явного согласия.
- **Лок и `node_modules` снимаются парой**, одной командой и одним согласием:

  ```bash
  rm -rf node_modules package-lock.json && npm install
  ```

  Лок без дерева и дерево без лока — состояние, которое текущий манифест не описывает: `app update`
  удаляет именно лок, оставляя дерево, а `npm install` поверх него достраивает установку над тем,
  что уже лежит на диске. Отсюда два типа ложного результата: миграцию переживают вторая копия
  тулчейна и прежние пины `-build`/`-start` (п. 1.4); и наоборот — пакет уже выпилен из манифеста,
  но лежит на диске, и старт проходит там, где на чистой установке был бы `Cannot find module`.
  Проверки 7.1 и 7.2 (`webpack`, `jsdom`) зависят от hoisted-раскладки внутри `node_modules`
  особенно сильно. Снимать дерево стоит один раз — после всех правок манифеста, а не после каждой:
  удаление и полная установка на корпоративном прокси занимают минуты.
- В проекте лежит `npm-shrinkwrap.json` вместо `package-lock.json` (пакет публикуется с ним) —
  убирается та же пара: свой shrinkwrap вместе с `node_modules`, иначе установка соберётся по
  старым пинам из закоммиченного лока.
- `npm ci` сам удаляет `node_modules` и ставит строго по локу — это вариант для **повторных** прогонов
  уже после того, как лок пересобран из текущего манифеста. Для самой миграции он не годится: пины
  в старом локе от легаси-дерева, и `npm ci` вернёт ровно их.

## 6. `.serverrc.js` → `sbol-project.config.ts`

`platform-start` **не читает** `.serverrc.js`/`.serverrc.json`/`.serverrc`: находит его,
печатает warn `Конфигурация дев-сервера из файла '.serverrc*' не используется!` и работает
с дефолтами (`platform-start/src/utils/get-serverrc.ts`). Молча — в логе одна пара строк.

Поэтому конфиг дев-сервера переносится в **`sbol-project.config.ts`** в корне проекта
(`SbolProjectConfigManager` из `@sbol/platform-cli-config`). Соответствие полей:

| `.serverrc.js` | `sbol-project.config.ts` | Комментарий |
| --- | --- | --- |
| `api` | `devServer.api` | путь к express-роутерам стаба, дефолт `stub/api` |
| `templates` | `devServer.templates` | путь к hbs-модели, дефолт `stub/templates` |
| `html` | `devServer.html` | имя шаблона обвязки, например `4.0/no-regions.hbs` |
| `hbs` | — | отдельного поля нет: значение уходит в `devServer.html` либо остаётся внутри `templates` |
| `proxy: [{ context, options: { target, pathRewrite } }]` | `devServer.proxy` — та же форма | `context` и `pathRewrite` переносятся как есть |
| `additionalStaticRoots` | `devServer.additionalStaticRoots` | |
| `locales`, `cors`, `withPurePublicPath`, `scope` | — | **в схеме `SbolProjectConfig` полей нет**, перенести нельзя. Если проект на них полагается — это решение владельца и, возможно, задача платформе; в отчёт как «не перенесено, причина» |
| `builder` (если задавался в старом конфиге сборки) | `builder`: `'webpack'` или `'rspack'` | флаг CLI `--bundler` (дефолт `webpack`) перебивает конфиг |
| postcss/media-настройки | `css.postcssGlobalData`, `css.cssGlobalExcludes` | |

Порядок переноса: прочитать `.serverrc` → выписать в отчёт значения по полям → записать
в `sbol-project.config.ts` только то, что есть в схеме → **сравнить прокси-записи глазами**:
`options` пропускает только `target` и `pathRewrite` (см. раздел 7, `strip()`), остальные ключи
в файле останутся, но до `http-proxy-middleware` не дойдут → удалить `.serverrc*` только после
того, как сервер поднялся с новым конфигом и стаб отвечает.

## 7. Известные дефекты упаковки и конфигурации платформы

Это не легаси проекта и не расхождение с эталоном, а поведение самих пакетов. Симптомы
не чинятся в прикладе — их фиксируют в разделе «Дефекты платформы» отчёта и обходят минимально.

**7.1 `webpack` обязан резолвиться из корня проекта.** `platform-start` статически
импортирует `webpack-dev-middleware` (`src/index.ts`), тот делает `require('webpack')` с резолвом
от `process.cwd()`. `webpack` объявлен только в `@sbol/platform-build`, а в `platform-start`
и `platform-web` его нет — при не-hoisted раскладке `npm start` падает
`Cannot find module 'webpack'`, и при `--bundler rspack` тоже: импорт не ленивый.

- Диагностика: `node -e "console.log(require.resolve('webpack'))"` из корня проекта.
- Версия для обхода — ровно та, что в `platform-build`: `npm ls webpack --all`.
- Обход — пин `webpack` в `devDependencies` проекта (только по согласию владельца, помеченный
  в отчёте как временный).
- Правильное исправление — в самой платформе: `webpack` в `dependencies` `platform-start`, не в
  `peerDependencies` (Nexus peer не подтягивает). Это не задача миграции — сказать владельцу
  приклада и записать в отчёт.

**7.2 `jsdom` в `platform-test` не доходит до проекта.** `environment: 'jsdom'` в вит-конфиге
платформы, а сам `jsdom` — в `dependencies` `@sbol/platform-test`. При не-hoisted раскладке
`npm test` падает `MISSING DEPENDENCY 'jsdom'`. Диагностика и обход — те же, что в 7.1; исправление
в платформе — держать `jsdom` в `dependencies` и поднять его до корня дерева приклада
(`peerDependencies` не годятся: Nexus peer не подтягивает).

**7.3 `sbol-project.config.ts` теряет поля прокси с `options`.** Схема валидации описана
`.strip()` и знает в `options` только `target` и `pathRewrite`
(`kernel/config/src/sbol-project-config-manager/index.ts`). `secure: false`, `changeOrigin` и прочее
выбрасываются **без предупреждения** — молча, после чего прокси ведёт себя иначе, чем в
`.serverrc`. Проверять: после первого старта открыть файл — не осталось ли потерянных ключей
в сохранённой платформой версии. Обход: держать такие прокси в `stub/api` (express-роутеры), а не
в `devServer.proxy`.

**7.4 `sbol-project.config.ts` перезаписывается платформой.** При любом расхождении файла со
схемой (комментарии, лишние ключи, порядок) менеджер переписывает его как
`export default { ... }`. Комментарии не выживают, ручные правки формата тоже. Правило: писать
в файл только валидные по схеме ключи, а пояснения — в отчёт.

**7.5 `.eslintignore` не работает.** Игноры живут в `eslint.config.js`; `commonIgnores` из
`@sbol/platform-lint` покрывает `node_modules`, `dist`, `.turbo`, `.nx`, `coverage`, но **не**
`core-ts`, `core`, `target`, `target-dev`, `.migration`, `.gigacode`. Неперенесённые игноры из
`.eslintignore` дают сотни ошибок на артефактах вроде собственных `.d.ts` из `core-ts/`.
Проверить на своей версии ESLint (`npx sbol-lint . --debug` покажет, прочитан ли файл), но
переносить в `ignores` нужно в любом случае.

> Про `peerDependencies`: в контуре банка `npm install` идёт через Nexus, и peer-зависимости
> оттуда не подтягиваются — ни в прикладе, ни внутри платформенных пакетов. Поэтому исправление
> 7.1/7.2 — явные `dependencies` пакета, который требует модуль, а не `peerDependencies`.
> Если владелец просит «объявить peer» — это не решит проблему, сказать прямо.

## 8. Что штатная команда не делает (закрывает скилл)

| Кейс | `app update` | Скилл |
| --- | --- | --- |
| Существующий `eslint.config.js`/`stylelint.config.js`/`playwright.config.ts`/`vitest.*` отличается от эталона | не трогает | сверяет, заменяет или сливает |
| Нет `.vitest/`, `@types/`, `jsconfig.json`, `.npmrc`, `.eslintignore` | не создаёт | копирует из эталона |
| Опциональные модули (workflow/storybook/webview) | не определяет | определяет по коду и приводит состав к эталону |
| `@sbol/dev.server` вне `stub/templates/index.*` | не правит | правит импорт в `stub/` |
| `tsconfig.*.json` от старой сборки | не удаляет | удаляет/мигрирует после подтверждения |
| Дубликаты зависимостей против перечня `@sbol/platform-web` | удаляет только строки своего `LEGACY_PACKAGES` | сверяет манифест с `dependencies` + `optionalDependencies` агрегатора и чистит по разделу 1.4 |
| Проверка `npm install` / `tsc` / `npm start` | не запускает | прогоняет и чинит ошибки |

Колонка «Скилл» намеренно не содержит пункта «правит `src/`»: прикладной код и UI в миграцию не входят.

## 9. Как запускать штатный мигратор

Бин пакета `@sbol/platform` называется **`cli-platform`**. Набор команд (проверено на
`cli-platform --help`): `app`, `skills`, `llm`, `ai`.

| Команда | Зачем |
| --- | --- |
| `cli-platform app update [--dry-run] [--no-skill]` | **штатный мигратор стека** (Фаза 4 скилла) |
| `cli-platform app init --new` | генерация нового проекта (эталон вместо чтения шаблона) |
| `cli-platform nova update` | обновление дизайн-системы — вне миграции (п. 1.1) |

> Команда мигратора раньше называлась `main init --update`, а бин-блок — `main`. После
> переименования блока в `app` флага `--update` у `init` больше нет: `main init --update` и
> `main update` в текущих версиях падают с `unknown command` / `unknown option`. Отдельной
> codemod-команды (`--list`, `--codemod <id>`) в CLI тоже больше нет — имя `update` занято
> миграцией стека.

Варианты запуска:

| Ситуация | Команда |
| --- | --- |
| в прикладе нет `@sbol/platform` (обычный случай) | `npx @sbol/platform app update` |
| локально установлен | `npx cli-platform app update` или `./node_modules/.bin/cli-platform app update` |
| глобальная установка | `cli-platform app update`; если бина нет в `PATH` сессии — `~/.npm-global/bin/cli-platform app update` |
| проверка правок мигратора из исходников | `npm run dev -- app update` (скрипт есть только в репозитории платформы) |

`npx` резолвит `@sbol/platform`, а тот тянет `@sbol/platform-cli-codegen` своей версией. Перед
миграцией сверь, что это нужная версия (`npx @sbol/platform --version` + путь пакета из
`scripts/resolve-template.mjs`); иначе мигратор отработает по старой опубликованной логике.
