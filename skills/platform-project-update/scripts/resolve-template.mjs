#!/usr/bin/env node
/**
 * Поиск эталона нового проекта (templates/project/common) в установленной платформе.
 *
 * Скилл `project-update` мигрирует приклад к тому, что генерирует платформа, поэтому
 * эталон берётся из установленного пакета кодигена, а не из копии внутри скилла.
 *
 * Порядок поиска:
 *   1. установка в зависимостях приклада (`node_modules` проекта и ближайших предков —
 *      npm поднимает пакеты вверх, поэтому платформа может лежать выше корня приклада);
 *   2. глобальная установка платформы (`npm root -g`) — сначала `@sbol/platform` и его
 *      вложенный `node_modules` (npm ставит CLI с вложенными зависимостями), затем
 *      `@sbol/platform-cli-codegen` верхнего уровня.
 *
 * В опубликованном пакете шаблон лежит в `dist/templates`, в исходниках монорепозитория — в `templates`.
 *
 * Использование:
 *   node resolve-template.mjs [--cwd <dir>] [--json]
 *
 * Коды возврата: 0 — эталон найден, 1 — не найден (в stderr список проверенных путей).
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const CODEGEN_PACKAGE = '@sbol/platform-cli-codegen'
const PLATFORM_PACKAGE = '@sbol/platform'

/**
 * Кандидаты по опубликованной форме (`dist/templates` — её содержит архив пакета),
 * затем по исходникам монорепозитория (`templates`).
 */
const TEMPLATE_SUBDIRS = [
    ['dist', 'templates', 'project', 'common'],
    ['templates', 'project', 'common'],
]

/** Файлы, которые обязаны быть в годном эталоне: по ним миграция идёт (см. reference/template-map.md). */
const REQUIRED_FILES = ['tsconfig.json', 'eslint.config.js', 'package.merge.base.json']

/** На сколько уровней вверх от корня приклада подниматься в поисках `node_modules`. */
const MAX_PARENT_LEVELS = 4

/** Предел обхода вложенных `node_modules`: дальше это уже не «платформа рядом с прикладом». */
const MAX_NODE_MODULES_DEPTH = 4

function parseArgs(argv) {
    const args = { cwd: process.cwd(), json: false }
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]
        if (arg === '--cwd') {
            args.cwd = path.resolve(argv[++i] ?? '.')
        } else if (arg === '--json') {
            args.json = true
        } else if (arg === '--help' || arg === '-h') {
            args.help = true
        } else {
            throw new Error(`Неизвестный аргумент: ${arg}`)
        }
    }
    return args
}

function isDir(p) {
    return existsSync(p) && statSync(p).isDirectory()
}

function isFile(p) {
    return existsSync(p) && statSync(p).isFile()
}

function safeReaddir(dir) {
    try {
        return existsSync(dir) ? readdirSync(dir) : []
    } catch {
        return []
    }
}

/** Путь к каталогу шаблона внутри конкретной установки пакета кодигена. */
function findTemplateIn(packageDir) {
    for (const sub of TEMPLATE_SUBDIRS) {
        const candidate = path.join(packageDir, ...sub)
        if (isDir(candidate) && REQUIRED_FILES.every((file) => isFile(path.join(candidate, file)))) {
            return candidate
        }
    }
    return null
}

/**
 * Все установки `@sbol/platform-cli-codegen` под данным `node_modules`: как есть, внутри
 * пакетов (`@sbol/platform/node_modules/…`) и в `dist/node_modules` после установки из архива.
 * Обход ограничен глубиной — вложенность платформы больше двух уровней на практике не встречается.
 */
function collectCodegenDirs(nodeModulesDir, found, depth = 0) {
    if (depth > MAX_NODE_MODULES_DEPTH) return found

    const codegenDir = path.join(nodeModulesDir, ...CODEGEN_PACKAGE.split('/'))
    if (isDir(codegenDir) && !found.includes(codegenDir)) found.push(codegenDir)

    const nested = []
    for (const scopeOrPkg of safeReaddir(nodeModulesDir)) {
        if (scopeOrPkg.startsWith('.')) continue
        const pkgDirs = scopeOrPkg.startsWith('@')
            ? safeReaddir(path.join(nodeModulesDir, scopeOrPkg)).map((pkg) => path.join(nodeModulesDir, scopeOrPkg, pkg))
            : [path.join(nodeModulesDir, scopeOrPkg)]

        for (const pkgDir of pkgDirs) {
            if (!isDir(pkgDir)) continue
            const inner = path.join(pkgDir, 'node_modules')
            if (isDir(inner)) nested.push(inner)
            // Пакет платформы с исходниками (монорепозиторий): packages/kernel/codegen/templates/…
            const repoCandidate = path.join(pkgDir, 'packages', 'kernel', 'codegen')
            if (isDir(repoCandidate) && !found.includes(repoCandidate)) found.push(repoCandidate)
        }
    }

    for (const inner of nested) collectCodegenDirs(inner, found, depth + 1)
    return found
}

/** Корни, от которых ищется локальная установка: сам приклад и его предки (npm-hoisting ставит пакеты выше). */
function projectNodeModulesRoots(projectRoot) {
    const roots = []
    let dir = path.resolve(projectRoot)
    for (let level = 0; level <= MAX_PARENT_LEVELS; level++) {
        roots.push(dir)
        const parent = path.dirname(dir)
        if (parent === dir) break
        dir = parent
    }
    return roots
}

/** Время изменения каталога пакета — по нему выбирается свежайшая установка, если шаблонов несколько. */
function packageMtime(packageDir) {
    try {
        return statSync(packageDir).mtimeMs
    } catch {
        return 0
    }
}

/**
 * Локальные установки: сначала ближайшие к прикладу `node_modules`, затем вверх по дереву.
 * Уровень кладётся в результат — вывод различает «в проекте» и «в предке».
 */
function collectLocalCandidates(projectRoot) {
    const candidates = []
    const roots = projectNodeModulesRoots(projectRoot)

    roots.forEach((root, level) => {
        const nodeModules = path.join(root, 'node_modules')
        if (!isDir(nodeModules)) return
        for (const packageDir of collectCodegenDirs(nodeModules, [])) {
            candidates.push({ packageDir, level })
        }
    })

    return candidates
}

/** Глобальная установка: платформа со вложенным кодигеном, затем кодиген верхнего уровня. */
function collectGlobalCandidates() {
    let root
    try {
        root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    } catch {
        return []
    }
    if (!root || !isDir(root)) return []

    const candidates = []
    const platformDir = path.join(root, ...PLATFORM_PACKAGE.split('/'))
    if (isDir(platformDir)) {
        const nested = path.join(platformDir, 'node_modules')
        if (isDir(nested)) {
            for (const packageDir of collectCodegenDirs(nested, [], 1)) {
                candidates.push({ packageDir, level: null })
            }
        }
        // Монорепозиторий, установленный как пакет: packages/kernel/codegen
        const repoCandidate = path.join(platformDir, 'packages', 'kernel', 'codegen')
        if (isDir(repoCandidate)) candidates.push({ packageDir: repoCandidate, level: null })
    }

    for (const packageDir of collectCodegenDirs(root, [], 1)) {
        if (!candidates.some((candidate) => candidate.packageDir === packageDir)) {
            candidates.push({ packageDir, level: null })
        }
    }

    return candidates
}

function readVersion(packageDir) {
    const packageJson = path.join(packageDir, 'package.json')
    if (!isFile(packageJson)) return null
    try {
        return JSON.parse(readFileSync(packageJson, 'utf8')).version ?? null
    } catch {
        return null
    }
}

/**
 * Версия @sbol/platform-web: из приклада, из его установки, а если там нет
 * (монорепозиторий платформы) — из установленного `@sbol/platform`, который её приносит.
 */
function readPlatformWebVersion(projectRoot) {
    const seen = new Set()
    const candidates = [path.join(projectRoot, 'package.json')]

    for (const root of projectNodeModulesRoots(projectRoot)) {
        candidates.push(path.join(root, 'node_modules', '@sbol', 'platform-web', 'package.json'))
        candidates.push(path.join(root, 'node_modules', '@sbol', 'platform', 'node_modules', '@sbol', 'platform-web', 'package.json'))
    }

    for (const candidate of candidates) {
        if (seen.has(candidate) || !isFile(candidate)) continue
        seen.add(candidate)
        try {
            const pkg = JSON.parse(readFileSync(candidate, 'utf8'))
            const declared = pkg.dependencies?.['@sbol/platform-web'] ?? pkg.devDependencies?.['@sbol/platform-web']
            if (declared) return declared
            if (pkg.name === '@sbol/platform-web' && pkg.version) return pkg.version
        } catch {
            // невалидный манифест — пробуем следующий кандидат
        }
    }
    return null
}

/**
 * Причины, по которым найденный эталон может не подойти прикладу, — их надо отдать пользователю,
 * а не молча проглотить: шаблон от другой версии платформы выглядит как «миграция не помогла».
 */
function collectWarnings(result, candidates) {
    const warnings = []
    if (!result.local) {
        warnings.push('Эталон взят из глобальной установки, а не из зависимостей приклада — версия шаблона может расходиться с той платформой, на которой проект запускается.')
    } else if (result.level > 0) {
        warnings.push(`Эталон найден в node_modules на ${result.level} ${result.level === 1 ? 'уровень' : 'уровня'} выше корня приклада (npm-hoisting), а не в самом проекте — установка может быть от другой рабочей копии.`)
    }

    const sameTemplate = candidates.filter((candidate) => findTemplateIn(candidate.packageDir))
    const versions = [...new Set(sameTemplate.map((candidate) => readVersion(candidate.packageDir)).filter(Boolean))]
    if (versions.length > 1) {
        warnings.push(`Шаблонов найдено ${sameTemplate.length}, версии кодигена различаются: ${versions.join(', ')}. Взят ${result.packageVersion ?? 'неизвестной версии'}; при расхождении с проектом укажи нужный путь вручную через --json и сверь версию.`)
    }

    return warnings
}

function findTemplate(projectRoot) {
    const localCandidates = collectLocalCandidates(projectRoot)
    const candidates = [...localCandidates, ...collectGlobalCandidates()]

    const checked = []
    for (const candidate of candidates) {
        checked.push(candidate.packageDir)
        const templateDir = findTemplateIn(candidate.packageDir)
        if (!templateDir) continue

        const distTemplate = path.join(candidate.packageDir, 'dist', 'templates', 'project', 'common')
        const result = {
            templateDir,
            packageDir: candidate.packageDir,
            packageVersion: readVersion(candidate.packageDir),
            fromDist: templateDir === distTemplate,
            /** Установка внутри дерева приклада (в т.ч. поднятая npm выше корня), а не в глобальном prefix. */
            local: candidate.level !== null,
            /** 0 — node_modules самого приклада, >0 — выше корня, null — глобальная установка. */
            level: candidate.level,
            platformWebVersion: readPlatformWebVersion(projectRoot),
            checked,
        }
        result.warnings = collectWarnings(result, candidates)
        return result
    }

    return { templateDir: null, checked, platformWebVersion: readPlatformWebVersion(projectRoot) }
}

function main() {
    const args = parseArgs(process.argv.slice(2))
    if (args.help) {
        console.log('Использование: node resolve-template.mjs [--cwd <dir>] [--json]')
        return 0
    }

    const result = findTemplate(args.cwd)

    if (!result.templateDir) {
        console.error('Эталон шаблона не найден.')
        console.error(`Искали ${CODEGEN_PACKAGE} (в т.ч. вложенный в ${PLATFORM_PACKAGE}) в:`)
        for (const dir of result.checked) console.error(`  - ${dir}`)
        console.error('Что делать: `npm install` в проекте (в контуре — через Nexus) либо глобально установить платформу: `npm i -g @sbol/platform`.')
        return 1
    }

    if (args.json) {
        console.log(JSON.stringify(result, null, 2))
        return 0
    }

    const levelText = result.level === null ? 'глобальная установка' : result.level === 0 ? 'node_modules проекта' : `node_modules выше корня (${result.level})`
    console.log(`templateDir: ${result.templateDir}`)
    console.log(`packageDir: ${result.packageDir}`)
    console.log(`packageVersion: ${result.packageVersion ?? 'неизвестна'}`)
    console.log(`fromDist: ${result.fromDist}`)
    console.log(`local: ${result.local}`)
    console.log(`source: ${levelText}`)
    console.log(`platformWebVersion: ${result.platformWebVersion ?? 'не найдена в package.json проекта'}`)
    for (const warning of result.warnings) console.warn(`Внимание: ${warning}`)
    return 0
}

try {
    process.exitCode = main()
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
}
