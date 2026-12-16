# hc-tookits

> `herdr-core`（`hc`）与 `herdr-app` 的 skill、template、app 侧资产仓。写给已经在用 Herdr、想直接复用这些资产的人。

本仓不是上游源码仓：**不安装 Agent CLI，不重写 `hc`**。它只收两类东西——可复用的资产，以及记录用法与决策的 wiki。

## Herdr Core 是什么

Herdr Core 管理终端与 Agent 会话。`hc` 是它的命令行入口，用来查询会话、给 Agent 发任务、等待任务完成并取回结果。

模板（template）把两件事打包在一起：**用什么命令启动 Agent**，以及 **Agent 启动后收到的第一条角色指令**。Core 识别到模板后，就能用它启动一个带好人设的会话。

本仓的职责是这些资产的**真源与分发**。三类资产的落地位置各不相同：

- **skill** —— 由宿主入口发现，不需要 Core 参与；
- **template** —— 由 Herdr Core 识别，需要落到 Core 的模板目录；
- **app 侧资产** —— 目标是**独立的 herdr-app 目录**，不进 Core。

## 常用目录

| 用途 | Windows | Linux |
|---|---|---|
| Core 配置目录 | `%APPDATA%\herdr-core\`（本机实测） | `~/.config/herdr-core/`（手册 / 实现约定，非本次实测） |
| Core 配置文件 | `%APPDATA%\herdr-core\config.toml` | `~/.config/herdr-core/config.toml` |
| Core 模板目录 | `%APPDATA%\herdr-core\templates\` | `~/.config/herdr-core/templates/` |
| herdr-app 资产目录 | `%USERPROFILE%\.config\herdr-app\`（本机实测） | `~/.config/herdr-app/`（本仓导出约定） |

- `config.toml` **可缺省**：不存在时走默认值。
- 设了 `XDG_CONFIG_HOME` 时，本仓工具优先用它下面的 `herdr-core/`。但**实际以运行中 Core 的环境为准**——给客户端进程临时改这个变量，不会移动已运行 Core 的目录。
- herdr-app 目录是独立的，常见子目录有 `mods/`（模块定义）、`layouts/`（布局）、`data/`（模块数据）。
- 两边的资产格式不同：Core 使用 TOML 配置和 Markdown 模板；本仓的 herdr-app 模块、布局和数据资产使用 JSON。

## 可用资产

| 资产 | 位置 | 做什么 |
|---|---|---|
| `hc-template-creator` | [skills/hc-template-creator/](skills/hc-template-creator/) | 创建 Herdr 模板：整理人设与启动命令 → 预览待确认配置 → 确认后创建 → 分级验证（静态校验 / HC 识别 / 可选实跑）。 |
| `hc-tpl` | [skills/hc-tpl/](skills/hc-tpl/) | 只做**已识别模板**的选型提醒：查 `hc templates` 的结果，按任务给一句「可选 tpl」建议。不负责派发，也不负责写模板。 |
| `pi.md` | [templates/pi.md](templates/pi.md) | 仓库里的模板定义：Pi 的项目默认启动模板。 |
| `qo-infoer.md` | [templates/qo-infoer.md](templates/qo-infoer.md) | 仓库里的模板定义：只做联网检索、出结论并回传的角色。 |
| app 侧资产 | [app/](app/) | 目录已建、布局与家目录镜像，但**目前只有说明文档，没有可导出的资产**。 |

两个 `.md` 模板是仓库里的模板定义，**不保证对应的 CLI 在本机可启动**。

## 快速开始（只读命令）

前置条件：**Node.js 22+**。仓库没有第三方依赖，不需要 `npm install`。从仓库根目录运行：

```sh
# 探测 hc 会话、模板目录、agent CLI 可用性
node scripts/detect-env.mjs

# 模板导出 dry-run：只打印将要写入什么，不动任何文件
node scripts/export-assets.mjs templates

# 静态校验仓库里的 skill / template / app / wiki
node scripts/validate-all.mjs
```

另外一条只读入口是整目录链接的预览（**只预览，不切换**，命令名拼写照旧保留）：

```sh
npm run sync-templete
```

这几条都不会写系统目录；`validate-all.mjs` 也**不会重建**本地 junction。首次克隆后如何把 skill 分发到 `.agents/`、`.claude/`、`.qoder/`、`.trae/`，见[资产规约 §2.2](wiki/asset-specs.md#22-新增一个-skill-的完整步骤)。

## 写入与切换系统目录

模板落到系统目录有**两条并列且独立**的路：

- **复制导出** —— 逐个文件复制过去。目标已存在且内容不同时逐文件询问是否覆盖，覆盖前先备份。
- **整目录链接** —— 让系统的模板目录整体指向仓库 `templates/`。切换前把系统侧原目录完整备份到仓库 `.backup/`，再切换。

**已经整目录链接的目标不要再复制导出**：往系统路径写会直接改到仓库真源。Windows 上用 `hc 0.1.23` 实测时，整目录链接也让 `templates/README.md` 出现在系统模板目录中，并被列为无效模板。

两种方式的完整命令、切换步骤与注意事项见 [templates/README.md](templates/README.md) 与[资产规约 §3.8](wiki/asset-specs.md#38-整目录链接)。

## 安全提示

模板里的 `command` 字段会被真正执行，用来启动 Agent CLI；部分模板带**放宽权限的启动参数**。使用前请逐条审阅命令本身和它请求的权限，按需改写后再导出，不要照抄不熟悉的命令。

复制导出与整目录链接默认都只预览，写入需要显式加 `--write`。模板正文里不要混入明文凭据。

## 文档导航

| 我要做的事 | 看这里 |
|---|---|
| 了解仓库规约、真源与提交纪律 | [AGENTS.md](AGENTS.md) |
| 查环境判定：herdr 何时可用、如何降级 | [环境检测](wiki/environment-detection.md) |
| 派发任务、等待与验收、排障 | [派发 SOP](wiki/orchestration-sop.md) |
| 写或改 skill / template / app 资产 | [资产规约](wiki/asset-specs.md) |
| 查命令、退出码与 API | [CLI 速查](wiki/cli-reference.md) |
| 查决策理由、踩坑与历史 | [wiki 索引](wiki/index.md) · [决策记录](wiki/decisions.md) |
| 查模板格式与导出细节 | [templates/README.md](templates/README.md) |
