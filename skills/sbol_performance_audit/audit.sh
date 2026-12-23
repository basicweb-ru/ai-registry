#!/usr/bin/env bash
# SBOL Performance Audit — автоматический аудит через DevTools MCP
# usage: ./audit.sh [путь_страницы] [порт] [--headless]

set -euo pipefail

PAGE="${1:-region.operations}"
PORT="${2:-4242}"
HEADLESS="${3:-}"
URL="http://localhost:${PORT}/${PAGE}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
REPORT_DIR="./reports/perf-${TIMESTAMP}"

mkdir -p "$REPORT_DIR"

echo "=== SBOL Performance Audit ==="
echo "URL:  $URL"
echo "Date: $(date)"
echo "Headless: ${HEADLESS:+"(enabled)"}"
echo ""

# 1. Очистка порта
echo "🔧 Очистка порта ${PORT}..."
lsof -ti :"${PORT}" 2>/dev/null | xargs kill -9 2>/dev/null || true
echo "   Порт ${PORT} свободен."

# 2. Запуск сервера
echo "🚀 Запуск dev-сервера..."
npm start &
SERVER_PID=$!
sleep 5  # ждём HMR подключение

# 3-12. Выполняется через DevTools MCP (вручную или другим агентом)
echo ""
echo "📊 Сервер запущен. Переходим к браузерному аудиту."
echo "   Откройте: ${URL}"

if [[ "$HEADLESS" == "--headless" ]]; then
    echo "   🤖 Запуск в HEADLESS-режиме (без окна браузера)."
fi

echo "   После аудита остановите сервер: kill ${SERVER_PID}"
echo ""
echo "📁 Отчёт будет в: ${REPORT_DIR}/"

# Очистка при завершении
trap "kill ${SERVER_PID} 2>/dev/null || true" EXIT
