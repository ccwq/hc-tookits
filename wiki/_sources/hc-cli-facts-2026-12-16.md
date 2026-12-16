# 事实底稿：herdr-core `hc` CLI 与 herdr-app（2026-12-16 实测）

> **本文件性质**：原始探测记录，供 wiki 各页引用。**不写"现在如何"**——只记录「在某个日期/某个版本上观测到什么」。
> **采集日期**：2026-12-16 ｜ **hc 版本**：`hc 0.1.23` ｜ **平台**：Windows 11 Pro 10.0.26300
> **采集方式**：实机执行 `hc --help` / `hc <cmd> --help` / `hc --skill` / `hc server status --json` / `hc ls --all --json` / `hc templates --json` / `hc schema --json`，及磁盘探测。

---

## 1. 身份与安装位置（2026-12-16 实测）

| 项 | 值 |
|---|---|
| `hc` 可执行 | `C:\Users\Administrator\AppData\Local\Programs\herdr-core\hc.exe` |
| `hc --version` | `hc 0.1.23` |
| `herdr-app` 可执行 | `C:\Users\Administrator\AppData\Local\Programs\herdr-app\herdr-app.exe` |
| `herdr-app --skill` | 228 行 |
| `hc --skill` | 335 行（官方手册，随版本更新） |
| core 运行时状态目录 | `C:\Users\Administrator\AppData\Local\herdr-core\default\`（含 `core.json` `core.lock` `core.log` `docs.json` `holder.log` `machines.json` `peers.json` `terminals.json` `screens/` `execs/` `files/`） |
| 旧版 herdr（非 core） | `C:\Users\Administrator\AppData\Roaming\herdr\`（`config.toml` 仅 `onboarding = false`）；`C:\Users\Administrator\.herdr\packages\standalone\releases\0.9.5-x86_64-pc-windows-msvc\herdr.exe` |
| herdr-resume 集成 | `C:\Users\Administrator\AppData\Local\herdr-resume\hook.ps1` |

> ⚠️ **区分**：`herdr`（旧终端复用器）与 `herdr-core`（`hc`）是两个产品。`hc --skill` 手册首行即声明："It is not `herdr`, the older terminal multiplexer."

### 1.1 agent CLI 入口的实测差异（2026-12-16，`detect-env.mjs` 探测）

**PATH 命中 ≠ 可用入口。** 本机三个 agent CLI 的真实情况：

| 命令 | PATH 命中 | 原生入口 | 能否直接 spawn |
|---|---|---|---|
| `claude` | Volta shim（`claude.ps1` / `claude.cmd` / 无扩展名 sh 脚本） | `C:\Users\Administrator\.local\bin\claude.exe`（版本 `2.1.296 (Claude Code)`，已验证） | **只有原生 `claude.exe` 可以**。Node `spawnSync` 对无扩展名文件报 ENOENT |
| `codex` | `C:\Users\Administrator\AppData\Local\Volta\tools\image\node\24.11.0\codex.cmd` | 无 | 否（`.cmd` shim） |
| `qoder` | **PATH 上完全不存在** | — | — |
| `qoderclicn` | `C:\Users\Administrator\AppData\Local\Volta\tools\image\node\24.11.0\qoderclicn.cmd` | 无 | 否（`.cmd` shim） |

⚠️ **`qoder` 与 `qoderclicn` 是两个不同的可执行名。** 仓库模板 `templates/qo-infoer.md` 的 `command` 用的是 **`qoderclicn`**，而 `qoder` 本身不在 PATH 上——只探 `qoder` 会漏报可用入口。`detect-env.mjs` 已同时探测两者。

> 📌 这与全局 `CLAUDE.md` 的 Windows 派发规矩一致：「优先用已安装的原生 `claude.exe`；npm 全局安装从 `npm root -g` 查找。无可用安装时，仅复用 `npx` 已有缓存；不运行 `npx` 触发下载，不写死缓存或 Node 版本路径。」

---

## 2. 环境变量（2026-12-16 实测）

| 变量 | 实测值 | 语义 |
|---|---|---|
| `HC_TERMINAL_ID` | `t1f9` | **当前 Agent 自己所在的终端地址**。形态 `t` + 十六进制地址。 |
| `HC_SCOPE` | `0-dc1c1c6a761c5843f6c994cd6a217cbd` | 终端间互相寻址的 scope（`0-<32位hex>`） |
| `HC_TERMINAL_SOCKET` | `\\.\pipe\herdr-core-Administrator-default.sock` | Windows 命名管道 |

> 📌 **判定规则（来自全局 CLAUDE.md，已固化）**：`HC_TERMINAL_ID` 为空 ⇒ 无 HC 会话 ⇒ 禁用 herdr 诸特性，改用普通 subagent 或主代理。
> 📌 **本机现状**：非空（`t1f9`），故 herdr 特性可用。

---

## 3. CLI 表面（2026-12-16，`hc 0.1.23`）

### 3.1 全局约定
- `<t>` 寻址：`t7` / `t1b` / 名字 / `machine/t7`。`attach read get kill rm wait interrupt` 省略 `<t>` 时**自动选一个终端**。
- **输出格式**：管道输出**默认 JSON**；例外——`run`、`exec`、`read`、`file read` 输出**文本**。终端内默认非 JSON（需 `--json`）。
- `hc ls --table` 强制定宽表格（适合管道/捕获场景）。
- 全局选项：`--json`、`-V --version`、`--licenses`。

### 3.2 各命令精确 flag

| 命令 | 参数 | flag |
|---|---|---|
| `run` | `[ARGV]...` | `--json` `--name <NAME>`（1-32 字符 `a-z0-9-_`）`--cwd` `--on <MACHINE>` `--label <K=V>`(可重复) `--parent` `--no-parent` `--no-notify` `--outlive-parent` `--rm` `--keep` `--bg` `--timeout <S>` |
| `ls` | — | `--all` `--json` `--label <K=V>`(可重复) `--table` |
| `get` | `[TERMINAL]` | `--json` |
| `attach` | `[TERMINAL]` | `--json` `--observe` `--history <N>`（默认 0） |
| `read` | `[TERMINAL]` | `--json` `--lines <N>`（默认 0） |
| `kill` | `[TERMINAL]` | `--json` |
| `rm` | `[TERMINAL]` | `--json` |
| `label` | `<TERMINAL> <K=V>...` | `--json`（`key=` 空值即移除该 label） |
| `keep` | `<TERMINAL>` | `--json` `--off` |
| `send` | `<TERMINAL> <TEXT>` | `--force` `--json` `--if <STATUS>`（`idle`\|`working`）`--wait` `--timeout <S>` |
| `keys` | `<TERMINAL> <KEYS>...` | `--json`（键名：`enter` `esc` `tab` `up` `ctrl+c` `alt+x` `f5` `a` …） |
| `interrupt` | `[TERMINAL]` | `--json` `--timeout <S>`（默认 10） |
| `wait` | `[TERMINAL]` | `--children <any\|all>` `--json` `--output <TEXT>` `--timeout <S>`（默认取 config `wait_timeout`，否则 180） |
| `put` | `<TERMINAL> <FILE>` | `--json` |
| `exec` | `[ARGV]...` | `--json` `--on` `--cwd` `--env <K=V>`(可重复) `--timeout <S>`（默认 60，≤600）`-i/--stdin` |
| `file` | `read\|write\|edit` | 顶层 `--json`；`read` 有 `--offset --limit`；`edit` 有 `--old --new`（可重复，**全成或全不成**） |
| `templates` | — | `--json` |
| `events` | — | `--json` `--terminal` `--children-of` `--label <K=V>`(可重复) `--doc <NAME>`(可重复，尾 `*` 为前缀) |
| `server` | `start\|stop\|status\|restart` | `--json` |
| `update` | — | `--from <FILE>` `--json` `--version <X.Y.Z>` `--force` |
| `machine` | `add\|ls\|login\|update\|rename\|rm` | `--json`；`add` 支持 `--via` `--temporary` `--session` |
| `connect` | — | `--json` `--session <SESSION>` |
| `schema` | — | `--json` |

### 3.3 退出码（2026-12-16 实测）
```
3  = not_found        7 = needs_target     9 = blocked
10 = status_mismatch  11 = finished
124 = hc run 超时（程序仍在跑，打印 "[hc] still running as t3"）
1  = spawn_failed 等一般错误
```
错误统一形状：`{"error":{"kind":"...","message":"...","hint":"..."}}`，走 stderr。

实测样本：
```
hc get tZZZ        → exit 3, {"error":{"kind":"not_found","message":"no terminal \"tZZZ\"","hint":"see `hc ls --all`"}}
hc wait tZZZ       → exit 3（同上）
hc file read C:/nope.txt → exit 3, {"error":{"kind":"not_found","message":"no file C:/nope.txt","hint":"check the path, or hc exec ls"}}
hc exec --json echo hi  → exit 1, {"error":{"kind":"spawn_failed","message":"cannot start echo: program not found"}}
```

### 3.4 JSON 输出形状（实测样本）

`hc ls --all --json`：
```json
{"hidden_finished":0,
 "machines":[{"name":"10.6.8.14","state":"connected"}],
 "terminals":[
  {"address":"t57","agent":"C:\\Program Files\\PowerShell\\7\\pwsh.exe","cwd":"E:\\project\\yh-construction-land","name":"hr-resume-test-20261123","state":"live","turn":0},
  {"address":"t17x","agent":"pwsh","cwd":"...","name":"admin-a9-fix","parent":"t12q","reason":"stopped_by_restart","state":"finished","turn":1,"where":"tr-ui-skills / 1"},
  {"address":"t199","agent":"claude-code","cwd":"...","exit_code":1,"reason":"killed","state":"finished","turn":1,"where":"tr-ui-skills / 2"}]}
```
Terminal 对象可选键：`address agent cwd name parent reason state status turn where exit_code`。
- `state` ∈ `live | finished`
- `status` ∈ `idle | working | done | blocked`
- `reason` ∈ `killed | exited | host_shutdown | stopped_by_restart`

`hc templates --json`：
```json
{"templates":[{"command":"qoderclicn --permission-mode bypass_permissions","description":"Qoder 联网检索临时会话：…","name":"qo-infoer"}]}
```
`TemplateInfo` 字段：`name` `description` `command` `error`（**无 body、无 model**）。

`hc server status --json`（实测）：
```json
{"core":{"id":"7db03462ea283324ac8414c3ba092713","name":"rj-tr48"},"finished":10,
 "holder":{"current":true,"instance":"0cc53c035d9cb5ff7f40fbf7f53a1dc7","pid":39628,"terminals":28},
 "holders":[{"current":true,"instance":"…","pid":39628,"terminals":28}],
 "installed_by":null,"keeps_running_after_logout":null,"live":28,"logout_linger_user":null,
 "pid":35260,"uptime_ms":351961154,"version":"0.1.23"}
```
`StatusResult` required：`core version pid uptime_ms holders live finished`。

`hc ls --all --table`（实测）：
```
                 NAME                     AGENT                                   WHERE                            STATUS
○ t57            hr-resume-test-20261123  C:\Program Files\PowerShell\7\pwsh.exe  E:\project\yh-construction-land  running
● t106                                    claude-code                             tr-ui-skills / 1                 working
○ └─ t17x        admin-a9-fix             pwsh                                    tr-ui-skills / 1                 ended
○ └─ t19p        iat-clean3               claude                                  tr-ui-skills / 1                 exit 126
○ 10.6.8.14/t1                            bash                                    home / main                      running
```
- `○` = 无 agent 状态上报；`●` = agent 有 status；`└─` 缩进 = 子终端（有 parent）。
- STATUS 文本：`running working done idle blocked ended exit N`
- 实测规模：`hc ls --all` 共 66 条（本地 38 + 远端 `10.6.8.14` 28）；`hidden_finished: 0`。

### 3.5 `wait` 的 `--output` / `--children`
- `--output <TEXT>`：**只匹配 wait 开始之后打印的内容**（程序而非 agent 适用）。"Blocked, error or exit end it too."
- `--children <any|all>`：默认值为 `caller`（省略 terminal 时等效于"自己的子终端"）。
  - `all`：直到没有一个子终端在 working（未上报状态的算 working）。
  - `any`：父级未见消息（turn 结束 / blocked / error / exit），否则下一个停止 working 的子终端；父级自身 working 期间被输入消息则 `reason: message`。
- 返回 `WaitResult`：`terminal ended reason turn children`（可选 `exit_code signal status from`）。
- `reason: timeout`（默认 180s）是**检查点，不是失败**——需再 `wait` 一次。

### 3.6 `--bg` 语义
- 手册：*"Always use `--bg` for agents: without it, their whole screen streams into your output."*
- `hc run --bg`：起完立刻返回，不等 `terminal.wait`。
- `--rm`：退出后自动删除（"once a waiting parent has the exit code"）。
- `--no-notify`：不把退出通知打进父终端输入。

---

## 4. 模板机制（2026-12-16 实测）

### 4.1 磁盘位置
- **本机实际**：`C:\Users\Administrator\AppData\Roaming\herdr-core\templates\qo-infoer.md`
- **手册声明**：`~/.config/herdr-core/templates/<name>.md`
- ⚠️ **本地差异**：Windows 上 `%APPDATA%\herdr-core\templates\` 才是真实位置；`~/.config/herdr-core/` **在本机不存在**，`%APPDATA%\herdr-core\config.toml` 也不存在（用默认值 `wait_timeout=180`、`draft_wait=60`、notes 开启）。
- **同内容双份**（2026-12-16 11:20 复核）：仓库 `templates/qo-infoer.md` 与已安装版 `%APPDATA%\herdr-core\templates\qo-infoer.md` **md5 完全相同**（`A871584778066D519C936563136D0EAA`，各 1802 B）。已安装版 mtime 10:46:40，早于仓库建库。
  - ⚠️ **本底稿早先记录的「已安装版 description 更短、无落盘交付段」是 10:46 之前的历史状态，已过时**——那一版的 description 为「Qoder 联网检索临时会话：只出结论，不写代码不改文件，完成后用 hc send 回传派单方」。当前两版均为「Qoder 联网检索会话：只做联网检索出结论，结果落盘到临时目录，用 hc send 单行回传文件路径」。
- 判定逻辑（项目内 `skills/hc-template-creator/scripts/detect-environment.mjs` 现实现）：
  ```js
  const base = env.XDG_CONFIG_HOME?.trim() ? env.XDG_CONFIG_HOME
    : platform === 'win32' ? env.APPDATA : path.join(home, '.config');
  return base && path.isAbsolute(base) ? path.join(base, 'herdr-core', 'templates') : null;
  ```

### 4.2 文件格式（实测 `qo-infoer.md`）
```markdown
---
description: Qoder 联网检索临时会话：只出结论，不写代码不改文件，完成后用 hc send 回传派单方
command: qoderclicn --permission-mode bypass_permissions
---
# 联网检索工具人

你是为主代理临时启动的 Qoder 检索会话，只做联网检索并回传结论。
…
    hc send <父终端地址> "<结果>"
```
- 头部是**逐行 `key: value`**，**不是 YAML**；只在第一个冒号处切分。
- 允许字段（依据项目 `references/template-spec.md` 与 `scripts/config-schema.mjs`）：`description` `command` `ready` `submit` `stop` `paste_gap_ms`。
  - `ready` 仅接受 `quiet`；`paste_gap_ms` 为非负安全整数；未知字段 / 重复字段 ⇒ 报错。
- **没有独立的 `model` 字段**——模型与思考强度属于 `command` 里的 CLI 参数（手册："frontmatter has `name`, `description`, `command` (including model)"）。
- **`name` 取文件名 stem**：实测 `qo-infoer.md` 的 frontmatter **没有** `name:` 字段，但 `hc templates` 输出 `"name":"qo-infoer"`。
- 正文 body = 启动时发出的**首条消息**指令。

### 4.3 启动与送达
- `terminal.run` 语义："when argv[0] names a template, start its command and send its body plus the rest of argv as the first message once the agent is ready."
- 模板启动给 **60 秒就绪宽限**；检查 `first_message.sent`，为 false 表示任务**未送达**。`hc get <t>` 会保留 `first_message: {sent:false, reason}`。

---

## 5. `hc schema` / API 表面（2026-12-16，协议 generation 1）

- 传输：**JSON-RPC 2.0，每行一条消息**（`hello` 之后可切 framed 模式）。
- socket：Windows 命名管道 `\\.\pipe\herdr-core-<user>-<session>.sock`；`hc connect` 走 stdin/stdout 同协议（供 `ssh box hc connect`）。
- `info`：`{"title":"herdr-core","version":"0.1.23","license":{"name":"Apache-2.0"}}`；`openrpc: "1.3.2"`。
- `components.schemas`：**39** 个对象。`methods`：**36** 个。
- 方法清单：`hello` `server.status` `server.stop` `server.restart` `terminal.run` `templates.list` `terminal.list` `terminal.get` `terminal.kill` `terminal.rm` `terminal.keep` `terminal.label` `terminal.read` `terminal.attach` `terminal.send` `terminal.wait` `terminal.keys` `terminal.interrupt` `terminal.put` `terminal.put_begin` `terminal.put_chunk` `terminal.put_finish` `terminal.put_abort` `machine.exec` `file.read` `file.write` `file.edit` `doc.get` `doc.set` `events.subscribe` `machine.add` `machine.list` `machine.connect` `machine.rename` `machine.rm` `rpc.discover`。
- 关键对象形状（app builder 用）：
  - `Terminal` required：`address labels argv cwd state created_ms screen cols rows`；可选 24 个含 `agent exit_code finished_ms foreground identity keep name notify parent pid reason reported rm signal status status_ms stop submit template title turn die_with_parent first_message`。
  - `RunResult` = Terminal + `output wait`。
  - `WaitResult` required：`terminal ended reason turn children`；可选 `exit_code from signal status`。
  - `AttachResult` required：`channel terminal resize_notifications automatic_input`（`channel` 为 uint32 流通道，"first paint, then live bytes"）。
  - `ExecResult` required：`stdout stderr truncated timed_out ms`；可选 `code signal`。**stdout/stderr 为 base64**（stdout 上限 8 MB，stderr 1 MB）。
  - `FileReadResult`：`text` + `first` / `last` / `lines`；`ReadResult` required `text complete how`。
    - ⚠️ **本底稿早先记的 `FileReadResult` 为 `text/first/complete/how` 有误**——2026-12-16 由 `hc schema --json` 实测复核，实际为 `text` / `first` / `last` / `lines`。
  - `SendResult` required `turn`；可选 `started status wait`。`KeysResult` required `turn status`。
  - `InterruptResult` required `outcome key`。`PutResult`/`FileResult` required `path bytes`。
  - `Status` required `state`；可选 `app kind msg progress title`。
  - `Machine` required `name target id host version`；`MachineView` 另加 `state since_ms why`。
  - `HelloResult` required `generation version core framed methods features`。
  - `SubscribeResult` required `seq terminals`；可选 `channel`。

---

## 6. `hc events` 语义（2026-12-16 实测）

- `events.subscribe` 描述：*"Snapshot of matching terminals, then every matching fact change in order (created, lost, restarted, keep, finished, removed, status, turn, title, labels, size, doc) as `event` notifications, `heartbeat` every 15 s, and `missed` + fresh snapshot for a subscriber that fell behind. Document-only subscriptions receive empty terminal snapshots."*
- 首行即快照：`{"channel":null,"seq":22860,"terminals":[…]}`。
- 过滤器：`--terminal`（单个）、`--children-of`、`--label K=V`（可重复，**须全带**）、`--doc <NAME>`（可重复，`*` 结尾为前缀；**只命名 doc 则只收 doc 事件，doc+terminal 才两者都收**）。
- ⚠️ **事件 payload 未被 schema 文档化**：`components.schemas` 中**没有** `Event` schema；变化通知的字段名（`event`/`heartbeat`/`missed`）与变化种类只在方法描述文本中给出。心跳周期 **15 s**；跟不上时先发 `missed` 再发新快照。

---

## 7. herdr-app 家目录（2026-12-16 实测）

根目录：`C:\Users\Administrator\.config\herdr-app\`

| 路径 | 内容 |
|---|---|
| `AGENTS.md` | 96 KB，herdr-app 自带的 agent 说明（与本项目无关） |
| `herdr.d.ts` / `gpui-kit.d.ts` | 31 KB / 797 KB，类型定义 |
| `installed.json` `keys.json` `view.json` `window.json` `shared.json` `settings.json` `seen.json` | 各 JSON 配置 |
| `layouts/` | `main.json` `terminals.json` `win98.json` |
| `mods/<模块>/mod.json` | 模块定义。实测模块名：`agents` `changes` `confirm` `files` `help` `machine-add` `menu` … |
| `data/<模块>/store.json` | 模块数据 |
| `frame/<页面>/mod.json` | 页面框架 |
| `telemetry/` `update-notes*.md/json` | 遥测与更新说明 |
| `herdr-app.sock` | app socket |

> ⚠️ **herdr-app 侧全是 JSON，没有 .toml**（旧版 herdr 的 `%APPDATA%\herdr\config.toml` 才是 TOML）。
> 📌 `docs.json`（在 core 运行时目录）顶层只有 `{'herdr-app': {value, version}}`。

---

## 8. 本仓库现状（2026-12-16 实测）

```
E:\project\hc-tookits\
├── .agents/skills/hc-template-creator/   ← 真实目录（当前被 junction 指向）
├── .claude/skills/hc-template-creator     ← JUNCTION → .agents/skills/hc-template-creator
├── .qoder/skills/hc-template-creator      ← JUNCTION → .agents/skills/hc-template-creator
├── .trae/skills/hc-template-creator       ← JUNCTION → .agents/skills/hc-template-creator
├── skills/hc-template-creator/            ← 另一份真实目录副本（skills-lock.json 声明的 source）
├── skills/hc-template-creator-workspace/  ← 评测工作区
├── skills-lock.json  .gitignore
└── .project-self-memory/ (config.yaml, evidence.jsonl, memory.md)
```

- `skills-lock.json` schema：
  ```json
  {"skills":{"hc-template-creator":{"computedHash":"e0c860f7…","source":"./skills/hc-template-creator","sourceType":"local"}},"version":2}
  ```
  顶层两键：`skills`（name → {computedHash, source, sourceType}）与 `version: 2`。
- ⚠️ **副本漂移**：`skills/hc-template-creator` 与 `.agents/skills/hc-template-creator` 是**两个独立真实目录**，已漂移 3 个文件：
  - `references/cli-arguments.md`
  - `scripts/detect-environment.mjs`
  - `tests/environment.test.mjs`
  - `SKILL.md` 两侧 md5 一致（`dbf4e36a4e80f0f04272ee598ec7c3d7`）。
- `.gitignore` 仅忽略 project-self-memory 运行时产物（`cache.jsonl` `cache.lock` `memory.lock` `evidence.lock` `backups`）。
- skill 现有结构：`SKILL.md` + `references/{interaction-guide,cli-arguments,template-spec,validation-rules}.md` + `scripts/{cli,config-schema,create-template,detect-environment,fixture-test,validate-template,verify-hc}.mjs` + `tests/{environment,generator,integration,schema}.test.mjs` + `fixtures/{valid/{claude,codex}.json, invalid/broken.md, expected/codex-reviewer.md}` + `evals/evals.json`。
- `skills/hc-template-creator-workspace/`：`handoff.md` `interaction-regression.md` `iteration-1/{benchmark.json,benchmark.md,review.html,eval-1/,eval-2/}`。
  - `benchmark.md` 实测：With Skill Pass Rate 83%±24% vs Without 29%±6%（Delta +0.54）；Time 261.8s vs 228.4s；Tokens 70446 vs 62791。
  - `benchmark.md` 的 `Model` 字段仍是占位符 `<model-name>`，**未填真实模型名**。
  - `handoff.md` 记载：`node skills/hc-template-creator/scripts/fixture-test.mjs` → **15 通过、1 个真实 HC 用例按默认设置跳过**（用户授权后 16/16）。
  - `handoff.md` 记载：曾用随机临时模板验证 HC 识别，清理后 `hc templates --json` 返回空列表；**没有执行 `hc run`**。
  - `handoff.md` 记载："未注册或链接项目 Skill。需要宿主自动发现时，可另行选择宿主的项目级安装/链接入口。"（与现有 junction 存在时间差）

---

## 9. 全局已有的 herdr/hc 相关物（2026-12-16 实测）

| 路径 | 用途 |
|---|---|
| `C:\Users\Administrator\.claude\herdr-README.md`（4305 B） | **全局 herdr 使用规约**：worker 定义与调度优先级；`ha`/`hc`/`herdr agent` 名匹配规则（先 `pane.rename`，次取 agent 自报 title，匹配不唯一则问）；只清理己方终端（`hc kill`/`hc rm`）；先用 `hc templates` 查同名模板，否则 `hc run --bg --name <名称> --cwd <路径> -- <CLI> <CLI 参数>`；Windows Claude Code 派发（优先原生 `claude.exe`，`--model` 不用 `--provider`，`unrecognized_model` 不单判失败，用 `--output-format stream-json --verbose` 核对 `message.model`）；长任务 L1/L2/L3 分级、期限预算、交接 `handoff.md`、验收门禁 |
| `C:\Users\Administrator\.claude\hooks\herdr-agent-state.ps1` | herdr 集成 hook（`HERDR_ENV=1` 且 `HERDR_PANE_ID` 非空时 SessionStart 上报 agent_id） |
| `C:\Users\Administrator\AppData\Local\herdr-resume\hook.ps1` | herdr-resume 集成 hook |
| `C:\Users\Administrator\.claude\settings.json` | 引用上述两个 hook |
| `C:\Users\Administrator\.qoder-cn\memory\{feedback-herdr-agent-name-resolution.md,reference-herdr-agent-orchestration.md}` | qoder 侧 herdr 记忆 |

- 全局 `C:\Users\Administrator\.claude\skills\` 下**没有**任何 `hc`/`herdr` 命名的 skill（`hc-template-creator` 未装到全局）。
- 全局 `C:\Users\Administrator\.claude\` 下**没有** `wiki/` 目录；`AGENTS.md` 仅 `plugins/marketplaces/planning-with-files/AGENTS.md` 一处（与 herdr 无关）。
