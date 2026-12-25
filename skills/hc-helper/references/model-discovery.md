# Claude Code Worker 模型发现

**何时读取**：明确按 Worker 派发 Claude Code，或用户明确要求用本地 Worker 的模型来准备模板时。`--readme` 加载规约、一般模板查询、沿用 CLI 默认模型都不运行此脚本。

1. **发现**：从 Skill 目录取脚本绝对路径，运行 `node <skill-dir>/scripts/discover-models.mjs`。已有 Worker 名可加 `--worker <name>`，按 `name` 精确筛选。默认读取 `~/.claude/agents/*.md` 的 frontmatter (`name`、`model`、`description`) 及 `~/.claude/CLAUDE.md` 的 `Worker定义` 段。该段只认 ``- `name` → 描述`` 及行首加 `//` 的暂停形式，不解析其它调度文字。可用 `--agents-dir <dir>` 和 `--claude-md <file>` 覆盖路径。
2. **解释**：JSON 的 `workers` 每项给出 `name`、`model`、`description`、`capabilities`、`paused`、`assignable` 和 `source`。`capabilities` 优先取 Worker 定义，缺失时用 frontmatter 描述。`paused: false` 才表示已确认启用，`true` 表示暂停，`null` 表示未知或歧义。`assignable` 只说明存在可显式传递的模型字符串；缺少模型、空值和 `inherit` 都是 `model: null`、`assignable: false`。同名配置歧义不选；不同 Worker 即使同模型仍分别保留。条目和路径仅供本地决策，不把本机配置清单写进共享文件或外部消息。
3. **选择**：只有 `paused: false` 且 `assignable: true` 的 Worker 才进入显式模型派发候选；再核对任务与能力、授权、目标 Core 和目标 CLI。发现结果是本地配置证据，不证明模型在本机或远端运行时可用。调用失败或启用状态未知时报告原因，不按默认模型替代所请求 Worker。
4. **交付参数**：明确选定后，原样传 `model`（包括 `[1M]` 等后缀）。直接启动时传独立的 `--model` 和模型值参数；组成 `sh` 模板命令时把模型值按 shell 字面量正确引用，例如 `claude --model 'model-id[1M]'`，不要将值当 shell 代码。共享模板不从本机清单自动写入个人模型 ID。若目标模板没有显式模型、模型无法核实或与选中 Worker 不同，停下询问兼容模板、改选 Worker 或明确授权的直接启动；模板任务位置参数不是模型覆盖参数。

默认输出 JSON，不运行 CLI、不写文件。退出码 `0` 表示查询成功或单源降级（检查 `status`、`warnings` 和各条目状态），`1` 表示两源均不可读，`2` 表示参数错误。
