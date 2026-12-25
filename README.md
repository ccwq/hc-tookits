# hc-tookits 用户手册

> `herdr-core`（`hc`）与 `herdr-app` 的 skill、template、app 侧资产仓，面向已在用 Herdr、想直接复用本仓资产的人。
> 本仓不是上游源码仓：**不安装 Agent CLI，不重写 `hc`**；只收可复用资产与记录用法、决策的 wiki。
> 本仓主要自用，公开仅作备份与分享；以 MIT 许可发布，见 [LICENSE](LICENSE)。

## 安装 Skill

```sh
# 安装 hc-helper（项目级，在需要使用 skill 的项目目录执行）
npx skills add ccwq/hc-tookits/skills/hc-helper

# 全局安装（用户级，任意项目可用），并跳过交互确认
npx skills add ccwq/hc-tookits/skills/hc-helper -g -y
```

- 安装后宿主技能列表出现 `hc-helper`（Claude Code 中调用 `/hc-helper`）。
- 常用选项：`-g` 全局安装；`-a <agent>` 指定宿主（如 `-a claude-code`）；`-y` 跳过确认；`--copy` 复制而非链接。
- 管理：`npx skills list` 查看已安装，`npx skills update` 更新。
- 一条命令初始化：`npm run setup`（预检 → 关联全局模板目录 → 安装 Skill，逐项确认）。
- Skill 由宿主发现，**不需要 Herdr Core 参与**；本仓开发时的 `npx skills` 安装方式见[深度论证 · Skill 安装与分发](#skill-安装与分发)。

## 核心要点

- **Skill 一条命令安装**：`npx skills add ccwq/hc-tookits/skills/hc-helper` 即可让宿主发现 `hc-helper`。
- **模板要落到 Core 目录才生效**：`templates/*.md` 由 `hc` 识别，需复制导出或整目录链接到 Core 模板目录。
- **app 侧资产独立**：目标是 `herdr-app` 家目录的 JSON 资产，目前仓库只有说明文档，没有可导出资产。
- **仓库是资产真源**：`skills/`、`templates/`、`app/` 为唯一真源；改动后跑 `node scripts/validate-all.mjs` 校验。

## 速览结论

只想用 Skill：执行 `npx skills add ccwq/hc-tookits/skills/hc-helper` 即可，其余无需本仓代码；也可在仓库根运行 `npm run setup` 一次完成预检、模板目录关联与 Skill 安装。
想用模板或 app 资产：先 `node scripts/detect-env.mjs` 核对本机目录，再从仓库根执行 `node scripts/export-assets.mjs templates --write`（app 用 `app`）、或 `npm run sync-templete -- --write` 整目录链接。
本仓不安装 Agent CLI；模板里的启动命令能否运行取决于你本机的 CLI 与权限。

---

> **快速阅读到此结束。**
> 以下逐项展开：资产如何生效、Skill 的安装与开发时分发、模板与 app 资产的导出路径、`hc-helper` 参数速查、校验与安全边界。
>
> - [资产与生效方式](#资产与生效方式)
> - [Skill 安装与分发](#skill-安装与分发)
> - [模板与 app 资产生效](#模板与-app-资产生效)
> - [参数速查 hc-helper](#参数速查hc-helper)
> - [校验与维护](#校验与维护)
> - [边界与行动](#边界与行动)

## 资产与生效方式

Herdr Core 管理终端与 Agent 会话，`hc` 是它的命令行入口，用于查询会话、给 Agent 发任务、等待完成并取回结果。

模板（template）同时定义**用什么命令启动 Agent**和**Agent 启动后收到的第一条角色指令**；Core 识别后可按模板启动带人设的会话。本仓是这些资产的**真源与分发**来源：

| 资产 | 如何生效 |
|---|---|
| skill | 由宿主入口发现，不需要 Core 参与。 |
| template | 由 Herdr Core 识别，需要落到 Core 的模板目录。 |
| app 侧资产 | 目标是独立的 herdr-app 目录，不进 Core。 |

| 资产 | 位置 | 用途 |
|---|---|---|
| `hc-helper` | [skills/hc-helper/](skills/hc-helper/) | 唯一 Herdr Skill：读取当前版本的 `hc --skill`，按需进行模板路由派发、模板创建与分级验证、终端/远端操作；窗口操作另读 `herdr-app --skill`。路由参数见[参数速查](#参数速查hc-helper)。 |
| `pi.md` | [templates/pi.md](templates/pi.md) | 仓库里的模板定义：Pi 的项目默认启动模板。 |
| `qo-infoer.md` | [templates/qo-infoer.md](templates/qo-infoer.md) | 仓库里的模板定义：只做联网检索、出结论并回传的角色。 |
| app 侧资产 | [app/](app/) | 目录已建、镜像家目录布局，但**目前只有说明文档，没有可导出的资产**。 |

两个 `.md` 模板是仓库里的定义，**不保证对应 CLI 在本机可启动**。

## Skill 安装与分发

### 安装（`npx skills add`）

- 仓库 + path 形式：`npx skills add ccwq/hc-tookits/skills/hc-helper`。
- 在其他项目执行（项目级）：`npx skills add ccwq/hc-tookits/skills/hc-helper`；全局（用户级）：加 `-g`。
- 本仓开发（项目级，本地真源）：`npx skills install` 或 `npx skills add ./skills/hc-helper -p -y`（见下节）。
- 仅列出仓库可用 skill、不安装：`npx skills add ccwq/hc-tookits --list`。
- 安装后宿主技能列表中出现 `hc-helper`，Claude Code 中可调用 `/hc-helper`。

### 一条命令初始化（`npm run setup`）

需已克隆本仓，从仓库根运行：

```sh
npm run setup                # 交互：预检 → 关联全局 hc 模板目录 → 安装 Skill，逐项确认
npm run setup -- --dry-run   # 只预览，不写入
npm run setup -- --yes       # 跳过确认（非 TTY 环境必须加此参数才写入）
npm run setup -- --copy      # 模板改用复制导出（默认整目录链接）
npm run setup -- --project   # Skill 用本地 skills/hc-helper 装到当前项目（默认 -g 全局）
```

- 预检只读报告（平台、全局模板目录、hc / npx 可用性），不阻断后续步骤。
- 模板默认建立整目录链接（Windows junction / 其他平台符号链接）指向仓库 `templates/`；已有全局目录先备份到仓库 `.backup/tpl-<时间戳>/` 再切换。
- Skill 步骤默认执行 `npx skills add ccwq/hc-tookits/skills/hc-helper -g -y`；`--project` 时执行 `npx skills add ./skills/hc-helper -p -y`。
- 单步失败不影响其他步骤，最后汇总；有失败时退出码非 0。

### 仓库内开发安装（`npx skills`）

仓库内安装由 `npx skills` 统一管理：真源仍是 `skills/hc-helper/`，安装产物 `.agents/skills/hc-helper` 副本与 `.claude/skills/hc-helper` 符号链接均不入 Git（`.gitignore` 排除）。

```sh
# 克隆后按 skills-lock.json 恢复
npx skills install

# 或从本地真源安装 / 修改 skill 后同步
npx skills add ./skills/hc-helper -p -y
```

- 修改 `skills/hc-helper/` 后重跑 `npx skills add ./skills/hc-helper -p -y`，同时刷新 `skills-lock.json` 的 `computedHash`。
- `node scripts/validate-all.mjs` 校验 `.agents/skills/hc-helper` 副本与真源内容一致、`.claude/skills/hc-helper` 为指向副本的符号链接；不再校验 `.qoder`。
- **这是仓库开发内部用的安装，不是普通用户的安装方式。** 完整步骤见[资产规约 §2.2](wiki/asset-specs.md#22-新增一个-skill-的完整步骤)。

## 模板与 app 资产生效

### 开始之前

前置条件：**Node.js 22+**。仓库没有第三方依赖，不需要 `npm install`；以下命令均从仓库根目录运行。

```sh
# 只读探测 hc 会话、模板目录、agent CLI 可用性
node scripts/detect-env.mjs
```

常用目录：

| 用途 | Windows | Linux |
|---|---|---|
| Core 配置目录 | `%APPDATA%\herdr-core\`（本机实测） | `~/.config/herdr-core/`（手册 / 实现约定，非本次实测） |
| Core 配置文件 | `%APPDATA%\herdr-core\config.toml` | `~/.config/herdr-core\config.toml` |
| Core 模板目录 | `%APPDATA%\herdr-core\templates\` | `~/.config/herdr-core/templates/` |
| herdr-app 资产目录 | `%USERPROFILE%\.config\herdr-app\`（本机实测） | `~/.config/herdr-app/`（本仓导出约定） |

- `config.toml` 可缺省，不存在时走默认值。
- 设置 `XDG_CONFIG_HOME` 时，本仓工具优先使用其下的 `herdr-core/`；但实际目录以运行中 Core 的环境为准，给客户端进程临时改该变量不会移动已运行 Core 的目录。
- herdr-app 目录独立，常见子目录有 `mods/`（模块定义）、`layouts/`（布局）、`data/`（模块数据）。
- 两边格式不同：Core 使用 TOML 配置和 Markdown 模板；herdr-app 的模块、布局与数据资产使用 JSON。

### 两条并列且独立的导出路径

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

**已经整目录链接的目标不要再复制导出**：往系统路径写会直接改到仓库真源。Windows 上用 `hc 0.1.23` 实测时，整目录链接会把 `templates/` 下所有 `.md` 暴露给系统模板目录；原 `templates/README.md` 曾被列为无效模板，2026-12-25 已移至 `docs/templates.md`。

两种方式的完整命令、切换步骤与注意事项见 [docs/templates.md](docs/templates.md) 与[资产规约 §3.8](wiki/asset-specs.md#38-整目录链接)。

## 参数速查（`hc-helper`）

本节是 `hc-helper` Skill 路由参数的**单一语义来源**。参数由 Skill 自身解释，不是 `hc` 或目标 Agent CLI 的参数，不转发给 `hc run` 或目标 Agent CLI。只解析调用开头的一个主路由选项；一次只接受一个主路由选项，多个同时出现时报用法错误；选项值按字面量保留，`--` 终止选项解析；未知选项报用法错误，不默认透传。

**裸提示词（`<prompt>`）约定**：既不是选项、也不在 `--` 之后的自由文本视为自然语言入口，由模型按上下文推断意图，选入现有五个子路由之一或普通 Herdr 操作（例如“执行搜索”按模板选型/派发处理，“创建模板解决这个问题”进入创建流程；推断不是新增路由类型）。显式主路由选项优先，行为不变。推断有歧义，或推断结果可能进入写入、派发但无法确认时，先用交互提问向用户确认，不猜后执行。推断只决定加载哪条子路由，不弱化任何既有门禁、只读边界、确认流程与授权要求。

| 参数 | 性质 | 输入槽位 | 行为 |
|---|---|---|---|
| `--readme` | 只读加载 | 无，单独使用 | `HC_TERMINAL_ID` 去空白后非空才加载 [Herdr 会话规约](skills/hc-helper/references/readme.md) 和当前分支的参考页，随后回到原任务。此路由不调用 Herdr 命令、不做模型发现、不授予操作权限。 |
| `-pe` / `--probe-env` | 只读 | 无 | 核对 `HC_TERMINAL_ID`、当前会话、`hc --version`、Core 状态、终端列表和模板目录/识别状态，报告 `ready` / `degraded` / `unavailable` 与降级原因；到此为止，不启动/重启 Core，不创建或派发。 |
| `-qt` / `--query-tpl` | 只读 | `[query]` 可选关键词或精确模板名 | 查询目标 Core 的 `hc templates --json`，排除解析错误，列出已核实候选并分类 `unique` / `multiple` / `none` / `unknown`；不派发、不创建、不执行模板 `command`。 |
| `-vt` / `--verify-tpl` | 只读 | `<template>` 必填模板名或文件路径 | 对文件执行静态校验；已安装到本机模板目录时再查 HC 识别，分层报告静态 / HC / 实跑（默认 skipped）；不覆盖、不启动。 |
| `-ct` / `--create-tpl` | 有门禁写入 | `[description]` 可选自然语言描述或配置 | 整理 → 预览 → 明确确认后写入 → 静态校验 + HC 识别；保留覆盖保护和凭据保护，不隐式实际启动。 |
| `-r` / `--router-tpl` | 派发 | `<prompt>` 必填任务提示词 | 先查询核实目标 Core 模板，按选型决定派发；唯一恰当模板直接使用，多候选询问，无候选询问创建或 CLI，查询失败报告 `unknown`；提示词作为 `hc run --bg ... <template> "<提示词>"` 的模板任务位置参数，不转发 `-r` 给 `hc run`。 |

无路由参数时是普通 Herdr 操作：后台程序、查状态、读终端、发送、等待、接管、远端运行或文件操作，按 `hc --skill` 执行；窗口、Space、Tab、布局和 Mod 先运行 `herdr-app --skill`。`-pe` / `-qt` / `-vt` 只报告或查询，不写入、不派发；`-ct` 必须经过预览与明确确认，实际启动仍需单独授权；`-r` 是否派发由模板选型状态决定，查询失败（`unknown`）不得当作没有模板（`none`）。参数语义变更先改本节，再同步 Skill 正文与 frontmatter `argument-hint`。

## 校验与维护

```sh
# 静态校验仓库里的 skill / template / app / wiki（只读）
node scripts/validate-all.mjs

# 按显式清单校验 Skill 的 argument-hint（只读）
node scripts/validate-skill.mjs
```

`validate-all.mjs` 只读，不改文件、链接或配置，也**不会运行 `npx skills` 或重建安装产物**；校验不通过时退出码为 `1`，无 `FAIL` 时为 `0`（可有 `WARN`）。

## 边界与行动

**安全提示**：模板里的 `command` 字段会被真正执行，用于启动 Agent CLI；部分模板带**放宽权限的启动参数**。使用前逐条审阅命令本身及其请求的权限，按需改写后再导出，不要照抄不熟悉的命令。复制导出与整目录链接默认只预览，写入需要显式加 `--write`。模板正文里不要混入明文凭据。本仓以 MIT License 发布，见 [LICENSE](LICENSE)。

**下一步与验证**：

1. 安装 Skill 后，在宿主技能列表确认 `hc-helper` 存在（Claude Code 调用 `/hc-helper`）。
2. 导出模板后，用 `hc templates --json` 确认 Core 识别到对应模板。
3. 修改资产后，运行 `node scripts/validate-all.mjs`，无 FAIL 再提交。

| 我要做的事 | 看这里 |
|---|---|
| 了解仓库规约、真源与提交纪律 | [AGENTS.md](AGENTS.md) |
| 查环境判定：herdr 何时可用、如何降级 | [环境检测](wiki/environment-detection.md) |
| 派发任务、等待与验收、排障 | [派发 SOP](wiki/orchestration-sop.md) |
| 写或改 skill / template / app 资产 | [资产规约](wiki/asset-specs.md) |
| 查命令、退出码与 API | [CLI 速查](wiki/cli-reference.md) |
| 查决策理由、踩坑与历史 | [wiki 索引](wiki/index.md) · [决策记录](wiki/decisions.md) |
| 查模板格式与导出细节 | [docs/templates.md](docs/templates.md) |
