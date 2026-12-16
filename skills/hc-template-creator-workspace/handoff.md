# hc-template-creator 实施与验收

目标：按历史讨论中的需求，把 Herdr 模板创建 Skill 和 Node.js 工具落地到 `skills/hc-template-creator/`。项目内交付，不安装到全局 skill 目录。

## 结果

- `SKILL.md`：自然语言/完整命令收集、阻塞问答、预览、写入确认、静态验证、HC 识别及单独授权的实跑步骤。
- `scripts/`：纯 Node.js 22+，无 npm 依赖。包含无写入预览、独占创建、冲突检测、授权覆盖与备份、格式/凭据兜底检查、Windows Git Bash 定位及 HC 识别。
- `node skills/hc-template-creator/scripts/fixture-test.mjs`：15 通过、1 个真实 HC 用例按默认设置跳过。用户授权该用例后另跑一次：16/16 通过。
- 本机 `hc 0.1.23` 真实识别随机临时模板。清理后磁盘路径不存在，`hc templates --json` 重新返回空列表。没有执行 `hc run`，没有启动或重启任何 Core 或 Agent，没有改变 PATH。
- `detect-environment.mjs` 找到 `C:\Program Files\Git\usr\bin\sh.exe`，`--version` 成功；其目录不在执行检测的 PowerShell PATH。未检查或修改运行中 Core 的 PATH。

## 行为评测

两条提示各做一次有/无 Skill 对照；统计为小样本，不做模型或延迟泛化。首轮有 Skill 6/7 项通过，对照 2/7。预览路径和安全边界有改善；阻塞项仍会驱动提前组装参数。已明确先问 CLI、收敛阻塞项后才渲染，并区分导出路径和审查范围。`interaction-regression.md` 是改动后的独立文本回放，未重复运行工具；第一轮结果可查看 `iteration-1/review.html`。

## 未实施的外部动作

- 未注册或链接项目 Skill。需要宿主自动发现时，可另行选择宿主的项目级安装/链接入口。
- 实际 Agent 启动、首条任务送达和运行约束未实测。使用时先确认 Core 能找到 `sh`，再按 Skill 的独立授权流程验证。不能用注册成功代替启动成功。
