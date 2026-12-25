# hc-tookits

本仓主收 herdr-core（`hc`）与 herdr-app 的 skill、template，兼收 app 资产。非上游源码仓，不安装 Agent CLI，不重写 `hc`。人、Agent 同循此规；详见 [wiki/index.md](wiki/index.md)。

## 开工前

- **项目决策、子 Agent 简报前**：必读 [wiki 索引](wiki/index.md) 与相关主题页；涉及现状，复核版本与来源。简报附 wiki 或证据链接，写明目标、范围、排除项与验收标准，不粘贴整页。例行小任务按需查页，不必通读。
- **硬触发**：动 `hc` 前必读[环境检测](wiki/environment-detection.md)，验过再行；`HC_TERMINAL_ID` 缺失、空串或纯空白时，禁用 Herdr 特性，改由普通 subagent 或主 Agent 自办；仅在 HC 会话内按需读 `~/.claude/herdr-README.md`。改资产前必读[资产规约](wiki/asset-specs.md)。
- **查用法**：命令、退出码、API 查 [CLI 速查](wiki/cli-reference.md)；派发、等待、验收、清理与排障查 [派发 SOP](wiki/orchestration-sop.md)。手册以 `hc --skill`、`herdr-app --skill` 为准，wiki 记本地差异与实证，不抄手册全文。

## 真源与分发

| 路径 | 职责 |
|---|---|
| `skills/<name>/` | skill 唯一真源；`.agents/`、`.claude/`、`.qoder/` 下的 `skills/<name>` 须为直指真源的 Windows junction，分发路径不入 Git。 |
| `templates/`、`app/` | template 与 app 资产真源。导出只复制；模板整目录建链另用 [`sync-templete`](wiki/asset-specs.md#38-整目录链接)；克隆后一站式初始化用 `npm run setup`（[§3.9](wiki/asset-specs.md#39-一键初始化npm-run-setup)）。 |
| `scripts/`、`wiki/` | 仓库工具与跨会话记忆；入口、用法与史料见 wiki 索引。 |

## 收工前

1. **验收**：改 skill 同步更新 `skills-lock.json` 的 `computedHash`；新增 skill 先跑自测，新添或修改的测试用例前附中文 GWT 注释。改资产后须通过 `node scripts/validate-all.mjs` 方可提交；校验只读，不改文件、链接或配置。新增 skill 步骤见[资产规约 §2.2](wiki/asset-specs.md#22-新增一个-skill-的完整步骤)。
2. **回写**：只写已确认的可复用决策、用户纠正与可验证经验；无新结论就不写，未验证线索留在任务交接里。更新受影响页面并同步索引；新页入索引且与相关页互链；决策追加至[决策记录](wiki/decisions.md)。细则见 [wiki 写回约定](wiki/index.md#写回约定)。
3. **巡检**：遇结论相悖、相关版本变化或多页联动，按 [wiki 巡检规则](wiki/index.md#何时巡检) 复核；静态校验不代替语义巡检。
4. **提交**：一主题一提交，不混无关改动；提交信息由 `gu`（`git-up`）生成。

## 参谋模式与历史

- `/chief-of-staff` 仅由用户显式调用；普通任务、委派与 wiki 读写不以此为前提。主 Agent 负责用户沟通、委派与验收，并将可复用结论写回项目 wiki。详见 [参谋模式与巡检](wiki/index.md#参谋模式与巡检)。
- 项目历史可能实质改变答案或下一步时，用 `psm` 读取相关项目经验，按需查阅关联 Wiki；用户明确要求查历史时直接详查；仅在用户明确要求并授权具体操作时保存或评分。
