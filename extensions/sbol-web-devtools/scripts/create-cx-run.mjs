import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const [outputDir = ".", requestedId] = process.argv.slice(2);
const now = new Date();
const timestamp = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  .toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-");
const runId = requestedId ?? `${randomUUID()}-${timestamp}`;
if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(runId)) {
  throw new Error("Ожидается идентификатор прогона в формате <uuid>-YYYY-MM-DD_HH-MM-SS.");
}
const runs = path.resolve(outputDir, "cx-evals", "runs");
const runDir = path.join(runs, runId);
await mkdir(runs, { recursive: true });
await mkdir(runDir);
await mkdir(path.join(runDir, "screens"));
console.log(runDir);
