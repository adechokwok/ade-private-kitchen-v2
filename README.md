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

### 腾讯云轻量服务器部署（SSH 源码构建 · 新旧版本双目录隔离）

腾讯云服务器采用独立目录 `~/ade-private-kitchen-v2` 与独立脚本 `~/update-ade-v2.sh`，与旧版 `~/ade-private-kitchen`、`~/update-ade.sh` 及旧镜像 `ade-private-kitchen:latest` 完全隔离，共用宿主机 `/data` 数据盘与 `~/ade-kitchen.env` 配置。

#### 1. 首次初始化（仅执行一次）

```bash
# 克隆 v2 新仓库到独立目录（若 SSH 无权限可改用 https://github.com/adechokwok/ade-private-kitchen-v2.git）
git clone git@github.com:adechokwok/ade-private-kitchen-v2.git ~/ade-private-kitchen-v2

# 创建新版专用更新脚本 ~/update-ade-v2.sh
cat << 'EOF' > ~/update-ade-v2.sh
#!/bin/bash
set -e
cd ~/ade-private-kitchen-v2 || { echo "v2 项目目录不存在"; exit 1; }

if ! git diff --quiet Dockerfile; then
    echo "检测到 Dockerfile 有本地改动，自动重置后拉取..."
    git checkout -- Dockerfile
fi

git fetch origin main && git reset --hard origin/main

echo "应用 Dockerfile 腾讯云镜像源补丁..."
python3 << 'PYEOF'
import re
s = open("Dockerfile", "r", encoding="utf-8").read()
s = s.replace("https://mirrors.tencent.com", "http://mirrors.tencent.com")
s = re.sub(
    r'(?<!\w)apt-get update\b',
    "sed -i 's|https\\\\?://deb.debian.org|http://mirrors.tencent.com|g' /etc/apt/sources.list.d/debian.sources /etc/apt/sources.list.d/debian-security.sources 2>/dev/null || true \\\n    && apt-get update",
    s
)
def ensure_build_tools(m):
    pkgs = m.group(1).strip()
    for p in ('python3', 'python-is-python3', 'make', 'g++'):
        if p not in pkgs:
            pkgs += ' ' + p
    return 'apt-get install -y --no-install-recommends ' + pkgs + ' '
s = re.sub(r'apt-get install -y --no-install-recommends\s+([^\\&\n]+)', ensure_build_tools, s)
with open("Dockerfile", "w", encoding="utf-8") as f:
    f.write(s)
print("已写入腾讯云 HTTP 源补丁并确保编译工具链")
PYEOF

echo "构建 v2 镜像..."
docker build -t ade-private-kitchen-v2:latest .

echo "切换并重建容器（复用 ~/ade-kitchen.env 与 /data 数据盘）..."
docker stop ade-kitchen 2>/dev/null || true
docker rm ade-kitchen 2>/dev/null || true
docker run -d --name ade-kitchen \
  --restart unless-stopped \
  --env-file ~/ade-kitchen.env \
  -p 3000:3000 \
  -v /data:/data \
  ade-private-kitchen-v2:latest

echo "等待服务就绪（最多 60 秒）..."
for i in $(seq 1 30); do
  sleep 2
  code=$(curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/ 2>/dev/null || echo "000")
  echo "尝试 $i/30: HTTP $code"
  if [ "$code" = "200" ]; then
    echo "v2 服务就绪！"
    break
  fi
done

docker ps
EOF
chmod +x ~/update-ade-v2.sh
```

#### 2. 日常更新新版

```bash
bash ~/update-ade-v2.sh
```

#### 3. 应急秒级回滚到旧版（3 秒无损切回）

```bash
docker stop ade-kitchen && docker rm ade-kitchen
docker run -d --name ade-kitchen --restart unless-stopped --env-file ~/ade-kitchen.env -p 3000:3000 -v /data:/data ade-private-kitchen:latest
```

> 若使用 Docker Compose 直接拉取 GHCR 预构建镜像，也可使用 [compose.cloud.yaml](compose.cloud.yaml)（`docker compose -f compose.cloud.yaml pull && docker compose -f compose.cloud.yaml up -d`）。

### 极空间 Z4Pro 部署

使用 [compose.nas.yaml](compose.nas.yaml)，在极空间 Docker Compose 中拉取 `ghcr.io/adechokwok/ade-private-kitchen-v2:latest`，并将宿主机数据目录与备份目录分别挂载到 `/data` 和 `/backups` 即可。
