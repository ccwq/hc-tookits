# hc 环境检测与前置判断

> **适用范围**：本仓库任何 agent 在触碰 `hc`（herdr-core CLI）之前，必须先走完本页的检测项。
> **事实基准**：2026-12-16 实测，Windows 11 Pro 10.0.26300，`hc 0.1.23`。
> **相关页**：[orchestration-sop](orchestration-sop.md) ｜ [cli-reference](cli-reference.md) ｜ [asset-specs](asset-specs.md) ｜ [decisions](decisions.md)

---

## 1. 一句话结论（判定总表）

| # | 检测项 | 判定命令 | 通过标准 | 不通过时的动作 |
|---|---|---|---|---|
| 1 | `hc` 可执行存在 | `hc --version` | 输出 `hc 0.1.23`（版本号随升级变，见 [cli-reference](cli-reference.md)） | 走**降级 A**（无 hc CLI）：改用普通 subagent / 主代理自办 |
| 2 | `hc server` 在跑 | `hc server status --json` | exit 0，且 `core`/`version`/`pid`/`live` 字段齐备 | 走**降级 C**（server 不可用）：`hc server start`，仍失败则按降级 A 处置 |
| 3 | `HC_TERMINAL_ID` 非空 | 见 §3.1 | 非空且 `trim()` 后仍有内容 | 走**降级 B**（无 HC 会话）：禁用 herdr 诸特性 |
| 4 | `HC_SCOPE` 存在 | 见 §3.2 | 形态 `0-<32 位 hex>` | 仅记录，跨终端寻址不可用；不影响单终端操作 |
| 5 | `HC_TERMINAL_SOCKET` 存在 | 见 §3.3 | 形态 `\\.\pipe\herdr-core-<user>-<session>.sock` | 同上；server 起来后通常自动出现 |
| 6 | 模板目录存在且可写 | 见 §4 / §5 | 目录存在 **且** 当前用户可写 | 先建目录；仍不可写则只用 `hc run` 手工拼命令，不用模板 |
| 7 | 有可用 agent CLI | 见 §6 | 存在**原生** `claude.exe` 且 `--version` 成功 | 走降级 A；不得用 `claude.cmd` / Volta shim 派发 |
| 8 | 当前是否在 HC 会话内 | 见 §3.1 + §7 | `HC_TERMINAL_ID` 非空 **且** `hc ls --all` 能看到自己 | 判定为「在 HC 会话内」，才允许 `hc run` / `hc wait` / `hc send` |

**放行规则**：第 1、2、3、8 项任一不通过 → 不得进入 [orchestration-sop](orchestration-sop.md) 的派发流程。

---

## 2. 核心分流规则

来自全局 `CLAUDE.md` 的硬规则：

> **`HC_TERMINAL_ID` 为空 ⇒ 无 HC 会话 ⇒ 禁用 herdr 诸特性**，改用普通 subagent 或主代理自办。
> **非空 ⇒ 可用 herdr。**

### 2.1 「空」的确切含义

以下三种情况**一律判定为空**，全部禁用 herdr 特性：

| 情况 | 判定 | 说明 |
|---|---|---|
| 变量不存在（unset） | 空 | 进程环境里根本没有该键 |
| 存在但值为空串 `""` | 空 | 存在性检查会漏掉，必须查值 |
| 存在但只有空白字符（如 `" "`、`"\t"`） | 空 | 必须 `trim()` 后再判长度 |

判定必须用 **trim 后非空** 语义，与项目内 `skills/hc-template-creator/scripts/detect-environment.mjs` 的实现一致：

```js
export const inHc = (env = process.env) => Boolean(env.HC_TERMINAL_ID?.trim());
```

### 2.2 两分支的动作对照

| 分支 | 条件 | 允许的能力 | 禁止的能力 |
|---|---|---|---|
| **herdr 可用** | `HC_TERMINAL_ID` trim 后非空 | `hc run` / `hc send` / `hc wait` / `hc attach` / `hc read` / `hc exec` / `hc file` | 无（但仍受「只清理己方终端」「子终端不得再委派」约束） |
| **herdr 禁用** | 变量不存在 / 空串 / 纯空白 | 普通 subagent（Claude Code Agent、worker-* 等）、主代理自办 | `hc run`、`hc send`、`hc wait`、`hc attach`；不得读 `~/.claude/herdr-README.md` 后按其派发流程走 |

> ⚠️ 判定「为空」时，不要顺手把 `HC_TERMINAL_ID` 手动设成假值来凑合——那会让 `hc run` 产生无主终端，后续无法寻址、无法清理。

### 2.3 本机 2026-12-16 实测值

| 变量 | 值 | 判定 |
|---|---|---|
| `HC_TERMINAL_ID` | `t1f9` | 非空 → herdr 可用 |
| `HC_SCOPE` | `0-dc1c1c6a761c5843f6c994cd6a217cbd` | 跨终端寻址可用 |
| `HC_TERMINAL_SOCKET` | `\\.\pipe\herdr-core-Administrator-default.sock` | server 可达 |

---

## 3. 各检测项展开

### 3.1 `HC_TERMINAL_ID` —— 是否在 HC 会话内

**PowerShell**

```powershell
$tid = $env:HC_TERMINAL_ID
if ($null -eq $tid) {
  "HC_TERMINAL_ID: UNSET -> 空（禁用 herdr）"
} elseif ([string]::IsNullOrWhiteSpace($tid)) {
  "HC_TERMINAL_ID: EMPTY/WHITESPACE -> 空（禁用 herdr）"
} else {
  "HC_TERMINAL_ID: $tid -> 在 HC 会话内"
}
```

**Git Bash**

```sh
if [ -z "${HC_TERMINAL_ID+x}" ]; then
  echo "HC_TERMINAL_ID: UNSET -> 空（禁用 herdr）"
elif [ -z "$(printf '%s' "$HC_TERMINAL_ID" | tr -d '[:space:]')" ]; then
  echo "HC_TERMINAL_ID: EMPTY/WHITESPACE -> 空（禁用 herdr）"
else
  echo "HC_TERMINAL_ID: $HC_TERMINAL_ID -> 在 HC 会话内"
fi
```

**期望输出样本**

```
HC_TERMINAL_ID: t1f9 -> 在 HC 会话内
```

**异常输出样本**

```
HC_TERMINAL_ID: UNSET -> 空（禁用 herdr）
```

**解读**

- 形态固定为 `t` + 十六进制地址（如 `t1f9`、`t57`、`t106`）。
- 它是**当前 Agent 自己所在的终端地址**，用作 `hc send` / `hc wait` / `hc attach` 的默认目标（省略 `<t>` 时 `hc` 会自动选一个终端）。
- 非空 **≠** server 一定可用：server 挂掉后环境变量仍留在进程里，所以必须同时跑第 2 项。

### 3.2 `HC_SCOPE` —— 终端间互相寻址的 scope

**PowerShell**

```powershell
$scope = $env:HC_SCOPE
if ([string]::IsNullOrWhiteSpace($scope)) { "HC_SCOPE: 空（跨终端寻址不可用）" } else { "HC_SCOPE: $scope" }
```

**Git Bash**

```sh
echo "HC_SCOPE: ${HC_SCOPE:-<空>}"
```

**期望输出样本**

```
HC_SCOPE: 0-dc1c1c6a761c5843f6c994cd6a217cbd
```

**异常输出样本**

```
HC_SCOPE: <空>
```

**解读**

- 形态 `0-<32 位 hex>`。
- 它是「终端间互相寻址的 scope」，用于跨机器/跨终端定位。缺失不影响本终端内的 `hc run` / `hc send`。
- 与 `HC_TERMINAL_ID` 不同：`HC_TERMINAL_ID` 空是**硬阻断**，`HC_SCOPE` 空只是**能力降级**。

### 3.3 `HC_TERMINAL_SOCKET` —— 本地 IPC 通道

**PowerShell**

```powershell
$sk = $env:HC_TERMINAL_SOCKET
if ([string]::IsNullOrWhiteSpace($sk)) { "HC_TERMINAL_SOCKET: 空（无本地 socket）" } else { "HC_TERMINAL_SOCKET: $sk" }
```

**Git Bash**

```sh
echo "HC_TERMINAL_SOCKET: ${HC_TERMINAL_SOCKET:-<空>}"
```

**期望输出样本**

```
HC_TERMINAL_SOCKET: \\.\pipe\herdr-core-Administrator-default.sock
```

**异常输出样本**

```
HC_TERMINAL_SOCKET: <空>
```

**解读**

- Windows 上是**命名管道**，不是 TCP 端口。
- 命名规则 `\\.\pipe\herdr-core-<user>-<session>.sock`；`hc connect` 走 stdin/stdout 同协议，可用于 `ssh box hc connect`。
- 空 ⇒ 本进程没有接到 core server ⇒ 与第 2 项（`hc server status`）交叉验证。

### 3.4 `hc` 可执行与版本

**PowerShell**

```powershell
$hc = Get-Command hc -ErrorAction SilentlyContinue
if (-not $hc) { "hc: NOT FOUND -> 降级 A" }
else {
  "hc: $($hc.Source)"
  hc --version
}
```

**Git Bash**

```sh
command -v hc && hc --version || echo "hc: NOT FOUND -> 降级 A"
```

**期望输出样本**

```
hc: C:\Users\Administrator\AppData\Local\Programs\herdr-core\hc.exe
hc 0.1.23
```

**异常输出样本**

```
hc: NOT FOUND -> 降级 A
```

**解读**

- 全局选项含 `-V --version`、`--json`、`--licenses`。
- **别把 `herdr` 当成 `hc`**：两者是不同产品。`hc --skill` 手册首行即声明 *"It is not `herdr`, the older terminal multiplexer."* 旧版 `herdr.exe`（`~/.herdr/packages/standalone/releases/...`）与 `hc.exe` 互不替代。

### 3.5 `hc server` 是否在跑

**PowerShell / Git Bash（同一命令）**

```sh
hc server status --json
```

**期望输出样本**（2026-12-16 实测）

```json
{"core":{"id":"7db03462ea283324ac8414c3ba092713","name":"rj-tr48"},"finished":10,
 "holder":{"current":true,"instance":"0cc53c035d9cb5ff7f40fbf7f53a1dc7","pid":39628,"terminals":28},
 "holders":[{"current":true,"instance":"…","pid":39628,"terminals":28}],
 "installed_by":null,"keeps_running_after_logout":null,"live":28,"logout_linger_user":null,
 "pid":35260,"uptime_ms":351961154,"version":"0.1.23"}
```

**异常输出样本**（server 未启动时的典型形态，字段缺失或命令报错）

```
{"error":{"kind":"...","message":"...","hint":"..."}}
```

**解读**

- `StatusResult` 的 required 字段：`core version pid uptime_ms holders live finished`。缺 required 字段即视为**未通过**。
- `live` = 存活终端数；`finished` = 已结束终端数。2026-12-16 实测 `live: 28`。
- `core.id` / `holder.instance` 是 core 实例标识；重启后变化，排查「终端丢失」时用于区分是 core 重启还是单个终端退出。
- 不通过时的处置顺序：`hc server status --json` → `hc server start` → 再探一次 → 仍失败按降级 A。

### 3.6 模板目录 —— 见 §4、§5（Windows 差异单独展开）

### 3.7 是否有可用的 agent CLI（`claude.exe`）

派发前必须确认**原生** `claude.exe` 存在且 `--version` 成功；`Get-Command claude` 命中的 `claude.cmd` / `claude.ps1` / Volta shim 只是**定位线索**，不能直接作为派发入口。

**PowerShell**

```powershell
# 1) 原生 claude.exe（首选）
$claudeExe = Get-Command claude.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source

# 2) 回退：npm 全局安装目录
if (-not $claudeExe) {
  $npmRoot = (& npm root -g 2>$null)
  if ($npmRoot) {
    $claudeExe = Get-ChildItem -Path $npmRoot -Filter 'claude.exe' -Recurse -ErrorAction SilentlyContinue |
                 Select-Object -First 1 -ExpandProperty FullName
  }
}

if (-not $claudeExe) { "claude.exe: NOT FOUND -> 降级 A" }
else {
  "claude.exe: $claudeExe"
  & $claudeExe --version
}
```

**Git Bash**

```sh
command -v claude.exe || ls -la "$HOME/.local/bin/claude.exe" 2>/dev/null || echo "claude.exe: NOT FOUND -> 降级 A"
```

**期望输出样本**（2026-12-16 实测）

```
claude.exe: C:\Users\Administrator\.local\bin\claude.exe
1.0.xxx (Claude Code)
```

**异常输出样本**

```
claude.exe: NOT FOUND -> 降级 A
```

**解读**

- 同机上的 `Get-Command claude` 2026-12-16 命中的是 `C:\Users\Administrator\AppData\Local\Volta\tools\image\node\24.11.0\claude.ps1`——这是 Volta shim，**不可**用作派发入口。
- 无原生安装时，只复用 `npx` 已有缓存；**不得**运行 `npx` 触发下载，也不要写死缓存或 Node 版本路径。
- 首次使用该入口、或入口/路由/模型变更时，先在 Herdr 内以临时文件做一次最小读写验收。
- 模型指定用 `--model` 传给 `claude.exe`，**不用** `--provider`。

---

## 4. Windows 特有差异：模板目录有两套写法

| 来源 | 声明位置 | 本机（2026-12-16）是否成立 |
|---|---|---|
| `hc --skill` 官方手册 | `~/.config/herdr-core/templates/<name>.md` | ❌ **本机不存在**（`C:\Users\Administrator\.config\herdr-core\` 整个目录都没有） |
| 本机实测 | `%APPDATA%\herdr-core\templates\qo-infoer.md` | ✅ 真实位置，即 `C:\Users\Administrator\AppData\Roaming\herdr-core\templates\` |

> 同时 `%APPDATA%\herdr-core\config.toml` 在本机**也不存在**；因此走默认值：`wait_timeout=180`、`draft_wait=60`、notes 开启。

**判定逻辑**（与项目内 `skills/hc-template-creator/scripts/detect-environment.mjs` 现实现一致）：

```js
const base = env.XDG_CONFIG_HOME?.trim() ? env.XDG_CONFIG_HOME
  : platform === 'win32' ? env.APPDATA : path.join(home, '.config');
return base && path.isAbsolute(base) ? path.join(base, 'herdr-core', 'templates') : null;
```

**两处都要探测的写法**

**PowerShell**

```powershell
$candidates = @()
if ($env:XDG_CONFIG_HOME) { $candidates += (Join-Path $env:XDG_CONFIG_HOME 'herdr-core\templates') }
$candidates += (Join-Path $env:APPDATA 'herdr-core\templates')                      # Windows 真实位置
$candidates += (Join-Path $env:USERPROFILE '.config\herdr-core\templates')           # 手册声明位置

$candidates | ForEach-Object {
  $ok = Test-Path $_ -PathType Container
  $writable = $false
  if ($ok) {
    try {
      $probe = Join-Path $_ '.write-probe.tmp'
      Set-Content -Path $probe -Value 'x' -ErrorAction Stop
      Remove-Item $probe -ErrorAction SilentlyContinue
      $writable = $true
    } catch { $writable = $false }
  }
  "{0}`texists={1}`twritable={2}" -f $_, $ok, $writable
}
```

**Git Bash**

```sh
for d in \
  "${XDG_CONFIG_HOME:-$HOME/.config}/herdr-core/templates" \
  "$APPDATA/herdr-core/templates" \
  "$HOME/.config/herdr-core/templates"
do
  if [ -d "$d" ]; then
    if [ -w "$d" ]; then w=writable; else w=readonly; fi
  else
    w=absent
  fi
  echo "$d exists=$([ -d "$d" ] && echo true || echo false) $w"
done
```

**期望输出样本**（2026-12-16 实测）

```
C:\Users\Administrator\AppData\Roaming\herdr-core\templates	exists=True	writable=True
C:\Users\Administrator\.config\herdr-core\templates	exists=False	writable=False
```

**解读**

- 命中**第一个存在且可写**的目录即为有效模板目录；`hc templates --json` 的结果与该目录内容一致。
- 手册位置不存在 ≠ 故障，只是文档与 Windows 实现不一致；按 §5 探测到的真实目录为准。
- 探测时**只读**，不要顺手创建 `~/.config/herdr-core/`——那会造出第二份互相漂移的模板源。

---

## 5. 模板目录存在且可写（含模板识别核对）

在 §4 定位到目录后，用 `hc templates --json` 交叉验证**核心是否真的认到了这些模板**。

**PowerShell / Git Bash（同一命令）**

```sh
hc templates --json
```

**期望输出样本**（2026-12-16 实测）

```json
{"templates":[{"command":"qoderclicn --permission-mode bypass_permissions","description":"Qoder 联网检索会话：只出结论，不写代码不改文件，完成后用 hc send 回传派单方","name":"qo-infoer"}]}
```

**异常输出样本**

```json
{"templates":[]}
```

或模板存在但解析失败时的形态：

```json
{"templates":[{"name":"broken","error":"..."}]}
```

**解读**

- `TemplateInfo` 字段只有 `name` `description` `command` `error`——**没有 body、没有 model**。
- `name` 取**文件名 stem**：实测 `qo-infoer.md` 的 frontmatter 里并没有 `name:` 字段，但 `hc templates` 输出 `"name":"qo-infoer"`。
- 空列表且目录非空 ⇒ 模板**不被识别**：查目录对不对（§4）、frontmatter 是不是逐行 `key: value`（不是 YAML，只在第一个冒号处切分）、有没有必需的 `command`。
- 允许的 frontmatter 字段：`description` `command` `ready` `submit` `stop` `paste_gap_ms`。`ready` 仅接受 `quiet`；`paste_gap_ms` 为非负安全整数；未知字段或重复字段 ⇒ 报错。
- 模型与思考强度属于 `command` 里的 CLI 参数，**没有独立的 `model` 字段**。

---

## 6. 判定「在 HC 会话内」的完整条件

三项同时成立才算「在 HC 会话内」：

1. `HC_TERMINAL_ID` trim 后非空（§3.1）
2. `hc server status --json` 通过（§3.5）
3. `hc ls --all --json` 能看到自己的地址

**PowerShell / Git Bash（同一命令）**

```sh
hc ls --all --json
```

**期望输出样本**（节选自 2026-12-16 实测；本机共 66 条：本地 38 + 远端 `10.6.8.14` 28，`hidden_finished: 0`）

```json
{"hidden_finished":0,
 "machines":[{"name":"10.6.8.14","state":"connected"}],
 "terminals":[
  {"address":"t57","agent":"C:\\Program Files\\PowerShell\\7\\pwsh.exe","cwd":"E:\\project\\yh-construction-land","name":"hr-resume-test-20261123","state":"live","turn":0},
  {"address":"t17x","agent":"pwsh","cwd":"...","name":"admin-a9-fix","parent":"t12q","reason":"stopped_by_restart","state":"finished","turn":1,"where":"tr-ui-skills / 1"},
  {"address":"t199","agent":"claude-code","cwd":"...","exit_code":1,"reason":"killed","state":"finished","turn":1,"where":"tr-ui-skills / 2"}]}
```

**异常输出样本**

```json
{"error":{"kind":"not_found","message":"...","hint":"..."}}
```

**解读**

- `Terminal` 对象可选键：`address agent cwd name parent reason state status turn where exit_code`。
- `state` ∈ `live | finished`；`status` ∈ `idle | working | done | blocked`；`reason` ∈ `killed | exited | host_shutdown | stopped_by_restart`。
- **管道输出默认 JSON**；例外——`run`、`exec`、`read`、`file read` 输出**文本**。
- 看不到自己 ⇒ core 重启过或本进程环境是陈旧的 ⇒ 按 §7 降级，并重新读 §3.1 的 `HC_TERMINAL_ID`。

---

## 7. 降级路径

### 降级 A：无 `hc` CLI

- **触发**：`hc --version` 失败 / `Get-Command hc` 为空 / `claude.exe` 不存在。
- **怎么办**：
  - 用普通 subagent（Claude Code Agent、`worker-*` 系列）承接实施，或主代理自办。
  - **不读** `~/.claude/herdr-README.md` 后按其派发流程走——那套流程依赖 `hc run`。
  - 不执行任何 `hc *` 命令。
- **交付要求不变**：拆单、验收门禁、成果落盘照常执行。

### 降级 B：`hc` 在，但无 HC 会话（`HC_TERMINAL_ID` 空）

- **触发**：§3.1 判定为空（unset / 空串 / 纯空白）。
- **怎么办**：
  - 禁用 herdr 诸特性：`hc run` / `hc send` / `hc wait` / `hc attach` / `hc read` 全部不可用。
  - 改用普通 subagent 或主代理自办。
  - **不要**伪造 `HC_TERMINAL_ID`——会造成无法寻址、无法清理的孤儿终端。
  - 注意：`hc server status` 此时**可能仍然成功**（server 是机器级的），但那不代表当前进程在 HC 会话内；判定以 `HC_TERMINAL_ID` 为准。

### 降级 C：HC 会话在，但 server 不可用

- **触发**：`HC_TERMINAL_ID` 非空，但 `hc server status --json` 失败或缺 required 字段。
- **怎么办**（按序）：
  1. `hc server start`
  2. 重新 `hc server status --json`，确认 `core version pid uptime_ms holders live finished` 齐备
  3. 仍失败 → 视为降级 A（普通 subagent / 主代理自办）
  4. 已 `hc run` 出去的终端如果因此失联，参见 [orchestration-sop](orchestration-sop.md) 故障排查表的「终端丢失」行
- **注意**：core 重启会使 `core.id` / `holder.instance` 变化，已存在的终端会带 `reason: stopped_by_restart`，不是「任务失败」。

---

## 8. 探针脚本用法

仓库内提供一次性环境探针：

```sh
node scripts/detect-env.mjs
```

> ⚠️ `scripts/detect-env.mjs` 由并行任务交付，**尚未落盘时**本节命令不可用，用 §9 的回退写法。

### 8.1 预期 JSON 输出字段

| 字段 | 类型 | 含义 | 判定依据 |
|---|---|---|---|
| `hcInstalled` | boolean | `hc` 可执行是否在 PATH | `hc --version` 成功 |
| `hcVersion` | string \| null | `hc --version` 的版本串（如 `0.1.23`） | §3.4 |
| `serverRunning` | boolean | core server 是否健康 | `hc server status --json` 且 required 字段齐备（§3.5） |
| `terminalId` | string \| null | 当前会话终端地址 | `HC_TERMINAL_ID` trim 后值，空则 `null`（§3.1） |
| `templateDir` | string \| null | 命中的模板目录绝对路径 | §4 候选列表里第一个存在且可写者 |
| `appHome` | string \| null | herdr-core 家目录（`%APPDATA%\herdr-core`） | `templateDir` 的父目录 |
| `verdict` | string | 总体结论 | `ready` / `degraded` / `unavailable` |
| `degrade` | string[] | 降级原因列表 | 每项对应 §7 的降级 A / B / C |

### 8.2 `verdict` 取值约定

| 值 | 条件 | 后续动作 |
|---|---|---|
| `ready` | `hcInstalled` ∧ `serverRunning` ∧ `terminalId` 非空 | 进入 [orchestration-sop](orchestration-sop.md) 派发流程 |
| `degraded` | `hcInstalled` ∧ ¬`serverRunning`（或 `templateDir` 为 `null`） | 按 §7 降级 C 处理；模板不可用时改用手工 `hc run` 命令 |
| `unavailable` | ¬`hcInstalled`，或 `terminalId` 为空 | 按 §7 降级 A / B 处理，禁用 herdr 诸特性 |

### 8.3 示例输出

```json
{
  "hcInstalled": true,
  "hcVersion": "0.1.23",
  "serverRunning": true,
  "terminalId": "t1f9",
  "templateDir": "C:\\Users\\Administrator\\AppData\\Roaming\\herdr-core\\templates",
  "appHome": "C:\\Users\\Administrator\\AppData\\Roaming\\herdr-core",
  "verdict": "ready",
  "degrade": []
}
```

### 8.4 脚本未落盘时的回退写法

**PowerShell 一行式**

```powershell
$hc = Get-Command hc -ErrorAction SilentlyContinue
$tid = $env:HC_TERMINAL_ID
$serverOk = $false
try { $s = hc server status --json 2>$null | ConvertFrom-Json; $serverOk = ($null -ne $s.core -and $null -ne $s.version) } catch {}
$tpl = if (Test-Path (Join-Path $env:APPDATA 'herdr-core\templates')) { Join-Path $env:APPDATA 'herdr-core\templates' } else { $null }
[ordered]@{
  hcInstalled = [bool]$hc
  hcVersion   = if ($hc) { (hc --version) -replace '^hc\s+', '' } else { $null }
  serverRunning = $serverOk
  terminalId  = if ([string]::IsNullOrWhiteSpace($tid)) { $null } else { $tid }
  templateDir = $tpl
  appHome     = if ($tpl) { Split-Path $tpl } else { $null }
  verdict     = if (-not $hc) { 'unavailable' } elseif (-not $serverOk) { 'degraded' } elseif ([string]::IsNullOrWhiteSpace($tid)) { 'unavailable' } else { 'ready' }
  degrade     = @()
} | ConvertTo-Json
```

**Git Bash 一行式**

```sh
hc_installed=false; hc_version=null
if command -v hc >/dev/null 2>&1; then hc_installed=true; hc_version=$(hc --version | sed 's/^hc[[:space:]]*//'); fi
server_running=false
if hc server status --json >/dev/null 2>&1; then server_running=true; fi
terminal_id=${HC_TERMINAL_ID:-}
[ -z "$(printf '%s' "$terminal_id" | tr -d '[:space:]')" ] && terminal_id=null
tpl="$APPDATA/herdr-core/templates"; [ -d "$tpl" ] || tpl=null
printf '{"hcInstalled":%s,"hcVersion":%s,"serverRunning":%s,"terminalId":%s,"templateDir":%s,"verdict":"%s"}\n' \
  "$hc_installed" "${hc_version:-null}" "$server_running" "${terminal_id:-null}" "${tpl:-null}" \
  "$( [ "$hc_installed" = true ] && [ "$server_running" = true ] && [ "$terminal_id" != null ] && echo ready || echo unavailable )"
```

**回退写法的已知局限**：`serverRunning` 只判退出码，不校验 `StatusResult` 的 required 字段；`templateDir` 只查 `%APPDATA%` 一处，不含 `XDG_CONFIG_HOME` 与 `~/.config/herdr-core/templates`。正式判定以 §4、§5 的完整写法为准。

---

## 9. 检测清单（可直接照抄执行）

```sh
# 1) hc 可执行
hc --version

# 2) server
hc server status --json

# 3) 会话环境变量
echo "HC_TERMINAL_ID=${HC_TERMINAL_ID:-<空>}"
echo "HC_SCOPE=${HC_SCOPE:-<空>}"
echo "HC_TERMINAL_SOCKET=${HC_TERMINAL_SOCKET:-<空>}"

# 4) 模板目录（两处都探）
ls -d "$APPDATA/herdr-core/templates" 2>/dev/null
ls -d "$HOME/.config/herdr-core/templates" 2>/dev/null

# 5) 模板是否被核心识别
hc templates --json

# 6) agent CLI
command -v claude.exe

# 7) 会话内自检
hc ls --all --json
```

---

## 10. 相关页面

- [orchestration-sop](orchestration-sop.md) —— 检测通过后的派发、等待、验收、清理流程
- [cli-reference](cli-reference.md) —— `hc` 各子命令 flag 全表
- [asset-specs](asset-specs.md) —— 模板文件格式规范
- [decisions](decisions.md) —— 关键取舍与规则来源

---

**本页事实来源**：`_sources/hc-cli-facts-2026-12-16.md`（采集于 2026-12-16，hc 0.1.23）
