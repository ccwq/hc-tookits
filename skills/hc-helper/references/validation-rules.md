# 分级验证

| 层 | 证据 |
| --- | --- |
| 静态 | `node validate-template.mjs --file <模板.md>` 回读普通文件，验证头部、字段、非空正文与 `command` 可移植性（首个可执行命令须为短命令，拒绝绝对/相对路径、`~/`、`$HOME` 与 `.exe`/`.cmd`/`.bat`/`.ps1`/`.com` 后缀，无覆盖参数）。静态检查不执行命令，不能证明 CLI 参数实际支持或 Agent 可用。 |
| HC 识别 | `node verify-hc.mjs --file <模板.md>` 再做静态检查。只有 `HC_TERMINAL_ID` 非空且文件在本机模板目录时，运行 `hc templates --json`。要求唯一匹配的模板名、命令及已指定描述，且条目没有解析错误。列表通常不返回正文或绝对路径，不能用它证明正文已送达。 |
| 实际启动 | 用户单独授权的独立步骤。需观察新实例、开场任务送达、预期结果及清理，任一缺证据都不能报通过。 |

除 `--help` 和测试 runner 外，CLI 输出 JSON，区分 `passed`、`failed`、`skipped` 或操作对应的状态。退出码：0 成功/明确跳过，2 参数或静态校验不合格，3 I/O 或覆盖保护，4 HC 调用/识别失败。成功或跳过要看 `status`。窗口外、导出路径未登记等跳过原因见 `reason`。

Herdr Core 读取的是自身环境下的模板目录，给客户端进程临时改 `XDG_CONFIG_HOME` 不会移动已运行 Core 的目录。如果找不到模板，先核实 Core 启动时的配置位置；不要重启它来做验证。测试默认不接触本机模板目录。经授权后可设置 `HC_TEMPLATE_CREATOR_LIVE=1` 再执行 `node scripts/fixture-test.mjs`，它只在已有模板目录独占创建一个随机夹具，查询真实列表后清理，不调用 `hc run`。

## 实际运行（默认不执行）

先确认范围：具体模板及完整命令、工作目录、无副作用的自检任务、是否会调用模型，以及仅清理本次新实例。遇到真实业务数据、有外部写入风险或未核对的入口，停止并请用户提供安全工作目录和任务。模板中的角色指令不是操作系统沙箱。

1. 重跑静态和 HC 识别，核对当前文件仍是获批版本。用 `detect-environment.mjs` 查看本机 shell，并按 [启动参数](cli-arguments.md) 确认 Herdr Core 能找到 `sh`。按当前 `hc run --help` 确认命令语义。使用 `hc run --bg --json --no-notify --name <唯一临时名> --cwd <确认目录> <模板名> <自检任务>`。选择此前不存在的临时名并登记。任务只要求报告一个本次唯一标记，禁止文件写入或子 Agent。
2. 分开记录退出码、创建的终端地址及首条消息是否送达。未知格式不能当成功；优先用 `hc get <终端> --json`、`hc read <终端> --lines 50` 回读自己启动的终端。启动输出可能含敏感数据，不整段转载。信任对话框或未送达时不要自动重发；报告阻塞原因。按需用 `hc wait <终端> --timeout <秒>` 做限时等待，用 Agent 回答中的预期标记核对任务已执行；输入区或任务回显内的标记不算结果。
3. 无论运行成功还是失败，仅清理本次确认创建的实例：若仍在运行先 `hc kill <终端>`，再 `hc rm <终端>`。复查 `hc get` 或 `hc ls --all --json` 确认该实例确实不在。超时或未能确认实例归属时不凭猜测终止终端。报告证据摘要、失败阶段及任何未清理项。

参考：[Herdr Core v0.1.23 · Agent templates](https://github.com/herdrdev/herdr-core/blob/v0.1.23/docs/templates.md) · [Commands](https://github.com/herdrdev/herdr-core/blob/v0.1.23/docs/commands.md)。
