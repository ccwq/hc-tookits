# 远端 Linux · `hc run --on`

这是从 Windows 宿主直接启动远端 Linux 程序的分支，不改变共享模板短命令规则。先查当前版本手册与帮助、核对目标机器和实际路径；启动失败先看调用与日志，不由一次失败推断平台不支持。

- Windows 宿主用 PowerShell；用 Git Bash 时为本次调用设置 `MSYS_NO_PATHCONV=1`。直接运行程序用目标机已确认的绝对路径，`--cwd` 用已存在的远端 Linux 路径，不用宿主路径或 shell 包装。
- `--bg --on <machine> --name <名> --cwd <路径> --label k=v` 放在 `--` 前，目标程序和参数放在 `--` 后；不要把由宿主提前展开的变量当作远端字面值。
- Claude Code 以交互会话启动，不用 `-p`、`CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1` 或 tmux 包装。目标有显式模板约束时，先查 [远端机器规则](machines.md)。
- **识别与续接**：Claude Code 2.1.295 起可通过 OSC 7501 自报 `status.app=claude-code`；`claude.toml` 屏幕推断不等于自报。需要显式记录续接 ID 时，配对 `--label claude.resume=<uuid>` 与 `claude --session-id <uuid>`；`/clear` 后旧标签不会自动更新。用当前版本和现场回报核对这些字段。
