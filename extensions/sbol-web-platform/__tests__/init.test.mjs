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
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
    assert.ok(replies.find(reply => reply.id === 2).result.tools.some(tool => tool.name === 'app-init'))
    const command = replies.find(reply => reply.id === 3).result.content[0].text
    assert.match(command, /app init --name cards --bundler rspack --workflow/)

    // Сам вызов app-init должен только вернуть команду. Если папка уже есть,
    // следующий шаг агента завершится ошибкой из-за занятого пути.
    assert.ok(!existsSync(join(cwd, 'cards')))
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

        // CLI сначала пишет конфиг в cwd, затем переносит его в cards.
        // Оставшийся в cwd конфиг помешал бы создать рядом ещё один проект.
        assert.ok(!existsSync(join(cwd, 'sbol-project.config.ts')))

        // Имитируем правку разработчика и повторяем init с полным именем пакета.
        // @sbol/cards и cards указывают на одну папку. Ожидаем отказ с кодом 1
        // и отдельно проверяем, что содержимое файла осталось прежним.
        writeFileSync(file, 'keep')
        assert.equal(init(cwd, '@sbol/cards', bundler).status, 1)
        assert.equal(readFileSync(file, 'utf8'), 'keep')
    })
}

test('rejects paths, unsupported bundlers and overwriting the parent config', t => {
    const cwd = workspace(t)
    // Через --name можно передать только имя одной папки. Отдельно проверяем,
    // что при корректном имени расширение отклоняет неизвестный сборщик.
    assert.equal(init(cwd, 'nested/cards', 'webpack').status, 1)
    assert.equal(init(cwd, 'cards', 'other').status, 1)

    // Теперь параметры корректны, но в родительской папке уже есть конфиг.
    // Расширение должно остановиться до первой записи CLI. Проверяем и старое
    // содержимое конфига, и отсутствие частично созданного проекта.
    const config = join(cwd, 'sbol-project.config.ts')
    writeFileSync(config, 'keep')
    assert.equal(init(cwd, 'cards', 'rspack').status, 1)
    assert.equal(readFileSync(config, 'utf8'), 'keep')
    assert.ok(!existsSync(join(cwd, 'cards')))
})
