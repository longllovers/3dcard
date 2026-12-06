#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -f .server.pid ]; then echo "没有本项目的 PID 文件。"; exit 0; fi
pid=$(cat .server.pid)
if ! [[ "$pid" =~ ^[0-9]+$ ]]; then echo "无效 PID 文件，请检查。"; exit 1; fi
if ! kill -0 "$pid" 2>/dev/null; then rm -f .server.pid; echo "服务已停止。"; exit 0; fi
# A PID may be reused. Verify its directory and command before signalling.
actual_dir=$(readlink -f "/proc/$pid/cwd" || true)
command_line=$(tr '\0' ' ' < "/proc/$pid/cmdline" || true)
if [ "$actual_dir" != "$(pwd -P)" ] || ! [[ "$command_line" == *next-server* || "$command_line" == *next/dist/bin/next* ]]; then
  echo "PID $pid 不属于此目录的 Next.js 服务，拒绝停止。"
  exit 1
fi
kill -TERM "$pid"
for i in $(seq 1 15); do
  if ! kill -0 "$pid" 2>/dev/null; then rm -f .server.pid; echo "服务已停止。"; exit 0; fi
  sleep 1
done
if [ "$(readlink -f "/proc/$pid/cwd" || true)" = "$(pwd -P)" ]; then
  kill -KILL "$pid" 2>/dev/null || true
fi
rm -f .server.pid
echo "服务已停止。"
