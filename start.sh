#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-3005}"
export NODE_ENV=production
export DATA_DIR="${DATA_DIR:-$PWD/data}"
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=640}"
mkdir -p "$DATA_DIR" logs public/uploads/audio
if [ -f .server.pid ] && kill -0 "$(cat .server.pid)" 2>/dev/null; then
  echo "已有服务运行；更新请先 bash stop.sh，再执行 bash build.sh 和 bash start.sh。"
  exit 1
fi
if [ ! -f .next/BUILD_ID ]; then
  echo "未找到生产构建，先执行 bash build.sh。"
  exit 1
fi
if ! node -e "const D=require('better-sqlite3');const d=new D(':memory:');d.prepare('SELECT 1').get();d.close()"; then
  echo "原生依赖检查失败，请在本机 Linux 上执行 bash build.sh。"
  exit 1
fi
nohup node ./node_modules/next/dist/bin/next start -p "$PORT" -H 0.0.0.0 > logs/server.log 2>&1 &
pid=$!
echo "$pid" > .server.pid
for i in $(seq 1 30); do
  if ! kill -0 "$pid" 2>/dev/null; then
    rm -f .server.pid
    tail -n 30 logs/server.log
    exit 1
  fi
  if node -e "fetch('http://127.0.0.1:$PORT/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    echo "启动成功：http://127.0.0.1:$PORT（PID $pid）；日志 logs/server.log"
    echo "生成 CDK：npm run cdk:gen -- 20；停止：bash stop.sh"
    exit 0
  fi
  sleep 1
done
echo "健康检查超时；请检查 logs/server.log。仅停止本次启动进程 $pid。"
kill -TERM "$pid" 2>/dev/null || true
rm -f .server.pid
exit 1
