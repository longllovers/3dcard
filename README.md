# 3dcard · 星夜纸坊

自托管的 3D 互动贺卡网站。**未经作者书面授权，禁止商业使用**，包括销售源码、收费贺卡、销售兑换码、收费托管及商业营销。个人学习和非商业自托管请遵守 [LICENSE](LICENSE)；第三方字体、依赖等继续适用各自许可。

仓库：https://github.com/longllovers/3dcard

此仓库直接存放可部署源码，克隆后当前目录就是应用目录，不需要再进入 deploy_bundle。开发原项目仍在本地根目录；只有用户明确要求时才同步并推送此部署仓库。

## 当前版本 · 2026-12-06

- 12 款可选封面、54 款贴纸；月湾邮局、雪港灯塔、星野邮列车具有实际浮雕景深和实体纸框，列表缩略图与长按预览正面竖直展示、不倾斜，实际贺卡继续支持 3D 转动。
- 后九款封面缩略图完整显示，保留窄留白，取消悬停放大裁切；旧款素材和模板保留给已寄出的信。
- 7 款纸张；中文四款为手写·随性、楷体·秋鸿、连笔·飘逸、行楷·夏行楷。英文手写体保留；撤下的中文字体仍兼容旧信件。
- 桌面八封面、手机四圆窗；上滑换款，长按在窗口旁预览，双击进入选纸张。
- 两页贴纸、双指缩放旋转、贴纸悄悄话、手写签名、纸角翻页、完整贺卡旋转装信、火漆压印和拆信。
- 音乐渐入、定时收信、寄件箱、已读状态和星光回应。内置音乐、字体和图片均随仓库提供。
- 自定义上传照片、立体灯火小镇和寄信点亮房屋目前仅讨论过方案，**未包含在本版本**。

3D 动画在访问者浏览器执行。服务器负责文件、页面、音频上传、CDK 和 SQLite；不运行图片或音乐生成模型。

## 首次部署：全新服务器

先安装 Git、受支持的 Node.js LTS 和 npm。本项目 Next 引擎要求 Node.js >=20.9.0，建议使用仍在维护的兼容 LTS。原生 better-sqlite3 必须在 Linux 安装，不复制 Windows 的 node_modules。

```bash
# 路径按自己的服务器调整；目标 3dcard 目录应当尚不存在
cd /www/wwwroot
git clone https://github.com/longllovers/3dcard.git 3dcard
cd 3dcard
bash build.sh
PORT=3005 bash start.sh
npm run cdk:gen -- 20
```

保留 2 核 2GB 配置：build.sh 默认 Node 堆上限 1280MB，Next 预渲染工作进程 1 个；start.sh 默认运行堆上限 640MB，端口 3005。start.sh 只启动，不重复编译。构建期间建议停服务并预留系统内存/Swap，Node 堆上限不是进程总内存上限。

Nginx 继续反代 127.0.0.1:3005。上传音频最大 15MB，设置 client_max_body_size 16m 或更高；对 CDK、寄件箱等带 Cookie 接口不要配置公共缓存。HTTPS 在反向代理终止。

## 从旧 WinSCP 目录迁移：只做一次

**不要删除旧目录。不要用本地开发数据库覆盖服务器数据库。** 先克隆到新目录，停止旧服务，再备份并复制生产数据，最后启动新目录。以下路径是示例，务必替换成自己的绝对路径。

```bash
OLD_APP=/www/wwwroot/deploy_bundle
NEW_APP=/www/wwwroot/3dcard
OLD_DATA="$OLD_APP/data" # 如旧服务自定义 DATA_DIR，改为实际使用的绝对路径
BACKUP_DIR="${OLD_APP%/*}/3dcard-backup-$(date +%Y%m%d-%H%M%S)"

# NEW_APP 应是尚不存在的新目录；克隆失败就不要继续
git clone https://github.com/longllovers/3dcard.git "$NEW_APP"
test -f "$OLD_DATA/cards.db"
cd "$OLD_APP"
bash stop.sh

# 停服务后复制整个 data，包含隐藏密钥及可能存在的 WAL/SHM
mkdir -p "$BACKUP_DIR"
cp -a "$OLD_DATA" "$BACKUP_DIR/data"
cp -a "$OLD_DATA" "$NEW_APP/data"
if [ -d "$OLD_APP/public/uploads" ]; then
  cp -a "$OLD_APP/public/uploads" "$BACKUP_DIR/uploads"
  cp -a "$OLD_APP/public/uploads" "$NEW_APP/public/uploads"
fi

# 如使用 .env.production/.env.local，自行检查后复制到新目录；不要上传 Git
cd "$NEW_APP"
bash build.sh
PORT=3005 bash start.sh
npm run cdk:gen -- --list
```

命令应逐段执行，任何报错先处理，不继续迁移。旧进程若由其他管理器启动，先用原管理器停服；不要让新旧服务同时使用同一生产数据。新目录默认使用自己的 data/，以后 CDK 脚本和服务保持相同数据目录。保留旧目录和备份，验证收信链接、CDK、上传音乐后再安排后续清理。

若 Nginx 有指向旧目录的静态文件 alias/root、systemd 工作目录或外部监控脚本，需要一起改到新目录；单纯反代 3005 的配置可继续使用。

## 以后更新：不再删除、重新上传目录

本地开发完成后，只有明确要求上传 GitHub 才会发布新提交。服务器随后执行：

```bash
cd /www/wwwroot/3dcard
PORT=3005 bash update.sh
```

update.sh 检查 main 分支及已跟踪文件的本地修改，再拉取 origin/main，只接受快进更新。有新提交才停服务、在 Linux 安装和编译、重启；没有新提交不重启。网络或拉取失败时原服务继续运行。data/、public/uploads/、日志、环境配置和构建产物不纳入 Git，不会由此脚本清理。

这是有编译停机时间的更新流程。若构建失败，服务保持停止，检查报错并运行 bash build.sh、PORT=3005 bash start.sh 重试；当前没有自动回滚承诺。不要用 git clean -fdx 或删除项目目录“解决更新问题”，它们可能删除服务器数据。

也可以手动执行（任一步失败先处理，不继续）：

```bash
git pull --ff-only origin main
bash stop.sh
bash build.sh
PORT=3005 bash start.sh
```

## 运行与数据

```bash
bash stop.sh                 # 只停止本项目 PID
PORT=3005 bash start.sh      # 启动现有生产构建
npm run cdk:gen -- 1         # 生成一枚兑换码
npm run cdk:gen -- --list    # 查看最近状态
tail -n 80 logs/server.log
curl -fsS http://127.0.0.1:3005/api/health
```

持久化内容：data/cards.db、data/.cdk_secret、public/uploads/，以及自行配置的环境文件。SQLite 使用 WAL：在线备份使用 SQLite backup API；普通文件复制应先停服务，再复制完整 data/。设置 DATA_DIR 时，服务与 CDK 脚本必须指向同一个绝对目录；本地码和服务器码不会自动同步。

## 测试与素材许可

生产服务器不需要安装 Playwright 浏览器。回归脚本会生成专用测试 CDK/信件，部分还上传测试音频，应只在测试环境运行。

```bash
npm run test:cover-relief -- --assets-only
# 完整交互检查需要启动测试服务并安装 Playwright Chromium / WebKit
npm run test:cover-relief
npm run test:cover-gallery
npm run test:cover-preview
npm run test:writing-fonts
npm run test:mobile-reading
```

电脑、iPhone/安卓 Chromium 模拟和 WebKit 收信交接已在本机验证。Bash 脚本进行语法和模拟更新检查；未在你的实际 Linux 服务器执行。浏览器模拟不替代 iPhone Safari/微信和安卓真机验收。

字体保留 OFL/作者声明与来源记录，位于 public/assets/fonts/kaishu/；按需加载本地 WOFF2 分片。字体独立许可允许的用途不因本项目非商用许可而被撤销。其他静态素材来源见各 assets 子目录的 source.json/sources.json。/assets 使用长期缓存，替换内容应换版本路径或文件名。
