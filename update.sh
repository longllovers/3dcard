#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "此目录不是 Git 克隆目录。请先按 README.md 完成首次克隆和数据迁移。"
  exit 1
fi
if [ "$(git branch --show-current)" != main ]; then
  echo "请在 main 分支更新。"
  exit 1
fi
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "服务器上有已跟踪文件的本地修改，请先检查 git status；不会覆盖这些修改。"
  exit 1
fi

# Fetch/merge failure leaves the existing service running. Fast-forward only:
# never reset local files or delete ignored persistent application data.
git fetch origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ]; then
  echo "已是最新版本；未停止或重建服务。"
  echo "如需重试构建：bash stop.sh && bash build.sh && bash start.sh"
  exit 0
fi
git merge --ff-only FETCH_HEAD
bash stop.sh
if ! bash build.sh; then
  echo "构建失败，服务已停止；data/ 与 public/uploads/ 未删除。"
  echo "修复构建错误后执行 bash build.sh，再执行 PORT=3005 bash start.sh。"
  exit 1
fi
PORT="${PORT:-3005}" bash start.sh
echo "更新完成：$(git rev-parse --short HEAD)"
