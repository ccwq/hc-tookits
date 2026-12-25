# 派发与等待 SOP + 故障排查

> **适用范围**：HC 环境检测（[environment-detection](environment-detection.md)）通过之后，如何派发 HA / 子终端、如何等待、怎么验收、怎么收尾。会话规约由 [`hc-helper --readme`](../skills/hc-helper/references/readme.md) 按宿主门禁加载，本页补充版本实证和排障。
> **事实基准**：2026-12-16 实测，Windows 11 Pro 10.0.26300，`hc 0.1.23`。
> **相关页**：[environment-detection](environment-detection.md) ｜ [cli-reference](cli-reference.md) ｜ [asset-specs](asset-specs.md) ｜ [decisions](decisions.md)

---

## 0. 一页流程

```
检测（environment-detection）
  → 派发前检查清单（§1）
  → hc run --bg 派发（§2）
  → hc wait 等就绪（§3、§4）
  → 成果落盘 handoff.md（§5）
  → 按产物验收（§6）
  → 只清理己方终端（§7）
```

---

## 1. 派发前检查清单

逐项勾选，**任一项未过不得进入派发**。

- [ ] **环境检测通过**：`hc --version` 成功、`hc server status --json` required 字段齐备、`HC_TERMINAL_ID` trim 后非空。详见 [environment-detection](environment-detection.md) §1。
- [ ] **模板路由**（2026-12-24 确认）：Agent 派发统一进入 [`hc-helper`](../skills/hc-helper/SKILL.md) 的模板路由；按[选型规则](../skills/hc-helper/references/template-selection.md)查目标 Core 的实际识别结果，核对 `command`、模型和权限。本机用 `hc templates --json`。
  - 唯一恰当且已核实 → 直接使用该模板。
  - 多个候选 → 列出差异并询问选择，选择前不启动。
  - 没有恰当候选 → 询问使用哪个；没有现成模板名时进入 `hc-helper` 的模板创建子路由，不擅自替换或手工拼命令。
  - 按 Claude Code Worker 派发时，另走 [Worker 模型发现](../skills/hc-helper/references/model-discovery.md)；模板未指定模型或与选中 Worker 冲突时先询问，不自动改模板。
  - `-r` / `--router-tpl` 是 `hc-helper` 的路由参数；提示词按 `hc run <template> "<task>"` 的位置参数传入。
- [ ] **命名**：`--name` 为 1–32 字符，字符集 `a-z0-9-_`。命名对**人类可读**（人类只读友好），不用 `t+number` 这类裸地址。
- [ ] **范围**：任务边界、产物形态、验收标准已写清；高风险/外部写入类任务先取得用户授权。
- [ ] **模型指定**：命令里显式带模型参数；模型与思考强度属于 `command` 里的 CLI 参数（模板 frontmatter **没有** `model` 字段）。
- [ ] **cwd**：`--cwd <路径>` 指向任务真实工作目录；**派前核对工作目录及交接文件可读**。
- [ ] **入口校验**（2026-12-25 修订）：Windows 下优先确认真实可执行入口可用（`--version` 成功），避免不可执行的 shell shim；模板 `command` 使用可移植短命令（如 `claude`、`codex`、`pi`），不写绝对路径或平台后缀。首次用该入口或入口/路由/模型有变，先做最小读写验收。
- [ ] **首条任务入 run**：任务正文作为 `hc run` 的首个消息参数直接送入，**不在第二条 `hc send` 里补发**。
- [ ] **预算与期限**：L2/L3 任务须先定目标、产物、预算、期限及止损条件。

---

## 2. 派发命令模板

### 2.1 完整形态

```sh
hc run --bg --name <名称> --cwd <路径> -- <CLI> <参数> "<首条任务>"
```

### 2.2 逐 flag 说明

| flag | 作用 | 依据 |
|---|---|---|
| `--bg` | **必用**。起完立刻返回，不等 `terminal.wait`。手册原话：*"Always use `--bg` for agents: without it, their whole screen streams into your output."* | 事实底稿 §3.6 |
| `--name <NAME>` | 终端人类可读名，1–32 字符 `a-z0-9-_` | 事实底稿 §3.2 |
| `--cwd <路径>` | 工作目录 | 事实底稿 §3.2 |
| `-- <CLI> <参数>` | 被启动的 CLI 及其参数；`--` 之后的都是给子进程的 | 事实底稿 §3.2 |
| `--timeout <S>` | `hc run` 自身等待超时；超时 exit **124**，**程序仍在跑** | 事实底稿 §3.3 |
| `--rm` | 退出后自动删除（"once a waiting parent has the exit code"） | 事实底稿 §3.6 |
| `--keep` | 退出后保留终端，供事后查验 | 事实底稿 §3.2 |
| `--no-notify` | 不把退出通知打进父终端输入 | 事实底稿 §3.6 |
| `--label <K=V>` | 可重复，打标签，便于 `hc ls --label` / `hc events --label` 过滤 | 事实底稿 §3.2 |
| `--on <MACHINE>` | 指定目标机器 | 事实底稿 §3.2 |
| `--parent` / `--no-parent` | 显式建立/切断父子关系；`--children` 的语义依赖它 | 事实底稿 §3.2、§3.5 |

> ⚠️ **不用 `--provider`**。模型用 CLI 自己的 `--model` 传给短命令（如 `claude --model ...`）。

### 2.3 具体样例

**用已存在的模板**

```sh
hc run --bg --name qo-infoer-2026-12-16 --cwd <repo> -- qo-infoer "<首条任务正文>"
```

模板启动语义：`terminal.run` 在 `argv[0]` 命中模板名时，启动该模板的 `command`，并在 agent 就绪后把**模板 body + 其余 argv** 作为首条消息发出。

**手工拼 Claude Code 入口（短命令）**

```sh
hc run --bg --name claude-impl-01 --cwd <repo> -- \
  claude --model claude-sonnet-4-5 "<首条任务正文>"
```

**Git Bash 下的等价写法**

```sh
hc run --bg --name claude-impl-02 --cwd "<repo>" -- \
  claude --model claude-sonnet-4-5 "实施 README 更新并落盘 diff"
```

### 2.4 派发纪律

- **一律后台**：所有 agent 派发都带 `--bg`。
- **直接启动者待就绪再发**：`hc run` 派出去的，任务正文已在首条消息里；手工 `hc send` 补发是**第二次 send**，属于反模式（§9）。
- **子终端未经授权不得再委派**：子 agent 要再往下派，须主代理明确授权。
- **同一实施任务仅设一名负责 Agent**；独立审查可并行。不得并发重复实施同一任务。

---

## 3. 等待与就绪

### 3.1 用 `hc wait` 代替 sleep 轮询

```sh
hc wait <终端> --children all --output "<期望文本>"
```

`wait` 的 flag：

| flag | 语义 |
|---|---|
| `--children <any\|all>` | 默认值是 `caller`（省略 terminal 时等效于"自己的子终端"）。**`all`**：直到没有一个子终端在 working（未上报状态的算 working）。**`any`**：父级未见消息（turn 结束 / blocked / error / exit），否则下一个停止 working 的子终端；父级自身 working 期间被输入消息则 `reason: message` |
| `--output <TEXT>` | **只匹配 wait 开始之后打印的内容**（程序而非 agent 适用）；"Blocked, error or exit end it too." |
| `--timeout <S>` | 默认取 config `wait_timeout`，否则 **180**（本机 `%APPDATA%\herdr-core\config.toml` 不存在，走默认值） |

返回值 `WaitResult`：required `terminal ended reason turn children`；可选 `exit_code signal status from`。

### 3.2 `reason: timeout` 是检查点，不是失败

`reason: timeout`（默认 180s）表示**这一轮等待窗口用完了**，不是任务失败。处置：

1. 读 `hc get <t> --json` 看 `status`（`idle | working | done | blocked`）、`turn`、`state`。
2. 若仍在 `working` → 再 `hc wait` 一次。
3. 若已 `done` → 转入验收（§6）。
4. 若 `blocked` → 查 `hc read <t>` 的输出，判断是否需要人工介入。

**不要**因为一次 timeout 就判定任务失败并重派——那会造成并发重复实施。

### 3.3 模板启动的 60 秒就绪宽限与送达检查

模板启动给 agent **60 秒就绪宽限**。就绪后检查任务是否真的送达：

```sh
hc get <t> --json
```

看 `first_message` 字段：

```json
{"first_message": {"sent": false, "reason": "..."}}
```

- `first_message.sent = true` → 任务已送达，agent 正在干活。
- `first_message.sent = false` → 任务**未送达**。常见于 agent 未在 60s 宽限内就绪，或 `command` 启动失败。处置见 §8 排查表「`first_message.sent=false`」行。

> 该字段在 `hc get <t>` 的返回中会被**保留**，即使后续 turn 已推进也能回看。

### 3.4 观察运行中的终端

```sh
hc ls --all --table     # 人读的表格
hc read <t> --lines 100  # 读最近输出（文本输出，非 JSON）
hc attach <t> --observe  # 订阅屏幕字节流
```

`hc read` / `hc attach` / `hc run` / `hc exec` / `hc file read` 是**输出文本**的例外命令；其余管道输出默认 JSON。

---

## 4. 等待 HA / 子终端的纪律

### 4.1 什么时候用什么

| 场景 | 命令 |
|---|---|
| 等一个具体 HA 终端（含其子终端全部收敛） | `hc wait <终端> --children all --output <X>` |
| 等自己派出去的任意一个子终端有结果 | `hc wait --children any` |
| 等某个程序打印出特定文本 | `hc wait <终端> --output "<文本>"` |
| 判断当前整体状态 | `hc ls --all --table` + `hc get <t> --json` |

### 4.2 为什么不许 sleep + grep 轮询

- **丢事件**：`hc wait` 是带语义的等待器，能感知 turn 结束 / blocked / error / exit 四种终止态；`sleep` + `grep` 只能被动扫屏幕文本，会漏掉「无输出但已完成」的终端。
- **竞争**：多个 sleep 循环会与 agent 自身的输出节奏打架，产生假阳性（把中间态当终态）。
- **不可复核**：没有 `reason` 字段就没有结构化结论，出事无法回溯。
- **资源浪费**：轮询是持续占用；`hc wait` 是阻塞等待，代价更低。

**硬规则**：等待一律走 `hc wait`；`sleep` 仅允许用于「探测脚本内部的一次性短延迟」，不作为等待 HA 的手段。

### 4.3 长任务的进度门禁

- 廉价检查先行，昂贵操作后行；前置检查未通过，不得进入后续阶段。
- **文件、diff、探针及测试结果方为实绩**；`running`、`working`、进程存活及口头汇报**皆非进展证据**。
- 首产逾期须立即介入；连续两个检查点无实绩，须止、接管或缩小范围。
- 调查预算默认 10 分钟 / 3 轮独立搜索 / 10 个初始调查文件；任一达限须止查评估。增额须说明理由，**不因换手重置**。

---

## 5. 成果落盘与交接

### 5.1 `handoff.md` 必备字段

L2（长任务及委派）**至少**建立 `handoff.md`；L3（发布、高风险、外部写入）另存来源、状态与验证材料。

| 字段 | 内容要求 |
|---|---|
| **目标** | 原始任务边界、验收标准 |
| **成果** | 已完成的改动/产物清单（路径 + 一句话说明） |
| **未竟事项** | 明确未完成的部分及原因 |
| **证据** | 支撑结论的 diff、探针输出、测试运行结果（可复核） |
| **预算** | 已用的时间 / 轮次 / 预算额度，以及是否已达限 |
| **后续步骤** | 接手者的下一步动作、入口命令、注意事项 |

**模板骨架**

```markdown
# 交接：<任务名>

## 目标
- ...

## 成果
- `path/to/file` — 说明

## 未竟事项
- ...

## 证据
- 命令：`...` → 关键输出（片段）

## 预算
- 调查：<已用> / 上限（10 分钟 · 3 轮 · 10 文件）
- 时间：<已用>

## 后续步骤
1. ...
```

### 5.2 落盘纪律

- **L2/L3 成果须持久化；关键产出即刻落盘**。
- 浏览器提取须即刻保存；**不得仅依赖页面、终端或 Agent 上下文**。
- 清理前须验其副本可读。
- 换手前，主 Agent 须**亲读并核验**交接文件；新 Agent 须**先读后行**，不得无据重复调查。
- 须先保存成果、确认旧 Agent 已停止，方可启用替代者。

---

## 6. 验收标准

> **退出码 0 ≠ 交付。**

- 验收对象是**实际产物或可复核结果**（文件、diff、探针输出、测试运行结果），不是进程状态。
- `unrecognized_model` **不单判失败**；用 `--output-format stream-json --verbose` 核对响应的 `message.model`，只报告代理返回的模型；无证据则报**未验证**，不擅换模型。
- 分验**启动、模型、成果**三件事：
  1. 启动：终端 `state` 为 `live`，`first_message.sent = true`。
  2. 模型：按上述 stream-json 方式核对。
  3. 成果：按任务定义的产物形态验收。
- 各项任务均须依**预定标准**验收；**不得以执行完成冒充成果合格**。
- 变更致既有证据失效者，须重新验证。

**取证命令**

```sh
# 启动态与模型
hc get <t> --json
# 产物侧：按任务定义，产出 diff / 测试结果等可复核材料
```

---

## 7. 清理纪律

- **只清理自己启的终端**：`hc kill <t>`、`hc rm <t>`。
- **不碰他人终端**：其它 agent、其它会话、由人手动开的 pane，一律不动。
- **不删交接材料与正式产物**：只清理确认属本任务之临时资源；任务临时目录、文件及终端须登记路径，用毕即清。
- 清不掉的（无法停止的终端）**须报告其状态**，不得强行删。
- `hc rm` 会删除终端记录；`hc kill` 只终止进程。想留证据时先 `--keep` 留存再处理。

```sh
hc kill <t>   # 终止自己启的终端进程
hc rm <t>     # 移除终端记录
```

---

## 8. 故障排查表

| 现象 | 可能原因 | 排查命令 | 处置 |
|---|---|---|---|
| 终端丢失（`hc ls` 里不见了） | 进程退出 / 被杀 / core 重启 / 主机关机 | `hc ls --all --json` 看 `reason`（`killed \| exited \| host_shutdown \| stopped_by_restart`）；`hc server status --json` 看 `core.id` 是否变 | 查 `hc get <t> --json`；确认归属己方再 `hc kill`/`hc rm`；他人终端不碰 |
| 需要让终端在 core 重启后存活 | 缺 `keep` 标记 | `hc keep <t>` / `hc keep <t> --off`（`--off` 取消保留） | 事后对关键终端补 `hc keep <t>`，并在 `hc get` 核对 |
| 模板不被识别（`hc templates --json` 返回空） | ① 模板目录不对；② frontmatter 格式错；③ 缺 `command` | `hc templates --json`；对照真实目录 `%APPDATA%\herdr-core\templates\`（手册写的 `~/.config/herdr-core/templates/` 在本机不存在）；`hc templates` 输出无对应条目即未被识别 | ① 放到真实目录；② frontmatter 是**逐行 `key: value`**，**不是 YAML**，只在第一个冒号处切分；未知字段/重复字段会报错；③ 补 `command` 字段。允许字段仅 `description command ready submit stop paste_gap_ms` |
| `first_message.sent=false`，任务未送达 | agent 未在 60 秒就绪宽限内就绪；或 `command` 启动失败 | `hc get <t> --json` 看 `first_message: {sent:false, reason}`；`hc read <t>` 看终端输出 | 先读 `reason`；重启或延长宽限；确认 `command` 路径可执行。**不要**改用第二次 `hc send` 蒙混（§9 反模式） |
| 模型不匹配（输出里出现 `unrecognized_model`） | 请求的模型名不被接受 | `hc run ... -- --output-format stream-json --verbose`（或直接对该 CLI 调用同样参数），核对响应中的 `message.model` | **不单判失败**。只报告代理实际返回的模型；无证据则报「未验证」，不擅换模型 |
| 后台任务不落盘 | 成果只在终端上下文里，没写文件；或终端被清理前未保存 | `hc ls --all --json` 看终端是否还在；检查 `handoff.md` 与产物路径是否存在 | 关键产出**即刻落盘**；先验副本可读，再清理终端 |
| `hc run` 超时 exit **124**，但程序仍在跑 | `hc run` 的 `--timeout` 到 | 输出含 `[hc] still running as t3` | **不要**重派。改用 `hc wait <t> --children all` 继续等；或 `hc attach <t>` / `hc read <t>` 跟进 |
| exit **3** `not_found` | 目标不存在 | `hc get tZZZ` → `{"error":{"kind":"not_found","message":"no terminal \"tZZZ\"","hint":"see `hc ls --all`"}}` | 按 hint 用 `hc ls --all` 校正地址；注意 `hc wait tZZZ` 同样 exit 3 |
| exit **9** `blocked` | 目标处于 blocked 态 | `hc get <t> --json` 看 `status`；`hc read <t>` 看为何阻塞 | 解除阻塞后再 `hc send`；`send` 有 `--if <STATUS>` 可限定 `idle \| working` |
| exit **10** `status_mismatch` | 目标状态不满足 `send` 的前置条件 | `hc get <t> --json` 看 `status` | 用 `hc send <t> "<text>" --if idle` 重试，或等待状态变化 |
| exit **11** `finished` | 目标终端已结束 | `hc ls --all --json` 看 `state` / `reason` / `exit_code` | 读其产出（`handoff.md` / 落盘文件）；已完成即验收，勿重派 |
| exit **1** `spawn_failed` | 目标程序找不到 | `hc exec --json echo hi` → `{"error":{"kind":"spawn_failed","message":"cannot start echo: program not found"}}` | 核对目标 Core 的 `sh` 能按 PATH 解析该短命令；不要改写模板 `command` 为个人绝对路径 |
| exit **7** `needs_target` | 省略了 `<t>` 且无默认终端可选 | `hc ls --all` | 显式指定终端地址或 `--name` |
| 任务迟迟无响应 | 终端未上报状态；或 core 事件流落后 | `hc get <t> --json` 看 `status`/`turn`；`hc events --terminal <t> --json` 看事件流 | 事件流落后时先收到 `missed` 再收新快照；核心是心跳 **15 s**，超过这个量级没变化要查 server |
| `hc wait` 返回 `reason: timeout` | 单轮等待窗口（默认 180s）用完 | `hc get <t> --json` | **检查点，不是失败**。仍 `working` 就再 `wait` 一次（§3.2） |

**错误统一形状**：`{"error":{"kind":"...","message":"...","hint":"..."}}`，走 stderr。

**退出码表（2026-12-16 实测）**

```
3  = not_found        7 = needs_target     9 = blocked
10 = status_mismatch  11 = finished
124 = hc run 超时（程序仍在跑，打印 "[hc] still running as t3"）
1  = spawn_failed 等一般错误
```

---

## 9. 反模式清单

**以下做法明确禁止：**

| 反模式 | 为什么错 | 正确做法 |
|---|---|---|
| 用 `sleep` + `grep` 轮询等待 HA | 丢事件、竞争、结论不可复核 | `hc wait <终端> --children all --output <X>` |
| 把任务正文放进第二次 `hc send` | 重复投递、语义混乱 | 首条任务**入 `hc run`**；`hc send` 只用于后续增量 |
| 用 `--provider` 指定模型 | 不被接受 | 用 CLI 自己的 `--model`（如 `claude --model ...`） |
| 并发重复实施同一任务 | 结果冲突、无法验收 | 同一实施任务仅一名负责 Agent；独立审查可并行 |
| 让子终端再委派 | 责任链断裂 | 子终端未经授权不得再委派 |
| `hc run` 不带 `--bg` | 整个屏幕流进输出 | 一律 `--bg` |
| 退出码 0 就宣布交付 | 退出码不等于成果 | 以实际产物或可复核结果验收（§6） |
| 用 `unrecognized_model` 单判失败 | 会误杀可用代理 | `--output-format stream-json --verbose` 核对 `message.model` |
| `hc run` 超时就重派 | 程序仍在跑（exit 124） | `hc wait` 继续等，或 `hc read`/`hc attach` 跟进 |
| 清理他人终端 / 删交接材料 | 破坏他人工作 | 只 `hc kill`/`hc rm` 己方终端（§7） |
| 模板已存在却手工拼命令 | 绕过已审核入口、模型可能不符 | 先 `hc templates` 查同名模板（§1） |
| 模板 `command` 使用绝对路径或平台后缀 | 不可移植，换机或换用户后失效 | 用 PATH 可解析的短命令（如 `claude`），由 Core 的 `sh` 解析 |
| 造假的 `HC_TERMINAL_ID` | 产生无法寻址、无法清理的孤儿终端 | 空就是空，走降级 B（[environment-detection](environment-detection.md) §7） |
| 把 `running` / `working` 当进展 | 状态不是成果 | 要 diff、探针、测试结果（§4.3） |

---

## 10. 相关页面

- [environment-detection](environment-detection.md) —— 动 `hc` 之前的前置检测与降级路径
- [cli-reference](cli-reference.md) —— `hc` 各子命令 flag 全表
- [asset-specs](asset-specs.md) —— 模板文件格式规范
- [decisions](decisions.md) —— 关键取舍与规则来源

---

**本页事实来源**：`_sources/hc-cli-facts-2026-12-16.md`（采集于 2026-12-16，hc 0.1.23）
