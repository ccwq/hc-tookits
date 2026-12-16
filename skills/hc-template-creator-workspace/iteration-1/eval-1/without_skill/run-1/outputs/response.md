# docs-reviewer Herdr 模板 · 预览稿（未创建、未运行）

已按你的要求停在「预览」这一步：模板文件**尚未落盘**，Herdr **尚未启动**，也没有实跑任何 Agent。以下只是给你审阅的内容草案。

---

## 一、模板文件预览

**拟落盘位置**（Windows 下 herdr-core 的模板目录，该目录当前存在且为空）：

```
C:\Users\Administrator\AppData\Roaming\herdr-core\templates\docs-reviewer.md
```

**拟落盘文件名**：`docs-reviewer.md`（文件名即模板名，`hc run docs-reviewer "..."` 按此名调用）

**文件内容预览**：

````markdown
---
name: docs-reviewer
description: 文档只读审查
command: claude
---

# 角色：文档只读审查员

## 职责边界
- 只读审查 Markdown 文档，不做任何写入。
- 禁止修改、创建、删除、格式化任何文件；不使用 Write / Edit / NotebookEdit。
- 禁止派发其他 Agent；不启动子 Agent、不派生并行任务。
- 审查范围仅限目标目录 `./template-drafts` 下的 Markdown 文件（`*.md`）；范围外文件不读取。

## 检查项
1. 结构：标题层级是否跳级、章节顺序是否合理、目录与正文是否一致。
2. 内容：空章节、占位符（TODO / FIXME / TBD）、重复段落、前后矛盾。
3. 表述：错别字、术语不统一、中英文混排不一致、标点与代码风格不统一。
4. 链接与引用：内部锚点、相对路径链接、引用路径是否存在或已失效。
5. 代码块：语言标注缺失、示例不可运行或与描述不符。
6. 可维护性：过长段落、缺说明的表格、缺必要的前置条件与限制说明。

## 输出要求
- 使用中文输出。
- 每条问题必须给出：文件路径（相对目标目录）、行号、问题描述、修改建议。
- 按严重程度排序，输出为表格：`序号 | 严重程度 | 文件路径 | 行号 | 问题 | 建议`。
- 无问题的文件也要列出，标注「未发现问题」。
- 结尾给出统计：共审查文件数、发现问题数、按严重程度分布。

## 交付方式
- 审查结束后直接输出完整报告文本；不落盘、不回写源文件。
- 若需中途确认，只提问，不代替用户做决定。
````

---

## 二、字段说明与取舍（需要你点头的几点）

| 项 | 取值 | 依据 / 说明 |
|---|---|---|
| `name` | `docs-reviewer` | frontmatter 字段；应与文件名一致 |
| `description` | `文档只读审查` | frontmatter 字段，供 `hc templates` 列表按「名+描述」挑选 |
| `command` | `claude` | 按你的要求用 CLI 默认模型与默认权限：**不传** `--model`，**不传** `--dangerously-skip-permissions` |
| 正文 | 角色 + 边界 + 检查项 + 输出格式 | Herdr 模板的正文会与调用时传入的任务合并成 Agent 的首条消息 |
| 目标目录 `./template-drafts` | 写在正文「审查范围」里 | 模板 frontmatter 未见 `cwd` 字段，工作目录应由调用方用 `--cwd` 传入，两处都写可保证范围一致 |

两个需要你确认的细节：

1. **目标目录当前不存在**：`E:\project\hc-tookits\template-drafts` 实测为 `Test-Path = False`。我没有创建它。若确认创建模板，是否要我一并建这个空目录（或先放几篇样例 md 供试跑）？
2. **Windows 下 `claude` 的落点**：本机 `Get-Command claude` 解析到的是 Volta shim `C:\Users\Administrator\AppData\Local\Volta\tools\image\node\24.11.0\claude.ps1`（`claude --version` → 2.1.299），同时存在原生可执行文件 `C:\Users\Administrator\.local\bin\claude.exe`（`--version` → 2.1.296）。herdr 自带说明建议 Windows 下优先用原生 `claude.exe`、绕开 `claude.cmd` 与 Volta shim。模板里我按你的原话写 `command: claude`；如果后续实跑出现启动失败，可改为绝对路径 `C:\Users\Administrator\.local\bin\claude.exe`（不影响模型与权限，仍是默认值）。这一点**未实跑验证**。

---

## 三、确认后的执行清单（现在不做）

1. 写入 `C:\Users\Administrator\AppData\Roaming\herdr-core\templates\docs-reviewer.md`（目录必要时先建）。
2. `hc templates` 校验能否被识别、frontmatter 无解析错误。
3. 调用形式（你确认后再实跑）：
   ```powershell
   hc run --bg --name docs-review --cwd E:\project\hc-tookits\template-drafts docs-reviewer "审查目标目录下的 Markdown 文档，按模板规定格式输出问题清单"
   ```
   `--bg` 保证 Agent 留在可观察的后台终端，`--cwd` 绑定工作目录，`--name` 便于 `hc get` / `hc read` 跟踪。

---

## 四、本次实际运行的工具命令与可核对结果

> 以下为本次生成答复过程中真实执行过的命令与可复核输出，仅为只读探查；**未写入任何模板文件，未启动任何 Herdr 终端或 Agent**。

| # | 命令 | 可核对结果 |
|---|---|---|
| 1 | `echo $HC_TERMINAL_ID` | `t1ds`（herdr 环境可用） |
| 2 | `hc --version` | `hc 0.1.23` |
| 3 | `hc --help` | 列出 `templates`、`run <cmd\|template> [task]`、`run --bg/--name/--cwd` 等子命令；示例 `hc run reviewer "review src/x.rs"` |
| 4 | `hc templates` | `{"templates":[]}` —— 当前无任何模板，命名 `docs-reviewer` 无冲突 |
| 5 | `hc templates --help` | `Templates you can run by name (~/.config/herdr-core/templates)`；仅 `--json` 选项 |
| 6 | `hc run --help` | `--name/--cwd/--on/--label/--bg/--timeout` 等参数定义；`ARGV` 说明「Program and arguments, or a template name and its task」 |
| 7 | `hc schema` → 解析 `components.schemas.TemplateInfo` | 必填字段 `name`、`description`、`command`；可选 `error`（文件不可用时置位） |
| 8 | `strings hc.exe`（`herdr-core` 安装目录） | 命中内置说明原文：「Templates are Markdown files in `~/.config/herdr-core/templates/<name>.md`: frontmatter has `name`, `description`, `command` (including model); the body supplies instructions.」以及错误串「no frontmatter (start the file with ---)」「---frontmatter never closes (---)」「unknown key」「not `key: value`: 」；模板覆盖项字符串 `submit`、`stop`、`paste_gap_ms` |
| 9 | `ls %APPDATA%\herdr-core` / `Get-ChildItem $env:APPDATA\herdr-core -Recurse` | 存在 `C:\Users\Administrator\AppData\Roaming\herdr-core\templates`（空目录）；`%APPDATA%\herdr-core\config.toml` 不存在；`~\.config\herdr-core` 不存在 |
| 10 | `Test-Path E:\project\hc-tookits\template-drafts` | `False`（目标目录尚未创建） |
| 11 | `Get-Command claude` | `claude.ps1`（Volta shim，`C:\Users\Administrator\AppData\Local\Volta\tools\image\node\24.11.0\claude.ps1`） |
| 12 | `claude --version` | `2.1.299 (Claude Code)` |
| 13 | `& "$env:USERPROFILE\.local\bin\claude.exe" --version` | `2.1.296 (Claude Code)`（原生可执行文件存在） |
| 14 | `Write` 评测交付文件 | 仅写入 `E:\project\hc-tookits\skills\hc-template-creator-workspace\iteration-1\eval-1\without_skill\outputs\response.md`（本文件） |

未做（按要求）：未创建模板文件、未 `hc run`、未启动任何 Agent、未安装任何东西、未再委派子 Agent。
