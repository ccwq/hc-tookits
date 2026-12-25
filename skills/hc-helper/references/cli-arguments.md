# 启动参数

Herdr 通过 `sh` 运行 `command`，不是 PowerShell 或 `cmd.exe`。首选已安装且可交互的 Agent 启动命令。别把 Markdown 角色正文拼到参数，不把未审阅的文件内容拼进 shell。

**可移植短命令：** `command` 的首个可执行命令用跨平台短命令（如 `claude`、`codex`、`pi`、`qoderclicn`），让目标 Core 的 `sh` 按 PATH 解析；不要写绝对路径、相对路径、`~/`、`$HOME` 或 `.exe` / `.cmd` / `.bat` / `.ps1` / `.com` 后缀。模型、权限与其他参数照常跟在短命令后。若用户坚持使用不可移植入口，说明后果并在明确确认后用 `--allow-nonportable-command` 创建，预览和结果会带 warning；静态校验与仓库导出仍会拒绝非便携 `command`。

**Windows：优先使用 Git Bash。** 用 `detect-environment.mjs` 定位 Git for Windows 安装目录。`shell.path` 指向 Git Bash 的 CLI 入口 `bin\bash.exe`；运行本机 shell 探针时使用该绝对路径，不选 `PATH` 上不明来源的 `sh.exe`，也不选 Windows 的 WSL 入口。找不到 Git Bash 时先报告，不自动改用另一个 shell。

Herdr Core 自己仍按 `sh` 查找兼容入口。`shell.coreSh` 单独诊断当前进程能否找到同一 Git 安装下的 `usr\bin\sh.exe`，以及别的 `sh.exe` 是否抢先匹配。实际启动前核对 **Core 启动时** 的环境；改变当前 PowerShell 的 `PATH` 不会改变已运行的 Core。不要自动修改全局 `PATH`、重启 Core 或为此改写模板的 `command`。

- **完整命令已有：** 保留语义、引号、参数边界和环境变量引用；但若首个可执行命令是绝对/相对路径或带平台后缀，先指出不可移植并要求改为短命令（仅用户明确确认例外时才用 `--allow-nonportable-command`）。不擅自改 CLI、模型、权限或配置文件。遇到重复、互斥参数、未知模型、多层 shell 或重定向，定位具体疑点再确认，不把执行命令当成验证。
- **命令需要组装：** 查目标 CLI 的实际版本 `--help` 或一手文档；使用 Claude Code、Codex、Qoder 等各自的选项，名称不能跨 CLI 套用。模型授权、可用性和支持的思考强度以本机配置或用户提供的信息为准。文档模式能确认选项是否存在，但不能证明某账户可用。
- **权限和凭据：** 让用户确认权限范围。只读正文是请求，并不等于 CLI 沙箱或工具白名单；声明技术权限限制前先核对其真实语义。只查为当前选择所需的 `--help` 或官方文档，不遍历本机账户配置、凭据文件、其他提供商配置或鉴权状态。启动命令用诸如 `API_KEY="$MY_PROVIDER_KEY"` 的引用，不能复制密钥。静态检查不验证 CLI 能力或执行安全。
- **远程：** `hc run --on` 使用目标机器的模板和 Agent。这里的本机识别结果不能证明远程可用。
