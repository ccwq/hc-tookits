# `docs-reviewer` Herdr 模板 — 待确认预览

以下为预览结果。**尚未创建任何文件，也未实际启动 Agent**，等待你确认后再写入。

---

## 一、待确认配置

| 项目 | 取值 | 说明 |
| --- | --- | --- |
| 模板名称 | `docs-reviewer` | 注册名，同时是文件名 `docs-reviewer.md` |
| 描述 | `文档只读审查` | 按你指定的原文 |
| 启动命令 | `claude` | 完整命令，无额外参数 |
| 模型 | **CLI 默认模型** | 未指定 `--model`，由 claude CLI 自行决定 |
| 权限 | **CLI 默认权限** | 未指定 `--permission-mode` / `--dangerously-skip-permissions`，由 claude CLI 自行决定 |
| 思考强度 | 未指定 | 由 CLI 默认 |
| 其他 CLI 参数 | 无 | 只读约束写进角色正文，不通过参数实现 |
| HC 可选字段 | `ready` / `submit` / `stop` / `paste_gap_ms` 全部省略 | 默认等待 Agent 的 OSC 状态；按键序列需先核对 `hc keys --help`，本次不需要 |
| 导出目标路径 | `E:\project\hc-tookits\template-drafts\docs-reviewer.md` | 相对路径 `./template-drafts` 按当前工作目录 `E:\project\hc-tookits` 解析 |

### 完整命令（非敏感，可公开）

```
claude
```

无环境变量、无凭据、无 shell 管道或重定向。Herdr 通过 `sh` 执行 `command`，本机 `sh` 可用。

---

## 二、角色正文（模板正文全部内容）

```markdown
# 角色：文档只读审查

只读检查 Markdown 文档，按中文输出问题清单（路径 + 行号）。不修改任何文件，也不派发其他 Agent。

## 工作范围

- 目标目录：`./template-drafts`
- 只处理 Markdown（`*.md`）文档
- 允许：读取文件、检索内容、统计与比对
- 禁止：写入或改写文件、重命名或删除文件、执行 git 提交等变更类操作
- 禁止：派发子 Agent、启动子会话、把任务委派出去

## 输出要求

- 全程使用中文
- 逐条列出发现的问题，每条包含：问题类型、文件路径、行号、问题说明
- 行号格式为 `路径:行号`，例如 `template-drafts/guide.md:42`
- 按严重程度从高到低排序；无问题时明确说明未发现问题
- 只报告在所读文件中实际看到的内容，不臆测未读到的部分

## 附注

启动时收到的具体任务会附在本角色说明之后，请以该任务为准。
```

---

## 三、生成后的文件全文预览

```markdown
---
description: 文档只读审查
command: claude
---

# 角色：文档只读审查

只读检查 Markdown 文档，按中文输出问题清单（路径 + 行号）。不修改任何文件，也不派发其他 Agent。

## 工作范围

- 目标目录：`./template-drafts`
- 只处理 Markdown（`*.md`）文档
- 允许：读取文件、检索内容、统计与比对
- 禁止：写入或改写文件、重命名或删除文件、执行 git 提交等变更类操作
- 禁止：派发子 Agent、启动子会话、把任务委派出去

## 输出要求

- 全程使用中文
- 逐条列出发现的问题，每条包含：问题类型、文件路径、行号、问题说明
- 行号格式为 `路径:行号`，例如 `template-drafts/guide.md:42`
- 按严重程度从高到低排序；无问题时明确说明未发现问题
- 只报告在所读文件中实际看到的内容，不臆测未读到的部分

## 附注

启动时收到的具体任务会附在本角色说明之后，请以该任务为准。
```

---

## 四、已完成的验证

| 层级 | 结果 | 证据 |
| --- | --- | --- |
| 预览生成 | 通过 | `create-template.mjs --config - --out-dir ./template-drafts` 返回 `status: preview`，未加 `--write`，磁盘无新文件 |
| 静态格式（内存等价） | 通过 | `checkConfig` 返回 `[]`，`parseTemplate` 返回 `[]`，头部为 `---` / `description:` / `command:` / `---` 四行 |
| 名称冲突 | 无 | `hc templates --json` 返回 `{"templates":[]}` |
| 凭据扫描 | 通过 | 配置中无明文凭据、无 token/key 赋值 |
| HC 识别 | **未执行，且当前路径下注定跳过** | 见下方说明 |
| 实际启动 | 未执行 | 你未授权，不做任何实跑 |

### 需要你留意的两点

1. **导出目录不等于 HC 安装目录。** 本机 HC 模板安装目录是 `C:\Users\Administrator\AppData\Roaming\herdr-core\templates`，而你指定的目标是 `E:\project\hc-tookits\template-drafts`。文件写到 `template-drafts` 只是项目内导出，**不会在 HC 里注册为 `docs-reviewer`**，之后 `hc run docs-reviewer` 不会找到它。若你希望 HC 直接可用，导出目录应改为本机模板安装目录；若你就是要放项目里走版本管理，那就接受它暂时不可被 `hc run` 直接调用。
2. **`./template-drafts` 目前不存在。** 目录会在写入时自动创建。是否同名文件已存在我也无法在未写入前断言，写入时会用「禁止覆盖」方式发布；若发现同名文件会先停下报告，不会静默覆盖。

### 一处歧义（不影响本次预览，但请确认）

你把 `./template-drafts` 列为「目标目录」。本预览同时按两种读法处理：导出目标路径用它，角色正文的审查范围也写了它。理由是这个目录名本身像「模板草稿集」，既像新模板草稿的存放处，也像审查对象所在处。**如果你只想指其中一个**，告诉我是哪个，我改后重新给你预览。

---

## 五、当前状态与下一步

- 磁盘状态：**未创建** `docs-reviewer.md`，`template-drafts` 目录也尚未建立。
- 未启动任何 Agent，未创建终端，未安装任何东西，未派发其他 Agent。
- 需要你回复的内容：
  1. 是否按上面的命令、角色正文、导出路径**确认创建**；
  2. 导出路径用 `./template-drafts`（项目导出）还是本机 HC 模板安装目录；
  3. 第四节末尾的目录歧义如何裁定。

确认后我会执行写入（`--write --out-dir <目录>`），随后做静态回读与 HC 识别验证。**实际启动仍需你单独授权**，本次不会执行。

---

## 附录：本次实际运行的工具命令与可核对结果

### 读取的文件（只读）

| 命令 | 结果 |
| --- | --- |
| `Read E:\project\hc-tookits\skills\hc-template-creator\SKILL.md` | 读取成功，5 步流程：整理 / 预览 / 创建 / 验证 / 交付 |
| `Read .../references/template-spec.md` | 模板契约：`---` 包裹的 `key: value` 头部 + Markdown 正文；`name`/`command`/`body` 必填 |
| `Read .../references/cli-arguments.md` | Herdr 用 `sh` 执行命令；命令已完整给出则保留原样，不擅自加模型/权限参数 |
| `Read .../references/interaction-guide.md` | 用户允许默认值时不必补问；确认仅覆盖展示的命令、角色、路径与写入方式 |
| `Read .../references/validation-rules.md` | 三层验证：静态 / HC 识别 / 实际启动；实际启动需单独授权 |
| `Read .../scripts/{create-template,detect-environment,validate-template,verify-hc,config-schema,cli}.mjs` | 确认参数名：`--config`（`-` 走 stdin）、`--out-dir`、`--write`、`--overwrite`、`--file` |

### 执行的命令（均为只读探测，无写入）

| 命令 | 退出码 | 可核对输出 |
| --- | --- | --- |
| `node skills/hc-template-creator/scripts/detect-environment.mjs` | 0 | `{"status":"ok","inHc":true,"templateDir":"C:\\Users\\Administrator\\AppData\\Roaming\\herdr-core\\templates","hc":{"status":"available","version":"0.1.23"}}` |
| `echo "[${HC_TERMINAL_ID:-<empty>}]"` | 0 | `[t1ds]`（非空，具备 HC 识别条件） |
| `node --version` | 0 | `v24.11.0`（满足 Node.js 22+） |
| `which claude` | 0 | `/c/Users/Administrator/AppData/Local/Volta/tools/image/node/24.11.0/claude` |
| `claude --version` | 0 | `2.1.299 (Claude Code)` |
| `claude --help` | 0 | 确认 CLI 支持 `--model` / `--permission-mode` 等选项；因你指定用默认值，故一律不加 |
| `which sh` | 0 | `/usr/bin/sh`（GNU bash 5.3.15 cygwin，Herdr 执行 `command` 的前置条件满足） |
| `ls -la template-drafts` | 0 | `No such file or directory` → 目录尚不存在 |
| `hc templates --json` | 0 | `{"templates":[]}` → 无同名模板冲突 |
| `hc --help` | 0 | 确认 `hc templates`、`hc run --bg --json --no-notify --name --cwd` 等子命令存在 |

### 预览命令（未加 `--write`，磁盘无变化）

```
cat <<'JSON' | node skills/hc-template-creator/scripts/create-template.mjs --config - --out-dir "./template-drafts"
{ "name": "docs-reviewer", "description": "文档只读审查", "command": "claude", "body": "..." }
JSON
```

退出码 `0`，输出：

```json
{
  "status": "preview",
  "file": "E:\\project\\hc-tookits\\template-drafts\\docs-reviewer.md",
  "content": "---\ndescription: 文档只读审查\ncommand: claude\n---\n# 角色：文档只读审查\n..."
}
```

`status: preview` 而非 `created` / `failed`，即渲染成功且未落盘。

### 内存态静态校验（不写文件）

```
cat <<'JSON' | node -e "...checkConfig(cfg); parseTemplate(renderTemplate(cfg), cfg.name)..."
```

输出：

```
checkConfig errors: []
parseTemplate errors: []
header bytes: ["---","description: 文档只读审查","command: claude","---"]
```

### 未执行的操作

- 未运行 `create-template.mjs --write`（无文件创建）
- 未运行 `validate-template.mjs --file` 与 `verify-hc.mjs --file`（依赖已落盘的文件；等确认创建后再做）
- 未运行 `hc run` 或任何实际启动
- 未安装 Agent、未改权限、未派发其他 Agent
