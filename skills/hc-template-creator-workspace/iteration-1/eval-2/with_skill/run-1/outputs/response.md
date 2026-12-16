# 答复：文档审查员 hc template

已按 `hc-template-creator` Skill 推进到「预览」这一步。**没有写任何模板文件，没有启动任何实例**——按 Skill 规则，写入需要你明确确认。

---

## 一、我已经确定的部分（来自你的描述，无需再问）

| 项 | 值 | 来源 |
| --- | --- | --- |
| 角色 | 文档审查员 | 你的原话 |
| 职责 | 只读检查 Markdown | 你的原话 |
| 输出语言 | 中文 | 你的原话 |
| 输出内容 | 路径 + 行号 | 你的原话 |
| 写权限 | 无：不改文件 | 你的原话 |
| 派发其他 Agent | 无 | 你的原话 |
| 目标 CLI | **Claude Code**（推荐） | 本机已装 `claude`；已用 `claude --help` 核对过参数 |
| 目标路径 | `C:\Users\Administrator\AppData\Roaming\herdr-core\templates` | `detect-environment.mjs` 实测输出 |
| 模板名 | `docs-reviewer` | 沿用 Skill 内既有 fixture 的命名 |

**环境实测（`node scripts/detect-environment.mjs`）**：

```json
{
  "status": "ok",
  "inHc": true,
  "templateDir": "C:\\Users\\Administrator\\AppData\\Roaming\\herdr-core\\templates",
  "hc": { "status": "available", "version": "0.1.23" }
}
```

`hc templates --json` 当前返回 `{"templates":[]}`，目标目录为空，**`docs-reviewer` 无同名冲突**，无需覆盖授权。

**权限约束怎么落到命令行**（关键点：`claude` 的"只读"不是靠提示词，而是靠工具白名单）：

- `--permission-mode dontAsk` — 不弹权限对话框，无法弹窗的动作直接拒绝。取值来自 `claude --help` 实际输出：`acceptEdits, auto, bypassPermissions, manual, dontAsk, plan`。
- `--allowedTools "Read,Grep,Glob"` — 只放开只读三件套。
- `--disallowedTools "Edit,Write,MultiEdit,NotebookEdit,Bash,Task,Agent"` — 显式禁掉改写类、Shell、以及派发子 Agent 的 `Task`/`Agent` 工具（这两个工具名在 `claude.exe` 二进制中确认存在：`Task tool`、`Agent tool`）。

正文里再写一遍同样的限制，是双保险：命令行拦的是"权限"，正文拦的是"意图"。

---

## 二、待确认预览（未写入）

命令：`node E:\project\hc-tookits\skills\hc-template-creator\scripts\create-template.mjs --config -`（走 stdin，不落盘，**不加 `--write`**）

渲染结果：

```markdown
---
description: 文档只读审查
command: claude --model $REVIEW_MODEL --permission-mode dontAsk --allowedTools "Read,Grep,Glob" --disallowedTools "Edit,Write,MultiEdit,NotebookEdit,Bash,Task,Agent"
submit: enter
stop: ctrl+c
paste_gap_ms: 150
---
你是文档审查员。

## 职责

- 只读检查 Markdown 文档，找出问题并给出审查意见。

## 输出要求

- 全程使用中文。
- 每条问题给出：文件路径、行号、问题描述、修改建议。
- 按文件路径分组，组内按行号升序。
- 只报告确实存在的问题，不做无依据的推测。
- 本次审查范围以启动时附带的任务文本为准。

## 硬性限制

- 只读：不修改、不创建、不删除任何文件。
- 不派发子 Agent，不启动其他进程，不执行 Bash 命令。
- 需要执行外部命令时，停止并说明所需命令，交由用户执行。
```

字段说明：`submit: enter` / `stop: ctrl+c` 是 HC 按键序列，取值依据 `hc keys --help`（`enter, esc, tab, up, ctrl+c, alt+x, f5, a, ...`）。`ready` 留空，因为模板规范说默认等待 Agent 的 OSC 状态；只有需要 `quiet` 时才写该字段。`paste_gap_ms: 150` 取自 Skill 内 `fixtures/valid/codex.json` 的既有值。

**`$REVIEW_MODEL` 是故意留的占位符**，不是笔误——见下面第 1 个问题。

---

## 三、还差一个决定：本轮阻塞问题

按 Skill 的交互规则，每轮只问一个当前阻塞项。这个问题决定了 `command` 里的 `--model` 到底写什么，而模型名必须与本机实际可用的标识对应，不能凭空指定。

> **第 1 / 预计 3 个问题**
>
> **模板用哪个模型？**（你说"便宜一点的模型"，但便宜的具体型号取决于用哪个 CLI，而 CLI 本身也有差异）
>
> - **选项 A（推荐）**：`claude --model haiku`
>   - `haiku` 是本机 `claude` 认识的别名（`claude.exe` 内确认别名表含 `sonnet, opus, haiku, fable`）。
>   - 本机账户相关的模型映射已从评测记录移除。当前运行入口与模型成本并未实跑确认。
>   - 理由：审查是纯读 + 归纳任务，不需要强推理；且不用改任何全局配置。
> - **选项 B**：`claude --model <具体 model id>`
>   - 可选本机配置中的模型（账户的具体路由已从评测记录移除）。
>   - 理由：如果想避开 `haiku` 别名的转发、指名要某个具体后端，选这个。**请把完整 model id 原样给我**，不要给缩写。
> - **选项 C**：`codex --model <model>`
>   - 本机 `codex` 也已安装（账户模型和提供商设置已从评测记录移除）。
>   - 换成 Codex 会同时改变只读机制（`-s read-only -a never`，见下）和可用模型名，所以它其实是**换 CLI**，不是单纯换模型。
>
> 选完这个后，我还需要问 2 个问题（共 3 个）：**目标是否直接写进 hc 正式模板目录**（还是先导出到项目目录 `./template-drafts`），以及**是否授权实际启动一次**做实跑验证。

---

## 四、如果选 Codex 的话，只读机制是这样（已实测可渲染）

```markdown
---
description: 文档只读审查
command: codex --model $REVIEW_MODEL --sandbox read-only -a never
ready: quiet
submit: enter
stop: ctrl+c
paste_gap_ms: 150
---
你是文档审查员。

只读检查 Markdown 文档，用中文列出问题、文件路径和行号。不修改文件，不派发子 Agent。
```

Codex 的 `-s read-only` 是沙箱层只读，比 Claude 的工具白名单更强一层；代价是 `codex --help` 里 `-a` 的可选值只有 `untrusted / on-failure / on-request / never`，没有 Claude 那种"禁止派发子 Agent"的显式开关，只能靠正文约束。

---

## 五、我没有做、也不会擅自做的事

- **没有写模板文件**。预览命令走 stdin、不加 `--write`，`create-template.mjs` 返回 `{"status":"preview","file":null}`，磁盘上零新增。Skill 明确要求：没有明确确认前不写。
- **没有启动任何 Agent 实例**，也没有跑 `hc run`。实跑是独立的第三步，需要你单独授权。
- **没有替你选模型**。`$REVIEW_MODEL` 保持占位，等你回答第 1 个问题。
- **没有验证过 CLI 参数在真实会话中的行为**。`--help` 只证明选项存在，不证明该模型可用、也不证明运行时约束真的生效；这些只能靠实跑观察。

## 六、确认后的执行顺序

1. `create-template.mjs --config - --write --out-dir <已确认目录>` 写入（同名文件需 `--overwrite` + 单独授权，并报告 `.bak` 备份路径）。
2. `validate-template.mjs --file <生成文件>` 静态回读。
3. `verify-hc.mjs --file <生成文件>` 查 HC 是否识别（`HC_TERMINAL_ID` 当前非空，且文件在本机模板目录内才会真查 `hc templates --json`）。
4. 实跑（仅在你单独授权后）：`hc run --bg --json --no-notify --name <唯一临时名> --cwd <确认目录> docs-reviewer <自检任务>`，结束后只清理本次创建的实例。

---

## 附录：实际运行的工具命令与可核对结果

### 读取的 Skill 文件

```
Read  E:\project\hc-tookits\skills\hc-template-creator\SKILL.md
Read  E:\project\hc-tookits\skills\hc-template-creator\references\interaction-guide.md
Read  E:\project\hc-tookits\skills\hc-template-creator\references\template-spec.md
Read  E:\project\hc-tookits\skills\hc-template-creator\references\cli-arguments.md
Read  E:\project\hc-tookits\skills\hc-template-creator\references\validation-rules.md
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\create-template.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\cli.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\config-schema.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\detect-environment.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\validate-template.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\verify-hc.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\scripts\fixture-test.mjs
Read  E:\project\hc-tookits\skills\hc-template-creator\fixtures\expected\codex-reviewer.md
Read  E:\project\hc-tookits\skills\hc-template-creator\fixtures\valid\claude.json
Read  E:\project\hc-tookits\skills\hc-template-creator\fixtures\valid\codex.json
```

### 命令与结果

| # | 命令 | 结果 |
| --- | --- | --- |
| 1 | `node scripts/detect-environment.mjs` | `inHc: true`，`templateDir: C:\Users\Administrator\AppData\Roaming\herdr-core\templates`，`hc: available 0.1.23` |
| 2 | `hc templates --json` | `{"templates":[]}`（无同名冲突） |
| 3 | `hc keys --help` | 键名含 `enter`, `esc`, `tab`, `up`, `ctrl+c`, `alt+x`, `f5`, `a` |
| 4 | `hc run --help` | 确认 `--bg --json --no-notify --name --cwd` 均存在 |
| 5 | `command -v claude codex qoder hc` | `claude`/`codex`/`hc` 已装；`qoder` **未装** |
| 6 | `claude --help` | `--model`（别名 `fable/opus/sonnet/haiku`）、`--permission-mode`（`acceptEdits/auto/bypassPermissions/manual/dontAsk/plan`）、`--allowedTools`、`--disallowedTools` 均存在 |
| 7 | `codex --help` | `-m/--model`、`-s/--sandbox`（`read-only/workspace-write/danger-full-access`）、`-a/--ask-for-approval`（`untrusted/on-failure/on-request/never`）均存在 |
| 8 | `grep -aoE '"(fable\|opus\|sonnet\|haiku)"' claude.exe` | 计数 `fable 54 / haiku 60 / opus 145 / sonnet 101`，别名表确认 |
| 9 | `grep -aoE 'Agent tool\|Task tool' claude.exe` | 命中 `Task tool`、`Agent tool`，两个子 Agent 工具名确认 |
| 10–11 | 读了本机 Agent 配置 | 相关账户配置已从评测记录移除；修订后的 Skill 禁止在此阶段读取。 |
| 12 | `node scripts/create-template.mjs --config -`（Claude 版配置） | `{"status":"preview","file":null}` + 完整渲染正文（见第二节） |
| 13 | `node scripts/create-template.mjs --config -`（Codex 版配置） | `{"status":"preview","file":null}` + 完整渲染正文（见第四节） |
| 14 | `node scripts/fixture-test.mjs` | `tests 8 / pass 8 / fail 0`，duration 783.67ms |
| 15 | `where sh` | `C:\Program Files\Git\usr\bin\sh.exe`（Herdr 用 `sh` 执行 `command`，本机满足） |
| 16 | `echo $HC_TERMINAL_ID` 长度检查 | 非空（长度 4）→ 允许走 `verify-hc.mjs` 的 HC 识别分支 |

### 未验证项

- 模板尚未写入，`docs-reviewer.md` 在磁盘上不存在。
- `validate-template.mjs` / `verify-hc.mjs` 未针对目标文件跑过（文件还不存在）。
- `--model haiku` 在真实会话里实际落到哪个后端、是否可授权，未实测。
- `dontAsk` + 工具白名单在真实会话里是否确实拦住写入与派发，未实测。
- 未执行 `hc run`，无实跑证据。
