# AGENTS.md — hc-tookits

> **本仓库**：让 herdr core（`hc`）与 herdr app 用得更顺的资产仓库。主体是 **skill 定义** 与 **template 定义**，后续纳入 herdr-app 侧资产。
> **读者**：人类维护者 + 进入本仓库干活的 agent。人类部分在前，agent 规约在后。
> **事实基准**：2026-12-16 实测，Windows 11 Pro 10.0.26300，`hc 0.1.23`。
> **全部细节**：见 [wiki/index.md](wiki/index.md)。本文件是入口与规约，不重复细节。

---

## 1. 这是什么 / 不是什么

**是**
- 可版本化的 **skill 定义**（`skills/<name>/SKILL.md` + references/scripts/tests/fixtures/evals）
- 可版本化的 **herdr template 定义**（`templates/*.md`，与 HC 原生同格式）
- 可版本化的 **herdr-app 侧资产**（`app/`，镜像 `~/.config/herdr-app/` 布局）
- **跨会话记忆**（`wiki/`，历史记录体，每条断言带日期与 hc 版本）

**不是**
- 不是 `herdr-core` 源码仓，也不是 `herdr-app` 源码仓
- 不是 agent CLI 的安装包（不装 `claude`/`codex`/`qoder`）
- 不是 `hc` 的封装层（不重写 `hc` 命令，只提供资产与经验固化）

---

## 2. 目录职责

```
hc-tookits/
├─ AGENTS.md              本文件：双读者规约入口
├─ skills/                skill 唯一真源；每个 skill 一个目录
├─ templates/             template 真源；每个模板一个 .md，与 HC 原生同格式
├─ app/                   herdr-app 资产，镜像家目录布局（mods/ frame/ layouts/ …）
├─ wiki/                  跨会话记忆：index.md + 5 页 + _sources/ 事实底稿
├─ scripts/               仓库级工具：detect-env.mjs（环境探针）、validate-all.mjs（资产校验）
├─ .agents/ .claude/ .qoder/ .trae/   分发 junction → skills/（不入 git）
├─ skills-lock.json       skill 清单与哈希（version: 2）
└─ .gitignore
```

**硬性约束**
- `skills/` 是 skill 的**唯一真源**。`.agents/` `.claude/` `.qoder/` `.trae/` 下同名目录必须是**指向 `skills/<name>` 的 Windows junction**，不是副本。
- 四个分发目录**不入 git**（git 会跟随 junction 展开，导致内容重复入库）。已在 `.gitignore` 中排除；改由 `scripts/validate-all.mjs` 校验其存在性与指向。
- `templates/` 与 `app/` 是**真源**，导出到 HC/app 家目录时**复制**，不建立链接。

---

## 3. 强制触发规则（agent 必读）

> 本节是本文件最硬的约束。四条规则，违反任一条都算未按仓库规约干活。

### R1｜动 hc 前必读 [wiki/environment-detection.md](wiki/environment-detection.md)

任何 `hc run` / `hc send` / `hc wait` / `hc attach` / `hc exec` / `hc file` 操作之前，先走完该页的检测项。

**核心分流**：`HC_TERMINAL_ID` 缺失 / 空串 / 纯空白 ⇒ **禁用 herdr 诸特性**，改用普通 subagent 或主代理自办；非空 ⇒ 可用 herdr。
一句话判定：`Boolean(env.HC_TERMINAL_ID?.trim())`。

**可执行探针**：`node scripts/detect-env.mjs`（`--json` 输出机器可读结果，`verdict` ∈ `ready | degraded | unavailable`）。
探针不可用时的回退写法见该页 §3。

### R2｜创建或修改资产前必读 [wiki/asset-specs.md](wiki/asset-specs.md)

新增/改动 skill、template、app 资产前，先读该页的字段与结构规约。要点速记：
- skill：`skills/<name>/`，kebab-case 命名，`SKILL.md` frontmatter 必填 `name` + `description`，`name` 与目录名一致；测试每个用例前附中文 GWT 注释。
- template：**逐行 `key: value` 头，不是 YAML**；允许字段仅 `description` `command` `ready` `submit` `stop` `paste_gap_ms`；**无独立 model 字段**（模型写在 `command` 里）；**注册名取文件名 stem**；正文 body 即启动时发出的首条消息。
- app：镜像 `~/.config/herdr-app/` 家目录布局，全 JSON 无 TOML。

### R3｜任务结束必须回写 wiki

若本次产生了**新的经验**（新的坑、新的判定、新的本地差异、新的决策）：
1. 更新**受影响的既有页**，而不是新建孤页；
2. 同步更新 [wiki/index.md](wiki/index.md)（新增页要入索引，否则 validate-all 报孤儿页）；
3. 在 [wiki/decisions.md](wiki/decisions.md) 追加决策行（日期 | 决策 | 理由 | 影响范围）；
4. 引用来源**只链接、不复制**原文。

### R4｜引用优先，不抄手册

`hc --skill`（335 行）与 `herdr-app --skill`（228 行）是随版本更新的权威源。
wiki **只记录本地差异与踩过的坑**，不抄手册全文。需要原文时现取：

```sh
hc --skill              # 335 行，herdr-core CLI 官方手册
herdr-app --skill       # 228 行，herdr-app 官方手册
```

---

## 4. 校验

```sh
node scripts/validate-all.mjs          # 全量校验（退出码：0 通过 / 1 有 FAIL）
node scripts/validate-all.mjs --json   # 机器可读
node scripts/detect-env.mjs            # 环境探针（只读）
```

`validate-all.mjs` 覆盖：skill frontmatter → 分发 junction 存在性与指向正确 → template 字段 schema → app JSON 可解析 → wiki 链接完整性与 index 无孤儿 → `skills-lock.json` 一致性 → `AGENTS.md` 存在且引用 wiki。

**改动资产后必须跑通**再提交。**校验脚本只读**，不得改文件、建 junction、改配置。

---

## 5. git

- **一次一主题**：每完成一块实质变更（新增/修改 skill、模板、app 资产、wiki 页）提一次，不把无关改动混进来。
- **提交信息走 `gu`（git-up）** 生成，不要手写。
- 分发 junction 不入库（见 §2）；`skills-lock.json` 的 `computedHash` 随 skill 改动更新。

---

## 6. Wiki 体例

- **历史记录，不是当前状态**。每条关键断言带日期与 hc 版本（如「hc 0.1.23：模板真实目录为 `%APPDATA%\herdr-core\templates\`，与手册声明的 `~/.config/herdr-core/templates/` 不一致」）。
- **变更时新增断言并把旧断言标为过时**，不直接删改历史条目。
- 不写「目前」「现在」这类相对时间表述。
- 页面清单（2026-12-16 建库时）：
  | 页面 | 内容 |
  |---|---|
  | [index.md](wiki/index.md) | 全页索引 + 写回约定 |
  | [environment-detection.md](wiki/environment-detection.md) | 环境检测与前置判断（**R1 强制**） |
  | [cli-reference.md](wiki/cli-reference.md) | 命令速查与输出契约 |
  | [orchestration-sop.md](wiki/orchestration-sop.md) | 派发/等待 SOP + 故障排查 |
  | [asset-specs.md](wiki/asset-specs.md) | skill/template/app 编写规约（**R2 强制**） |
  | [decisions.md](wiki/decisions.md) | 决策记录（**R3 强制**） |
  | [_sources/hc-cli-facts-2026-12-16.md](wiki/_sources/hc-cli-facts-2026-12-16.md) | 事实底稿（原始探测记录，供各页引用） |

---

## 7. 已知的仓库现状问题（2026-12-16）

| # | 问题 | 状态 |
|---|---|---|
| 1 | `skills/hc-template-creator` 与 `.agents/skills/hc-template-creator` 曾是**两份独立真实目录**，漂移 3 个文件 | **已解决**：`skills/` 为准合并，旧副本移至 `%TEMP%` 备份。详见 [wiki/_sources/drift-merge-2026-12-16.md](wiki/_sources/drift-merge-2026-12-16.md) |
| 2 | `.claude/` `.qoder/` `.trae/` junction 曾指向 `.agents/`，方向与「`skills/` 为唯一真源」相反 | **已解决**：四个 junction 已全部重建，统一指向 `skills/<name>` |
| 3 | `skills/hc-template-creator-workspace/iteration-1/benchmark.md` 的 `Model` 字段仍是占位符 `<model-name>` | 未修 |
| 4 | `hc` 手册称模板目录为 `~/.config/herdr-core/templates/`，Windows 实测为 `%APPDATA%\herdr-core\templates\` | 已记入 wiki（本地差异） |
| 5 | `skills-lock.json` 的 `computedHash` 会因「改了源但没重装」而失配 | 已更新为当前树哈希；改动 skill 后须同步更新 |

---

## 8. 新增一个 skill 的完整步骤

1. 在 `skills/<name>/` 建目录，写 `SKILL.md`（frontmatter 含 `name` + `description`）+ `references/` `scripts/` `tests/`。
2. 跑该 skill 自带的测试；测试用例前附中文 GWT 注释。
3. 建四个分发 junction（Windows）：
   ```powershell
   foreach ($d in '.agents','.claude','.qoder','.trae') {
     New-Item -ItemType Junction -Path "$d\skills\<name>" -Target (Resolve-Path "skills\<name>")
   }
   ```
   - 目标目录须**先存在**，`mklink /J` 不建目录层级。
   - 建之前确认目标路径下**没有同名真实目录**——junction 建在真实目录上会失败或造成双份内容。
   - ⚠️ **删 junction 必须用 `cmd /c rmdir <junction>`**：对 junction 用 `rm` / `Remove-Item -Recurse` 会**穿透删掉真源内容**。
4. 更新 `skills-lock.json`（`version: 2`，每项 `computedHash` / `source` / `sourceType`）。
5. 跑 `node scripts/validate-all.mjs`，全 PASS 才提交。
6. 若产生了新经验，按 **R3** 回写 wiki。
7. `gu` 生成提交信息并提交。

---

## 9. 相关外部物（不在本仓库，但相关）

| 路径 | 用途 |
|---|---|
| `~/.claude/herdr-README.md` | 全局 herdr 使用规约（worker 定义、调度优先级、派发与验收门禁）。**仅在 HC 会话内**按需加载 |
| `hc --skill` | herdr-core CLI 官方手册（335 行） |
| `herdr-app --skill` | herdr-app 官方手册（228 行） |
| `%APPDATA%\herdr-core\templates\` | HC 实际模板目录（Windows） |
| `~/.config/herdr-app/` | herdr-app 家目录（全 JSON） |
