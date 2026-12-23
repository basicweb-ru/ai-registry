# Эталон нового проекта: `templates/project/common`

Справочник к скиллу `platform-project-update`. Описывает, что лежит в шаблоне нового проекта платформы,
что из него переносится в приклад и в каком режиме.

## Где лежит эталон

| Окружение | Путь |
| --- | --- |
| установленный пакет | `node_modules/@sbol/platform-cli-codegen/templates/project/common` |
| опубликованный пакет (`files: ["dist"]`) | `node_modules/@sbol/platform-cli-codegen/dist/templates/project/common` |
| платформа вложена в `@sbol/platform` | `node_modules/@sbol/platform/node_modules/@sbol/platform-cli-codegen/…` |
| исходники платформы | `packages/kernel/codegen/templates/project/common` |

Скрипт `scripts/resolve-template.mjs` находит нужный вариант и печатает версию пакета.

В собранном пакете шаблон попадает в `dist/` через `assets: ['templates']` в
`packages/kernel/codegen/tsdown.config.ts`; метаданные `.merge.*.json` и файлы шаблона лежат
рядом с модулем.

## Состав `templates/project/common`

### Корневые конфиги

| Файл шаблона | Назначение | Режим в прикладе |
| --- | --- | --- |
| `tsconfig.json` | `extends: @sbol/platform-configs/typescript/application.json`, `outDir: core-ts`, `moduleResolution: bundler`, набор `include`/`exclude` | **заменить** (в т.ч. если в проекте лежит `tsconfig.{app,webpack,path}.json` — они уходят вместе с webpack-сборкой). Оговорка: если под `src/`/`stub/` есть `.js` — добавить `allowJs: true`, иначе `tsc` даёт `TS7016` на рабочем коде |
| `jsconfig.json` | `compilerOptions.jsx: react` для IDE | дополнить эталоном, если своего нет |
| `eslint.config.js` | flat config: `coreConfig`, `browserConfig`, `nodeConfig`, `reactConfig`, `vitestConfig` из `@sbol/platform-lint` | **заменить**; игноры проекта (в т.ч. артефакты `core-ts`, `core`, `target*`, `.migration`, `.gigacode`) добавлять через `coreConfig({ ignores })` — `.eslintignore` больше не читается |
| `stylelint.config.js` | ESM-конфиг на `@sbol/platform-stylelint` с блоком `ignoreFiles`/`rules` | **слить**: свои `ignoreFiles`/`rules` сохранить |
| `playwright.config.ts` | `defineConfig({...sbolConfig, testDir: './src/__tests__/functional-tests'})` из `@sbol/platform-playwright` | **слить**: `testDir`, `baseURL`, порты проекта сохранить |
| `vitest.config.ts` | `defineConfig(getVitestConfig())` из `@sbol/platform-test` | **заменить** |
| `vitest.setup.ts` | `expect.extend` + `@testing-library/jest-dom/vitest` | **заменить** |
| `prettier.config.js` | реэкспорт `@sbol/platform-configs/prettier` | **слить** (если в проекте свои `overrides`) |
| `.eslintignore` | игноры линта (`cucumber`, `node_modules`, `reports`, `target*`, `stub-core`, …) | **не копировать и не сливать**: файл не читается, игноры переносятся в `coreConfig({ ignores })`, файл удаляется |
| `_npmrc` → `.npmrc` | registry Nexus, `audit=false`, `always-auth`, `strict-ssl=false`, `legacy-peer-deps=true` | **слить**: пользовательские токены/`_auth` в файле проекта сохранить, секреты в отчёт не выводить |
| `_gitignore` → `.gitignore` | игнор `node_modules`, `target*`, `reports`, `core-ts` и пр. | **дополнить**, существующий не перезаписывать; строку `core-ts` проверить отдельно — её создаёт `tsc` (`outDir: core-ts`), и при `incremental` рядом может лежать `*.tsbuildinfo` |
| `_npmignore` → `.npmignore` | игнор для публикации модуля | дополнить, если приклад публикуется как npm-пакет |
| `Jenkinsfile` | пайплайн сборки модуля | **не копировать**: у приклада свой пайплайн; сверять только используемые команды скриптов |
| `README.md` | шаблон описания репозитория (разделы про stub, API, рубильники, аналитику) | **не копировать**, только сверить, что инструкция запуска не врёт после миграции |

> Имена `_gitignore`, `_npmrc`, `_npmignore` — маска для npm: эти файлы не попадают в архив
> пакета под обычными именами. Генератор снимает маску (`MASKED_FILE_NAMES` в
> `src/services/templates/template.ts`). Агенту при копировании из шаблона нужно делать то же:
> `_npmrc` → `.npmrc`, `_gitignore` → `.gitignore`.

### `package.json` и merge-файлы

| Файл шаблона | Что внутри | Куда идёт |
| --- | --- | --- |
| `package.merge.base.json` | база: `type: module`, `main`, `engines`, `dependencies` (`@sbol/platform-web: latest`, nova, redux), `devDependencies`, `scripts`, `overrides` | сливается в `package.json` проекта. UI-строки (`@sbol/nova*`) и `devDependencies` — не источник истины для приклада, см. правило 5 |
| `package.merge.workflow.json` | `@sbol/lib.workflow`, `@sbol/lib.widgets` | при модуле `workflow` |
| `package.merge.webview.json` | `@sbol/platform-webview` | при модуле `webview` |
| `package.merge.storybook.json` | `@sbol/platform-storybook` | при модуле `storybook` |

Генератор сливает их в `package.json` и после этого **удаляет** неиспользованные `*.merge.*.json`,
а также подставляет `name: "@sbol/<name>"` (`MergeJsonService`, `ChangeValueService`).
Если в проекте встретились `package.merge.*.json` — это остаток генерации, в прикладе они не нужны.

Скрипты эталона (см. `package.merge.base.json`):

| Скрипт | Команда |
| --- | --- |
| `start` | `npx cross-env BABEL_LODASH=true CSS_HASH_MAP=true platform-start --with-open-browser --without-clear-console` |
| `development` / `production` / `build` | `platform-build` с `NODE_ENV` |
| `test` | `npx sbol-test run --coverage` |
| `test:integration` | `npx sbol-install-chromium && cross-env PLAYWRIGHT_BROWSERS_PATH=0 PLAYWRIGHT_BASE_URL=http://localhost:4242 npx sbol-playwright test -c playwright.config.ts` |
| `eslint` / `eslint:ci` / `eslint:fix` / `eslint:errors` | `npx sbol-lint …` |
| `stylelint` / `stylelint:fix` / `stylelint:errors` | `npx sbol-stylelint …` |
| `whitelist:*` | `npx sbol-whitelist …` |
| `clean` | `rimraf target target-dev core core-ts reports` |
| `start-storybook` / `build-storybook` | `storybook dev -p 8081` / `storybook build -o target/static/storybook` |

Инструменты тулчейна в `package.json` проекта **не перечисляются**: они объявлены в
`dependencies` самого `@sbol/platform-web` и приходят транзитивно вместе с ним.

### Каталоги, которые создаёт шаблон

| Путь | Содержимое | Режим |
| --- | --- | --- |
| `@types/` | `env.d.ts`, `globals.d.ts`, `bootstrap.d.ts`, `file-loader.d.ts`, `react-dom.d.ts` | дополнить недостающие; существующие — сверить |
| `assets/` | базовые иконки и `assets/common/index.ts` | дополнить, проектные картинки не трогать |
| `.vitest/` | `setup.ts` (`setupTests()`, `getCommonMock()`), `i18next-setup.ts`, `lib.app-setup.tsx` | дополнить недостающие; свой setup сохранить и подключить к `vitest.config.ts` |
| `.storybook/` | `main.ts`, `manager.ts`, `preview.ts` | только при модуле `storybook` |
| `locales/` | `ru.merge.base.json`, `ru.merge.workflow.json` | прикладной `locales/ru.json` **не перезаписывать**; сверить только структуру ключей |
| `launcher/` | `catalog/master/*.json`, `generate-config/release/web/v4/*.json` | переносить, только если в проекте launcher-каталог уже используется |
| `core-ts/` | служебный каталог вывода типов от `tsc` (`outDir: core-ts`) | в шаблоне — артефакт, в проекте не нужен и **не копируется**; в проекте появляется сам от сборки — обязан быть в `.gitignore` |

### Код шаблона (`src/`, `stub/`)

| Путь | Что это | Режим |
| --- | --- | --- |
| `src/index.tsx` | точка монтирования: `mount`/`unmount`, default export `App` | **не копировать**; сверить сигнатуры |
| `src/components/app`, `app-bar`, `loader`, `shimmer*` | демонстрационные компоненты | не копировать |
| `src/components/tanstack-routing` | роутинг демо-приложения | копировать только вместе с модулем `workflow` |
| `src/pages/*` | демо-страницы (`nova`, `dnd`, `main`, `error`, `workflow-demo`) | не копировать |
| `src/__data__`, `src/utils`, `src/routes/__root.tsx` | демо-данные и утилиты | не копировать |
| `src/__tests__/functional-tests/example.test.ts` | пример e2e | не копировать |
| `stub/templates/index.ts` | вход в stub: `import devServer from '@sbol/platform-start'`, `getDefaultConfig()` | **слить**: у проекта могут быть свои `navigation`/`apps`/`messages` |
| `stub/templates/{navigation,apps,config,data,get-modules,launcher,other-modules,users}.ts` | демонстрационные данные stub | смотреть как образец, не копировать |
| `stub/api/*` | демо-API и `demo-flow-config` | `demo-flow-config` — только при модуле `workflow`, остальное не копировать |

Шаблоны текста содержат условные блоки `// {{#WORKFLOW}} … // {{/WORKFLOW}}` и подстановки
`{{MODULE_NAME}}` — это движок генератора (`TemplateReplacerService`, `FileCleanupService`).
При ручном копировании такие блоки **раскрываются**: оставлять только ветку, соответствующую
реальному составу модулей, а `{{MODULE_NAME}}` заменять на имя приклада из `package.json.name`.
Нельзя переносить в проект файл с неподставленными `{{…}}` — это невалидный код.

## Правила соответствия

1. **Идентичность лучше похожести.** Чтобы понять, отстаёт ли файл, сравнивай его с эталоном по
   содержимому, а не «на глаз по смыслу».
2. **Модули — по факту, а не по эталону.** Файлы `.storybook/`, `stub/api/demo-flow-config/`,
   `src/components/tanstack-routing` появляются в проекте только вместе со своим модулем.
3. **Секреты — не копировать.** Из `_npmrc` берутся только несекретные настройки
   (`registry`, `audit`, `strict-ssl`, `legacy-peer-deps`); `_auth`/`_password` остаются в
   `~/.npmrc` пользователя, в проект и отчёт не попадают.
4. **Версии — из эталона, кроме прикладных.** Пины `@sbol/nova*`, `@sbol/lib.*`, `@sbol/region.*`
   принадлежат проекту: если команда обновила их осознанно, не откатывай до эталонных.
5. **Эталон — образец UI, а не причина его менять.** Эталонный шаблон сам написан на
   `@sbol/nova/stable` (`src/pages/main/index.tsx:8`, `src/pages/error/index.tsx:1`) и импортирует
   `@sbol/lib.app` (`src/components/app/index.tsx:1`, `src/utils/index.ts:1`). Значит, такие импорты
   в проекте — штатное состояние; миграция их не переписывает. Из `package.merge.base.json` берём
   только то, что относится к сборке и тулчейну, а не UI-строки зависимостей.
6. **Сгенерированное в git не попадает.** `tsconfig.json` эталона задаёт `outDir: core-ts`, поэтому
   `tsc`, `sbol-lint`, `sbol-test` создают в корне проекта каталог `core-ts/` (`*.js`, `*.d.ts`).
   Строка `core-ts` из эталонной `_gitignore` должна оказаться и в `.gitignore` проекта — это
   отдельный обязательный чек Фазы 5 скилла, а не следствие слияния файла целиком.
7. **Конфиг дев-сервера живёт не в `.serverrc`.** Эталон не содержит `.serverrc`, а
   `platform-start` читает `sbol-project.config.ts` (см. `legacy-map.md`, раздел 6). В этом
   файле писать только ключи из `SbolProjectConfig`: платформа **перезаписывает** его при любом
   расхождении со схемой, поэтому комментарии там не живут, а ключи вне схемы (внутри
   `devServer.proxy[].options` — всё кроме `target`/`pathRewrite`) вырезаются `.strip()` молча.
8. **Дефект упаковки ≠ дефект проекта.** `webpack` и `jsdom` платформа в корень проекта не
   объявляет, хотя потребители их требуют (`legacy-map.md`, раздел 7). Такой `Cannot find module`
   в логе — не повод править приклад: проверяется резолвом до запуска, фиксируется в разделе
   «Дефекты платформы» отчёта.
