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
 *    файл ещё раз, уже с параметрами проекта. CLI создаёт папку cards,
 *    записывает файлы из шаблона и завершает работу.
 *
 * Каждый запуск попадает в main(). Этот скрипт отвечает за проверку аргументов,
 * запуск CLI и передачу результата. Шаблоны и сам генератор находятся в платформе.
 */
import { spawn } from 'node:child_process'
import { existsSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Здесь важны два разных пути. import.meta.url указывает на сам platform.mjs.
// От него находим CLI, установленный вместе с расширением, в том числе из .tgz.
// process.cwd() — папка, из которой разработчик запустил команду. Именно там
// появится проект. Менять рабочую папку на каталог расширения нельзя.
const cli = fileURLToPath(new URL('../node_modules/@sbol/platform/dist/bin.js', import.meta.url))

/**
 * Получает только параметры после «app init». Например, для
 * --name @sbol/cards --bundler rspack --workflow функция вернёт имя cards
 * и массив аргументов для запуска CLI. До конца проверки файлы не создаются.
 */
function initArgs(args) {
    // parseArgs разбирает флаги по списку ниже. У --name и --bundler есть
    // строковые значения, а для включения Workflow достаточно самого --workflow.
    const { values } = parseArgs({
        args,
        options: {
            name: { type: 'string' },
            bundler: { type: 'string' },
            workflow: { type: 'boolean' },
        },
    })

    // @sbol/ — префикс npm-пакета. Для папки оставляем только имя.
    // Разрешаем один сегмент пути. Так «../cards» и «apps/cards» не смогут
    // изменить место генерации. Имя временного конфига тоже занять нельзя.
    const name = values.name?.replace(/^@sbol\//, '')
    if (
        !name ||
        !/^[a-z0-9][a-z0-9._-]*$/i.test(name) ||
        name.endsWith('.') ||
        name.toLowerCase() === 'sbol-project.config.ts'
    ) {
        throw new Error('Укажите --name с именем проекта без пути.')
    }
    // Имя и сборщик GigaCode уточняет в чате до запуска. В этом режиме
    // генератор ожидает оба значения и не задаёт вопросов в терминале.
    if (!['rspack', 'webpack'].includes(values.bundler)) {
        throw new Error('Укажите --bundler rspack или --bundler webpack.')
    }

    // Проверяем оба места, куда пишет app init. Сначала CLI создаёт конфиг
    // в рабочей папке, потом переносит его в cards/sbol-project.config.ts.
    // lstatSync замечает также ссылки, даже если их цель уже удалена.
    for (const entry of [name, 'sbol-project.config.ts']) {
        if (lstatSync(entry, { throwIfNoEntry: false })) {
            throw new Error(`Уже существует ${join(process.cwd(), entry)}. Выберите другое имя или каталог.`)
        }
    }
    // Передаём только проверенные параметры. Когда Workflow выключен,
    // флаг нужно пропустить целиком, иначе CLI воспримет его как включённый.
    return {
        name,
        args: ['app', 'init', '--name', name, '--bundler', values.bundler, ...(values.workflow ? ['--workflow'] : [])],
    }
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
    const { name, args } = mcp ? { args: ['mcp', 'run'] } : initArgs(options)
    if (!existsSync(cli)) throw new Error('Выполните npm install в каталоге расширения sbol-web-platform.')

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
        // CLI также пишет в stdout логи загрузки модулей (см. MCP-01 в platform/tasks.md).
        // Пока это так, передаём клиенту только строки с полем jsonrpc = '2.0'.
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
        // проверяем два обязательных файла. У MCP-сервера такого результата нет.
        if (!mcp && code === 0) {
            for (const file of ['package.json', 'sbol-project.config.ts']) {
                if (!existsSync(join(name, file))) {
                    process.stderr.write(`Генерация не завершена. Отсутствует ${join(name, file)}\n`)
                    process.exitCode = 1
                }
            }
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
