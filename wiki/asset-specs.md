# 资产编写规约：skill、template 与 app 资产

> 事实来源：[事实底稿 hc-cli-facts-2026-12-16](_sources/hc-cli-facts-2026-12-16.md)、[template-spec.md](../skills/hc-helper/references/template-spec.md)、[validation-rules.md](../skills/hc-helper/references/validation-rules.md)
> 观测日期：2026-12-16 ｜ hc 版本：`hc 0.1.23` ｜ 平台：Windows 11 Pro 10.0.26300
> 相关页：[命令速查](cli-reference.md) ｜ [环境检测](environment-detection.md) ｜ [派发 SOP](orchestration-sop.md) ｜ [决策记录](decisions.md) ｜ [索引](index.md)

本页是「在仓库内新增或修改任何资产前必读」的规约页。
规约分四块：skill、分发、template、app 侧资产；末尾是仓库级校验。

---

## 1. Skill 规约

### 1.1 目录结构

```
skills/<name>/
├── SKILL.md          # 入口：frontmatter + 正文
├── references/       # 详细参考资料，按需读取
├── scripts/          # 可执行脚本，纯 Node，无 npm 依赖
├── tests/            # 单元测试
├── fixtures/         # 测试夹具（valid / invalid / expected）
└── evals/            # 评测用例
```

2026-12-16 实测的 `skills/hc-template-creator/` 实际内容（2026-12-24 已并入 `skills/hc-helper/`，历史记录保留）：

```
skills/hc-template-creator/
├── SKILL.md
├── evals/evals.json
├── fixtures/{expected/codex-reviewer.md, invalid/broken.md, valid/{claude,codex}.json}
├── references/{cli-arguments.md, interaction-guide.md, template-spec.md, validation-rules.md}
├── scripts/{cli.mjs, config-schema.mjs, create-template.mjs, detect-environment.mjs,
│            fixture-test.mjs, validate-template.mjs, verify-hc.mjs}
└── tests/{environment.test.mjs, generator.test.mjs, integration.test.mjs, schema.test.mjs}
```

目录名 kebab-case；`references/` `scripts/` `tests/` `fixtures/` `evals/` 为可选子目录，按需建。

2026-12-16 决策：`hc-template-creator` 的 `evals/` 只存评测用例；每轮产物写入仓库根目录下的 `.skill-iteration/`，由 Git 忽略。原创建器已并入 `skills/hc-helper/`；2026-12-16 的评测说明随旧目录移除，用例仍在 `skills/hc-helper/evals/evals.json`。

### 1.2 frontmatter

`SKILL.md` 顶部是 YAML frontmatter，字段：

| 字段 | 必填 | 说明 |
|---|---|---|
| `name` | 是 | skill 名，与目录名一致，kebab-case |
| `description` | 是 | 何时使用；须含触发短语（如「用户说「创建 hc template」时使用」） |
| `compatibility` | 否 | 依赖与环境要求（如「Node.js 22+；HC 识别需要 Herdr 会话和 hc CLI」） |
| `metadata.version` | 是 | 语义化版本，如 `"1.1.0"`；改变 Skill 路由、门禁或外部行为时递增。**不放顶层**：agentskills 规范顶层仅 `name`/`description`/`license`/`compatibility`/`metadata`/`allowed-tools`，顶层 `version` 在 claude.ai/API 打包报错、Claude Code 静默忽略（2026-12-24 实查） |

2026-12-16 实测 `skills/hc-template-creator/SKILL.md` 的 frontmatter（旧目录已并入 `skills/hc-helper/`，以下为历史记录）：

```yaml
---
name: hc-template-creator
description: 创建 Herdr Core（hc）Agent 启动模板。把自然语言人设、完整启动命令、CLI 参数或混合资料整理成 Herdr Template；补问阻塞项、展示待确认配置、生成 Markdown，并分开验证格式、HC 识别和可选实跑。用户说「创建 hc template」「把这个角色/启动命令存成 Herdr 模板」时使用。
compatibility: Node.js 22+；HC 识别需要 Herdr 会话和 hc CLI。实际启动另需已安装的交互式 Agent CLI。
---
```

### 1.3 命名规范

- skill 目录名：`skills/<name>/`，`<name>` 为 kebab-case（小写字母、数字、连字符）。
- `<name>` 与 `SKILL.md` frontmatter 的 `name` 字段一致。
- 与其它 agent 生态同名时仍只用一套目录，靠 `npx skills` 安装（§2）暴露给不同宿主。

### 1.4 测试约定

- 测试用 Node 内置 `node:test` + `node:assert/strict`，不引入第三方测试框架。
- **每个用例前须附中文 GWT 注释**，说明作用与背景。这是本仓沿用的全局约定。

2026-12-16 实测样例（`tests/environment.test.mjs`）：

```js
// Given 空白的 Herdr 标记；When 探测当前环境；Then 不调用 hc，也不把空白当作活动会话。
test('blank HC variable skips CLI probe', () => {
  const result = environment({ env: { HC_TERMINAL_ID: ' \t ' }, call: () => assert.fail('should not call hc') });
  assert.equal(result.inHc, false);
  assert.equal(result.hc.status, 'skipped');
});
```

runner：

```powershell
node skills/hc-helper/scripts/fixture-test.mjs
node --test skills/hc-helper/tests/environment.test.mjs
```

2026-12-16 实测：`node scripts/fixture-test.mjs` ⇒ **17 用例，16 通过、1 跳过**
（跳过的正是真实 HC 用例，按默认设置不接触本机模板目录；用户授权后为 17/17）。
`node --test tests/environment.test.mjs` ⇒ **6 用例全过**。
测试默认**不接触本机模板目录**；需授权时设 `HC_TEMPLATE_CREATOR_LIVE=1` 再跑，它只在已有模板目录独占创建一个随机夹具，查询真实列表后清理，**不调用 `hc run`**。

### 1.5 脚本约定

- 纯 **Node 22+**，只用内置模块（`node:fs` `node:path` `node:os` `node:child_process` `node:util` 等）。
- **无 npm 依赖**：2026-12-16 实测 `skills/` 下没有任何 `package.json`。
- 单文件职责单一，`.mjs` ESM；公共辅助收在 `scripts/cli.mjs`（`args` / `exit` / `runCli` / `UserError` / `regularFile` / `existingFile` / `resolvedFile` / `configInput`）。
- CLI 约定：除 `--help` 和测试 runner 外，**输出 JSON**，区分 `passed` / `failed` / `skipped` 或操作对应状态。
- 退出码（本仓脚本自有，与 `hc` 的退出码体系不同）：

| 码 | 含义 |
|---|---|
| `0` | 成功 / 明确跳过 |
| `2` | 参数或静态校验不合格（`exit.invalid`） |
| `3` | I/O 或覆盖保护（`exit.io`） |
| `4` | HC 调用 / 识别失败（`exit.hc`） |
| `5` | 实跑相关（`exit.run`） |

- 未预料的错误只给错误类型，不回显参数、路径或配置内容（可能含敏感值）。

#### Node 24 与 Windows 下的三个已知坑（2026-12-16 实测，脚本编写必读）

| 坑 | 现象 | 对策 |
|---|---|---|
| **`util.parseArgs` 行为变化** | Node 24 中 `allowPositionalItems` 已失效，`strict: true` 会**直接拒绝位置参数** | 用 `strict: false` + `tokens: true` 自行收集位置参数并做严格校验（未知选项仍拒绝） |
| **Windows 8.3 短路径误报路径穿越** | `%TEMP%` 实为 `C:\Users\ADMINI~1\...`，与 `os.homedir()` 返回的长路径字符串比较会误判「路径穿越」 | 逐级向上找存在的祖先做 `realpathSync.native` 归一化后再比较；须覆盖「目标不存在」「嵌套目录不存在」两种场景 |
| **`readline` 询问不 await 则 Promise 恒真** | 把 `rl.question()` 的 Promise 直接放进 `if` 判断会**永远为真**，导致「逐文件覆盖确认」被跳过、直接覆盖 | 改 `async`/`await`；`y`/`yes` → 覆盖，其余 → 跳过 |

> 📌 这三条在 `scripts/export-assets.mjs`（2026-12-16 建库）实现时均真实踩到并已修复，新写脚本直接照此办理。

### 1.6 分级验证（写 skill 时照抄这套）

| 层 | 证据 |
|---|---|
| 静态 | `node validate-template.mjs --file <模板.md>` 回读普通文件，验证头部、字段、非空正文与 `command` 可移植性（首个可执行命令须为短命令，拒绝绝对/相对路径、`~/`、`$HOME` 与 `.exe`/`.cmd`/`.bat`/`.ps1`/`.com` 后缀） |
| HC 识别 | `node verify-hc.mjs --file <模板.md>`：需 `HC_TERMINAL_ID` 非空且文件在本机模板目录，才跑 `hc templates --json`；要求唯一匹配的模板名、命令及已指定描述，且条目没有解析错误 |
| 实际启动 | **用户单独授权**的独立步骤：观察新实例、开场任务送达、预期结果及清理；任一缺证据都不能报通过 |

> 静态检查不执行命令，不能证明 CLI 参数实际支持或 Agent 可用。
> `hc templates` 列表通常不返回正文或绝对路径，不能用它证明正文已送达。

---

## 2. 分发规约

### 2.1 唯一真源

**`skills/` 是 skill 的唯一真源。** 2026-12-25 起，仓库内安装由 `npx skills` 统一管理，取代 2026-12-16 的 junction 方案（见[决策记录](decisions.md)）：

```
skills/<name>/                  ← 真源（唯一手改处）
.agents/skills/<name>/          ← npx skills 安装的副本目录（内容须与真源一致）
.claude/skills/<name>           ← npx skills 创建的符号链接 → .agents/skills/<name>
```

- 安装产物（`.agents/skills/`、`.claude/skills/`）不入 Git；克隆后运行 `npx skills install` 或 `npx skills add ./skills/<name> -p -y` 恢复。
- 修改 `skills/<name>/` 后须重跑 `npx skills add ./skills/<name> -p -y` 同步副本并刷新 `skills-lock.json` 的 `computedHash`；如需用户级全局副本，同时运行 `npx skills add ./skills/<name> -g -y`，避免全局仍读取旧规则。
- `.qoder/` 不再纳入仓库分发；旧 junction 已于 2026-12-25 移除。
- `scripts/validate-all.mjs` 校验 `.agents/skills/<name>` 副本与真源内容一致、`.claude/skills/<name>` 为指向副本的符号链接；如存在用户级 `~/.agents/skills/<name>` 副本，也校验其与真源一致、`~/.claude/skills/<name>` 指向该副本（未安装全局副本时跳过）。

### 2.2 新增一个 skill 的完整步骤

```sh
# 1. 建真源目录 skills/<name>/，写 SKILL.md（frontmatter: name / description [/ compatibility]）与子目录

# 2. 先跑该 skill 自测；新增或修改的测试用例前附中文 GWT 注释

# 3. 用 npx skills 安装并登记（更新 skills-lock.json 与 .agents/.claude 安装产物）
npx skills add ./skills/<name> -p -y

# 4. 校验
node scripts/validate-all.mjs
```

要点：
- 写好 `SKILL.md`、`references/`、`scripts/` 与 `tests/` 后，**先跑该 skill 自测再安装**。新增或修改的测试用例前附中文 GWT 注释。
- `npx skills add ./skills/<name> -p -y` 同时写入 `skills-lock.json`（`computedHash`、`source`，本仓 `sourceType: local`），并生成 `.agents/skills/<name>` 副本与 `.claude/skills/<name>` 符号链接；两者不入 Git。
- 改 skill 后重跑同一命令同步；`node scripts/validate-all.mjs` 要求无 FAIL 才可提交（有 WARN 即使退出码 0 也不等于全 PASS）。若有新经验，先按 [wiki 写回约定](index.md#写回约定) 回写，再用 `gu`（`git-up`）提交。
- 宿主安装（对外/跨机）用 README 中的 `npx skills add ccwq/hc-tookits/skills/<name>`。
- 2026-12-16 的 junction 操作细节（`mklink /J`、`rmdir` 等）已不适用于当前分发，仅保留在[漂移合并记录](_sources/drift-merge-2026-12-16.md)作史料。

### 2.3 `skills-lock.json` schema

```json
{
  "skills": {
    "hc-helper": {
      "computedHash": "bd78aa73d5bdf5a8a88a236a4253d872525c7cb7676c05e7cc2ec41a5ec9e58e",
      "source": "./skills/hc-helper",
      "sourceType": "local"
    }
  },
  "version": 2
}
```

- 顶层两键：`skills`（name → 记录对象）与 `version: 2`。
- 每条记录三字段：
  - `computedHash` —— skill 内容哈希
  - `source` —— 相对路径，指向真源
  - `sourceType` —— 来源类型，本仓为 `local`

新增 skill 时同步加一条。

### 2.4 漂移事故与收敛（2026-12-16 已完成，历史记录）

> 2026-12-25 起仓库改用 `npx skills` 管理安装，junction 方案已退役（见 §2.1）；以下为 2026-12-16 的历史记录。

2026-12-16 开工时仓库里有**两份互不相干的 skill 实体目录**：`skills/hc-template-creator` 与 `.agents/skills/hc-template-creator`，
后者被 `.claude/` `.qoder/` `.trae/` 反向指向。两份内容同根不同源，3 个文件漂移：
`references/cli-arguments.md`、`scripts/detect-environment.mjs`、`tests/environment.test.mjs`。

**判定与执行**：以 `skills/` 为准（时间戳、file-history 快照、会话 transcript、测试交叉验证四重证据——
两版测试互跑会失败，不可互换）。旧副本整树移到 `%TEMP%\hc-tookits-backup-agents-skill-20261216\`，**未直接删除**；
四个 junction **全部重建**为指向 `skills/hc-template-creator`；`skills-lock.json` 的 `computedHash` 更新为
`7210a03a83e14a06d65324fc29dd44ee3bebd36a1502fcb40c013e36bd94a914`；验证 `node --test tests/environment.test.mjs` 6/6 通过。

2026-12-16 11:17 实测确认收敛结果：

```
<repo>\.agents\skills\hc-template-creator  <JUNCTION> → <repo>\skills\hc-template-creator
<repo>\.claude\skills\hc-template-creator  <JUNCTION> → <repo>\skills\hc-template-creator
<repo>\.qoder\skills\hc-template-creator   <JUNCTION> → <repo>\skills\hc-template-creator
<repo>\.trae\skills\hc-template-creator    <JUNCTION> → <repo>\skills\hc-template-creator
```

事故细节与四个坑（git 跟随 junction 展开、锁文件哈希失配、Windows junction 的 `isSymbolicLink()` 返回 true、并发会话改同一目录）见
[漂移合并记录](_sources/drift-merge-2026-12-16.md)。

---

## 3. Template 规约

### 3.1 文件格式

模板是 **`.md` 文件**，直接维护，和 HC 原生格式一致（无需二次转换）。

两条独立的 `---` 行之间是**头部**，头部是**逐行 `key: value`**——**不是 YAML**：

- 只在**第一个冒号**处切分，值里的冒号保留原样。
- 头部值是单行字面量，**不加 YAML 外层引号，不加字段注释**。
- `command` 里原有的 shell 引号保留。

头部之后是**正文（body）**，是 Markdown，可多行。

```markdown
---
description: Qoder 联网检索会话：只做联网检索出结论，结果落盘到临时目录，用 hc send 单行回传文件路径
command: qoderclicn --permission-mode bypass_permissions
---
# 联网检索工具人

你是为主代理临时启动的 Qoder 检索会话，只做联网检索并回传结论。

## 职责
- …
```

### 3.2 允许字段

| 字段 | 必填 | 取值 | 说明 |
|---|---|---|---|
| `description` | 否 | 单行非空文本 | 一句话说明这个角色做什么 |
| `command` | 是 | 单行非空文本 | 启动命令（含模型、思考强度、权限选项等 CLI 参数）；首个可执行命令须为可移植短命令（`claude`、`codex`、`pi` 等），不得含绝对/相对路径、`~/`、`$HOME` 或 `.exe`/`.cmd`/`.bat`/`.ps1`/`.com` 后缀 |
| `ready` | 否 | **仅 `quiet`** | 就绪判定方式；需等待 Agent 的 OSC 状态时**不写此字段** |
| `submit` | 否 | HC 按键序列 | 提交键；先查目标版本 `hc keys --help` |
| `stop` | 否 | HC 按键序列 | 停止键；同上 |
| `paste_gap_ms` | 否 | 非负安全整数 | 粘贴间隔毫秒 |

校验规则：

- **未知字段 ⇒ 报错**（`第 N 行的头部字段无效或不受支持。`）。
- **重复字段 ⇒ 报错**（`第 N 行重复定义 <key>。`）。
- **`command` 可移植性 ⇒ 报错**：首个可执行 token 不得为绝对/相对路径、`~/`、`$HOME` 或 `.exe`/`.cmd`/`.bat`/`.ps1`/`.com` 后缀；`create-template.mjs --allow-nonportable-command` 仅用于用户明确确认例外并带 warning，`validate-template`、`verify-hc`、`validate-all` 一律失败。
- `ready` 仅接受 `quiet`；其它值报错（`ready 仅接受 quiet；需等待 OSC 状态时省略该字段。`）。
- `paste_gap_ms` 须为非负安全整数。
- 头部行须匹配 `^([a-z_]+):\s*(.*)$`，字段名只能是小写字母与下划线。

### 3.3 三个反直觉点

**① 没有独立的 `model` 字段。**
模型与思考强度属于 `command` 里的 CLI 参数。手册措辞："frontmatter has `name`, `description`, `command` (including model)"。
模型授权、可用性和支持的思考强度以本机配置或用户提供的信息为准。

**② 注册名取文件名 stem，frontmatter 无需写 `name`。**
2026-12-16 实测 `qo-infoer.md` 的 frontmatter **没有** `name:` 字段，但 `hc templates --json` 输出 `"name":"qo-infoer"`。
文件名 `qo-infoer.md` ⇒ 注册名 `qo-infoer`。
（本仓生成器 `create-template.mjs` 的输入 JSON 里**有** `name`，但它只用于决定文件名，不写进头部。）

**③ 正文 body = 启动时发出的首条消息。**
`terminal.run` 语义：*"when argv[0] names a template, start its command and send its body plus the rest of argv as the first message once the agent is ready."*
正文是**角色指令**（"你是……"，做什么、不做什么、怎么交付），任务是首条消息里的另一部分。

### 3.4 启动与送达

- 模板启动给 **60 秒就绪宽限**。
- 检查 `first_message.sent`；为 `false` 表示任务**未送达**。
- `hc get <t>` 会保留 `first_message: {sent: false, reason}`，core 重启后仍在。

```powershell
hc get <t> --json | ConvertFrom-Json | Select-Object -ExpandProperty first_message
```

### 3.5 存放与导出

**仓库内 `templates/` 是真源**，导出到 HC 的模板目录。

| 位置 | 说明 |
|---|---|
| 仓库 `templates/` | 真源，随 git 管理 |
| `%APPDATA%\herdr-core\templates\` | **Windows 实际位置**（2026-12-16 实测：`C:\Users\<user>\AppData\Roaming\herdr-core\templates\qo-infoer.md`） |
| `~/.config/herdr-core/templates/` | 手册声明的位置；2026-12-16 实测本机**不存在** |

⚠️ **本地差异**：Windows 上真实位置是 `%APPDATA%\herdr-core\templates\`。
判定逻辑（`skills/hc-helper/scripts/detect-environment.mjs` 现实现）：

```js
const base = env.XDG_CONFIG_HOME?.trim() ? env.XDG_CONFIG_HOME
  : platform === 'win32' ? env.APPDATA : path.join(home, '.config');
return base && path.isAbsolute(base) ? path.join(base, 'herdr-core', 'templates') : null;
```

`XDG_CONFIG_HOME` 非空时用其 `herdr-core/templates` 子目录；否则 Linux/macOS 用 `~/.config/herdr-core/templates`，Windows 用 `%APPDATA%\herdr-core\templates`。
`detect-environment.mjs` **只输出候选路径，不创建目录**。

**先探测，再决定导出目标**：

```powershell
node scripts/detect-env.mjs
node skills/hc-helper/scripts/detect-environment.mjs
```

**导出命令**（仓库级脚本，2026-12-16 已落盘 `scripts/export-assets.mjs`）：

```powershell
# dry-run（默认）：只打印计划，不写任何文件
node scripts/export-assets.mjs templates

# 真正写入
node scripts/export-assets.mjs templates --write
```

`export-assets.mjs` 的选项：

| 选项 | 说明 |
|---|---|
| `--write` | 真正写入；**不加即为 dry-run**，只打印计划动作 |
| `--json` | 机器可读 JSON 输出 |
| `--target <dir>` | 覆盖探测到的目标目录（测试用） |
| `--only <文件名>` | 只处理指定文件，可重复（匹配相对路径或 basename） |
| `--yes` | 跳过全部覆盖询问，直接覆盖 |
| `--no-overwrite` | 一律不覆盖 |

`--dry-run` 语义（默认模式）：**枚举将要创建/覆盖的目标文件并逐条列出，不做任何写操作**。
输出条目状态：`will-copy`（计划复制）、`will-overwrite`（计划覆盖）、`identical`（内容相同，跳过）、
`conflict-skipped`（目标存在且不同，未覆盖）、`source-missing`。

覆盖与安全（脚本已实现）：

- 默认 dry-run；写入仅发生在 `--write` 模式。
- 目标目录必须解析后位于预期家目录内（防路径穿越）；源相对路径含 `..` 直接拒绝。
- 覆盖前备份为 `<原文件名>.bak-<ISO时间戳>`。若返回 `identical`，即使传了 `--write` 也不重写、不自动备份。另有备份需求时，须先独立复制并核对哈希（2026-12-16，`qo-infoer.md` 导出实测）。
- **不执行任何 `hc` 命令，不改源文件，不删目标多余文件**（同步，非镜像删除）。
- 目标已存在且内容不同时：stdin 是 TTY 则**逐文件询问** y/n；非 TTY 且无 `--yes` 则跳过（`conflict-skipped`）。

用 skill 自带生成器造单个模板时：

```powershell
# 预览（不写盘）
node skills/hc-helper/scripts/create-template.mjs --config <配置.json> --out-dir "%APPDATA%\herdr-core\templates"

# 落盘
node skills/hc-helper/scripts/create-template.mjs --config <配置.json> --out-dir "%APPDATA%\herdr-core\templates" --write
```

生成器侧的「不加 `--write`」等价于 dry-run：此时只打印预览，返回 `status: "preview"`。

覆盖保护：

- 新增以禁止覆盖的方式发布；文件系统不支持硬链接时报告失败，**不改用会覆盖的操作**。
- 明确授权的覆盖用 `--write --overwrite`，先备份为同目录的 `.bak` 文件，并报告备份路径。
- 无需覆盖时保留旧文件。

> 2026-12-16 实测的仓库现状：`templates/` 已建，含 `qo-infoer.md`；原说明文档已于 2026-12-25 移至 `docs/templates.md`。
> `qo-infoer.md` 与 HC 实际模板目录 `%APPDATA%\herdr-core\templates\qo-infoer.md` **内容完全一致**（diff 无差异）。
> 早前存在的一个拼写为 `templets/` 的目录已移除。

> ⚠️ **Herdr Core 读取的是自身环境下的模板目录**，给客户端进程临时改 `XDG_CONFIG_HOME` 不会移动已运行 Core 的目录。
> 找不到模板时先核实 Core 启动时的配置位置，**不要重启 Core 来做验证**。

### 3.6 敏感值

- 模板正文里禁止混入明文凭据；工具只兜底识别常见写法，**不能代替审阅**。
- 已有模板或备份可能含敏感值，检查时**不要回显原文或分享文件**。

### 3.7 Pi 默认模板

- [`pi` 模板](../templates/pi.md)的默认启动命令为 `pi --perm yolo`。这是**本项目的 Pi 启动方式**，不是 Pi 内置默认值。
- 2026-12-16 本机核对：Pi `1.10.0` 的 `--help` 将 `--perm` 列为扩展选项。`pi-permission-modes` `2.7.2` 的 `docs/modes.md` 说明，YOLO 不做权限提示、沙箱隔离或受保护路径拦截。该选项依赖扩展加载；模板正文要求遵守用户授权，但不提供技术隔离。
- 同日 / `hc 0.1.23`：仓库源文件与本机导出副本内容一致；Herdr 列表识别了 `pi`。**未实际启动 Pi**，不据此断言 Windows 启动或首条消息送达已通过。

### 3.8 整目录链接

2026-12-16 确认：仓库 `templates/` 保留真实文件；需要实时共用这份目录时，从仓库根目录使用 `npm run sync-templete`。这是复制导出之外的独立入口，不改变 §3.5 的复制行为。

- 默认只预览，列出链接方向、拟备份位置、系统独有文件与同名差异；复核目标确为运行中 Core 使用的目录，再加 `-- --write`。Windows 用目录 junction；其他平台用目录符号链接。脚本不调用 `hc` 或启动 Agent。
- 已有系统实体目录先完整复制到仓库 `.backup/tpl-<UTC 时间戳>/`，核对文件内容及目录结构后才切换。备份不入 Git、不自动清理。系统独有或不同版本仅留在备份，不导入仓库。
- 切换前在系统侧临时改名原目录；建链失败时尝试改名恢复。已正确指向仓库的链接不再备份；不替换其他链接或悬空链接。遇到保留的暂存目录，先核对路径和内容，再决定是否清理。
- 整目录链接会把 `templates/` 下全部 `.md` 暴露给系统模板目录。2026-12-25 已将说明文档移至 `docs/templates.md`，`templates/` 只保留模板 `.md`；历史实测（2026-12-16 / Windows / `hc 0.1.23`）中 `README` 曾被列为无效模板，未启动任何 Agent。
- 通过系统路径写入会改到仓库真源；建链后直接编辑仓库 `templates/`，不再向同一链接目录复制导出。

### 3.9 一键初始化（`npm run setup`）

2026-12-25 新增 `scripts/setup.mjs`（`npm run setup`）：一条命令完成「环境预检 → 关联全局 hc 模板目录 → 安装 `hc-helper` Skill」，供克隆本仓后配置初始化使用。

```sh
npm run setup                # 交互终端：逐项 y/N 确认后执行
npm run setup -- --dry-run   # 只预览，不写入
npm run setup -- --yes       # 跳过确认（非 TTY 环境必须加此参数才写入）
npm run setup -- --copy      # 模板步骤改用复制导出（默认整目录链接）
npm run setup -- --project   # Skill 用仓库本地 skills/hc-helper 装到当前项目（默认 -g 全局）
```

- **预检不阻断**：只读报告平台、全局模板目录状态、`hc` / `npx` 可用性与 HC 会话状态；未装 hc、不在 HC 会话内均不阻断后续步骤。
- **模板步骤**：默认调用 `syncTemplates`（§3.8 整目录链接 + `.backup/tpl-<时间戳>/` 备份）；`--copy` 调用 `scripts/export-assets.mjs templates --write --yes --target <dir>`；目标已链接到仓库时拒绝复制导出，避免写回真源；不替换其他链接或非目录。
- **Skill 步骤**：默认执行 `npx skills add ccwq/hc-tookits/skills/hc-helper -g -y`；`--project` 时执行 `npx skills add ./skills/hc-helper -p -y`（仓库内本地真源，对应 §2.1 的统一管理）。
- **交互与门禁**：交互终端逐项询问 y/N；非 TTY（CI / 管道）默认只预览，加 `--yes` 才写入；`--dry-run` 强制只预览。
- **失败策略**：步骤独立执行，单步失败不影响其他步骤，最后汇总；有失败时退出码非 0。
- **范围**：不处理为空的 app 侧资产，不要求 HC 会话，不启动/重启 Core。
- 测试：`node --test scripts/setup.test.mjs`（7 个用例，中文 GWT 注释）。

---

## 4. App 侧资产规约

### 4.1 家目录布局

herdr-app 的家目录是 `~/.config/herdr-app/`（2026-12-16 实测：`C:\Users\<user>\.config\herdr-app\`）：

```
~/.config/herdr-app/
├── mods/<模块>/mod.json          # 模块定义（面板）
├── frame/<页面>/mod.json         # 页面框架（app 自带，每次启动重写）
├── layouts/*.json                # 布局：main.json terminals.json win98.json
├── data/<模块>/store.json        # 模块数据
├── AGENTS.md                     # herdr-app 自带的 agent 说明
├── herdr.d.ts  gpui-kit.d.ts     # 类型定义
├── installed.json keys.json view.json window.json shared.json settings.json seen.json
├── telemetry/  themes/  icons/
└── herdr-app.sock
```

2026-12-16 实测模块名（`mods/`）：`agents` `changes` `confirm` `files` `help` `machine-add` `menu` `new-menu` `pane` `peek` `picker` `prompt` `sheet-pane` `sheet-side` `sheet-tabs` `spaces` `tabs` `terminals-bar` `terminals-pane` `toast` `win98` `workspace-chrome` `workspace-status` `worktree`。

`frame/` 页面：`feedback` `palette` `settings` `welcome` `whatsnew`。

**全 JSON，没有 TOML。** 旧版 herdr 的 `%APPDATA%\herdr\config.toml` 才是 TOML；herdr-app 侧一律 JSON。

`mod.json` 样例（2026-12-16 实测 `mods/spaces/mod.json`）：

```json
{ "place": "none", "title": "Spaces" }
```

`layouts/main.json` 是嵌套布局定义（`id` / `type` / `options` / `choices` …），2026-12-16 实测 `layouts/` 下还有 `win98.svg`。

### 4.2 仓库 `app/` 镜像家目录布局

仓库 `app/` 目录**镜像家目录布局**——目录名与相对路径一一对应：

```
app/
├── mods/<模块>/mod.json
├── frame/<页面>/mod.json
├── layouts/*.json
├── data/<模块>/store.json
└── <若干顶层 JSON>
```

这样家目录里出现什么文件，仓库里就有一份同名同路径的真源，导出即整目录同步。

> 2026-12-16 实测：仓库 `app/` 目录已建，含 `README.md`，**尚未落任何 app 侧资产**。

### 4.3 导出

导出是**整目录同步**（仓库脚本 `scripts/export-assets.mjs app`，2026-12-16 已落盘）：

```powershell
# dry-run（默认）：只打印计划，不写任何文件
node scripts/export-assets.mjs app

# 真正写入
node scripts/export-assets.mjs app --write
```

- **dry-run 是默认模式**：枚举将要写入/覆盖的文件并逐条列出，**不做任何写操作**。
- **逐文件覆盖确认**：目标已存在且内容不同时，stdin 是 TTY 则逐个文件询问 y/n；非 TTY 且未加 `--yes` 则跳过该文件并报 `conflict-skipped`。
- 覆盖前自动备份为 `<原文件名>.bak-<ISO时间戳>`。
- 只同步仓库源文件，**不删除目标目录中源里没有的文件**（同步非镜像删除）。
- app 目标固定为 `~/.config/herdr-app/`；模板目标按 §3.5 的候选探测。

`app/` 只放**本仓库拥有**的资产；不拷贝家目录自带的 `AGENTS.md` / `herdr.d.ts` / `gpui-kit.d.ts` / `telemetry/`。

### 4.4 改动 app 资产的纪律

- app 的 `AGENTS.md` 与 `.d.ts` 文件由 app 自己重写，**不要编辑**。
- 一次改一个 mod；不要动别的 mod，除非任务需要。
- 改完跑 `herdr-app check ~/.config/herdr-app/mods/<name>`——它加载并渲染 mod 的视图、校验 link 规则，失败时非零退出并给出确切错误。

---

## 5. 资产校验：仓库级 `scripts/validate-all.mjs`

**早期记录（已过时）**：2026-12-16 初稿记录 `validate-all.mjs` 尚未落盘。

**2026-12-16 复核**（`hc-tookits@b82ec1d`）：从仓库根运行 `node scripts/validate-all.mjs`，可加 `--json`。校验只读，检查不通过时退出码 `1`；无 `FAIL` 时退出码 `0`（可有 `WARN`）。资产改动须通过校验再提交。

检查范围：

| 检查项 | 判定 |
|---|---|
| **skill frontmatter** | 每个 `skills/<name>/SKILL.md` 有合法 frontmatter；`name` 存在、kebab-case、与目录名一致；`description` 非空 |
| **npx skills 安装布局（2026-12-25 起）** | 校验 [§2.1](#21-唯一真源) 的安装产物：`.agents/skills/<name>` 须为副本目录且内容与 `skills/<name>` 一致（文件 sha256 比对）；`.claude/skills/<name>` 须为指向 `.agents/skills/<name>` 的符号链接；缺失或不一致报 FAIL，按提示重跑 `npx skills add ./skills/<name> -p -y` 修复；若存在用户级 `~/.agents/skills/<name>` 副本，也校验其一致性与 `~/.claude/skills/<name>` 链接 |
| **template 字段 schema** | `templates/*.md` 头部逐行 `key: value`，字段在允许集内，无重复、无未知；`ready` 仅 `quiet`；`paste_gap_ms` 非负整数；正文非空；`command` 存在且为可移植短命令（非路径、无平台后缀，否则 FAIL）；并与 HC 实际模板目录做内容比对（不一致报 WARN，不报 FAIL） |
| **app JSON 可解析** | `app/` 下所有 `.json` 递归 `JSON.parse`；任一解析失败即 FAIL |
| **wiki 链接与 index 完整性** | `wiki/` 内 Markdown 相对链接的目标文件存在；`wiki/index.md` 列出所有页面 |
| **锁文件与入口** | 检查 `skills-lock.json` 的版本、条目字段与源路径；检查 `AGENTS.md` 非空且引用 `wiki/index.md` |

技术要点（2026-12-16 漂移事故 + 2026-12-25 `npx skills` 切换）：

- **`npx skills` 布局（2026-12-25 实测）**：`npx skills add ./skills/<name> -p -y` 在 `.agents/skills/<name>` 写**副本目录**，在 `.claude/skills/<name>` 建指向 `.agents/skills/<name>` 的符号链接；不创建 `.qoder/skills/<name>`。
- 判「链接指向是否正确」要用 `fs.realpathSync` 后**大小写不敏感**比较；判副本内容用文件 sha256 递归比对。
- `.agents/skills/`、`.claude/skills/` 由 `.gitignore` 排除（避免同一内容重复入库），由本脚本校验副本内容与链接。
- 改动 skill 后须重跑 `npx skills add ./skills/<name> -p -y` 同步副本并刷新 `skills-lock.json` 的 `computedHash`——锁文件记的是安装时刻的源目录树哈希，改了源没重装就会失配。

不做的检查：HC 识别、实际启动、外部机器连通性——那些属于运行时验证，按 §1.6 分级验证走。

---

## 6. 相关页面

- [命令速查](cli-reference.md)：`hc templates` / `hc run` / `hc send` 的 CLI 契约
- [环境检测](environment-detection.md)：`HC_TERMINAL_ID` 判定、hc 版本、shell 与模板目录探测
- [派发 SOP](orchestration-sop.md)：把 template 派出去的流程与故障排查
- [决策记录](decisions.md)：本页规约背后的决策
- [事实底稿](_sources/hc-cli-facts-2026-12-16.md)：本页断言的原始探测记录
