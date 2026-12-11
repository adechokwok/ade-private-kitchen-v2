# 阿德小厨房 v2（Ade Private Kitchen v2）

> 一张没有招牌的自家餐桌，只招待今晚推门而入的自己人。  
> 本仓库为**底层全面重构后的独立 v2 主线仓库**（与旧版 `ade-private-kitchen` 在代码、Git 历史、GHCR 容器镜像上完全隔离，支持随时独立部署与无损回滚）。

---

## 核心特性

### 1. 朋友端体验（`/`、`/invite/[token]`、`/order/[token]`）
- **暖纸杂志风故事首页（StoryHome）**：全屏首图、主厨个人形象照、类 iOS 横滑出品画册，支持「看厨房故事 ↓」与「开始点菜 →」自然衔接。
- **高效分类点菜页**：顶部吸顶大类胶囊 + 9 类标准忌口快筛 + 即时搜菜 + 「主厨推荐」Bento 招牌区（支持独立 TOP 1 排序）+ 菜品高清大图灯箱。
- **4 位开席日期暗号共享饭局**：点击「饭局暗号」输入 4 位开席月日（如 `0520`），首位输入自动建局、后续好友自动并入同一张共享菜单，支持实时同步、称呼确认及中途退出（仅剩一人时自动清理空局）。
- **实时厨房进度页（`/order/[token]`）**：5 阶段进度条（点单送达 → 饭局确认 → 正在买菜 → 厨房开火 → 开饭啦）、新进度强提醒、1:1 等比还原主厨推送的正式宴席菜单，支持一键保存高清 PNG。

### 2. 主厨工作台（`/chef`）
- **4 步主厨工作流**：
  1. **01 接单**：待确认饭局、共享饭局总览、主厨直接加减菜并代提交（方案 C）。
  2. **02 订单和采购**：按原配方精确汇总采购清单（不按人数错误倍乘）、自动单位归一（g/kg、ml/L）、家中库存扣减与耗材登记。
  3. **03 制作**：按已发布正式菜单倒排烹饪顺序、合并备菜清单、单菜计时器。
  4. **04 开饭**：强提醒通知开饭、归档与永久删除安全确认。
- **宴席编排器（18 套主题模板）**：
  - 涵盖温馨家宴、Fine Dining、宣纸手书、仿古宴帖、复古档案卡、食材图鉴、江南雅集、围炉夜话等 18 套模板。
  - **秒级字体切换**：内置 6 款开源书法字体 + 自定义字体上传，采用服务端内存缓存、强缓存 ETag 与后台 `document.fonts` 预热。
  - **全局等比字号缩放（80%–140%）**、切换模板保留用户编辑内容（仅「清空重排」复位）。
  - **网页预览 / 网页导出 PNG·JPG·PDF / 手机进度页 / 手机存图 1:1 完全一致**。
- **菜谱与媒体管理**：
  - AI 识图录菜（支持旋转截图）与 35 字文案生成、批量合并导入（自动备份 + 失败回滚）、AI 9 类忌口标签标准化。
  - 主厨推荐菜跨分类独立排序（TOP 1 / ↑ / ↓）。
  - 首页画廊可视化管理 + 4:5 固定比例拖拽缩放裁切器。
  - 餐桌日记、完整 ZIP 备份导入/导出与定时自动备份。

---

## v2 底层架构优化亮点

- **前后台彻底解耦与路由级代码拆分**：朋友端入口 [app/page.tsx](app/page.tsx) 与主厨工作台 [app/components/chef-workbench.tsx](app/components/chef-workbench.tsx) 完全分离；朋友端代码减少约 69%，不再加载主厨工作台、`html-to-image`、`jspdf`、`qrcode` 或 `/api/menu-fonts`。
- **CSS 深度瘦身与路由级拆分**：清除 589 条旧版死样式，并将 361 个仅主厨使用的样式类拆入 [app/styles/chef.css](app/styles/chef.css)，朋友端首屏加载 CSS 从 **312.3 KB 降至 108.4 KB（减少 65.3%）**；长菜品列表启用 `content-visibility: auto`。
- **47 项自动化测试 + 属性测试防线**：[tests/properties.test.mjs](tests/properties.test.mjs) 将 9 类核心业务不变量转化为 ~2,500+ 随机边界属性测试，配合真实 HTTP + SQLite 端到端测试（[tests/behavior.test.mjs](tests/behavior.test.mjs)）与 18 模板渲染测试（[tests/menu-card.test.mjs](tests/menu-card.test.mjs)），每次提交由 GitHub Actions 自动校验。

---

## 目录结构

```text
app/
  page.tsx                        # 朋友端入口（StoryHome + 点菜 + 暗号共享）
  globals.css                     # 朋友端与公共样式（含 18 套宴席模板）
  styles/chef.css                 # 主厨工作台独立样式（仅 /chef 加载）
  chef/page.tsx                   # 主厨工作台鉴权入口
  invite/[token]/page.tsx         # 专属/共享邀请点菜页
  order/[token]/status-client.tsx # 朋友实时进度页与 1:1 推送菜单
  components/                     # 模块化组件（ChefWorkbench、StoryHome、4:5 裁切器等）
  api/                            # Next.js Route Handlers（订单、菜品、暗号、字体、画廊、AI、备份）
db/                               # SQLite (better-sqlite3) + Drizzle Schema 与自动迁移
storage/                          # 本地磁盘原子上传与持久化路径管理
tests/                            # 47 项测试（属性测试、端到端行为测试、模板与构建检查）
compose.cloud.yaml                # 腾讯云轻量服务器独立部署编排（v2 镜像）
compose.nas.yaml                  # 极空间 NAS 独立部署编排（v2 镜像）
```

---

## 本地开发与测试

环境要求：Node.js `>= 22.13.0`，`pnpm@11.9.0`。

```bash
pnpm install
pnpm dev          # 本地开发（默认 http://localhost:3000）
pnpm lint         # ESLint 静态检查
pnpm test         # 完整生产构建 + 全部 47 项自动化测试（含属性测试与 E2E）
```

常用环境变量：
- `DATA_DIR`：SQLite 数据库与上传照片目录（默认本地 `./data`，容器内 `/data`）
- `BACKUP_DIR`：定时备份目录（容器内 `/backups`）
- `CHEF_PASSWORD`：主厨工作台密码（留空则开放访问）
- `SESSION_SECRET`：会话签名密钥
- `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL`：可选，用于 AI 识图录菜与文案/标签生成

---

## 生产部署与版本隔离说明

本仓库通过 GitHub Actions 自动测试、构建并推送独立镜像：
- **v2 镜像地址**：`ghcr.io/adechokwok/ade-private-kitchen-v2:latest`
- **旧版镜像地址**（原仓库维护，互不覆盖）：`ghcr.io/adechokwok/ade-private-kitchen:latest`

两套版本完全兼容同一套 `/data`（SQLite + 照片）与 `/backups` 宿主机持久化目录，随时可无缝切换或回退。

### 腾讯云轻量服务器部署

使用 [compose.cloud.yaml](compose.cloud.yaml)：

```bash
docker compose -f compose.cloud.yaml pull
docker compose -f compose.cloud.yaml up -d
```

> 如需回退到旧版仓库镜像，仅需将 compose 中的镜像名切回 `ghcr.io/adechokwok/ade-private-kitchen:latest` 并重新 `up -d`，所有菜谱、订单与照片均完好保留。

### 极空间 Z4Pro 部署

使用 [compose.nas.yaml](compose.nas.yaml)，在极空间 Docker Compose 中拉取 `ghcr.io/adechokwok/ade-private-kitchen-v2:latest`，并将宿主机数据目录与备份目录分别挂载到 `/data` 和 `/backups` 即可。
