# 09 · 高拟真前端与系统级技术实现规范

> **核心工程信条**：拒绝“只有两个死按钮的贴图式假网页”与“只能敲五条死命令的 `if-else` 假终端”。除 `llm.nwst.edu.cn` 默认采用本地 RAG 引擎（并支持可选挂载真 LLM）外，**全站所有终端、Git 仓库、密码学哈希与解密、配置快照与公文 Diff、矢量地图测绘及 7 大校园子站点均在浏览器端运行真实算法与全量数据生态**。

---

## 一、总体架构：一套代码，Web 在线版 + Tauri 桌面端双端构建

项目采用 **“一套前端核心代码（TypeScript 5 + React 19 + Vite 6）+ 薄平台抽象层（`PlatformAdapter`）”** 的双端架构，面向**桌面端视口与键鼠交互**设计（移动端访问时弹出桌面端游玩指引），同时产出 **Web 在线即玩版** 与 **Tauri 2.0 原生桌面独立版**（Windows / macOS / Linux，安装包仅 ~6 MB）：

| 核心维度 | **Tauri 2.0 桌面客户端**（沉浸主力版） | **Web 在线免安装版**（零门槛传播版） |
| :--- | :--- | :--- |
| **窗口形态与合规标识** | **原生无边框窗口（Frameless Window）**：打开即独立的“南梧校园浏览器”桌面窗口，消除“真浏览器套假浏览器”违和感；模拟地址栏常驻低调的 `[模拟内网 · 纯属虚构]` 徽标且不可复制为外部真实链接。 | 桌面浏览器全屏单页应用（SPA），可直接静态托管于 GitHub Pages / Cloudflare Pages；首次进入展示简短虚构声明卡，页脚与地址栏常驻非隶属虚构标识。 |
| **快捷键与原生真 `F12`** | **接管标签快捷键 + 开放真 Chromium/WebKit `F12`**：`Ctrl+T/W/L` 操控游戏内标签页；而按下 **`F12` 直接呼出 Tauri 底层 WebView 原生浏览器 DevTools 控制台**（开启 Tauri `devtools` 特性），与网页版拥有 100% 一致的真 `Console`、`Elements`、`Network`、`Sources`、`Application` 极客调试体验。 | 原生支持浏览器真 `F12` 开发者工具；与桌面端共享同一套 `window` 全局诊断对象、真实 DOM 注释、真实 Network 报文与真实 Cookie/Storage 写入。 |
| **机制透明与谜底脱敏** | **保留清晰 SourceMap，但不让谜底裸奔**：构建保留可读的 TypeScript 模块结构与工程注释，鼓励玩家用 `F12` 审查机制；但采用中性工程模块命名、哈希校验口令、阶段门控按需解锁阶段三封存档案包与 HKDF 派生终局密钥，防止第一幕翻 `Sources` 直接剧透第三幕反转。 | 与桌面端完全一致（真 `F12` 是官方鼓励的审计工具，机制 100% 透明可查，而阶段三档案与 `.override_letter.asc` 私钥严格受阶段凭证与密码学保护）。 |
| **VFS（虚拟文件系统）** | **原生沙盒目录映射**：VFS 与 `.git` 对象树直接落盘于本地存档沙盒目录，支持 `.pdf` / `.tar.gz` 原生二进制流读写与内置下载夹拖拽。 | **`OPFS`（Origin Private File System，源私有文件系统）**：调用浏览器原生二进制沙盒硬盘配额（GB 级），替代脆弱的 5MB `localStorage`。 |
| **状态与浏览记录存储** | **原生 SQLite 存档（`save_state.sqlite`）**：完整持久化浏览历史、各站点 Session/Cookie、校聊消息、茶馆回帖与剪贴板抽屉（终局抉择前支持常规存档，终局提交具有仪式感）。 | **`wa-sqlite`（WASM SQLite on OPFS）+ `IndexedDB`**：在浏览器端运行同构 SQLite 表结构，支持 `[导出存档 JSON/DB]` 与 `[重置开学状态]`。 |
| **桌面通知与本地 LLM** | 校聊收到队友消息支持**任务栏图标闪烁与桌面气泡通知**；经 Tauri 本地转发可直连本机 Ollama（`http://localhost:11434`）免除浏览器 CORS 限制。 | 页内音效与角标提醒；默认走内置 BM25 本地 RAG 引擎（挂载本地 Ollama 时自动探测连通性并提示设置 `OLLAMA_ORIGINS`）。 |

---

## 二、模拟浏览器外壳与全局状态机（Browser Shell & Store）

1. **多标签页与地址栏路由引擎**
   - 支持多标签页新建、关闭、切换、前进/后退、刷新及 **`[清除缓存]`** 按钮（带页面重绘与周明彻群聊吐槽联动）；
   - 地址栏支持手动输入任意 `*.nwst.edu.cn` 模拟域名与深层路径（含 `mirrors.lug.nwst.edu.cn`、`4102.nwst.edu.cn` → `HTTP 418/451`、`jw.nwst.edu.cn/gpa_max` 等彩蛋路由，以及未授权访问时的标准 `HTTP 403 Forbidden` / `404 Not Found` 响应页）。
2. **`[📋 剪贴板与截屏]` 抽屉 + `[💬 校聊]` 双轨交互**
   - 玩家在任意站点复制关键字段或点击结果区 **`[📸 截屏/引用至校聊]`** 后，自动归档至地址栏右侧剪贴板抽屉（记录模拟路由、学号状态栏水印与时间戳）；
   - 校聊小窗含 `2026 级新生广场群`、`4102 退课群 (2→4)` 及 3 个独立私聊窗，支持**“待发送引用胶囊（查到后才解锁）+ 已捕获线索手敲关键词”**双轨输入，附带自然打字延迟与账单/配置快照大图预览；内置游戏内推进时钟与单环超时柔和兜底提示。
3. **《实验 0》带噪配置单注入中间件（严格限定课程作用域）**
   - 前端仅在 `learn.nwst.edu.cn` 的 `CS1000A.00`《实验 0》模块挂载 `lab0_noise_injector`：按请求上下文学号（陆行舟 `PB26110204` / 周明彻 `PB26020118` / 沈念 `PB26010073`）动态生成各含单点观测噪声的接入配置单（主机、端口、VLAN、会话种子），**绝不越权污染** `nic`、`campus`、`teahouse`、`rate` 等外部客观站点。
4. **原生真 `F12` 开发者工具五大面板埋点规范（机制透明 · 谜底脱敏）**
   - Web 在线版与 Tauri 2.0 桌面端（开启 `devtools` 特性并绑定 `F12` 调用 `webview.open_devtools()`）均呼出真正的原生 Chromium/WebKit DevTools，开启 `build.sourcemap = true`，遵循中性工程命名与谜底脱敏规范：
     - **`Console` 面板**：输出带 CSS 样式的 `NWLUG` ASCII 社徽与 `d04_sync_adapter` 同步状态日志；在 `window` 上挂载只读脱敏诊断函数（`window.d04_diag()`、`window.nwlug_help()`），不暴露未解锁剧透状态；
     - **`Elements` 面板**：在教务课表 `CS1000A.00` 的真实 DOM 节点上挂载 `data-legacy-ref="011400"`、`data-dept="D04"` 属性，并通过 `document.createComment()` 插入 2018 迁移脚本 `TODO` 注释；
     - **`Application` 面板**：《实验 0》下发后向真实 `document.cookie` 写入 `nwst_uid=PB26110204; d04_lab_slot=A`；
     - **`Network` 面板**：退课接口优先走页面内同源 API 路由（零首屏 SW 延迟即可见 `X-Legacy-Course: 011400`），配合注册即执行 `skipWaiting() + clients.claim()` 的 `Service Worker` 为《实验 0》接口注入 `X-D04-Observation-Slot: Group-A`；
     - **`Sources` 面板**：保留清晰可读的 TypeScript 源码映射（如 `src/legacy/d04_sync_adapter.ts`、`src/legacy/lab0_noise_injector.ts`、`src/legacy/guide_corpus_bridge.ts`），阶段三封存档案数据包仅在通过 `10.4.0.2` 凭证核验后按需加载解密。

---

## 三、真虚拟终端、POSIX 文件系统与真 Git 版本库

涵盖 **`shell.lug.nwst.edu.cn`（开物社 Freeshell）**、**`10.4.0.2`（历史运维审计终端）** 与 **`4102`（终局处置终端）** 三套终端环境：

### 1. 终端渲染与 POSIX Shell 解释器
- **底层实现**：基于 **`xterm.js`** + **内存 POSIX 虚拟文件系统（In-Memory VFS）** + **AST 级 Shell 命令解析器**；
- **真实 Shell 特性**：
  - 支持完整目录树遍历、文件读写、权限位（`rwxr-xr-x`）、以 `.` 开头的隐藏文件（Dotfiles）、软链接与环境变量（`$USER`、`$HOSTNAME`、`$PWD`、`$PATH`）；
  - 支持**管道操作符 `|`**（如 `cat /var/log/d04/ap_probe.log | grep PB26160040`）、**输出重定向 `>` / `>>`**、通配符 `*`、单双引号解析；
  - 支持 **`Tab` 键命令与文件路径自动补全**、`↑ / ↓` 历史命令回溯、`Ctrl+C` 中断当前进程、`Ctrl+L` 清屏。
- **内置真实可执行命令集（25+ 核心工具，带严格阶段权限控制）**：
  - **文件与文本**：`ls`（严格区分 `ls` 与 `ls -a` / `ls -la` 对 `.override_letter.asc` 的显隐）、`cd`、`pwd`、`cat`、`head`、`tail`、`grep (-i/-n/-v/-r)`、`find`、`diff`、`wc (-l/-c)`、`awk`、`sort`、`uniq`、`tar`、`echo`、`touch`、`mkdir`、`rm`、`chmod`；
  - **系统与网络**：`whoami`、`id`、`hostname`、`uname -a`、`ps aux`、`top`、`env`、`date`（严格区分 `date` 本地 `CST +0800` 与 `date -u` `UTC` 输出）、`history`、`clear`、`help` / `man`、`ping`、`traceroute`、`ssh`（持有陈屿手滑遗留的 `svc_teach_old` 凭证后，支持 `ssh svc_teach_old@10.4.0.2 -p 4102` 连入只读运维终端）；
  - **构建、密码学与终局仲裁**：`make` / `gcc`（解析 `cs1002a-lab/Makefile`，动态读取系统年份拼出 ASCII 梧桐叶）、`sha256sum`、`gpg --decrypt`（未进入阶段四 `4102` 处置终端前对 `.override_letter.asc` 标准返回 `gpg: decryption failed: No secret key`）、`b4ctl --quorum-halt`（校验三方受试联合签名与应急运维密钥后移交 `4102` 处置权）；
  - **Slurm 集群工具**：`sinfo`、`squeue`、`scontrol show job <id>`（登入提交源 `10.4.0.2` 后可见 `184209` 完整 `agent0_bridge.py` 参数）、`scancel 184209`（仅限阶段四终局处置权限下生效，前期调用返回 `Permission denied`）。

### 2. 真 Git 版本库引擎（终端与 CourseGit 网页同源）
- 基于 **`isomorphic-git`** 或真实序列化 `.git` 对象树（Commit / Tree / Blob / Ref / Tag）：
- 玩家在终端执行 `git status`、`git log (--all / --graph / --oneline / -p)`、`git branch -a`、`git tag`、`git show <commit>`、`git diff <rev1> <rev2>`、`git blame lab_guide.tex`、`git checkout grad-20160624`（或 `eof-4102`），均直接操作内存 VFS 中的真实版本树，与 `git.lug.nwst.edu.cn` 网页端看到的文件树和 Diff 100% 同源同步。

---

## 四、真密码学、真快照 Diff 与真矢量测绘算法

`tools.lug.nwst.edu.cn`（开物工具箱）与 `campus.nwst.edu.cn` 绝不使用预渲染假结果图，全部由前端实时运算：

1. **真 SHA-256 文件哈希计算**
   - 直接调用浏览器原生 **`Web Crypto API` (`crypto.subtle.digest('SHA-256', arrayBuffer)`)** 对 VFS 内的公开版与底层传感器直读原版《清场报告》真实字节流计算摘要；
   - 玩家在终端对任意自定义文件执行 `sha256sum` 或在网页端拖入任意文件，均返回符合 NIST FIPS 180-4 标准的真实哈希值。
2. **真非对称/PGP 解密（`.override_letter.asc`）**
   - `.override_letter.asc` 存储为真实加密载荷（仅带标准中性 PGP Armor 头 `-----BEGIN PGP MESSAGE-----`，不含剧透注释）；
   - 第四幕通过 `b4ctl --quorum-halt` 协议层仲裁解锁 `4102` 终局处置终端后，派生/解封机柜本地私钥 `/etc/4102/hw_priv.key`，在浏览器端通过 `openpgp.js` 运行**真密码学解密算法**还原出 [06-hidden-letter.md](./06-hidden-letter.md) 明文。
3. **真配置快照与公文文本 Diff 比对仪（Unified / Split Diff）**
   - 支持玩家从剪贴板抽屉拖入自己与周明彻、沈念的《实验 0》配置单快照（或公开版 vs 原版《清场报告》），基于 `jsdiff` 实时高亮行级/字级差异，直观辅助 **A/B/C 三模冗余（TMR 2/3）消噪** 与公文篡改溯源。
4. **真多层 SVG 矢量工程叠图与无线普查衰减包络绘制**
   - **三代校园总平图（2001 / 2009 / 2025）**：采用精细分层 SVG 矢量测绘图，支持滚轮无级缩放、拖拽平移、各年代图层 `0%–100%` 透明度滑块叠图、图层开关（建筑轮廓、地下管廊、室外 AP 坐标点、网格线）以及十字准星实时读取校园网格坐标；
   - **无线盲区包络绘制**：输入 2014 无线普查记录的 3 个室外 AP 均值 RSSI（`-62 / -71 / -78 dBm`）及给定场地损耗参数（`PL0 = -40 dBm @ 1m, n = 2.8`）后，前端按对数距离路径损耗公式 $PL(d) = PL_0 + 10n \log_{10}(d)$ 实时解算半径 $r_1, r_2, r_3$ 并在 SVG 地图上绘制三个衰减圆交汇包络区（工具仅画圆，不直接吐出网格名，由玩家叠图后自行读出 `GRID-M04`）。

---

## 五、7 大校园站点全量数据生态指标（拒绝空壳道具站）

为营造“一整座活生生的大学数字内网”质感，各站点必须配备充足的背景生态数据（Background Lore Data）：

| 站点域名 | 最低数据规模与完整交互要求 |
| :--- | :--- |
| **`jw.nwst.edu.cn`**<br>综合教务系统 | • **完整个人课表网格**：主角课表上的 `MATH1001.03`、`PHYS1001A.01`、`CS1001A.02`、`CS1002A.01` 与 `CS1000A.00` 均可点开查看课程大纲、学分、周学时、教师简介与教室坐标；<br>• **全校新旧课程编码检索库**：内置数（`01`/`001`）、理（`02`/`002`）、计（`11`/`011`）、管（`16`/`016`）四大院系 **40+ 门真实课程**的新旧代码对照表，支持按院系、层次（通修/专业/前沿实验）与关键词实时过滤；<br>• **退课与异常工单系统**：支持真实点击退课、展开折叠堆栈日志、查看历史工单回执列表。 |
| **`teahouse.nwst.edu.cn`**<br>南梧茶馆 BBS | • **6 大完整板块**：「新生问答」「课程吐槽」「二手跳蚤」「失物招领」「极客茶座」「微尘校史专栏」；<br>• **50+ 篇丰满帖子与多层盖楼回复**：除主线贴外，包含大量鲜活校园日常（东图四楼抢插座、数分 A1 破防、出二手山地车、食堂窗口红黑榜、四方网苑怀旧贴等），支持按板块、关键词、发帖人、年份（2014–2026）全文检索；<br>• **完整用户主页与互动**：点击任意用户（`fermi_bike`、`epsilon_zero`、`qinghe_26`、`zero_index` 等）可查看其注册年份、签名档与全部历史发帖/回帖轨迹；支持玩家点赞与在帖子下模拟回帖。 |
| **`rate.nwst.edu.cn`**<br>评课驿站 | • **30+ 门课程多维评课库**：每门课含综合评分、给分好坏、作业量、收获度星级及历年学生长短评；<br>• **新旧课号智能纠偏**：搜 `CS1000A` 自动触发旧课号编码规则提示，搜 `011400` 展示 2014 年被折叠的历史评价与林知远教授档案。 |
| **`learn.nwst.edu.cn`**<br>蓝鲸教学网 | • **多课程工作台**：不仅有 `CS1000A.00`（开课前 48 小时自动下发《实验 0》带噪配置单），还能点进主角正在修的《数学分析 A1》《力学 A》《计算系统概论 A》看真实的第 1–3 周课件讲义、作业通知与实验提交记录；<br>• **分院系隐私保护通讯录与历史归档库**：通讯录支持检索全校教职工与本院系（计算机 `11`）新生，跨院系检索返回隐私限制提示；历史实验归档可查阅 2014 年作业提交记录与实验段源 IP `10.4.1.22`。 |
| **`git.lug.nwst.edu.cn`**<br>CourseGit & **`lug`** | • **5+ 个完整开源仓库**：除核心仓库 `cy_ops/cs1002a-lab`（含陈屿手滑提交后 `revert` 的运维备忘、`Makefile` 与 `tag: grad-20160624` 加密留信）外，同时提供 `nwlug/linux101-docs`、`nwlug/campus-network-wiki`、`nwlug/mirrors-status`、`cs1001a/oj-template` 等真实可浏览源码的仓库；<br>• **完整 Gitea/GitLab 级交互**：支持文件树浏览、代码语法高亮、Branch/Tag 下拉切换器、Commit 历史列表、红绿 Unified/Split Diff 视图、代码 Blame 视图与 Raw 查看；<br>• **协会官网（`lug`）**：含完整的 2010–2026 历届 CxO 负责人归档表（`/history/staff`）、历年《服务器运维黑板报（Servers Log）》与《Linux 101 新生生存手册》。 |
| **`lib.nwst.edu.cn`** &<br>**`campus.nwst.edu.cn`** | • **OPAC 馆藏检索（100+ 条目）**：覆盖 `O1`（数学）、`O231`（控制论，含维纳《控制论》、艾什比著/张理京译 1965 版《控制论导论》、钱学森《工程控制论》等）、`O4`（物理）、`TP3`（计算机）真实书目，含完整 MARC 字段、条码号、索书号与馆藏状态；<br>• **后勤独立节约型校园能耗监控**：支持在东/西/中区 **15+ 栋楼宇与配电支路**间自由切换，用 Canvas 折线图展示日/周/月功率曲线（中区 4 号排风亭支路 `0.4 kW → 2.1 kW` 持续超 72 小时）与 `15.0 kW` 越限告警红线，附后勤检修工单列表。 |
| **`next.108.nwst.edu.cn`** &<br>**`nic.nwst.edu.cn`** | • **Slurm / SCOW 算力门户（`PrivateData=usage`）**：展示 `gpu-a100`、`cpu-epyc`、`legacy` 三大分区共 20+ 节点的实时状态矩阵与 **30+ 条仿真科研作业队列**（含桥接作业 `JOBID 184209` 摘要行），支持按分区、状态、用户过滤；<br>• **网信自助与态势页（客观基线）**：含全校干净的 VLAN / CIDR 子网规划全表（`10.4.0.0/24`、`10.4.1.0/24`、`VLAN-404`）、室外 AP 坐标状态矩阵，以及可交互的在线 `Ping / Traceroute / Port Probe` 诊断工具。 |

---

## 六、`llm.nwst.edu.cn` 双模混合架构（离线本地 RAG + 可选挂载真 LLM）

为兼顾“零服务器费用开箱即玩”与“极客玩家追求极致自由对话”，校园大模型平台采用双模架构：

1. **默认模式：前端内置本地 RAG 检索引擎（BM25 + 语义槽位状态机）**
   - 前端打包全站知识切片库（校史、培养方案、新旧课号规则、中图法 `O231`、Slurm 命令手册、UTC 换算、Linux 101 讲义）；
   - 玩家自由输入问题时，先执行本地分词与 BM25 检索，UI 上真实展开 **`[📚 已检索到 3 条南梧校内知识库切片]`** 折叠卡片，随后以流式打字机特效生成贴合上下文的回答；
   - 内置困惑度分析器：进入阶段三后若玩家粘贴许清和发言并追问 `legacy-mid-02` / `agent0_bridge`，动态计算文本特征并触发 `[upstream latency spike: legacy-mid-02]` 状态栏闪烁彩蛋。
2. **极客增强模式（BYOK：可选挂载本地 Ollama 或自定义 OpenAI 兼容 API）**
   - 在 `llm.nwst.edu.cn` 右上角提供低调的 **`[⚙️ 引擎设置：挂载本地 Ollama / 自定义 API Key]`** 弹窗；
   - Tauri 桌面端经本地桥接直连 `http://localhost:11434` 免除 CORS 限制，Web 端自动执行 `/api/tags` 探测并在跨域受阻时弹出 `OLLAMA_ORIGINS` 配置指引；接入后前端自动将本地 RAG 切片与世界观约束注入真实大模型，同时由后置护栏确保权限红线不脱轨。

---

## 七、拍板技术栈选型与工程目录结构

### 1. 技术栈全景选型表

| 架构分层 | 锁定技术选型 | 核心职责与选型理由 |
| :--- | :--- | :--- |
| **1. 核心框架与构建** | **TypeScript 5 + Vite 6 + React 19** | 开启 `build.sourcemap: true` 且保留可读模块/变量名，使玩家在真 `F12 -> Sources` 下可直接审阅未混淆的 TypeScript 源码与注释。 |
| **2. 桌面双端外壳** | **Tauri 2.0 (Rust)**<br>(`plugin-fs` / `plugin-sql` / `plugin-notification`) | 安装包仅 ~6 MB；`decorations: false` 实现原生无边框“南梧专用浏览器”窗口；开启 `devtools` feature 使 `F12` 直接呼出原生 Chromium/WebKit DevTools；免 CORS 直连本地 Ollama。 |
| **3. 多站点样式与跨年代字体** | **Tailwind CSS v4 + CSS Variables + `lucide-react`**<br>**主力打包字体：`Inter` + `思源黑体 (Source Han Sans SC)` + `Maple Mono`**<br>**年代回落字体：系统内置 `SimSun (宋体)` / `NSimSun (新宋体)` / `FangSong (仿宋)` / `Tahoma` + 25KB 手写铅笔子集** | 用“主力现代打包字体 + 0 字节系统内置老字体”拉开 1965 老书、2014 地下工业机柜、2018 死板官僚教务系统与 2026 极客社团的跨年代纵深感（详见下方字体时间轴表）。 |
| **4. 全局状态机** | **Zustand** | 极简响应式 Store，仅向 `window.__nwst_diag` 与 `window.d04_diag()` 暴露脱敏只读诊断投影（阶段进度与公开连接状态），支持真 `F12 -> Console` 审查而不直接泄露谜底。 |
| **5. 虚拟文件系统 (VFS)** | **`@zenfs/core` + `@zenfs/dom`** | 提供标准 Node `fs` 兼容 POSIX 文件系统（含权限位、以 `.` 开头的 Dotfiles 隐藏文件）；Web 端挂载至浏览器 **`OPFS`（源私有二进制文件系统）**，Tauri 端映射至本地存档沙盒目录。 |
| **6. 真 Git 版本库引擎** | **`isomorphic-git`** | 直接运行于 `@zenfs/core` VFS 之上；终端 `git log / diff / blame / checkout grad-20160624` 与 CourseGit 网页端读取同一个真 `.git` 对象库。 |
| **7. 真终端渲染与 Shell** | **`@xterm/xterm` (`xterm.js` v5) + `shell-quote` + 自研 POSIX 命令分发器** | 100% 真 VT100 终端手感，原生支持管道 `|`、重定向 `>` / `>>`、通配符 `*`、环境变量、命令历史 `↑/↓` 与 `Tab` 路径补全。 |
| **8. 结构化存档数据库** | **Web 端：`wa-sqlite` (WASM SQLite on OPFS) / `Dexie.js`**<br>**Tauri 端：`@tauri-apps/plugin-sql` (SQLite)** | 持久化浏览历史、各站点 Session/Cookie、校聊消息、茶馆回帖与剪贴板抽屉，支持存档导入导出与重置开学状态。 |
| **9. 密码学、密钥派生与 PGP** | **原生 `Web Crypto API` (`crypto.subtle` SHA-256 / HKDF) + `openpgp.js`** | `sha256sum` 调用浏览器原生硬件加速 SHA-256；阶段三封存包与阶段四 `.override_letter.asc` 私钥经凭证校验与 HKDF 派生解锁，由 `openpgp.js` 执行标准 PGP 真解密。 |
| **10. 快照与公文 Diff 引擎** | **`diff` (`jsdiff`) + 双栏/行内高亮比对器** | 在 `tools.lug.nwst.edu.cn` 对《实验 0》A/B/C 配置单快照及两版《清场报告》做实时字级/行级差异比对，支撑 TMR 消噪与篡改溯源。 |
| **11. 矢量叠图与工业图表** | **分层 `SVG` + `react-zoom-pan-pinch`（三代地图）**<br>**`uPlot`（能耗监控时序折线图，45KB）** | 三代总平图支持无级缩放、透明度叠加与路径损耗公式动态绘制衰减包络圆；`uPlot` 呈现硬核工业级电力曲线（`0.4 kW → 2.1 kW` 持续跃升与 `15.0 kW` 告警红线）。 |
| **12. 代码高亮与 Git Diff** | **`Shiki` + `diff` (`jsdiff`)** | 在 `git.lug.nwst.edu.cn` 网页端渲染 `.tex`、`Makefile`、C 代码与运维配置语法高亮，并由真 Git Commit 实时计算红绿 Unified / Split Diff 视图。 |
| **13. 真 `F12` Network 抓包** | **页面同源 API 路由 + `Service Worker` (`skipWaiting` / `clients.claim`)** | 退课接口首选同源静态/API 路由（首屏零延迟返回 `X-Legacy-Course: 011400`），配合立即接管的 Service Worker 为《实验 0》请求注入 `X-D04-Observation-Slot` 响应头。 |
| **14. 校内大模型 (`llm`)** | **`MiniSearch` (7KB BM25 检索) + `Intl.Segmenter` 中文分词 + 可选 `Ollama` / OpenAI 客户端** | 纯前端实现中文分词 + BM25 校内知识切片检索（展示 `Retrieval Chunks`），并支持一键挂载本地 `http://localhost:11434`。 |

### 2. 跨年代字体时间轴规范（6 组 CSS 字体令牌 · 零体积膨胀）

“字体即高校内网的年轮”。为避免所有年代的系统看起来像同一套现代 UI，同时防止打包多套完整中文字体导致几十 MB 体积膨胀，全站采用 **“1 套主力现代打包字体（`Inter` + `思源黑体` + `Maple Mono`）+ 3 组操作系统内置 0 体积经典老字体 + 1 个 25KB 铅笔手写子集字体”** 的 6 层字体令牌体系：

| CSS 字体令牌 | 字体栈定义 (`font-family`) | 额外打包体积 | 对应年代切片与适用站点 / 场景 |
| :--- | :--- | :--- | :--- |
| **`--font-modern-sans`** | `'Inter', 'Source Han Sans SC', 'Noto Sans SC', sans-serif` | 主力打包 | **2026 现代校园层**：模拟浏览器外壳、右下角**校聊**、南梧茶馆（`teahouse`）、评课驿站（`rate`）、蓝鲸教学网（`learn`）、校内大模型（`llm`）、算力门户（`next.108`）。 |
| **`--font-modern-mono`** | `'Maple Mono', 'JetBrains Mono', monospace` | 主力打包 | **2026 极客开源层**：开物社官网（`lug`）、CourseGit 代码与 Diff 视图（`git.lug`）、开物工具箱（`tools.lug`）、**Freeshell 现代网页沙盒终端（`shell.lug`）** 及全站现役学号/课号/IP 标签。 |
| **`--font-legacy-admin`** | `'Tahoma', 'Verdana', 'SimSun', 'NSimSun', serif` *(配合 `12px` 字号与 `1px` 细线表格)* | **0 KB (系统内置)** | **2010–2018 官僚政务/后勤层**：**综合教务系统（`jw.nwst.edu.cn`）**、**图书馆老 OPAC 检索表（`lib`）**、**总务处节约型校园能耗监控老后台（`campus`）**——用 `12px 宋体 + Tahoma` 一秒唤醒国内大学生对老派正方教务系统的真实记忆。 |
| **`--font-legacy-term`** | `'Consolas', 'Courier New', 'Fixedsys', 'NSimSun', monospace` *(或 `Maple Mono` 关闭连字 + CRT 微扫描线)* | **0 KB (系统内置)** | **2006–2014 地下封存工业终端层**：阶段三连入的 **`10.4.0.2` 老管理台**、阶段四 **`4102` 实时主控终端**及教务退课报错的 `legacy_scheduler` 原始堆栈——与 2026 Freeshell 的圆润 `Maple Mono` 形成冷硬点阵代差。 |
| **`--font-archive-doc`** | `'FangSong', 'STFangsong', 'SimSun', serif` *(标题配 `'SimHei', 'STZhongsong'`)* | **0 KB (系统内置)** | **2014 校内红头公文与封存档案层**：`10.4.0.2` 档案库中的《D04 实验室紧急封存令》《11·15 清场报告》《Project-04 实验规程》PDF 视图（标准行政公文仿宋正文 + 红色矢量公章）及 1965 版《控制论导论》老铅字印刷正文。 |
| **`--font-handwriting`** | `'ChenYuPencilSubset', 'KaiTi', cursive` *(通过 `pyftsubset` 仅提取批注用到的 ~50 个字符)* | **~25 KB (子集化)** | **手写批注与签字层**：1965 版《控制论导论》第 19 页陈屿留下的铅笔批注、封底纸质借书期限卡借阅人签名、以及封存令上林知远教授的钢笔签字。 |

### 3. 推荐工程目录结构

```text
nwst/
├── docs/                          # 01–09 设定集与技术规范文档
├── src-tauri/                     # Tauri 2.0 Rust 桌面外壳配置（开启 devtools、frameless 与本地 Ollama 代理）
├── public/
│   ├── sw-legacy-gateway.js       # Service Worker（skipWaiting + clients.claim）：为《实验 0》接口注入响应头
│   └── assets/
│       ├── maps/                  # 2001 / 2009 / 2025 三代分层 SVG 矢量总平图
│       └── vfs-public-seed/       # 首屏公开 VFS 镜像（含 Freeshell 与 cs1002a-lab 真 .git 对象库）
└── src/
    ├── adapter/                   # PlatformAdapter：统一封装 Web (OPFS/IndexedDB) 与 Tauri (Native FS/SQL)
    ├── shell-ui/                  # 模拟浏览器外壳（多标签栏、带虚构徽标地址栏、剪贴板抽屉、右下角校聊小窗）
    ├── legacy/                    # 保留清晰 SourceMap 且采用中性工程命名的核心机制模块（防直接剧透谜底）
    │   ├── d04_sync_adapter.ts    # 历史 D04 课程同步钩子与三段式退课工单状态机
    │   ├── lab0_noise_injector.ts # 《实验 0》A/B/C 单点观测噪声注入与 d04_lab_slot Cookie 挂载
    │   ├── f12_console_hooks.ts   # NWLUG ASCII 社徽日志与 window.d04_diag() 脱敏诊断钩子
    │   └── guide_corpus_bridge.ts # 2014 课程资料库桥接器与 b4ctl 协议层会话签名仲裁校验
    ├── kernel/                    # 浏览器内真内核
    │   ├── vfs.ts                 # @zenfs/core POSIX 虚拟文件系统初始化与阶段三加密归档包按需挂载
    │   ├── git-engine.ts          # isomorphic-git 封装（供终端与 CourseGit 网页共用）
    │   ├── posix-shell.ts         # AST 管道解析器与 25+ 内置命令（ls -la / grep / make / sha256sum / scontrol / b4ctl）
    │   ├── crypto-pgp.ts          # Web Crypto SHA-256 / HKDF 密钥派生与 openpgp.js .override_letter.asc 真解密
    │   └── snapshot-diff.ts       # 配置单快照与公文文本双栏/行内 Diff 比对引擎
    ├── sites/                     # 7 大校园子站点视图组件
    │   ├── jw/                    # jw.nwst.edu.cn 综合教务系统
    │   ├── teahouse/              # teahouse.nwst.edu.cn 南梧茶馆 BBS（含微尘校史专栏）
    │   ├── rate/                  # rate.nwst.edu.cn 评课驿站
    │   ├── learn/                 # learn.nwst.edu.cn 蓝鲸教学网（含《实验 0》模块与分院系通讯录）
    │   ├── lug/                   # lug / git.lug / shell.lug / tools.lug / mirrors.lug 开物社生态
    │   ├── campus-lib/            # lib (OPAC) & campus (三代 SVG 叠图 + uPlot 后勤独立能耗监控)
    │   └── nic-hpc/               # nic (干净子网基线与诊断) & next.108 (Slurm) & llm (BM25 + Ollama)
    └── data/                      # 全量校园背景生态数据（40+ 课程、50+ 帖子、100+ OPAC 书目、30+ Slurm 作业）
```
