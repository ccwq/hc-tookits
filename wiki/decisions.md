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
| 2026-12-16 | **`AGENTS.md` 保持薄入口**，细则下沉 wiki 索引（取代本日「`AGENTS.md` 中等厚度（约 150–250 行）」一条） | 入口文件塞满细节会随版本腐化，且与 wiki 重复漂移；只留导航、硬触发规则与收工清单即可 | `AGENTS.md`；`wiki/index.md` |
| 2026-12-16 | **做项目决策前、给子 Agent 写简报前必读 wiki 索引与相关主题页**；例行小任务按需查 | wiki 保存跨会话经验与依据，可避免重复踩坑；涉及现状仍须复核，例行小任务无需通读 | `AGENTS.md`「开工前」；`wiki/index.md` |
| 2026-12-16 | **子 Agent 简报只给 wiki / 证据指针，并写明目标、范围、排除项、验收标准**，不粘贴整页 | 粘贴整页既冗长，又让子 Agent 拿到可能已过期的全文；指针 + 验收标准才使结论可核 | `AGENTS.md`「开工前」；`wiki/index.md` |
| 2026-12-16 | **写回门槛：只收已确认可复用决策、用户纠正、可验证经验**；没有新结论不写，未验证线索留任务交接 | 无门槛的写回会把猜测与噪声固化成「事实」，还会制造无谓 diff | `wiki/index.md` 写回约定 |
| 2026-12-16 | **关键断言注明日期与适用版本，涉代码注明 `repo@<commit>`**；结论被取代时新增记录、标注旧说并保留原文 | 无版本标注的断言随版本变化无法判真假；直接改写旧文会断掉追溯链 | `wiki/` 各页 |
| 2026-12-16 | **外部资料与 Agent 报告只引用，不拷贝不改写**；自产探测底稿仍入 `_sources/` | 拷贝件随上游更新而过时并制造漂移源；自产底稿是本仓证据，可长期留存 | `wiki/` 各页；`wiki/_sources/` |
| 2026-12-16 | **遇相互矛盾、相关版本变化或多页联动时巡检**；参谋模式启用时由主 Agent 委派独立只读复核，查断链、孤页、矛盾与过时断言 | 静态校验查不出语义矛盾与过时断言；独立只读复核可避免执行者自审的偏差 | `wiki/index.md` 参谋模式与巡检 |
| 2026-12-16 | **`validate-all` 只做静态检查**，语义巡检另行区分；不设固定巡检频率，也不建定时任务 | 脚本能查格式与链接，不能判定结论是否矛盾；固定频率只会制造无谓负担 | `scripts/validate-all.mjs`（本轮不改）；`wiki/index.md` |
| 2026-12-16 | **`/chief-of-staff` 只由用户显式调用**，是项目参谋模式，不是任务、普通委派或 wiki 写回的必经入口；主 Agent 负责用户沟通、决策访谈与成果验收，子 Agent 以 fresh context 承做边界明确的任务，可复用结论回写共享 wiki | 参谋能力按需开启而非默认全流程；用户沟通与决策访谈留在主 Agent，才不丢上下文 | `AGENTS.md`「参谋模式」；`wiki/index.md` 参谋模式与巡检 |
| 2026-12-16 | **Pi 的项目默认模板用 `pi --perm yolo` 启动**，定位为通用执行 Agent | 用户选择在授权范围内连续执行，不为每次工具调用停下；这是项目模板的选择，不是 Pi 内置默认设置 | `templates/pi.md`；[资产规约 §3.7](asset-specs.md#37-pi-默认模板) |
| 2026-12-16 | **`hc-template-creator` 的行为评测产物放在仓库根目录的 `.skill-iteration/`，默认不入 Git**；移除旧评测目录，不迁移 | 用例是可复用资产，单轮输出不随 Skill 分发。旧记录仍可从 `hc-tookits@fe48385` 追溯；旧 `*-workspace` 条目保留为校验历史 | `.gitignore`；`skills/hc-template-creator/SKILL.md`；`skills/hc-template-creator-workspace/`；[资产规约 §1.1](asset-specs.md#11-目录结构) |
| 2026-12-16 | **`/hc-tpl` 是派发前的只读提醒，不是派发门禁** | 以 Herdr 识别结果区分仓库资产和运行时可选模板；用简短的选型提示减少歧义，实际派发仍按原 SOP | `skills/hc-tpl/SKILL.md`（已于 2026-12-24 移除）；[派发 SOP §1](orchestration-sop.md#1-派发前检查清单) |
| 2026-12-16 | **新增 `sync-templete` 整目录链接入口**，仓库仍是真源；默认只预览，切换前备份到仓库 `.backup/tpl-<日期时间>/`，保留 `templates/README.md` | 用目录链接让模板改动直接生效；旧系统内容仅留在被 Git 忽略的备份，不自动导入或清理。复制导出仍独立保留 | `package.json`；`scripts/sync-templete.mjs`；`.gitignore`；[资产规约 §3.8](asset-specs.md#38-整目录链接) |
| 2026-12-16 | **根 README 面向已有 Herdr、想复用本仓资产的读者**，简述 Core、列 Windows/Linux 常用目录，快速开始只列只读命令 | README 负责介绍和试用导航；写入、维护规则与排障仍由对应文档承载，避免两处维护同一流程 | `README.md`；`AGENTS.md`；`templates/README.md`；`wiki/index.md` |
| 2026-12-16 | **停用 Trae 分发**，仅保留 `.agents/`、`.claude/`、`.qoder/` 三路 junction | 本仓不使用 Trae；不再为闲置入口建链或报缺失。取代本日「skill 唯一真源 + 四个分发链接」及「四个分发目录整体入 `.gitignore`」的四路范围，真源与其余分发规则不变 | `.trae/`；`.gitignore`；`scripts/validate-all.mjs`；`AGENTS.md`；`README.md`；[分发规约](asset-specs.md#21-唯一真源) |
| 2026-12-23 | **`hc-helper` 统一 Herdr 操作与模板选型；`/hc-tpl` 保留为手动只读入口** | 保留 `hc --skill` 为当前安装版本的命令依据，不复制手册；派发前核对目标 Core，模板规则只维护一份。取代 2026-12-16 由 `hc-tpl` 独立维护选型规则的做法，兼容入口仍只提醒、不派发 | [hc-helper](../skills/hc-helper/SKILL.md)；`skills/hc-tpl/SKILL.md`（已于 2026-12-24 移除）；[派发 SOP §1](orchestration-sop.md#1-派发前检查清单)；`README.md` |
| 2026-12-24 | **项目内只保留 `hc-helper` 一个 Skill**，移除 `hc-tpl` 与 `hc-template-creator` 真源目录及三路 junction，创建/验证能力全部并入 `hc-helper`。新增 Skill 路由参数 `-pe` / `-qt` / `-vt` / `-ct` / `-r`，参数语义单一来源为根 README「参数速查」；`argument-hint` 只写槽位骨架并由 `scripts/validate-skill.mjs` 按显式清单校验 | 减少重复入口和规则漂移；保留 `hc --skill` 为版本手册依据；只读、门禁写入与派发边界明确，`unknown` 不等同于 `none`；hint 不再重复参数说明 | `skills/hc-helper/`；`skills/hc-tpl/`（删）；`skills/hc-template-creator/`（删）；`.agents/` `.claude/` `.qoder/` 分发；`skills-lock.json`；`scripts/validate-skill.mjs`；`README.md`；[派发 SOP §1](orchestration-sop.md#1-派发前检查清单) |
| 2026-12-24 | **`hc-helper` 增加裸 `<prompt>` 自然语言入口**：无主路由选项时由模型按上下文推断到现有五个子路由或普通 Herdr 操作；显式主路由选项优先，推断有歧义或可能进入写入/派发但无法确认时先提问，不弱化任何既有门禁与授权。**Skill frontmatter 增加必填版本号**（语义化版本），由 `validate-all.mjs` 校验 | 让 `hc-helper <prompt>` 能按意图自动路由，同时不扩大模型自行写入/派发的权限；版本字段便于识别 Skill 行为演进 | `README.md`「参数速查」；`skills/hc-helper/SKILL.md`；`references/template-selection.md`；`tests/contract.test.mjs`；`scripts/validate-all.mjs`；`wiki/asset-specs.md`；`skills-lock.json` |
| 2026-12-24 | **版本字段修正为 `metadata.version`**：agentskills 规范顶层仅 `name`/`description`/`license`/`compatibility`/`metadata`/`allowed-tools`，顶层 `version` 属非规范字段（claude.ai/API 打包硬报错、Claude Code 静默忽略、`skills-ref` 报 unexpected fields）；规范示例即 `metadata.version: "1.0"`。取代上条「frontmatter 增加必填 version」的顶层写法 | qo-infoer 联网实查官方规范与校验器源码证实用户判断；`metadata` 是规范定义的 string→string 自定义映射，版本归入其下才可移植 | `skills/hc-helper/SKILL.md`；`scripts/validate-all.mjs`；`tests/contract.test.mjs`；`wiki/asset-specs.md`；`skills-lock.json` |
| 2026-12-25 | **新增 `npm run setup` 配置初始化入口**：`scripts/setup.mjs` 三步（只读预检 → 关联全局 hc 模板目录 → `npx skills add` 安装 hc-helper），预检不阻断、步骤独立执行并汇总；默认整目录链接（复用 `sync-templete` 的 `.backup/tpl-<时间戳>/` 备份机制），`--copy` 走复制导出；Skill 默认 `-g` 全局、`--project` 改项目级；交互终端逐项确认，非 TTY 默认只预览、`--yes` 才写入 | 用户要求一条 setup 完成配置初始化，免手工分别执行导出与安装；复用既有脚本与备份/防写回真源保护；不把为空的 app 资产与 HC 会话要求纳入 | `scripts/setup.mjs`；`scripts/setup.test.mjs`；`package.json`；`README.md`；`templates/README.md` |
| 2026-12-25 | **仓库内 Skill 安装统一改用 `npx skills` 管理**：`npx skills add ./skills/<name> -p -y` 生成 `.agents/skills/<name>` 副本与 `.claude/skills/<name>` 符号链接（均不入 Git）；`validate-all.mjs` 的 `skills-install` 组改为校验副本内容一致 + `.claude` 链接指向副本，`.qoder` 不再纳入分发，旧 junction 已移除；`setup --project` 改用本地真源 `./skills/hc-helper`，默认仍为 `-g` 全局 | npx skills 是 Skill 生态统一工具；实测（2026-12-25，`skills` CLI）确认布局与 `skills-lock.json` 同源同哈希。取代 2026-12-16「skill 唯一真源 + 三路 junction」的分发实现 | `.gitignore`；`scripts/validate-all.mjs`；`scripts/setup.mjs`；`scripts/setup.test.mjs`；`skills-lock.json`；`README.md`；`AGENTS.md`；[资产规约 §2.1](asset-specs.md#21-唯一真源) |
| 2026-12-25 | **公开仓卫生**：补 MIT LICENSE（© 2026 ccwq）；文档示例去敏为占位符（`C:\Users\<user>`、`<remote-host>`、`<host>` 等，内核/会话 ID 截断）；模板 `command` 改用通用跨平台命令 `claude`（不写个人绝对路径与 `.exe` 后缀）；定位为「主要自用，公开仅作备份与分享」 | 仓库改为 Public 后无许可证无法被合法复用；个人路径、内网 IP/主机名与本地会话标识不应对公网暴露；裸 `claude` 命令跨平台可移植 | `LICENSE`；`templates/claude-ha-yolo.md`；`templates/README.md`；`wiki/*.md`；`AGENTS.md`；`README.md` |
| 2026-12-25 | **模板 `command` 强制可移植短命令**：判定首个可执行 token，禁止绝对/相对路径、`~/`、`$HOME` 及 `.exe`/`.cmd`/`.bat`/`.ps1`/`.com` 后缀；`create-template.mjs` 默认硬拒绝，仅 `--allow-nonportable-command` 显式覆盖并输出 warning；`validate-template` / `verify-hc` / `validate-all` 一律失败；`hc-helper` 升 1.3.0 并新增拦截评测；现有 `templates/v200-ui-minimax.md` 改短命令；wiki 中“Windows 派发须用原生 `claude.exe` 绝对路径”改为短命令口径 | 固定全局路径不具备可移植性，换机或换用户即失效；短命令由 Core 的 `sh` 按 PATH 解析；规则落到代码与仓库校验才能防回归 | `skills/hc-helper/scripts/config-schema.mjs`；`create-template.mjs`；`SKILL.md`；`references/*.md`；`evals/evals.json`；`tests/*.test.mjs`；`scripts/validate-all.mjs`；`scripts/detect-env.mjs`；`templates/v200-ui-minimax.md`；`templates/README.md`；`wiki/asset-specs.md`；`wiki/orchestration-sop.md`；`wiki/environment-detection.md`；`wiki/decisions.md` |
| 2026-12-25 | **短命令规则收尾**：全局 `hc-helper` 同步重装并约定改 skill 后项目级/全局两处都同步；更新用户级 `~/.claude/herdr-README.md` 为短命令口径；授权最小实跑验证短命令 `claude --permission-mode manual` 经 `hc run --bg` 启动、首条消息送达并返回唯一标记，随后清理临时终端与模板；将说明文档 `templates/README.md` 移至 `docs/templates.md`，避免整目录链接时被 HC 识别为坏模板 | 只改仓库不改全局副本与全局规约，旧规则仍会继续生效；短命令此前只有静态证据，实跑补齐运行时证据；README 污染根因是模板目录混入非模板 Markdown | `~/.agents/skills/hc-helper`；`~/.claude/herdr-README.md`；`docs/templates.md`；`AGENTS.md`；`README.md`；`wiki/asset-specs.md`；`wiki/decisions.md` |
| 2026-12-25 | **全局 Skills 同步检查纳入 `validate-all`**：新增 `skills-global` 组；当用户级 `~/.agents/skills/<name>` 副本存在时，校验其与 `skills/<name>` 内容一致、`~/.claude/skills/<name>` 指向该副本；未安装全局副本时跳过。保留文档约定：改 skill 后同时执行 `-p` 与 `-g` 同步 | 人工同步容易遗漏，导致全局 `/hc-helper` 仍套用旧规则；静态校验可机械发现副本漂移 | `scripts/validate-all.mjs`；`wiki/asset-specs.md`；`wiki/decisions.md` |
| 2026-12-25 | **会话规约并入 `hc-helper --readme`**：沿用宿主 `HC_TERMINAL_ID` 门禁与降级；只加载通用规约与相关分支，不发起操作；保留单一 Skill、两级分发和旧文件本地备份。`hc-helper` 升 1.4.0 并新增只读 Worker 模型发现；暂停或未知启用状态不派发，模型冲突先确认 | 取代原全局单文件加载方式；统一安装和版本管理，同时区分本地模型配置、Worker 启用和运行时可用 | [hc-helper](../skills/hc-helper/SKILL.md)；`AGENTS.md`；用户级 `CLAUDE.md`；`skills-lock.json` |
| 2026-12-25 | **本轮只记录现有模板的模型可移植性缺口**：`flash-cc-yolo`、`v200-ui-minimax` 的本地模型别名保持不变 | 短命令可解析与模型别名可用是两项检查；不在规约迁移中同时变更模板行为 | [模板说明](../docs/templates.md#当前模板) |

---

## 追加记录规则

后续 agent 需要更新本页时：

1. **在表末追加新行**，日期写实际确认日期，理由写清「为什么现在改」。
2. 若某条决策被取代，**不删旧行**；在新行理由里写明取代关系（引决策原文，如「取代本日『`AGENTS.md` 中等厚度』一条」），并把旧行保留供追溯。
3. 「影响的文件 / 目录」列写具体路径，不写「全仓」这类模糊词。
4. 决策行与正文页分离：具体怎么做的技术细节写进 [命令速查](cli-reference.md) 或 [资产编写规约](asset-specs.md)，本页只留「决定」与「为什么」。

---

## 相关页面

- [索引](index.md)：本 wiki 全部页面与写回约定
- [命令速查](cli-reference.md)：CLI 与 API 契约
- [资产编写规约](asset-specs.md)：skill / template / app 资产的写法与校验
- [环境检测](environment-detection.md)：HC 特性可用性的判定
- [派发 SOP](orchestration-sop.md)：多 worker 派发与故障排查
