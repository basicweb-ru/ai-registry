#!/usr/bin/env node
/**
 * pack_report — CLI-скрипт для сборки самодостаточного CX-отчёта.
 *
 * Использование:
 *   node pack_report.mjs --build <run_dir> [--no-html] [--no-mhtml]
 *
 * Читает <run_dir>/report.json + <run_dir>/screens/*.png,
 * генерирует <run_dir>/report.md, report.html (base64 inline) и report.mhtml
 * (MIME/Multipart, картинки по cid:).
 *
 * Без внешних зависимостей (чистый Node). Не выполняет сетевых запросов,
 * не отправляет данные наружу.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

// ---------- утилиты ----------
async function fileExists(p) { try { await fs.access(p); return true; } catch { return false; } }
function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

// Валидация контракта report.json (схема sbol-web-devtools-cx-скилла). Возвращает строку-ошибку или null.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}$/;
const SEVERITY_SET = new Set(["black", "red", "yellow", "green"]);
const CLAIM_TYPE_SET = new Set(["visible", "sequence", "absence", "late", "duplicate", "prefill", "timing"]);
const PDLC_SET = new Set(["go", "fix", "block", "stop"]);
const SUMMARY_FREESTYLE = new Set(["pdld", "pdld_summary", "go_fix_block", "completed_steps", "failed_steps", "partial_steps", "total_steps", "completion_rate", "notes"]);
function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isTextList(value) {
  return Array.isArray(value) && value.every(hasText);
}

function validateOutcome({ meta, hypotheses, summary }, issues) {
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
    return "report.json: нужен объект summary со счётчиками находок.";
  }
  for (const severity of SEVERITY_SET) {
    const count = issues.filter(issue => issue.severity === severity).length;
    if (summary[severity] !== count) return `report.json: summary.${severity} должен равняться числу находок (${count}).`;
  }
  if (summary.hypotheses_count !== undefined && summary.hypotheses_count !== hypotheses.length) {
    return "report.json: summary.hypotheses_count расходится с hypotheses.";
  }
  if (meta.ledger_complete) {
    if (!Number.isFinite(summary.score) || summary.score < 0 || summary.score > 10) {
      return "report.json: для полного прогона нужен summary.score от 0 до 10.";
    }
  } else {
    if (!hasText(meta.stop_reason) || !isTextList(meta.checked_steps) ||
        !isTextList(meta.unchecked_steps) || !meta.unchecked_steps.length) {
      return "report.json: неполный прогон требует meta.stop_reason, meta.checked_steps и непустой meta.unchecked_steps.";
    }
    if (summary.score != null) return "report.json: для неполного прогона оставь summary.score пустым (null).";
    if (meta.pdlc === undefined && !summary.black && !summary.red && summary.yellow < 3) return null;
  }

  const gate = meta.pdlc;
  if (!gate || !hasText(gate.rationale)) return "report.json: нужны meta.pdlc.decision и обоснование meta.pdlc.rationale.";
  if (gate.decision === null && gate.scope === "research_only") return null;
  if (summary.black && gate.decision !== "stop") return "report.json: подтверждённая чёрная находка требует решения stop.";
  if (!summary.black && summary.red && gate.decision !== "block") return "report.json: подтверждённая красная находка требует решения block.";
  if (!summary.black && !summary.red && summary.yellow >= 3 && gate.decision !== "fix") {
    return "report.json: три или более жёлтых находки требуют решения fix.";
  }
  if (gate.decision === null && !meta.ledger_complete) return null;
  if (!PDLC_SET.has(gate.decision)) return "report.json: недопустимое meta.pdlc.decision.";
  if (gate.decision === "go" && (!meta.ledger_complete || summary.red || summary.black)) {
    return "report.json: go требует полного прогона без красных и чёрных находок.";
  }
  if (gate.decision === "fix" && !issues.some(issue => issue.severity !== "green")) {
    return "report.json: решение fix требует подтверждённой продуктовой находки.";
  }
  if (gate.decision === "block" || gate.decision === "stop") {
    const isBlock = gate.decision === "block";
    const references = isBlock ? gate.blockers : gate.stops;
    const severity = isBlock ? "red" : "black";
    const eligible = new Set(issues.filter(issue => issue.severity === severity).map(issue => issue.id));
    if (!isTextList(references) || !references.length || !references.every(id => eligible.has(id))) {
      return `report.json: решение ${gate.decision} требует ссылок на подтверждённые находки уровня ${severity}.`;
    }
  }
  return null;
}

function validateReportContract(report) {
  if (typeof report !== "object" || report === null || Array.isArray(report)) {
    return "report.json: корневой элемент должен быть объектом схемой sbol-web-devtools-cx-скилла (нет структуры).";
  }
  if (!report.meta || typeof report.meta !== "object") {
    return "report.json: отсутствует обязательный блок 'meta'.";
  }
  if (typeof report.meta.run_id !== "string" || !UUID_RE.test(report.meta.run_id)) {
    return `report.json: meta.run_id='${String(report.meta.run_id)}' не проходит regex <uuidv4>-YYYY-MM-DD_HH-MM-SS. Используй cx:init (слаг-имена вроде 'sberbank-person-ip-audit', 'run-1' запрещены).`;
  }
  if (typeof report.meta.ledger_complete !== "boolean") {
    return "report.json: обязательное поле meta.ledger_complete (true/false) отсутствует.";
  }
  if (typeof report.meta.profile !== "string" || !report.meta.profile) {
    return "report.json: обязательное поле meta.profile (например, 'banking-credit', 'retail-ecom', 'b2b-saas', 'universal') отсутствует.";
  }
  if (!Number.isInteger(report.meta.screens_captured) || report.meta.screens_captured < 0) {
    return "report.json: обязательное поле meta.screens_captured (число PNG в screens/) отсутствует или не число.";
  }
  // Не должно быть freestyle-полей верхнего уровня, несовместимых со схемой sbol-web-devtools-cx.
  // (пополняем по мере обнаружения агентских выдуманых отчётов)
  const freestyleKeys = [
    "audit_id", "navigation_path", "target_audience", "goal", "screens_limit",
    "screenshots_saved", "audit_timestamp", "positives", "scenario", "steps",
    "auditor", "blockers",
  ];
  const foundFreestyle = freestyleKeys.filter((k) => typeof report[k] !== "undefined");
  if (foundFreestyle.length) {
    return `report.json: обнаружены freestyle-поля [${foundFreestyle.join(", ")}]. Это НЕ схема sbol-web-devtools-cx-скилла. Используй блоки meta/issues/hypotheses/summary как в контракте (см. sbol-web-devtools-cx/SKILL.md → «Жёсткий контракт выхода» и prompts/06-report-shape.md).`;
  }
  // В summary — никаких pdld/completed_steps/failed_steps/total_steps/completion_rate и т.п.
  if (report.summary && typeof report.summary === "object") {
    const summaryFreestyle = [...SUMMARY_FREESTYLE].filter((k) => typeof report.summary[k] !== "undefined");
    if (summaryFreestyle.length) {
      return `report.json: в summary обнаружены freestyle-поля [${summaryFreestyle.join(", ")}]. Решение по запуску — в meta.pdlc.decision, а не в summary.pdld. Статусы шагов итерации — в meta.pdlc.conditions_for_release.`;
    }
  }
  const issues = report.issues === undefined ? report.findings : report.issues;
  if (!Array.isArray(issues)) {
    return "report.json: поле 'issues' (или 'findings') должно быть массивом.";
  }
  if (!Array.isArray(report.hypotheses) || !report.hypotheses.every(item => hasText(item) || hasText(item?.text))) {
    return "report.json: hypotheses должен быть массивом строк или объектов с текстом гипотезы.";
  }
  const issueIds = new Set();
  for (const [i, it] of issues.entries()) {
    if (!it || !hasText(it.title) || !hasText(it.text)) return `report.json: нужны issues[${i}].title и text.`;
    if (!SEVERITY_SET.has(it.severity)) {
      return `report.json: issues[${i}].severity='${it.severity}' — допустимы только black/red/yellow/green (не high/medium/low).`;
    }
    if (typeof it.id !== "string" || !/^i-\d{3}$/.test(it.id)) {
      return `report.json: issues[${i}].id='${it.id}' — должен быть формата 'i-NNN' (например i-001). Не 'issue-001'.`;
    }
    if (issueIds.has(it.id)) return `report.json: повторяется идентификатор ${it.id}.`;
    issueIds.add(it.id);
    if (!hasText(it.criterion)) {
      return `report.json: issues[${i}] отсутствует обязательное поле 'criterion' (например 'clarity.errors').`;
    }
    if (!Array.isArray(it.evidence) || !it.evidence.length) {
      return `report.json: issues[${i}].evidence должен быть массивом объектов {screen, quote}, а не строкой.`;
    }
    // evidence[].screen — СТРОГО число. Иначе отрисовка падает (текстом "screen screen_09.png").
    if (Array.isArray(it.evidence)) {
      for (const [j, ev] of it.evidence.entries()) {
        if (!ev || typeof ev !== "object") return `report.json: issues[${i}].evidence[${j}] должен быть объектом.`;
        if (typeof ev.screen !== "number" || !Number.isInteger(ev.screen) || ev.screen < 1) {
          return `report.json: issues[${i}].evidence[${j}].screen='${ev.screen}' — должен быть положительным целым числом (номер экрана), не строкой-именем файла.`;
        }
        if (!hasText(ev.quote)) {
          return `report.json: issues[${i}].evidence[${j}].quote должен быть строкой (цитата с экрана).`;
        }
      }
    }
    if (!CLAIM_TYPE_SET.has(it.claim_type)) {
      return `report.json: issues[${i}].claim_type='${it.claim_type}' — допустимы только ${[...CLAIM_TYPE_SET].join("/")}.`;
    }
    if (it.pre_evidence_verdict !== "eligible") {
      return `report.json: в issues[${i}] допустима только подтверждённая находка (eligible).`;
    }
    // defect_code — null или строка.
    if (it.defect_code !== null && !hasText(it.defect_code)) {
      return `report.json: issues[${i}].defect_code должен быть строкой (например, 'CP-19') или null.`;
    }
    // screens — массив чисел. steps — ЗАПРЕЩЕНО (это freestyle от старых отчётов).
    if (it.steps !== undefined) {
      return `report.json: issues[${i}] использует 'steps' (массив) — в схеме sbol-web-devtools-cx поле называется 'screens' (массив ЧИСЕЛ).`;
    }
    if (it.screens !== undefined && it.screens !== null) {
      if (!Array.isArray(it.screens)) {
        return `report.json: issues[${i}].screens должен быть массивом чисел, не строкой.`;
      }
      for (const [j, s] of it.screens.entries()) {
        if (typeof s !== "number" || !Number.isInteger(s) || s < 1) {
          return `report.json: issues[${i}].screens[${j}]='${s}' — должен быть положительным целым числом.`;
        }
      }
    }
    if (!isTextList(it.recommendations)) {
      return `report.json: issues[${i}].recommendations должен быть массивом строк (не 'recommendation' в ед.ч.).`;
    }
    // Запрет ошибок схемы: category вместо criterion, recommendation (ед.ч) вместо recommendations.
    if (it.category !== undefined) {
      return `report.json: issues[${i}] использует 'category' вместо 'criterion' (схема sbol-web-devtools-cx не предусматривает 'category').`;
    }
    if (it.recommendation !== undefined) {
      return `report.json: issues[${i}] использует 'recommendation' (ед.ч) вместо массива 'recommendations'.`;
    }
    // image/image_path/screenshot — запрещены в самой issue; привязка — только через evidence[].screen_image.
    for (const k of ["image", "image_path", "screenshot"]) {
      if (it[k] !== undefined) {
        return `report.json: issues[${i}].${k}='${String(it[k]).slice(0, 60)}' — привязка к скриншоту только через evidence[].screen_image, не через ${k}.`;
      }
    }
  }
  return validateOutcome(report, issues);
}

const REPORT_CSS = `
:root{--accent:#2563cc;--bg-inset:#eceef1;--bg-subtle:#f4f5f7;--bg-surface:#ffffff;--border:#e5e7eb;
  --c-error:#c0392b;--c-error-bg:#f9e9e7;--c-warn:#b1730c;--c-warn-bg:#f8efdd;--c-info:#6b727c;--c-success:#1f8a52;
  --text-primary:#1a1d21;--text-secondary:#585f68;--text-tertiary:#6b727c;
  --sans:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
  --mono:'JetBrains Mono',ui-monospace,'SF Mono',Menlo,monospace}
*{box-sizing:border-box}body{margin:0;background:var(--bg-subtle);font-family:var(--sans);color:var(--text-primary);line-height:1.55}
.report{max-width:960px;margin:0 auto;padding:28px 20px 80px}
h1{font-size:26px;letter-spacing:-.02em;margin:0 0 4px}h2{border-bottom:2px solid var(--text-primary);padding-bottom:5px;margin-top:34px;font-size:20px}
h3{font-size:16px;margin:14px 0 4px;display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.meta{color:var(--text-secondary);font-size:13px;margin:4px 0 12px}
.cover{background:var(--bg-surface);border:1px solid var(--border);border-radius:14px;padding:26px 24px}
.cover-num{font-family:var(--mono);font-size:64px;font-weight:800;letter-spacing:-.04em;line-height:1;color:#b3001b}
.pdlc{padding:14px 18px;border-radius:10px;font-weight:700;color:#fff;margin:10px 0}
.pdlc-go{background:#238636}.pdlc-fix{background:#bf8700}.pdlc-block{background:#cf222e}.pdlc-stop{background:#111}
table{border-collapse:collapse;margin:12px 0;background:var(--bg-surface)}th,td{border:1px solid var(--border);padding:7px 12px;text-align:left}
.finding{border:1px solid var(--border);border-left:6px solid #ccc;background:var(--bg-surface);padding:14px 16px;border-radius:10px;margin:14px 0}
.finding-red{border-left-color:var(--c-error)}.finding-yellow{border-left-color:var(--c-warn)}
.finding-black{border-left-color:#111}.finding-green{border-left-color:var(--c-success)}
.chip{padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600}
.chip-crit{color:var(--c-error);background:var(--c-error-bg)}.chip-mid{color:var(--c-warn);background:var(--c-warn-bg)}
.chip-info{color:var(--c-info);background:var(--bg-inset)}.chip-hyp{color:#8250df;background:#efe7fb}
code{background:#eff1f3;padding:1px 6px;border-radius:4px;font-family:var(--mono);font-size:12px}
.meta-criterion{color:var(--text-tertiary);font-size:12.5px;margin:6px 0}
img.screen{max-width:300px;border:1px solid var(--border);border-radius:8px;margin:8px 10px 4px 0;display:inline-block;vertical-align:top}
.recs{margin:10px 0 0;padding-left:20px}
.ev{font-size:12.5px;font-family:var(--mono);color:var(--text-secondary)}`;

function sevChip(s) {
  const k = (s || "").toLowerCase();
  const label = { black: "🖤 Стоп-кран", red: "🔴 Критично", yellow: "🟡 Средне", green: "🟢 Инфо", hypothesis: "❓ Гипотеза" }[k] || esc(s);
  const cls = { black: "chip-crit", red: "chip-crit", yellow: "chip-mid", green: "chip-info", hypothesis: "chip-hyp" }[k] || "chip-info";
  return `<span class="chip ${cls}">${label}</span>`;
}

// Рендер гипотезы в HTML. Поддерживает оба контракта:
//  - строка: legacy, до v1.5.3
//  - объект: {id, title, text, drop_reason, pre_evidence_verdict, screens}
function renderHypothesisHtml(it, idx) {
  if (typeof it === "string") {
    // legacy: массив строк → рендерим как простую карточку
    const id = `h-${String(idx + 1).padStart(3, "0")}`;
    return `<div class="finding finding-yellow"><h3>${esc(id)} ${sevChip("hypothesis")}</h3><p>${esc(it)}</p></div>`;
  }
  // объект: новый контракт
  const id = esc(it.id || `h-${String(idx + 1).padStart(3, "0")}`);
  const title = it.title ? ` ${esc(it.title)}` : "";
  const meta = esc(it.drop_reason || it.pre_evidence_verdict || "");
  return `<div class="finding finding-yellow"><h3>${id}${sevChip("hypothesis")}${title}</h3><p>${esc(it.text || "")}</p><p class="meta-criterion">${meta}</p></div>`;
}

// То же для Markdown
function renderHypothesisMd(it, idx) {
  if (typeof it === "string") {
    const id = `h-${String(idx + 1).padStart(3, "0")}`;
    return [`### ${id}. Гипотеза`, ``, `${it}`, ``].join("\n");
  }
  const id = it.id || `h-${String(idx + 1).padStart(3, "0")}`;
  const lines = [`### ${id}. ${it.title || ""}`, ``];
  if (it.text) lines.push(`${it.text}`, ``);
  const meta = it.drop_reason || it.pre_evidence_verdict;
  if (meta) lines.push(`_${meta}_`, ``);
  return lines.join("\n");
}

function findScreen(evidence, screens) {
  // Сопоставить evidence со скриншотом: по screen_image (если есть) ИЛИ по номеру экрана.
  const img = evidence && evidence.screen_image;
  if (img) {
    const cid = path.basename(img);
    if (screens[cid]) return cid;
  }
  const n = evidence && (evidence.screen ?? evidence.screen_index);
  if (n != null) {
    // ищем screen_0N, screen_N, screen_N.png, и т.п.
    const nz = String(n).padStart(2, "0");
    const names = [`screen_${nz}.png`, `screen_${n}.png`, `screen_0${n}.png`];
    for (const nm of names) if (screens[nm]) return nm;
    // любое имя, содержащее screen_<n>
    const re = new RegExp(`^screen(_|-)?0?${n}\\b`, "i");
    const hit = Object.keys(screens).find((k) => re.test(k));
    if (hit) return hit;
  }
  return null;
}

function evidenceHtml(evidence, screens) {
  if (!Array.isArray(evidence) || !evidence.length) return "";
  let out = '<div class="ev">';
  for (const e of evidence) {
    const n = (e && (e.screen ?? e.screen_index)) ?? "";
    const q = esc(e && e.quote);
    const cid = findScreen(e, screens);
    if (cid) {
      out += `<div><img class="screen" src="data:${screens[cid].contentType};base64,${screens[cid].b64}" alt="screen ${esc(n)}"><br><code>screen ${n}: «${q}»</code></div>`;
    } else {
      out += `<div><code>screen ${n}: «${q}»</code></div>`;
    }
  }
  out += "</div>";
  return out;
}

async function loadScreens(runDir) {
  const screensDir = path.join(runDir, "screens");
  const screens = {};
  try {
    const list = await fs.readdir(screensDir);
    for (const f of list) {
      if (!/\.(png|jpe?g)$/i.test(f)) continue;
      const full = path.join(screensDir, f);
      if (!(await fs.stat(full)).isFile()) continue;
      const buf = await fs.readFile(full);
      screens[f] = {
        contentType: f.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg",
        b64: buf.toString("base64"),
      };
    }
  } catch { /* нет папки screens — ok */ }
  return screens;
}

function renderReportHtml(report, screens, screensMismatch) {
  const meta = report.meta || {};
  const issues = report.issues || report.findings || [];
  const hypotheses = report.hypotheses || [];
  const summary = report.summary || {};
  const score = summary.score != null ? String(summary.score) : "—";

  let h = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'; script-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>CX-отчёт: ${esc(meta.title || meta.objective || "CX")} · ${esc(meta.run_id || "")}</title><style>${REPORT_CSS}</style></head><body><div class="report">`;

  h += `<section class="cover"><h1>CX-отчёт: ${esc(meta.title || meta.objective || "CX")}</h1>`;
  h += `<p class="meta">Профиль: ${esc(meta.profile || "—")} · Тип: ${esc(meta.journey_type || "—")} · URL: ${esc(meta.url || "—")} · Run: ${esc(meta.run_id || "—")}</p>`;
  if (meta.ledger_complete) {
    h += `<div class="cover-num">${esc(score)}<span style="font-size:30px;color:#585f68">/10</span></div>`;
  } else {
    h += `<h2>Неполный прогон</h2><p>${esc(meta.stop_reason)}</p>`;
    h += `<p>Проверено: ${esc(meta.checked_steps.join("; ") || "ни одного шага")}.</p>`;
    h += `<p>Осталось проверить: ${esc(meta.unchecked_steps.join("; "))}.</p>`;
  }
  h += "</section>";

  if (screensMismatch) {
    h += `<div class="finding finding-red" style="border-left-color:#c0392b;background:#fdf3f2"><h3>⚠️ Несоответствие screens_captured</h3><p>${esc(screensMismatch.note)}</p><p class="meta-criterion">declared=${esc(screensMismatch.declared)} · actual=${esc(screensMismatch.actual)} (использовано в отчёте)</p></div>`;
  }

  const pdlc = meta.pdlc || {};
  if (pdlc.decision) {
    const emoji = { go: "🟢", fix: "🟡", block: "🔴", stop: "🖤" }[pdlc.decision] || "";
    h += `<h2>Решение по запуску</h2><p class="pdlc pdlc-${esc(pdlc.decision)}">${emoji} ${esc(pdlc.decision)} — ${esc(pdlc.rationale || "")}</p>`;
    if (Array.isArray(pdlc.blockers) && pdlc.blockers.length) h += `<p class="meta"><b>Блокеры:</b> ${esc(pdlc.blockers.join(", "))}</p>`;
    if (Array.isArray(pdlc.stops) && pdlc.stops.length) h += `<p class="meta"><b>Стоп-краны:</b> ${esc(pdlc.stops.join(", "))}</p>`;
  }

  if (!pdlc.decision) h += `<p>Решение о выпуске не вынесено. ${esc(pdlc.rationale || "")}</p>`;

  h += `<h2>Сводка</h2><table><tr><th>Severity</th><th>Кол-во</th></tr>
<tr><td>🖤 Стоп-кран</td><td>${Number(summary.black ?? 0)}</td></tr>
<tr><td>🔴 Критично</td><td>${Number(summary.red ?? 0)}</td></tr>
<tr><td>🟡 Средне</td><td>${Number(summary.yellow ?? 0)}</td></tr>
<tr><td>🟢 Инфо</td><td>${Number(summary.green ?? 0)}</td></tr>
<tr><td>❓ Гипотезы</td><td>${Number(summary.hypotheses_count ?? hypotheses.length)}</td></tr></table>`;
  if (meta.ledger_complete) h += `<p><b>Score:</b> ${esc(score)}/10 — ${esc(summary.score_interpretation || "")}</p>`;

  const zoneOrder = ["black", "red", "yellow", "green"];
  const zoneTitle = { black: "Стоп-краны (black)", red: "Критические (red)", yellow: "Средние (yellow)", green: "Информационные (green)" };
  for (const z of zoneOrder) {
    const list = issues.filter((it) => (it.severity || "").toLowerCase() === z);
    if (!meta.ledger_complete && !list.length) continue;
    h += `<h2>${zoneTitle[z]}</h2>`;
    if (!list.length) { h += `<p class="meta">Не обнаружено.</p>`; continue; }
    for (const it of list) {
      const cls = z === "green" ? "finding-green" : `finding-${z}`;
      h += `<div class="finding ${cls}"><h3>${esc(it.id || "")}. ${esc(it.title || "")} ${sevChip(z)}${it.defect_code ? `<code>${esc(it.defect_code)}</code>` : ""}</h3>`;
      h += `<p>${esc(it.text || "")}</p>`;
      h += `<p class="meta-criterion">criterion: ${esc(it.criterion || "—")} · claim_type: ${esc(it.claim_type || "—")} · screens: ${Array.isArray(it.screens) ? esc(it.screens.join(", ")) : "—"}</p>`;
      h += evidenceHtml(it.evidence, screens);
      if (Array.isArray(it.recommendations) && it.recommendations.length) {
        h += `<ul class="recs">` + it.recommendations.map((r) => `<li>${esc(r)}</li>`).join("") + `</ul>`;
      }
      h += `</div>`;
    }
  }

  if (hypotheses.length) {
    h += `<h2>Гипотезы</h2>`;
    hypotheses.forEach((it, idx) => {
      h += renderHypothesisHtml(it, idx);
    });
  }

  h += `<h2>Профиль и методология</h2><div class="finding"><p class="meta">Профиль: ${esc(meta.profile || "—")} · 5 универсальных + 4 условных блока · 4-зонная severity. Screens captured: ${esc(meta.screens_captured ?? "—")}${meta.ledger_complete === false ? " · ledger неполный" : ""}.</p></div>`;
  h += `<p class="meta" style="margin-top:24px;text-align:center;font-size:12px">Сгенерировано gigacode-skill-sbol-web-devtools-cx (pack_report). Самодостаточно: картинки встроены base64.</p>`;
  h += `</div></body></html>`;

  return h;
}

async function buildReportMhtml(runDir, htmlBody, screens) {
  const names = Object.keys(screens);
  for (const name of names) {
    htmlBody = htmlBody.split(`data:${screens[name].contentType};base64,${screens[name].b64}`).join(`cid:${name}`);
  }
  const boundary = "----=_CX_Part_0";
  let m = `MIME-Version: 1.0\nContent-Type: multipart/related; boundary="${boundary}"\n\n`;
  m += `--${boundary}\nContent-Location: report.html\nContent-Type: text/html; charset=utf-8\nContent-Transfer-Encoding: 8bit\n\n${htmlBody}\n\n`;
  for (const name of names) {
    m += `--${boundary}\nContent-Type: ${screens[name].contentType}\nContent-Transfer-Encoding: base64\nContent-ID: <${name}>\nContent-Location: screens/${name}\n\n${screens[name].b64}\n\n`;
  }
  m += `--${boundary}--\n`;
  const mhtmlPath = path.join(runDir, "report.mhtml");
  await fs.writeFile(mhtmlPath, m, "utf-8");
  return mhtmlPath;
}

function mdEvidence(evidence, screens) {
  if (!Array.isArray(evidence) || !evidence.length) return "";
  const lines = [];
  for (const e of evidence) {
    const n = (e && (e.screen ?? e.screen_index)) ?? "";
    const q = esc(e && e.quote);
    const cid = findScreen(e, screens);
    if (cid) {
      lines.push(`- screen ${n}: «${q}» ![screen ${n}](screens/${cid})`);
    } else {
      lines.push(`- screen ${n}: «${q}»`);
    }
  }
  return lines.join("\n");
}

async function buildReportMd(report, screens, screensMismatch) {
  const meta = report.meta || {};
  const issues = report.issues || report.findings || [];
  const hypotheses = report.hypotheses || [];
  const summary = report.summary || {};
  const score = summary.score != null ? String(summary.score) : "—";
  const lines = [];
  lines.push(`# CX-отчёт: ${meta.title || meta.objective || "CX"}`);
  lines.push(``);
  lines.push(`**Сценарий:** ${meta.journey_type || "—"} · **Аудитория:** ${meta.audience || "—"} · **Профиль:** ${meta.profile || "—"}`);
  lines.push(`**URL:** ${meta.url || "—"} · **Run:** ${meta.run_id || "—"} · **Снято экранов:** ${meta.screens_captured ?? "—"} · **Ledger полон:** ${meta.ledger_complete === false ? "нет" : "да"}`);
  lines.push(``);

  if (!meta.ledger_complete) {
    lines.push("## Неполный прогон", "", esc(meta.stop_reason), "",
      `Проверено: ${esc(meta.checked_steps.join("; ") || "ни одного шага")}.`, "",
      `Осталось проверить: ${esc(meta.unchecked_steps.join("; "))}.`, "");
  }

  if (screensMismatch) {
    lines.push(`> ⚠️ **Несоответствие screens_captured:** ${screensMismatch.note}`, ``);
    lines.push(`> (declared=${screensMismatch.declared}, actual=${screensMismatch.actual} — в отчёте использовано actual)`, ``);
  }

  const pdlc = meta.pdlc || {};
  if (pdlc.decision) {
    const emoji = { go: "🟢", fix: "🟡", block: "🔴", stop: "🖤" }[pdlc.decision] || "";
    lines.push(`## Решение по запуску`);
    lines.push(``);
    lines.push(`${emoji} **${pdlc.decision}** — ${pdlc.rationale || ""}`);
    if (Array.isArray(pdlc.blockers) && pdlc.blockers.length) lines.push(``, `**Блокеры:** ${pdlc.blockers.join(", ")}`);
    if (Array.isArray(pdlc.stops) && pdlc.stops.length) lines.push(``, `**Стоп-краны:** ${pdlc.stops.join(", ")}`);
    lines.push(``);
  }

  if (!pdlc.decision) lines.push(`Решение о выпуске не вынесено. ${esc(pdlc.rationale || "")}`.trimEnd(), "");
  lines.push(`## Сводка`, ``);
  lines.push(`| Severity | Кол-во |`);
  lines.push(`|---|---|`);
  lines.push(`| 🖤 Стоп-кран | ${Number(summary.black ?? 0)} |`);
  lines.push(`| 🔴 Критично | ${Number(summary.red ?? 0)} |`);
  lines.push(`| 🟡 Средне | ${Number(summary.yellow ?? 0)} |`);
  lines.push(`| 🟢 Инфо | ${Number(summary.green ?? 0)} |`);
  lines.push(`| ❓ Гипотезы | ${Number(summary.hypotheses_count ?? hypotheses.length)} |`);
  lines.push(``);
  if (meta.ledger_complete) lines.push(`**Score:** ${score}/10 — ${summary.score_interpretation || ""}`, ``);

  const zoneOrder = ["black", "red", "yellow", "green"];
  const zoneTitle = { black: "Стоп-краны (black)", red: "Критические находки (red)", yellow: "Средние находки (yellow)", green: "Информационные находки (green)" };
  for (const z of zoneOrder) {
    const list = issues.filter((it) => (it.severity || "").toLowerCase() === z);
    if (!meta.ledger_complete && !list.length) continue;
    lines.push(`## ${zoneTitle[z]}`, ``);
    if (!list.length) { lines.push(`Не обнаружено.`, ``); continue; }
    for (const it of list) {
      lines.push(`### ${it.id || ""}. ${it.title || ""}${it.defect_code ? ` [${esc(it.defect_code)}]` : ""}`, ``);
      lines.push(`${it.text || ""}`, ``);
      lines.push(`**Критерий:** ${esc(it.criterion || "—")} · **Claim type:** ${esc(it.claim_type || "—")} · **Экраны:** ${Array.isArray(it.screens) ? it.screens.join(", ") : "—"}`, ``);
      const ev = mdEvidence(it.evidence, screens);
      if (ev) lines.push(`**Улики:**`, ev, ``);
      if (Array.isArray(it.recommendations) && it.recommendations.length) {
        lines.push(`**Рекомендации:**`, ``);
        it.recommendations.forEach((r) => lines.push(`1. ${r}`));
        lines.push(``);
      }
    }
  }

  if (hypotheses.length) {
    lines.push(`## Гипотезы`, ``);
    hypotheses.forEach((it, idx) => {
      lines.push(renderHypothesisMd(it, idx));
    });
  }

  lines.push(`## Профиль и методология`, ``);
  lines.push(`Профиль: ${meta.profile || "—"} · 5 универсальных + 4 условных блока · 4-зонная severity.`);
  lines.push(`Скриншоты в папке screens/: ${Object.keys(screens).length}.`, ``);
  lines.push(`_Пакет собран pack_report (gigacode-skill-sbol-web-devtools-cx)._\n`);

  return lines.join("\n");
}

async function doBuild(runDir, options) {
  const reportPath = path.join(runDir, "report.json");
  if (!(await fileExists(reportPath))) return { error: `не найден report.json в ${runDir}` };
  let report;
  try { report = JSON.parse(await fs.readFile(reportPath, "utf-8")); } catch (e) { return { error: `report.json не JSON: ${e.message}` }; }

  // Жёсткая валидация контракта перед сборкой. Если report.json не соответствует
  // схеме sbol-web-devtools-cx-скилла (например, freestyle-отчёт с полями audit_id/navigation_path,
  // severity=high/medium/low вместо red/yellow/green/black) — НЕ собираем,
  // а сообщаем об ошибке, чтобы агент исправил, а не выдавал сломанный отчёт.
  const contractError = validateReportContract(report);
  if (contractError) {
    return { error: contractError };
  }

  const screens = await loadScreens(runDir);
  const realScreenCount = Object.keys(screens).length;
  const declaredScreenCount = Number(report.meta?.screens_captured ?? 0);

  // Валидация: meta.screens_captured должно совпадать с числом файлов в screens/
  let screensMismatch = null;
  if (declaredScreenCount !== realScreenCount) {
    screensMismatch = {
      declared: declaredScreenCount,
      actual: realScreenCount,
      note: declaredScreenCount > realScreenCount
        ? `В report.json заявлено ${declaredScreenCount} экранов, но в screens/ найдено ${realScreenCount}. Проверьте, что агент корректно вызывал take_screenshot с параметром filePath.`
        : `В screens/ найдено ${realScreenCount} файлов, но в report.json заявлено ${declaredScreenCount}. Возможно, агенту не удалось инкрементировать счётчик при записи.`,
    };
    // Подменяем в копии report (НЕ трогаем report.json на диске) на реальное число,
    // чтобы шапка отчёта не врала.
    report = JSON.parse(JSON.stringify(report));
    report.meta = report.meta || {};
    report.meta.screens_captured = realScreenCount;
    console.error(`[pack_report] WARNING: ${screensMismatch.note}`);
  }

  const files = [];
  if (!options["no-html"] || !options["no-mhtml"]) {
    const html = renderReportHtml(report, screens, screensMismatch);
    if (!options["no-html"]) {
      const htmlPath = path.join(runDir, "report.html");
      await fs.writeFile(htmlPath, html, "utf-8");
      files.push(htmlPath);
    }
    if (!options["no-mhtml"]) files.push(await buildReportMhtml(runDir, html, screens));
  }
  const mdPath = path.join(runDir, "report.md");
  const mdText = await buildReportMd(report, screens, screensMismatch);
  await fs.writeFile(mdPath, mdText, "utf-8");
  return { files: [mdPath, ...files], screenshots: realScreenCount, mismatch: screensMismatch };
}

function printResult(r) {
  console.log("pack_report OK");
  for (const file of r.files) console.log(`- ${path.basename(file)}: ${file}`);
  console.log(`- скриншотов: ${r.screenshots}`);
  if (r.mismatch) {
    console.log(`\n⚠️  screens_captured в report.json был ${r.mismatch.declared}, в screens/ найдено ${r.mismatch.actual} — использовано ${r.mismatch.actual}.`);
  }
}

// ---------- CLI entrypoint ----------
const { values } = parseArgs({ options: {
  build: { type: "string" },
  "no-html": { type: "boolean" },
  "no-mhtml": { type: "boolean" },
} });
if (values.build) {
  doBuild(values.build, values).then((r) => {
    if (r.error) { console.error(`ERROR: ${r.error}`); process.exit(2); }
    printResult(r);
    process.exit(0);
  }).catch((e) => { console.error(`ERROR: ${e && e.stack || e}`); process.exit(2); });
} else {
  console.error("Usage: node pack_report.mjs --build <run_dir> [--no-html] [--no-mhtml]");
  process.exit(1);
}
