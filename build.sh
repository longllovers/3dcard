#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
export NODE_OPTIONS="${BUILD_NODE_OPTIONS:---max-old-space-size=1280}"
npm ci --include=dev --no-audit --no-fund
npm run build
echo "构建完成。执行 bash start.sh；之后重启无需重新安装或构建。"
