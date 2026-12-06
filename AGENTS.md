<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 部署仓库约定

- 此仓库是根目录开发项目的部署快照。用户明确要求发布时，才从开发根目录打包、检查并提交推送。
- 未明确要求上传 GitHub 时，禁止自动提交和推送；修复或打包不等于发布授权。
- 禁止提交 data/、密钥、public/uploads/、日志、node_modules/、.next/ 和测试产物。
- 保留 3005 端口、build.sh 默认 1280MB 堆、start.sh 默认 640MB 堆和 Next 单预渲染进程配置。
- 更新不得删除、覆盖或互拷生产数据库来解决兑换码问题；迁移必须先停止旧服务并备份数据。
- 保留 LICENSE 中的非商用声明与各资源独立第三方许可。
