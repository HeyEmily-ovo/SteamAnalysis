# 🎮 Steam Analysis

> Steam 个人游戏数据桌面分析工具 — 像小黑盒一样查看你的游戏库，深入了解你的玩家画像

<p align="center">
  <img src="https://img.shields.io/badge/Electron-31.2-47848F?logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind-3.4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind" />
</p>

---

## ✨ 功能特性

### 📚 游戏库
- **本地快照秒开** — 最近一次核心游戏库从 IndexedDB 立即恢复，离线时也能继续浏览
- **后台渐进同步** — 玩家与游戏列表优先可用，标签、封面和成就在后台补全，刷新不清空页面
- **网格/列表双视图** — 网格视图舒展展示高清封面与成就进度；列表视图支持按相对游玩时长填充进度底色（100% 全成就琥珀金 / 普通经典冰蓝）
- **响应式档案洞察** — 右侧洞察栏随窗口尺寸平滑缩放，汇总近两周投入、最近游玩与长期类型偏好
- **搜索与筛选** — 按名称或中文标签快速定位游戏
- **多种排序** — 按时长、最近两周、名称、成就完成度排序
- **批量操作** — 一键将选中游戏加入游戏计划

### 📋 游戏计划
- **时长目标设定** — 支持为任意游戏（含 0 小时积灰游戏）设置整数或小数小时目标
- **实时进度追踪** — 自动计算新增游玩进度，对比目标时长
- **自动完成** — 同步游戏库时自动检测并标记达标计划
- **拖拽排序** — 自由调整进行中计划的优先级
- **批量管理** — 支持多选删除

### 📊 数据统计
- **总览卡片** — 游戏总数、总时长、平均时长、成就解锁、探索率与近两周投入
- **时长区间分布** — 柱状图展示游戏在不同时长区间的分布
- **成就完成率分布** — 互斥区间统计含成就游戏的解锁档位、样本数与全成就数
- **长期偏好类型** — 按游玩时长的纯游戏玩法类型排名（过滤非游戏标签）
- **高投入游戏 Top 8** — 游玩时间最长的代表游戏排行

### 🎭 玩家画像
- **12 种玩家类型** — 硬核玩家、休闲玩家、成就猎人、独立游戏鉴赏家……
- **深度注意力结构** — Top 3 代表作、集中度判定（单核专精 / 核心轮换 / 广域探索）、五档投入深度分布、消化率及中位数 vs 均值分析
- **近期动态与品味迁移** — 近两周日均时长、近 30/90 天活跃范围、坚守主场/口味迁移判断、开荒新坑与重温老友识别
- **成就风格与作息规律** — 成就达成风格定位，以及基于真实成就解锁时间戳的四时段作息分布与周末占比
- **六维雷达与评分依据** — 硬核、社交、竞技、探索、休闲、收藏六维雷达图，附每项精确得分与数据依据
- **账号资历与平台构成** — 展示账号服役年限、年均投入时长与 Windows / macOS / Linux 平台占比

---

## 🖥️ 界面预览

![Steam Analysis 游戏库](docs/screenshots/library.png)

界面依据 [Steam Analysis · 桌面端界面重设计](https://www.figma.com/design/G7BAuiZplmKTRZ2yW7r8Qb/Steam-Analysis-%C2%B7-%E6%A1%8C%E9%9D%A2%E7%AB%AF%E7%95%8C%E9%87%8D%E8%AE%BE%E8%AE%A1?node-id=5-2) 收敛，支持暗色 / 亮色双主题与 960×640 最小窗口。

---

## 🚀 快速开始

### 前置条件

1. **Node.js** >= 18
2. **Steam Web API Key** — 在 [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) 免费申请
3. **Steam 个人资料公开** — 隐私设置中将"游戏详情"设为公开
4. **SteamID64** — 可在 Steam 个人资料页面 URL 中获取，或通过自定义 URL 解析
5. **网络代理（中国大陆用户）** — `api.steampowered.com` 在中国大陆可能被阻断，需配置本地代理

### 安装运行

```bash
# 克隆项目
git clone <repo-url> && cd SteamAnalysis

# 安装依赖
npm install

# 开发模式启动
npm run dev

# 构建生产版本
npm run build

# 质量检查
npm run typecheck
npm run lint
npm test
npm run test:e2e

# 打包 Windows x64 NSIS 安装程序
npm run package:win
```

### 代理配置

中国大陆用户访问 `api.steampowered.com` 可能遇到 TCP 阻断。推荐以下方案之一：

| 工具 | 默认端口 | 说明 |
|------|---------|------|
| [Clash Verge](https://github.com/clash-verge-rev/clash-verge-rev) | `7890` | 通用代理客户端 |
| [Steam++ / Watt Toolkit](https://github.com/BeyondDimension/SteamTools) | `26561` | 专为 Steam 设计 |
| [Steamcommunity 302](https://www.dogfight360.com/blog/) | `1242` | 轻量级，专注 Steam/GitHub |

**方式一：环境变量启动（推荐）**
```bash
# Windows (Git Bash)
export STEAM_ANALYSIS_PROXY=http://127.0.0.1:7890
npm run dev

# Windows (CMD)
set STEAM_ANALYSIS_PROXY=http://127.0.0.1:7890 && npm run dev
```

**方式二：应用内配置**
1. 启动应用 → 设置页 → 网络设置
2. 填入代理地址（支持 `http://`、`https://`、`socks4://`、`socks5://`，如 `http://127.0.0.1:7890` 或 `socks5://127.0.0.1:1080`）
3. 看到"✓ 代理设置已生效"后，去游戏库加载数据

### 使用流程

1. 启动应用后，点击左侧 **设置** 图标
2. 填入你的 **Steam Web API Key**（默认掩码保护，支持切换显隐）
3. 填入 **SteamID64**、Steam 个人主页链接、旧版 `STEAM_0:X:Y` 或自定义 URL 后缀
4. （如在大陆）配置代理地址并可通过连通性检测/主进程诊断复测
5. 状态显示"已配置完成"后，切换到 **游戏库** 页面
6. 应用会自动解析 SteamID、恢复本地快照并开始校验；核心列表出现后即可操作，游戏资料与成就会在后台继续补全

### 同步与离线行为

- 应用先恢复当前 SteamID 的最近一次游戏库快照，再在后台校验玩家信息与完整游戏列表。
- 没有快照时，`GetOwnedGames` 返回后立即展示核心列表，不等待 Store 元数据或 Top 50 成就。
- 手动刷新保留当前游戏、搜索条件、排序和计划操作；网络失败时继续使用已有快照并显示非阻断提示。
- 游戏资料缓存 30 天；活跃游戏成就缓存 1 天，非活跃游戏成就缓存 7 天。过期数据不会被立即删除，而是先展示再后台刷新。
- Store 无数据负缓存 7 天，成就无数据负缓存 1 天，避免每次启动重复请求预期为空的项目。

### Python 连通性测试（可选）

```bash
python scripts/test_steam_api.py --key YOUR_KEY --id YOUR_STEAM_ID
# 如果直连失败，加代理
python scripts/test_steam_api.py --key YOUR_KEY --id YOUR_STEAM_ID --proxy http://127.0.0.1:7890
```

---

## 🛠️ 技术栈

| 类别 | 技术 | 说明 |
|------|------|------|
| 桌面框架 | **Electron 31** | 跨平台桌面应用 |
| 前端框架 | **React 18 + TypeScript** | 类型安全的 UI 开发 |
| 构建工具 | **electron-vite 2** | 极速 HMR + 一键构建 |
| 样式方案 | **Tailwind CSS 3** | 原子化 CSS，暗/亮双模式 |
| 动画库 | **Framer Motion 11** | 布局动画、拖拽、手势 |
| 图表库 | **Recharts 2** | 声明式 React 图表 |
| 状态管理 | **Zustand 4** | 轻量持久化状态 |
| 本地缓存 | **Dexie.js 4 (IndexedDB)** | 游戏元数据离线缓存 |
| 图标 | **Lucide React** | 现代开源图标集 |

---

## 📁 目录结构

```
SteamAnalysis/
├── electron-main/               # Electron 主进程
│   ├── index.ts                 # 窗口管理、代理配置、IPC（含 steam:fetch）
│   ├── network-utils.ts         # 代理规则解析、Steam 域名与外链安全校验
│   └── preload.ts               # contextBridge 白名单安全通信
├── src/                         # React 渲染进程
│   ├── app/                     # 应用入口 + 布局
│   │   ├── App.tsx              # 路由 + 主题切换
│   │   └── layout/              # 标题栏、侧边栏
│   ├── pages/                   # 五大页面
│   │   ├── Library/             # 游戏库
│   │   ├── Planner/             # 游戏计划
│   │   ├── Stats/               # 数据统计
│   │   ├── Persona/             # 玩家画像
│   │   └── Settings/            # 设置（含网络诊断）
│   ├── components/ui/           # 通用 UI 组件
│   ├── services/                # API + 缓存服务
│   │   ├── steam-api.ts         # Steam API（按主机调度 + 重试/取消）
│   │   ├── steam-request-scheduler.ts # Web/Store 独立优先级队列
│   │   └── cache.ts             # IndexedDB v5 快照与按账号隔离的成就缓存
│   ├── stores/                  # Zustand 状态管理
│   ├── utils/                   # 工具函数
│   │   ├── persona.ts           # 玩家画像分析算法
│   │   ├── tags-zh.ts           # Steam 标签中英文映射（270+）
│   │   └── format.ts            # 格式化工具
│   └── types/                   # TypeScript 类型定义
├── scripts/                     # 辅助脚本
│   ├── generate_icon.py         # 生成 Windows 多尺寸图标
│   └── test_steam_api.py        # Steam API 连通性测试
├── e2e/                         # Playwright 脱敏端到端测试
├── build/icon.ico               # Windows 应用及安装器图标
├── docs/screenshots/            # README 界面截图
├── electron.vite.config.ts      # 构建配置
├── electron-builder.yml         # 打包配置
├── eslint.config.mjs            # ESLint 9 flat config
├── playwright.config.ts         # 双视口 E2E 配置
├── vitest.config.mts            # 单元及组件测试配置
├── tailwind.config.ts           # Tailwind 主题
└── README.md                    # 本文件
```

---

## 🏗️ 网络架构

由于中国大陆网络环境下 `api.steampowered.com`（Akamai CDN 184.30.x.x IP段）TCP 阻断，应用采用**双通道网络架构**，并通过 HTTP 头强制英文响应确保标签翻译可靠性：

```
渲染进程 (React)  →  steam:fetch IPC  →  主进程 net.fetch()
                                              ↓
                                       Chromium 网络栈
                                       Accept-Language: en-US  ← 强制英文
                                       session.setProxy 生效
                                              ↓
                                       HTTP 代理 → Steam API
                                              ↓
                                    英文标签 → TAG_ZH_MAP(270+) → 中文
```

核心设计要点：
- 所有网络请求走 Electron 主进程 `net.fetch()`（而不是渲染进程 `fetch()`）
- 代理通过 `session.setProxy()` 配置，运行时即时生效，无需重启
- 代理地址持久化到 `userData/config/proxy.json`，支持 `http`/`https`/`socks4`/`socks5` 与环境变量 `STEAM_ANALYSIS_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY`
- 主进程对 `steam:fetch` 限制仅允许 Steam 官方 HTTPS 域名，外链限制仅允许 `http(s):`，预加载脚本对 IPC 通道实施白名单校验
- Web API 与 Store API 使用独立并发队列，支持取消隔离去重，429 暂停期结束后随成功请求逐步恢复并发度
- 每次实际请求尝试都经过调度；5xx/超时按 1/2/4 秒退避，429 按对应主机的 `Retry-After` 暂停
- 每轮同步支持取消与 `runId` 竞态保护，连续刷新不会让旧结果覆盖新结果
- **`Accept-Language: en-US`** 请求头强制 Steam 返回英文 → 本地 270+ 条映射表翻译为中文，杜绝俄/韩等非预期语言出现

---

## 🔌 Steam API 接口

| 接口 | 数据 |
|------|------|
| `GetPlayerSummaries` | 玩家昵称、头像、在线状态 |
| `GetOwnedGames` | 游戏库、总时长、两周时长、各平台时长 |
| `GetPlayerAchievements` | 成就解锁状态、解锁时间（Top 50 游戏） |
| `GetSchemaForGame` | 成就元数据（名称、图标） |
| `GetGlobalAchievementPercentages` | 成就全球稀有度 |
| `ResolveVanityURL` | 自定义 URL → SteamID64 |
| `GetRecentlyPlayedGames` | 最近游玩记录 |
| `appdetails` (Store API) | 游戏封面（1200×1800 视网膜分辨率 + 三级回退链）、游戏类型标签（白名单过滤 + 中文化） |

---

## 🧠 玩家画像算法

`src/utils/persona.ts` 实现了结合纯玩法标签权重与真实游玩行为数据的深度画像引擎：

- **标签过滤与映射** — 输入标签先经过 `NON_GAMEPLAY_TAGS` 过滤，再通过 100+ 游戏中文标签权重矩阵按真实时长加权计算 12 种玩家类型倾向
- **成就与多样性融合** — 真实成就解锁率与全成就数计入成就猎人评分，结合游玩总时长均值与标签多样性综合调整
- **对数归一化六维** — 六维倾向采用对数归一化避免高时长老玩家全部饱和到 100，并为每个维度生成文字数据依据
- **深度行为结构** — 计算消化率/有效转化率、单作中位数与均值、Top 3 注意力集中度、五档深度分层、近期口味迁移及基于 `unlockTime` 的四时段作息分布

## 🏷️ 标签过滤系统（三道防线）

Steam 数据中混入大量非游戏类型标签。系统通过三道防线确保只有纯玩法标签参与展示和分析：

| 防线 | 位置 | 机制 |
|------|------|------|
| 源头白名单 | `steam-api.ts` | `GAMEPLAY_GENRES` 仅保留 10 种游戏类型（Action/RPG/Strategy…），其余归入 categories |
| 统计过滤 | `gameplay-tags.ts` + `statistics.ts` | 统一排除平台特性/商业模式/内容分级/软件工具 |
| 画像过滤 | `gameplay-tags.ts` + `persona.ts` | 复用同一过滤名单，确保画像分析仅基于游戏玩法类型 |

## 🖼️ 封面图加载（三级回退）

游戏封面使用 Steam library capsule（1200×1800 视网膜分辨率），带三级自动回退：

```
library_600x900_2x.jpg  ← 1200×1800（同源 CDN 推导）
  ↓ 加载失败
library_600x900.jpg     ← 600×900 标准分辨率
  ↓ 加载失败
header_image            ← Store API 保证存在的横版图
  ↓ 加载失败
占位符
```

- 封面 URL 从 Store API 返回的 `header_image` 同源 CDN 推导，确保可达
- 容器比例 `aspect-[2/3]` 完美匹配 Steam library capsule 的 600×900
- 绝不回退到 32×32 的小图标

---

## 📦 打包发布

```bash
npm run package:win
```

构建产物在 `release/` 目录下：

- `Steam-Analysis-1.0.0-Setup.exe`：Windows x64 NSIS 安装包
- `Steam-Analysis-1.0.0-Setup.exe.blockmap`：增量发布元数据
- `win-unpacked/Steam Analysis.exe`：免安装验证目录

当前安装包未配置商业代码签名证书，Windows 可能显示 SmartScreen 提示。卸载程序会移除应用文件和快捷方式，但保留用户配置；如需清除 API 配置、计划、代理和缓存，请先在应用设置页使用“重置全部”。

---

## ⚠️ 注意事项

- Steam Web API 公开条款包含每日调用上限；项目没有假设一个未公开的统一每分钟限额，而是按 Web/Store 主机分别进行保守并发、启动间隔与 429 退避
- 目标用户的 Steam 个人资料需将"游戏详情"设为**公开**
- 游戏封面和标签数据来自 Steam Store API，非官方稳定接口
- 标签通过 `Accept-Language: en-US` 强制英文 + 本地 270+ 映射表翻译，杜绝混入俄/韩等语言
- 本地缓存使用 IndexedDB v5：游戏库快照始终可用于离线回退，成就缓存按 `[steamId+appId]` 隔离防止切换账号串扰，游戏资料与成就采用分类型 TTL 和负缓存；可在设置中手动清除（保留 API Key 与设置）
- 中国大陆用户需配置代理才能正常访问 Steam API

---

## 📄 协议

MIT License
