# Windows · Claude Code 派发

1. **核入口**：模板 `command` 用可移植短命令 `claude`，由目标 Core 的 `sh` 按 PATH 解析。派发前确认目标环境 `claude --version` 成功；失败先查 Core 的 `sh` 与 PATH。模型参数 `--model` 交给 `claude`。
2. **核路径**：确认工作目录和交接文件可读。首次用该入口，或入口、路由、模型有变时，在获得实跑授权后于 Herdr 内做最小读写验收，登记并清理临时文件和会话。
3. **分项验收**：分别记录启动、模型与成果。`unrecognized_model` 不单判失败；在目标版本支持、且另行授权的诊断中，可用 `--output-format stream-json --verbose` 的响应 `message.model` 作为模型证据，不把诊断当成 HA 会话启动。无证据就报未验证，不擅换模型；退出码 `0` 不等于交付。
