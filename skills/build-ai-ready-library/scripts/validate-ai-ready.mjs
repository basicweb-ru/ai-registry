#!/usr/bin/env node

import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const args = process.argv.slice(2)
const requiredOption = (name) => {
    const index = args.indexOf(name)
    if (index === -1 || !args[index + 1]) throw new Error(`Не указан обязательный параметр ${name}`)
    return args[index + 1]
}
const repeatedOption = (name) =>
    args.flatMap((value, index) => (value === name && args[index + 1] ? [args[index + 1]] : []))

const root = path.resolve(requiredOption('--root'))
const documents = {
    agent: requiredOption('--agent'),
    recipes: requiredOption('--recipes'),
    consumerSkill: requiredOption('--consumer-skill'),
}
const componentRoots = repeatedOption('--component-root')
const placeholderPattern = /\b(TODO|TBD|FIXME)\b|\[(?:insert|placeholder)\b|<placeholder>/i
const markdownTablePattern = /^\s*\|.+\|\s*$/m
const routePattern =
    /`((?:\.{0,2}\/)?(?:src(?:-[^/]+)?|source|components|packages|lib)\/[^`*]+)`/g
const errors = []

const readDocument = async (label, relativePath) => {
    const absolute = path.resolve(root, relativePath)
    try {
        const fileStat = await stat(absolute)
        if (!fileStat.isFile()) throw new Error('not a file')
    } catch {
        errors.push(`${label}: файл не существует: ${relativePath}`)
        return ''
    }

    const content = await readFile(absolute, 'utf8')
    if (placeholderPattern.test(content)) errors.push(`${label}: содержит незавершённый маркер или заглушку`)
    if (markdownTablePattern.test(content)) errors.push(`${label}: содержит Markdown-таблицу`)
    return content
}

const agent = await readDocument('GIGACODE.md', documents.agent)
const recipes = await readDocument('RECIPES.md', documents.recipes)
const consumerSkill = await readDocument('SKILL.md', documents.consumerSkill)

const routingConcepts = [
    ['алгоритм', /workflow|алгоритм|маршрут/i],
    ['компонент', /component|компонент/i],
    ['импорт', /import|импорт/i],
    ['рецепт', /recipe|рецепт/i],
]
for (const [name, pattern] of routingConcepts) {
    if (!pattern.test(agent)) {
        errors.push(`GIGACODE.md: не найдено обязательное понятие маршрутизации: ${name}`)
    }
}

if (!recipes.toLowerCase().includes('recipe') && !recipes.toLowerCase().includes('рецепт')) {
    errors.push('RECIPES.md: не найден раздел с рецептами')
}

if (!/^---\n[\s\S]+?\n---/m.test(consumerSkill)) {
    errors.push('SKILL.md: отсутствует YAML frontmatter')
}

const combined = `${agent}\n${recipes}`
const routes = new Set([...combined.matchAll(routePattern)].map((match) => match[1].replace(/\/$/, '')))
for (const route of routes) {
    const normalized = route.replace(/^\.\//, '')
    try {
        await stat(path.resolve(root, normalized))
    } catch {
        errors.push(`Указан несуществующий маршрут: ${route}`)
    }
}

for (const componentRoot of componentRoots) {
    const absoluteRoot = path.resolve(root, componentRoot)
    let entries = []
    try {
        entries = await readdir(absoluteRoot, { withFileTypes: true })
    } catch {
        errors.push(`Корень компонентов не существует: ${componentRoot}`)
        continue
    }

    for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue

        const familyRoute = `${componentRoot.replace(/\/$/, '')}/${entry.name}/`
        if (!agent.includes(familyRoute)) {
            errors.push(`Семейство компонентов не задокументировано: ${familyRoute}`)
        }
    }
}

if (errors.length) {
    process.stderr.write(`${errors.map((error) => `- ${error}`).join('\n')}\n`)
    process.exit(1)
}

process.stdout.write(
    `AI-ready пакет корректен: проверено 3 документа, найдено локальных маршрутов: ${routes.size}\n`,
)
