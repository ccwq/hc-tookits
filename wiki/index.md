# hc-tookits wiki

> **这是什么**：`hc-tookits` 仓库的跨会话记忆。把 herdr-core（`hc`）与 herdr-app 的用法经验、资产编写规约、决策理由固化在这里，供人和后续 agent 复用。
> **事实基准**：2026-12-16 实测，Windows 11 Pro 10.0.26300，`hc 0.1.23`。
> **入口**：[AGENTS.md](../AGENTS.md) 是规约入口，本页是全部细节的索引。

## 体例

本 wiki 是**历史记录**，不是活文档：

- **每条关键断言带日期与 hc 版本**，写成「2026-12-16 / `hc 0.1.23` 实测」这样的形式。没有日期的断言半年后无法判断真假。
- **改动时新增断言，把旧的标为过时，而不是直接删改**。被取代的说法保留原样并标注取代关系，供追溯。
- **引用来源不复制原文**。`hc --skill`（335 行）与 `herdr-app --skill`（228 行）随版本更新，本 wiki 只引用它们、只记录本地差异与踩过的坑。
- 原始探测记录放在 `_sources/`，页面断言尽量能追溯到那里。

---

## 页面

### 一、环境与前置判断

| 页面 | 摘要 |
|---|---|
| [environment-detection](environment-detection.md) | 动 `hc` 之前必走的 8 项检测与三分流判定（`HC_TERMINAL_ID` 空 / server 不可用 / 无可用 agent CLI 的降级路径）。 |

### 二、命令与协议

| 页面 | 摘要 |
|---|---|
| [cli-reference](cli-reference.md) | 命令速查与输出契约：管道默认 JSON、错误形状、退出码全表、`<t>` 寻址规则、`hc schema` 的 39 schemas / 36 methods 与关键对象 required 字段、`hc events` 的订阅与过滤器语义。 |

### 三、派发与排障

| 页面 | 摘要 |
|---|---|
| [orchestration-sop](orchestration-sop.md) | 派发前检查清单、`hc run --bg` 派发、等待与就绪判定、成果落盘 `handoff.md`、按产物验收、只清理己方终端。 |

### 四、资产编写规约

| 页面 | 摘要 |
|---|---|
| [asset-specs](asset-specs.md) | skill / template / app 三类资产的写法与校验：skill 目录结构与 frontmatter、唯一真源与四个 junction 分发、template 的逐行 `key: value` 头部与字段约束、导出到 HC 与 app 家目录、仓库级 `validate-all` 口径。 |

### 五、决策与索引

| 页面 | 摘要 |
|---|---|
| [decisions](decisions.md) | 决策记录（历史体表格）：2026-12-16 确认的 23 条决策，含决策、理由与影响面。 |
| [index](index.md) | 本页：全部页面索引与写回约定。 |

### 六、来源

| 页面 | 摘要 |
|---|---|
| [_sources/hc-cli-facts-2026-12-16](_sources/hc-cli-facts-2026-12-16.md) | 事实底稿：`hc` CLI 与 herdr-app 的原始探测记录（身份与环境变量、CLI 表面、退出码、模板机制、schema 表面、events 语义、家目录结构、仓库现状）。 |
| [_sources/drift-merge-2026-12-16](_sources/drift-merge-2026-12-16.md) | 漂移合并与 junction 重建记录：两份 skill 实体的判定依据、重建动作与暴露出的四个坑。 |

---

## 写回约定

任务结束时若有新经验，**必须**回写 wiki：

1. **更新受影响的页面**——新经验落在哪一页就改哪一页，不新建孤页。找不到合适页面说明分类有问题，此时才新建页，并同步在本页索引里加一行。
2. **同步更新本索引**——新增页面、页面改名或拆分，都要在这里体现；每页一行链接 + 一句话摘要。
3. **新断言带日期与 hc 版本**；被取代的旧断言**标为过时**而不是删除，保留可追溯性。
4. **引用来源不复制原文**——手册和外部文档用链接引用，只记录本地差异、本机实测结果和踩过的坑。
5. **决策层面的改动追加到 [decisions](decisions.md)**——写清日期、决策、理由、影响的文件/目录；旧决策不删，在新行里说明取代关系。
6. **动 `hc` 前读 [environment-detection](environment-detection.md)；创建或修改资产前读 [asset-specs](asset-specs.md)**——这两条是硬触发规则，见 [AGENTS.md](../AGENTS.md) §3。

---

## 仓库入口

| 路径 | 作用 |
|---|---|
| [AGENTS.md](../AGENTS.md) | 人类 + agent 双读者的规约入口；本 wiki 的导航指针。 |
| `skills/` | skill 唯一真源；`.agents/` `.claude/` `.qoder/` `.trae/` 下同名目录是指向它的 Windows junction。 |
| `templates/` | template 真源；每个模板一个 `.md`，与 HC 原生同格式。 |
| `app/` | herdr-app 侧资产真源；镜像 `~/.config/herdr-app/` 布局。 |
| `scripts/` | 仓库级工具：`detect-env.mjs`（环境探针）、`export-assets.mjs`（资产导出）、`validate-all.mjs`（资产校验，约定待落盘）。 |
| `skills-lock.json` | skill 清单与哈希（`version: 2`）。 |
