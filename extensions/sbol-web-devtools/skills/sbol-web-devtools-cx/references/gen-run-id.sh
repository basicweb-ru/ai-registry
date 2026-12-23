#!/usr/bin/env bash
# gen-run-id.sh — генератор run_id для cx-скилла
#
# Использование:
#   gen-run-id.sh <OUTPUT_DIR>
#
# Печатает в stdout путь к созданной папке (без trailing slash).
# Создаёт: $OUTPUT_DIR/cx-evals/runs/<uuid>-YYYY-MM-DD_HH-MM-SS/
#         $OUTPUT_DIR/cx-evals/runs/<uuid>-YYYY-MM-DD_HH-MM-SS/screens/
#
# OUTPUT_DIR — родительская директория для `cx-evals/` (соответствует
# полю `output_dir` входного контракта скилла cx). Дефолт — рабочая
# директория (передай `.` если дефолт не подходит).
#
# Exit codes:
#   0 — успех
#   1 — не указан OUTPUT_DIR
#   2 — не удалось создать папку
#   3 — ни один генератор UUID не доступен

set -euo pipefail

OUTPUT_DIR="${1:-}"

if [[ -z "$OUTPUT_DIR" ]]; then
  echo "Usage: $0 <OUTPUT_DIR>" >&2
  exit 1
fi

# --- 1. UUID ---
if command -v uuidgen >/dev/null 2>&1; then
  run_id="$(uuidgen | tr 'A-Z' 'a-z')"
elif command -v python3 >/dev/null 2>&1; then
  run_id="$(python3 -c 'import uuid; print(uuid.uuid4())')"
elif [[ -r /proc/sys/kernel/random/uuid ]]; then
  run_id="$(cat /proc/sys/kernel/random/uuid)"
elif command -v od >/dev/null 2>&1; then
  run_id="$(od -An -tx1 -N16 /dev/urandom | tr -d ' \n' | sed -E 's/(.{8})(.{4})(.{4})(.{4})(.{12})/\1-\2-\3-\4-\5/')"
else
  echo "Error: no UUID generator found (need uuidgen, python3, /proc/sys/kernel/random/uuid, or od)" >&2
  exit 3
fi

# --- 2. Дата и время ---
run_ts="$(date '+%Y-%m-%d_%H-%M-%S')"

# --- 3. Путь и создание папки ---
run_dir="${OUTPUT_DIR%/}/cx-evals/runs/${run_id}-${run_ts}"
if ! mkdir -p "${run_dir}/screens"; then
  echo "Error: failed to create directory ${run_dir}" >&2
  exit 2
fi

echo "${run_dir}"
