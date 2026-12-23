import {
    test,
    expect,
    scanA11y,
    formatA11yViolations,
    impactAtOrAbove,
    DEFAULT_A11Y_TAGS,
} from '@sbol/platform-playwright'
import type { A11yImpact } from '@sbol/platform-playwright'

/**
 * Универсальный a11y-тест: не привязан к конкретной странице.
 * Сканируемые URL приходят извне (скилл platform-a11y-test или запуск вручную):
 * A11Y_TARGET_URL — через запятую, например
 *   A11Y_TARGET_URL=http://localhost:4242/app,http://localhost:4242/app/nova npm run test:a11y
 * Без A11Y_TARGET_URL тест скипается, чтобы не давать ложный «зелёный» прогон.
 *
 * Прогон обязан быть последовательным (--workers=1 в скрипте test:a11y): несколько
 * Chromium одновременно грузят dev-сервер, тяжёлые DOM не успевают отрисоваться
 * и кейсы валятся на таймауте вместо реального скана.
 */

const IMPACTS: A11yImpact[] = ['minor', 'moderate', 'serious', 'critical']

const parseList = (value?: string): string[] =>
    (value ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)

const targets = parseList(process.env.A11Y_TARGET_URL)

const failOn = (process.env.A11Y_FAIL_ON ?? 'serious') as A11yImpact
if (!IMPACTS.includes(failOn)) {
    throw new Error(`A11Y_FAIL_ON=${failOn} — допустимо: ${IMPACTS.join('/')}`)
}

const readySelector = process.env.A11Y_READY_SELECTOR
const tags = parseList(process.env.A11Y_TAGS)
const settleMs = Number(process.env.A11Y_SETTLE_MS ?? 1500)
const timeoutMs = Number(process.env.A11Y_TIMEOUT_MS ?? 120_000)
const busyTimeoutMs = Number(process.env.A11Y_BUSY_TIMEOUT_MS ?? 15_000)
const idleMs = Number(process.env.A11Y_IDLE_MS ?? 1000)
const idleTimeoutMs = Number(process.env.A11Y_IDLE_TIMEOUT_MS ?? 15_000)

/**
 * Маркеры «страница ещё грузится». Ждём их исчезновения перед сканом: иначе axe
 * снимает состояние загрузки — набор нарушений от прогона к прогону не сходится,
 * а реальные проблемы страницы не видны.
 */
const busySelector = process.env.A11Y_BUSY_SELECTOR ?? [
    '[aria-busy="true"]',
    '[role="progressbar"]',
    '[class*="global-loader" i]',
    '[class*="spinner" i]',
    '[class*="shimmer" i]',
    '[class*="skeleton" i]',
].join(', ')

test.describe('Проверка доступности (A11y)', () => {
    if (!targets.length) {
        // test.skip(title) — зарегистрированный skip: виден в отчёте, но не даёт ложного прогона.
        test.skip('URL сканирования не задан — установите A11Y_TARGET_URL', () => {})
        return
    }

    for (const url of targets) {
        test(`Доступность страницы ${url}`, async ({ page }, testInfo) => {
            // Таймаут на кейс: загрузка тяжёлого SPA + инжект axe дороже дефолтных 30s.
            testInfo.setTimeout(timeoutMs)

            await page.goto(url, { waitUntil: 'domcontentloaded' })
            await page.waitForLoadState('load')

            // networkidle на dev-сервере не наступает (долгие соединения). Ждём либо явный
            // маркер отрисовки (A11Y_READY_SELECTOR), либо любой видимый текст в body —
            // иначе axe просканирует пустой скелет и нарушение не увидит.
            if (readySelector) {
                await page.waitForSelector(readySelector)
            } else {
                await page.waitForFunction(() => (document.body?.innerText ?? '').trim().length > 0)
            }

            // Индикаторы загрузки могут остаться надолго (например, безымянный спиннер
            // виджета). Ждём их исчезновения ограниченное время: персистентный лоадер
            // не должен вешать тест, но должен быть виден в логе как риск нестабильности.
            try {
                await page.waitForSelector(busySelector, { state: 'detached', timeout: busyTimeoutMs })
            } catch {
                console.log(`[a11y][warn] ${url}: через ${busyTimeoutMs}ms остались индикаторы загрузки — скан мог сняться в состоянии загрузки, перепроверь результат повторным прогоном`)
            }

            // Гидратация SPA и ленивые модули (Region, виджеты, шрифты) дорисовываются
            // и после исчезновения индикаторов. Ждём, что DOM «успокоился»: idleMs без
            // мутаций. Это надёжнее одной фиксированной паузы — без него скан часто
            // снимает половину страницы, и набор нарушений гуляет от прогона к прогону.
            try {
                await page.waitForFunction(
                    (quietMs: number) => {
                        const w = window as Window & { __a11yLastMutation?: number; __a11yObserver?: MutationObserver }
                        if (w.__a11yLastMutation === undefined) {
                            w.__a11yLastMutation = Date.now()
                            w.__a11yObserver = new MutationObserver(() => {
                                w.__a11yLastMutation = Date.now()
                            })
                            w.__a11yObserver.observe(document.body, {
                                childList: true,
                                subtree: true,
                                attributes: true,
                                characterData: true,
                            })
                        }
                        return Date.now() - w.__a11yLastMutation >= quietMs
                    },
                    idleMs,
                    { timeout: idleTimeoutMs }
                )
            } catch {
                console.log(`[a11y][warn] ${url}: DOM не успокоился за ${idleTimeoutMs}ms — страница продолжает перерисовываться, набор нарушений может быть нестабильным`)
            }

            // Нижняя граница ожидания: шрифты и анимации добираются после тишины DOM.
            // Для медленных страниц увеличь A11Y_SETTLE_MS или задай A11Y_READY_SELECTOR.
            await page.waitForTimeout(settleMs)

            const { violations } = await scanA11y(page, {
                tags: tags.length ? tags : [...DEFAULT_A11Y_TAGS],
            })

            // Полный список — в лог (включая нарушения ниже порога), в отчете виден контекст.
            for (const violation of violations) {
                console.log(`[a11y] ${url} [${violation.impact ?? 'unknown'}] ${violation.id}: ${violation.helpUrl ?? violation.id}`)
            }

            // Падаем только на нарушениях >= порога (по умолчанию serious).
            const blocking = violations.filter((violation) => impactAtOrAbove(violation.impact, failOn))
            expect(blocking, formatA11yViolations(blocking)).toHaveLength(0)
        })
    }
})
