# 决策记录

> 记录日期区间：2026-12-16（全部条目同日确认）
> 相关页：[索引](index.md) ｜ [命令速查](cli-reference.md) ｜ [资产编写规约](asset-specs.md) ｜ [环境检测](environment-detection.md) ｜ [派发 SOP](orchestration-sop.md)
> 事实来源：[事实底稿 hc-cli-facts-2026-12-16](_sources/hc-cli-facts-2026-12-16.md)

本页是**历史记录体**：每行是一条已确认决策，写明日期、决策、理由和影响面。
后续 agent 增量更新时**追加新行**，不要改写已有行——旧决策即使被推翻，也保留并在其后追加新行说明取代关系。

---

## 决策表

| 日期 | 决策 | 理由 | 影响的文件 / 目录 |
|---|---|---|---|
| 2026-12-16 | 项目定位：**以 skill 定义 + template 定义为主的资产仓库** | 仓库的价值在「可复用的定义」，不是代码库；把 hc 的用法固化成资产，而不是把仓库变成 hc 的替代品 | 仓库整体；`skills/` `templates/` |
| 2026-12-16 | wiki 落在**仓库内 `wiki/`** | 文档随代码同仓、同版本、同 review；不另开文档站点 | `wiki/` |
| 2026-12-16 | **`AGENTS.md` 为人类 + agent 双读者**的规约入口 | 人和 agent 都读同一份规约，避免两套说法漂移；细节下沉到 wiki，AGENTS.md 只做入口与导航 | `AGENTS.md` |
| 2026-12-16 | 固化**四个经验簇**：环境检测、命令速查、派发 SOP + 故障排查、资产编写规约 | 这是踩坑最集中、复用率最高的四块；按簇分页而不是按主题零散切分 | `wiki/` 四页 |
| 2026-12-16 | **skill 唯一真源 + 四个分发链接**（`.agents/` `.claude/` `.qoder/` `.trae/` 下同名目录指向 `skills/<name>/`） | 四个宿主都要能发现同一份 skill；junction 让改动一处处处生效，避免副本漂移（2026-12-16 实测已漂移 3 个文件） | `skills/`；`.agents/skills/` `.claude/skills/` `.qoder/skills/` `.trae/skills/`；`.gitignore` |
| 2026-12-16 | **template 项目内定义 + 导出到 HC** | 模板是资产，应随 git 管理与 review；但 HC 只认自己目录下的模板文件，故需要导出这一步 | `templates/`；导出目标 `%APPDATA%\herdr-core\templates/` |
| 2026-12-16 | **wiki 按簇分页约 6 页，文件名用英文** | 约 6 页对应四簇 + 索引 + 决策记录；英文文件名便于链接与跨平台，页面正文仍用中文 | `wiki/` |
| 2026-12-16 | **`AGENTS.md` 中等厚度（约 150–250 行）+ 指向 wiki** | AGENTS.md 全量塞细节会随版本腐化；只留规约入口与导航指针，细节在 wiki 里增量维护 | `AGENTS.md`；`wiki/` |
| 2026-12-16 | **app 侧资产纳入，与 template 对称** | app 的 mods / layouts / data 与 template 同属「资产」，管理方式应一致：仓库内定义 + 导出 | `app/`；`~/.config/herdr-app/` |
| 2026-12-16 | **手册处理：引用为主，只记本地差异与坑**（不抄全文） | `hc --skill`（335 行）与 `herdr-app --skill`（228 行）随版本更新；抄全文必然过时。引用原文 + 只记本机差异才可持续 | `wiki/` 各页；不复制手册原文 |
| 2026-12-16 | **git：一次一主题提交，提交信息走 gu** | 一次一主题让每次 diff 可审；`gu`（git-up skill）提供统一的提交信息生成与操作规程 | 全部版本化文件；提交历史 |
| 2026-12-16 | **wiki 写成历史记录**：关键断言带日期 + hc 版本 | hc 与宿主迭代快；无日期的断言半年后无法判断真假。「2026-12-16 / `hc 0.1.23` 实测」是可验证的最小标注 | `wiki/` 各页 |
| 2026-12-16 | **目录扁平四区**：`skills/` `templates/` `app/` `wiki/` | 四个区一眼可辨，不嵌套业务分类；深度浅便于脚本与 junction 处理 | 仓库根目录 |
| 2026-12-16 | **template 源直接维护 `.md`**（与 HC 原生同格式） | 中间格式会引入转换层与漂移源；HC 原生就是逐行 `key: value` 的 Markdown，直接维护即可 | `templates/*.md` |
| 2026-12-16 | **仓库级 `validate-all` 校验脚本** | 规约靠人记必然破；把可机械检查的项（frontmatter、junction、字段 schema、JSON 可解析、wiki 链接）固化成一条命令 | `scripts/validate-all.mjs` |
| 2026-12-16 | **app 资产镜像布局 + 整目录同步导出** | 仓库 `app/` 镜像家目录相对路径，真源一眼可对；整目录同步避免逐文件手工映射，导出带 `--dry-run` 与逐文件覆盖确认 | `app/`；`~/.config/herdr-app/` |
| 2026-12-16 | **环境检测写成文档 + 可执行探针脚本** | 文档给人读、脚本给 agent 跑；两者内容必须同源，否则照着旧文档操作会误判 HC 特性可用性 | `wiki/environment-detection.md`；环境探针脚本 |
| 2026-12-16 | **`validate-all` 统一管分发链接**（检查存在性与指向正确） | 四个分发目录已因 `.gitignore` 不入库，git 无法兜底；junction 存在但指向错，只有脚本能查 | `scripts/validate-all.mjs`；`.gitignore` |
| 2026-12-16 | **强制触发规则**：动 hc 前读环境检测页；创建 / 修改资产前读规约页；**任务结束必须回写 wiki** | 把「读文档 / 回写文档」变成流程里的硬步骤，而不是靠自觉；不强制就等于没有 wiki | 全部 agent 的作业流程；`wiki/` |
| 2026-12-16 | 用户追加要求：**使用 git 管理与提交，走 gu** | 用户明确要求把仓库纳入 git 管理，且提交操作统一走 `gu` | 仓库 git 历史；`skills-lock.json` `.gitignore` 等版本化文件 |
| 2026-12-16 | **漂移副本合并以 `skills/` 为准**（`.agents/` 侧为严格旧版，整体移出仓库备份） | 四条独立证据：mtime、Claude Code file-history 快照逐字节相同、transcript 记录 10:10 三次 Edit 未同步、**测试交叉验证两版互斥**（旧断言跑新脚本 3 条全败，反向 4 条全败）⇒ 不可合并，只能二选一；`skills/` 是超集（6 用例 vs 5，多 `coreSh` 诊断） | `skills/hc-template-creator/`；`.agents/` `.claude/` `.qoder/` `.trae/` 四个 junction 全部重建指向 `skills/`；`skills-lock.json` 的 `computedHash` 更新为 `7210a03a…` |
| 2026-12-16 | **四个分发目录整体入 `.gitignore`**，改由 `validate-all` 校验其存在性与指向 | 实测 `git status -uall` 会**跟随 Windows junction 展开**（`.claude/skills/…` 展开成 21 个独立文件），同一内容会重复入库三次 | `.gitignore`；`scripts/validate-all.mjs` |
| 2026-12-16 | **新增 `.gitattributes` 固定 `eol=lf`** | 实测 Windows 检出时 git 报「LF will be replaced by CRLF」；换行漂移会让 `skills-lock.json` 的 `computedHash`（按内容字节计算）失配，Windows/Linux 混合协作时尤甚 | `.gitattributes` |
| 2026-12-16 | **`skills/` 下以「有 SKILL.md」判定 skill**，`*-workspace` 后缀目录（评测工作区）不算 skill、不需分发 junction | 工作区没有 SKILL.md、也不该有四个 junction；旧判定把 `skills/` 下每个子目录都当 skill，产生 5 条误报 FAIL。校验器的 `checkSkills()` 与 `checkJunctions()` 必须共用同一份名单判定，否则两处会漂移 | `scripts/validate-all.mjs` |
| 2026-12-16 | **`.project-self-memory/` 整体不入库** | 该目录是 project-self-memory skill 的运行时配置与账本（`evidence.jsonl` 空、`memory.md` 仅哨兵），属工具状态而非仓库资产；本仓库的记忆层已由 `wiki/` 承担 | `.gitignore` |

---

## 追加记录规则

后续 agent 需要更新本页时：

1. **在表末追加新行**，日期写实际确认日期，理由写清「为什么现在改」。
2. 若某条决策被取代，**不删旧行**；在新行理由里写明「取代 2026-12-16 第 N 条」，并把旧行保留供追溯。
3. 「影响的文件 / 目录」列写具体路径，不写「全仓」这类模糊词。
4. 决策行与正文页分离：具体怎么做的技术细节写进 [命令速查](cli-reference.md) 或 [资产编写规约](asset-specs.md)，本页只留「决定」与「为什么」。

---

## 相关页面

- [索引](index.md)：本 wiki 全部页面与写回约定
- [命令速查](cli-reference.md)：CLI 与 API 契约
- [资产编写规约](asset-specs.md)：skill / template / app 资产的写法与校验
- [环境检测](environment-detection.md)：HC 特性可用性的判定
- [派发 SOP](orchestration-sop.md)：多 worker 派发与故障排查
