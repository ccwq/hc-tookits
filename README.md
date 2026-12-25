# hc-tookits 用户手册

> `herdr-core`（`hc`）与 `herdr-app` 的 skill、template、app 侧资产仓，面向已在用 Herdr、想直接复用本仓资产的人。
> 本仓不是上游源码仓：**不安装 Agent CLI，不重写 `hc`**；只收可复用资产与记录用法、决策的 wiki。

## 1. 了解资产

Herdr Core 管理终端与 Agent 会话，`hc` 是它的命令行入口，用于查询会话、给 Agent 发任务、等待完成并取回结果。

模板（template）同时定义**用什么命令启动 Agent**和**Agent 启动后收到的第一条角色指令**；Core 识别后可按模板启动带人设的会话。本仓是这些资产的**真源与分发**来源：

| 资产 | 如何生效 |
|---|---|
| skill | 由宿主入口发现，不需要 Core 参与。 |
| template | 由 Herdr Core 识别，需要落到 Core 的模板目录。 |
| app 侧资产 | 目标是独立的 herdr-app 目录，不进 Core。 |

## 2. 开始之前

前置条件：**Node.js 22+**。仓库没有第三方依赖，不需要 `npm install`；以下命令均从仓库根目录运行。

### 2.1 核对环境与目录

```sh
# 只读探测 hc 会话、模板目录、agent CLI 可用性
node scripts/detect-env.mjs
```

常用目录：

| 用途 | Windows | Linux |
|---|---|---|
| Core 配置目录 | `%APPDATA%\herdr-core\`（本机实测） | `~/.config/herdr-core/`（手册 / 实现约定，非本次实测） |
| Core 配置文件 | `%APPDATA%\herdr-core\config.toml` | `~/.config/herdr-core/config.toml` |
| Core 模板目录 | `%APPDATA%\herdr-core\templates\` | `~/.config/herdr-core/templates/` |
| herdr-app 资产目录 | `%USERPROFILE%\.config\herdr-app\`（本机实测） | `~/.config/herdr-app/`（本仓导出约定） |

- `config.toml` 可缺省，不存在时走默认值。
- 设置 `XDG_CONFIG_HOME` 时，本仓工具优先使用其下的 `herdr-core/`；但实际目录以运行中 Core 的环境为准，给客户端进程临时改该变量不会移动已运行 Core 的目录。
- herdr-app 目录独立，常见子目录有 `mods/`（模块定义）、`layouts/`（布局）、`data/`（模块数据）。
- 两边格式不同：Core 使用 TOML 配置和 Markdown 模板；herdr-app 的模块、布局与数据资产使用 JSON。

## 3. 使用资产

| 资产 | 位置 | 用途 |
|---|---|---|
| `hc-helper` | [skills/hc-helper/](skills/hc-helper/) | 唯一 Herdr Skill：读取当前版本的 `hc --skill`，按需进行模板路由派发、模板创建与分级验证、终端/远端操作；窗口操作另读 `herdr-app --skill`。路由参数见[参数速查](#参数速查hc-helper)。 |
| `pi.md` | [templates/pi.md](templates/pi.md) | 仓库里的模板定义：Pi 的项目默认启动模板。 |
| `qo-infoer.md` | [templates/qo-infoer.md](templates/qo-infoer.md) | 仓库里的模板定义：只做联网检索、出结论并回传的角色。 |
| app 侧资产 | [app/](app/) | 目录已建、镜像家目录布局，但**目前只有说明文档，没有可导出的资产**。 |

两个 `.md` 模板是仓库里的定义，**不保证对应 CLI 在本机可启动**。

## 参数速查（`hc-helper`）

本节是 `hc-helper` Skill 路由参数的**单一语义来源**。参数由 Skill 自身解释，不是 `hc` 或目标 Agent CLI 的参数，不转发给 `hc run` 或目标 Agent CLI。只解析调用开头的一个主路由选项；一次只接受一个主路由选项，多个同时出现时报用法错误；选项值按字面量保留，`--` 终止选项解析；未知选项报用法错误，不默认透传。

**裸提示词（`<prompt>`）约定**：既不是选项、也不在 `--` 之后的自由文本视为自然语言入口，由模型按上下文推断意图，选入现有五个子路由之一或普通 Herdr 操作（例如“执行搜索”按模板选型/派发处理，“创建模板解决这个问题”进入创建流程；推断不是新增路由类型）。显式主路由选项优先，行为不变。推断有歧义，或推断结果可能进入写入、派发但无法确认时，先用交互提问向用户确认，不猜后执行。推断只决定加载哪条子路由，不弱化任何既有门禁、只读边界、确认流程与授权要求。

| 参数 | 性质 | 输入槽位 | 行为 |
|---|---|---|---|
| `-pe` / `--probe-env` | 只读 | 无 | 核对 `HC_TERMINAL_ID`、当前会话、`hc --version`、Core 状态、终端列表和模板目录/识别状态，报告 `ready` / `degraded` / `unavailable` 与降级原因；到此为止，不启动/重启 Core，不创建或派发。 |
| `-qt` / `--query-tpl` | 只读 | `[query]` 可选关键词或精确模板名 | 查询目标 Core 的 `hc templates --json`，排除解析错误，列出已核实候选并分类 `unique` / `multiple` / `none` / `unknown`；不派发、不创建、不执行模板 `command`。 |
| `-vt` / `--verify-tpl` | 只读 | `<template>` 必填模板名或文件路径 | 对文件执行静态校验；已安装到本机模板目录时再查 HC 识别，分层报告静态 / HC / 实跑（默认 skipped）；不覆盖、不启动。 |
| `-ct` / `--create-tpl` | 有门禁写入 | `[description]` 可选自然语言描述或配置 | 整理 → 预览 → 明确确认后写入 → 静态校验 + HC 识别；保留覆盖保护和凭据保护，不隐式实际启动。 |
| `-r` / `--router-tpl` | 派发 | `<prompt>` 必填任务提示词 | 先查询核实目标 Core 模板，按选型决定派发；唯一恰当模板直接使用，多候选询问，无候选询问创建或 CLI，查询失败报告 `unknown`；提示词作为 `hc run --bg ... <template> "<提示词>"` 的模板任务位置参数，不转发 `-r` 给 `hc run`。 |

无路由参数时是普通 Herdr 操作：后台程序、查状态、读终端、发送、等待、接管、远端运行或文件操作，按 `hc --skill` 执行；窗口、Space、Tab、布局和 Mod 先运行 `herdr-app --skill`。`-pe` / `-qt` / `-vt` 只报告或查询，不写入、不派发；`-ct` 必须经过预览与明确确认，实际启动仍需单独授权；`-r` 是否派发由模板选型状态决定，查询失败（`unknown`）不得当作没有模板（`none`）。参数语义变更先改本节，再同步 Skill 正文与 frontmatter `argument-hint`。

## 4. 快速开始：让资产生效

### 4.1 安装 Skill（让宿主发现 `hc-helper`）

Skill 由宿主从 skills 目录发现，不需要 Herdr Core 参与。`skills/hc-helper/` 是唯一真源，各分发入口只建链接指向它；仓库内的 `.agents/skills/`、`.claude/skills/`、`.qoder/skills/` 均不入 Git，克隆后需自行建链。

**仓库内分发**（在本仓内工作时使用，三个宿主目录都要建）：

```sh
# Windows（cmd junction；父目录需先存在）
cmd /c mklink /J ".agents\skills\hc-helper" "skills\hc-helper"
cmd /c mklink /J ".claude\skills\hc-helper" "skills\hc-helper"
cmd /c mklink /J ".qoder\skills\hc-helper"  "skills\hc-helper"

# Linux / macOS（符号链接）
ln -s "$(pwd)/skills/hc-helper" .agents/skills/hc-helper
ln -s "$(pwd)/skills/hc-helper" .claude/skills/hc-helper
ln -s "$(pwd)/skills/hc-helper" .qoder/skills/hc-helper
```

**用户级安装**（在任意项目中使用，以 Claude Code 为例）：

```sh
# Windows：链接目录 <repo>\skills\hc-helper 到 %USERPROFILE%\.claude\skills\hc-helper
cmd /c mklink /J "%USERPROFILE%\.claude\skills\hc-helper" "<repo>\skills\hc-helper"

# Linux / macOS：链接到 ~/.claude/skills/hc-helper
ln -s /path/to/hc-tookits/skills/hc-helper ~/.claude/skills/hc-helper
```

其他宿主按其 skills 目录约定（如用户级 `.agents/skills/`、`.qoder/skills/`）同理建链即可。也可直接复制一份副本使用，但仓库更新后需重新复制；用链接可自动跟随真源。

**验证**：宿主技能列表中出现 `hc-helper`（Claude Code 中调用 `/hc-helper`）。在仓库内可运行 `node scripts/validate-all.mjs`，校验三处分发链接存在且指向真源。完整步骤见[资产规约 §2.2](wiki/asset-specs.md#22-新增一个-skill-的完整步骤)。

### 4.2 模板与 app 资产

模板落到系统目录有**两条并列且独立**的路：

- **复制导出**：逐文件复制到目标目录。目标已存在且内容不同时逐文件询问是否覆盖，覆盖前先备份。
- **整目录链接**：让系统模板目录整体指向仓库 `templates/`。切换前将系统侧原目录完整备份到仓库 `.backup/`，再切换。

```sh
# 复制导出：默认 dry-run，仅预览将要写入什么
node scripts/export-assets.mjs templates
node scripts/export-assets.mjs templates --write

# app 侧资产整目录同步：默认 dry-run，仅预览
node scripts/export-assets.mjs app
node scripts/export-assets.mjs app --write

# 整目录链接：默认只预览，不切换；命令名拼写照旧保留
npm run sync-templete
npm run sync-templete -- --write
```

**已经整目录链接的目标不要再复制导出**：往系统路径写会直接改到仓库真源。Windows 上用 `hc 0.1.23` 实测时，整目录链接也会让 `templates/README.md` 出现在系统模板目录中，并被列为无效模板。

两种方式的完整命令、切换步骤与注意事项见 [templates/README.md](templates/README.md) 与[资产规约 §3.8](wiki/asset-specs.md#38-整目录链接)。

## 5. 校验与维护

```sh
# 静态校验仓库里的 skill / template / app / wiki（只读）
node scripts/validate-all.mjs

# 按显式清单校验 Skill 的 argument-hint（只读）
node scripts/validate-skill.mjs
```

`validate-all.mjs` 只读，不改文件、链接或配置，也**不会重建**本地 junction；校验不通过时退出码为 `1`，无 `FAIL` 时为 `0`（可有 `WARN`）。

## 6. 安全提示

模板里的 `command` 字段会被真正执行，用于启动 Agent CLI；部分模板带**放宽权限的启动参数**。使用前逐条审阅命令本身及其请求的权限，按需改写后再导出，不要照抄不熟悉的命令。复制导出与整目录链接默认只预览，写入需要显式加 `--write`。模板正文里不要混入明文凭据。

## 7. 文档导航

| 我要做的事 | 看这里 |
|---|---|
| 了解仓库规约、真源与提交纪律 | [AGENTS.md](AGENTS.md) |
| 查环境判定：herdr 何时可用、如何降级 | [环境检测](wiki/environment-detection.md) |
| 派发任务、等待与验收、排障 | [派发 SOP](wiki/orchestration-sop.md) |
| 写或改 skill / template / app 资产 | [资产规约](wiki/asset-specs.md) |
| 查命令、退出码与 API | [CLI 速查](wiki/cli-reference.md) |
| 查决策理由、踩坑与历史 | [wiki 索引](wiki/index.md) · [决策记录](wiki/decisions.md) |
| 查模板格式与导出细节 | [templates/README.md](templates/README.md) |
