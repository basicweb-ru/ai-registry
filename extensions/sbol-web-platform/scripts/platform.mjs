/**
 * Точка входа расширения SBOL Web Platform. У скрипта два режима запуска.
 *
 * 1. node scripts/platform.mjs mcp run
 *    GigaCode запускает сервер по настройкам из gigacode-extension.json.
 *    Сервер ждёт запросов. На вызов инструмента app-init он возвращает текст
 *    команды, например «npx @sbol/platform app init --name cards --bundler rspack».
 *    На этом шаге папка cards ещё не создана.
 *
 * 2. node scripts/platform.mjs app init --name cards --bundler rspack
 *    По инструкции из skills/sbol-web-init/SKILL.md GigaCode запускает этот
 *    файл ещё раз, уже с параметрами проекта. CLI создаёт подпапку cards.
 *    Если разработчик уже открыл cards, передаём --here для генерации прямо в ней.
 *
 * Каждый запуск попадает в main(). Этот скрипт отвечает за проверку аргументов,
 * запуск CLI и передачу результата. Шаблоны и сам генератор находятся в платформе.
 */
import { spawn } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Здесь важны два разных пути. import.meta.url указывает на сам platform.mjs.
// От него находим CLI, установленный вместе с расширением, в том числе из .tgz.
// process.cwd() — папка разработчика. С --here проект появится прямо в ней,
// без --here CLI добавит одну подпапку с именем проекта.
const platformRoot = new URL('../node_modules/@sbol/platform/', import.meta.url)
const cli = fileURLToPath(new URL('dist/bin.js', platformRoot))

/**
 * После обновления подключённого через link расширения старый node_modules
 * может остаться на диске. Проверяем версию до запуска любого процесса CLI.
 * Сборка 1.1.0-local.0 уже понимала --here, но при создании подпапки ещё
 * переносила в неё конфиг родителя. Проверка одного флага в справке не спасёт
 * этот файл, а сам запуск старого CLI ради справки может создать .sbol.
 */
function checkPlatformVersion() {
    if (!existsSync(cli)) throw new Error('Выполните npm install в каталоге расширения sbol-web-platform.')
    const { version } = JSON.parse(readFileSync(new URL('package.json', platformRoot), 'utf8'))
    if (version.startsWith('1.0.') || version === '1.1.0-local.0') {
        throw new Error(`Обновите @sbol/platform в каталоге расширения. Версия ${version} может изменить конфиги родителя.`)
    }
}

/**
 * Получает только параметры после «app init». Например, для
 * --name @sbol/cards --bundler rspack --workflow функция вернёт путь к cards
 * и массив аргументов для запуска CLI. До конца проверки файлы не создаются.
 */
function initArgs(options) {
    // parseArgs разбирает флаги по списку ниже. У --name и --bundler есть
    // строковые значения. Для --workflow и --here достаточно самого флага.
    const { values } = parseArgs({
        args: options,
        options: {
            name: { type: 'string' },
            bundler: { type: 'string' },
            workflow: { type: 'boolean' },
            here: { type: 'boolean' },
        },
    })

    // @sbol/ — префикс npm-пакета. Для папки оставляем только имя.
    // Разрешаем один сегмент пути. Так «../cards» и «apps/cards» не смогут
    // изменить место генерации.
    const name = values.name?.replace(/^@sbol\//, '')
    if (!name || !/^[a-z0-9][a-z0-9._-]*$/i.test(name) || name.endsWith('.')) {
        throw new Error('Укажите --name с именем проекта без пути.')
    }
    // Имя, сборщик и выбор Workflow GigaCode уточняет до запуска. С аргументами
    // CLI работает без вопросов и трактует пропущенный --workflow как ответ «Нет».
    if (!['rspack', 'webpack'].includes(values.bundler)) {
        throw new Error('Укажите --bundler rspack или --bundler webpack.')
    }

    // Одинаковые имена при запуске без --here дали бы cards/cards. Останавливаем
    // ошибочный вызов даже со старой версией CLI. Самостоятельно менять путь,
    // который разработчик подтвердил в чате, расширение не должно.
    const cwd = process.cwd()
    if (values.here && basename(cwd) !== name) {
        throw new Error(`Для --here откройте папку ${name}. Текущая папка — ${cwd}.`)
    }
    if (!values.here && basename(cwd) === name) {
        throw new Error(`Папка ${cwd} уже открыта. Для создания проекта прямо в ней используйте --here.`)
    }

    // Конфиги создаются внутри target. В родительской папке может находиться
    // другое приложение с собственным sbol-project.config.ts. Для новой
    // подпапки проверяем только её путь, а при --here папку проверяет сам CLI.
    const target = values.here ? cwd : join(cwd, name)
    if (!values.here && lstatSync(target, { throwIfNoEntry: false })) {
        throw new Error(`Уже существует ${target}. Выберите другое имя или каталог.`)
    }

    // Передаём только выбранные флаги. Если установленный CLI не знает --here,
    // он завершится с ошибкой. Повтор без него создал бы лишнюю подпапку.
    const args = ['app', 'init', '--name', name, '--bundler', values.bundler]
    if (values.workflow) args.push('--workflow')
    if (values.here) args.push('--here')
    return { target, args }
}

function main() {
    // Первые два элемента process.argv — путь к Node.js и путь к этому файлу.
    // Для «app init --name cards ...» получим group = 'app', action = 'init',
    // а в options останутся ['--name', 'cards', ...].
    const [group, action, ...options] = process.argv.slice(2)

    // Сервер запускаем строго командой «mcp run». Из команд, которые меняют
    // проект, расширение сейчас поддерживает только создание через «app init».
    const mcp = group === 'mcp' && action === 'run' && options.length === 0
    if (!mcp && !(group === 'app' && action === 'init')) {
        throw new Error('Поддерживаются mcp run и app init.')
    }
    const { target, args } = mcp ? { args: ['mcp', 'run'] } : initArgs(options)
    checkPlatformVersion()

    // spawn запускает CLI отдельным процессом через тот же Node.js (process.execPath).
    // Аргументы идут по одному, без выполнения строки из ответа MCP в оболочке.
    //
    // Порядок потоков в stdio — stdin (ввод), stdout (вывод), stderr (диагностика).
    // Для app init все три потока связаны с терминалом напрямую ('inherit').
    // Для mcp run запросы от GigaCode идут прямо в stdin сервера. Его stdout
    // читаем здесь через 'pipe', чтобы отделить ответы от сообщений о запуске.
    const child = spawn(process.execPath, [cli, ...args], {
        stdio: mcp ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    })

    if (mcp) {
        // В MCP через stdio каждое сообщение JSON-RPC занимает одну строку.
        // CLI также пишет в stdout логи загрузки модулей. Если отправить их клиенту,
        // он попробует разобрать обычный текст как JSON. Поэтому в stdout оставляем
        // только сообщения с полем jsonrpc = '2.0', а диагностику отправляем в stderr.
        // readline собирает строку целиком, даже если она пришла несколькими частями.
        const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
        lines.on('line', line => {
            let rpc = false
            try {
                rpc = JSON.parse(line)?.jsonrpc === '2.0'
            } catch {
                // Например, «[skills] готов.». Сохраняем строку в диагностике.
            }
            // Отправляем исходный текст, добавляя снятый readline перевод строки.
            const stream = rpc ? process.stdout : process.stderr
            stream.write(line + '\n')
        })
    }
    // spawn работает асинхронно. Если Node.js не смог запустить дочерний
    // процесс, об этом сообщит событие error уже после возврата из main().
    child.on('error', error => {
        process.stderr.write(error.message + '\n')
        process.exitCode = 1
    })
    // close приходит после завершения процесса и закрытия его потоков.
    // Возвращаем вызывающей стороне код CLI. Если процесс остановлен сигналом,
    // числового кода нет (null), поэтому сообщаем об ошибке кодом 1.
    child.on('close', code => {
        process.exitCode = code ?? 1

        // Код 0 означает, что CLI сообщил об успехе. Для app init дополнительно
        // проверяем файлы приложения и настроек CLI. Сервер при подключении
        // только читает настройки и может работать без папки .sbol.
        if (!mcp && code === 0) {
            for (const file of ['package.json', 'sbol-project.config.ts', join('.sbol', 'sbol-platform.config.ts')]) {
                if (!lstatSync(join(target, file), { throwIfNoEntry: false })?.isFile()) {
                    process.stderr.write(`Генерация не завершена. Отсутствует ${join(target, file)}\n`)
                    process.exitCode = 1
                }
            }
            // Конец лога останется виден в чате даже при длинном выводе CLI.
            if (process.exitCode === 0) process.stdout.write(`Проект создан в ${target}\n`)
        }
    })
}

// Здесь обрабатываем синхронные ошибки, например неверные аргументы или
// отсутствие CLI. Пишем в stderr, чтобы не смешать диагностику с ответами MCP.
try {
    main()
} catch (error) {
    process.stderr.write(error.message + '\n')
    process.exitCode = 1
}
