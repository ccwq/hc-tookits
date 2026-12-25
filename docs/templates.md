# Herdr Template 真源说明

> **`templates/` 是 template 的唯一真源**。每个模板一个 `.md`，格式与 HC 原生**完全一致**——仓库里的文件复制到 HC 模板目录即可生效，无需转换。本说明文档放在 `docs/`，避免被整目录链接带入 HC 模板目录后识别为无效模板。

## 格式（硬约束）

头部是**逐行 `key: value`，不是 YAML**。每行在**第一个冒号**处切分。

```markdown
---
description: 一句话说明这个角色是干什么的
command: qoderclicn --permission-mode bypass_permissions
---
# 角色标题

正文即启动时发出的**首条消息**指令……
```

| 字段 | 必需 | 说明 |
|---|---|---|
| `description` | 强烈建议 | 角色用途一句话。`hc templates` 会列出它 |
| `command` | **必需** | 启动命令。**模型与思考强度写在这里**（如 `claude --model sonnet`），没有独立的 model 字段。必须以可移植短命令（如 `claude`、`codex`、`pi`）开头，不得使用绝对/相对路径、`~/`、`$HOME` 或 `.exe` / `.cmd` / `.bat` / `.ps1` / `.com` 后缀；`validate-all` 会 FAIL |
| `ready` | 否 | 仅接受 `quiet` |
| `submit` | 否 | 提交键 |
| `stop` | 否 | 停止键 |
| `paste_gap_ms` | 否 | 非负安全整数 |

**禁止**：未知字段、重复字段、YAML 风格头部、`name:` 字段（注册名取文件名 stem，写了反而多余）。

## 导出

模板目录在 Windows 上是 `%APPDATA%\herdr-core\templates\`（**不是** `hc --skill` 手册写的 `~/.config/herdr-core/templates/`——那是 Linux 路径）。导出前必须先探测两个候选，见 [environment-detection.md](../wiki/environment-detection.md) §4。

复制导出仍可用，覆盖前逐文件确认。若要让系统模板目录直接指向本目录，在仓库根目录运行 `npm run setup`（预检 + 整目录链接 + Skill 安装，逐项确认）或 `npm run sync-templete` 预览；确认后才用 `npm run sync-templete -- --write` 切换。旧系统目录先备份到仓库的 `.backup/tpl-<日期时间>/`。`templates/` 只放模板文件，说明文档已移至 `docs/templates.md`，详见[资产规约](../wiki/asset-specs.md#38-整目录链接)。

## 校验

从仓库根目录运行：

```sh
node scripts/validate-all.mjs
```

会校验本目录每个 `.md` 的头部字段、正文非空、`command` 存在且为可移植短命令（非路径、无平台后缀，否则 FAIL），并与 HC 实际模板目录做内容比对（不一致报 WARN，不报 FAIL）。

## 当前模板

**已知可移植性缺口**：`flash-cc-yolo` 和 `v200-ui-minimax` 的 `command` 虽用短命令 `claude`，但固定的 `--model` 值依赖本地模型别名。换环境须核对该别名，不把短命令校验通过当作模型可用。本轮仅记录，不修改这两个模板；显式按 Worker 派发时见 [模型发现与冲突处理](../skills/hc-helper/references/model-discovery.md)。

| 文件 | 命令 | 说明 |
|---|---|---|
| [claude-ha-yolo.md](../templates/claude-ha-yolo.md) | `claude --dangerously-skip-permissions` | Claude Code 工程实施：适合已明确授权的本地开发、测试与复核 |
| [flash-cc-yolo.md](../templates/flash-cc-yolo.md) | `claude --model ccs-claude-minimax-3--minimax-m3.1-flash --dangerously-skip-permissions` | Claude Code Flash 实施：默认 MiniMax M3.1 Flash，仅用于已授权的隔离 worktree |
| [v200-ui-minimax.md](../templates/v200-ui-minimax.md) | `claude --model ccs-claude-minimax-3--minimax-m3.1-flash --permission-mode manual` | v200 Admin/GIS 隔离候选返工：保留常规权限确认 |
| [pi.md](../templates/pi.md) | `pi --perm yolo` | Pi 通用执行：在授权范围内自主调用工具 |
| [qo-infoer.md](../templates/qo-infoer.md) | `qoderclicn --permission-mode bypass_permissions` | 联网检索工具人：只出结论、落盘后单行回传 |
