# 漂移合并与 junction 重建记录（2026-12-16）

> **性质**：一次性操作记录。写入时间 2026-12-16，hc 0.1.23，Windows 11。
> **相关页**：[asset-specs](../asset-specs.md) ｜ [decisions](../decisions.md) ｜ [environment-detection](../environment-detection.md) ｜ [index](../index.md)
> **事实来源**：[hc-cli-facts-2026-12-16](hc-cli-facts-2026-12-16.md) §8、§9

---

## 1. 问题

2026-12-16 开工时，仓库存在**两份互不相干的 skill 实体目录**：

| 路径 | 性质 | 21 文件树哈希 |
|---|---|---|
| `skills/hc-template-creator` | 真实目录，`skills-lock.json` 的 `source` 指向它 | `7210a03a83e14a06d65324fc29dd44ee3bebd36a1502fcb40c013e36bd94a914` |
| `.agents/skills/hc-template-creator` | 真实目录，被 `.claude/` `.qoder/` `.trae/` 三个 junction 反向指向 | `e0c860f73408d8883deeb13e8cd4f414fa534de7e5728c4320028248016b5d30` |

两者**同根不同源**：`SKILL.md` 与 18 个文件字节相同，3 个文件漂移——

| 文件 | `skills/` 侧 | `.agents/` 侧 |
|---|---|---|
| `references/cli-arguments.md` | 2185 B，10:10:39 | 1937 B，09:56:42 |
| `scripts/detect-environment.mjs` | 4095 B，10:10:38 | 3348 B，09:50:53 |
| `tests/environment.test.mjs` | 3952 B，10:10:40 | 3128 B，09:52:22 |

另有 `skills-lock.json` 的 `computedHash` = `e0c860f7…`，**恰好等于「`skills/` 换回 `.agents/` 旧内容」的树哈希**——说明锁文件是 10:09:23 安装时刻写入的，此后 10:10 对 `skills/` 的三处编辑**未同步**到 `.agents/`。

---

## 2. 判定：`skills/` 为准

四条独立证据（2026-12-16 采集）：

1. **时间戳**：三个漂移文件的 `skills/` 侧 mtime 均晚 14–20 分钟。
2. **file-history 快照**：Claude Code 的 `~/.claude/file-history/` 保留了三个文件被改写**前**的快照，与 `.agents/` 侧当前内容**逐字节相同**——`.agents/` 是 `skills/` 的**改写前旧状态**，不是独立分支。
3. **transcript**：会话 `bed877f6-…jsonl` 记录了 10:10:38–40 对 `skills/` 的三次 Edit，`.agents/` 未被同步。
4. **测试交叉验证（决定性）**：
   - `skills/` 侧测试 6 用例全过；`.agents/` 侧 5 用例全过。
   - **`.agents/` 的断言跑 `skills/` 的脚本 ⇒ 3 条全败**；**`skills/` 的断言跑 `.agents/` 的脚本 ⇒ 4 条全败**。
   - ⇒ **两版不可互换**，不存在"合起来更好"的可能，只能二选一。

**选 `skills/` 的理由**：它是超集——新增 `coreSh` 诊断（把「启动用的 `bin\bash.exe`」与「Core 按 `sh` 查找的 `usr\bin\sh.exe`」拆成两个独立结论），并新增「只有 WSL 的 `bash.exe` 和第三方 `sh.exe` 时报告未找到」用例（6 vs 5）。

**反向证据（已记录，不推翻结论）**：`handoff.md` 第 11 行的字面措辞「找到 `C:\Program Files\Git\usr\bin\sh.exe`」更贴近 `.agents/` 侧的单一 `path` 输出。但 `handoff.md` mtime 为 10:07:36，**早于** 10:10 的编辑，描述的是编辑前行为。

---

## 3. 执行动作（2026-12-16）

1. 旧副本整树移出仓库到临时备份，**不直接删除**：
   ```
   .agents/skills/hc-template-creator
     → %TEMP%\hc-tookits-backup-agents-skill-20261216\   （21 文件）
   ```
2. 四个 junction **全部重建**，统一指向 `skills/` 真源：
   ```
   .agents/skills/hc-template-creator  → E:\project\hc-tookits\skills\hc-template-creator
   .claude/skills/hc-template-creator  → 同上
   .qoder/skills/hc-template-creator   → 同上
   .trae/skills/hc-template-creator    → 同上
   ```
   修复前：`.claude/` `.qoder/` `.trae/` 指向 `.agents/`（**方向反了**）；修复后四者同指 `skills/`。
3. `skills-lock.json` 的 `computedHash` 更新为 `7210a03a83e14a06d65324fc29dd44ee3bebd36a1502fcb40c013e36bd94a914`（=`skills/` 当前树哈希）。
4. 验证：`node --test tests/environment.test.mjs` ⇒ **6/6 通过**；`node scripts/fixture-test.mjs` ⇒ **16 通过 + 1 跳过**（真实 HC 用例按默认设置跳过）。

**注意**：旧副本的**独有内容为零**——它是 `skills/` 的严格旧版，合并未丢失任何内容。

---

## 4. 本次暴露的坑（写给未来的自己）

### 4.1 git 会跟随 junction 展开
`git status -uall` 把 `.claude/skills/hc-template-creator` 展开成 **21 个独立文件**——同一份内容会重复入库三次。
**对策**：四个分发目录整体进 `.gitignore`；由 `scripts/validate-all.mjs` 校验其存在性与指向，而非交给 git。

### 4.2 `skills-lock.json` 的 `computedHash` 会因「改了源但没重装」而失配
锁文件记录的是**安装时刻**的源目录树哈希。改了 `skills/` 但没重装，锁里的哈希就指向一个**已不存在的历史状态**。
**对策**：改动 skill 后同步更新 `computedHash`。

### 4.3 Windows junction 在 `lstat` 下 `isSymbolicLink()` 返回 true
Node 的 `fs.lstatSync(p).isSymbolicLink()` 对 Windows junction 返回 **true**，可用它判链接。判「指向是否正确」要用 `fs.realpathSync` 后**大小写不敏感**比较。

### 4.4 存在并发会话同时改同一目录
本次发现另一个 Claude Code 会话（transcript `289660be-…jsonl`，10:09–10:21 本地时间）**在同目录创建了 `.claude/` `.qoder/` `.trae/` 三个 junction，随后清理了 `.trae/`**。
**教训**：开工前先扫 `~/.claude/projects/<project>/*.jsonl` 看有没有别的活跃会话；发现 `.trae/` 整目录消失时，先查是不是外部进程所为，不要当成自己的操作失误。

### 4.5 junction 指向的旧目录被删后，链接会变成悬空
重建 junction 前必须先删旧链接（`Remove-Item` 只删链接不删目标，但目标目录消失后 `Test-Path` 对链接的行为会变），否则 `New-Item -ItemType Junction` 会因路径已存在而失败。

### 4.6 ⚠️ 删 junction 绝不能用 `rm` / `Remove-Item -Recurse`
对 junction 使用递归删除会**穿透删掉真源内容**。必须用 `cmd /c rmdir <junction>`（只删链接本身）。
本次重建时用的是 `Remove-Item -LiteralPath <link> -Force`（**不带 `-Recurse`**）—— 删的是链接本身，安全。带 `-Recurse` 就会出事。

### 4.7 `validate-all` 会把 `skills/` 下每个子目录都当 skill
评测工作区 `skills/hc-template-creator-workspace/` 没有 SKILL.md、也不需要四个分发 junction。旧判定把它当 skill，产生 5 条误报 FAIL（1 条「缺少 SKILL.md」+ 4 条「分发 junction 缺失」）。
**修法**：以「有 SKILL.md」判定 skill，`*-workspace` 后缀排除；且 `checkSkills()` 与 `checkJunctions()` **必须共用同一份名单来源**，否则两处判定会漂移。

### 4.8 `git commit` 提交信息可能与实际内容不符
用 `commit_plan.mjs` 执行时，若某文件在**写计划之后、提交之前**被并行改动，它可能已被上一次提交带入，导致本次提交的实际内容少于计划。
**对策**：每次提交后核对 `git show --stat <sha>` 的文件清单与计划是否一致，不一致就 `git commit --amend` 修正提交信息。

### 4.9 Node 24 的 `parseArgs` 行为变化
`util.parseArgs` 的 `allowPositionalItems` 在 Node 24 已失效，`strict: true` 会**直接拒绝位置参数**。
**对策**：`strict: false` + `tokens: true` 自行收集 positional 并做严格校验（未知选项仍拒绝）。

### 4.10 Windows 8.3 短路径会让路径穿越检查误报
`%TEMP%` 实际是 `C:\Users\ADMINI~1\AppData\Local\Temp`（8.3 短名），与 `os.homedir()` 返回的长路径字符串比较，会误判为路径穿越。
**对策**：逐级向上找存在的祖先做 `realpathSync.native` 归一化后再比较，且要覆盖「目标不存在」「嵌套目录不存在」两种场景。

### 4.11 `readline` 询问若不 await，Promise 对象恒为 truthy
`decideOverwrite` 里若把 `rl.question()` 的 Promise 直接放进 `if` 判断，**Promise 永远为真**——TTY 场景会跳过询问直接覆盖，破坏「逐文件确认」这条硬要求。
**对策**：改为 `async`/`await`；`y`/`yes` → 覆盖，其余 → 跳过。

---

## 5. 备份处置

```
%TEMP%\hc-tookits-backup-agents-skill-20261216\   （21 文件，.agents 侧旧副本）
```

**2026-12-16 状态：已处置。** 用户确认合并无信息丢失后，已 `Remove-Item -Recurse -Force` 删除，复核目录与 `%TEMP%` 下 `hc-tookits*` 均无残留。

处置依据：旧副本是 `skills/` 的**严格旧版**（18 个文件字节相同，3 个文件为改写前状态），无任何独有内容；其与新版的差异已在 §2 完整记录并留档于本页。
