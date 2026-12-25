/**
 * Интеграционные тесты /sbol-web-init. Для запуска выполни npm test
 * в каталоге расширения с установленным @sbol/platform.
 *
 * В чате оба шага выполняет агент. Здесь проверяем их по отдельности.
 * 1. Через MCP запрашиваем команду и проверяем, что папка cards не появилась.
 * 2. Через CLI создаём проект и проверяем, что записалось на диск.
 *
 * Сервер и генератор настоящие. Роль клиента MCP берёт на себя первый тест.
 * Сам GigaCode не запускается, поэтому диалог о выборе папки здесь не проверяется.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

// От файла __tests__/init.test.mjs поднимаемся в корень расширения.
// Так мы найдём манифест даже при запуске тестов из другого каталога.
const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'gigacode-extension.json'), 'utf8'))
const server = manifest.mcpServers['sbol-platform']

// Обычно GigaCode сам подставляет путь расширения и разделитель папок для ОС.
// Повторяем эту подстановку, чтобы проверить команду запуска из манифеста.
// В args получим [путь к scripts/platform.mjs, 'mcp', 'run'].
const args = server.args.map(arg => arg.replace('${extensionPath}', root).replaceAll('${/}', sep))

/**
 * Каждый тест получает свою пустую папку, например sbol-web-init-a1b2c3.
 * Она играет роль родительского каталога, где разработчик создаёт cards.
 * Поэтому разные тесты могут использовать одно имя проекта.
 */
function workspace(t) {
    const cwd = mkdtempSync(join(tmpdir(), 'sbol-web-init-'))
    // Node.js вызовет t.after и при падении проверки. Перед удалением всей
    // папки убеждаемся, что она лежит прямо в системном временном каталоге.
    t.after(() => {
        assert.equal(dirname(cwd), tmpdir())
        rmSync(cwd, { recursive: true, force: true })
    })
    return cwd
}

/**
 * Запускаем тот же platform.mjs, что и для MCP, но с командой app init.
 * process.execPath указывает на Node.js, которым запущены тесты.
 * cwd задаёт место генерации, а ...flags позволяет добавить --workflow.
 *
 * spawnSync ждёт завершения процесса. На генерацию даём до 60 секунд.
 * Возвращаем результат целиком, чтобы проверить и успешную генерацию,
 * и случаи, когда platform.mjs отклоняет параметры ещё до запуска CLI.
 */
function init(cwd, name, bundler, ...flags) {
    return spawnSync(process.execPath, [args[0], 'app', 'init', '--name', name, '--bundler', bundler, ...flags], {
        cwd, encoding: 'utf8', timeout: 60000,
    })
}

test('a linked extension refuses the old CLI before it can touch the workspace', t => {
    // Моделируем обновление через link. Скрипт новый, а рядом всё ещё старая
    // сборка CLI. Копируем точку входа в отдельный каталог, не меняя реальную
    // установку расширения. Заглушка CLI создаст файл-маркер, если её запустят.
    const temp = workspace(t)
    const cwd = join(temp, 'projects')
    const cli = join(temp, 'node_modules', '@sbol', 'platform')
    const script = join(temp, 'scripts', 'platform.mjs')
    mkdirSync(cwd)
    mkdirSync(dirname(script))
    copyFileSync(args[0], script)
    mkdirSync(join(cli, 'dist'), { recursive: true })
    writeFileSync(join(cli, 'dist', 'bin.js'), "require('node:fs').writeFileSync('launched', 'yes')")

    // Проверяем оба способа запуска до обращения к старому CLI. После теста
    // workspace удалит временную копию расширения вместе с папкой проекта.
    for (const version of ['1.0.2', '1.1.0-local.0']) {
        writeFileSync(join(cli, 'package.json'), JSON.stringify({ version }))
        for (const command of [['mcp', 'run'], ['app', 'init', '--name', 'cards', '--bundler', 'rspack']]) {
            const result = spawnSync(process.execPath, [script, ...command], { cwd, encoding: 'utf8' })
            assert.equal(result.status, 1)
            assert.ok(result.stderr.includes(version), result.stderr)
            assert.deepEqual(readdirSync(cwd), [])
        }
    }
})

test('MCP exposes app-init and returns a command without creating the project', t => {
    const cwd = workspace(t)
    // Имитируем сообщения клиента MCP. По id свяжем каждый запрос с ответом.
    const messages = [
        // Сообщаем серверу версию протокола и сведения о клиенте.
        { id: 1, method: 'initialize', params: {
            protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: manifest.name, version: manifest.version },
        } },
        // Уведомляем о готовности клиента. У уведомления нет id и ответа.
        { method: 'notifications/initialized' },
        // Сначала узнаём, какие инструменты сервер показывает агенту.
        { id: 2, method: 'tools/list', params: {} },
        // Затем просим составить команду для cards на Rspack с Workflow.
        { id: 3, method: 'tools/call', params: {
            name: 'app-init', arguments: { name: 'cards', bundler: 'rspack', workflow: true },
        } },
        // GigaCode должен видеть флаг текущей папки и получить его в ответе
        // сервера. Старая версия MCP могла отбросить неизвестный параметр.
        { id: 4, method: 'tools/call', params: {
            name: 'app-init', arguments: { name: 'cards', bundler: 'rspack', here: true },
        } },
        // Для того же проекта меняем только ответ на вопрос о Workflow.
        // После «Да» сервер должен сохранить и выбор модуля, и режим --here.
        { id: 5, method: 'tools/call', params: {
            name: 'app-init', arguments: { name: 'cards', bundler: 'rspack', workflow: true, here: true },
        } },
    ]
    // Сервер читает из stdin по одному JSON-сообщению на строку.
    // Передаём всю последовательность за один запуск, сохраняя границы строк.
    const input = messages.map(msg => JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n').join('')
    const result = spawnSync(server.command, args, { cwd, encoding: 'utf8', input, timeout: 30000 })
    assert.equal(result.status, 0, result.stderr)

    // stdout предназначен для ответов JSON-RPC. Если platform.mjs пропустит
    // сюда обычный лог CLI, разбор строки или проверка версии завершится ошибкой.
    const replies = result.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
    assert.ok(replies.every(reply => reply.jsonrpc === '2.0'))

    // Ответы могут прийти в разном порядке. По id 2 проверяем, что агент
    // увидит app-init в списке, а по id 3 читаем текст, который вернул инструмент.
    const tool = replies.find(reply => reply.id === 2).result.tools.find(tool => tool.name === 'app-init')
    assert.equal(tool.inputSchema.properties.here.type, 'boolean')
    assert.equal(tool.inputSchema.properties.workflow.type, 'boolean')
    const command = replies.find(reply => reply.id === 3).result.content[0].text
    assert.match(command, /app init --name cards --bundler rspack --workflow/)
    assert.doesNotMatch(command, /--here/)
    const here = replies.find(reply => reply.id === 4).result.content[0].text
    assert.match(here, /app init --name cards --bundler rspack --here/)
    assert.doesNotMatch(here, /--workflow/)
    const hereWithWorkflow = replies.find(reply => reply.id === 5).result.content[0].text
    assert.match(hereWithWorkflow, /app init --name cards --bundler rspack --workflow --here/)

    // На старте сервера, при запросе списка инструментов и получении команды
    // проект ещё не создаётся. Проверяем весь каталог, включая скрытую .sbol.
    assert.deepEqual(readdirSync(cwd), [])
})

// Цикл регистрирует два отдельных теста. Проверяем оба сборщика и оба
// состояния Workflow. У каждого запуска своя временная папка и свой результат.
for (const [bundler, workflow] of [['rspack', false], ['webpack', true]]) {
    test(`app init generates ${bundler} with workflow=${workflow} and protects existing files`, t => {
        const cwd = workspace(t)
        // Присутствие флага включает Workflow. Для отключения просто опускаем его.
        const result = init(cwd, 'cards', bundler, ...(workflow ? ['--workflow'] : []))
        // Код 0 означает успех. При ошибке покажем диагностику из stderr.
        assert.equal(result.status, 0, result.stderr)

        // Проверяем содержимое сгенерированного проекта. Папка называется cards,
        // а имя npm-пакета включает префикс @sbol/. Для запуска нужен scripts.start.
        const file = join(cwd, 'cards', 'package.json')
        const pkg = JSON.parse(readFileSync(file, 'utf8'))
        assert.equal(pkg.name, '@sbol/cards')
        assert.ok(pkg.scripts.start)

        // Выбранный сборщик должен попасть в конфиг. По наличию demo-flow-config
        // определяем, добавил ли генератор пример для Workflow.
        assert.ok(readFileSync(join(cwd, 'cards', 'sbol-project.config.ts'), 'utf8').includes(bundler))
        assert.equal(existsSync(join(cwd, 'cards', 'stub', 'api', 'demo-flow-config')), workflow)

        // В родителе появляется только приложение. Настройки платформы должны
        // оказаться внутри cards, где ими воспользуется следующий запуск CLI.
        assert.deepEqual(readdirSync(cwd), ['cards'])
        assert.ok(existsSync(join(cwd, 'cards', '.sbol', 'sbol-platform.config.ts')))

        // Имитируем правку разработчика и повторяем init с полным именем пакета.
        // @sbol/cards и cards указывают на одну папку. Ожидаем отказ с кодом 1
        // и отдельно проверяем, что содержимое файла осталось прежним.
        writeFileSync(file, 'keep')
        assert.equal(init(cwd, '@sbol/cards', bundler).status, 1)
        assert.equal(readFileSync(file, 'utf8'), 'keep')
    })
}

test('rejects paths and unsupported bundlers, preserves parent configs during generation', t => {
    const cwd = workspace(t)
    // Через --name можно передать только имя одной папки. Отдельно проверяем,
    // что при корректном имени расширение отклоняет неизвестный сборщик.
    assert.equal(init(cwd, 'nested/cards', 'webpack').status, 1)
    assert.equal(init(cwd, 'cards', 'other').status, 1)

    // Родитель сам является приложением. Его настройки не должны попасть в
    // новый проект или исчезнуть при генерации. В дочернем конфиге ожидаем
    // выбранный Rspack, в родительском сохраняем Webpack вместе с комментарием.
    const config = join(cwd, 'sbol-project.config.ts')
    const original = "export default { builder: 'webpack' } // keep\n"
    writeFileSync(config, original)
    const result = init(cwd, 'cards', 'rspack')
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readFileSync(config, 'utf8'), original)
    assert.match(readFileSync(join(cwd, 'cards', 'sbol-project.config.ts'), 'utf8'), /rspack/)
    assert.ok(!existsSync(join(cwd, '.sbol')))
})

test('initializes the open project directory without nesting it or changing GigaCode data', t => {
    // Разработчик открыл папку с данными сессии GigaCode и собственными
    // настройками CLI. Вычисляемое значение и комментарий должны сохраниться
    // дословно, даже если при чтении CLI уже подставил значения по умолчанию.
    const parent = workspace(t)
    const name = 'test-ai-priklad'
    const cwd = join(parent, name)
    mkdirSync(cwd)
    const serviceDirs = ['.gigacode', '.sbol']
    for (const dir of serviceDirs) {
        mkdirSync(join(cwd, dir))
        writeFileSync(join(cwd, dir, 'session.txt'), dir)
    }
    const platformFile = join(cwd, '.sbol', 'sbol-platform.config.ts')
    const settings = "export default { env: process.env.NODE_ENV || 'local' } // keep\n"
    writeFileSync(platformFile, settings)

    // Старый вызов из лога не должен молча создать второй одноимённый каталог.
    const missingFlag = init(cwd, name, 'rspack')
    assert.equal(missingFlag.status, 1)
    assert.match(missingFlag.stderr, /--here/)
    assert.ok(!existsSync(join(cwd, name)))

    const result = init(cwd, name, 'rspack', '--here')
    assert.equal(result.status, 0, result.stderr)
    // В исходной ошибке CLI возвращал 0, но оба файла лежали на уровень глубже.
    // Проверяем именно подтверждённую папку и путь, который увидит агент в конце лога.
    assert.ok(!existsSync(join(cwd, name)))
    assert.equal(JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).name, '@sbol/test-ai-priklad')
    assert.match(readFileSync(join(cwd, 'sbol-project.config.ts'), 'utf8'), /rspack/)
    assert.ok(!existsSync(join(cwd, 'stub', 'api', 'demo-flow-config')))
    assert.ok(result.stdout.trimEnd().endsWith(realpathSync(cwd)))

    // Работаем строго в открытой папке и сохраняем оба служебных каталога.
    assert.deepEqual(readdirSync(parent), [name])
    assert.equal(readFileSync(platformFile, 'utf8'), settings)
    for (const dir of serviceDirs) {
        assert.equal(readFileSync(join(cwd, dir, 'session.txt'), 'utf8'), dir)
    }
})

test('initializes an empty open folder with a scoped name and Workflow', t => {
    const cwd = join(workspace(t), 'cards')
    mkdirSync(cwd)
    // Префикс npm-пакета убирается до сравнения имени с открытой папкой.
    const result = init(cwd, '@sbol/cards', 'webpack', '--workflow', '--here')
    assert.equal(result.status, 0, result.stderr)
    assert.ok(!existsSync(join(cwd, 'cards')))
    assert.ok(existsSync(join(cwd, 'stub', 'api', 'demo-flow-config')))
    assert.ok(existsSync(join(cwd, '.sbol', 'sbol-platform.config.ts')))
    assert.match(readFileSync(join(cwd, 'sbol-project.config.ts'), 'utf8'), /webpack/)
})

test('refuses to initialize over user files or an earlier nested project', t => {
    const parent = workspace(t)
    for (const [name, entry] of [['cards', 'README.md'], ['demo', 'demo/package.json'], ['app', '.gigacode']]) {
        // Обычный файл с именем .gigacode тоже нужно защитить. Разрешены только каталоги.
        const cwd = join(parent, name)
        const file = join(cwd, entry)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, 'keep')
        const before = readdirSync(cwd)
        const result = init(cwd, name, 'rspack', '--here')
        assert.equal(result.status, 1, result.stderr)
        assert.match(result.stderr, /Папка проекта занята/)
        assert.equal(readFileSync(file, 'utf8'), 'keep')
        // Отказ до генерации оставляет неизменным и список скрытых каталогов.
        assert.deepEqual(readdirSync(cwd), before)
    }
})
