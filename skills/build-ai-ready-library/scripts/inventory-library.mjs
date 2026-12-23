#!/usr/bin/env node

import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const args = process.argv.slice(2)
const option = (name, fallback) => {
    const index = args.indexOf(name)
    return index === -1 ? fallback : args[index + 1]
}
const repeatedOption = (name) =>
    args.flatMap((value, index) => (value === name && args[index + 1] ? [args[index + 1]] : []))

const root = path.resolve(option('--root', process.cwd()))
const ignored = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.turbo'])
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.vue', '.svelte'])

const exists = async (target) => {
    try {
        await stat(target)
        return true
    } catch {
        return false
    }
}

const walk = async (directory, files = []) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (ignored.has(entry.name)) continue

        const absolute = path.join(directory, entry.name)
        if (entry.isDirectory()) {
            await walk(absolute, files)
        } else {
            files.push(absolute)
        }
    }
    return files
}

const packagePath = path.join(root, 'package.json')
if (!(await exists(packagePath))) {
    throw new Error(`package.json не найден в ${root}`)
}

const packageJson = JSON.parse(await readFile(packagePath, 'utf8'))
let sourceRoots = repeatedOption('--source-root')
if (!sourceRoots.length) {
    sourceRoots = (await readdir(root, { withFileTypes: true }))
        .filter(
            (entry) =>
                entry.isDirectory() &&
                /^(src(?:-.+)?|source|components|lib|packages)$/.test(entry.name),
        )
        .map((entry) => entry.name)
}

const files = []
for (const sourceRoot of sourceRoots) {
    const absolute = path.resolve(root, sourceRoot)
    if (await exists(absolute)) await walk(absolute, files)
}
const relative = (file) => path.relative(root, file).split(path.sep).join('/')
const sourceFiles = files.filter((file) => sourceExtensions.has(path.extname(file)))
const entrypoints = sourceFiles
    .filter((file) => /(^|\/)index\.(ts|tsx|js|jsx)$/.test(relative(file)))
    .map(relative)
    .sort()
const stories = sourceFiles
    .filter((file) => /\.(stories|story)\.(ts|tsx|js|jsx)$/.test(file))
    .map(relative)
    .sort()
const examples = sourceFiles
    .filter((file) => /(^|\/)(examples?|demos?)\//.test(relative(file)))
    .map(relative)
    .sort()
const typeFiles = sourceFiles
    .filter((file) => /(^|\/)(types?|[^/]+\.types)\.(ts|tsx)$/.test(relative(file)))
    .map(relative)
    .sort()

const candidateRoots = new Set()
for (const file of entrypoints) {
    const directory = path.dirname(file)
    if (directory === '.') continue
    if (directory.endsWith('/components') || directory === 'components') candidateRoots.add(directory)
}

for (const sourceRoot of sourceRoots) {
    const componentRoot = `${sourceRoot.replace(/\/$/, '')}/components`
    if (await exists(path.join(root, componentRoot))) {
        candidateRoots.add(componentRoot)
    } else if (await exists(path.join(root, sourceRoot))) {
        candidateRoots.add(sourceRoot)
    }
}

const componentFamilies = []
for (const candidateRoot of [...candidateRoots].sort()) {
    for (const entry of await readdir(path.join(root, candidateRoot), { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) continue

        const family = `${candidateRoot}/${entry.name}`
        const familyFiles = sourceFiles.map(relative).filter((file) => file.startsWith(`${family}/`))
        if (!familyFiles.length) continue

        componentFamilies.push({
            name: entry.name,
            path: `${family}/`,
            entrypoints: familyFiles.filter((file) => /\/index\.(ts|tsx|js|jsx)$/.test(file)),
            stories: familyFiles.filter((file) => /\.(stories|story)\.(ts|tsx|js|jsx)$/.test(file)),
            types: familyFiles.filter((file) => /(^|\/)(types?|[^/]+\.types)\.(ts|tsx)$/.test(file)),
        })
    }
}

const report = {
    package: {
        name: packageJson.name ?? null,
        version: packageJson.version ?? null,
        main: packageJson.main ?? null,
        types: packageJson.types ?? null,
        exports: packageJson.exports ?? null,
    },
    sourceRoots,
    entrypoints,
    componentFamilies,
    stories,
    examples,
    typeFiles,
    warnings: [
        'Кандидатные семейства компонентов определены по каталогам и являются только подсказками для анализа.',
        'Подтвердите публичность по экспортам пакета и точкам входа исходников.',
    ],
}

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
