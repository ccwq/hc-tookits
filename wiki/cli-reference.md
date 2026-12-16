# 命令速查与输出契约

> 事实来源：[事实底稿 hc-cli-facts-2026-12-16](_sources/hc-cli-facts-2026-12-16.md)
> 观测日期：2026-12-16 ｜ hc 版本：`hc 0.1.23` ｜ 平台：Windows 11 Pro 10.0.26300
> 相关页：[环境检测](environment-detection.md) ｜ [派发 SOP](orchestration-sop.md) ｜ [资产编写规约](asset-specs.md) ｜ [决策记录](decisions.md) ｜ [索引](index.md)

本页面向两类读者：写 shell 脚本调 `hc` 的人，和要在 hc 之上建 app 的人。
命令段落可当速查表读；「输出契约」「寻址规则」「hc schema / API 表面」「hc events 语义」四节是契约，改动前请先读。

---

## 1. 输出契约

### 1.1 格式约定

| 场景 | 行为 |
|---|---|
| 输出被管道捕获（piped） | **默认 JSON** |
| 在交互终端里执行 | 默认人读格式，需显式加 `--json` 才出 JSON |
| `run` / `exec` / `read` / `file read` | 即使管道输出也是**文本**，不是 JSON |
| `hc ls --table` | 强制定宽表格，适合管道或捕获场景 |

全局选项：`--json`、`-V --version`、`--licenses`。

```powershell
hc ls --all --json | ConvertFrom-Json      # 管道默认已是 JSON
hc ls --all --table                          # 人读表格
hc read t7 --lines 50                        # 文本，不加 --json 也不变
hc read t7 --lines 50 --json                 # JSON（ReadResult）
```

### 1.2 错误形状

所有错误统一为下面这一形状，**走 stderr**，stdout 为空：

```json
{"error":{"kind":"not_found","message":"no terminal \"tZZZ\"","hint":"see `hc ls --all`"}}
```

`kind` 是稳定的机器可读标识；`message` 是人类可读描述；`hint` 给出下一步动作（可能为空串）。

实测样本（2026-12-16）：

```
hc get tZZZ            → exit 3   {"error":{"kind":"not_found","message":"no terminal \"tZZZ\"","hint":"see `hc ls --all`"}}
hc file read C:/nope.txt → exit 3 {"error":{"kind":"not_found","message":"no file C:/nope.txt","hint":"check the path, or hc exec ls"}}
hc exec --json echo hi  → exit 1  {"error":{"kind":"spawn_failed","message":"cannot start echo: program not found"}}
hc send --if idle t106 "probe" → exit 10 {"error":{"kind":"status_mismatch","message":"t106 is working, not idle","hint":"nothing was typed"}}
hc send t199 "probe"    → exit 11 {"error":{"kind":"finished","message":"t199 has finished","hint":"hc read t199"}}
hc wait                 → exit 7  {"error":{"kind":"needs_target","message":"which terminal? t57 (…), t69, …","hint":"pass an address like t7 or a name"}}
```

`usage` 是另一类 `kind`：`hc attach --json t1fm` 在非交互环境返回
`{"error":{"kind":"usage","message":"attach needs a terminal","hint":"use --observe to watch from a pipe"}}`。

### 1.3 退出码全表

| 退出码 | `error.kind` | 含义 | 典型触发 |
|---|---|---|---|
| `0` | — | 成功 | 正常返回 |
| `1` | `spawn_failed` 等 | 一般错误 | 程序起不来、参数非法、I/O 失败 |
| `2` | — | 参数/静态校验不合格 | 仅本仓 skill 脚本使用（`validate-template.mjs` 等） |
| `3` | `not_found` | 目标不存在 | 终端、文件、机器找不到 |
| `7` | `needs_target` | 省略了目标且无法自动选定 | `hc get` / `hc read` / `hc wait` 等无参调用 |
| `9` | `blocked` | 目标被阻塞，需要人介入 | 对 `blocked` 状态的终端 `send` 且未加 `--force` |
| `10` | `status_mismatch` | 状态不满足 `--if` 条件 | `hc send --if idle` 打到 `working` 的终端 |
| `11` | `finished` | 目标已结束 | 对已 `finished` 的终端 `send` / `keys` / `attach` |
| `124` | — | `hc run` 等待超时 | 打印 `[hc] still running as t3`，**程序仍在跑** |
| `2 / 3 / 4 / 5` | — | 仅本仓 skill 脚本使用 | `invalid` / `io` / `hc` / `run`，见 [asset-specs](asset-specs.md) |

`124` 的实测样本（2026-12-16）：

```
> hc run --timeout 2 --name probe-t3 ping -n 30 127.0.0.1
Pinging 127.0.0.1 with 32 bytes of data:
Reply from 127.0.0.1: bytes=32 time<1ms TTL=128
[hc] still running as t1fh: hc wait t1fh, hc read t1fh
exit=124
```

**退出码不等于结果**：`124` 时程序没死，用返回的地址继续 `hc wait` / `hc read`，不要重跑。

### 1.4 CLI JSON 与 API JSON 不等价

坑：`hc ls --all --json` 的 terminal 项是**精简投影**，只有 `address agent cwd name parent reason state turn where exit_code`；
而 `hc schema` 里 `Terminal` 对象的 required 字段是 `address labels argv cwd state created_ms screen cols rows`。
要用完整字段，走 API 的 `terminal.list` / `terminal.get`，或 `hc get <t> --json`（返回完整 Terminal）。

---

## 2. 寻址规则

### 2.1 `<t>` 的四种形态

| 形态 | 例子 | 说明 |
|---|---|---|
| 短地址 | `t7` | `t` + 十六进制地址。本机当前 agent 所在终端是 `t1f9` |
| 长地址 | `t1b` | 同上，十六进制可含字母，位数不定 |
| 名字 | `review` | `hc run --name` 指定的名称，live 终端内唯一 |
| 跨机 | `machine/t7` | 远端机器地址，如 `10.6.8.14/t1` |

名称寻址只在 live 终端内唯一；地址寻址跨机器通用。

### 2.2 哪些命令省略 `<t>` 会自动选终端

`attach` `read` `get` `kill` `rm` `wait` `interrupt` —— 省略 `<t>` 时 hc 自动挑一个。
其余命令（`send` `keys` `label` `keep` `put` `exec` `file`）的 `<t>` 是**必填位置参数**。

自动选定在候选不唯一时不会猜：2026-12-16 实测 `hc get`（无参）返回 exit 7 `needs_target`，
`message` 里列出所有候选终端，`hint` 为 `pass an address like t7 or a name`。

```powershell
hc get t7            # 明确寻址
hc get review        # 名字寻址
hc get 10.6.8.14/t1  # 跨机寻址
hc get               # 自动选；候选不唯一则 exit 7
```

---

## 3. 命令速查

下列 JSON 样本均为 2026-12-16 / `hc 0.1.23` 实测输出（截断处标 `…`）。

### 3.1 `run` —— 启动程序或模板

```sh
hc run [OPTIONS] [ARGV]...
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出（管道下默认文本，见 §1.1） |
| `--name <NAME>` | 名称，live 终端内唯一；1–32 字符 `a-z0-9-_` |
| `--cwd <CWD>` | 工作目录；经 API 调用时为 core 的目录；配合 `--on` 时为那台机器的家目录 |
| `--on <MACHINE>` | 在别的机器上跑；返回地址形如 `machine/t7` |
| `--label <K=V>` | 标签，可重复 |
| `--parent <PARENT>` | 父终端，默认是启动它的那个终端 |
| `--no-parent` | 即使从终端里启动也不设父 |
| `--no-notify` | 不把退出通知打进父终端输入 |
| `--outlive-parent` | 父程序结束时它继续活着（默认随父结束） |
| `--rm` | 退出后自动删除（父拿到 exit code 之后） |
| `--keep` | 丢失后原地恢复（用 OSC 7577 resume 命令，没有则用 shell） |
| `--bg` | 启动完立刻返回，不等 `terminal.wait` |
| `--timeout <S>` | 检查点秒数，默认取 config `wait_timeout`，否则 180 |

`--bg` 语义（手册原话）：*"Always use `--bg` for agents: without it, their whole screen streams into your output."*
派发 agent 一律带 `--bg`。

`--json` 输出样本（`RunResult` = Terminal + `output` + `wait`）：

```json
{"address":"t1fj","agent":"ping","cwd":"E:/project/hc-tookits","name":"probe-json-1",
 "output":"\nPinging 127.0.0.1 with 32 bytes of data:\nReply from 127.0.0.1: bytes=32 time<1ms TTL=128\n…",
 "parent":"t1f9","state":"live","turn":0,
 "wait":{"children":[],"ended":true,"exit_code":0,"reason":"exit","signal":null,"status":null,"terminal":"t1fj","turn":0}}
```

启动 agent 的推荐形态（模板启动会把模板正文和后续 argv 合成首条消息）：

```sh
hc run --bg --name review --cwd /path/to/repo reviewer "Review only src/x.rs. Report with hc send $HC_TERMINAL_ID when done."
```

退出码：`0` 正常；`124` 等待超时（程序仍在跑）；`1` `spawn_failed`；`3` `not_found`；另有 `name_taken` / `invalid_template` / `machine_unknown` / `config` / `unavailable` 等 `kind`。

### 3.2 `ls` —— 列终端

```sh
hc ls [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--all` | 含已结束终端 |
| `--json` | JSON 输出 |
| `--label <K=V>` | 只列**同时带全部**这些标签的终端，可重复 |
| `--table` | 即使管道也打印表格 |

```json
{"hidden_finished":0,
 "machines":[{"name":"10.6.8.14","state":"connected"}],
 "terminals":[
  {"address":"t57","agent":"C:\\Program Files\\PowerShell\\7\\pwsh.exe","cwd":"E:\\project\\yh-construction-land","name":"hr-resume-test-20261123","state":"live","turn":0},
  {"address":"t17x","agent":"pwsh","cwd":"…","name":"admin-a9-fix","parent":"t12q","reason":"stopped_by_restart","state":"finished","turn":1,"where":"tr-ui-skills / 1"},
  {"address":"t199","agent":"claude-code","cwd":"…","exit_code":1,"reason":"killed","state":"finished","turn":1,"where":"tr-ui-skills / 2"}]}
```

`--table` 输出（2026-12-16）：

```
                 NAME                     AGENT                                   WHERE                            STATUS
○ t57            hr-resume-test-20261123  C:\Program Files\PowerShell\7\pwsh.exe  E:\project\yh-construction-land  running
● t106                                    claude-code                             tr-ui-skills / 1                 working
○ └─ t17x        admin-a9-fix             pwsh                                    tr-ui-skills / 1                 ended
○ 10.6.8.14/t1                            bash                                    home / main                      running
```

- `○` = 该终端无 agent 状态上报；`●` = agent 有 status。
- `└─` 缩进 = 子终端（有 `parent`）。
- STATUS 文本取值：`running working done idle blocked ended exit N`。

退出码：`0`；无 `not_found` 类错误。

### 3.3 `get` —— 看一个终端

```sh
hc get [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

返回完整 `Terminal` 对象（字段比 `ls` 投影多），样本：

```json
{"address":"t1f9","argv":["C:\\Program Files\\PowerShell\\7\\pwsh.exe","-NoExit","-Command","…"],
 "cols":89,"created_ms":1797388767700,"cwd":"E:\\project\\hc-tookits","die_with_parent":false,
 "exit_code":null,"finished_ms":null,
 "foreground":{"argv":["C:\\WINDOWS\\system32\\cmd.exe","/c","…\\w.bat cc"],"cwd":"E:\\project\\hc-tookits","name":"cmd.exe","pid":48780},
 "identity":"ghostty 1.3.2-dev","keep":true,
 "labels":{"claude.cwd":"E:\\project\\hc-tookits","claude.resume":"6ca41fa9-…","herdr.seen":"6","herdr.space":"sp196…","where":"hc-tookits / 1"},
 "name":null,"notify":true,"parent":null,"pid":77568,"reason":null,
 "records":{"a0323ede…":{"app":"claude-code","state":"working","title":"Write CLI ref + asset specs wiki pages"}},
 "reported":true,"rm":false,"rows":98,"screen":"exact","signal":null,"state":"live",
 "status":{"app":"claude-code","msg":"…","state":"working"},"status_ms":1797390400405,
 "template":null,"title":"Claude Code","turn":6}
```

`cwd` 是**启动目录**；当前目录在 `foreground.cwd`。

退出码：`0`；`3` `not_found`；`7` `needs_target`（无参且无法自动选定）。

### 3.4 `read` —— 打印屏幕与历史

```sh
hc read [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出（`ReadResult`） |
| `--lines <N>` | 屏幕之上的历史行数，默认 `0`（只看当前屏幕） |

输出为**文本**（§1.1），`--json` 时是：

```json
{"complete":true,"how":"history","text":"\nPinging 127.0.0.1 with 32 bytes of data:\nReply from 127.0.0.1: bytes=32 time<1ms TTL=128\n…"}
```

`how` 取值含 `history`（读到历史）与 `screen`（只读屏幕）。历史读取可能滚动全屏程序再恢复视图；
目标处于 `working` / `blocked` / `error` 时，历史读取只返回当前屏幕，`complete` 标 false、`why` 记该状态，不发滚动输入。

退出码：`0`；`3` `not_found`；`7` `needs_target`。

### 3.5 `attach` —— 把本终端挂到目标上

```sh
hc attach [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |
| `--observe` | 只看不碰：不输入、不改尺寸 |
| `--history <N>` | 先显示的回滚行数（仅主屏幕），默认 `0` |

退出键：`ctrl+\` 脱离。

非交互环境下 `--json` 会得到 `kind: "usage"`：

```json
{"error":{"hint":"use --observe to watch from a pipe","kind":"usage","message":"attach needs a terminal"}}
```

退出码：`0`；`3` `not_found`；`11` `finished`；`7` `needs_target`；`usage` 非零。

### 3.6 `send` —— 粘贴文本并回车

```sh
hc send [OPTIONS] <TERMINAL> <TEXT>
```

| flag | 说明 |
|---|---|
| `--force` | 即使程序阻塞也输入（可能是在应答它的对话框） |
| `--json` | JSON 输出 |
| `--if <STATUS>` | 仅当状态恰为该值时输入，取值 `idle` \| `working` |
| `--wait` | 输入后再等这一轮结束 |
| `--timeout <S>` | 配合 `--wait` 的检查点秒数，默认取 config，否则 180 |

```json
{"started":null,"status":null,"turn":0}
```

带 `--wait` 时多一个 `wait` 子对象：

```json
{"started":null,"status":null,"turn":0,
 "wait":{"children":[],"ended":false,"exit_code":null,"reason":"timeout","signal":null,"status":null,"terminal":"t1fq","turn":0}}
```

要点：
- `send` 会等一个未完成的草稿（人刚按过键），上限 60 秒（`draft_wait`，可在 `config.toml` 改）。
- 目标 `blocked` 时 `send` 拒绝，除非 `--force`；**不要用 `--force` 绕过用户的权限决定**。
- 发送失败后**不要盲目重发**——可能其实已送达，先 `hc read`。

退出码：`0`；`3` `not_found`；`10` `status_mismatch`；`11` `finished`；`9` `blocked`；`1` `invalid_params` 等。

### 3.7 `keys` —— 按命名键

```sh
hc keys [OPTIONS] <TERMINAL> <KEYS>...
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

键名：`enter` `esc` `tab` `up` `ctrl+c` `alt+x` `f5` `a` …（单字母直接按）。

```json
{"status":null,"turn":0}
```

`KeysResult` required：`turn status`。

退出码：`0`；`3` `not_found`；`11` `finished`；`1` `invalid_params`。

### 3.8 `wait` —— 等工作结束

```sh
hc wait [OPTIONS] [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--children <any\|all>` | 等子终端而非单个终端；默认 `caller`（省略终端时等效于「自己的子终端」） |
| `--json` | JSON 输出 |
| `--output <TEXT>` | 仅匹配 wait 开始**之后**打印的内容（用于程序，不是 agent）；阻塞/错误/退出也会终止等待 |
| `--timeout <S>` | 检查点秒数，默认取 config `wait_timeout`，否则 180 |

`--children` 语义：
- `all`：直到没有一个子终端在 working（未上报状态的算 working）。
- `any`：父级未见消息（turn 结束 / blocked / error / exit），否则下一个停止 working 的子终端；父级自身 working 期间被输入消息则 `reason: message`。

`WaitResult`：

```json
{"children":[],"ended":true,"exit_code":0,"reason":"exit","signal":null,"status":null,"terminal":"t1fm","turn":0}
```

```json
{"children":[],"ended":true,"exit_code":null,"reason":"children","signal":null,"status":null,"terminal":"t1f9","turn":0}
```

`reason: timeout`（默认 180 秒）是**检查点，不是失败**——在新的工具调用里再 `wait` 一次。

⚠️ 一次工具调用里只 `wait` 一次。不要 `sleep` + 轮询，不要在同一调用里循环 `wait`。

退出码：`0`；`3` `not_found`；`7` `needs_target`。

### 3.9 `interrupt` —— 打断当前轮

```sh
hc interrupt [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |
| `--timeout <S>` | 观察效果的秒数，默认 `10` |

```json
{"key":"ctrl+c","outcome":"exited"}
```

`InterruptResult` required：`outcome key`。`interrupt` 只停当前轮，不杀进程。

退出码：`0`；`3` `not_found`；`11` `finished`；`7` `needs_target`。

### 3.10 `kill` —— 结束终端程序

```sh
hc kill [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

返回完整 `Terminal`：

```json
{"address":"t1fh","argv":["ping","-n","30","127.0.0.1"],"cols":200,"created_ms":1797390793943,
 "cwd":"E:/project/hc-tookits","die_with_parent":true,"exit_code":1,"finished_ms":1797390798977,
 "identity":"ghostty 1.3.2-dev","keep":false,"labels":{"where":"hc-tookits / 1"},"name":"probe-t3",
 "notify":false,"parent":"t1f9","pid":74156,"reason":"killed","reported":false,"rm":false,"rows":120,
 "screen":"exact","signal":null,"state":"finished","status":null,"status_ms":null,"template":null,
 "title":"","turn":0}
```

`kill` 是 hangup 再升级（`reason` 会记 `killed`）。**只清理自己启动的终端**。

退出码：`0`；`3` `not_found`；`7` `needs_target`。

### 3.11 `rm` —— 删除已结束的终端

```sh
hc rm [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

```json
{"removed":"t1fh"}
```

`RemoveResult` required：`removed`。删 live 终端会报 `live` 错误。

退出码：`0`；`3` `not_found`；`7` `needs_target`。

### 3.12 `label` —— 设标签

```sh
hc label [OPTIONS] <TERMINAL> <K=V>...
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

`key=` 空值即移除该 label。返回完整 `Terminal`：

```json
{"address":"t1fm","argv":["ping","-n","60","127.0.0.1"],…,"labels":{"probe":"yes","where":"hc-tookits / 1"},"name":"probe-cli",…}
```

退出码：`0`；`3` `not_found`；`1` `invalid_params`。

### 3.13 `keep` —— 丢失后原地恢复

```sh
hc keep [TERMINAL]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |
| `--off` | 关闭恢复 |

只对 live 终端有效；对已结束的目标返回：

```json
{"error":{"hint":"see `hc schema`","kind":"invalid_params","message":"only live terminals can be kept"}}
```

恢复优先用程序的 OSC 7577 resume 命令，没有则起一个 shell。Windows 恢复要求 PowerShell、非提权的 core，且状态目录必须在用户 profile 内。

退出码：`0`；`3` `not_found`；`1` `invalid_params`。

### 3.14 `put` —— 把本地文件送到终端旁

```sh
hc put [OPTIONS] <TERMINAL> <FILE>
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

打印文件落地的位置。文件名保留原样（`.png` 仍是 `.png`）。对已结束的目标返回 `finished`：

```json
{"error":{"hint":"nothing there to read it","kind":"finished","message":"t1fm has finished"}}
```

`PutResult` required：`path bytes`。

退出码：`0`；`3` `not_found`；`11` `finished`。

### 3.15 `exec` —— 无终端跑一个程序

```sh
hc exec [OPTIONS] <ARGV>...
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |
| `--on <MACHINE>` | 在别的机器上跑 |
| `--cwd <CWD>` | 工作目录 |
| `--env <K=V>` | 在 core 环境之上追加变量，可重复 |
| `--timeout <S>` | 秒数，默认 `60`，最大 `600` |
| `-i, --stdin` | 把管道进来的内容喂给命令的 stdin |

`argv` 按给定方式执行，**不过 shell**。默认输出**文本**；`--json` 时 `stdout`/`stderr` 是 **base64**：

```json
{"code":0,"ms":269,"signal":null,"stderr":"",
 "stdout":"TWljcm9zb2Z0IFdpbmRvd3MgW1ZlcnNpb24gMTAuMC4yNjMwMC4xMDI1MV0NCihjKSBNaWNyb3NvZnQgQ29ycG9yYXRpb24uIEFsbCByaWdodHMgcmVzZXJ2ZWQuDQoNCkU6XHByb2plY3RcaGMtdG9va2l0cz4=",
 "timed_out":false,"truncated":false}
```

stdout 上限 8 MB，stderr 1 MB。非零退出码与超时**是结果，不是错误**。

`hc exec` 找不到程序时（Windows 上 `echo` 不是可执行文件）：

```json
{"error":{"hint":"","kind":"spawn_failed","message":"cannot start echo: program not found"}}
```

退出码：`0`（命令自身退出码在 JSON 的 `code` 字段里）；`1` `spawn_failed`；`3` `not_found`。

### 3.16 `file` —— 读写文件

```sh
hc file [OPTIONS] <COMMAND>
```

子命令 `read` / `write` / `edit`。

| flag | 适用范围 | 说明 |
|---|---|---|
| `--json` | 顶层 | JSON 输出 |
| `--on <MACHINE>` | 子命令 | 在别的机器上操作 |
| `--cwd <CWD>` | 子命令 | 相对路径的起点 |
| `--offset` / `--limit` | `read` | 起始行与最大行数 |
| `--old` / `--new` | `edit` | 精确替换，可重复；**全成或全不成** |

`file read` 输出**文本**；`--json` 时是 `FileReadResult`：

```json
{"first":1,"last":10,"lines":10,"text":"{\n  \"skills\": {\n    \"hc-template-creator\": {\n …"}
```

`file write` / `file edit` 输出 `FileResult`：

```json
{"bytes":6,"path":"C:\\Users\\ADMINI~1\\AppData\\Local\\Temp/probe-file.txt"}
```

`edit` 要求 old 文本**恰好出现一次**；多处命中报 `edit_failed`，需补上下文。

退出码：`0`；`3` `not_found`；`1` `io` / `not_text` / `edit_failed`。

### 3.17 `templates` —— 列模板

```sh
hc templates [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

```json
{"templates":[{"command":"qoderclicn --permission-mode bypass_permissions",
 "description":"Qoder 联网检索会话：只做联网检索出结论，结果落盘到临时目录，用 hc send 单行回传文件路径",
 "name":"qo-infoer"}]}
```

`TemplateInfo` required：`name` `description` `command`；可选 `error`。
**没有 body，也没有 model 字段**（`model` 写在 `command` 里）。详见 [asset-specs](asset-specs.md)。

退出码：`0`。

### 3.18 `events` —— 跟随事实变化

```sh
hc events [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出（管道下已是每行一条 JSON） |
| `--terminal <TERMINAL>` | 只听这一个终端 |
| `--children-of <T>` | 只听这个终端的子终端 |
| `--label <K=V>` | 只听**同时带全部**这些标签的终端，可重复 |
| `--doc <NAME>` | 按名听文档事件，可重复，尾 `*` 为前缀 |

语义详见 §5。

退出码：`0`（长驻流，Ctrl+C 结束）。

### 3.19 `server` —— 管 core

```sh
hc server [OPTIONS] <COMMAND>
```

子命令 `start` / `stop` / `status` / `restart`，统一 flag `--json`。

```json
{"core":{"id":"7db03462ea283324ac8414c3ba092713","name":"rj-tr48"},"finished":10,
 "holder":{"current":true,"instance":"0cc53c035d9cb5ff7f40fbf7f53a1dc7","pid":39628,"terminals":28},
 "holders":[{"current":true,"instance":"0cc53c035d9cb5ff7f40fbf7f53a1dc7","pid":39628,"terminals":28}],
 "installed_by":null,"keeps_running_after_logout":null,"live":28,"logout_linger_user":null,
 "pid":35260,"uptime_ms":351961154,"version":"0.1.23"}
```

`StatusResult` required：`core version pid uptime_ms holders live finished`。

⚠️ **不要 `hc server stop` / `restart` 用户的 core**，除非明确要求——它影响所有终端。
Windows 上 `hc server status` 永远不会启动 core。

退出码：`0`。

### 3.20 `update` —— 换 build

```sh
hc update [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--from <FILE>` | 用指定的 herdr-core 二进制 |
| `--json` | JSON 输出 |
| `--version <X.Y.Z>` | 至少这个版本；已是更新版则不变 |
| `--force` | 允许装更旧版本（保存的状态只前进）或别的协议 generation 的 release |

换 build 后终端继续运行；JSON 报 `restarted: true`。

退出码：`0`；`1` 一般失败。

### 3.21 `machine` —— 别的机器

```sh
hc machine [OPTIONS] <COMMAND>
```

子命令 `add` / `ls` / `login` / `update` / `rename` / `rm`，统一 flag `--json`。

`add` 的 flag：`--via <COMMAND>`（不用 ssh，用别的命令）、`--temp`（标记为短命沙箱）、`--install`（自动在远端复制 hc）、`--name <NAME>`、`--session <SESSION>`。

```json
{"machines":[{"host":"ccwq-standard-pc-i440fx-piix-199","id":"694282c6a4f255298de3f1322f5c836f",
 "keeps_running_after_logout":true,"logout_linger_user":"ccwq","name":"10.6.8.14","session":null,
 "state":"connected","target":"ccwq@10.6.8.14","temporary":false,"version":"0.1.23","via":false}]}
```

`Machine` required：`name target id host version`；`MachineView` 另加 `state since_ms why`。

退出码：`0`；`3` `not_found`（机器未知）；`1` `name_taken` / `already_added` / `unreachable` 等。

### 3.22 `connect` —— 用 stdin/stdout 说话

```sh
hc connect [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |
| `--session <SESSION>` | 要连的 hc session，形如 `HC_SESSION`（一条命令在 sh / cmd / PowerShell 里读法一致） |

协议是 JSON-RPC 2.0，逐行一条。实测握手：

```
> printf '{"jsonrpc":"2.0","id":1,"method":"hello","params":{}}\n' | hc connect
{"id":1,"jsonrpc":"2.0","result":{"core":{"id":"7db03462…","name":"rj-tr48"},
 "features":["framed","attach","events","status","shell","resize_notifications","automatic_input","restart_environment","put_chunks"],
 "framed":false,"generation":1,…,"methods":["hello","server.status",…],"version":"0.1.23"}}
```

退出码：`0`。

### 3.23 `schema` —— 给 app builder 的 API 描述

```sh
hc schema [OPTIONS]
```

| flag | 说明 |
|---|---|
| `--json` | JSON 输出 |

输出是 OpenRPC 文档：`{"info":…,"methods":[…],"components":{"schemas":{…}},"openrpc":"1.3.2"}`。
**39** 个 schema、**36** 个方法。详见 §4。

退出码：`0`。

---

## 4. `hc schema` / API 表面

面向「想在 hc 上建 app」的人。

### 4.1 传输与握手

| 项 | 值 |
|---|---|
| 协议 | **JSON-RPC 2.0，每行一条消息**；`hello` 之后可切 framed 模式 |
| Windows socket | 命名管道 `\\.\pipe\herdr-core-<user>-<session>.sock`（本机：`\\.\pipe\herdr-core-Administrator-default.sock`） |
| stdin/stdout | `hc connect` 走同一协议，供 `ssh box hc connect` |
| `info` | `{"title":"herdr-core","version":"0.1.23","license":{"name":"Apache-2.0"}}` |
| OpenRPC | `"1.3.2"` |
| 协议 generation | `1` |
| 规模 | `components.schemas` **39** 个对象；`methods` **36** 个 |

`HelloResult` required：`generation version core framed methods features`。

### 4.2 方法清单（36 个）

```
hello  server.status  server.stop  server.restart
terminal.run  templates.list  terminal.list  terminal.get  terminal.kill  terminal.rm
terminal.keep  terminal.label  terminal.read  terminal.attach  terminal.send  terminal.wait
terminal.keys  terminal.interrupt  terminal.put
terminal.put_begin  terminal.put_chunk  terminal.put_finish  terminal.put_abort
machine.exec  file.read  file.write  file.edit
doc.get  doc.set  events.subscribe
machine.add  machine.list  machine.connect  machine.rename  machine.rm
rpc.discover
```

`rpc.discover` 返回 OpenRPC 元文档本身——app 可以先拿它做能力协商。

### 4.3 关键对象的 required 字段

| 对象 | required | 可选（节选） |
|---|---|---|
| `Terminal` | `address labels argv cwd state created_ms screen cols rows` | `agent exit_code finished_ms foreground identity keep name notify parent pid reason reported rm signal status status_ms stop submit template title turn die_with_parent first_message`（共 24 个可选） |
| `RunResult` | `Terminal` 的全部 required | 额外 `output wait` |
| `WaitResult` | `terminal ended reason turn children` | `exit_code from signal status` |
| `AttachResult` | `channel terminal resize_notifications automatic_input` | `channel` 是 uint32 流通道，语义是「first paint, then live bytes」 |
| `ExecResult` | `stdout stderr truncated timed_out ms` | `code signal`；**stdout/stderr 为 base64**（stdout ≤ 8 MB，stderr ≤ 1 MB） |
| `FileReadResult` | `text first last lines` | — |
| `ReadResult` | `text complete how` | `why` |
| `SendResult` | `turn` | `started status wait` |
| `KeysResult` | `turn status` | — |
| `InterruptResult` | `outcome key` | — |
| `PutResult` / `FileResult` | `path bytes` | — |
| `Status` | `state` | `app kind msg progress title` |
| `StatusResult` | `core version pid uptime_ms holders live finished` | `holder installed_by keeps_running_after_logout logout_linger_user` |
| `TemplateInfo` | `name description command` | `error` |
| `Machine` | `name target id host version` | `session temporary via keeps_running_after_logout logout_linger_user` |
| `MachineView` | `Machine` 的全部 required + `state` | `since_ms why` |
| `HelloResult` | `generation version core framed methods features` | `keeps_running_after_logout login_session logout_linger_user` |
| `SubscribeResult` | `seq terminals` | `channel` |
| `ListResult` | `terminals hidden_finished machines` | — |
| `RemoveResult` | `removed` | — |
| `StopResult` | `stopped` | — |
| `DocGetResult` | `value version` | — |
| `FirstMessage` | `sent` | `reason started turn` |

枚举：
- `Terminal.state` ∈ `live | finished`
- `Status.state` 取自程序自己的 OSC 7501 上报：`idle | working | done | blocked | error`；普通程序不上报（`null`）
- `Terminal.reason`：`exited | killed | server_stop | host_shutdown | signaled | holder_lost | stopped_by_restart | spawn_pending`
- `IdleOrWorking` ∈ `idle | working`；`Children` ∈ `any | all`

### 4.4 方法级错误 `kind`

每个方法在 schema 里自带 `errors` 数组，`data.kind` 稳定。常用：

| 方法 | 错误 kind |
|---|---|
| `terminal.run` | `invalid_params name_taken spawn_failed unavailable invalid_template not_found machine_unknown config` |
| `terminal.send` | `not_found machine_unknown finished unavailable blocked status_mismatch invalid_params config cancelled` |
| `terminal.wait` | `not_found machine_unknown invalid_params needs_target config unavailable` |
| `terminal.attach` | `not_found machine_unknown finished unavailable needs_framed` |
| `file.read` | `invalid_params not_found not_text io machine_unknown unavailable needs_update` |
| `file.edit` | `invalid_params edit_failed not_found not_text io machine_unknown unavailable needs_update` |
| `machine.add` | `invalid_params name_taken already_added unreachable hc_missing incompatible` |
| `terminal.put_begin/chunk/finish` | 含 `needs_framed`——分块上传必须先切 framed |

### 4.5 建 app 的三条硬约束

1. **分块与 attach 需要 framed**：`terminal.attach` 需 `hello` 时 `framed: true`；`needs_framed` 错误表示当前连接模式不支持。
2. **stdout/stderr 是 base64**（`machine.exec`）：app 侧必须先解码，别当明文用。
3. **事件 payload 无 schema**（见 §5.4）：app 不能靠 `hc schema` 校验事件结构，只能按 `type` 字符串自行分派。

---

## 5. `hc events` 语义

### 5.1 订阅模型

`events.subscribe` 描述原文：

> *"Snapshot of matching terminals, then every matching fact change in order (created, lost, restarted, keep, finished, removed, status, turn, title, labels, size, doc) as `event` notifications, `heartbeat` every 15 s, and `missed` + fresh snapshot for a subscriber that fell behind. Document-only subscriptions receive empty terminal snapshots."*

即：**先给一份匹配终端的快照，再给有序的事实变化流**。

事件顺序：`created` → `lost` → `restarted` → `keep` → `finished` → `removed` → `status` → `turn` → `title` → `labels` → `size` → `doc`。

### 5.2 快照与事件

订阅后的第一行是快照（`SubscribeResult`）：

```json
{"channel":null,"seq":23310,"terminals":[{"address":"t57","argv":[…],"cols":200,…,"state":"live",…}]}
```

后续是 JSON-RPC 通知。实测样本（`hc events --json --label probe=y`）：

```json
{"jsonrpc":"2.0","method":"event","params":{"data":{"address":"t1fs","argv":["ping","-n","2","127.0.0.1"],…,"labels":{"probe":"y"},"name":"probe-c",…},"seq":23428,"terminal":"t1fs","type":"created"}}
{"jsonrpc":"2.0","method":"event","params":{"data":{"argv":["C:\\Windows\\system32\\ping.EXE","-n","2","127.0.0.1"],"cwd":"E:/project/hc-tookits","name":"ping.EXE","pid":74148},"seq":23429,"terminal":"t1fs","type":"foreground"}}
{"jsonrpc":"2.0","method":"event","params":{"data":{"labels":{"probe":"y","where":"hc-tookits / 1"}},"seq":23430,"terminal":"t1fs","type":"labels"}}
{"jsonrpc":"2.0","method":"event","params":{"data":{"exit_code":0,"finished_ms":1797390975052,"reason":"exited","signal":null},"seq":23431,"terminal":"t1fs","type":"finished"}}
```

心跳（`connect` 侧实测）：

```json
{"jsonrpc":"2.0","method":"heartbeat","params":{"seq":23409}}
```

`missed`：订阅者跟不上时，core 先发 `missed` 通知，**再发一份新快照**。app 收到 `missed` 必须重新以快照为准重建状态，不能只做增量合并。

### 5.3 过滤器语义

| 过滤器 | 语义 | 坑 |
|---|---|---|
| `--terminal <T>` | 只听这一个终端 | 单选 |
| `--children-of <T>` | 只听这个终端的子终端 | — |
| `--label <K=V>` | 只听**同时带全部**这些标签的终端 | **须全带**，不是任一匹配；可重复 |
| `--doc <NAME>` | 按名听文档事件 | 可重复；尾 `*` 为前缀匹配 |

**`--label` 是 AND 语义**：`--label a=1 --label b=2` 只收同时带 `a=1` 和 `b=2` 的终端。

**`--doc` 单独命名时只收 doc 事件**：`--doc foo` 单独使用时，订阅**只听文档事件**，终端快照为空
（手册：*"Naming narrows, so documents alone hear only them — name a terminal for both"*）。
要同时收两者，**同时**给 `--terminal` 和 `--doc`。

### 5.4 坑：事件 payload 未被 schema 文档化

`hc schema` 的 `components.schemas` 里**没有 `Event` schema**（39 个 schema 里没有任何一个是事件类型）。
变化通知的字段名（`event` / `heartbeat` / `missed`）与变化种类（`created` / `finished` / `status` / …）
**只在方法描述文本里给出**，不在结构化 schema 里。

后果：
- app 不能用 `hc schema` 校验或自动生成事件类型，只能按 `params.type` 字符串自行分派。
- 字段增删不会被 schema 暴露出来——本仓 wiki 是当前的唯一书面记录来源。
- 心跳周期 **15 s**；跟不上时先 `missed` 再新快照。

---

## 6. 相关页面

- [环境检测](environment-detection.md)：`HC_TERMINAL_ID` 判定、hc 版本与安装位置、shell 探针
- [派发 SOP](orchestration-sop.md)：多 worker 派发流程、等待与回收、故障排查
- [资产编写规约](asset-specs.md)：skill / template / app 资产的写法与校验
- [决策记录](decisions.md)：本页结论背后的决策
- [事实底稿](_sources/hc-cli-facts-2026-12-16.md)：本页全部断言的原始探测记录
