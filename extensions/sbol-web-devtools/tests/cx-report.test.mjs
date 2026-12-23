import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const packer = fileURLToPath(new URL("../scripts/pack_report.mjs", import.meta.url));
const example = new URL("../skills/sbol-web-devtools-cx/examples/cx-report.example.json", import.meta.url);

function build(t, report) {
  const dir = mkdtempSync(path.join(tmpdir(), "platform-cx-"));
  t.after(() => {
    for (const name of readdirSync(dir)) unlinkSync(path.join(dir, name));
    rmdirSync(dir);
  });
  writeFileSync(path.join(dir, "report.json"), JSON.stringify(report));
  const result = spawnSync(process.execPath, [packer, "--build", dir], { encoding: "utf8" });
  assert.ifError(result.error);
  const read = ext => readFileSync(path.join(dir, "report." + ext), "utf8");
  return { ...result, read, dir };
}

function complete() {
  const report = JSON.parse(readFileSync(example, "utf8"));
  report.meta.screens_captured = 0;
  return report;
}

function interrupted() {
  const report = complete();
  delete report.meta.pdlc;
  Object.assign(report.meta, {
    ledger_complete: false,
    stop_reason: "Соединение с браузером потеряно.",
    checked_steps: ["Открыть каталог"],
    unchecked_steps: ["Проверить корзину"],
  });
  report.issues = [];
  report.hypotheses = [];
  report.summary = { black: 0, red: 0, yellow: 0, green: 0, score: null };
  return report;
}

test("complete example and legacy findings alias retain the release decision", t => {
  const report = complete();
  for (const format of ["issues", "findings"]) {
    if (format === "findings") {
      report.findings = report.issues;
      delete report.issues;
    }
    const result = build(t, report);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.read("md"), /🔴 \*\*block\*\*/);
  }
});

test("a complete report must contain the findings, hypotheses, decision and supporting data", t => {
  for (const field of ["issues", "hypotheses", "summary", "meta.pdlc", "issues.0.evidence"]) {
    const report = complete();
    const keys = field.split(".");
    const last = keys.pop();
    delete keys.reduce((obj, key) => obj[key], report)[last];
    const result = build(t, report);
    assert.equal(result.status, 2, field);
    assert.deepEqual(readdirSync(result.dir), ["report.json"]);
  }
});

test("partial Markdown, HTML and MHTML preserve coverage with no release decision or global score", t => {
  const result = build(t, interrupted());
  assert.equal(result.status, 0, result.stderr);
  for (const ext of ["md", "html", "mhtml"]) {
    const contents = result.read(ext);
    for (const text of ["Соединение с браузером потеряно.", "Открыть каталог", "Проверить корзину", "Решение о выпуске не вынесено"]) {
      assert.ok(contents.includes(text), ext + " " + text);
    }
    assert.doesNotMatch(contents, /\/10|Не обнаружено\./);
  }
});

test("a complete run with zero findings can pass or explicitly request research only", t => {
  const report = complete();
  report.issues = [];
  report.hypotheses = [];
  report.summary = { black: 0, red: 0, yellow: 0, green: 0, score: 10 };
  report.meta.pdlc = { decision: "go", rationale: "Путь пройден." };
  assert.equal(build(t, report).status, 0);
  report.meta.pdlc = { decision: null, scope: "research_only", rationale: "Запрошен список наблюдений." };
  const result = build(t, report);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.read("md"), /Запрошен список наблюдений/);
});

test("an interruption before the first screen lists only the outstanding steps", t => {
  const report = interrupted();
  report.meta.checked_steps = [];
  const result = build(t, report);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.read("md"), /ни одного шага/);
  assert.ok(result.read("md").includes(report.meta.unchecked_steps[0]));
});

test("an interruption alone cannot pass or block release, and incomplete coverage is rejected", t => {
  for (const decision of ["go", "fix", "block", "stop"]) {
    const report = interrupted();
    report.meta.pdlc = { decision, rationale: report.meta.stop_reason, blockers: ["i-001"], stops: ["i-001"] };
    assert.equal(build(t, report).status, 2, decision);
  }
  const report = interrupted();
  report.meta.unchecked_steps = [];
  assert.equal(build(t, report).status, 2);
});

test("a confirmed product blocker survives a later interruption", t => {
  const report = complete();
  Object.assign(report.meta, interrupted().meta);
  report.summary.score = null;
  const result = build(t, report);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.read("md"), /🔴 \*\*block\*\*/);
  assert.ok(result.read("md").includes(report.meta.stop_reason));
  assert.ok(result.read("md").includes("i-002"));
  report.meta.pdlc.blockers = ["i-001"];
  assert.equal(build(t, report).status, 2);
});
