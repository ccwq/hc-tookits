# hc-tookits wiki

> **这是什么**：`hc-tookits` 仓库的跨会话记忆。把 herdr-core（`hc`）与 herdr-app 的用法经验、资产编写规约、决策理由固化在这里，供人和后续 agent 复用。
> **事实基准**：2026-12-16 实测，Windows 11 Pro 10.0.26300，`hc 0.1.23`。
> **入口**：[AGENTS.md](../AGENTS.md) 是规约入口，本页是全部细节的索引。

## 体例

本 wiki 是**历史记录**，不是活文档：

- **每条关键断言带日期与适用版本**，写成「2026-12-16 / `hc 0.1.23` 实测」这样的形式。没有日期的断言半年后无法判断真假。
- **涉及代码的结论注明来源 commit**，写成 `repo@<commit>`，便于回溯到对应代码状态。
- **改动时新增断言，把旧的标为过时，而不是直接删改**。被取代的说法保留原样并标注取代关系，供追溯。
- **引用来源不复制原文**。`hc --skill`（335 行）与 `herdr-app --skill`（228 行）随版本更新，本 wiki 只引用它们、只记录本地差异与踩过的坑。外部资料与 Agent 报告同理：只作引用，不拷贝、不改写。
- **自产探测底稿放 `_sources/`**，页面断言尽量能追溯到那里。

---

## 何时读 wiki

| 场景 | 要求 |
|---|---|
| 做项目决策前（定方向、改规约、跨页联动） | 必读本页与相关主题页；涉及现状时，按所引版本或来源复核，不把历史记录当成当前状态 |
| 给子 Agent 写简报前 | 必读本页与相关主题页；简报附 wiki 或证据链接，写明目标、范围、排除项与验收标准，不粘贴整页 |
| 例行小任务 | 按需查相关页，不要求逐页通读 |
| 动 `hc` 前 | 必读 [环境检测](environment-detection.md)（硬触发） |
| 创建或修改资产前 | 必读 [资产规约](asset-specs.md)（硬触发） |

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
| [orchestration-sop](orchestration-sop.md) | 派发前检查清单、[`hc-helper --readme` 会话规约](../skills/hc-helper/references/readme.md)、模板与 Worker 模型核对、派发等待、成果落盘 `handoff.md`、验收与清理。 |

### 四、资产编写规约

| 页面 | 摘要 |
|---|---|
| [asset-specs](asset-specs.md) | skill / template / app 的真源、分发、字段与静态校验规则；含 [Skill 评测产物规则](asset-specs.md#11-目录结构)、[Pi 默认模板](asset-specs.md#37-pi-默认模板)及[模板整目录链接与备份](asset-specs.md#38-整目录链接)。 |

### 五、决策与索引

| 页面 | 摘要 |
|---|---|
| [decisions](decisions.md) | 决策记录（历史体表格）：逐条记录已确认的决策、理由与影响面，只追加不改写。 |
| [index](index.md) | 本页：全部页面索引与写回约定。 |

### 六、来源

| 页面 | 摘要 |
|---|---|
| [_sources/hc-cli-facts-2026-12-16](_sources/hc-cli-facts-2026-12-16.md) | 事实底稿：`hc` CLI 与 herdr-app 的原始探测记录（身份与环境变量、CLI 表面、退出码、模板机制、schema 表面、events 语义、家目录结构、仓库现状）。 |
| [_sources/drift-merge-2026-12-16](_sources/drift-merge-2026-12-16.md) | 漂移合并与 junction 重建记录：两份 skill 实体的判定依据、重建动作与暴露出的四个坑。 |

---

## 写回约定

### 收什么

只写三类：

1. **已确认的可复用决策**——已被用户或主 Agent 确认、换个任务还用得上的判断。
2. **用户纠正**——用户当场指出并确认过的错误理解。
3. **可验证经验**——有证据支撑的坑、本地差异与判定方法。

**没有新结论就不写**：查过、试过、确认无新信息时，不为凑数改页面。**未验证的线索**留在任务交接里（`handoff.md` 等），验证后再回写。

### 写在哪

1. **更新受影响的既有页**——新经验落在哪一页就改哪一页，不新建孤页。找不到合适页面说明分类有问题，此时才新建页。
2. **同步更新本索引**——新增页面、页面改名或拆分，都要在这里体现；每页一行链接 + 一句话摘要。
3. **新页要入索引并与相关页互链**，不能只有单向入口。
4. **决策层面的改动追加到 [decisions](decisions.md)**——写清日期、决策、理由、影响的文件/目录；旧决策不删，在新行里说明取代关系。
5. **动 `hc` 前读 [environment-detection](environment-detection.md)；创建或修改资产前读 [asset-specs](asset-specs.md)**——这两条是硬触发规则，见 [AGENTS.md 的「开工前」](../AGENTS.md#开工前)。

### 怎么写

1. **每条关键断言带日期与适用版本**；涉代码的结论注明 `repo@<commit>`。
2. **结论被取代时新增一条记录，把旧说标为过时并保留原文**，供追溯。
3. **外部文档、手册与 Agent 报告只引用，不拷贝、不改写**；自产探测底稿仍放 `_sources/`。

---

## 参谋模式与巡检

### `/chief-of-staff`

- **只由用户显式调用**。它是项目参谋模式，不是任务、普通委派或 wiki 写回的必经入口；不调用也照常按[写回约定](#写回约定)回写。
- **主 Agent 保留与用户的沟通和决策访谈**，不把提问转交子 Agent。
- **子 Agent 以 fresh context 承做边界明确的任务**，主 Agent 给清目标、范围、排除项、验收标准，并负责验收。
- **可复用结论回写共享的项目 wiki**，供后续会话复用。

### 何时巡检

出现下列情况时巡检：页面之间结论**相互矛盾**、相关**版本发生变化**（`hc` 升级、宿主迭代）、一次改动**联动多页**。

- 参谋模式启用时，由主 Agent **委派独立只读复核**，查断链、孤页、矛盾断言与过时断言。
- `node scripts/validate-all.mjs` **只做静态检查**（链接可解析、索引无孤儿页、格式合规），语义巡检要人读或子 Agent 读，**两者不可互相替代**。
- **不设固定巡检频率，也不建定时任务**，按上述触发条件走。

---

## 仓库入口

| 路径 | 作用 |
|---|---|
| [README.md](../README.md) | 2026-12-16 确立的读者入口：项目资产、Herdr 常用目录和只读快速开始。 |
| [AGENTS.md](../AGENTS.md) | 人类 + agent 双读者的规约入口；本 wiki 的导航指针。 |
| `skills/` | skill 唯一真源；仓库内安装由 `npx skills` 统一管理（`.agents/skills/<name>` 副本 + `.claude/skills/<name>` 符号链接，均不入 Git），见[分发规约](asset-specs.md#21-唯一真源)。 |
| `templates/` | template 真源；每个模板一个 `.md`，与 HC 原生同格式。 |
| `app/` | herdr-app 侧资产真源；镜像 `~/.config/herdr-app/` 布局。 |
| `scripts/` | 仓库工具：`setup.mjs`（[配置初始化](asset-specs.md#39-一键初始化npm-run-setup)：预检 + 模板目录关联 + Skill 安装）、`detect-env.mjs`（环境探针，`--json` 输出机器可读结果）、`export-assets.mjs`（资产导出）、`sync-templete.mjs`（[整目录链接](asset-specs.md#38-整目录链接)）、`validate-all.mjs`（[只读校验](asset-specs.md#5-资产校验仓库级-scriptsvalidate-allmjs)）。 |
| `skills-lock.json` | skill 清单与哈希（`version: 2`）。 |
